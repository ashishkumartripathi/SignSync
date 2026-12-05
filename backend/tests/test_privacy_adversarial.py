"""Adversarial security & privacy verification suite (Track 3.1).

Covers concurrency races (threading & multiprocessing), fault-injected crash
recovery, operator authorization & proxy spoofing, identifier & symlink bounds,
deletion lifecycle completeness, audit chain tamper/truncation/rotation, and
retention timezone/malformed-timestamp edge cases.
"""

from __future__ import annotations

import base64
import io
import json
import multiprocessing
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import app.dataset.store as store_mod
from app.config import Settings
from app.dataset.consent import ConsentError, ConsentLedger, validate_consent_identifier
from app.dataset.store import DatasetError, DatasetStore, validate_safe_identifier
from app.privacy_audit import AuditIntegrityError, SecurityAuditLog
from app.vision.hand_detector import HandObservation
from test_privacy_and_security import _img_b64, _isolated_settings, _wire_app
from test_vision import make_hand_landmarks


_OPEN_PALM = {
    "thumb": True,
    "index": True,
    "middle": True,
    "ring": True,
    "pinky": True,
}


class _PicklableHandDetector:
    """Deterministic picklable detector for threads and spawned worker processes."""

    def __init__(self, jitter_x: float = 0.0) -> None:
        self.jitter_x = jitter_x

    def detect(self, rgb: np.ndarray) -> HandObservation:
        pts = make_hand_landmarks(_OPEN_PALM).copy()
        pts[:, 0] = np.clip(pts[:, 0] + self.jitter_x, 0.05, 0.95)
        return HandObservation(present=True, landmarks=pts, handedness="Right", too_small=False)


def _mp_dataset_worker(
    data_dir_str: str,
    model_dir_str: str,
    worker_idx: int,
    count: int,
    result_queue: multiprocessing.Queue,
) -> None:
    cfg = Settings(
        model_dir=Path(model_dir_str),
        data_dir=Path(data_dir_str),
        enable_data_capture=True,
        operator_token="",
        dataset_retention_days=30,
    )
    det = _PicklableHandDetector(jitter_x=0.01 * worker_idx)
    store = DatasetStore(cfg, det)  # type: ignore[arg-type]
    saved_ids: list[str] = []
    errors: list[str] = []
    for i in range(count):
        arr = np.full((120, 120, 3), ((worker_idx * 37 + i * 11) % 240, 90, 140), dtype=np.uint8)
        try:
            res = store.add_sample(
                dataset_id="mp_ds",
                label="Hello",
                rgb=arr,
                consent_granted=True,
                subject_id=f"subj_{worker_idx}",
                session_id=f"sess_{worker_idx}_{i}",
                allow_duplicates=True,
            )
            saved_ids.append(res["sample_id"])
        except Exception as exc:  # pragma: no cover - asserted empty by parent
            errors.append(repr(exc))
    result_queue.put((worker_idx, saved_ids, errors))


def _mp_audit_worker(
    data_dir_str: str,
    hmac_key: str,
    worker_idx: int,
    count: int,
    result_queue: multiprocessing.Queue,
) -> None:
    audit = SecurityAuditLog(Path(data_dir_str), hmac_key=hmac_key)
    errors: list[str] = []
    for i in range(count):
        try:
            audit.record(
                event_type="dataset_capture",
                outcome="saved",
                actor=f"worker_{worker_idx}",
                details={"seq": i},
            )
        except Exception as exc:  # pragma: no cover
            errors.append(repr(exc))
    result_queue.put((worker_idx, errors))


# ---------------------------------------------------------------------------
# Section A: Consent vs. Withdrawal Races & Capture Atomicity
# ---------------------------------------------------------------------------


