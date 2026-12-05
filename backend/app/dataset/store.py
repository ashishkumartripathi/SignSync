"""Consent-gated local dataset collection, sample validation, deletion & retention enforcement."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from ..config import Settings
from ..vision.hand_detector import HandDetector
from ..vision.landmark_features import LandmarkValidationError, extract_landmark_features
from .consent import (
    ConsentError,
    ConsentLedger,
    validate_consent_purpose,
    validate_consent_version,
)
from .file_lock import (
    append_fsync_line,
    atomic_fsync_write,
    ensure_not_symlink,
    interprocess_file_lock,
)
from .tombstones import TombstoneLedger

SAFE_ID_RE = re.compile(r"\A[a-zA-Z0-9_-]{1,64}\Z")
_WINDOWS_RESERVED_NAMES = frozenset(
    {
        "CON",
        "PRN",
        "AUX",
        "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
    }
)


def _deletion_lifecycle_summary(*, deleted: bool = True) -> dict[str, str]:
    return {
        "status": "completed" if deleted else "no_matching_records",
        "local_raw_and_manifest": "deleted" if deleted else "none_present",
        "previously_trained_models": "externally_retained_requires_retrain",
        "external_backups": "unmanaged_out_of_band",
    }


class DatasetError(ValueError):
    """Raised when dataset validation, consent, or path safety checks fail."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def validate_safe_identifier(value: str, field_name: str) -> str:
    if (
        not isinstance(value, str)
        or not SAFE_ID_RE.fullmatch(value)
        or value.upper() in _WINDOWS_RESERVED_NAMES
    ):
        raise DatasetError(
            "invalid_identifier",
            f"'{field_name}' must match ASCII [a-zA-Z0-9_-] (1..64 chars).",
            400,
        )
    return value


def _safe_path(path: Path) -> None:
    try:
        ensure_not_symlink(path)
    except ValueError as exc:
        raise DatasetError("invalid_path", str(exc), 400) from exc


