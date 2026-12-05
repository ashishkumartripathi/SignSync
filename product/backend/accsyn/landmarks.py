"""Hand landmark extraction, wrapped with the contract this product needs.

MediaPipe is a third-party library; this module is the thin, opinionated layer we
own. It exists to make three guarantees explicit:

1. **Stateless processing.** ``RunningMode.IMAGE`` is used for camera frames and
   uploads alike. Video mode keeps tracker state between frames and demands a
   monotonically increasing timestamp per stream — a contract an HTTP server with
   several clients cannot honour, and one that would make an uploaded photo
   behave differently from a live frame.
2. **One hand, deterministic choice.** When two hands are visible the higher
   confidence one is read, and the other is reported as present so the UI can say
   what it ignored, rather than silently picking a different hand per frame.
3. **No silent degradation.** A missing model file raises at construction. The
   process either has a working engine or refuses to start.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .errors import EngineUnavailable

_MODEL_MISSING = (
    "The hand landmark model is missing at {path}. "
    "Run 'python product/backend/scripts/fetch_model.py' once, then restart."
)


@dataclass(frozen=True, slots=True)
class Observation:
    """What the detector saw, before any classification."""

    present: bool
    points: np.ndarray | None = None  # (21, 3) normalised
    handedness: str | None = None
    score: float = 0.0
    hands_visible: int = 0
    span: float = 0.0  # largest bbox side, as a fraction of the frame


class LandmarkEngine:
    """Owns exactly one MediaPipe landmarker. Not thread-safe; guarded."""

    def __init__(
        self,
        model_path: Path,
        *,
        detection_confidence: float = 0.5,
        presence_confidence: float = 0.5,
        max_hands: int = 2,
    ) -> None:
        path = Path(model_path)
        if not path.is_file():
            raise EngineUnavailable(_MODEL_MISSING.format(path=path))

        # Imported here so that unit tests which never touch a real image do not
        # pay ~1s of import time or emit MediaPipe's banner into the log.
        from mediapipe.tasks import python as mp_python
        from mediapipe.tasks.python import vision

        self._mp = __import__("mediapipe")
        self._vision = vision
        options = vision.HandLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(path)),
            running_mode=vision.RunningMode.IMAGE,
            num_hands=max(1, max_hands),
            min_hand_detection_confidence=detection_confidence,
            min_hand_presence_confidence=presence_confidence,
            min_tracking_confidence=detection_confidence,
        )
        self._landmarker = vision.HandLandmarker.create_from_options(options)
        self._lock = threading.Lock()
        self.model_path = path

    def close(self) -> None:
        with self._lock:
            try:
                self._landmarker.close()
            except Exception:  # pragma: no cover - teardown is best effort
                pass

    def detect(self, rgb: np.ndarray) -> Observation:
        """Return the highest-confidence hand in an RGB uint8 frame."""

        if rgb.ndim != 3 or rgb.shape[2] != 3:
            raise ValueError("detect() expects an (H, W, 3) RGB array")
        height, width = rgb.shape[:2]
        if width < 16 or height < 16:
            return Observation(present=False)

        frame = np.ascontiguousarray(rgb)
        image = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=frame)
        with self._lock:
            result = self._landmarker.detect(image)

        hands = result.hand_landmarks or []
        if not hands:
            return Observation(present=False)

        confidences = []
        for categories in (result.handedness or []):
            confidences.append(float(categories[0].score) if categories else 0.0)
        while len(confidences) < len(hands):
            confidences.append(0.0)

        best = int(np.argmax(confidences))
        raw = np.asarray(
            [[point.x, point.y, point.z] for point in hands[best]], dtype=float
        )
        if raw.shape != (21, 3) or not np.isfinite(raw).all():
            return Observation(present=False)

        label = None
        if best < len(result.handedness or []) and result.handedness[best]:
            # MediaPipe reports handedness for a mirrored (selfie) image. The
            # browser sends the raw sensor frame, so the label is inverted here
            # and nowhere else.
            reported = result.handedness[best][0].category_name
            label = {"Left": "Right", "Right": "Left"}.get(reported, reported)

        xs, ys = raw[:, 0], raw[:, 1]
        span = float(max(xs.max() - xs.min(), ys.max() - ys.min()))

        return Observation(
            present=True,
            points=raw,
            handedness=label,
            score=round(confidences[best], 4),
            hands_visible=len(hands),
            span=round(span, 4),
        )
