"""Sanitized, hash-chained security audit logger with optional keyed HMAC-SHA256 authentication.

Integrity & non-repudiation caveats:
    - Unkeyed SHA-256 chains detect partial corruption or single-line tampering.
    - Supplying ``SIGNARY_AUDIT_HMAC_KEY`` outside ``SIGNARY_DATA_DIR`` adds
      keyed HMAC-SHA256 authentication so an attacker without the secret key
      cannot recompute valid log signatures.
    - Local files remain mutable by a host-root attacker with access to process
      environment keys; full non-repudiation requires shipping audit logs off
      host to append-only WORM / SIEM storage.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .dataset.file_lock import append_fsync_line, ensure_not_symlink, interprocess_file_lock
from .logging_setup import current_request_id

_BODY_KEYS = frozenset(
    {
        "event_id",
        "ts",
        "request_id",
        "event_type",
        "outcome",
        "actor",
        "client_host",
        "details",
        "prev_hash",
    }
)
_RECORD_KEYS = _BODY_KEYS | {"entry_hash", "hmac_mode", "key_id", "entry_hmac"}


class AuditIntegrityError(RuntimeError):
    """Raised when the local audit log has corrupted or truncated trailing state."""

FORBIDDEN_AUDIT_KEYS = frozenset(
    {
        "image",
        "image_base64",
        "imagebase64",
        "frame",
        "frames",
        "feature_vector",
        "landmarks",
        "token",
        "authorization",
        "password",
        "secret",
        "operator_token",
        "hmac_key",
        "audit_hmac_key",
    }
)


def _sanitize_details(details: dict[str, Any] | None) -> dict[str, Any]:
    if not details:
        return {}
    clean: dict[str, Any] = {}
    for k, v in details.items():
        key = str(k)
        if key.lower() in FORBIDDEN_AUDIT_KEYS:
            clean[key] = "[REDACTED]"
            continue
        if isinstance(v, str) and len(v) > 256:
            clean[key] = v[:256] + "...[truncated]"
            continue
        if isinstance(v, dict):
            clean[key] = _sanitize_details(v)
            continue
        if isinstance(v, (list, tuple)) and len(v) > 16:
            clean[key] = f"[redacted_sequence len={len(v)}]"
            continue
        clean[key] = v
    return clean


class SecurityAuditLog:
    """Process- and thread-safe sanitized JSONL audit writer with HMAC keyring support."""

    def __init__(
        self,
        data_dir: Path,
        hmac_key: str = "",
        previous_hmac_keys: tuple[str, ...] = (),
    ) -> None:
        self.audit_dir = (Path(data_dir) / "audit").resolve()
        self.log_path = self.audit_dir / "security_audit.jsonl"
        self.lock_path = self.audit_dir / "audit.lock"
        self._hmac_key = (hmac_key or "").strip().encode("utf-8")
        self._keyring: dict[str, bytes] = self._build_keyring(
            hmac_key, previous_hmac_keys
        )

    @staticmethod
    def _key_id(secret: bytes) -> str:
        return hashlib.sha256(secret).hexdigest()[:8]

    @classmethod
    def _build_keyring(
        cls,
        primary_key: str | None,
        previous_keys: tuple[str, ...] | list[str] | None,
    ) -> dict[str, bytes]:
        ring: dict[str, bytes] = {}
        for candidate in [primary_key or "", *(previous_keys or ())]:
            cleaned = candidate.strip()
            if not cleaned:
                continue
            secret = cleaned.encode("utf-8")
            ring[cls._key_id(secret)] = secret
        return ring

    @property
    def hmac_enabled(self) -> bool:
        return bool(self._hmac_key)

    @property
    def hmac_key_id(self) -> str | None:
        if not self._hmac_key:
            return None
        return self._key_id(self._hmac_key)

    @property
    def configured_key_ids(self) -> list[str]:
        return sorted(self._keyring.keys())

    def _compute_hmac(self, entry_hash: str, key: bytes | None = None) -> str | None:
        secret = key if key is not None else self._hmac_key
        if not secret:
            return None
        return hmac.new(secret, entry_hash.encode("ascii"), hashlib.sha256).hexdigest()

    def _last_hash(self) -> str:
        ensure_not_symlink(self.audit_dir)
        ensure_not_symlink(self.log_path)
        if not self.log_path.exists():
            return "0" * 64
        last_line = ""
        with open(self.log_path, "r", encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if stripped:
                    last_line = stripped
        if not last_line:
            return "0" * 64
        try:
            rec = json.loads(last_line)
        except json.JSONDecodeError as exc:
            raise AuditIntegrityError(
                "Audit log trailing line is corrupt or truncated; refusing to reset chain."
            ) from exc
        if not isinstance(rec, dict):
            raise AuditIntegrityError("Audit log trailing record is not a JSON object.")
        entry_hash = rec.get("entry_hash")
        if not isinstance(entry_hash, str) or len(entry_hash) != 64:
            raise AuditIntegrityError("Audit log trailing record is missing a valid entry_hash.")
        return entry_hash

    def record(
        self,
        *,
        event_type: str,
        outcome: str,
        actor: str = "operator",
        client_host: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        safe_details = _sanitize_details(details)
        with interprocess_file_lock(self.lock_path):
            ensure_not_symlink(self.audit_dir)
            self.audit_dir.mkdir(parents=True, exist_ok=True)
            prev_hash = self._last_hash()
            body = {
                "event_id": f"aud_{uuid.uuid4().hex[:12]}",
                "ts": datetime.now(timezone.utc).isoformat(),
                "request_id": current_request_id(),
                "event_type": str(event_type)[:64],
                "outcome": str(outcome)[:64],
                "actor": str(actor)[:64],
                "client_host": str(client_host)[:64] if client_host else None,
                "details": safe_details,
                "prev_hash": prev_hash,
            }
            canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
            entry_hash = hashlib.sha256((prev_hash + canonical).encode("utf-8")).hexdigest()
            entry_hmac = self._compute_hmac(entry_hash)
            entry = {
                **body,
                "entry_hash": entry_hash,
                "hmac_mode": "hmac-sha256" if entry_hmac else "unkeyed-sha256",
                "key_id": self.hmac_key_id,
                "entry_hmac": entry_hmac,
            }
            append_fsync_line(self.log_path, json.dumps(entry) + "\n")
            if os.name != "nt":
                try:
                    os.chmod(self.log_path, 0o600)
                except OSError:
                    pass
            return entry

    def read_events(self, *, limit: int = 100) -> list[dict[str, Any]]:
        with interprocess_file_lock(self.lock_path):
            ensure_not_symlink(self.audit_dir)
            ensure_not_symlink(self.log_path)
            if not self.log_path.exists():
                return []
            rows: list[dict[str, Any]] = []
            with open(self.log_path, "r", encoding="utf-8") as f:
                for idx, line in enumerate(f, start=1):
                    stripped = line.strip()
                    if not stripped:
                        continue
                    try:
                        rows.append(json.loads(stripped))
                    except json.JSONDecodeError:
                        rows.append(
                            {
                                "event_id": f"corrupt_line_{idx}",
                                "ts": None,
                                "event_type": "audit_integrity_error",
                                "outcome": "corrupt_json",
                                "actor": "system",
                                "details": {"line": idx},
                            }
                        )
            return rows[-max(1, limit) :][::-1]

    def verify_chain(
        self,
        *,
        hmac_key: str | None = None,
        previous_hmac_keys: tuple[str, ...] | list[str] | None = None,
        require_hmac: bool = False,
    ) -> dict[str, Any]:
        """Verify SHA-256 hash chaining, schema integrity, and keyring HMAC signatures."""
        if hmac_key is not None:
            keyring = self._build_keyring(hmac_key, previous_hmac_keys)
            has_keys = bool(keyring)
        else:
            keyring = self._build_keyring(
                self._hmac_key.decode("utf-8") if self._hmac_key else "",
                previous_hmac_keys,
            )
            if not previous_hmac_keys:
                keyring = dict(self._keyring)
            else:
                keyring.update(self._keyring)
            has_keys = bool(keyring)

        hmac_mode_label = "hmac-sha256" if has_keys else "unkeyed-sha256"

        with interprocess_file_lock(self.lock_path):
            ensure_not_symlink(self.audit_dir)
            ensure_not_symlink(self.log_path)
            if not self.log_path.exists():
                return {
                    "chain_intact": True,
                    "hmac_verified": True if (has_keys and require_hmac) else (False if require_hmac else None),
                    "hmac_mode": hmac_mode_label,
                    "total_events": 0,
                    "key_ids_seen": [],
                    "error": None,
                }
            expected_prev = "0" * 64
            count = 0
            hmac_checked = 0
            seen_event_ids: set[str] = set()
            key_ids_seen: set[str] = set()
            with open(self.log_path, "r", encoding="utf-8") as f:
                for idx, line in enumerate(f, start=1):
                    stripped = line.strip()
                    if not stripped:
                        continue
                    try:
                        rec = json.loads(stripped)
                    except json.JSONDecodeError:
                        return {
                            "chain_intact": False,
                            "hmac_verified": False if (has_keys or require_hmac) else None,
                            "hmac_mode": hmac_mode_label,
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": f"line_{idx}:corrupt_json",
                        }
                    if not isinstance(rec, dict) or set(rec.keys()) != _RECORD_KEYS:
                        return {
                            "chain_intact": False,
                            "hmac_verified": False if (has_keys or require_hmac) else None,
                            "hmac_mode": hmac_mode_label,
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": f"line_{idx}:unexpected_schema_keys",
                        }
                    ev_id = str(rec.get("event_id") or "")
                    if not ev_id or ev_id in seen_event_ids:
                        return {
                            "chain_intact": False,
                            "hmac_verified": False if (has_keys or require_hmac) else None,
                            "hmac_mode": hmac_mode_label,
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": f"line_{idx}:duplicate_event_id",
                        }
                    seen_event_ids.add(ev_id)

                    if rec.get("prev_hash") != expected_prev:
                        return {
                            "chain_intact": False,
                            "hmac_verified": False if (has_keys or require_hmac) else None,
                            "hmac_mode": hmac_mode_label,
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": f"line_{idx}:prev_hash_mismatch",
                        }
                    body = {k: rec.get(k) for k in _BODY_KEYS}
                    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
                    recomputed = hashlib.sha256(
                        (expected_prev + canonical).encode("utf-8")
                    ).hexdigest()
                    if rec.get("entry_hash") != recomputed:
                        return {
                            "chain_intact": False,
                            "hmac_verified": False if (has_keys or require_hmac) else None,
                            "hmac_mode": hmac_mode_label,
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": f"line_{idx}:entry_hash_mismatch",
                        }

                    rec_hmac = rec.get("entry_hmac")
                    rec_kid = rec.get("key_id")
                    if rec_kid:
                        key_ids_seen.add(str(rec_kid))

                    if has_keys:
                        if not rec_hmac:
                            return {
                                "chain_intact": True,
                                "hmac_verified": False,
                                "hmac_mode": "hmac-sha256",
                                "total_events": count,
                                "key_ids_seen": sorted(key_ids_seen),
                                "error": f"line_{idx}:hmac_missing",
                            }
                        matched_key = keyring.get(str(rec_kid or ""))
                        if matched_key is None:
                            return {
                                "chain_intact": True,
                                "hmac_verified": False,
                                "hmac_mode": "hmac-sha256",
                                "total_events": count,
                                "key_ids_seen": sorted(key_ids_seen),
                                "error": f"line_{idx}:hmac_mismatch_unknown_key_id",
                            }
                        expected_hmac = self._compute_hmac(recomputed, key=matched_key)
                        if not hmac.compare_digest(str(rec_hmac), str(expected_hmac)):
                            return {
                                "chain_intact": True,
                                "hmac_verified": False,
                                "hmac_mode": "hmac-sha256",
                                "total_events": count,
                                "key_ids_seen": sorted(key_ids_seen),
                                "error": f"line_{idx}:hmac_mismatch",
                            }
                        hmac_checked += 1
                    elif require_hmac:
                        return {
                            "chain_intact": True,
                            "hmac_verified": False,
                            "hmac_mode": "unkeyed-sha256",
                            "total_events": count,
                            "key_ids_seen": sorted(key_ids_seen),
                            "error": "hmac_key_required_for_verification",
                        }

                    expected_prev = recomputed
                    count += 1

            return {
                "chain_intact": True,
                "hmac_verified": True if has_keys and hmac_checked == count else (None if not require_hmac else True),
                "hmac_mode": hmac_mode_label,
                "total_events": count,
                "key_ids_seen": sorted(key_ids_seen),
                "error": None,
            }
