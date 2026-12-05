# SignSync — Testing & Verification Report

Last updated: **2026-12-05** (SignSync issue #2 migration: fresh run in a new virtualenv). All results below strictly separate **Verified**, **Synthetic-only / Partially verified**, **Not verified**, and **Failed** checks based solely on direct runs in this workspace.

---

## 0. Product rename verification (2026-12-05)

The product was renamed from Signary to SignSync on branch `feature/signsync-product-rebrand`. The rename touched UI text, page metadata, API titles, CLI help, and current documentation. It deliberately did **not** touch model ids, `SIGNARY_*` environment variables, or the npm package name.

| Check | Method | Result |
| --- | --- | --- |
| Browser title | `GET /` HTML `<title>` | contains `SignSync` |
| Landing page | rendered HTML from the built bundle | contains `SignSync`, no `Signary` |
| Recognition Studio | `/app` bundle chunk | contains `SignSync` |
| Dataset Studio | `/dataset` bundle chunk | contains `SignSync` |
| API titles | `/api`, `/api/v1/gestures` | `SignSync API` |
| Backend suite | `pytest` | unchanged pass count, see §1 |
| Frontend | `tsc -b`, `vitest run`, `npm run build` | unchanged pass counts, see §1 |

Remaining `Signary` occurrences are enumerated with their reason in `docs/BRAND.md` §5 and in the completion report for this change: they are historical provenance, internal compatibility identifiers, or real branch names.

---

## 0b. Fresh SignSync run (2026-12-05)

Every number in this section was produced on `feature/sign-main-integration` after migrating the application state from SIGN. Results carried over from the SIGN baseline are labelled as such and are not evidence for this repository.

| Check | Command | Result |
| --- | --- | --- |
| Backend suite | `..\.venv-verify\Scripts\python.exe -m pytest -v` (from `backend/`) | **103 passed, 0 failed, 0 skipped in 62.4s**, exit 0 |
| Environment | fresh `python -m venv .venv-verify` + `pip install -r backend/requirements.txt` | Python `3.12.2`, `pytest 9.2.0`; resolved `numpy 2.5.5`, `mediapipe 1.3.0`, `fastapi 0.165.1`, `keras 3.16.0`, `tensorflow 2.22.0` |
| Frontend install | `npm ci` | 331 packages, clean |
| Type-check | `npx tsc -b` | 0 errors, exit 0 |
| Frontend tests | `npx vitest run` | **2 files, 20 tests passed** in 10.97s, exit 0 |
| Production build | `npm run build` | **421 modules transformed**, built in 10.43s, exit 0, `backend/frontend_dist/` = 9 files / 1.23 MB |
| Live startup | `python -m uvicorn app.main:app --port 8001` then `GET /api/v1/health` | `status: ok`, `registry/classifier/detector: ok`, model `signary-landmark-core-v1` loaded, `GET /` → 200 (SPA served) |

The single warning is upstream: `fastapi/telemetry/_api.py` `DeprecationWarning` on `opentelemetry._logs`. It is not raised by this codebase.

### Migration defect found and fixed

The first clean run passed 98/98. A later identical run failed:

```
FAILED tests/test_training_and_dataset.py::test_landmark_training_evaluation_registry_promotion_and_rollback
app.model_registry.RegistryError: Model id 'signary-landmark-ml-bench_ds-20261205-103542' already exists.
```

**Root cause:** `backend/training/train_landmark.py` built the model id from a second-resolution UTC timestamp (`%Y%m%d-%H%M%S`). The test trains, promotes, rolls back, and retrains; when two of those land inside the same wall-clock second, the registry rejects the duplicate id. The failure is timing-dependent, which is why it passed twice before it failed.

**Fix:** model ids now carry a 6-hex random suffix (`_generate_model_id`), so they stay time-sortable but are unique under same-second concurrency.

**Regression coverage:** `tests/test_migration_contract.py::test_training_model_ids_are_unique_inside_one_second` asserts 50 consecutive generations are distinct. `tests/test_training_and_dataset.py` was then run 5 times consecutively, exit 0 each time.

This defect exists on the SIGN baseline as well; it was not introduced by the migration, and the fix is applied here rather than upstream because SIGN is read-only for this task.

Note on reproducibility: `requirements.txt` pins `numpy>=2.0.2,<3.0.0`, so a fresh install resolved `2.5.5` rather than the `2.0.2` used on the SIGN baseline. The suite passes on both, but the range is not a pin. The full `pip install` also took ~13.8 minutes on this machine, dominated by TensorFlow.

---

## 1. Verified (Observed Passing After Final Edits)

### A. Backend Test Suite (`pytest`)
Command (`backend/`):
```powershell
..\.venv-verify\Scripts\python.exe -m pytest -v
```
Result: **`103 passed, 0 failed, 0 skipped in 62.4s`** (Python `3.12.2`, `pytest 9.2.0`; warning is upstream `fastapi/telemetry/_api.py` `DeprecationWarning` on `opentelemetry._logs`). 98 of these are the migrated suite, reproduced identically in the pre-existing `.venv` (`numpy 2.0.2`) and the clean `.venv-verify` (`numpy 2.5.5`); 5 are new migration-contract and regression tests.

| File | Passed | Coverage |
| --- | --- | --- |
| `tests/test_api.py` | `20` | Health, `/gestures?engine=landmark_core`, `/model/info` policy match, `/predict/frame`, `/predict/image`, invalid MIME/upload/margin bounds, security headers |
| `tests/test_evaluation_workflow.py` | `3` | `evaluate_landmarks.py`: consent enforcement (`consent_granted=true`), P/R/F1, confusion matrix, rejection & false-accept rates, sequence stability, latency percentiles |
| `tests/test_imageops.py` | `10` | Image decoding, JPEG/PNG/WebP/BMP validation, EXIF & pixel bomb guards, base64 bounds |
| `tests/test_numpy_cnn.py` | `7` | NumPy forward pass vs TensorFlow/Keras parity (`signary-cnn-v1`) |
| `tests/test_pipeline.py` | `11` | End-to-end vision pipeline gating, `no_hand`, crop framing, model metadata |
| `tests/test_rejection.py` | `11` | Confidence threshold, margin rejection, unknown/uncertain decision states |
| `tests/test_training_and_dataset.py` | `5` | Refusing promotion of failed CNN, consent & traversal/duplicate checks, group split without subject/session leakage, `train_landmark` + promotion + rollback, operator boundary & zero inference disk retention |
| `tests/test_migration_contract.py` | `5` | Migration invariants: upstream attribution in `LICENSE`, repository/product naming split in `README`, every `/docs/*.md` the UI links to exists, registry activates `landmark_core` and keeps the CNN `failed_evaluation`, model-id uniqueness within one second |
| `tests/test_vision.py` | `22` | NaN/collapsed check, all `12` gestures (Right & Left), `16:9` / `3:4` aspect projection invariance, rotation/scale invariance, boundary separation (`closed_fist`, `open_palm`, `ok_sign`, sideways thumb, ASL `'U'` OOD rejection), `<10 ms` classifier latency regression guard |
| `tests/test_vocabulary.py` | `9` | Vocabulary completeness, duplicate `A_aug` merge, `CORE_LANDMARK_VOCABULARY` consistency |

### B. Frontend Typecheck, Unit/UI Tests & Production Build
Commands (`frontend/`):
```powershell
npx tsc -b
npx vitest run
npm run build
```
Results (fresh, on this branch):
- `tsc -b`: **0 errors**, exit 0
- `vitest run`: **`2 test files passed, 20 tests passed`** (`Duration 10.97s`):
  - `src/lib/transcript.test.ts` (`15` tests): stability window, 1-frame flicker tolerance vs 2-miss reset, repeat cooldown for letters, hold-lock duplicate suppression until release for whole-word gestures, controls (`space`, `del`), manual edits
  - `src/app/RecognitionApp.test.tsx` (`5` tests, mocked `getUserMedia` and `api`): camera `NotAllowedError` denied state, `NotFoundError` unavailable state, Pause/Resume & Stop controls, image upload `no_hand` / `uncertain` / API `400` / client non-image error states, manual text editing/undo/clear
- `npm run build` (`tsc -b && vite build`): **421 modules transformed**, built in `10.43s` into `backend/frontend_dist/` (9 files, 1.23 MB; largest chunk `three` at 815 kB, lazy-loaded only on the landing page)

### C. CPU Pipeline & HTTP Transport Profiling
Measured directly against `.venv` and live Uvicorn HTTP (`127.0.0.1:8011`):
- `extract_landmark_features`: `p50 = 0.123 ms`, `p95 = 0.448 ms`
- `LandmarkCoreClassifier.predict`: `p50 = 0.101 ms`, `p95 = 0.304 ms`
- `decode_rgb` (`640×360` JPEG q0.72): `p50 = 1.93 ms`
- `HandDetector.detect` (`640×360` empty frame): `p50 = 11.84 ms`, `p95 = 16.00 ms`
- `TestClient` round-trip: `client p50 = 14.65 ms`, `server total p50 = 10.09 ms`, `p95 = 12.97 ms`
- Live Uvicorn `127.0.0.1` pooled keep-alive (`httpx.Client`): **`p50 = 18.63 ms`, `p95 = 44.49 ms`**
- Live Uvicorn `127.0.0.1` fresh TCP connection: `median = 192.54 ms`
- Live Uvicorn `localhost` fresh TCP connection: **`median = 2,226.01 ms`** (Windows IPv6 `::1` SYN fallback stall when bound only to `127.0.0.1`)

---

## 2. Synthetic-Only / Partially Verified

- **`signary-landmark-core-v1` (`landmark_core`) Gesture Rules**: `22` unit tests verify 12-gesture classification, Left/Right consistency, aspect projection invariance, and synthetic boundary poses cleanly (`120/120` synthetic baseline). **Real-world human webcam accuracy is not yet measured** (`humanCorpusEvaluation: null`).
- **Frontend `/app` UX Suite**: Verified via `@testing-library/react` + `jsdom` with mocked `getUserMedia` and mocked API transport rather than physical webcam video frames.

---

## 3. Not Verified

- **Real Multi-Participant Human Corpus Evaluation**: No consented human dataset is present on disk yet; must be collected and scored via [`REAL_WORLD_EVALUATION_PROTOCOL.md`](REAL_WORLD_EVALUATION_PROTOCOL.md).
- **Live Chrome Browser & Physical Webcam Walkthrough**: Blocked in this environment because Chrome DevTools MCP (`DevToolsActivePort` missing) and physical webcam capture are unavailable.

---

## 4. Failed

- **Inherited ASL CNN (`signary-cnn-v1`) External Corpus Evaluation (`docs/eval_smoke/report.json`)**:
  - `26` external images (`Marxulia/asl_sign_languages_alphabets_v03`), `keras` backend: Top-1 accuracy **`0.0385` (`3.85%`, `1/26` correct — chance level)**, `detectP50 = 146.12 ms`, `classifyP50 = 928.60 ms`, `p50 = 1,073.97 ms`. Permanently marked `failed_evaluation` (`usable: false`, blocked from promotion).
