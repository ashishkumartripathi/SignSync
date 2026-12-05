"""Immutable dataset versioning, consent/annotation filtering & manifest verification."""

from __future__ import annotations

import hashlib
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from training.split_dataset import SplitValidationError, split_participant_independent, validate_split_integrity

from .annotations import AnnotationLedger
from .consent import ConsentLedger
from .file_lock import atomic_fsync_write, ensure_not_symlink, interprocess_file_lock
from .store import DatasetError, DatasetStore, validate_safe_identifier
from .tombstones import TombstoneLedger


class VersioningError(ValueError):
    """Raised when publishing or verifying an immutable dataset snapshot fails."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _canonical_manifest_hash(payload: dict[str, Any]) -> str:
    clone = {k: v for k, v in payload.items() if k != "manifest_sha256"}
    canonical = json.dumps(clone, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _canonical_content_hash(payload: dict[str, Any]) -> str:
    """Deterministic digest independent of publish timestamp or version ID."""
    content_fields = {
        "schema_version": payload.get("schema_version"),
        "dataset_id": payload.get("dataset_id"),
        "data_source": payload.get("data_source"),
        "samples": [
            {k: v for k, v in s.items() if k != "sample_id"}
            for s in (payload.get("samples") or [])
        ],
        "exclusion_counts": payload.get("exclusion_counts"),
        "annotation_version_digest": payload.get("annotation_version_digest"),
        "consent_provenance": payload.get("consent_provenance"),
        "label_distribution": payload.get("label_distribution"),
        "split_version_id": payload.get("split_version_id"),
    }
    canonical = json.dumps(content_fields, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _feature_digest(vec: list[float] | None) -> str:
    canonical = json.dumps(vec or [], separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class DatasetVersionManager:
    """Manages immutable dataset snapshots under data_dir/versions/<dataset_id>/<version_id>."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = Path(data_dir).resolve()
        self.versions_root = (self.data_dir / "versions").resolve()
        self.lock_path = self.versions_root / "versions.lock"
        self.consent = ConsentLedger(self.data_dir)
        self.tombstones = TombstoneLedger(self.data_dir)
        self.annotations = AnnotationLedger(self.data_dir)

    def _version_manifest_path(self, dataset_id: str, version_id: str) -> Path:
        try:
            safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
            safe_ver = validate_safe_identifier(version_id, "version_id")
        except DatasetError as exc:
            raise VersioningError(exc.code, exc.message, exc.status_code) from exc
        ds_root = self.versions_root / safe_ds
        ver_dir = ds_root / safe_ver
        manifest = ver_dir / "manifest.json"
        for p in (self.versions_root, ds_root, ver_dir, manifest):
            try:
                ensure_not_symlink(p)
            except ValueError as exc:
                raise VersioningError("invalid_path", str(exc), 400) from exc
        return manifest

    def _verify_consent_provenance(
        self,
        *,
        record: dict[str, Any],
        consent_events_by_id: dict[str, dict[str, Any]],
        subject_status_cache: dict[str, dict[str, Any]],
        dataset_id: str,
        data_source: str,
    ) -> str | None:
        """Return exclusion reason string if record fails consent provenance, else None."""
        subject_id = str(record.get("subject_id") or "")
        if self.tombstones.is_subject_quarantined(
            subject_id, dataset_id=dataset_id, consent_ledger=self.consent
        ):
            return "deleted_subject_tombstone"

        if data_source == "synthetic" and record.get("data_source") == "synthetic":
            return None

        if not bool(record.get("consent_granted")):
            return "consent_not_granted"

        consent_id = str(record.get("consent_id") or "")
        purpose = str(record.get("consent_purpose") or "landmark_training")
        ev = consent_events_by_id.get(consent_id)
        if ev is None or ev.get("action") != "grant" or ev.get("subject_id") != subject_id:
            return "invalid_consent_ref"
        if ev.get("purpose") != purpose:
            return "invalid_consent_purpose"

        status = subject_status_cache.get(subject_id)
        if status is None:
            status = self.consent.get_subject_status(subject_id, dataset_id=dataset_id)
            subject_status_cache[subject_id] = status
        if status.get("global_withdrawn") or purpose in status.get("withdrawn_purposes", []):
            return "withdrawn_consent"
        return None

    def publish_version(
        self,
        *,
        store: DatasetStore,
        dataset_id: str,
        version_id: str | None = None,
        data_source: str = "human_consented",
        require_annotations: bool = True,
        split_seed: int = 42,
        train_ratio: float = 0.70,
        val_ratio: float = 0.15,
        test_ratio: float = 0.15,
        near_duplicate_threshold: float = 0.015,
        require_full_class_coverage: bool = False,
        imbalance_ratio_warn: float = 5.0,
    ) -> dict[str, Any]:
        """Freeze an immutable dataset snapshot with consent, annotation & split provenance."""
        if data_source not in {"human_consented", "synthetic"}:
            raise VersioningError(
                "invalid_data_source",
                "data_source must be 'human_consented' or 'synthetic'.",
                400,
            )

        safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
        raw_records = store.load_feature_records(safe_ds)
        if not raw_records:
            raise VersioningError(
                "empty_dataset", f"No captured samples found in '{safe_ds}'.", 404
            )

        # Load consent events once under lock
        with self.consent.lock():
            consent_events = self.consent._load_events()
        consent_by_id = {str(e.get("consent_id")): e for e in consent_events if e.get("consent_id")}
        subject_status_cache: dict[str, dict[str, Any]] = {}

        ann_summary = self.annotations.summarize_dataset(safe_ds)
        resolutions = ann_summary["resolutions"]

        included_records: list[dict[str, Any]] = []
        excluded: list[dict[str, Any]] = []
        exclusion_counts: dict[str, int] = defaultdict(int)
        annotation_versions_used: dict[str, int] = {}

        for rec in raw_records:
            sample_id = str(rec.get("sample_id") or "")
            if data_source == "human_consented" and rec.get("data_source") == "synthetic":
                excluded.append({"sample_id": sample_id, "reason": "synthetic_in_human_dataset"})
                exclusion_counts["synthetic_in_human_dataset"] += 1
                continue

            consent_err = self._verify_consent_provenance(
                record=rec,
                consent_events_by_id=consent_by_id,
                subject_status_cache=subject_status_cache,
                dataset_id=safe_ds,
                data_source=data_source,
            )
            if consent_err:
                excluded.append({"sample_id": sample_id, "reason": consent_err})
                exclusion_counts[consent_err] += 1
                continue

            res = resolutions.get(sample_id)
            effective_label = str(rec.get("label") or "")
            ann_ver = 0
            truth_source = "raw_capture_unverified"
            if require_annotations:
                if not res or res["status"] == "unannotated":
                    excluded.append({"sample_id": sample_id, "reason": "missing_annotation"})
                    exclusion_counts["missing_annotation"] += 1
                    continue
                if res["status"] == "disputed":
                    excluded.append({"sample_id": sample_id, "reason": "disputed_annotation"})
                    exclusion_counts["disputed_annotation"] += 1
                    continue
                if res["status"].startswith("excluded_"):
                    reason = res["status"]
                    excluded.append({"sample_id": sample_id, "reason": reason})
                    exclusion_counts[reason] += 1
                    continue
                effective_label = str(res["resolved_label"])
                ann_ver = int(res["latest_version"])
                truth_source = str(res["truth_source"] or "human_annotator")
                annotation_versions_used[sample_id] = ann_ver
            elif res and res.get("resolved_label"):
                effective_label = str(res["resolved_label"])
                ann_ver = int(res["latest_version"])
                truth_source = str(res["truth_source"] or "human_annotator")
                annotation_versions_used[sample_id] = ann_ver

            enriched = {
                **rec,
                "label": effective_label,
                "annotation_version": ann_ver,
                "truth_source": truth_source,
            }
            included_records.append(enriched)

        if len(included_records) < 6:
            raise VersioningError(
                "insufficient_valid_samples",
                (
                    f"Only {len(included_records)} valid sample(s) remain after consent/tombstone/"
                    f"annotation filtering (exclusions={dict(exclusion_counts)})."
                ),
                422,
            )

        try:
            splits = split_participant_independent(
                included_records,
                train_ratio=train_ratio,
                val_ratio=val_ratio,
                test_ratio=test_ratio,
                seed=split_seed,
                require_full_class_coverage=require_full_class_coverage,
                near_duplicate_threshold=near_duplicate_threshold,
                imbalance_ratio_warn=imbalance_ratio_warn,
            )
        except SplitValidationError as exc:
            raise VersioningError(exc.code, exc.message, 422) from exc

        split_map: dict[str, str] = {}
        for split_name in ("train", "val", "test"):
            for r in splits[split_name]:
                split_map[str(r["sample_id"])] = split_name

        # Canonical ordered sample entries (immutable provenance without exposing raw PII)
        snapshot_samples = []
        for r in sorted(included_records, key=lambda x: str(x["sample_id"])):
            sid = str(r["sample_id"])
            snapshot_samples.append(
                {
                    "sample_id": sid,
                    "subject_id": r["subject_id"],
                    "session_id": r.get("session_id"),
                    "label": r["label"],
                    "truth_source": r["truth_source"],
                    "annotation_version": r["annotation_version"],
                    "consent_id": r.get("consent_id"),
                    "consent_purpose": r.get("consent_purpose"),
                    "image_path": r.get("image_path"),
                    "image_sha256": r.get("image_sha256"),
                    "feature_sha256": _feature_digest(r.get("feature_vector")),
                    "split": split_map[sid],
                }
            )

        ann_digest = hashlib.sha256(
            json.dumps(annotation_versions_used, sort_keys=True, separators=(",", ":")).encode(
                "utf-8"
            )
        ).hexdigest()[:16]
        content_digest = hashlib.sha256(
            json.dumps(snapshot_samples, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()[:10]
        resolved_ver_id = version_id or (
            f"dv_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{content_digest}"
        )

        label_dist = dict(sorted(Counter(s["label"] for s in snapshot_samples).items()))
        manifest_path = self._version_manifest_path(safe_ds, resolved_ver_id)

        payload: dict[str, Any] = {
            "schema_version": 1,
            "dataset_id": safe_ds,
            "dataset_version_id": resolved_ver_id,
            "data_source": data_source,
            "synthetic": data_source == "synthetic",
            "immutable": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "included_sample_count": len(snapshot_samples),
            "included_sample_ids": [s["sample_id"] for s in snapshot_samples],
            "samples": snapshot_samples,
            "excluded_count": len(excluded),
            "exclusion_counts": dict(sorted(exclusion_counts.items())),
            "excluded_samples": excluded,
            "annotation_version_digest": ann_digest,
            "consent_provenance": {
                "distinct_consent_ids": len(
                    {s["consent_id"] for s in snapshot_samples if s.get("consent_id")}
                ),
                "purposes": sorted(
                    {str(s["consent_purpose"]) for s in snapshot_samples if s.get("consent_purpose")}
                ),
                "participant_count": len({s["subject_id"] for s in snapshot_samples}),
            },
            "label_distribution": label_dist,
            "split_config": {
                "strategy": splits["strategy"],
                "seed": split_seed,
                "train_ratio": train_ratio,
                "val_ratio": val_ratio,
                "test_ratio": test_ratio,
                "near_duplicate_threshold": near_duplicate_threshold,
            },
            "split_version_id": splits["validation"]["split_version_id"],
            "split_assignments": split_map,
            "split_validation": splits["validation"],
        }
        payload["content_sha256"] = _canonical_content_hash(payload)
        payload["manifest_sha256"] = _canonical_manifest_hash(payload)

        with interprocess_file_lock(self.lock_path):
            if manifest_path.exists():
                raise VersioningError(
                    "version_immutable",
                    (
                        f"Dataset version '{resolved_ver_id}' already exists and is immutable. "
                        f"Create a new version ID for updated data."
                    ),
                    409,
                )
            atomic_fsync_write(manifest_path, json.dumps(payload, indent=2))
        return payload

    def get_version(self, dataset_id: str, version_id: str) -> dict[str, Any]:
        manifest_path = self._version_manifest_path(dataset_id, version_id)
        with interprocess_file_lock(self.lock_path):
            if not manifest_path.exists():
                raise VersioningError(
                    "version_not_found",
                    f"Dataset version '{version_id}' not found in '{dataset_id}'.",
                    404,
                )
            return json.loads(manifest_path.read_text(encoding="utf-8"))

    def list_versions(self, dataset_id: str) -> list[dict[str, Any]]:
        safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
        ds_dir = self.versions_root / safe_ds
        with interprocess_file_lock(self.lock_path):
            if not ds_dir.exists() or ds_dir.is_symlink():
                return []
            summaries: list[dict[str, Any]] = []
            for ver_dir in sorted(ds_dir.iterdir()):
                m = ver_dir / "manifest.json"
                if ver_dir.is_dir() and not ver_dir.is_symlink() and m.exists() and not m.is_symlink():
                    data = json.loads(m.read_text(encoding="utf-8"))
                    summaries.append(
                        {
                            "dataset_version_id": data["dataset_version_id"],
                            "data_source": data["data_source"],
                            "created_at": data["created_at"],
                            "included_sample_count": data["included_sample_count"],
                            "excluded_count": data["excluded_count"],
                            "split_version_id": data["split_version_id"],
                            "manifest_sha256": data["manifest_sha256"],
                        }
                    )
            return summaries

    def verify_version(
        self,
        dataset_id: str,
        version_id: str,
        *,
        store: DatasetStore | None = None,
        verify_disk_files: bool = True,
        check_consent_eligibility: bool = True,
    ) -> dict[str, Any]:
        """Verify manifest SHA-256, content digest, split integrity, disk files, and live consent eligibility.

        Historical published versions are never rewritten when consent is withdrawn
        post-publication; instead ``training_eligible`` becomes ``False`` while
        preserving historical manifest provenance.
        """
        manifest = self.get_version(dataset_id, version_id)
        recorded_hash = str(manifest.get("manifest_sha256") or "")
        computed_hash = _canonical_manifest_hash(manifest)
        if not recorded_hash or recorded_hash != computed_hash:
            return {
                "verified": False,
                "training_eligible": False,
                "dataset_id": dataset_id,
                "dataset_version_id": version_id,
                "error": "manifest_hash_mismatch",
                "recorded_sha256": recorded_hash,
                "computed_sha256": computed_hash,
                "withdrawn_or_deleted_subjects": [],
            }

        recorded_content = str(manifest.get("content_sha256") or "")
        computed_content = _canonical_content_hash(manifest)
        if recorded_content and recorded_content != computed_content:
            return {
                "verified": False,
                "training_eligible": False,
                "dataset_id": dataset_id,
                "dataset_version_id": version_id,
                "error": "content_hash_mismatch",
                "withdrawn_or_deleted_subjects": [],
            }

        samples = manifest.get("samples") or []
        split_buckets: dict[str, list[dict[str, Any]]] = {"train": [], "val": [], "test": []}
        for s in samples:
            sp = s.get("split")
            if sp not in split_buckets:
                return {
                    "verified": False,
                    "training_eligible": False,
                    "dataset_id": dataset_id,
                    "dataset_version_id": version_id,
                    "error": f"invalid_split_assignment:{s.get('sample_id')}",
                    "withdrawn_or_deleted_subjects": [],
                }
            split_buckets[sp].append(s)

        try:
            split_check = validate_split_integrity(
                split_buckets,
                near_duplicate_threshold=0.0,
            )
        except SplitValidationError as exc:
            return {
                "verified": False,
                "training_eligible": False,
                "dataset_id": dataset_id,
                "dataset_version_id": version_id,
                "error": f"split_invalid:{exc.code}",
                "withdrawn_or_deleted_subjects": [],
            }

        if split_check["split_version_id"] != manifest.get("split_version_id"):
            return {
                "verified": False,
                "training_eligible": False,
                "dataset_id": dataset_id,
                "dataset_version_id": version_id,
                "error": "split_version_id_mismatch",
                "withdrawn_or_deleted_subjects": [],
            }

        disk_mismatches: list[str] = []
        if verify_disk_files and store is not None:
            ds_dir = store._dataset_dir(dataset_id)
            raw_by_id = {
                str(r.get("sample_id")): r for r in store.load_feature_records(dataset_id)
            }
            for s in samples:
                sid = str(s["sample_id"])
                raw = raw_by_id.get(sid)
                if raw is None:
                    disk_mismatches.append(f"missing_manifest_row:{sid}")
                    continue
                if s.get("feature_sha256") and _feature_digest(raw.get("feature_vector")) != s["feature_sha256"]:
                    disk_mismatches.append(f"feature_sha256_mismatch:{sid}")
                img_path = ds_dir / str(s.get("image_path") or "")
                if not img_path.is_file():
                    disk_mismatches.append(f"missing_image:{sid}")
                    continue
                actual_img_sha = hashlib.sha256(img_path.read_bytes()).hexdigest()
                if actual_img_sha != s.get("image_sha256"):
                    disk_mismatches.append(f"image_sha256_mismatch:{sid}")

        if disk_mismatches:
            return {
                "verified": False,
                "training_eligible": False,
                "dataset_id": dataset_id,
                "dataset_version_id": version_id,
                "error": "disk_artifact_mismatch",
                "mismatches": disk_mismatches[:25],
                "withdrawn_or_deleted_subjects": [],
            }

        withdrawn_or_deleted: set[str] = set()
        if check_consent_eligibility and manifest.get("data_source") != "synthetic":
            with self.consent.lock():
                consent_events = self.consent._load_events()
            consent_by_id = {
                str(e.get("consent_id")): e for e in consent_events if e.get("consent_id")
            }
            status_cache: dict[str, dict[str, Any]] = {}
            for s in samples:
                subj = str(s.get("subject_id") or "")
                purpose = str(s.get("consent_purpose") or "landmark_training")
                cid = str(s.get("consent_id") or "")
                if self.tombstones.is_subject_quarantined(
                    subj, dataset_id=dataset_id, consent_ledger=self.consent
                ):
                    withdrawn_or_deleted.add(subj)
                    continue
                ev = consent_by_id.get(cid)
                if ev is None or ev.get("action") != "grant" or ev.get("subject_id") != subj:
                    withdrawn_or_deleted.add(subj)
                    continue
                st = status_cache.get(subj)
                if st is None:
                    st = self.consent.get_subject_status(subj, dataset_id=dataset_id)
                    status_cache[subj] = st
                if st.get("global_withdrawn") or purpose in st.get("withdrawn_purposes", []):
                    withdrawn_or_deleted.add(subj)

        eligible = len(withdrawn_or_deleted) == 0
        return {
            "verified": True,
            "training_eligible": eligible,
            "eligibility_reason": (
                None if eligible else "post_publication_consent_withdrawal_or_deletion"
            ),
            "withdrawn_or_deleted_subjects": sorted(withdrawn_or_deleted),
            "dataset_id": dataset_id,
            "dataset_version_id": version_id,
            "content_sha256": computed_content,
            "manifest_sha256": computed_hash,
            "split_version_id": split_check["split_version_id"],
            "sample_count": len(samples),
            "error": None,
        }
