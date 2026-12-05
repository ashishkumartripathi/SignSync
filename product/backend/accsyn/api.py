"""The ``/api/v2`` surface.

One rule shapes every endpoint here: the API never says more than it measured.
``/recognize`` returns a state, a shape and the rule score that produced it —
never a percentage that looks like a calibrated probability of being correct.
"""

from __future__ import annotations

import time
from typing import Annotated

import numpy as np
from fastapi import APIRouter, Depends, File, Header, Request, Response, UploadFile
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from . import __version__
from .errors import AccsynError, ConsentRequired, PayloadTooLarge, Unauthorized
from .geometry import SCORE_GATE, MARGIN_GATE, capability_contract, catalogue, classify
from .imaging import decode_base64_image, decode_image

router = APIRouter(prefix="/api/v2")

ENGINE_NAME = "accsyn-geometry-v1"


# ---------------------------------------------------------------- dependencies


def _settings(request: Request):
    return request.app.state.settings


def _repo(request: Request):
    return request.app.state.repository


def require_token(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
) -> None:
    """Optional bearer auth: enforced only when an operator configured a token."""

    expected = request.app.state.settings.api_token
    if not expected:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise Unauthorized("This API requires a bearer token.")
    if authorization[7:].strip() != expected:
        raise Unauthorized("That token is not valid.")


# ------------------------------------------------------------------- payloads


class SessionIn(BaseModel):
    title: str = Field("", max_length=80)


class EntryIn(BaseModel):
    token: str = Field(..., min_length=1, max_length=40)
    shape: str = Field(..., min_length=1, max_length=40)
    score: float = Field(0.0, ge=0.0, le=1.0)


class ConsentIn(BaseModel):
    datasetCapture: bool


class SampleIn(BaseModel):
    label: str = Field(..., min_length=1, max_length=40)
    shapeId: str | None = Field(None, max_length=40)


class ModelIn(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    kind: str = Field("geometry", max_length=40)
    status: str = Field("candidate", max_length=20)
    provenance: dict = Field(default_factory=dict)


class EvaluationIn(BaseModel):
    dataset: str = Field(..., min_length=1, max_length=120)
    samples: int = Field(..., ge=1)
    top1: float = Field(..., ge=0.0, le=1.0)
    detail: dict = Field(default_factory=dict)


# ------------------------------------------------------------------ utilities


def _read_upload(raw: bytes, settings, *, frame: bool) -> tuple[np.ndarray, str]:
    limit = settings.max_frame_bytes if frame else settings.max_upload_bytes
    if len(raw) > limit:
        raise PayloadTooLarge(f"The image exceeds the {limit // 1024} KiB limit for this endpoint.")
    return decode_image(
        raw,
        max_bytes=limit,
        max_pixels=settings.max_image_pixels,
        allowed=settings.allowed_mime_types,
    )


async def _payload_bytes(request: Request, file: UploadFile | None, settings) -> tuple[bytes, bool]:
    if file is not None:
        return await file.read(), False

    try:
        body = await request.json()
    except Exception as exc:  # noqa: BLE001 - any parse failure is the same client error
        raise AccsynError(
            "Send the frame as multipart/form-data or as JSON {\"image\": \"<base64>\"}.",
            code="invalid_body",
            status=400,
        ) from exc
    if not isinstance(body, dict):
        raise AccsynError("The JSON body must be an object.", code="invalid_body", status=400)
    encoded = body.get("image")
    if not isinstance(encoded, str) or not encoded:
        raise AccsynError("The 'image' field is required.", code="invalid_body", status=400)
    return decode_base64_image(encoded, max_chars=settings.max_base64_chars), True


# --------------------------------------------------------------------- routes


@router.get("/health")
def health(request: Request) -> dict:
    state = request.app.state
    return {
        "status": "ok" if state.engine is not None else "degraded",
        "version": state.settings.version,
        "api": state.settings.api_prefix,
        "engine": ENGINE_NAME if state.engine is not None else None,
        "schemaVersion": state.repository.schema_version(),
        "uptimeSeconds": round(time.time() - state.started_at, 1),
    }


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "engine": {
            "name": ENGINE_NAME,
            "trained": False,
            "calibrated": False,
            "method": "explicit geometric rules over 21 hand landmarks",
            "scoreMeaning": "weighted fraction of rule conditions satisfied, not a probability",
        },
        "gates": {"score": SCORE_GATE, "margin": MARGIN_GATE},
        "scope": {
            "hands": 1,
            "frames": "single",
            "static": True,
            "motion": False,
            "twoHanded": False,
            "grammar": False,
            "translation": False,
        },
        "contract": capability_contract(),
    }


