"""Recording session lifecycle & synthetic session/sample helpers (Track 4)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .consent import ConsentError, ConsentLedger, validate_consent_purpose, validate_consent_version
from .file_lock import atomic_fsync_write, ensure_not_symlink, interprocess_file_lock
from .store import DatasetError, validate_safe_identifier

SESSION_STATUSES = frozenset({"created", "active", "completed", "aborted"})
SESSION_DATA_SOURCES = frozenset({"human", "synthetic"})


class SessionError(ValueError):
    """Raised when recording session validation, state transitions, or consent binding fail."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _safe_session_path(path: Path) -> None:
    try:
        ensure_not_symlink(path)
    except ValueError as exc:
        raise SessionError("invalid_path", str(exc), 400) from exc


def _sanitize_camera_metadata(raw: dict[str, Any] | None) -> dict[str, Any]:
    """Keep only technical capture parameters; drop unexpected or PII-like keys."""
    allowed_str_keys = ("device_profile", "lighting", "background", "distance_tag", "orientation")
    out: dict[str, Any] = {}
    if not raw:
        return out
    for key in allowed_str_keys:
        val = raw.get(key)
        if val is not None:
            out[key] = validate_safe_identifier(str(val), key)
    if raw.get("width") is not None and raw.get("height") is not None:
        out["resolution"] = {"width": int(raw["width"]), "height": int(raw["height"])}
    if raw.get("nominal_fps") is not None:
        out["nominal_fps"] = round(float(raw["nominal_fps"]), 2)
    return out


