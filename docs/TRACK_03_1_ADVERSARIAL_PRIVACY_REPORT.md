# Track 3.1 — Adversarial Privacy Verification & Security Hardening Report

**Product:** SignSync (Version A)  
**Branch:** `feature/sign-main-integration`  
**Audit Date:** 2026-12-05  
**Scope:** Independent adversarial assessment and hardening of consent enforcement, sample capture, deletion lifecycle, retention windows, operator authorization, path/symlink boundaries, audit integrity, and Dataset Studio privacy UI prior to human participant collection.

---

## Executive Verdict

- **Pre-Hardening Verdict:** **Not Safe for Multi-Worker or Adversarial Collection.** Track 3 passed baseline functional tests, but adversarial review exposed 4 High-severity race/locking/integrity flaws (TOCTOU consent-vs-withdrawal race, process-local-only `threading.Lock`, dangling consent grant prior to PNG/manifest commit, and silent `0*64` hash-chain reset on audit truncation plus missing key-rotation support) alongside 4 Medium/Low boundary gaps (incomplete proxy-header list, `\n` trailing regex `$` bypass / Windows reserved names / missing symlink checks, silent malformed-timestamp skip in retention purge, and lack of operator privacy UI controls).
- **Post-Hardening Verdict:** **Hardened & Verified for Single-Host Controlled Collection** (subject to documented operational boundaries: `SIGNARY_OPERATOR_TOKEN` required behind any proxy, `SIGNARY_AUDIT_HMAC_KEY` stored outside `SIGNARY_DATA_DIR`, off-host log shipping required for root-adversary non-repudiation, and model retraining required after participant deletion).

---

## Security Invariants Tested

| ID | Security / Privacy Invariant | Status | Verification Evidence |
| --- | --- | --- | --- |
| **I-1** | No new capture may be committed after consent withdrawal takes effect. | **Verified** | [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), `test_toctou_slow_detector_blocked_when_consent_withdrawn_mid_capture`, `test_parallel_capture_and_withdrawal_settlement_leaves_zero_subject_artifacts` |
| **I-2** | Disabled capture (`SIGNARY_ENABLE_DATA_CAPTURE=false`) writes zero files under `SIGNARY_DATA_DIR`. | **Verified** | [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py), `test_collection_and_privacy_routes_disabled_by_default_no_disk_writes`, `test_inference_zero_write_and_hmac_audit_tamper_detection` |
| **I-3** | Live inference never persists raw frames, landmarks, or transcript text. | **Verified** | [`backend/app/routes.py`](../backend/app/routes.py), [`backend/app/services.py`](../backend/app/services.py), `test_inference_zero_write_and_hmac_audit_tamper_detection` |
| **I-4** | Concurrent thread and multi-process writes serialize without JSON corruption or forked hash chains. | **Verified** | [`backend/app/dataset/file_lock.py`](../backend/app/dataset/file_lock.py), `test_multiprocess_dataset_captures_and_audit_chain_remain_intact` |
| **I-5** | Operator-gated routes block remote callers and proxied loopback requests unless bearer token matches. | **Verified** | [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py), `test_loopback_proxy_headers_rejected_when_operator_token_unset`, `test_bearer_token_rejects_malformed_auth_headers` |
| **I-6** | Identifiers and resolved storage paths cannot escape `raw_root`, abuse Windows device names, or traverse symlinks. | **Verified** | [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py), [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), `test_strict_identifier_validation_blocks_newlines_unicode_reserved_and_traversal`, `test_symlink_rejection_in_store_and_audit` |
| **I-7** | Audit tampering, extra field injection, duplicate replay, wrong keys, and truncated lines fail closed. | **Verified** | [`backend/app/privacy_audit.py`](../backend/app/privacy_audit.py), `test_audit_fail_closed_on_truncated_line_and_rejects_schema_or_replay`, `test_audit_hmac_key_rotation_verifies_historical_and_new_entries` |
| **I-8** | Retention handles UTC / non-UTC ISO timestamps accurately and explicitly reports malformed timestamps. | **Verified** | [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), `test_retention_normalizes_timezones_and_reports_malformed_timestamps` |

---

## Adversarial Findings & Remediations (Sections A–G)

