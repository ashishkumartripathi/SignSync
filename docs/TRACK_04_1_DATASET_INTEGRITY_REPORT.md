# Track 4.1 — Dataset Integrity, Deletion Semantics & Assurance Report

**Product:** SignSync (Version A)  
**Branch:** `feature/sign-main-integration`  
**Baseline Reviewed:** `dc963be8002de62c87fec0252b7a753e5785f13b`  
**Audit Date:** 2026-12-05

---

## Executive Findings & Remediations

Adversarial verification of Track 4 surfaced **5 concrete integrity/methodology gaps**, each fixed and regression-tested in [`backend/tests/test_track4_1_assurance.py`](../backend/tests/test_track4_1_assurance.py):

| ID | Severity | Finding | Remediation Applied |
| --- | --- | --- | --- |
| **4.1-F1** | **HIGH** | Published historical dataset versions could still be passed to `train_landmark_model(version_id=...)` after a participant withdrew consent (`delete_existing_data=false`) or raw files were removed out of sync with live consent. | `DatasetVersionManager.verify_version()` now checks live `ConsentLedger` & `TombstoneLedger` eligibility without mutating the snapshot, returning `training_eligible: false` + `withdrawn_or_deleted_subjects`, and `train_landmark_model()` strictly refuses ineligible snapshots or unversioned withdrawn/tombstoned subjects. |
| **4.1-F2** | **HIGH** | Deleting samples/subjects in `DatasetStore` left annotation entries orphaned in `annotations/<dataset_id>_annotations.jsonl`. | Wired `AnnotationLedger.delete_sample_annotations()` directly inside `DatasetStore.delete_sample()` and `DatasetStore.delete_subject_data()`. |
| **4.1-F3** | **MEDIUM** | `validate_annotation_label()` permitted arbitrary unrecognized ASCII strings instead of enforcing SignSync's closed vocabulary. | Enforced closed membership against `CORE_LANDMARK_MAP` + `EXTENDED_ANNOTATION_LABELS` (`__unknown__`, `__negative__`, `__unclassifiable__`) unless explicit custom `allowed_labels` override is supplied. |
| **4.1-F4** | **MEDIUM** | `DatasetVersionManager.verify_version(verify_disk_files=True)` checked PNG `image_sha256` but did not re-check raw `manifest.jsonl` `feature_sha256`, and snapshots lacked a timestamp-independent `content_sha256` for reproducibility checks across publish runs. | Added `feature_sha256` verification during `verify_version()`, added timestamp-independent `content_sha256`, and verified reordering of `samples` fails `manifest_hash_mismatch`. |
| **4.1-F5** | **MEDIUM** | Total rejection (`coverage=0.0`) returned `gated_accuracy=0.0` instead of undefined `None`, unknown ground-truth labels were conflated into in-vocab metrics, calibration lacked `< 100` sample sufficiency warnings, and `split_dataset.py` stripped `.strip()` whitespace before validating `subject_id`. | Separated `unknown_truth_samples` from `in_vocab_samples`, returned `gated_accuracy=None` on total rejection, added `precision_defined`/`recall_defined` flags, added `sample_size_sufficient` (`>= 100`) checks, and enforced strict `\A[a-zA-Z0-9_-]{1,64}\Z` without whitespace stripping in splits. |

---

## Post-Publication Withdrawal & Deletion Policy

1. **Immutability Preserved:** Published `versions/<dataset_id>/<version_id>/manifest.json` files are **never silently rewritten** when a participant withdraws consent or deletes their data; their `manifest_sha256` remains intact as a verifiable historical audit artifact.
2. **Training Eligibility Blocked:** `verify_version()` evaluates live `ConsentLedger` + `TombstoneLedger` status for every participant in the snapshot. Any post-publication withdrawal or deletion sets `training_eligible = false` and blocks `train_landmark_model()`.
3. **Quarantine & Explicit Re-Consent:** Deleted subjects enter `deleted_subjects.jsonl` (`TombstoneLedger`) and are excluded from all new dataset versions (`deleted_subject_tombstone`) unless an explicit `grant_consent(..., allow_reconsent=True)` event is recorded *strictly after* the latest deletion timestamp.
4. **Derived Artifact Boundary:** Existing trained `.pkl` artifacts cannot be algebraically scrubbed of deleted participants' influence; operators must train and promote a new model from an eligible post-deletion dataset version.
