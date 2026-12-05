# SignSync — Security & Privacy Threat Model

Last updated: **2026-12-05** (reconciled against Track 3.1 hardened codebase on `feature/sign-main-integration`).

---

## 1. Assets Requiring Protection

| Asset | Sensitivity | Storage Location | Retention Expectation |
| --- | --- | --- | --- |
| Raw webcam/uploaded images (`RGB PNG`) | High (biometric-adjacent participant appearance & environment) | In-memory during inference; disk at `SIGNARY_DATA_DIR/raw/<dataset>/<label>/*.png` **only** when capture is explicitly enabled & consented | Ephemeral (zero disk retention) on `/predict/*`; bounded by `SIGNARY_DATASET_RETENTION_DAYS` on capture |
| Derived `79`-float landmark vectors & metadata | Medium-High (linkable hand kinematics per `subject_id` / `session_id`) | `SIGNARY_DATA_DIR/raw/<dataset>/manifest.jsonl` | Same lifecycle & deletion scope as raw PNGs |
| Subject consent grants & withdrawals | Medium (subject IDs, purpose slugs, consent timestamps) | `SIGNARY_DATA_DIR/consent/consent_records.jsonl` | Retained as governance proof unless explicitly pruned out-of-band |
| Security audit trail | Medium (operator/host metadata; payloads sanitized) | `SIGNARY_DATA_DIR/audit/security_audit.jsonl` | Append-only; requires off-host archival for root adversary protection |
| Runtime secrets (`SIGNARY_OPERATOR_TOKEN`, `SIGNARY_AUDIT_HMAC_KEY`, `SIGNARY_AUDIT_HMAC_PREVIOUS_KEYS`) | Critical | Process environment / secret manager (never inside `SIGNARY_DATA_DIR` or Git) | Rotatable via keyring |
| Trained model artifacts (`*.pkl`, `manifest.json`) | Low-Medium (aggregated decision boundaries; may memorize small-sample outliers) | `backend/models/` | Managed by validation gates & explicit operator promotion/retrain |

---

## 2. Actors & Capabilities

1. **Anonymous / Unauthenticated Web Visitor:** Uses SPA (`/` landing, `/app` workspace) and inference endpoints (`/api/v1/health`, `/api/v1/gestures`, `/api/v1/model`, `/api/v1/predict/frame`, `/api/v1/predict/image`). Cannot enable capture or modify datasets.
2. **Malicious Remote Network Attacker / Proxied Client:** Attempts to reach `/api/v1/dataset/*`, `/api/v1/audit/events`, or `/api/v1/models/*/promote` via forged headers (`X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `CF-Connecting-IP`), path traversal, symlink abuse, malformed images, or oversized base64 bombs.
3. **Authorized Operator:** Holds host loopback access (when unproxied & `SIGNARY_OPERATOR_TOKEN` unset) or valid bearer token. Responsible for obtaining offline/UI participant consent, curating datasets, inspecting consent, deleting data on withdrawal, enforcing retention purges, and auditing log integrity.
4. **Local Unprivileged Disk Reader / Confused Process:** Concurrent worker process or buggy script attempting simultaneous captures/deletes/log appends or truncated writes.
5. **Compromised Host / Root Attacker (Out-of-Scope Locally):** Has full read/write access to RAM, environment variables, and local disks; cannot be stopped solely by local file permissions or local HMAC secrets.

---

## 3. Trust Boundaries

1. **Browser <-> FastAPI HTTP Boundary (`main.py`, `routes.py`):** Untrusted network payloads cross Pydantic `extra="forbid"` validation, upload size (`8 MiB`), base64 char limit (`12,582,912`), pixel ceiling (`24 MP`), MIME allowlist, and CORS origin checks.
2. **Public Inference <-> Operator Administration (`dataset_routes.py`):** Guarded by dual fail-closed gates: `SIGNARY_ENABLE_DATA_CAPTURE=true` AND `require_operator_access` (`hmac.compare_digest` bearer auth OR unproxied loopback-only without any proxy forwarding headers).
3. **Application Process <-> Cooperative Disk Files (`file_lock.py`, `store.py`, `consent.py`, `privacy_audit.py`):** Guarded by `\A...\Z` identifier validation, Windows reserved device checks, `.is_relative_to` + `is_symlink` checks, deterministic lock ordering (`consent.lock` -> `.dataset.lock`), atomic `.tmp` + `fsync` + `os.replace`, and fail-closed trailing-line audit checks.

---

## 4. Threats, Implemented Mitigations & Residual Risks

| Threat | Mechanism / Attack Vector | Implemented Mitigation | Residual Risk / Gap |
| --- | --- | --- | --- |
| Silent frame collection during inference | Bug or logging leak writes camera images during `/predict/*` | Inference paths operate purely in RAM; `logger` & `SecurityAuditLog` (`FORBIDDEN_AUDIT_KEYS`) strip raw pixels/landmarks; negative test confirms zero `data_dir` creation | Operator enabling external reverse-proxy full-body request logging would capture images outside SignSync |
| Capture after consent withdrawal (TOCTOU race) | In-flight capture finishes slow landmark detection and writes after withdrawal commits | Slow detection runs outside lock, then consent verification + duplicate check + PNG write + grant + manifest commit run atomically inside `consent.lock -> .dataset.lock` | Withdrawal requests arriving via slow client network latency still settle chronologically relative to lock acquisition |
| Multi-worker lost updates / forked audit chain | Parallel Uvicorn workers overwrite `manifest.jsonl` or branch `prev_hash` | Cross-process advisory locks (`msvcrt.locking` / `fcntl.flock`) + `fsync` on manifests, consent ledger, and audit log | Networked/SMB/NFS filesystems without reliable OS byte-range locking remain unsupported |
| Reverse-proxy loopback spoofing | Proxy forwards remote traffic as `127.0.0.1` when token is unset | `require_operator_access` rejects `x-forwarded-for`, `forwarded`, `x-real-ip`, `true-client-ip`, `cf-connecting-ip`, `x-forwarded-host`, `x-forwarded-proto` unless `SIGNARY_OPERATOR_TOKEN` is configured | Custom non-standard proxy headers not in `_PROXY_HEADER_NAMES`; always set `SIGNARY_OPERATOR_TOKEN` in production |
| Path traversal & symlink escape | Malicious IDs (`../`, `CON`, `p01\n`) or symlinks inside `raw_root` write/delete arbitrary files | Strict ASCII `\A[a-zA-Z0-9_-]{1,64}\Z`, Windows device blocklist, `is_symlink()` refusal, `.resolve().is_relative_to(...)` | Root attacker creating symlinks at parent OS directories outside `data_dir` |
| Audit log tampering / key rotation breakage | Editing log entries, injecting extra JSON keys, truncating last line, or rotating `SIGNARY_AUDIT_HMAC_KEY` | Exact schema key enforcement, duplicate `event_id` rejection, `AuditIntegrityError` fail-closed on truncated tail, and `key_id` keyring via `SIGNARY_AUDIT_HMAC_PREVIOUS_KEYS` | Local root adversary reading env keys can re-sign forged chains unless shipped off-host |
| Leftover model memorization after sample deletion | Deleting a participant's PNGs leaves statistical influence in an already trained `.pkl` model | `deletion_lifecycle` explicitly warns `previously_trained_models: "externally_retained_requires_retrain"` in API responses & UI | No automatic machine unlearning; operator must retrain & promote a fresh model |