def test_toctou_slow_detector_blocked_when_consent_withdrawn_mid_capture(tmp_path: Path):
    cfg = _isolated_settings(tmp_path)
    in_detect = threading.Event()
    proceed_detect = threading.Event()

    class _SlowRacyDetector:
        def detect(self, rgb: np.ndarray) -> HandObservation:
            in_detect.set()
            proceed_detect.wait(timeout=3.0)
            return HandObservation(
                present=True,
                landmarks=make_hand_landmarks(_OPEN_PALM),
                handedness="Right",
                too_small=False,
            )

    store = DatasetStore(cfg, _SlowRacyDetector())  # type: ignore[arg-type]
    store.consent.grant_consent(subject_id="p_toctou", purpose="landmark_training")
    arr = np.full((120, 120, 3), (110, 130, 150), dtype=np.uint8)
    capture_exc: list[Exception] = []

    def _run_capture() -> None:
        try:
            store.add_sample(
                dataset_id="ds_race",
                label="Hello",
                rgb=arr,
                consent_granted=True,
                subject_id="p_toctou",
            )
        except Exception as exc:
            capture_exc.append(exc)

    t = threading.Thread(target=_run_capture)
    t.start()
    assert in_detect.wait(timeout=2.0)

    # Concurrent withdrawal + deletion completes while slow detection was running
    store.consent.withdraw_consent(subject_id="p_toctou", reason="revoked_mid_frame")
    store.delete_subject_data("p_toctou")
    proceed_detect.set()
    t.join(timeout=5.0)

    assert len(capture_exc) == 1
    assert isinstance(capture_exc[0], DatasetError)
    assert capture_exc[0].code == "consent_withdrawn"
    assert store.get_dataset_summary("ds_race")["total_samples"] == 0
    ds_dir = cfg.data_dir / "raw" / "ds_race"
    if ds_dir.exists():
        assert list(ds_dir.rglob("*.png")) == []


def test_parallel_capture_and_withdrawal_settlement_leaves_zero_subject_artifacts(tmp_path: Path):
    cfg = _isolated_settings(tmp_path)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    store.consent.grant_consent(subject_id="race_user", purpose="landmark_training")

    barrier = threading.Barrier(7)
    errors: list[Exception] = []

    def _capturer(tid: int) -> None:
        barrier.wait(timeout=3.0)
        for i in range(6):
            arr = np.full((120, 120, 3), (30 + tid * 15, 70 + i * 10, 120), dtype=np.uint8)
            try:
                store.add_sample(
                    dataset_id="ds_threads",
                    label="Help",
                    rgb=arr,
                    consent_granted=True,
                    subject_id="race_user",
                    session_id=f"s_{tid}_{i}",
                    allow_duplicates=True,
                )
            except DatasetError as exc:
                if exc.code != "consent_withdrawn":
                    errors.append(exc)

    def _withdrawer() -> None:
        barrier.wait(timeout=3.0)
        time.sleep(0.015)
        store.consent.withdraw_consent(subject_id="race_user", reason="race_test")
        store.delete_subject_data("race_user")

    threads = [threading.Thread(target=_capturer, args=(k,)) for k in range(6)]
    w_thread = threading.Thread(target=_withdrawer)
    for th in threads:
        th.start()
    w_thread.start()
    for th in threads:
        th.join(timeout=10.0)
    w_thread.join(timeout=10.0)

    assert errors == []
    # Post-withdrawal capture is always strictly blocked
    with pytest.raises(DatasetError) as post_exc:
        store.add_sample(
            dataset_id="ds_threads",
            label="Help",
            rgb=np.full((120, 120, 3), (200, 100, 50), dtype=np.uint8),
            consent_granted=True,
            subject_id="race_user",
        )
    assert post_exc.value.code == "consent_withdrawn"

    # A withdrawal-triggered wipe leaves zero residual PNG or manifest entries for race_user
    store.delete_subject_data("race_user")
    records = store.load_feature_records("ds_threads")
    assert all(r.get("subject_id") != "race_user" for r in records)
    assert list((cfg.data_dir / "raw" / "ds_threads").rglob("*.png")) == []


def test_concurrent_duplicate_image_captures_allow_exactly_one(tmp_path: Path):
    cfg = _isolated_settings(tmp_path)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    arr = np.full((120, 120, 3), (88, 99, 111), dtype=np.uint8)
    barrier = threading.Barrier(6)
    outcomes: list[str] = []
    lock = threading.Lock()

    def _worker() -> None:
        barrier.wait(timeout=3.0)
        try:
            store.add_sample(
                dataset_id="ds_dedup",
                label="Yes",
                rgb=arr,
                consent_granted=True,
                subject_id="p_dedup",
                allow_duplicates=False,
            )
            with lock:
                outcomes.append("saved")
        except DatasetError as exc:
            with lock:
                outcomes.append(exc.code)

    workers = [threading.Thread(target=_worker) for _ in range(6)]
    for w in workers:
        w.start()
    for w in workers:
        w.join(timeout=10.0)

    assert outcomes.count("saved") == 1
    assert outcomes.count("duplicate_image") == 5
    assert store.get_dataset_summary("ds_dedup")["total_samples"] == 1
    assert len(list((cfg.data_dir / "raw" / "ds_dedup").rglob("*.png"))) == 1