class DatasetStore:
    """Manages consent-gated sample capture, atomic deletion, and retention cleanup."""

    def __init__(self, settings: Settings, hand_detector: HandDetector) -> None:
        self.settings = settings
        self.raw_root = (settings.data_dir / "raw").resolve()
        self.raw_lock_path = self.raw_root / ".dataset.lock"
        self.hand_detector = hand_detector
        self.consent = ConsentLedger(settings.data_dir)
        self.tombstones = TombstoneLedger(settings.data_dir)
        self._lock = threading.Lock()

    def _dataset_dir(self, dataset_id: str) -> Path:
        safe_id = validate_safe_identifier(dataset_id, "dataset_id")
        candidate = self.raw_root / safe_id
        _safe_path(candidate)
        target = candidate.resolve()
        if not target.is_relative_to(self.raw_root):
            raise DatasetError("invalid_path", "Path traversal rejected.", 400)
        return target

    def _manifest_path(self, dataset_id: str) -> Path:
        manifest = self._dataset_dir(dataset_id) / "manifest.jsonl"
        _safe_path(manifest)
        return manifest

    def _safe_dataset_ids(self) -> list[str]:
        _safe_path(self.raw_root)
        if not self.raw_root.exists():
            return []
        ids: list[str] = []
        for child in sorted(self.raw_root.iterdir()):
            if (
                not child.is_symlink()
                and child.is_dir()
                and SAFE_ID_RE.fullmatch(child.name)
                and child.name.upper() not in _WINDOWS_RESERVED_NAMES
            ):
                ids.append(child.name)
        return ids

    def _get_dataset_summary_unlocked(self, dataset_id: str) -> dict[str, Any]:
        ds_dir = self._dataset_dir(dataset_id)
        manifest = self._manifest_path(dataset_id)
        class_counts: dict[str, int] = {}
        subjects: set[str] = set()
        samples = self._load_feature_records_unlocked(dataset_id)
        for rec in samples:
            lbl = rec["label"]
            class_counts[lbl] = class_counts.get(lbl, 0) + 1
            subjects.add(rec.get("subject_id", "default"))

        return {
            "dataset_id": dataset_id,
            "path_exists": ds_dir.exists(),
            "total_samples": len(samples),
            "class_counts": dict(sorted(class_counts.items())),
            "subject_count": len(subjects),
            "recent_samples": [
                {
                    "sample_id": s["sample_id"],
                    "label": s["label"],
                    "subject_id": s.get("subject_id", "default"),
                    "handedness": s.get("handedness"),
                    "created_at": s["created_at"],
                }
                for s in samples[-12:][::-1]
            ],
        }

    def list_datasets(self) -> list[dict[str, Any]]:
        with interprocess_file_lock(self.raw_lock_path):
            return [self._get_dataset_summary_unlocked(ds_id) for ds_id in self._safe_dataset_ids()]

    def get_dataset_summary(self, dataset_id: str) -> dict[str, Any]:
        with interprocess_file_lock(self.raw_lock_path):
            return self._get_dataset_summary_unlocked(dataset_id)

    def add_sample(
        self,
        *,
        dataset_id: str,
        label: str,
        rgb: np.ndarray,
        consent_granted: bool,
        subject_id: str = "local_user",
        session_id: str = "session_1",
        allow_duplicates: bool = False,
        lighting: str | None = None,
        background: str | None = None,
        distance_tag: str | None = None,
        consent_purpose: str = "landmark_training",
        consent_version: str = "1.0",
        allow_reconsent: bool = False,
        data_source: str = "human",
    ) -> dict[str, Any]:
        """Validate consent, hand presence, and duplicates before persisting a sample."""
        if data_source not in {"human", "synthetic"}:
            raise DatasetError("invalid_data_source", "data_source must be 'human' or 'synthetic'.", 400)
        if not consent_granted:
            raise DatasetError(
                "consent_required",
                "Explicit user consent is required before saving any sample locally.",
                403,
            )

        safe_dataset = validate_safe_identifier(dataset_id, "dataset_id")
        safe_label = validate_safe_identifier(label, "label")
        safe_subject = validate_safe_identifier(subject_id, "subject_id")
        safe_session = validate_safe_identifier(session_id, "session_id")
        safe_lighting = validate_safe_identifier(lighting, "lighting") if lighting else None
        safe_background = validate_safe_identifier(background, "background") if background else None
        safe_distance = validate_safe_identifier(distance_tag, "distance_tag") if distance_tag else None
        try:
            clean_purpose = validate_consent_purpose(consent_purpose)
            clean_version = validate_consent_version(consent_version)
        except ConsentError as exc:
            raise DatasetError(exc.code, exc.message, exc.status_code) from exc

        # Pre-check consent withdrawal before running detection or encoding PNG
        status_now = self.consent.get_subject_status(safe_subject, dataset_id=safe_dataset)
        purpose_blocked = status_now["global_withdrawn"] or (
            clean_purpose in status_now["withdrawn_purposes"]
        )
        if purpose_blocked and not allow_reconsent:
            raise DatasetError(
                "consent_withdrawn",
                f"Consent for subject '{safe_subject}' was withdrawn; further capture is blocked.",
                403,
            )

        obs = self.hand_detector.detect(rgb)
        if not obs.present or obs.landmarks is None:
            raise DatasetError(
                "sample_validation_failed",
                "Sample rejected: no valid hand detected.",
                422,
            )
        if obs.too_small:
            raise DatasetError(
                "sample_too_small",
                "Sample rejected: hand is too small in the frame.",
                422,
            )

        height, width = rgb.shape[:2]
        aspect_ratio = width / max(1, height)
        try:
            feats = extract_landmark_features(
                obs.landmarks,
                handedness=obs.handedness or "Right",
                aspect_ratio=aspect_ratio,
            )
        except LandmarkValidationError as exc:
            raise DatasetError("sample_validation_failed", str(exc), 422) from exc

        if feats.edge_clipped:
            raise DatasetError(
                "sample_edge_clipped",
                "Sample rejected: hand landmarks are clipped against the frame border. Center your hand and retry.",
                422,
            )

        buf = io.BytesIO()
        Image.fromarray(rgb, mode="RGB").save(buf, format="PNG")
        png_bytes = buf.getvalue()
        image_sha256 = hashlib.sha256(png_bytes).hexdigest()

        feature_vec = feats.feature_vector.tolist()
        canonical_flat = feats.canonical_coords.reshape(-1)
        sample_id = f"{safe_label}_{uuid.uuid4().hex[:12]}"
        img_rel = Path(safe_label) / f"{sample_id}.png"

        # Serialize consent re-check, duplicate check, PNG creation, consent grant,
        # and manifest append across threads and processes (lock order: consent -> raw).
        with self.consent.lock(), interprocess_file_lock(self.raw_lock_path):
            try:
                self.consent.check_can_grant_unlocked(
                    subject_id=safe_subject,
                    purpose=clean_purpose,
                    consent_version=clean_version,
                    dataset_id=safe_dataset,
                    consent_granted=consent_granted,
                    allow_reconsent=allow_reconsent,
                )
            except ConsentError as exc:
                raise DatasetError(exc.code, exc.message, exc.status_code) from exc

            _safe_path(self.raw_root)
            self.raw_root.mkdir(parents=True, exist_ok=True)
            ds_dir = self._dataset_dir(safe_dataset)
            ds_dir.mkdir(parents=True, exist_ok=True)
            label_dir = ds_dir / safe_label
            _safe_path(label_dir)
            label_dir.mkdir(parents=True, exist_ok=True)

            manifest_path = self._manifest_path(safe_dataset)
            if not allow_duplicates and manifest_path.exists():
                for rec in self._load_feature_records_unlocked(safe_dataset):
                    if rec.get("image_sha256") == image_sha256:
                        raise DatasetError(
                            "duplicate_image",
                            "Exact duplicate image already exists in this dataset.",
                            409,
                        )
                    if rec.get("label") == safe_label and "feature_vector" in rec:
                        prev_canon = np.asarray(rec["feature_vector"][:63], dtype=np.float32)
                        pose_dist = float(
                            np.linalg.norm(canonical_flat - prev_canon) / np.sqrt(63.0)
                        )
                        if pose_dist < 0.025:
                            raise DatasetError(
                                "near_duplicate_pose",
                                "Near-identical hand pose already captured for this label. Vary angle or distance slightly.",
                                409,
                            )

            img_candidate = ds_dir / img_rel
            _safe_path(img_candidate)
            img_abs = img_candidate.resolve()
            if not img_abs.is_relative_to(ds_dir):
                raise DatasetError("invalid_path", "Path safety check failed.", 400)

            tmp_img = img_abs.with_suffix(".png.tmp")
            try:
                with open(tmp_img, "wb") as f:
                    f.write(png_bytes)
                    f.flush()
                    os.fsync(f.fileno())
                os.replace(tmp_img, img_abs)

                try:
                    consent_ev = self.consent.grant_consent_unlocked(
                        subject_id=safe_subject,
                        dataset_id=safe_dataset,
                        consent_granted=consent_granted,
                        purpose=clean_purpose,
                        consent_version=clean_version,
                        allow_reconsent=allow_reconsent,
                    )
                except ConsentError as exc:
                    raise DatasetError(exc.code, exc.message, exc.status_code) from exc

                record = {
                    "sample_id": sample_id,
                    "dataset_id": safe_dataset,
                    "label": safe_label,
                    "subject_id": safe_subject,
                    "session_id": safe_session,
                    "handedness": feats.handedness,
                    "consent_granted": True,
                    "consent_id": consent_ev["consent_id"],
                    "consent_purpose": consent_ev["purpose"],
                    "consent_version": consent_ev["consent_version"],
                    "image_path": str(img_rel).replace("\\", "/"),
                    "image_sha256": image_sha256,
                    "width": int(width),
                    "height": int(height),
                    "aspect_ratio": round(aspect_ratio, 6),
                    "lighting": safe_lighting,
                    "background": safe_background,
                    "distance_tag": safe_distance,
                    "data_source": data_source,
                    "feature_vector": [round(float(v), 6) for v in feature_vec],
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
                append_fsync_line(manifest_path, json.dumps(record) + "\n")
            except Exception:
                tmp_img.unlink(missing_ok=True)
                img_abs.unlink(missing_ok=True)
                raise

        return {
            "sample_id": sample_id,
            "dataset_id": safe_dataset,
            "label": safe_label,
            "handedness": feats.handedness,
            "consent_id": consent_ev["consent_id"],
            "consent_purpose": consent_ev["purpose"],
            "data_source": data_source,
            "image_sha256": image_sha256,
            "created_at": record["created_at"],
        }

    def _rewrite_manifest_atomic(self, manifest_path: Path, records: list[dict[str, Any]]) -> None:
        payload = "".join(json.dumps(rec) + "\n" for rec in records)
        atomic_fsync_write(manifest_path, payload)

    def _remove_image_if_safe(self, ds_dir: Path, rel_path: str | None) -> bool:
        if not rel_path:
            return False
        raw_candidate = ds_dir / rel_path
        if raw_candidate.is_symlink():
            raise DatasetError("invalid_path", "Symlink image path rejected during deletion.", 400)
        candidate = raw_candidate.resolve()
        if not candidate.is_relative_to(ds_dir):
            raise DatasetError("invalid_path", "Unsafe image path rejected during deletion.", 400)
        if candidate.is_file():
            candidate.unlink()
            return True
        return False

    def delete_sample(self, dataset_id: str, sample_id: str) -> dict[str, Any]:
        """Atomically remove one sample's derived manifest record and raw PNG image."""
        safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
        safe_sample = validate_safe_identifier(sample_id, "sample_id")

        with interprocess_file_lock(self.raw_lock_path):
            ds_dir = self._dataset_dir(safe_ds)
            manifest_path = self._manifest_path(safe_ds)
            if not manifest_path.exists():
                raise DatasetError("dataset_not_found", f"Dataset '{safe_ds}' not found.", 404)

            records = self._load_feature_records_unlocked(safe_ds)
            kept = [r for r in records if r.get("sample_id") != safe_sample]
            removed = [r for r in records if r.get("sample_id") == safe_sample]
            if not removed:
                raise DatasetError("sample_not_found", f"Sample '{safe_sample}' not found in '{safe_ds}'.", 404)

            images_deleted = 0
            removed_ids = {str(r.get("sample_id")) for r in removed if r.get("sample_id")}
            for rec in removed:
                if self._remove_image_if_safe(ds_dir, rec.get("image_path")):
                    images_deleted += 1
            self._rewrite_manifest_atomic(manifest_path, kept)

        from .annotations import AnnotationLedger

        AnnotationLedger(self.settings.data_dir).delete_sample_annotations(
            safe_ds, removed_ids
        )

        return {
            "dataset_id": safe_ds,
            "sample_id": safe_sample,
            "deleted_samples": len(removed),
            "deleted_images": images_deleted,
            "remaining_samples": len(kept),
            "deletion_lifecycle": _deletion_lifecycle_summary(deleted=True),
        }

    def delete_subject_data(
        self,
        subject_id: str,
        *,
        dataset_id: str | None = None,
    ) -> dict[str, Any]:
        """Delete all stored images and derived landmark manifest rows for ``subject_id``."""
        safe_subject = validate_safe_identifier(subject_id, "subject_id")
        explicit_ds = validate_safe_identifier(dataset_id, "dataset_id") if dataset_id is not None else None

        total_samples = 0
        total_images = 0
        updated_datasets: list[str] = []

        removed_by_ds: dict[str, set[str]] = {}
        with interprocess_file_lock(self.raw_lock_path):
            targets = [explicit_ds] if explicit_ds is not None else self._safe_dataset_ids()
            for ds_id in targets:
                ds_dir = self._dataset_dir(ds_id)
                manifest_path = self._manifest_path(ds_id)
                if not manifest_path.exists():
                    continue
                records = self._load_feature_records_unlocked(ds_id)
                kept = [r for r in records if r.get("subject_id") != safe_subject]
                removed = [r for r in records if r.get("subject_id") == safe_subject]
                if not removed:
                    continue
                removed_by_ds[ds_id] = {
                    str(r.get("sample_id")) for r in removed if r.get("sample_id")
                }
                for rec in removed:
                    if self._remove_image_if_safe(ds_dir, rec.get("image_path")):
                        total_images += 1
                self._rewrite_manifest_atomic(manifest_path, kept)
                total_samples += len(removed)
                updated_datasets.append(ds_id)

        if removed_by_ds:
            from .annotations import AnnotationLedger

            ann = AnnotationLedger(self.settings.data_dir)
            for ds_id, sample_ids in removed_by_ds.items():
                ann.delete_sample_annotations(ds_id, sample_ids)

        if total_samples > 0:
            self.tombstones.record_deletion(
                subject_id=safe_subject,
                dataset_id=explicit_ds,
                deleted_samples=total_samples,
                reason="subject_deletion",
            )

        return {
            "subject_id": safe_subject,
            "deleted_samples": total_samples,
            "deleted_images": total_images,
            "datasets_updated": updated_datasets,
            "deletion_lifecycle": _deletion_lifecycle_summary(deleted=total_samples > 0),
        }

    @staticmethod
    def _parse_utc_timestamp(raw_ts: Any) -> datetime:
        if not isinstance(raw_ts, str) or not raw_ts.strip():
            raise ValueError("Missing or empty timestamp.")
        normalized = raw_ts.strip()
        if normalized.endswith("Z"):
            normalized = normalized[:-1] + "+00:00"
        parsed = datetime.fromisoformat(normalized)
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)

    def purge_expired_samples(
        self,
        *,
        retention_days: int | None = None,
        dataset_id: str | None = None,
        dry_run: bool = False,
        now: datetime | None = None,
    ) -> dict[str, Any]:
        """Remove samples (raw PNGs + derived manifest rows) older than retention_days."""
        days = self.settings.dataset_retention_days if retention_days is None else retention_days
        if days < 1:
            raise DatasetError("invalid_retention_days", "retention_days must be >= 1.", 400)
        ref_now = now or datetime.now(timezone.utc)
        if ref_now.tzinfo is None:
            ref_now = ref_now.replace(tzinfo=timezone.utc)
        else:
            ref_now = ref_now.astimezone(timezone.utc)
        cutoff = ref_now - timedelta(days=days)

        explicit_ds = validate_safe_identifier(dataset_id, "dataset_id") if dataset_id is not None else None

        expired_samples = 0
        deleted_images = 0
        affected_datasets: list[str] = []
        malformed_samples: list[dict[str, Any]] = []

        with interprocess_file_lock(self.raw_lock_path):
            targets = [explicit_ds] if explicit_ds is not None else self._safe_dataset_ids()
            for ds_id in targets:
                ds_dir = self._dataset_dir(ds_id)
                manifest_path = self._manifest_path(ds_id)
                if not manifest_path.exists():
                    continue
                records = self._load_feature_records_unlocked(ds_id)
                kept: list[dict[str, Any]] = []
                expired: list[dict[str, Any]] = []
                for rec in records:
                    ts_raw = rec.get("created_at")
                    try:
                        created = self._parse_utc_timestamp(ts_raw)
                    except Exception:
                        malformed_samples.append(
                            {
                                "dataset_id": ds_id,
                                "sample_id": rec.get("sample_id"),
                                "raw_created_at": str(ts_raw),
                            }
                        )
                        kept.append(rec)
                        continue
                    if created < cutoff:
                        expired.append(rec)
                    else:
                        kept.append(rec)
                if not expired:
                    continue
                expired_samples += len(expired)
                affected_datasets.append(ds_id)
                if not dry_run:
                    for rec in expired:
                        if self._remove_image_if_safe(ds_dir, rec.get("image_path")):
                            deleted_images += 1
                    self._rewrite_manifest_atomic(manifest_path, kept)

        return {
            "retention_days": days,
            "cutoff_iso": cutoff.isoformat(),
            "dry_run": dry_run,
            "expired_samples": expired_samples,
            "deleted_samples": 0 if dry_run else expired_samples,
            "deleted_images": 0 if dry_run else deleted_images,
            "datasets_affected": affected_datasets,
            "malformed_timestamp_count": len(malformed_samples),
            "malformed_samples": malformed_samples[:50],
        }

    def _load_feature_records_unlocked(self, dataset_id: str) -> list[dict[str, Any]]:
        manifest_path = self._manifest_path(dataset_id)
        if not manifest_path.exists():
            return []
        records: list[dict[str, Any]] = []
        with open(manifest_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    records.append(json.loads(line))
        return records

    def load_feature_records(self, dataset_id: str) -> list[dict[str, Any]]:
        with interprocess_file_lock(self.raw_lock_path):
            return self._load_feature_records_unlocked(dataset_id)
