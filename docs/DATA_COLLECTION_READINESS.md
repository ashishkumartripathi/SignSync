# SignSync — Human Data Collection Readiness Assessment (`Track 4.1`)

**Product:** SignSync (Version A)  
**Date:** 2026-12-05  
**Current Collection Posture:** Capture disabled by default (`SIGNARY_ENABLE_DATA_CAPTURE=false`); zero human participant recordings collected or stored.

---

## 1. Readiness Checklist Before Human Participant Enrollment

| Control Area | Implementation Verified | Operator Prerequisite Before Live Pilot |
| --- | --- | --- |
| **Consent & Withdrawal** | Purpose-bound `ConsentLedger`, withdrawal blocking, post-publication version eligibility checks (`training_eligible=false`), cascading deletion across PNGs, manifests, sessions & annotations, plus `TombstoneLedger`. | Obtain reviewed human-subjects ethics/consent form wording matching `consent_version` and offline signed forms if required by jurisdiction. |
| **Operator Access & Security** | Bearer token auth (`SIGNARY_OPERATOR_TOKEN`), proxy-header spoofing rejection, advisory cross-process locking (`file_lock.py`), `AuditIntegrityError` fail-closed audit log with rotatable `HMAC-SHA256` keys (`SIGNARY_AUDIT_HMAC_KEY`). | Deploy behind TLS 1.2+, configure `Content-Security-Policy`, set non-empty `SIGNARY_OPERATOR_TOKEN` & `SIGNARY_AUDIT_HMAC_KEY`, and ship `security_audit.jsonl` off-host. |
| **Recording Session Governance** | `RecordingSessionManager` tracks consent binding, technical camera metadata (PII-free), quality acceptance/rejection ratios, and lifecycle state. | Enforce pseudonymous participant IDs (`p_001` mapping held separately offline under restricted access). |
| **Annotation & Adjudication** | Append-only `AnnotationLedger` separates human truth from model output, flags disputes, excludes uncertain/unclassifiable clips, computes Cohen's / Fleiss' kappa honestly. | Ensure `>= 2` independent human annotators label an overlapping validation subset (`>= 30`–`50` items) to verify `kappa` prior to full scaling. |
| **Scientific Split & Metrics** | Strict `subject_id` participant-independent splits, duplicate & near-duplicate cross-split blocking, imbalance warnings, weighted-F1, OOV false-accept/reject, calibration `< 100` sample guard, full provenance. | Collect `>= 6–10` distinct participants across all 12 classes (with `>= 100` held-out test samples) before claiming human-corpus accuracy or empirical probability calibration. |

---

## 2. Go / No-Go Boundaries

- **READY (`Technical Pipeline`):** Software controls for privacy, locking, immutability, participant isolation, annotation provenance, metrics, and model lineage pass adversarial verification (`backend/tests/test_privacy_adversarial.py`, `backend/tests/test_track4_pipeline.py`, `backend/tests/test_track4_1_assurance.py`).
- **NOT YET CLAIMABLE (`Empirical Recognition Claims`):** Because zero real human recordings exist in this baseline, SignSync continues reporting **zero measured human accuracy** and blocks unvalidated experimental models from auto-promotion.