class RecordingSessionManager:
    """Manages consent-bound human and synthetic recording sessions under data_dir/sessions."""

    def __init__(self, data_dir: Path, consent: ConsentLedger | None = None) -> None:
        self.data_dir = Path(data_dir).resolve()
        self.sessions_dir = (self.data_dir / "sessions").resolve()
        self.lock_path = self.sessions_dir / "sessions.lock"
        self.consent = consent or ConsentLedger(self.data_dir)

    def _session_path(self, session_id: str) -> Path:
        try:
            safe_id = validate_safe_identifier(session_id, "session_id")
        except DatasetError as exc:
            raise SessionError(exc.code, exc.message, exc.status_code) from exc
        p = self.sessions_dir / f"{safe_id}.json"
        _safe_session_path(p)
        return p

    def create_session(
        self,
        *,
        dataset_id: str,
        participant_id: str,
        target_label: str,
        purpose: str = "landmark_training",
        source_mode: str = "human",
        consent_granted: bool = False,
        consent_version: str = "1.0",
        allow_reconsent: bool = False,
        camera_metadata: dict[str, Any] | None = None,
        session_id: str | None = None,
    ) -> dict[str, Any]:
        """Create a recording session enforcing consent for human sessions."""
        if source_mode not in SESSION_DATA_SOURCES:
            raise SessionError(
                "invalid_source_mode",
                f"source_mode must be one of {sorted(SESSION_DATA_SOURCES)}.",
                400,
            )
        try:
            safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
            safe_part = validate_safe_identifier(participant_id, "participant_id")
            safe_label = validate_safe_identifier(target_label, "target_label")
            clean_purpose = validate_consent_purpose(purpose)
            clean_version = validate_consent_version(consent_version)
            safe_cam = _sanitize_camera_metadata(camera_metadata)
        except (DatasetError, ConsentError) as exc:
            raise SessionError(exc.code, exc.message, exc.status_code) from exc

        assigned_session_id = session_id or f"sess_{uuid.uuid4().hex[:12]}"
        path = self._session_path(assigned_session_id)

        consent_ref: str
        if source_mode == "human":
            try:
                consent_ev = self.consent.verify_and_record_capture_consent(
                    subject_id=safe_part,
                    dataset_id=safe_ds,
                    consent_granted=consent_granted,
                    purpose=clean_purpose,
                    consent_version=clean_version,
                    allow_reconsent=allow_reconsent,
                )
                consent_ref = str(consent_ev["consent_id"])
            except ConsentError as exc:
                raise SessionError(exc.code, exc.message, exc.status_code) from exc
        else:
            consent_ref = "synthetic_exempt"

        now_iso = datetime.now(timezone.utc).isoformat()
        record: dict[str, Any] = {
            "session_id": assigned_session_id,
            "dataset_id": safe_ds,
            "participant_id": safe_part,
            "consent_id": consent_ref,
            "purpose": clean_purpose,
            "consent_version": clean_version,
            "target_label": safe_label,
            "source_mode": source_mode,
            "synthetic": source_mode == "synthetic",
            "status": "created",
            "created_at": now_iso,
            "updated_at": now_iso,
            "camera_metadata": safe_cam,
            "quality_indicators": {
                "accepted_samples": 0,
                "rejected_attempts": 0,
                "rejection_reasons": {},
                "mean_hand_score": None,
            },
            "sample_ids": [],
            "history": [
                {"status": "created", "at": now_iso, "note": f"source={source_mode}"}
            ],
        }

        with interprocess_file_lock(self.lock_path):
            _safe_session_path(self.sessions_dir)
            self.sessions_dir.mkdir(parents=True, exist_ok=True)
            if path.exists():
                raise SessionError(
                    "session_exists",
                    f"Session '{assigned_session_id}' already exists.",
                    409,
                )
            atomic_fsync_write(path, json.dumps(record, indent=2))
        return record

    def _read_unlocked(self, session_id: str) -> dict[str, Any]:
        path = self._session_path(session_id)
        if not path.exists():
            raise SessionError("session_not_found", f"Session '{session_id}' not found.", 404)
        return json.loads(path.read_text(encoding="utf-8"))

    def get_session(self, session_id: str) -> dict[str, Any]:
        with interprocess_file_lock(self.lock_path):
            return self._read_unlocked(session_id)

    def transition_session(
        self,
        session_id: str,
        *,
        new_status: str,
        note: str = "",
    ) -> dict[str, Any]:
        if new_status not in SESSION_STATUSES:
            raise SessionError("invalid_status", f"Unsupported session status {new_status!r}.", 400)
        path = self._session_path(session_id)
        with interprocess_file_lock(self.lock_path):
            rec = self._read_unlocked(session_id)
            cur = rec["status"]
            allowed_next = {
                "created": {"active", "completed", "aborted"},
                "active": {"completed", "aborted"},
                "completed": set(),
                "aborted": set(),
            }
            if new_status != cur and new_status not in allowed_next.get(cur, set()):
                raise SessionError(
                    "invalid_session_transition",
                    f"Cannot transition session '{session_id}' from '{cur}' to '{new_status}'.",
                    409,
                )
            now_iso = datetime.now(timezone.utc).isoformat()
            rec["status"] = new_status
            rec["updated_at"] = now_iso
            rec.setdefault("history", []).append(
                {"status": new_status, "at": now_iso, "note": str(note)[:128]}
            )
            atomic_fsync_write(path, json.dumps(rec, indent=2))
            return rec

    def record_capture_outcome(
        self,
        session_id: str,
        *,
        accepted: bool,
        sample_id: str | None = None,
        rejection_code: str | None = None,
        hand_score: float | None = None,
    ) -> dict[str, Any] | None:
        """Update session quality counters if a managed session exists for ``session_id``."""
        path = self._session_path(session_id)
        with interprocess_file_lock(self.lock_path):
            if not path.exists():
                return None
            rec = self._read_unlocked(session_id)
            qi = rec["quality_indicators"]
            if accepted:
                if rec["status"] == "created":
                    rec["status"] = "active"
                    rec.setdefault("history", []).append(
                        {"status": "active", "at": datetime.now(timezone.utc).isoformat(), "note": "first_capture"}
                    )
                prev_n = int(qi.get("accepted_samples", 0))
                qi["accepted_samples"] = prev_n + 1
                if sample_id and sample_id not in rec["sample_ids"]:
                    rec["sample_ids"].append(sample_id)
                if hand_score is not None:
                    prev_mean = qi.get("mean_hand_score")
                    new_mean = (
                        float(hand_score)
                        if prev_mean is None
                        else ((float(prev_mean) * prev_n + float(hand_score)) / (prev_n + 1))
                    )
                    qi["mean_hand_score"] = round(new_mean, 4)
            else:
                qi["rejected_attempts"] = int(qi.get("rejected_attempts", 0)) + 1
                if rejection_code:
                    reasons = qi.setdefault("rejection_reasons", {})
                    reasons[rejection_code] = int(reasons.get(rejection_code, 0)) + 1
            rec["updated_at"] = datetime.now(timezone.utc).isoformat()
            atomic_fsync_write(path, json.dumps(rec, indent=2))
            return rec

    def list_sessions(
        self,
        *,
        dataset_id: str | None = None,
        participant_id: str | None = None,
    ) -> list[dict[str, Any]]:
        with interprocess_file_lock(self.lock_path):
            _safe_session_path(self.sessions_dir)
            if not self.sessions_dir.exists():
                return []
            out: list[dict[str, Any]] = []
            for p in sorted(self.sessions_dir.glob("*.json")):
                if p.is_symlink():
                    continue
                rec = json.loads(p.read_text(encoding="utf-8"))
                if dataset_id and rec.get("dataset_id") != dataset_id:
                    continue
                if participant_id and rec.get("participant_id") != participant_id:
                    continue
                out.append(rec)
            return out

    def delete_participant_sessions(
        self,
        participant_id: str,
        *,
        dataset_id: str | None = None,
    ) -> int:
        safe_part = validate_safe_identifier(participant_id, "participant_id")
        deleted = 0
        with interprocess_file_lock(self.lock_path):
            _safe_session_path(self.sessions_dir)
            if not self.sessions_dir.exists():
                return 0
            for p in sorted(self.sessions_dir.glob("*.json")):
                if p.is_symlink():
                    continue
                rec = json.loads(p.read_text(encoding="utf-8"))
                if rec.get("participant_id") != safe_part:
                    continue
                if dataset_id and rec.get("dataset_id") != dataset_id:
                    continue
                p.unlink()
                deleted += 1
        return deleted
