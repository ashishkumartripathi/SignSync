# SignSync — Dataset Versioning & Provenance Standard (`Track 4`)

**Implementation:** [`backend/app/dataset/versioning.py`](../backend/app/dataset/versioning.py) (`DatasetVersionManager`), [`backend/app/dataset/tombstones.py`](../backend/app/dataset/tombstones.py) (`TombstoneLedger`), [`backend/training/train_landmark.py`](../backend/training/train_landmark.py), [`backend/app/model_registry.py`](../backend/app/model_registry.py).

---

## 1. Immutable Dataset Snapshots

Publishing a dataset version (`POST /api/v1/dataset/{dataset_id}/versions`) creates an immutable file at `SIGNARY_DATA_DIR/versions/<dataset_id>/<version_id>/manifest.json`:

1. **Snapshot Fields:**
   - `dataset_version_id` (`dv_<YYYYMMDD_HHMMSS>_<digest10>` or explicit unique slug)
   - `data_source` (`"human_consented"` or `"synthetic"`; `"human_consented"` rejects any synthetic record cleanly)
   - `included_sample_count`, `included_sample_ids`, and canonical ordered `samples` (`sample_id`, `subject_id`, `session_id`, `label`, `truth_source`, `annotation_version`, `consent_id`, `consent_purpose`, `image_sha256`, `feature_sha256`, `split`)
   - `excluded_count`, `exclusion_counts`, and per-sample `excluded_samples` reasons (`invalid_consent_ref`, `withdrawn_consent`, `deleted_subject_tombstone`, `missing_annotation`, `disputed_annotation`, `excluded_uncertain`, `excluded_unclassifiable`)
   - `annotation_version_digest`, `consent_provenance`, `label_distribution`, `split_config`, `split_version_id`, `split_assignments`, `split_validation`, and `created_at`
   - `manifest_sha256`: canonical SHA-256 computed over sorted snapshot fields.
2. **Immutability Enforcement:** Attempting to publish under an existing `version_id` fails with **HTTP `409` (`version_immutable`)**. Any addition, removal, or relabeling of data requires publishing a new version ID.
3. **Manifest & Artifact Verification:** `GET /api/v1/dataset/{dataset_id}/versions/{version_id}/verify` (and `train_landmark_model(version_id=...)`) recomputes `manifest_sha256`, validates split invariants (`validate_split_integrity`), checks `split_version_id`, and verifies every sample's raw PNG `image_sha256` on disk before training.

---

## 2. Deleted-Subject Quarantine (`TombstoneLedger`)

- Deleting a subject (`DELETE /api/v1/dataset/subjects/{subject_id}`) or withdrawing consent with `delete_existing_data=true` appends a tombstone record to `SIGNARY_DATA_DIR/consent/deleted_subjects.jsonl`.
- If raw manifest lines from an external backup or interrupted job later re-introduce a deleted subject's samples, `DatasetVersionManager.publish_version()` detects the tombstone via `is_subject_quarantined()` and excludes every sample (`deleted_subject_tombstone`), unless a valid `grant_consent(..., allow_reconsent=True)` occurred strictly *after* the deletion timestamp.

---

## 3. Model Training & Registry Provenance

Every `train_landmark_model()` run stores full lineage in both the model directory's `manifest.json` and `backend/models/registry.json`:
- `dataset_version_id`, `split_version_id`, `data_source`, `human_evaluation_conducted`
- `selected_algorithm`, exact `hyperparameters`, `empirically_calibrated`
- `software_versions` (`python`, `numpy`, `scikit_learn`, `pillow`, `pydantic`), `git_revision`, `random_seed`, `trained_at`
- `artifact_sha256` (`model.pkl`), `metrics`, and explicit promotion status (`staged` or `failed_evaluation`; `auto_promote=false` by default).
- **Retraining Notice:** Deleting or withdrawing participant data removes PNGs, manifests, sessions, and annotations, **not** statistical boundaries embedded inside previously exported `.pkl` artifacts; operators must retrain a new model on a clean post-deletion dataset version and promote it before retiring superseded models.