@router.get("/shapes")
def shapes() -> dict:
    items = catalogue()
    return {"count": len(items), "shapes": items}


@router.post("/recognize", dependencies=[Depends(require_token)])
async def recognize(
    request: Request,
    response: Response,
    file: Annotated[UploadFile | None, File()] = None,
) -> dict:
    settings = _settings(request)
    engine = request.app.state.engine
    raw, from_json = await _payload_bytes(request, file, settings)
    rgb, mime = _read_upload(raw, settings, frame=from_json)

    height, width = rgb.shape[:2]
    started = time.perf_counter()
    observation = engine.detect(rgb)
    detect_ms = (time.perf_counter() - started) * 1000.0

    payload: dict = {
        "state": "no_hand",
        "reading": None,
        "hand": None,
        "frame": {"width": int(width), "height": int(height), "mime": mime},
        "timing": {"detectMs": round(detect_ms, 2)},
        "engine": ENGINE_NAME,
    }

    if not observation.present:
        payload["timing"]["totalMs"] = round((time.perf_counter() - started) * 1000.0, 2)
        return payload

    hand = {
        "handedness": observation.handedness,
        "detectionScore": observation.score,
        "handsVisible": observation.hands_visible,
        "span": observation.span,
        "landmarks": [[round(float(x), 4), round(float(y), 4)] for x, y, _z in observation.points],
    }
    payload["hand"] = hand

    if observation.span < settings.min_hand_fraction:
        payload["state"] = "too_far"
        payload["message"] = (
            f"The hand covers {observation.span:.0%} of the frame; move closer "
            f"until it covers at least {settings.min_hand_fraction:.0%}."
        )
        payload["timing"]["totalMs"] = round((time.perf_counter() - started) * 1000.0, 2)
        return payload

    classify_started = time.perf_counter()
    reading = classify(
        observation.points,
        width,
        height,
        score_gate=settings.score_gate,
        margin_gate=settings.margin_gate,
    )
    classify_ms = (time.perf_counter() - classify_started) * 1000.0

    payload["state"] = reading.state
    payload["reading"] = reading.as_public()
    payload["timing"] = {
        "detectMs": round(detect_ms, 2),
        "classifyMs": round(classify_ms, 2),
        "totalMs": round((time.perf_counter() - started) * 1000.0, 2),
    }
    if reading.state != "recognised":
        payload["message"] = (
            "No supported handshape matched closely enough. Hold the hand steady and face the camera."
            if reading.reason == "low_score"
            else "The hand is between two shapes. Adjust the fingers and try again."
        )
    response.headers["Cache-Control"] = "no-store"
    return payload


# -------------------------------------------------------------------- sessions


@router.get("/sessions", dependencies=[Depends(require_token)])
def list_sessions(request: Request) -> dict:
    return {"sessions": _repo(request).list_sessions()}


@router.post("/sessions", status_code=201, dependencies=[Depends(require_token)])
def create_session(request: Request, body: SessionIn) -> dict:
    return _repo(request).create_session(body.title)


@router.get("/sessions/{session_id}", dependencies=[Depends(require_token)])
def get_session(request: Request, session_id: str) -> dict:
    return _repo(request).get_session(session_id)


@router.delete("/sessions/{session_id}", dependencies=[Depends(require_token)])
def delete_session(request: Request, session_id: str) -> dict:
    _repo(request).delete_session(session_id)
    return {"deleted": session_id}


@router.delete("/sessions", dependencies=[Depends(require_token)])
def purge_sessions(request: Request) -> dict:
    return {"deleted": _repo(request).purge_sessions()}


@router.post("/sessions/{session_id}/entries", status_code=201, dependencies=[Depends(require_token)])
def add_entry(request: Request, session_id: str, body: EntryIn) -> dict:
    return _repo(request).add_entry(session_id, body.token, body.shape, body.score)


