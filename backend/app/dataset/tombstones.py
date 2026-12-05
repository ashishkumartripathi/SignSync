"""Persistent deletion tombstone ledger ensuring deleted subjects cannot silently reappear."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .consent import ConsentLedger, validate_consent_identifier
from .file_lock import append_fsync_line, ensure_not_symlink, interprocess_file_lock


class TombstoneLedger:
    """Append-only subject deletion records stored under data_dir/consent/deleted_subjects.jsonl."""

    def __init__(self, data_dir: Path) -> None:
        self.consent_dir = (Path(data_dir) / "consent").resolve()
        self.tombstone_path = self.consent_dir / "deleted_subjects.jsonl"
        self.lock_path = self.consent_dir / "tombstones.lock"

    def record_deletion(
        self,
        *,
        subject_id: str,
        dataset_id: str | None = None,
        deleted_samples: int = 0,
        reason: str = "subject_deletion",
    ) -> dict[str, Any]:
        clean_subject = validate_consent_identifier(subject_id, "subject_id")
        clean_ds = (
            validate_consent_identifier(dataset_id, "dataset_id", allow_wildcard=True)
            if dataset_id is not None
            else "*"
        )
        entry = {
            "tombstone_id": f"tmb_{uuid.uuid4().hex[:12]}",
            "subject_id": clean_subject,
            "dataset_id": clean_ds or "*",
            "deleted_samples": int(deleted_samples),
            "reason": str(reason)[:128],
            "deleted_at": datetime.now(timezone.utc).isoformat(),
        }
        with interprocess_file_lock(self.lock_path):
            ensure_not_symlink(self.consent_dir)
            ensure_not_symlink(self.tombstone_path)
            self.consent_dir.mkdir(parents=True, exist_ok=True)
            append_fsync_line(self.tombstone_path, json.dumps(entry) + "\n")
        return entry

    def load_tombstones(self) -> list[dict[str, Any]]:
        with interprocess_file_lock(self.lock_path):
            ensure_not_symlink(self.consent_dir)
            ensure_not_symlink(self.tombstone_path)
            if not self.tombstone_path.exists():
                return []
            out: list[dict[str, Any]] = []
            with self.tombstone_path.open("r", encoding="utf-8") as handle:
                for line in handle:
                    stripped = line.strip()
                    if stripped:
                        out.append(json.loads(stripped))
            return out

    def is_subject_quarantined(
        self,
        subject_id: str,
        *,
        dataset_id: str,
        consent_ledger: ConsentLedger | None = None,
    ) -> bool:
        """True if deleted and NOT superseded by a newer explicit re-consent grant."""
        tombstones = [
            t
            for t in self.load_tombstones()
            if t.get("subject_id") == subject_id
            and t.get("dataset_id") in (None, "*", dataset_id)
        ]
        if not tombstones:
            return False

        latest_deleted = max(
            datetime.fromisoformat(str(t["deleted_at"]).replace("Z", "+00:00"))
            for t in tombstones
        )
        if consent_ledger is None:
            return True

        with consent_ledger.lock():
            events = consent_ledger._load_events()
        reconsents = [
            ev
            for ev in events
            if ev.get("subject_id") == subject_id
            and ev.get("dataset_id") in (None, "*", dataset_id)
            and ev.get("action") == "grant"
            and bool(ev.get("reconsented", False))
        ]
        if not reconsents:
            return True
        latest_reconsent = max(
            datetime.fromisoformat(str(ev["recorded_at"]).replace("Z", "+00:00"))
            for ev in reconsents
        )
        status = consent_ledger.get_subject_status(subject_id, dataset_id=dataset_id)
        return latest_reconsent <= latest_deleted or bool(status.get("withdrawn"))