def test_fault_injection_mid_manifest_write_leaves_no_orphan_png(tmp_path: Path, monkeypatch):
    cfg = _isolated_settings(tmp_path)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    real_append = store_mod.append_fsync_line

    def _failing_manifest_append(path: Path, line: str, encoding: str = "utf-8") -> None:
        if path.name == "manifest.jsonl":
            raise OSError("Simulated disk full during manifest append")
        real_append(path, line, encoding=encoding)

    monkeypatch.setattr(store_mod, "append_fsync_line", _failing_manifest_append)
    arr = np.full((120, 120, 3), (45, 95, 145), dtype=np.uint8)

    with pytest.raises(OSError, match="Simulated disk full"):
        store.add_sample(
            dataset_id="ds_fault",
            label="No",
            rgb=arr,
            consent_granted=True,
            subject_id="p_fault",
        )

    ds_dir = cfg.data_dir / "raw" / "ds_fault"
    assert list(ds_dir.rglob("*.png")) == []
    assert list(ds_dir.rglob("*.tmp")) == []
    assert not (ds_dir / "manifest.jsonl").exists()


# ---------------------------------------------------------------------------
# Section B: Real Multi-Process File Locking Verification
# ---------------------------------------------------------------------------


def test_multiprocess_dataset_captures_and_audit_chain_remain_intact(tmp_path: Path):
    cfg = _isolated_settings(tmp_path, audit_hmac_key="mp-rotation-secret")
    ctx = multiprocessing.get_context("spawn")

    ds_queue: multiprocessing.Queue = ctx.Queue()
    ds_procs = [
        ctx.Process(
            target=_mp_dataset_worker,
            args=(str(cfg.data_dir), str(cfg.model_dir), idx, 4, ds_queue),
        )
        for idx in range(4)
    ]
    for p in ds_procs:
        p.start()
    for p in ds_procs:
        p.join(timeout=30.0)
        assert p.exitcode == 0

    total_saved = []
    for _ in range(4):
        _, saved_ids, errors = ds_queue.get(timeout=5.0)
        assert errors == []
        total_saved.extend(saved_ids)

    assert len(total_saved) == 16
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    summary = store.get_dataset_summary("mp_ds")
    assert summary["total_samples"] == 16
    assert summary["subject_count"] == 4
    assert len(list((cfg.data_dir / "raw" / "mp_ds").rglob("*.png"))) == 16

    # Verify concurrent multi-process HMAC audit writes form one unbroken linear chain
    aud_queue: multiprocessing.Queue = ctx.Queue()
    aud_procs = [
        ctx.Process(
            target=_mp_audit_worker,
            args=(str(cfg.data_dir), "mp-rotation-secret", idx, 6, aud_queue),
        )
        for idx in range(4)
    ]
    for p in aud_procs:
        p.start()
    for p in aud_procs:
        p.join(timeout=30.0)
        assert p.exitcode == 0

    for _ in range(4):
        _, errors = aud_queue.get(timeout=5.0)
        assert errors == []

    audit = SecurityAuditLog(cfg.data_dir, hmac_key="mp-rotation-secret")
    check = audit.verify_chain(require_hmac=True)
    assert check["chain_intact"] is True
    assert check["hmac_verified"] is True
    assert check["total_events"] == 24
    assert check["error"] is None


