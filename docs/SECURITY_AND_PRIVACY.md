# SignSync — Security & Privacy Architecture

Last reconciled: **2026-12-05** against [`backend/app/main.py`](../backend/app/main.py), [`backend/app/routes.py`](../backend/app/routes.py), [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py), [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py), [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), and [`backend/app/privacy_audit.py`](../backend/app/privacy_audit.py).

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
     - If `SIGNARY_OPERATOR_TOKEN` is empty, only unproxied loopback client hosts (`127.0.0.1`, `::1`, `localhost`, `testclient`) are permitted; requests containing `X-Forwarded-For` or `Forwarded` headers are rejected with **HTTP `403` (`operator_auth_required`)**.

---

## 2. Purpose-Bound Consent, Deletion & Retention

- **Purpose-Bound Consent (`ConsentLedger`):** Stored lazily at `SIGNARY_DATA_DIR/consent/consent_records.jsonl`. Tracks explicit `consent_granted`, allowed `purpose` (`landmark_training`, `gesture_evaluation`, `temporal_training`), and `consent_version`. Consent for one purpose does not authorize other purposes.
- **Withdrawal & Collection Blocking:** `POST /api/v1/dataset/consent/withdraw` records withdrawal (globally or per purpose), triggers cascading deletion of existing participant PNGs and manifest rows by default, and blocks subsequent captures (`403 consent_withdrawn`) unless `allow_reconsent=true` is explicitly supplied.
- **Atomic Deletion:** `DELETE /api/v1/dataset/{dataset_id}/samples/{sample_id}` and `DELETE /api/v1/dataset/subjects/{subject_id}` remove both raw PNG images and derived `manifest.jsonl` landmark entries using thread-locked atomic file replacement (`os.replace`).
- **Retention Enforcement:** `SIGNARY_DATASET_RETENTION_DAYS` (default `30`) configures `POST /api/v1/dataset/retention/purge` (supports `dry_run` preview and live cleanup). Purges remain explicitly operator-triggered so existing datasets are never silently deleted.
- **Limitation:** Deleting dataset samples does not unlearn weights inside previously trained `model.pkl` checkpoints or erase external offline backups.

---

## 3. Tamper-Evident Security Audit Logging & Key Management

- **Sanitized Append-Only Audit Log (`SecurityAuditLog`):** Written lazily to `SIGNARY_DATA_DIR/audit/security_audit.jsonl` (POSIX `0o600` mode when applicable). Automatically redacts secrets, bearer tokens, raw images, and landmark sequences via `FORBIDDEN_AUDIT_KEYS`.
- **Integrity Layers:**
  - Always computes sequential SHA-256 hash chaining (`prev_hash` -> `entry_hash`).
  - When `SIGNARY_AUDIT_HMAC_KEY` is configured via runtime environment/secret manager, also attaches keyed `HMAC-SHA256` (`entry_hmac`) and a truncated key fingerprint (`key_id`) verified by `GET /api/v1/audit/events`.
- **Key Management & Residual Limits:** `SIGNARY_AUDIT_HMAC_KEY` and `SIGNARY_OPERATOR_TOKEN` must reside only in environment secrets—never inside `SIGNARY_DATA_DIR` or Git. Even with keyed HMAC, a privileged host adversary able to read host runtime secrets and rewrite local disks could forge logs; external append-only WORM / SIEM forwarding is required for strong multi-party non-repudiation.

---

## 4. Input Validation, HTTP Headers & Known Residuals

- **Resource bounds:** `SIGNARY_MAX_UPLOAD_BYTES` (`8 MiB`), `SIGNARY_MAX_BASE64_CHARS` (`12,582,912`), `SIGNARY_MAX_IMAGE_PIXELS` (`24,000,000`), `ConfigDict(extra="forbid")` schemas, `validate_safe_identifier`, and `.resolve().is_relative_to(...)` path confinement.
- **HTTP Headers actually emitted by `backend/app/main.py`:**
  - `X-Request-Id`
  - `X-Response-Time-Ms`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - *(Note: `Content-Security-Policy` is not currently set by `main.py` and should be configured at a TLS 1.2+ reverse proxy before any non-localhost deployment.)*
- **CORS:** Restricted to `SIGNARY_CORS_ORIGINS` (`http://localhost:5173`, `http://127.0.0.1:5173`) for `GET`, `POST`, `DELETE`, `OPTIONS`.
