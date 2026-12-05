"""Fixtures for the independent backend suite.

The HTTP tests never load MediaPipe. Detection is replaced at the seam
(``LandmarkEngine.detect``) with a stub that returns a chosen observation, so the
tests exercise routing, validation, rejection policy and persistence for real
without depending on a 7 MB model or the host's CPU.
"""

from __future__ import annotations

import io
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from accsyn.config import Settings
from accsyn.db import Repository
from accsyn.landmarks import Observation


def png_bytes(width: int = 320, height: int = 240, color: tuple[int, int, int] = (190, 170, 160)) -> bytes:
    array = np.zeros((height, width, 3), dtype=np.uint8)
    array[:, :] = color
    array[height // 3 : height // 2, width // 3 : width // 2] = (40, 60, 50)
    buffer = io.BytesIO()
    Image.fromarray(array, mode="RGB").save(buffer, format="PNG")
    return buffer.getvalue()


def jpeg_bytes(width: int = 320, height: int = 240) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), (120, 140, 160)).save(buffer, format="JPEG")
    return buffer.getvalue()


@dataclass
class StubEngine:
    """Returns whatever observation the test asks for."""

    observations: list[Observation] = field(default_factory=list)
    calls: int = 0
    closed: bool = False

    def detect(self, rgb: np.ndarray) -> Observation:  # noqa: ARG002 - interface contract
        self.calls += 1
        if not self.observations:
            return Observation(present=False)
        if len(self.observations) == 1:
            return self.observations[0]
        return self.observations.pop(0)

    def close(self) -> None:
        self.closed = True


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        var_dir=tmp_path,
        database_path=tmp_path / "test.db",
        dataset_dir=tmp_path / "dataset",
        static_dir=None,
        landmark_model=tmp_path / "missing.task",
        log_level="CRITICAL",
        log_json=False,
        cors_origins=(),
        api_token="",
        # Small limits so the size tests stay fast.
        max_upload_bytes=64 * 1024,
        max_frame_bytes=32 * 1024,
        max_base64_chars=96 * 1024,
        max_image_pixels=1_000_000,
    )


@pytest.fixture
def repo(settings: Settings) -> Repository:
    return Repository(settings.database_path, dataset_dir=settings.dataset_dir)


@pytest.fixture
def engine() -> StubEngine:
    return StubEngine()


@pytest.fixture
def client(settings: Settings, repo: Repository, engine: StubEngine):
    from fastapi.testclient import TestClient

    from accsyn.app import create_app

    app = create_app(settings, repository=repo, engine=engine)
    with TestClient(app) as test_client:
        yield test_client