# ---------------------------------------------------------------------------
# Section C: Operator Authorization & Spoofing Edge Cases
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "header_name,header_val",
    [
        ("x-forwarded-for", "203.0.113.5"),
        ("forwarded", "for=203.0.113.5;proto=https"),
        ("x-real-ip", "198.51.100.1"),
        ("true-client-ip", "198.51.100.2"),
        ("cf-connecting-ip", "198.51.100.3"),
        ("x-forwarded-host", "evil.example.com"),
        ("x-forwarded-proto", "https"),
    ],
)
def test_loopback_proxy_headers_rejected_when_operator_token_unset(
    tmp_path: Path, header_name: str, header_val: str
):
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token="")
    app, _ = _wire_app(cfg)
    with TestClient(app) as client:
        res = client.get("/api/v1/dataset", headers={header_name: header_val})
        assert res.status_code == 403
        assert res.json()["error"]["code"] == "operator_auth_required"


def test_bearer_token_rejects_malformed_auth_headers(tmp_path: Path):
    secret = "strong-op-token-xyz"
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token=secret)
    app, _ = _wire_app(cfg)
    with TestClient(app) as client:
        for bad_header in (
            "",
            "Bearer",
            "Bearer ",
            f"Basic {secret}",
            f"Token {secret}",
            f"Bearer {secret}extra",
            "Bearer " + ("x" * 2048),
        ):
            headers = {"Authorization": bad_header} if bad_header else {}
            res = client.post("/api/v1/dataset/retention/purge", json={"dry_run": True}, headers=headers)
            assert res.status_code == 403
            assert res.json()["error"]["code"] == "operator_auth_required"

        ok = client.post(
            "/api/v1/dataset/retention/purge",
            json={"dry_run": True},
            headers={"Authorization": f"Bearer {secret}"},
        )
        assert ok.status_code == 200


# ---------------------------------------------------------------------------
# Section D: Path Traversal, Identifier Bypasses & Symlinks
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "bad_id",
    [
        "p01\n",
        "p01\r\n",
        "p01\x00",
        "../escape",
        "..\\escape",
        "a/b",
        "a\\b",
        ".",
        "..",
        "CON",
        "con",
        "NUL",
        "COM1",
        "LPT9",
        "..",
        "%2e%2e",
        "ｐ０１",  # Fullwidth Unicode digits
        "a" * 65,
        "",
        "bad id",
    ],
)
def test_strict_identifier_validation_blocks_newlines_unicode_reserved_and_traversal(bad_id: str):
    with pytest.raises(DatasetError) as ds_exc:
        validate_safe_identifier(bad_id, "dataset_id")
    assert ds_exc.value.code == "invalid_identifier"

    with pytest.raises(ConsentError) as c_exc:
        validate_consent_identifier(bad_id, "subject_id")
    assert c_exc.value.code == "invalid_identifier"


def test_trailing_newline_identifier_rejected_by_api_even_without_consent(tmp_path: Path):
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token="")
    app, _ = _wire_app(cfg)
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/dataset/samples",
            json={
                "dataset_id": "ds1\n",
                "label": "Hello",
                "subject_id": "p01\n",
                "consent_granted": False,
                "image_base64": f"data:image/png;base64,{_img_b64()}",
            },
        )
        assert res.status_code == 400
        assert res.json()["error"]["code"] == "invalid_identifier"


def test_symlink_rejection_in_store_and_audit(tmp_path: Path, monkeypatch):
    cfg = _isolated_settings(tmp_path)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    outside = tmp_path / "outside_secret_dir"
    outside.mkdir()
    (cfg.data_dir / "raw").mkdir(parents=True, exist_ok=True)
    link_path = cfg.data_dir / "raw" / "linked_ds"

    real_symlink_created = False
    try:
        os.symlink(str(outside), str(link_path), target_is_directory=True)
        real_symlink_created = True
    except (OSError, NotImplementedError):
        real_symlink_created = False

    if real_symlink_created:
        # Symlink dataset is skipped from listings and rejected on direct access
        assert store.list_datasets() == []
        with pytest.raises(DatasetError, match="Symlink"):
            store.get_dataset_summary("linked_ds")

    # Also validate symlink rejection deterministically even if OS restricts symlink creation
    orig_is_symlink = Path.is_symlink

    def _fake_symlink(self: Path) -> bool:
        if self.name == "evil_link":
            return True
        return orig_is_symlink(self)

    monkeypatch.setattr(Path, "is_symlink", _fake_symlink)
    with pytest.raises(DatasetError, match="Symlink"):
        store._dataset_dir("evil_link")

    audit = SecurityAuditLog(cfg.data_dir)
    monkeypatch.setattr(
        Path,
        "is_symlink",
        lambda self: self.name == "security_audit.jsonl" or orig_is_symlink(self),
    )
    with pytest.raises(ValueError, match="Symlink"):
        audit.record(event_type="dataset_accessed", outcome="listed")


