"""Purpose-bound, versioned consent ledger with revocation & collection gating."""

from __future__ import annotations

import json
import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ALLOWED_PURPOSES = frozenset(
    {
        "landmark_training",
        "gesture_evaluation",
        "temporal_training",
    }
)

_SAFE_SLUG = re.compile(r"^[a-zA-Z0-9_.-]{1,64}$")


class ConsentError(ValueError):
    """Raised when consent validation fails or consent was withdrawn."""

    def __init__(self, code: str, message: str, status_code: int = 403) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def validate_consent_purpose(purpose: str) -> str:
    if purpose not in ALLOWED_PURPOSES:
        raise ConsentError(
            "invalid_consent_purpose",
            f"Unsupported consent purpose {purpose!r}. Allowed: {sorted(ALLOWED_PURPOSES)}.",
            status_code=400,
        )
    return purpose


def validate_consent_version(version: str) -> str:
    if not isinstance(version, str) or not _SAFE_SLUG.match(version):
        raise ConsentError(
            "invalid_consent_version",
            "consent_version must match [a-zA-Z0-9_.-] (1..64 chars).",
            status_code=400,
        )
    return version


class ConsentLedger:
    """Append-only local consent ledger tracking grants, purposes, versions & withdrawals."""

    def __init__(self, data_dir: Path) -> None:
        self.consent_dir = (Path(data_dir) / "consent").resolve()
        self.ledger_path = self.consent_dir / "consent_records.jsonl"
        self._lock = threading.Lock()

    def _load_events(self) -> list[dict[str, Any]]:
        if not self.ledger_path.exists():
            return []
        events: list[dict[str, Any]] = []
        with open(self.ledger_path, "r", encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if stripped:
                    events.append(json.loads(stripped))
        return events

    def _append_event(self, event: dict[str, Any]) -> None:
        self.consent_dir.mkdir(parents=True, exist_ok=True)
        with open(self.ledger_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(event) + "\n")

    @staticmethod
    def _compute_status(
        events: list[dict[str, Any]],
        subject_id: str,
        *,
        dataset_id: str | None = None,
    ) -> dict[str, Any]:
        relevant = [e for e in events if e.get("subject_id") == subject_id]
        if dataset_id is not None:
            relevant = [e for e in relevant if e.get("dataset_id") in (None, "*", dataset_id)]

        global_withdrawn = False
        withdrawn_at: str | None = None
        last_reason: str | None = None
        active_purpose_records: dict[str, dict[str, Any]] = {}
        withdrawn_purposes: set[str] = set()
        last_consent_id: str | None = None

        for ev in relevant:
            action = ev.get("action")
            ev_purpose = ev.get("purpose")
            if action == "withdraw":
                withdrawn_at = ev.get("recorded_at")
                last_reason = ev.get("reason")
                if ev_purpose:
                    p_str = str(ev_purpose)
                    withdrawn_purposes.add(p_str)
                    active_purpose_records.pop(p_str, None)
                else:
                    global_withdrawn = True
                    withdrawn_purposes.update(active_purpose_records.keys())
                    active_purpose_records.clear()
            elif action == "grant":
                p_str = str(ev_purpose) if ev_purpose else ""
                is_reconsent = bool(ev.get("reconsented", False))
                blocked = global_withdrawn or (p_str in withdrawn_purposes)
                if blocked and not is_reconsent:
                    continue
                if is_reconsent:
                    global_withdrawn = False
                    if p_str:
                        withdrawn_purposes.discard(p_str)
                last_consent_id = ev.get("consent_id")
                if p_str:
                    active_purpose_records[p_str] = {
                        "consent_id": ev.get("consent_id"),
                        "consent_version": ev.get("consent_version"),
                        "dataset_id": ev.get("dataset_id", "*"),
                        "recorded_at": ev.get("recorded_at"),
                    }

        withdrawn = global_withdrawn or (bool(withdrawn_purposes) and not active_purpose_records)
        status = (
            "withdrawn"
            if withdrawn
            else ("active" if active_purpose_records else ("active" if relevant else "unrecorded"))
        )
        return {
            "subject_id": subject_id,
            "status": status,
            "withdrawn": withdrawn,
            "global_withdrawn": global_withdrawn,
            "withdrawn_purposes": sorted(withdrawn_purposes),
            "withdrawn_at": withdrawn_at,
            "withdrawal_reason": last_reason,
            "active_purposes": sorted(active_purpose_records.keys()),
            "active_purpose_records": active_purpose_records,
            "last_consent_id": last_consent_id,
            "event_count": len(relevant),
        }

    def get_subject_status(
        self,
        subject_id: str,
        *,
        dataset_id: str | None = None,
    ) -> dict[str, Any]:
        """Return current consent status, active purposes, and withdrawal metadata."""
        with self._lock:
            events = self._load_events()
        info = self._compute_status(events, subject_id, dataset_id=dataset_id)
        return {
            "subject_id": info["subject_id"],
            "status": info["status"],
            "withdrawn": info["withdrawn"],
            "global_withdrawn": info["global_withdrawn"],
            "withdrawn_purposes": info["withdrawn_purposes"],
            "withdrawn_at": info["withdrawn_at"],
            "withdrawal_reason": info["withdrawal_reason"],
            "active_purposes": info["active_purposes"],
            "last_consent_id": info["last_consent_id"],
            "event_count": info["event_count"],
        }

    def grant_consent(
        self,
        *,
        subject_id: str,
        purpose: str,
        consent_version: str = "1.0",
        dataset_id: str = "*",
        consent_granted: bool = True,
        allow_reconsent: bool = False,
    ) -> dict[str, Any]:
        """Record an explicit purpose-bound versioned consent grant."""
        if not consent_granted:
            raise ConsentError(
                "consent_required",
                "Explicit user consent (consent_granted=true) is required.",
                status_code=403,
            )
        clean_purpose = validate_consent_purpose(purpose)
        clean_version = validate_consent_version(consent_version)

        with self._lock:
            events = self._load_events()
            now_state = self._compute_status(events, subject_id, dataset_id=dataset_id)
            blocked = now_state["global_withdrawn"] or (
                clean_purpose in now_state["withdrawn_purposes"]
            )
            if blocked and not allow_reconsent:
                raise ConsentError(
                    "consent_withdrawn",
                    f"Consent for subject '{subject_id}' was withdrawn; pass allow_reconsent=true for explicit re-consent.",
                    status_code=403,
                )
            event = {
                "consent_id": f"cns_{uuid.uuid4().hex[:12]}",
                "action": "grant",
                "subject_id": subject_id,
                "dataset_id": dataset_id or "*",
                "purpose": clean_purpose,
                "consent_version": clean_version,
                "reconsented": bool(allow_reconsent and blocked),
                "recorded_at": datetime.now(timezone.utc).isoformat(),
            }
            self._append_event(event)
            return event

    def verify_active_purpose(
        self,
        *,
        subject_id: str,
        purpose: str,
        dataset_id: str | None = None,
    ) -> dict[str, Any]:
        """Confirm ``subject_id`` holds an active, non-withdrawn grant for exact ``purpose``."""
        clean_purpose = validate_consent_purpose(purpose)
        with self._lock:
            events = self._load_events()
        info = self._compute_status(events, subject_id, dataset_id=dataset_id)
        if info["global_withdrawn"] or clean_purpose in info["withdrawn_purposes"]:
            raise ConsentError(
                "consent_withdrawn",
                f"Consent for subject '{subject_id}' (purpose={clean_purpose!r}) was withdrawn; collection is blocked.",
                status_code=403,
            )
        rec = info["active_purpose_records"].get(clean_purpose)
        if not rec:
            raise ConsentError(
                "consent_purpose_not_granted",
                f"Subject '{subject_id}' lacks active consent specifically for purpose '{clean_purpose}'.",
                status_code=403,
            )
        return {
            "consent_id": rec["consent_id"],
            "purpose": clean_purpose,
            "consent_version": rec["consent_version"],
        }

    def verify_and_record_capture_consent(
        self,
        *,
        subject_id: str,
        dataset_id: str,
        consent_granted: bool,
        purpose: str = "landmark_training",
        consent_version: str = "1.0",
        allow_reconsent: bool = False,
    ) -> dict[str, Any]:
        """Verify non-withdrawn state and record purpose-bound authorization for one capture."""
        if not consent_granted:
            raise ConsentError(
                "consent_required",
                "Explicit user consent (consent_granted=true) is required before saving any sample locally.",
                status_code=403,
            )
        return self.grant_consent(
            subject_id=subject_id,
            purpose=purpose,
            consent_version=consent_version,
            dataset_id=dataset_id,
            consent_granted=True,
            allow_reconsent=allow_reconsent,
        )

    def withdraw_consent(
        self,
        *,
        subject_id: str,
        dataset_id: str | None = None,
        purpose: str | None = None,
        reason: str = "participant_request",
    ) -> dict[str, Any]:
        """Record withdrawal blocking subsequent collection globally or for one purpose."""
        clean_purpose = validate_consent_purpose(purpose) if purpose else None
        with self._lock:
            event = {
                "consent_id": f"wdr_{uuid.uuid4().hex[:12]}",
                "action": "withdraw",
                "subject_id": subject_id,
                "dataset_id": dataset_id or "*",
                "purpose": clean_purpose,
                "reason": str(reason)[:128],
                "recorded_at": datetime.now(timezone.utc).isoformat(),
            }
            self._append_event(event)
            return event
