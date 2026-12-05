# SignSync

Static handshape recognition with transparent confidence and explicit rejection.

> **Repository:** [SignSync](https://github.com/ashishkumartripathi/SignSync) · **Agent owner:** Accio · **Product name:** SignSync

SignSync runs MediaPipe 21-landmark detection locally over webcam frames or uploaded images, classifies a closed set of static handshapes, and composes confirmed gestures into editable text. It says when it is unsure and refuses to guess rather than naming a gesture at random.

> **Status: pre-release.**
> - **Active engine (`signary-landmark-core-v1`)**: deterministic anatomical geometry over 21 MediaPipe landmarks, **12 static handshape classes**. It is **not** a trained ML model and **not** calibrated on a human corpus.
> - **Inherited ASL CNN (`signary-cnn-v1`)**: **FAILED EVALUATION — 3.85% top-1 (1/26, chance level)** across an 18-variant preprocessing sweep. Marked `usable: false` and blocked from promotion.
> - **No human evaluation exists**: zero participants, zero consented samples.

---

## What it is

- **A closed, documented vocabulary of 12 static handshapes**: `open_palm`, `closed_fist`, `thumbs_up`, `thumbs_down`, `ok_sign`, `peace_sign`, `pointing_index`, `three_fingers`, `four_fingers`, `i_love_you`, `call_me`, `l_sign`. Each carries a display word (`HELLO`, `STOP`, `YES`, `NO`, `OK`, `PEACE`, `ATTENTION`, `THREE`, `FOUR`, `I LOVE YOU`, `CALL`, space). Those words are **labels on handshapes**, not sign-language vocabulary: an open palm is a handshape, not the sign for "hello".
- **One pipeline** for camera frames and uploads: MediaPipe detection → landmark normalisation → geometric scoring → rejection policy.
- **Five distinguishable states**: `no_hand`, `rest`, `unknown`, `uncertain`, `recognized`. Only `recognized` inserts text, and only after temporal confirmation.
- **Local-first**: no account, no cloud inference, no paid AI API, no stored camera frames.

## What it is not

- **Not a sign-language translator.** No grammar, syntax, continuous motion, or non-manual markers.
- **Not two-handed.** The detector can see two hands but the pipeline scores one. Signs that require both hands cannot be represented.
- **Not a trained model.** `landmark_core` is a rule system over landmarks; its confidence is a heuristic score, not a calibrated probability.
- **Not validated on people.** No human accuracy figure exists in this repository. See [HUMAN_PILOT_RESULTS.md](docs/HUMAN_PILOT_RESULTS.md).
- **Not an assistive or medical device.**

---

## Quick start

```powershell
# 1. Backend environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 2. Frontend build (emits backend/frontend_dist/)
cd frontend
npm ci
npm run build
cd ..

# 3. Start the single server (serves API + built SPA on one origin)
.\.venv\Scripts\python.exe backend\run.py
```

One-command alternative that creates the venv, installs, builds if needed, and starts: `.\scripts\run.ps1`.

### Where things are

| Surface | URL |
|---|---|
| Landing page | `http://127.0.0.1:8000/` |
| Recognition Studio | `http://127.0.0.1:8000/app` |
| Dataset Studio | `http://127.0.0.1:8000/dataset` |
| API documentation (Swagger) | `http://127.0.0.1:8000/api/docs` |

Default port is `8000`; override with `SIGNARY_PORT`. Dataset Studio is disabled unless the server runs with `SIGNARY_ENABLE_DATA_CAPTURE=true`; on loopback no token is required, remotely a bearer token is mandatory.

### Configuration

The product is SignSync. The environment variables deliberately keep the `SIGNARY_` prefix: they appear in every deployment note and in operators' existing shells, so renaming them is a compatibility change rather than a branding one. Renaming them later requires updating `backend/app/config.py`, the deployment guide, and every operator environment at once.

| Variable | Default | Effect |
|---|---|---|
| `SIGNARY_PORT` | `8000` | port used by `backend/run.py` |
| `SIGNARY_HOST` | `127.0.0.1` | bind address used by `backend/run.py` |
| `SIGNARY_STATIC_DIR` | `backend/frontend_dist` | built SPA served at `/` |
| `SIGNARY_ENABLE_DATA_CAPTURE` | `false` | enables Dataset Studio and training routes |
| `SIGNARY_OPERATOR_TOKEN` | *(empty)* | bearer token required for non-loopback dataset access |
| `SIGNARY_LOG_LEVEL` | `INFO` | server log level |

The full table, including model paths and inference knobs, is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §5.

---

## Verification

```powershell
# Backend
cd backend
..\.venv\Scripts\python.exe -m pytest -q

# Frontend
cd ..\frontend
npm run typecheck    # tsc --noEmit
npm test             # vitest run
npm run build        # tsc -b && vite build
```

Fresh results, the test-to-behaviour mapping, and the list of what is **not** verified are in [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md).

---

## Documentation

| Document | Purpose |
|---|---|
| [REPOSITORY_IDENTITY.md](docs/REPOSITORY_IDENTITY.md) | canonical repository, agent ownership, boundaries |
| [MIGRATION_MANIFEST_ISSUE_2.md](docs/MIGRATION_MANIFEST_ISSUE_2.md) | what was migrated from SIGN, per path, and why |
| [SYNC_STATUS.md](docs/SYNC_STATUS.md) | synchronisation and provenance record |
| [MASTER_VISION.md](docs/MASTER_VISION.md) | vision, scope, success measures |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | runtime topology, concurrency, module layout |
| [ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) | ADRs: identity, FastAPI, dual-engine status, security |
| [ENGINEERING_AUDIT.md](docs/ENGINEERING_AUDIT.md) | audit of upstream `314Harsh/Sign-Language-Translator` |
| [PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | requirements and their real status |
| [AI_MODEL_CARD.md](docs/AI_MODEL_CARD.md) | engine specs, CNN failure disclosure, calibration status |
| [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | `/api/v1/*` contracts and error codes |
| [DATASET_DOCUMENTATION.md](docs/DATASET_DOCUMENTATION.md) | provenance, consent-gated store, group splitting |
| [SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md) | upload hardening, operator boundary, privacy posture |
| [TESTING_REPORT.md](docs/TESTING_REPORT.md) | fresh results and unverified gaps |
| [RECOGNITION_RELIABILITY_REPORT.md](docs/RECOGNITION_RELIABILITY_REPORT.md) | pipeline audit, profiling, reliability fixes |
| [REAL_WORLD_EVALUATION_PROTOCOL.md](docs/REAL_WORLD_EVALUATION_PROTOCOL.md) | consented multi-participant evaluation procedure |
| [MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md](docs/MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md) | the 19 target signs assessed against this architecture |
| [MISSION_04_HUMAN_VALIDATION_REPORT.md](docs/MISSION_04_HUMAN_VALIDATION_REPORT.md) | human validation: not executed, zero participants |
| [HUMAN_PILOT_RESULTS.md](docs/HUMAN_PILOT_RESULTS.md) | empty result schema, held open on purpose |
| [LIVE_CAMERA_ACCEPTANCE_REPORT.md](docs/LIVE_CAMERA_ACCEPTANCE_REPORT.md) | webcam acceptance: not executed, procedure attached |
| [RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md](docs/RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md) | why 17 of 19 signs cannot work here |
| [BASELINE_RECONCILIATION_REPORT.md](docs/BASELINE_RECONCILIATION_REPORT.md) | how `main` and the Signary branch were reconciled |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | local, dev, and production configuration |
| [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) | upstream MIT attribution and third-party notices |
| [BRAND.md](docs/BRAND.md) | SignSync name, voice, palette, typography, identifier policy |
| [IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md) | completed phases, blockers, next milestones |

---

## Repository layout

```text
backend/    FastAPI service, landmark engine, dataset store, training, tests
frontend/   React + TypeScript + Tailwind + Three.js: landing (/), studio (/app), dataset (/dataset)
docs/       technical documentation, ADRs, evaluation reports
legacy/     original 314Harsh/Sign-Language-Translator source, preserved verbatim
scripts/    local launch helper
```

---

## Attribution and licence

Derived in part from [`314Harsh/Sign-Language-Translator`](https://github.com/314Harsh/Sign-Language-Translator) (MIT, © 2025 314Harsh), preserved verbatim in `legacy/`. The inherited CNN weights are reused unmodified but are marked unusable after evaluation. SignSync's own code is MIT — see [LICENSE](LICENSE) and [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).

---

*A static handshape recogniser, not a sign-language translator.*
