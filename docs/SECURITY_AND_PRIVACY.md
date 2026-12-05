# SignSync — Security & Privacy Architecture

Last reconciled: **2026-12-05** (Track 3.1 hardened) against [`backend/app/config.py`](../backend/app/config.py), [`backend/app/main.py`](../backend/app/main.py), [`backend/app/routes.py`](../backend/app/routes.py), [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py), [`backend/app/dataset/file_lock.py`](../backend/app/dataset/file_lock.py), [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py), [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), and [`backend/app/privacy_audit.py`](../backend/app/privacy_audit.py). See also [`docs/THREAT_MODEL.md`](THREAT_MODEL.md) and [`docs/TRACK_03_1_ADVERSARIAL_PRIVACY_REPORT.md`](TRACK_03_1_ADVERSARIAL_PRIVACY_REPORT.md).

> **Classification Notice:** Captured PNG hand images and extracted `79`-float `manifest.jsonl` landmark vectors are linkable biometric-adjacent data, not anonymous statistics. This codebase enforces technical safeguards and makes no formal regulatory compliance certification claim.

---

## 1. Frame Privacy vs. Operator Dataset Capture

1. **Zero Retention on Live Inference (`/api/v1/predict/frame`, `/api/v1/predict/image`)**:
   - Uploaded images and webcam frames are decoded in RAM (`io.BytesIO` -> NumPy array), classified, and discarded immediately upon response completion.
   - Inference routes never write images, crops, landmarks, or transcript text to `SIGNARY_DATA_DIR` or any database.
   - Logging emits structured operational metadata only (`request_id`, path, status, latency), never raw pixel payloads or base64 strings.

2. **Operator-Gated Local Dataset Capture (`/api/v1/dataset/*`)**:
   - Disabled by default (`SIGNARY_ENABLE_DATA_CAPTURE=false`): every dataset, consent, retention, audit, and model-admin endpoint rejects with **HTTP `403` (`dataset_capture_disabled`)** and writes **zero files** inside `SIGNARY_DATA_DIR`.
   - **Operator boundary (`require_operator_access`)**: When `SIGNARY_ENABLE_DATA_CAPTURE=true`:
     - If `SIGNARY_OPERATOR_TOKEN` is set, callers must supply `Authorization: Bearer <token>`, compared via constant-time `hmac.compare_digest`.
     - If `SIGNARY_OPERATOR_TOKEN` is empty, only unproxied loopback client hosts (`127.0.0.1`, `::1`, `localhost`, `testclient`) are permitted; requests containing `X-Forwarded-For`, `Forwarded`, `X-Real-IP`, `True-Client-IP`, `CF-Connecting-IP`, `X-Forwarded-Host`, or `X-Forwarded-Proto` are rejected with **HTTP `403` (`operator_auth_required`)**.

---

## 2. Purpose-Bound Consent, Concurrency, Deletion & Retention

- **Purpose-Bound Consent (`ConsentLedger`):** Stored lazily at `SIGNARY_DATA_DIR/consent/consent_records.jsonl` under `consent.lock`. Tracks explicit `consent_granted`, allowed `purpose` (`landmark_training`, `gesture_evaluation`, `temporal_training`), and `consent_version`. Consent for one purpose does not authorize other purposes.
- **TOCTOU-Safe Capture & Withdrawal Blocking (`DatasetStore` + `file_lock.py`):**
  - Sample captures serialize final consent checking (`check_can_grant_unlocked`), duplicate image/pose checks, atomic `.png.tmp -> .png` write, consent append (`grant_consent_unlocked`), and `fsync`-flushed manifest append inside deterministic cross-process locks (`consent.lock` -> `.dataset.lock`, backed by `msvcrt.locking` on Windows and `fcntl.flock` on POSIX).
  - Faults during consent or manifest append clean up partial temporary and target PNGs automatically.
  - `POST /api/v1/dataset/consent/withdraw` records global or per-purpose withdrawal immediately under `consent.lock`, deletes stored PNGs and manifest rows by default, and blocks subsequent captures (`403 consent_withdrawn`) unless `allow_reconsent=true` is explicitly supplied.