### Finding F-01 [HIGH] — TOCTOU Consent-vs-Withdrawal & Duplicate-Detection Race
- **Section:** A (Consent & Capture Integrity)
- **Location:** [`backend/app/dataset/store.py`](../backend/app/dataset/store.py) (`add_sample`), [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py)
- **Scenario:** `add_sample` previously verified `get_subject_status`, ran slow hand detection and PNG encoding, checked manifest duplicates without locking, wrote the grant event to `consent_records.jsonl`, wrote PNG bytes, and only acquired `self._lock` around the final 2-line manifest append. A concurrent `withdraw_consent` + `delete_subject_data` or duplicate capture arriving during detection/encoding bypassed both withdrawal blocking and deduplication, and failed PNG/manifest writes left dangling consent grants.
- **Remediation:** Pre-check withdrawal before CPU work, then serialize final consent verification (`check_can_grant_unlocked`), duplicate detection, atomic `.png.tmp -> .png` write, consent append (`grant_consent_unlocked`), and `fsync`-backed `manifest.jsonl` append inside ordered cross-process locks (`consent.lock` -> `.dataset.lock`). Failure during consent or manifest append cleans up temporary and committed PNG files.
- **Status:** **Remediated & Verified**

### Finding F-02 [HIGH] — Process-Local `threading.Lock` Exposed Multi-Worker Corruption
- **Section:** B (Concurrency & Locking)
- **Location:** [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py), [`backend/app/privacy_audit.py`](../backend/app/privacy_audit.py)
- **Scenario:** Multiple Uvicorn/Gunicorn workers running in separate OS processes each held independent `threading.Lock()` instances, allowing overlapping manifest rewrites (`delete_sample`, `purge_expired_samples`), partial JSONL interleaving, and forked `prev_hash` chains in `security_audit.jsonl`.
- **Remediation:** Created [`backend/app/dataset/file_lock.py`](../backend/app/dataset/file_lock.py) providing `interprocess_file_lock` (per-path `threading.Lock` + blocking `msvcrt.locking` on Windows / `fcntl.flock` on POSIX), `atomic_fsync_write`, and `append_fsync_line`. Verified across 4 spawned Python worker processes in `test_multiprocess_dataset_captures_and_audit_chain_remain_intact`.
- **Status:** **Remediated & Verified**

### Finding F-03 [HIGH] — Audit Chain Reset on Truncation, Schema Injection, Replay & Single-Key Lock-in
- **Section:** F (Audit Integrity & Key Rotation)
- **Location:** [`backend/app/privacy_audit.py`](../backend/app/privacy_audit.py), [`backend/app/config.py`](../backend/app/config.py)
- **Scenario:** `_last_hash()` previously fell back to `"0"*64` when parsing a truncated trailing JSON line, silently starting a new broken hash chain; `verify_chain()` ignored extra injected keys on audit records and duplicate `event_id` replays; and only a single `SIGNARY_AUDIT_HMAC_KEY` existed, breaking historical verification upon key rotation.
- **Remediation:** Raised `AuditIntegrityError` fail-closed on corrupt trailing records in `_last_hash()`, enforced exact `_RECORD_KEYS` schema equality and `seen_event_ids` uniqueness in `verify_chain()`, flushed + `fsync`ed every append, and added `audit_hmac_previous_keys` (`SIGNARY_AUDIT_HMAC_PREVIOUS_KEYS`) keyed by 8-char `key_id` for zero-downtime key rotation.
- **Status:** **Remediated & Verified**

### Finding F-04 [MEDIUM] — Incomplete Reverse-Proxy Header Spoofing Guard
- **Section:** C (Operator Authorization & Spoofing)
- **Location:** [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py) (`require_operator_access`)
- **Scenario:** When `SIGNARY_OPERATOR_TOKEN` was empty, only `x-forwarded-for` and `forwarded` were blocked, allowing proxies injecting `x-real-ip`, `true-client-ip`, `cf-connecting-ip`, `x-forwarded-host`, or `x-forwarded-proto` onto loopback to bypass the unproxied localhost assumption.
- **Remediation:** Expanded `_PROXY_HEADER_NAMES` to block all seven common proxy headers whenever `SIGNARY_OPERATOR_TOKEN` is unset.
- **Status:** **Remediated & Verified**

