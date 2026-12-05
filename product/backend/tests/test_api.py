"""HTTP contract tests.

The engine is stubbed at ``LandmarkEngine.detect``; everything above that seam —
payload parsing, size limits, auth, rejection reporting, session storage and the
consent gate — is the real implementation.
"""

from __future__ import annotations

import base64
from dataclasses import replace

from fastapi.testclient import TestClient

from accsyn.config import Settings
from accsyn.db import Repository
from accsyn.landmarks import Observation
from conftest import StubEngine, png_bytes
from accsyn.conformance import POSES, make_hand


def _observation(pose: str | None = "open_palm", *, span: float = 0.5) -> Observation:
    if pose is None:
        return Observation(present=False)
    return Observation(
        present=True,
        points=make_hand(**POSES[pose]),
        handedness="Right",
        score=0.97,
        hands_visible=1,
        span=span,
    )


def _upload(client: TestClient, data: bytes, name: str = "hand.png"):
    return client.post("/api/v2/recognize", files={"file": (name, data, "image/png")})


# ------------------------------------------------------------------- metadata


def test_health_reports_engine_and_schema(client: TestClient) -> None:
    response = client.get("/api/v2/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["engine"].startswith("accsyn")
    assert body["schemaVersion"] >= 1


def test_capabilities_state_the_limits_explicitly(client: TestClient) -> None:
    body = client.get("/api/v2/capabilities").json()

    assert body["engine"]["calibrated"] is False
    assert body["engine"]["trained"] is False
    assert body["scope"]["motion"] is False
    assert body["scope"]["translation"] is False
    assert "accuracy on photographs of real hands" in body["contract"]["not_measured"]


def test_shapes_endpoint_lists_twelve(client: TestClient) -> None:
    body = client.get("/api/v2/shapes").json()
    assert body["count"] == 12
    assert len(body["shapes"]) == 12
    assert all("limitation" in item for item in body["shapes"])


# ----------------------------------------------------------------- recognition


def test_recognises_a_supported_shape(client: TestClient, engine: StubEngine) -> None:
    engine.observations = [_observation("ok_sign")]

    response = _upload(client, png_bytes())
    body = response.json()

    assert response.status_code == 200
    assert body["state"] == "recognised"
    assert body["reading"]["shape"]["id"] == "ok_sign"
    assert body["reading"]["shape"]["token"] == "OK"
    assert body["hand"]["handedness"] == "Right"
    assert len(body["hand"]["landmarks"]) == 21
    assert body["timing"]["totalMs"] >= 0
    assert "confidence" not in body["reading"]


def test_json_data_uri_is_accepted(client: TestClient, engine: StubEngine) -> None:
    engine.observations = [_observation("peace_sign")]
    payload = "data:image/png;base64," + base64.b64encode(png_bytes()).decode()

    body = client.post("/api/v2/recognize", json={"image": payload}).json()

    assert body["state"] == "recognised"
    assert body["reading"]["shape"]["id"] == "peace_sign"


def test_no_hand_is_a_state_not_an_error(client: TestClient, engine: StubEngine) -> None:
    engine.observations = [_observation(None)]

    response = _upload(client, png_bytes())

    assert response.status_code == 200
    assert response.json()["state"] == "no_hand"
    assert response.json()["reading"] is None


def test_a_distant_hand_is_reported_as_too_far(client: TestClient, engine: StubEngine) -> None:
    engine.observations = [_observation("open_palm", span=0.05)]

    body = _upload(client, png_bytes()).json()

    assert body["state"] == "too_far"
    assert body["reading"] is None
    assert "closer" in body["message"]


def test_an_unmatched_shape_is_unknown_not_guessed(client: TestClient, engine: StubEngine) -> None:
    points = make_hand(**POSES["open_palm"])
    # Collapse the fingers onto the palm: a pose no rule describes well.
    points[[6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20]] = points[9]
    engine.observations = [Observation(present=True, points=points, span=0.5)]

    body = _upload(client, png_bytes()).json()

    assert body["state"] in {"unknown", "ambiguous"}
    assert body["reading"]["shape"] is None
    assert body["reading"]["reason"] in {"low_score", "close_call", "implausible_landmarks"}


def test_engine_failure_is_reported_not_swallowed(settings: Settings, repo: Repository) -> None:
    from accsyn.app import create_app

    class Exploding(StubEngine):
        def detect(self, rgb):  # noqa: ARG002 - deliberately fails
            raise RuntimeError("detector exploded with secret path C:/private")

    app = create_app(settings, repository=repo, engine=Exploding())
    # raise_server_exceptions=False so the response is what a real client sees.
    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.post(
            "/api/v2/recognize", files={"file": ("hand.png", png_bytes(), "image/png")}
        )

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "exploded" not in response.text
    assert "C:/private" not in response.text
    assert response.json()["error"]["requestId"]


# ------------------------------------------------------------------- refusals


def test_rejects_a_non_image(client: TestClient) -> None:
    response = _upload(client, b"GIF89a-not-really", "hand.gif")
    assert response.status_code == 415
    assert response.json()["error"]["code"] == "unsupported_media"


def test_rejects_an_oversized_frame(client: TestClient) -> None:
    big = png_bytes(1200, 1200)  # exceeds the 32 KiB frame limit in the fixture
    response = _upload(client, big)
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "payload_too_large"


def test_rejects_a_body_that_is_neither_multipart_nor_json(client: TestClient) -> None:
    response = client.post(
        "/api/v2/recognize", content=b"plain text", headers={"Content-Type": "text/plain"}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_body"


def test_rejects_json_without_an_image(client: TestClient) -> None:
    response = client.post("/api/v2/recognize", json={"frame": "nope"})
    assert response.status_code == 400


def test_unknown_endpoint_has_the_error_shape(client: TestClient) -> None:
    response = client.get("/api/v2/nothing-here")

    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "not_found"
    assert body["error"]["requestId"]


def test_security_headers_are_present(client: TestClient) -> None:
    response = client.get("/api/v2/health")

    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "no-referrer"
    assert "camera=(self)" in response.headers["Permissions-Policy"]
    assert response.headers["Cache-Control"] == "no-store"


def test_request_id_is_echoed_when_valid_and_replaced_when_absurd(client: TestClient) -> None:
    echoed = client.get("/api/v2/health", headers={"X-Request-Id": "abc12345"})
    assert echoed.headers["X-Request-Id"] == "abc12345"

    rejected = client.get("/api/v2/health", headers={"X-Request-Id": "x" * 400})
    assert rejected.headers["X-Request-Id"] != "x" * 400
    assert len(rejected.headers["X-Request-Id"]) == 32


# ---------------------------------------------------------------------- auth


def test_token_is_enforced_when_configured(settings: Settings, repo: Repository) -> None:
    secured = replace(settings, api_token="s3cret-token")
    app_settings = secured
    from accsyn.app import create_app

    app = create_app(app_settings, repository=repo, engine=StubEngine())
    with TestClient(app) as client:
        assert client.get("/api/v2/health").status_code == 200  # health stays open
        assert client.get("/api/v2/sessions").status_code == 401
        denied = client.get("/api/v2/sessions", headers={"Authorization": "Bearer wrong"})
        assert denied.status_code == 401
        allowed = client.get(
            "/api/v2/sessions", headers={"Authorization": "Bearer s3cret-token"}
        )
        assert allowed.status_code == 200


def test_recognize_also_requires_the_token(settings: Settings, repo: Repository) -> None:
    from accsyn.app import create_app

    app = create_app(replace(settings, api_token="t0ken"), repository=repo, engine=StubEngine())
    with TestClient(app) as client:
        response = client.post(
            "/api/v2/recognize", files={"file": ("hand.png", png_bytes(), "image/png")}
        )
        assert response.status_code == 401


# ------------------------------------------------------------------ sessions


def test_session_round_trip_through_http(client: TestClient) -> None:
    created = client.post("/api/v2/sessions", json={"title": "Practice"})
    assert created.status_code == 201
    session_id = created.json()["id"]

    entry = client.post(
        f"/api/v2/sessions/{session_id}/entries",
        json={"token": "HELLO", "shape": "open_palm", "score": 0.93},
    )
    assert entry.status_code == 201

    listing = client.get("/api/v2/sessions").json()["sessions"]
    assert listing[0]["entries"] == 1

    exported = client.get(f"/api/v2/sessions/{session_id}/export").json()
    assert exported["text"] == "HELLO"

    text = client.get(f"/api/v2/sessions/{session_id}/export?format=txt")
    assert text.headers["content-type"].startswith("text/plain")
    assert text.text.strip() == "HELLO"

    assert client.delete(f"/api/v2/sessions/{session_id}").status_code == 200
    assert client.get(f"/api/v2/sessions/{session_id}").status_code == 404


def test_entry_validation_rejects_an_overlong_token(client: TestClient) -> None:
    session_id = client.post("/api/v2/sessions", json={}).json()["id"]
    response = client.post(
        f"/api/v2/sessions/{session_id}/entries",
        json={"token": "X" * 200, "shape": "open_palm", "score": 0.5},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


# ------------------------------------------------------------- privacy gates


def test_capture_is_refused_when_the_operator_disabled_it(client: TestClient) -> None:
    response = client.post(
        "/api/v2/dataset/samples?label=open_palm",
        files={"file": ("hand.png", png_bytes(), "image/png")},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "capture_disabled"


def test_consent_and_capture_flow(settings: Settings, repo: Repository) -> None:
    from accsyn.app import create_app

    enabled = replace(settings, enable_dataset_capture=True)
    app = create_app(enabled, repository=repo, engine=StubEngine())
    with TestClient(app) as client:
        assert client.get("/api/v2/consent").json()["datasetCapture"] is False

        denied = client.post(
            "/api/v2/dataset/samples?label=open_palm",
            files={"file": ("hand.png", png_bytes(), "image/png")},
        )
        assert denied.status_code == 403
        assert denied.json()["error"]["code"] == "consent_required"

        client.put("/api/v2/consent", json={"datasetCapture": True})
        stored = client.post(
            "/api/v2/dataset/samples?label=open_palm&shape_id=open_palm",
            files={"file": ("hand.png", png_bytes(), "image/png")},
        )
        assert stored.status_code == 201
        assert stored.json()["stored"] is True

        duplicate = client.post(
            "/api/v2/dataset/samples?label=open_palm",
            files={"file": ("hand.png", png_bytes(), "image/png")},
        )
        assert duplicate.json()["duplicate"] is True

        summary = client.get("/api/v2/dataset").json()
        assert summary["counts"] == {"open_palm": 1}

        assert client.delete("/api/v2/dataset").status_code == 200
        assert client.get("/api/v2/dataset").json()["total"] == 0


# -------------------------------------------------------------------- models


def test_model_registry_and_promotion_over_http(client: TestClient) -> None:
    created = client.post(
        "/api/v2/models",
        json={"id": "geom-v2", "kind": "geometry", "status": "candidate",
              "provenance": {"source": "unit-test"}},
    )
    assert created.status_code == 201

    blocked = client.post("/api/v2/models/geom-v2/promote")
    assert blocked.status_code == 409

    client.post(
        "/api/v2/models/geom-v2/evaluations",
        json={"dataset": "synthetic-conformance", "samples": 60, "top1": 0.83},
    )
    promoted = client.post("/api/v2/models/geom-v2/promote")
    assert promoted.status_code == 200
    assert promoted.json()["status"] == "active"
    assert promoted.json()["provenance"]["source"] == "unit-test"


def test_unknown_model_is_404_over_http(client: TestClient) -> None:
    assert client.get("/api/v2/models/nope").status_code == 404


def test_scores_outside_zero_one_are_rejected(client: TestClient) -> None:
    client.post("/api/v2/models", json={"id": "m", "kind": "geometry", "status": "candidate"})
    response = client.post(
        "/api/v2/models/m/evaluations",
        json={"dataset": "x", "samples": 10, "top1": 1.4},
    )
    assert response.status_code == 422
