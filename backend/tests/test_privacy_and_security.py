"""Security, privacy, consent, retention, deletion, proxy-guard & HMAC audit tests."""

from __future__ import annotations

import base64
import io
import json
import logging
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings
from app.dataset.store import DatasetError, DatasetStore
from app.main import create_app
from app.model_registry import ModelRegistry
from app.privacy_audit import SecurityAuditLog
from conftest import StubService
from test_training_and_dataset import _StubHandDetector
from test_vision import make_hand_landmarks


def _img_b64(color: tuple[int, int, int] = (120, 140, 160)) -> str:
    arr = np.full((140, 140, 3), color, dtype=np.uint8)
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _isolated_settings(
    tmp_path: Path,
    *,
    enable_data_capture: bool = True,
    operator_token: str = "signsync-op-secret-9999",
    retention_days: int = 30,
    audit_hmac_key: str = "",
) -> Settings:
    src_models = Path(__file__).resolve().parent.parent / "models"
    dst_models = tmp_path / "models"
    if not dst_models.exists():
        shutil.copytree(src_models, dst_models)
    return Settings(
        model_dir=dst_models,
        data_dir=tmp_path / "data",
        enable_data_capture=enable_data_capture,
        operator_token=operator_token,
        dataset_retention_days=retention_days,
        audit_hmac_key=audit_hmac_key,
        static_dir=None,
        log_json=False,
        log_level="CRITICAL",
        inference_workers=1,
    )


def _wire_app(cfg: Settings):
    svc = StubService(settings=cfg)
    det = _StubHandDetector()
    svc.dataset_store = DatasetStore(cfg, det)  # type: ignore[attr-defined]
    svc.registry = ModelRegistry(cfg.model_dir).load()  # type: ignore[attr-defined]
    return create_app(cfg, service=svc), det


def test_collection_and_privacy_routes_disabled_by_default_no_disk_writes(tmp_path: Path):
    cfg = _isolated_settings(tmp_path, enable_data_capture=False, operator_token="")
    app, _ = _wire_app(cfg)
    with TestClient(app) as client:
        for method, path, body in (
            ("GET", "/api/v1/dataset", None),
            ("POST", "/api/v1/dataset/consent/grant", {"subject_id": "p01", "purpose": "landmark_training"}),
            ("GET", "/api/v1/dataset/consent/p01", None),
            ("POST", "/api/v1/dataset/consent/withdraw", {"subject_id": "p01"}),
            ("POST", "/api/v1/dataset/retention/purge", {}),
            ("DELETE", "/api/v1/dataset/ds1/samples/s1", None),
            ("DELETE", "/api/v1/dataset/subjects/p01", None),
            ("GET", "/api/v1/audit/events", None),
            ("POST", "/api/v1/models/signary-cnn-v1/promote", None),
        ):
            r = client.request(method, path, json=body)
            assert r.status_code == 403, f"Expected 403 for {method} {path}, got {r.status_code}"
            assert r.json()["error"]["code"] == "dataset_capture_disabled"
        assert not cfg.data_dir.exists()


def test_operator_bearer_and_reverse_proxy_spoof_guard(tmp_path: Path):
    token = "secret-signsync-operator-token"
    hmac_key = "audit-signing-secret-xyz"
    cfg = _isolated_settings(
        tmp_path,
        enable_data_capture=True,
        operator_token=token,
        audit_hmac_key=hmac_key,
    )
    app, _ = _wire_app(cfg)
    with TestClient(app) as client:
        assert client.get("/api/v1/dataset").status_code == 403
        bad = client.delete(
            "/api/v1/dataset/subjects/p01",
            headers={"Authorization": "Bearer wrong-token"},
        )
        assert bad.status_code == 403
        assert bad.json()["error"]["code"] == "operator_auth_required"

        ok = client.get("/api/v1/dataset", headers={"Authorization": f"Bearer {token}"})
        assert ok.status_code == 200

        r_audit = client.get("/api/v1/audit/events", headers={"Authorization": f"Bearer {token}"})
        assert r_audit.status_code == 200
        assert r_audit.json()["chainIntact"] is True
        assert r_audit.json()["hmacVerified"] is True
        assert r_audit.json()["hmacMode"] == "hmac-sha256"

        audit_text = (cfg.data_dir / "audit" / "security_audit.jsonl").read_text(encoding="utf-8")
        assert token not in audit_text
        assert hmac_key not in audit_text
        assert "wrong-token" not in audit_text
        assert "denied_invalid_token" in audit_text
        assert "granted_token" in audit_text

    # When operator_token is empty, spoofed forwarding proxy headers MUST fail closed
    cfg_no_tok = _isolated_settings(tmp_path / "no_tok", enable_data_capture=True, operator_token="")
    app_nt, _ = _wire_app(cfg_no_tok)
    with TestClient(app_nt) as client_nt:
        for hdr in ({"X-Forwarded-For": "203.0.113.5"}, {"Forwarded": "for=203.0.113.5"}):
            spoofed = client_nt.get("/api/v1/dataset", headers=hdr)
            assert spoofed.status_code == 403
            assert spoofed.json()["error"]["code"] == "operator_auth_required"