- **Atomic Deletion & Explicit Lifecycle Scope:** `DELETE /api/v1/dataset/{dataset_id}/samples/{sample_id}` and `DELETE /api/v1/dataset/subjects/{subject_id}` remove raw PNG images and rewrite `manifest.jsonl` via `atomic_fsync_write` (`tmp` + `fsync` + `os.replace`) while rejecting symlinks (`ensure_not_symlink`). Responses return explicit `deletion_lifecycle` status clarifying `local_raw_and_manifest: "deleted"` vs `previously_trained_models: "externally_retained_requires_retrain"`.
- **Retention Enforcement:** `SIGNARY_DATASET_RETENTION_DAYS` (default `30`) configures `POST /api/v1/dataset/retention/purge` (supporting `dry_run` preview and live cleanup). Both ISO-8601 `Z` and non-UTC timezone offsets normalize strictly to UTC before cutoff comparison, while records with unparseable timestamps are kept safely and reported in `malformed_timestamp_count` / `malformed_samples`.
- **Dataset Studio Governance UI (`frontend/src/pages/DatasetStudio.tsx`):** Exposes operator-only controls for consent status inspection, two-step confirmed withdrawal/deletion and sample deletion, dry-run/live retention checks, and audit hash/HMAC verification.

---

## 3. Tamper-Evident Audit Logging & Key Rotation

- **Sanitized Append-Only Audit Log (`SecurityAuditLog`):** Serialized via `audit.lock` (`interprocess_file_lock` + `fsync`) at `SIGNARY_DATA_DIR/audit/security_audit.jsonl` (POSIX `0o600` when supported). Redacts secrets, bearer tokens, raw images, and landmark arrays via `FORBIDDEN_AUDIT_KEYS`.
- **Fail-Closed Verification & Schema Strictness:**
  - Sequential SHA-256 hash chaining (`prev_hash` -> `entry_hash`). Corrupt/truncated trailing records raise `AuditIntegrityError` rather than resetting `prev_hash` to `"0"*64`.
  - `verify_chain()` rejects unexpected/injected JSON keys (`_RECORD_KEYS`), duplicate `event_id` replays, broken hash links, missing signatures, and HMAC mismatches.
- **Key Rotation (`SIGNARY_AUDIT_HMAC_KEY` + `SIGNARY_AUDIT_HMAC_PREVIOUS_KEYS`):** Each keyed entry records an 8-character SHA-256 `key_id`. Rotating the active signing key while keeping comma-separated prior keys in `SIGNARY_AUDIT_HMAC_PREVIOUS_KEYS` allows continuous verification of historical and newly written entries without invalidating prior audit logs.
- **Key Management & Residual Limits:** Environment secrets must never live inside `SIGNARY_DATA_DIR` or Git. Even with keyed HMAC, a privileged host adversary with read access to runtime environment variables and local disks can forge logs; forward audit records off-host to WORM / SIEM storage for strong non-repudiation.

---

## 4. Input Validation, HTTP Headers & Known Residuals

- **Resource & Identifier Bounds:** `SIGNARY_MAX_UPLOAD_BYTES` (`8 MiB`), `SIGNARY_MAX_BASE64_CHARS` (`12,582,912`), `SIGNARY_MAX_IMAGE_PIXELS` (`24,000,000`), `ConfigDict(extra="forbid")` schemas, strict ASCII `\A[a-zA-Z0-9_-]{1,64}\Z` identifiers (`validate_safe_identifier`, `validate_consent_identifier`), Windows reserved device name blocking (`CON`, `NUL`, `PRN`, `AUX`, `COM1`-`9`, `LPT1`-`9`), symlink refusal, and `.resolve().is_relative_to(...)` path confinement.
- **HTTP Headers emitted by `backend/app/main.py`:**
  - `X-Request-Id`
  - `X-Response-Time-Ms`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - *(Note: `Content-Security-Policy` is not currently set by `main.py` and should be configured at a TLS 1.2+ reverse proxy before any non-localhost deployment.)*
- **CORS:** Restricted to `SIGNARY_CORS_ORIGINS` (`http://localhost:5173`, `http://127.0.0.1:5173`) for `GET`, `POST`, `DELETE`, `OPTIONS`.
