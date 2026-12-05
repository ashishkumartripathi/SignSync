"""Runtime configuration for the independent Accio build.

Everything an operator can change is an environment variable in the ``ACCSYN_``
namespace. Nothing is read from the sibling application's namespace
(``SIGNARY_``), so the two implementations can run side by side on one machine
without either one silently inheriting the other's paths, ports or gates.

Defaults are relative to this package, never absolute machine paths, so a fresh
clone runs wherever it is checked out.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _text(key: str, default: str) -> str:
    raw = os.environ.get(key)
    return default if raw is None or raw == "" else raw


def _integer(key: str, default: int, *, minimum: int | None = None) -> int:
    raw = os.environ.get(key)
    if raw is None or raw == "":
        value = default
    else:
        try:
            value = int(raw)
        except ValueError as exc:
            raise ValueError(f"{key} must be an integer, got {raw!r}") from exc
    if minimum is not None and value < minimum:
        raise ValueError(f"{key} must be >= {minimum}, got {value}")
    return value


def _decimal(key: str, default: float) -> float:
    raw = os.environ.get(key)
    if raw is None or raw == "":
        return default
    try:
        return float(raw)
    except ValueError as exc:
        raise ValueError(f"{key} must be a number, got {raw!r}") from exc


def _flag(key: str, default: bool) -> bool:
    raw = os.environ.get(key)
    if raw is None or raw == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _path(key: str, default: Path) -> Path:
    raw = os.environ.get(key)
    candidate = default if raw is None or raw == "" else Path(raw).expanduser()
    if not candidate.is_absolute():
        candidate = (BACKEND_ROOT / candidate).resolve()
    return candidate


PRODUCT_ROOT = Path(__file__).resolve().parent.parent.parent  # product/
BACKEND_ROOT = PRODUCT_ROOT / "backend"


@dataclass(frozen=True, slots=True)
class Settings:
    """Immutable snapshot, built once per process."""

    app_name: str = "Accio SignSync"
    api_prefix: str = "/api/v2"
    version: str = "0.1.0"
    environment: str = "local"

    # -- storage ---------------------------------------------------------
    var_dir: Path = BACKEND_ROOT / "var"
    database_path: Path = BACKEND_ROOT / "var" / "accsyn.db"
    dataset_dir: Path = BACKEND_ROOT / "var" / "dataset"
    #: Built SPA served at "/". Empty string disables static hosting.
    static_dir: Path | None = PRODUCT_ROOT / "frontend" / "dist"

    # -- recognition -----------------------------------------------------
    #: Bundled landmark model. Downloaded once by scripts/fetch_model.py, never
    #: at request time, so an air-gapped start either works or fails loudly.
    landmark_model: Path = BACKEND_ROOT / "models" / "hand_landmarker.task"
    hand_detection_confidence: float = 0.5
    hand_presence_confidence: float = 0.5
    max_hands: int = 2
    #: A hand whose bounding box is narrower than this fraction of the frame is
    #: reported as too far away instead of being guessed at.
    min_hand_fraction: float = 0.12
    #: Rule-satisfaction gate. This is NOT a probability; see docs/…
    score_gate: float = 0.80
    #: Required gap between the best and second-best rule.
    margin_gate: float = 0.06

    # -- input limits ----------------------------------------------------
    max_upload_bytes: int = 8 * 1024 * 1024
    max_frame_bytes: int = 2 * 1024 * 1024
    max_image_pixels: int = 20_000_000
    max_base64_chars: int = 12 * 1024 * 1024
    allowed_mime_types: tuple[str, ...] = (
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/bmp",
    )

    # -- transport -------------------------------------------------------
    host: str = "127.0.0.1"
    port: int = 8110
    #: Empty means same-origin only (the default). List origins to allow a
    #: separate dev server, e.g. "http://localhost:5200".
    cors_origins: tuple[str, ...] = ()
    #: When set, every ``/api`` request must carry ``Authorization: Bearer …``.
    #: Empty keeps the local single-user product open on loopback.
    api_token: str = ""

    # -- dataset / model lifecycle --------------------------------------
    enable_dataset_capture: bool = False
    consent_version: str = "2026-12-1"
    #: Minimum labelled samples before a model may be considered for promotion.
    promotion_min_samples: int = 40
    #: Minimum top-1 on the held-out evaluation before promotion is allowed.
    promotion_min_accuracy: float = 0.80

    # -- logging ---------------------------------------------------------
    log_level: str = "INFO"
    log_json: bool = True

    extra: dict = field(default_factory=dict)

    @property
    def loopback_only(self) -> bool:
        return self.host in {"127.0.0.1", "localhost", "::1"}


def load_settings() -> Settings:
    """Read the environment into a :class:`Settings` snapshot."""

    static_raw = _text("ACCSYN_STATIC_DIR", "frontend/dist")
    static_dir: Path | None
    if static_raw:
        candidate = Path(static_raw).expanduser()
        if not candidate.is_absolute():
            candidate = (PRODUCT_ROOT / candidate).resolve()
        static_dir = candidate
    else:
        static_dir = None

    var_dir = _path("ACCSYN_VAR_DIR", BACKEND_ROOT / "var")

    return Settings(
        version=_text("ACCSYN_VERSION", "0.1.0"),
        environment=_text("ACCSYN_ENV", "local"),
        var_dir=var_dir,
        database_path=_path("ACCSYN_DB_PATH", var_dir / "accsyn.db"),
        dataset_dir=_path("ACCSYN_DATASET_DIR", var_dir / "dataset"),
        static_dir=static_dir,
        landmark_model=_path(
            "ACCSYN_LANDMARK_MODEL", BACKEND_ROOT / "models" / "hand_landmarker.task"
        ),
        hand_detection_confidence=_decimal("ACCSYN_HAND_DETECTION_CONFIDENCE", 0.5),
        hand_presence_confidence=_decimal("ACCSYN_HAND_PRESENCE_CONFIDENCE", 0.5),
        max_hands=max(1, _integer("ACCSYN_MAX_HANDS", 2, minimum=1)),
        min_hand_fraction=_decimal("ACCSYN_MIN_HAND_FRACTION", 0.12),
        score_gate=_decimal("ACCSYN_SCORE_GATE", 0.80),
        margin_gate=_decimal("ACCSYN_MARGIN_GATE", 0.06),
        max_upload_bytes=_integer("ACCSYN_MAX_UPLOAD_BYTES", 8 * 1024 * 1024, minimum=1024),
        max_frame_bytes=_integer("ACCSYN_MAX_FRAME_BYTES", 2 * 1024 * 1024, minimum=1024),
        max_image_pixels=_integer("ACCSYN_MAX_IMAGE_PIXELS", 20_000_000, minimum=1024),
        max_base64_chars=_integer("ACCSYN_MAX_BASE64_CHARS", 12 * 1024 * 1024, minimum=1024),
        host=_text("ACCSYN_HOST", "127.0.0.1"),
        port=_integer("ACCSYN_PORT", 8110, minimum=1),
        cors_origins=tuple(
            part.strip() for part in _text("ACCSYN_CORS_ORIGINS", "").split(",") if part.strip()
        ),
        api_token=_text("ACCSYN_API_TOKEN", ""),
        enable_dataset_capture=_flag("ACCSYN_ENABLE_DATASET_CAPTURE", False),
        consent_version=_text("ACCSYN_CONSENT_VERSION", "2026-12-1"),
        promotion_min_samples=_integer("ACCSYN_PROMOTION_MIN_SAMPLES", 40, minimum=1),
        promotion_min_accuracy=_decimal("ACCSYN_PROMOTION_MIN_ACCURACY", 0.80),
        log_level=_text("ACCSYN_LOG_LEVEL", "INFO").upper(),
        log_json=_flag("ACCSYN_LOG_JSON", True),
    )