@router.get("/sessions/{session_id}/export", dependencies=[Depends(require_token)])
def export_session(request: Request, session_id: str, format: str = "json"):
    payload = _repo(request).export(session_id)
    if format == "txt":
        return PlainTextResponse(payload["text"] + "\n")
    return payload


# --------------------------------------------------------------------- privacy


@router.get("/consent")
def get_consent(request: Request) -> dict:
    settings = _settings(request)
    state = _repo(request).consent(settings.consent_version)
    state["captureAvailable"] = bool(settings.enable_dataset_capture)
    return state


@router.put("/consent", dependencies=[Depends(require_token)])
def put_consent(request: Request, body: ConsentIn) -> dict:
    settings = _settings(request)
    return _repo(request).set_consent(body.datasetCapture, settings.consent_version)


@router.get("/dataset", dependencies=[Depends(require_token)])
def dataset_summary(request: Request) -> dict:
    repo = _repo(request)
    return {"counts": repo.sample_counts(), "total": sum(repo.sample_counts().values())}


@router.post("/dataset/samples", status_code=201)
async def add_sample(
    request: Request,
    label: Annotated[str, Field(min_length=1, max_length=40)] = "",
    shape_id: Annotated[str | None, Field(default=None, max_length=40)] = None,
    file: Annotated[UploadFile | None, File()] = None,
) -> dict:
    """Store one consented sample. Refused unless capture is on and consented."""

    settings = _settings(request)
    repo = _repo(request)
    if not settings.enable_dataset_capture:
        raise ConsentRequired(
            "Dataset capture is disabled by the operator. Nothing was stored.",
            code="capture_disabled",
        )
    consent = repo.consent(settings.consent_version)
    if not consent["datasetCapture"]:
        raise ConsentRequired("The user has not consented to sample storage.")
    if file is None:
        raise AccsynError("Send the sample as multipart/form-data.", code="invalid_body", status=400)
    if not label.strip():
        raise AccsynError("A label is required.", code="invalid_body", status=400)

    raw = await file.read()
    rgb, mime = _read_upload(raw, settings, frame=False)
    stored = repo.add_sample(
        label=label.strip(),
        shape_id=shape_id,
        data=raw,
        mime=mime,
        width=int(rgb.shape[1]),
        height=int(rgb.shape[0]),
        consent_version=consent["version"],
    )
    return {
        "stored": True,
        "duplicate": stored["duplicate"],
        "id": stored["id"],
        "sha256": stored["sha256"],
        "label": label.strip(),
    }


@router.delete("/dataset", dependencies=[Depends(require_token)])
def delete_dataset(request: Request) -> dict:
    return {"deleted": _repo(request).delete_dataset()}


# ----------------------------------------------------------------------- models


@router.get("/models")
def list_models(request: Request) -> dict:
    return {"models": _repo(request).models()}


@router.get("/models/{model_id}")
def get_model(request: Request, model_id: str) -> dict:
    return _repo(request).model(model_id)


@router.post("/models", status_code=201, dependencies=[Depends(require_token)])
def register_model(request: Request, body: ModelIn) -> dict:
    return _repo(request).register_model(
        model_id=body.id, kind=body.kind, status=body.status, provenance=body.provenance
    )


@router.post("/models/{model_id}/evaluations", status_code=201, dependencies=[Depends(require_token)])
def record_evaluation(request: Request, model_id: str, body: EvaluationIn) -> dict:
    return _repo(request).record_evaluation(
        model_id=model_id,
        dataset=body.dataset,
        samples=body.samples,
        top1=body.top1,
        detail=body.detail,
    )


@router.post("/models/{model_id}/promote", dependencies=[Depends(require_token)])
def promote_model(request: Request, model_id: str) -> dict:
    settings = _settings(request)
    return _repo(request).promote(
        model_id,
        min_samples=settings.promotion_min_samples,
        min_accuracy=settings.promotion_min_accuracy,
    )


@router.get("/meta", include_in_schema=False)
def meta() -> dict:
    return {"name": "Accio SignSync", "version": __version__, "engine": ENGINE_NAME}