def test_purpose_consent_withdrawal_blocking_deletion_and_reconsent(tmp_path: Path):
    token = "op-tok-consent"
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token=token)
    headers = {"Authorization": f"Bearer {token}"}
    b64_a = _img_b64((50, 90, 130))
    b64_b = _img_b64((80, 120, 160))

    app, stub = _wire_app(cfg)
    with TestClient(app) as client:
        # 1. Missing consent blocked
        r_no = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "open_palm",
                "subject_id": "p01",
                "consent_granted": False,
                "image_base64": b64_a,
            },
        )
        assert r_no.status_code == 403
        assert r_no.json()["error"]["code"] == "consent_required"

        # 2. Invalid purpose rejected + strict purpose isolation check
        r_bad_p = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "open_palm",
                "subject_id": "p01",
                "consent_granted": True,
                "consent_purpose": "commercial_profiling",
                "image_base64": b64_a,
            },
        )
        assert r_bad_p.status_code == 400
        assert r_bad_p.json()["error"]["code"] == "invalid_consent_purpose"

        assert (
            client.post(
                "/api/v1/dataset/consent/grant",
                headers=headers,
                json={
                    "subject_id": "p_scope",
                    "purpose": "landmark_training",
                    "consent_version": "1.0",
                    "dataset_id": "pilot_v1",
                },
            ).status_code
            == 201
        )
        consent_ledger = app.state.service.dataset_store.consent
        with pytest.raises(Exception, match="lacks active consent specifically for purpose 'temporal_training'"):
            consent_ledger.verify_active_purpose(
                subject_id="p_scope", purpose="temporal_training", dataset_id="pilot_v1"
            )

        # 3. Capture two participants (p01 + p02)
        stub.next_pts = make_hand_landmarks({"thumb": True, "index": True, "middle": True, "ring": True, "pinky": True})
        r_p1 = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "open_palm",
                "subject_id": "p01",
                "consent_granted": True,
                "consent_purpose": "gesture_evaluation",
                "consent_version": "2.0",
                "image_base64": b64_a,
            },
        )
        assert r_p1.status_code == 201
        assert r_p1.json()["saved"]["consent_id"].startswith("cns_")

        stub.next_pts = make_hand_landmarks({"thumb": False, "index": False, "middle": False, "ring": False, "pinky": False})
        r_p2 = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "closed_fist",
                "subject_id": "p02",
                "consent_granted": True,
                "consent_purpose": "gesture_evaluation",
                "image_base64": b64_b,
            },
        )
        assert r_p2.status_code == 201

        # 4. Withdraw p01 -> cascading PNG + manifest deletion, leaves p02 untouched
        r_wd = client.post(
            "/api/v1/dataset/consent/withdraw",
            headers=headers,
            json={"subject_id": "p01", "reason": "user_withdrew", "delete_existing_data": True},
        )
        assert r_wd.status_code == 200
        assert r_wd.json()["deletion"]["deleted_samples"] == 1
        assert r_wd.json()["deletion"]["deleted_images"] == 1
        remaining = app.state.service.dataset_store.load_feature_records("pilot_v1")
        assert len(remaining) == 1 and remaining[0]["subject_id"] == "p02"
        assert list((cfg.data_dir / "raw" / "pilot_v1" / "open_palm").glob("*.png")) == []

        # 5. Post-withdrawal capture blocked unless allow_reconsent=True
        stub.next_pts = make_hand_landmarks({"thumb": True, "index": True, "middle": False, "ring": False, "pinky": True})
        r_blocked = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "i_love_you",
                "subject_id": "p01",
                "consent_granted": True,
                "consent_purpose": "gesture_evaluation",
                "image_base64": _img_b64((90, 90, 90)),
            },
        )
        assert r_blocked.status_code == 403
        assert r_blocked.json()["error"]["code"] == "consent_withdrawn"

        r_reconsent = client.post(
            "/api/v1/dataset/samples",
            headers=headers,
            json={
                "dataset_id": "pilot_v1",
                "label": "i_love_you",
                "subject_id": "p01",
                "consent_granted": True,
                "consent_purpose": "gesture_evaluation",
                "allow_reconsent": True,
                "image_base64": _img_b64((95, 95, 95)),
            },
        )
        assert r_reconsent.status_code == 201

        # 6. Single-sample deletion & repeat 404
        p02_id = r_p2.json()["saved"]["sample_id"]
        assert client.delete(f"/api/v1/dataset/pilot_v1/samples/{p02_id}", headers=headers).status_code == 200
        assert client.delete(f"/api/v1/dataset/pilot_v1/samples/{p02_id}", headers=headers).status_code == 404