# ---------------------------------------------------------------------------
# Section E: Deletion Lifecycle & Stale Temporary Files
# ---------------------------------------------------------------------------


def test_deletion_lifecycle_status_and_stale_tmp_resilience(tmp_path: Path):
    cfg = _isolated_settings(tmp_path)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]
    s1 = store.add_sample(
        dataset_id="ds_del",
        label="Help",
        rgb=np.full((120, 120, 3), (60, 120, 180), dtype=np.uint8),
        consent_granted=True,
        subject_id="p_del",
    )
    # Plant stale residual temp file from an interrupted atomic rewrite
    stale_tmp = cfg.data_dir / "raw" / "ds_del" / "manifest.jsonl.tmp"
    stale_tmp.write_text('{"corrupt": ', encoding="utf-8")

    summary = store.get_dataset_summary("ds_del")
    assert summary["total_samples"] == 1

    del_res = store.delete_sample("ds_del", s1["sample_id"])
    assert del_res["deleted_samples"] == 1
    assert del_res["deleted_images"] == 1
    assert del_res["deletion_lifecycle"]["status"] == "completed"
    assert del_res["deletion_lifecycle"]["local_raw_and_manifest"] == "deleted"
    assert (
        del_res["deletion_lifecycle"]["previously_trained_models"]
        == "externally_retained_requires_retrain"
    )
    assert list((cfg.data_dir / "raw" / "ds_del").rglob("*.png")) == []


# ---------------------------------------------------------------------------
# Section F: Audit Log Corruption, Schema Injection, Replay & Key Rotation
# ---------------------------------------------------------------------------


def test_audit_fail_closed_on_truncated_line_and_rejects_schema_or_replay(tmp_path: Path):
    audit = SecurityAuditLog(tmp_path / "aud", hmac_key="secret-k1")
    e1 = audit.record(event_type="consent_granted", outcome="granted", details={"subject_id": "p1"})
    e2 = audit.record(event_type="dataset_capture", outcome="saved", details={"subject_id": "p1"})

    # Duplicate event_id replay must be caught even before hash check
    lines = audit.log_path.read_text(encoding="utf-8").splitlines()
    tampered_extra = json.loads(lines[0])
    tampered_extra["injected_field"] = "override"
    audit.log_path.write_text(json.dumps(tampered_extra) + "\n" + lines[1] + "\n", encoding="utf-8")
    res_extra = audit.verify_chain(require_hmac=True)
    assert res_extra["chain_intact"] is False
    assert "unexpected_schema_keys" in str(res_extra["error"])

    # Restore valid lines, then append duplicate-event_id line with chained prev_hash
    e1_dict = dict(e1)
    e2_dict = dict(e2)
    audit.log_path.write_text(
        json.dumps(e1_dict) + "\n" + json.dumps(e2_dict) + "\n", encoding="utf-8"
    )
    dup_line = dict(e1_dict)
    dup_line["prev_hash"] = e2_dict["entry_hash"]
    audit.log_path.write_text(
        audit.log_path.read_text(encoding="utf-8") + json.dumps(dup_line) + "\n",
        encoding="utf-8",
    )
    res_dup = audit.verify_chain(require_hmac=True)
    assert res_dup["chain_intact"] is False
    assert "duplicate_event_id" in str(res_dup["error"])

    # Truncated trailing line must fail closed when recording new events (never reset to 0*64)
    audit.log_path.write_text(
        json.dumps(e1_dict) + '\n{"event_id": "truncated',
        encoding="utf-8",
    )
    res_trunc = audit.verify_chain(require_hmac=True)
    assert res_trunc["chain_intact"] is False
    assert "corrupt_json" in str(res_trunc["error"])
    with pytest.raises(AuditIntegrityError):
        audit.record(event_type="consent_withdrawn", outcome="withdrawn")


