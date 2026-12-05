"""Application factory for the independent Accio build.

Two experiences on one origin: the built frontend at ``/`` and the JSON API at
``/api/v2``. Same origin is a security decision — there is no cross-origin
credential path, and the default CORS policy is "none at all".
"""

from __future__ import annotations

import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import __version__
from .api import router
from .config import Settings, load_settings
from .db import Repository
from .errors import AccsynError, EngineUnavailable, NotFound
from .landmarks import LandmarkEngine
from .logging_setup import configure_logging, current_request_id, get_logger, reset_request_id, set_request_id

log = get_logger("accsyn")

REQUEST_ID_HEADER = "X-Request-Id"
_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
}


def _error(status: int, code: str, message: str, request_id: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "requestId": request_id}},
        headers={REQUEST_ID_HEADER: request_id},
    )


def create_app(
    settings: Settings | None = None,
    *,
    repository: Repository | None = None,
    engine: LandmarkEngine | None = None,
) -> FastAPI:
    """Build the app.

    ``repository`` and ``engine`` are injectable so the HTTP layer can be tested
    without MediaPipe, and so a real engine can be swapped for a stub in a
    concurrency test.
    """

    settings = settings or load_settings()
    configure_logging(settings.log_level, json_output=settings.log_json)

    repo = repository or Repository(settings.database_path, dataset_dir=settings.dataset_dir)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.started_at = time.time()
        app.state.repository = repo

        active_engine = engine
        if active_engine is None:
            try:
                active_engine = LandmarkEngine(
                    settings.landmark_model,
                    detection_confidence=settings.hand_detection_confidence,
                    presence_confidence=settings.hand_presence_confidence,
                    max_hands=settings.max_hands,
                )
                log.info("landmark engine ready", extra={"model": str(settings.landmark_model)})
            except EngineUnavailable as exc:
                # The API still starts: /health reports "degraded" and /recognize
                # answers 503 with the fix. A product that refuses to boot gives
                # the operator no page to read the error on.
                log.error("landmark engine unavailable", extra={"reason": exc.message})
                active_engine = None
        app.state.engine = active_engine

        try:
            yield
        finally:
            if active_engine is not None and engine is None:
                active_engine.close()

    app = FastAPI(
        title="Accio SignSync API",
        version=settings.version,
        description=(
            "Independent SignSync implementation. Static, single-hand handshape "
            "recognition over a closed vocabulary. Not a translator."
        ),
        lifespan=lifespan,
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.repository = repo

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=list(settings.cors_origins),
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            allow_headers=["Content-Type", "Authorization", REQUEST_ID_HEADER],
            expose_headers=[REQUEST_ID_HEADER, "X-Response-Time-Ms"],
            max_age=600,
        )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        incoming = request.headers.get(REQUEST_ID_HEADER, "").strip()
        request_id = (
            incoming
            if 8 <= len(incoming) <= 64 and all(ch.isalnum() or ch in "-_" for ch in incoming)
            else uuid.uuid4().hex
        )
        token = set_request_id(request_id)
        started = time.perf_counter()
        try:
            response = await call_next(request)
        finally:
            reset_request_id(token)
        elapsed = (time.perf_counter() - started) * 1000.0
        response.headers[REQUEST_ID_HEADER] = request_id
        response.headers["X-Response-Time-Ms"] = f"{elapsed:.1f}"
        for key, value in _SECURITY_HEADERS.items():
            response.headers.setdefault(key, value)
        if request.url.path.startswith("/api"):
            response.headers.setdefault("Cache-Control", "no-store")
            if not request.url.path.startswith("/api/docs"):
                log.info(
                    "http",
                    extra={
                        "method": request.method,
                        "path": request.url.path,
                        "status": response.status_code,
                        "durationMs": round(elapsed, 1),
                    },
                )
        return response

    @app.exception_handler(AccsynError)
    async def handle_accsyn(request: Request, exc: AccsynError):
        return _error(exc.status, exc.code, exc.message, current_request_id())

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError):
        details = [
            {
                "field": ".".join(str(part) for part in error.get("loc", ()) if part != "body"),
                "issue": error.get("msg", "invalid"),
            }
            for error in exc.errors()[:5]
        ]
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "validation_error",
                    "message": "One or more fields were invalid.",
                    "requestId": current_request_id(),
                    "details": details,
                }
            },
            headers={REQUEST_ID_HEADER: current_request_id()},
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(request: Request, exc: StarletteHTTPException):
        if exc.status_code == 404:
            return _error(404, "not_found", "No such endpoint.", current_request_id())
        if exc.status_code == 405:
            return _error(405, "method_not_allowed", "Method not allowed.", current_request_id())
        return _error(exc.status_code, "http_error", str(exc.detail), current_request_id())

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception):
        log.exception("unhandled exception")
        return _error(
            500,
            "internal_error",
            "An unexpected error occurred. Quote the request id when reporting it.",
            current_request_id(),
        )

    app.include_router(router)

    @app.get("/api", include_in_schema=False)
    def api_index() -> dict:
        return {
            "name": "Accio SignSync",
            "version": __version__,
            "prefix": settings.api_prefix,
            "docs": "/api/docs",
            "endpoints": [
                f"{settings.api_prefix}/health",
                f"{settings.api_prefix}/capabilities",
                f"{settings.api_prefix}/shapes",
                f"{settings.api_prefix}/recognize",
                f"{settings.api_prefix}/sessions",
                f"{settings.api_prefix}/consent",
                f"{settings.api_prefix}/models",
            ],
        }

    @app.get("/LICENSE", include_in_schema=False)
    def licence():
        candidate = Path(__file__).resolve().parents[3] / "LICENSE"
        if not candidate.is_file():
            raise NotFound("Licence file not found.")
        return FileResponse(candidate, media_type="text/plain")

    static_dir = settings.static_dir
    if static_dir and static_dir.is_dir():
        root = static_dir.resolve()
        index_file = root / "index.html"

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api"):
                raise NotFound("No such endpoint.")
            if full_path:
                candidate = (root / full_path).resolve()
                if root in candidate.parents and candidate.is_file():
                    immutable = full_path.startswith("assets/")
                    headers = {
                        "Cache-Control": "public, max-age=31536000, immutable"
                        if immutable
                        else "no-cache"
                    }
                    return FileResponse(candidate, headers=headers)
            if index_file.is_file():
                return FileResponse(index_file, headers={"Cache-Control": "no-cache"})
            raise NotFound("The frontend build is missing.")
    else:

        @app.get("/", include_in_schema=False)
        def placeholder() -> dict:
            return {
                "name": "Accio SignSync",
                "message": (
                    "API is running, but no frontend build was found. "
                    "Run 'npm run build' in product/frontend, or use its dev server."
                ),
                "api": settings.api_prefix,
            }

    return app


# The app is created by the runner (`uvicorn --factory accsyn.app:create_app`) so
# that importing this module never touches the database or the model file.