def test_retention_purge_and_atomic_tmp_recovery(tmp_path: Path):
    token = "op-ret-tok"
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token=token, retention_days=14)
    headers = {"Authorization": f"Bearer {token}"}

    app, stub = _wire_app(cfg)
    with TestClient(app) as client:
        store = app.state.service.dataset_store

        stub.next_pts = make_hand_landmarks({"thumb": True, "index": True, "middle": True, "ring": True, "pinky": True})
        s_old = store.add_sample(
            dataset_id="ret_ds",
            label="open_palm",
            rgb=np.full((140, 140, 3), 100, dtype=np.uint8),
            consent_granted=True,
            subject_id="subj_old",
        )
        stub.next_pts = make_hand_landmarks({"thumb": False, "index": False, "middle": False, "ring": False, "pinky": False})
        s_fresh = store.add_sample(
            dataset_id="ret_ds",
            label="closed_fist",
            rgb=np.full((140, 140, 3), 150, dtype=np.uint8),
            consent_granted=True,
            subject_id="subj_new",
        )

        # Simulate stale temporary manifest file left behind by an interrupted prior write
        manifest_path = cfg.data_dir / "raw" / "ret_ds" / "manifest.jsonl"
        manifest_path.with_suffix(".jsonl.tmp").write_text("corrupt_interrupted_tmp\n", encoding="utf-8")

        rows = [json.loads(line) for line in manifest_path.read_text(encoding="utf-8").splitlines() if line.strip()]
        rows[0]["created_at"] = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        manifest_path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")

        # Negative test: invalid retention_days < 1
        with pytest.raises(DatasetError):
            store.purge_expired_samples(retention_days=0)

        dry = client.post("/api/v1/dataset/retention/purge", headers=headers, json={"dry_run": True}).json()
        assert dry["dry_run"] is True
        assert dry["expired_samples"] == 1
        assert dry["deleted_samples"] == 0

        live = client.post("/api/v1/dataset/retention/purge", headers=headers, json={"dry_run": False}).json()
        assert live["deleted_samples"] == 1
        assert live["deleted_images"] == 1
        assert not (cfg.data_dir / "raw" / "ret_ds" / "open_palm" / f"{s_old['sample_id']}.png").exists()
        assert (cfg.data_dir / "raw" / "ret_ds" / "closed_fist" / f"{s_fresh['sample_id']}.png").exists()
        assert len(store.load_feature_records("ret_ds")) == 1


def test_inference_zero_write_and_hmac_audit_tamper_detection(tmp_path: Path, caplog):
    hmac_key = "super-secret-audit-hmac-key"
    cfg = _isolated_settings(
        tmp_path,
        enable_data_capture=False,
        operator_token="",
        audit_hmac_key=hmac_key,
    )
    app, _ = _wire_app(cfg)
    with caplog.at_level(logging.INFO):
        with TestClient(app) as client:
            b64 = _img_b64((75, 115, 155))
            assert client.post("/api/v1/predict/frame", json={"image": f"data:image/png;base64,{b64}"}).status_code == 200
            assert client.post("/api/v1/predict/frame", json={"image": "bad"}).status_code == 422
            assert not cfg.data_dir.exists()
            log_dump = "\n".join(r.getMessage() for r in caplog.records)
            assert b64[:32] not in log_dump

    # Audit sanitization + keyed HMAC verification + tampering checks
    audit = SecurityAuditLog(tmp_path / "audit_test", hmac_key=hmac_key)
    audit.record(
        event_type="dataset_capture",
        outcome="saved",
        details={
            "dataset_id": "ds1",
            "image_base64": "SENSITIVE_B64",
            "feature_vector": list(range(79)),
            "landmarks": [[0.1, 0.2, 0.3]],
            "token": "LEAK_TOKEN",
            "hmac_key": hmac_key,
        },
    )
    audit.record(event_type="consent_withdrawn", outcome="withdrawn", details={"subject_id": "p01"})

    raw_text = audit.log_path.read_text(encoding="utf-8")
    assert "SENSITIVE_B64" not in raw_text
    assert "LEAK_TOKEN" not in raw_text
    assert hmac_key not in raw_text

    ok_res = audit.verify_chain(require_hmac=True)
    assert ok_res["chain_intact"] is True
    assert ok_res["hmac_verified"] is True
    assert ok_res["total_events"] == 2

    # Wrong HMAC key must fail verification
    wrong_key_res = audit.verify_chain(hmac_key="wrong-key", require_hmac=True)
    assert wrong_key_res["hmac_verified"] is False
    assert "hmac_mismatch" in str(wrong_key_res["error"])

    # Modification without key breaks chain check
    lines = audit.log_path.read_text(encoding="utf-8").splitlines()
    first = json.loads(lines[0])
    first["outcome"] = "forged_outcome"
    lines[0] = json.dumps(first)
    audit.log_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    tampered = audit.verify_chain(require_hmac=True)
    assert tampered["chain_intact"] is False