### Finding F-05 [MEDIUM] — Regex `$` Trailing-Newline Bypass, Windows Reserved Names & Symlink Traversal
- **Section:** D (Filesystem, Path Traversal & Identifier Validation)
- **Location:** [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), [`backend/app/dataset/consent.py`](../backend/app/dataset/consent.py), [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py)
- **Scenario:** `^[a-zA-Z0-9_-]{1,64}$` in Python `re` allows a trailing `\n` (`"p01\n"`), while Windows device names (`CON`, `NUL`, `COM1`, `LPT1`), symlinks inside `data/raw/`, and unvalidated `add_dataset_sample` audit fields created avoidable filesystem/log hazards.
- **Remediation:** Switched regex anchors to strict `\A...\Z` with `re.fullmatch`, blocked Windows reserved names (`_WINDOWS_RESERVED_NAMES`), added `ensure_not_symlink` checks (and `Path.is_symlink()` filtering in `_safe_dataset_ids()` and `_remove_image_if_safe()`), and validated identifiers upfront in `add_dataset_sample`.
- **Status:** **Remediated & Verified**

### Finding F-06 [MEDIUM] — Silent Skip of Malformed Timestamps in Retention Purge
- **Section:** G (Retention Edge Cases)
- **Location:** [`backend/app/dataset/store.py`](../backend/app/dataset/store.py) (`purge_expired_samples`)
- **Scenario:** Manifest rows with corrupted or missing `created_at` values were silently retained without operator visibility, and offset normalization differed between `now` and parsed timestamps.
- **Remediation:** Added `_parse_utc_timestamp()` normalizing `Z` and arbitrary ISO offsets strictly to UTC (`astimezone(timezone.utc)`), kept malformed rows conservatively without silent data loss, and reported exact `malformed_timestamp_count` and `malformed_samples` diagnostics in the response payload and audit details.
- **Status:** **Remediated & Verified**

### Finding F-07 [LOW] — Implicit Deletion Lifecycle Scope & Missing Operator Privacy UI
- **Section:** E & UI Audit
- **Location:** [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), [`frontend/src/pages/DatasetStudio.tsx`](../frontend/src/pages/DatasetStudio.tsx), [`frontend/src/lib/api.ts`](../frontend/src/lib/api.ts)
- **Scenario:** Deletion API responses returned raw counters without stating downstream artifacts (`previously_trained_models`, `external_backups`), and Dataset Studio lacked operator UI controls for consent inspection, two-step confirmed withdrawal/deletion, retention dry-run/live purge, and audit chain verification.
- **Remediation:** Added structured `deletion_lifecycle` metadata on sample/subject deletion responses and implemented Section 4 (**Operator Privacy Governance**) in [`frontend/src/pages/DatasetStudio.tsx`](../frontend/src/pages/DatasetStudio.tsx) with mandatory confirmation bars, capture-disabled locking, and Vitest verification in [`frontend/src/pages/DatasetStudio.test.tsx`](../frontend/src/pages/DatasetStudio.test.tsx).
- **Status:** **Remediated & Verified**

---

## Remaining Limitations & Operational Requirements

1. **Cooperative Locking Only:** OS advisory locks serialize cooperative SignSync processes on the same host filesystem; host-root compromise or external editors bypassing SignSync can still corrupt local JSONL files.
2. **No Automatic ML Unlearning:** Deleting subject images/manifests deletes stored data cleanly (`local_raw_and_manifest: "deleted"`) but does **not** strip statistical weights from previously exported `.pkl`/`.h5` artifacts; operators must retrain after participant deletion.
3. **Host Audit Key Trust:** Local HMAC signing detects unprivileged disk tampering, but true multi-party non-repudiation requires shipping `security_audit.jsonl` off-host to append-only SIEM / WORM storage.
4. **Reverse-Proxy TLS & CSP Headers:** `backend/app/main.py` does not terminate TLS or emit `Content-Security-Policy`; non-localhost deployments must sit behind HTTPS + CSP + `SIGNARY_OPERATOR_TOKEN`.