def test_audit_hmac_key_rotation_verifies_historical_and_new_entries(tmp_path: Path):
    data_dir = tmp_path / "rot"
    k1 = "audit-key-generation-1"
    k2 = "audit-key-generation-2"

    audit_v1 = SecurityAuditLog(data_dir, hmac_key=k1)
    audit_v1.record(event_type="consent_granted", outcome="granted", details={"subject_id": "p1"})
    audit_v1.record(event_type="dataset_capture", outcome="saved", details={"subject_id": "p1"})

    # Rotate to k2 while keeping k1 in previous_hmac_keys
    audit_v2 = SecurityAuditLog(data_dir, hmac_key=k2, previous_hmac_keys=(k1,))
    audit_v2.record(event_type="consent_withdrawn", outcome="withdrawn", details={"subject_id": "p1"})
    audit_v2.record(event_type="dataset_subject_deleted", outcome="deleted", details={"subject_id": "p1"})

    verified = audit_v2.verify_chain(require_hmac=True)
    assert verified["chain_intact"] is True
    assert verified["hmac_verified"] is True
    assert verified["total_events"] == 4
    assert len(verified["key_ids_seen"]) == 2
    assert verified["error"] is None

    # Dropping k1 must fail HMAC verification for historical v1 events
    audit_missing_old = SecurityAuditLog(data_dir, hmac_key=k2)
    unverified = audit_missing_old.verify_chain(require_hmac=True)
    assert unverified["chain_intact"] is True
    assert unverified["hmac_verified"] is False
    assert "hmac_mismatch" in str(unverified["error"])


# ---------------------------------------------------------------------------
# Section G: Retention Timezones, Boundaries & Malformed Timestamps
# ---------------------------------------------------------------------------


def test_retention_normalizes_timezones_and_reports_malformed_timestamps(tmp_path: Path):
    cfg = _isolated_settings(tmp_path, retention_days=30)
    store = DatasetStore(cfg, _PicklableHandDetector())  # type: ignore[arg-type]

    for i in range(4):
        store.add_sample(
            dataset_id="ds_tz",
            label="Yes",
            rgb=np.full((100, 100, 3), (20 + i * 35, 90, 150), dtype=np.uint8),
            consent_granted=True,
            subject_id="p_tz",
            allow_duplicates=True,
        )

    now_utc = datetime(2026, 6, 1, 12, 0, 0, tzinfo=timezone.utc)
    manifest = cfg.data_dir / "raw" / "ds_tz" / "manifest.jsonl"
    rows = [json.loads(line) for line in manifest.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert len(rows) == 4

    # Row 0: Z suffix, 40 days old (expired)
    rows[0]["created_at"] = (now_utc - timedelta(days=40)).strftime("%Y-%m-%dT%H:%M:%SZ")
    # Row 1: +05:30 offset representing 30 days + 2 hours ago in UTC (expired)
    rows[1]["created_at"] = (
        (now_utc - timedelta(days=30, hours=2))
        .astimezone(timezone(timedelta(hours=5, minutes=30)))
        .isoformat()
    )
    # Row 2: -08:00 offset representing 29 days ago (kept)
    rows[2]["created_at"] = (
        (now_utc - timedelta(days=29))
        .astimezone(timezone(timedelta(hours=-8)))
        .isoformat()
    )
    # Row 3: malformed timestamp (kept conservatively AND explicitly reported)
    rows[3]["created_at"] = "corrupt-date-value"

    manifest.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")

    dry = store.purge_expired_samples(retention_days=30, dry_run=True, now=now_utc)
    assert dry["expired_samples"] == 2
    assert dry["deleted_samples"] == 0
    assert dry["malformed_timestamp_count"] == 1
    assert dry["malformed_samples"][0]["sample_id"] == rows[3]["sample_id"]
    assert store.get_dataset_summary("ds_tz")["total_samples"] == 4

    live = store.purge_expired_samples(retention_days=30, dry_run=False, now=now_utc)
    assert live["expired_samples"] == 2
    assert live["deleted_samples"] == 2
    assert live["deleted_images"] == 2
    assert live["malformed_timestamp_count"] == 1
    assert store.get_dataset_summary("ds_tz")["total_samples"] == 2
    remaining_ids = {r["sample_id"] for r in store.load_feature_records("ds_tz")}
    assert remaining_ids == {rows[2]["sample_id"], rows[3]["sample_id"]}
