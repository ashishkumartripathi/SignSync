# SignSync Track 3 — Privacy, Consent & Tamper-Evident Audit Plan

**Repository:** `https://github.com/ashishkumartripathi/SignSync.git` (`feature/sign-main-integration`)  
**Scope:** Harden SignSync's independent privacy, consent, retention, deletion, operator-boundary, and audit-logging controls while preserving all passing baseline functionality and keeping `SIGNARY_ENABLE_DATA_CAPTURE=false` by default.

> **Biometric-Adjacent Data Notice:** Raw hand photographs and derived 21-point / `79`-float landmark feature vectors in `manifest.jsonl` are **linkable biometric-adjacent records**, not anonymous statistics. This implementation does not assert formal legal compliance (GDPR/CCPA/HIPAA) or cryptographic non-repudiation on a single local writable filesystem without external controls.

---

## 1. Audit of Existing Protections & Observed Gaps

| Surface | Existing Baseline Protection | Verified Gap Identified |
|---|---|---|
| **Live inference** (`/predict/frame`, `/predict/image`) | Strictly RAM-only decoding & classification; zero writes to `SIGNARY_DATA_DIR`; `RequestValidationError` logs only `field` & `issue`. | None on inference persistence; keep strictly verified via regression tests. |
| **Operator boundary** (`dataset_routes.py`) | Default disabled (`SIGNARY_ENABLE_DATA_CAPTURE=false` -> `403`); constant-time `hmac.compare_digest` bearer check when `SIGNARY_OPERATOR_TOKEN` set. | When `SIGNARY_OPERATOR_TOKEN` is unset, `X-Forwarded-For` / `Forwarded` reverse-proxy headers are not blocked from matching `127.0.0.1` (`SECURITY_AND_PRIVACY.md` §5). |
| **Consent model** (`store.py`, `dataset_routes.py`) | Checks `consent_granted == True` boolean per capture request (`403 consent_required`). | No consent purpose distinction, no consent version tracking, no persistent consent ledger, no withdrawal endpoint, and no future-collection block after revocation. |
| **Deletion** (`store.py`) | None. | No endpoint or atomic routine to remove individual samples or all participant data across both raw `.png` files AND derived `manifest.jsonl` `feature_vector` entries; no file lock around `manifest.jsonl` writes. |
| **Retention** (`config.py`, `store.py`) | None. | No configurable retention window (`SIGNARY_DATASET_RETENTION_DAYS`) and no explicit operator purge (`dry_run` + live). |
| **Security audit logging** | Standard JSON stdout operational logs (`request_id`, path, status, latency). | No persistent security audit trail for operator auth failures/grants, consent grants/withdrawals, deletions, retention purges, or model promotion/rollback; no hash chain or keyed HMAC integrity check. |
| **HTTP headers & docs** (`main.py` vs `SECURITY_AND_PRIVACY.md`) | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`. | `SECURITY_AND_PRIVACY.md` incorrectly documented `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Content-Security-Policy`; `main.py` CORS omitted `DELETE`. |

---

## 2. Purpose-Bound Consent, Deletion & Retention Design

### A. Purpose-Bound `ConsentLedger` (`backend/app/dataset/consent.py`)
- Append-only JSONL ledger at `SIGNARY_DATA_DIR/consent/consent_records.jsonl` (created lazily only when data capture is active).
- Allowed explicit purposes (`ALLOWED_PURPOSES`):
  - `landmark_training` (default for static dataset capture)
  - `gesture_evaluation`
  - `temporal_training`
  Each sample records `consent_id`, `consent_purpose`, and `consent_version` (`^[a-zA-Z0-9_.-]{1,64}$`). Consent for one purpose does **not** grant consent for other purposes when checked via `verify_active_purpose()`.
- **Withdrawal & Future-Collection Blocking:**
  - `POST /api/v1/dataset/consent/withdraw` records a `withdraw` event (`subject_id`, optional `dataset_id`, optional `purpose`, `reason`) and by default triggers cascading participant deletion.
  - Once withdrawn, subsequent capture requests raise `403 consent_withdrawn` **before** running hand detection or writing any file, unless an explicit `allow_reconsent=true` grant is submitted.
- **Endpoints:** `POST /api/v1/dataset/consent/grant`, `GET /api/v1/dataset/consent/{subject_id}`, `POST /api/v1/dataset/consent/withdraw`.

### B. Atomic Deletion & Explicit Retention (`backend/app/dataset/store.py`)
- Thread-safe `self._lock` around manifest operations and temporary-file swap (`os.replace`) for crash-safe atomic `manifest.jsonl` rewrites.
- `DELETE /api/v1/dataset/{dataset_id}/samples/{sample_id}` unlinks raw PNG (with strict `.resolve().is_relative_to(ds_dir)`) AND removes the derived `feature_vector`/`image_sha256` row from `manifest.jsonl`.
- `DELETE /api/v1/dataset/subjects/{subject_id}` removes all raw PNGs and manifest rows belonging to `subject_id` across one or all datasets while leaving other participants intact.
- `SIGNARY_DATASET_RETENTION_DAYS` (`default=30`, min `1`) + `POST /api/v1/dataset/retention/purge` (`dry_run` preview and live cleanup) removes expired samples without silent background wiping.
- **Limitation Stated Honestly:** Deleting active dataset samples and derived manifest rows does not unlearn weights in previously trained `model.pkl` artifacts or erase external offline backups.

---

## 3. Tamper-Evident Security Audit Log & Key-Management Design (`backend/app/privacy_audit.py`)

- **Storage:** `SIGNARY_DATA_DIR/audit/security_audit.jsonl`, written lazily only when `SIGNARY_ENABLE_DATA_CAPTURE=true` (so disabled mode creates zero files inside `data_dir`). Sets `0o600` on POSIX hosts (Windows relies on operator NTFS ACLs).
- **Sanitization:** Strips/redacts `FORBIDDEN_AUDIT_KEYS` (`image`, `image_base64`, `imagebase64`, `frame`, `frames`, `feature_vector`, `landmarks`, `token`, `authorization`, `password`, `secret`, `operator_token`, `hmac_key`, `audit_hmac_key`), truncates long strings `>256` chars, and redacts sequences `>16` items.
- **Dual Integrity Verification:**
  1. **Hash chaining (always active):** `prev_hash` (`"0" * 64` at genesis) -> `entry_hash = SHA256(prev_hash + canonical_body)`.
  2. **Keyed authentication (when `SIGNARY_AUDIT_HMAC_KEY` is configured):** computes `entry_hmac = HMAC-SHA256(key, entry_hash)` along with non-secret `key_id` (`SHA256(key)[:8]`).
- **Key Management & Security Boundaries:**
  - `SIGNARY_AUDIT_HMAC_KEY` MUST be supplied via runtime environment/secret manager, **never** stored inside `SIGNARY_DATA_DIR`, committed to Git, or logged in audit/application output.
  - **Honest Non-Repudiation Limit:** Unkeyed SHA-256 chains detect partial corruption only; a local root adversary could recalculate hashes from line 1. Keyed HMAC prevents forging valid `entry_hmac` values without the HMAC secret, **provided** the adversary cannot also read host process environment secrets. True multi-party non-repudiation requires shipping events off-host to external WORM / SIEM storage.
- **Verification API:** `GET /api/v1/audit/events` runs `verify_chain()`, returning `chainIntact`, `hmacVerified`, `hmacMode`, `totalEvents`, and recent sanitized events.

---

## 4. Security, Privacy & Negative Test Plan (`backend/tests/test_privacy_and_security.py`)

1. **Disabled-by-default & zero disk writes:** Every dataset/consent/retention/audit/model-admin endpoint returns `403 dataset_capture_disabled` with zero files written to `data_dir`.
2. **Operator token + proxy anti-spoofing:** Wrong/missing Bearer rejected (`403`), valid Bearer granted, Bearer never leaks to `security_audit.jsonl`; proxied `X-Forwarded-For` / `Forwarded` blocked when `SIGNARY_OPERATOR_TOKEN` is unset.
3. **Consent purpose enforcement, revocation, future blocking & re-consent:** Rejects missing consent (`403`) & bad purpose (`400`); enforces strict purpose matching on `verify_active_purpose`; records `withdraw`, removes only withdrawn participant's PNGs and manifest rows, blocks future captures (`403 consent_withdrawn`), and allows explicit `allow_reconsent=true`.
4. **Retention purge & failure recovery:** Verifies `dry_run=true` non-destructive count vs live `dry_run=false` deletion of expired PNG + manifest rows while preserving fresh data; verifies atomic `.tmp` recovery (stale `.tmp` does not corrupt live `manifest.jsonl`) and clean `404` on repeat deletion.
5. **Audit sanitization, keyed HMAC verification & tamper detection:** Verifies image/landmarks/token/HMAC secret exclusion, detects modified JSON line / deleted line / spoofed HMAC signature cleanly via `verify_chain()`.
6. **Baseline compatibility:** Preserves `101` backend baseline tests (`pytest`) + frontend `typecheck`, `vitest`, and `vite build`.
