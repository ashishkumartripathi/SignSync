# Track 4 — Stage 0 Baseline Audit

**Product:** SignSync (Version A)  
**Repository:** `https://github.com/ashishkumartripathi/SignSync.git`  
**Branch:** `feature/sign-main-integration`  
**Verified Baseline Commit:** `c1663107ec708354e3fa659ec502e3c0f6f81e99`  
**Audit Date:** 2026-12-05

---

## 1. Repository & Test Suite Verification

- **Git Isolation:** `origin` points exclusively to `ashishkumartripathi/SignSync.git`; active branch is `feature/sign-main-integration` at `c1663107ec708354e3fa659ec502e3c0f6f81e99` with a clean working tree.
- **Backend Baseline (`python -m pytest -v`):** `145 passed, 2 skipped` (`backend/tests/test_numpy_cnn.py` 2 pre-existing skips). All Track 1–3.1 API, vision, pipeline, training, consent, and adversarial privacy tests pass.
- **Frontend Baseline (`npm run typecheck`, `npm test`, `npm run build`):** `tsc --noEmit` exited `0`, Vitest passed `4 files / 26 tests`, and `tsc -b && vite build` built `423` modules cleanly.

---

## 2. Current 12-Class Recognition Vocabulary

Defined authoritatively in `backend/app/vocabulary.py` (`CORE_LANDMARK_VOCABULARY`):

1. `open_palm` (`HELLO`)
2. `closed_fist` (`STOP`)
3. `thumbs_up` (`YES`)
4. `thumbs_down` (`NO`)
5. `ok_sign` (`OK`)
6. `peace_sign` (`PEACE`)
7. `pointing_index` (`ATTENTION`)
8. `three_fingers` (`THREE`)
9. `four_fingers` (`FOUR`)
10. `i_love_you` (`I LOVE YOU`)
11. `call_me` (`CALL`)
12. `l_sign` (`" "` word separator control)

Active runtime model in `backend/models/registry.json` is `signary-landmark-core-v1` (`deterministic_geometric_rules`, `trained=false`, `calibrated=false`, `humanCorpusEvaluation=null`). `signary-cnn-v1` remains permanently `failed_evaluation` (`usable=false`). No human-collected corpus exists in Git (`backend/data/` is git-ignored).

---

## 3. Existing Storage, Consent, Deletion, Training & Evaluation Inventory

### Reusable Components
- **Consent & Locking (`backend/app/dataset/consent.py`, `file_lock.py`):** Purpose-bound versioned consent grants (`landmark_training`, `gesture_evaluation`, `temporal_training`), global/per-purpose withdrawal blocking, and cross-process advisory locks (`msvcrt.locking` / `fcntl.flock`) + `fsync`.
- **Dataset Capture, Deletion & Retention (`backend/app/dataset/store.py`):** Hand-validated PNG + `79`-float feature capture inside `consent.lock -> .dataset.lock`, SHA-256 and canonical pose dedup checks, symlink/identifier defense, cascading subject/sample deletion with `deletion_lifecycle` summary, and UTC-normalized retention purges.
- **Operator Security & Audit (`backend/app/dataset_routes.py`, `privacy_audit.py`):** Fail-closed capture flag (`SIGNARY_ENABLE_DATA_CAPTURE=false`), constant-time bearer auth, extended reverse-proxy spoofing rejection, and keyed HMAC-SHA256 hash-chained audit logs with key rotation.
- **Model Registry (`backend/app/model_registry.py`):** SHA-256 artifact integrity verification, validation-gated promotion (`promote()`), and rollback (`rollback()`).
- **Evaluation Helpers (`backend/training/evaluate_landmarks.py`):** `compute_landmark_metrics` and `evaluate_consented_dataset` already separate synthetic vs. human evaluation metadata and compute p50/p95 latencies + sequence stability.

### Architectural Gaps Identified for Track 4
1. **No Recording Session Lifecycle:** `session_id` is an opaque string with no state machine (`created -> active -> completed | aborted`), camera/condition metadata, quality indicators, synthetic vs. human flag, or consent binding per session.
2. **No Human Annotation & Adjudication Workflow:** Uploaded samples accept an unverified string `label` with no reviewer identity, annotation history/revisions, disagreement detection, `uncertain`/`unclassifiable` states, or separation between human ground truth and model predictions.
3. **No Immutable Dataset Versioning & Deletion Tombstones:** `train_landmark.py` passes mutable `f"{dataset_id}:{len(records)}"` as `dataset_version`; manifest edits are not snapshot-hashed, and deleted subjects have no quarantine ledger preventing accidental re-inclusion in future versions.
4. **Participant Leakage & Fallback Flaws in `split_feature_records` (`backend/training/split_dataset.py`):**
   - Groups by `subject_id::session_id` rather than strictly by `subject_id`, allowing multiple sessions from the **same participant** to appear in both train and test.
   - Falls back silently to `stratified_sample_fallback_single_group` (splitting samples from a single participant across `train`/`val`/`test`) when `< 3` groups exist, violating participant independence.
   - Performs no explicit checks for cross-split near-duplicate feature vectors, missing test/val class coverage, or severe class imbalance prior to split certification.
5. **Missing Calibration & Per-Class Diagnostics in `train_landmark.py`:** Does not compute per-class precision/recall/F1, weighted-F1, Expected Calibration Error (ECE) + reliability bins, false-acceptance vs. false-rejection breakdowns, or record `git_revision` / software versions / immutable `dataset_version_id` & `split_version_id` in registry provenance.
6. **Unused Duplicate Registry Module:** `backend/app/dataset/registry.py` is unused legacy scaffolding alongside active `backend/app/model_registry.py` (noted for clarity; live code continues using `model_registry.py`).
