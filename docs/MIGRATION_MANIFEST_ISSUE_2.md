# Migration manifest — SignSync issue #2

**Task:** migrate the verified Signary implementation and Mission 04 study from `ashishkumartripathi/SIGN` into `ashishkumartripathi/SignSync`.
**Executed:** 2026-12-05.
**Direction:** one-way, SIGN (read-only) → SignSync. No commit, branch, or push was made to SIGN.

## 1. Source and target refs

| Role | Ref | Resolved SHA |
|---|---|---|
| Source: application state | `SIGN main` | `e085823e78e40ec699ac7a388202c7b1c456668b` |
| Source: Mission 04 study | `SIGN mission-04/human-validation` | `ffd39aa0114d2153c908092edbf2dfdb8feee46b` |
| Source: initial Signary history | `SIGN feature/signary-initial` | `af1d7a8` — already represented in SignSync by `1d0f72e`/`af1d7a8`; not re-imported |
| Target base | `SignSync accio/identity-and-provenance-reconciliation` | `d7bbfe6` |
| Target branch | `SignSync feature/sign-main-integration` | see `git log feature/sign-main-integration` |

Both source SHAs were verified locally with `git rev-parse` after fetching the read-only remote; they match the SHAs quoted in the issue exactly.

## 2. Base-branch decision

The migration branch was cut from `accio/identity-and-provenance-reconciliation` (`d7bbfe6`), not from `feature/accio-integration` (`9fb1004`). That branch is three documentation-only commits ahead of `feature/accio-integration` and contains the repository-identity and ownership documents the issue tells us to preserve. Cutting from it keeps those commits in history without duplicating them, and leaves `feature/accio-integration` untouched.

## 3. Deliberately not imported

| Source | Item | Action | Reason |
|---|---|---|---|
| `SIGN feature/engineering-review` (`d9e3719`) | Entire branch | **exclude** | The issue names it as a separate Antigravity review branch. Its changes describe a Flask-era baseline and were superseded by the FastAPI reconciliation on `main`. |
| `SIGN feature/reconcile-engineering-hardening` (`69e7773`) | Entire branch | **exclude** | Same: Antigravity review work, not Accio work, and not part of the requested application state. |
| `SIGN main` | `_source_ref/`, `_*.py` scratch scripts | **exclude** | Local scratch and an upstream clone; not tracked in SIGN either. |
| `SIGN main` | `.venv/`, `node_modules/`, `backend/frontend_dist/`, `backend/data/`, `backend/.cache/` | **exclude** | Local environment, dependencies, build output, and captured data. Reproducible; `backend/data/` would contain consented personal captures. |

**Flagged for owner review rather than silently imported:** the two Antigravity branches above. If any of that work is wanted later, it must be re-derived against current `main` rather than imported as-is — which is exactly what `docs/MAIN_RECONCILIATION_REPORT.md` on SIGN recommended.

## 4. SignSync-only files retained

| File | Why it survives the port |
|---|---|
| `docs/REPOSITORY_IDENTITY.md` | SignSync ownership and identity rules. Rewritten — not deleted — to record the owner authorisation in issue #2. |
| `docs/SYNC_STATUS.md` | SignSync synchronisation record. Rewritten to describe the post-migration state. |

Neither file exists on `SIGN main`, so `git checkout` of the source tree could not overwrite them; both were then edited by hand.

## 5. Per-file manifest

- `already present` — byte-identical at the source ref and in SignSync; no change made.
- `update` — source version replaced the SignSync version.
- `add` — new file in SignSync.

Summary: **26 add, 49 update, 60 already present**, 135 paths compared.

| Target path | Source blob | Action | Reason |
|---|---|---|---|
| `.gitignore` | `fa69b0ad71` | already present | root metadata |
| `LICENSE` | `db34c2d247` | update | licence and README reconciled separately (see report) |
| `README.md` | `d6b04e72fa` | update | licence and README reconciled separately (see report) |
| `backend/.env.example` | `cd9ce8276e` | update | backend configuration, schemas, errors and service wiring |
| `backend/__init__.py` | `53c574356e` | add | package marker and single-command launcher |
| `backend/app/config.py` | `370f8338f8` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/dataset/__init__.py` | `9afbc48dfe` | add | consent-gated dataset store and registry |
| `backend/app/dataset/registry.py` | `7254273658` | add | consent-gated dataset store and registry |
| `backend/app/dataset/store.py` | `1557c70d28` | add | consent-gated dataset store and registry |
| `backend/app/dataset_routes.py` | `a146e6070d` | add | consent-gated dataset store and registry |
| `backend/app/errors.py` | `044cf5af88` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/logging_setup.py` | `525379851f` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/main.py` | `3da7e4212a` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/model_registry.py` | `f6133621c8` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/routes.py` | `c2b3122066` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/schemas.py` | `aa425cc390` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/services.py` | `3dbafd9ddc` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/cnn.py` | `46b7aa9359` | update | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/hand_detector.py` | `2cd78715d3` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/imageops.py` | `900e3da9aa` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/landmark_classifier.py` | `6474eaf53f` | add | landmark_core engine: deterministic geometry classifier + normalisation |
| `backend/app/vision/landmark_features.py` | `351a2695bc` | add | landmark_core engine: deterministic geometry classifier + normalisation |
| `backend/app/vision/numpy_cnn.py` | `27b4a8fae7` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/pipeline.py` | `bab9ca4697` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/vision/rejection.py` | `33f25a44cb` | already present | backend configuration, schemas, errors and service wiring |
| `backend/app/vocabulary.py` | `84d09ea4e0` | update | backend configuration, schemas, errors and service wiring |
| `backend/models/mediapipe/hand_landmarker.task` | `0d53faf378` | already present | model registry: landmark_core active, CNN marked failed |
| `backend/models/registry.json` | `6988ad321e` | update | model registry: landmark_core active, CNN marked failed |
| `backend/models/signary-cnn-v1/labels.json` | `a2aa69a084` | already present | model registry: landmark_core active, CNN marked failed |
| `backend/models/signary-cnn-v1/model.h5` | `255722cace` | already present | model registry: landmark_core active, CNN marked failed |
| `backend/pytest.ini` | `ba95c54fdc` | already present | backend configuration, schemas, errors and service wiring |
| `backend/requirements.txt` | `8346b7f390` | update | backend configuration, schemas, errors and service wiring |
| `backend/run.py` | `9459c962b9` | add | package marker and single-command launcher |
| `backend/tests/conftest.py` | `04f47afc69` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_api.py` | `78731948a7` | update | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_evaluation_workflow.py` | `02e66957db` | add | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_imageops.py` | `c5d8fd60dc` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_numpy_cnn.py` | `c2fbf0769e` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_pipeline.py` | `8a03dcadfb` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_rejection.py` | `9d23a532a0` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_training_and_dataset.py` | `b872be9444` | add | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_vision.py` | `1f4ceb181f` | add | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/tests/test_vocabulary.py` | `b0eb745387` | already present | tests for the ported engine, dataset store, training and HTTP surface |
| `backend/training/corpus.py` | `588fd53a33` | already present | training and evaluation tooling required by the dataset routes |
| `backend/training/evaluate.py` | `eda381652e` | already present | training and evaluation tooling required by the dataset routes |
| `backend/training/evaluate_landmarks.py` | `466aed308a` | add | training and evaluation tooling required by the dataset routes |
| `backend/training/prepare_corpus.py` | `1a238bf460` | already present | training and evaluation tooling required by the dataset routes |
| `backend/training/split_dataset.py` | `35b2e9e7ca` | update | training and evaluation tooling required by the dataset routes |
| `backend/training/train_cnn.py` | `cfa178f2f1` | add | training and evaluation tooling required by the dataset routes |
| `backend/training/train_landmark.py` | `b0bd7080c3` | add | training and evaluation tooling required by the dataset routes |
| `docs/AI_MODEL_CARD.md` | `591c0253cc` | update | documentation reconciled with the ported application |
| `docs/API_DOCUMENTATION.md` | `6d072137c4` | update | documentation reconciled with the ported application |
| `docs/ARCHITECTURE.md` | `d4689fe97c` | update | documentation reconciled with the ported application |
| `docs/ARCHITECTURE_DECISIONS.md` | `1c1d33b54f` | add | documentation reconciled with the ported application |
| `docs/BASELINE_RECONCILIATION_REPORT.md` | `505ba269cb` | add | documentation reconciled with the ported application |
| `docs/BRAND.md` | `67ac1f9d57` | update | documentation reconciled with the ported application |
| `docs/DATASET_DOCUMENTATION.md` | `e4cc61ea79` | update | documentation reconciled with the ported application |
| `docs/DEPLOYMENT.md` | `3383a9a227` | update | documentation reconciled with the ported application |
| `docs/ENGINEERING_AUDIT.md` | `3ec165aa92` | update | documentation reconciled with the ported application |
| `docs/HUMAN_PILOT_RESULTS.md` | `1987c7f13f` | add | documentation reconciled with the ported application |
| `docs/IMPLEMENTATION_ROADMAP.md` | `695f1bd960` | update | documentation reconciled with the ported application |
| `docs/LIVE_CAMERA_ACCEPTANCE_REPORT.md` | `7afac0d22e` | add | documentation reconciled with the ported application |
| `docs/MASTER_VISION.md` | `cbf3fca74f` | update | documentation reconciled with the ported application |
| `docs/MISSION_04_HUMAN_VALIDATION_REPORT.md` | `21f56912a7` | add | documentation reconciled with the ported application |
| `docs/MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md` | `2b01b9aee7` | add | documentation reconciled with the ported application |
| `docs/PRODUCT_REQUIREMENTS.md` | `eadb5c5912` | update | documentation reconciled with the ported application |
| `docs/REAL_WORLD_EVALUATION_PROTOCOL.md` | `ab7abcd45e` | add | documentation reconciled with the ported application |
| `docs/RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md` | `dff7c52af1` | add | documentation reconciled with the ported application |
| `docs/RECOGNITION_RELIABILITY_REPORT.md` | `3ae3438755` | add | documentation reconciled with the ported application |
| `docs/SECURITY_AND_PRIVACY.md` | `555e1a5921` | update | documentation reconciled with the ported application |
| `docs/TESTING_REPORT.md` | `b33112ac8d` | update | documentation reconciled with the ported application |
| `docs/THIRD_PARTY_NOTICES.md` | `2f16e808be` | update | documentation reconciled with the ported application |
| `docs/eval_smoke/corpus_manifest.json` | `1be6a2d75f` | already present | documentation reconciled with the ported application |
| `docs/eval_smoke/report.json` | `a1c4b37c3b` | already present | documentation reconciled with the ported application |
| `docs/mission04_raw/latency_probe.json` | `2e325284c2` | add | documentation reconciled with the ported application |
| `frontend/index.html` | `d58c49ad88` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/package-lock.json` | `fc0da0f1a1` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/package.json` | `1e9229b980` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/postcss.config.js` | `2e7af2b7f1` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/public/favicon.svg` | `c6c6485ff7` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/App.tsx` | `b0f8711eed` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/RecognitionApp.test.tsx` | `98739ecfec` | add | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/RecognitionApp.tsx` | `0b4a465108` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/RecognitionPanel.tsx` | `fed5344f1c` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/Stage.tsx` | `763a3f6ded` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/TranscriptPanel.tsx` | `8ced60d990` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/VocabularyStrip.tsx` | `d8b1441337` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/app/useTranscript.ts` | `4e0f0a4510` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/components/ApiStatus.tsx` | `263c1170ba` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/components/Logo.tsx` | `65c9f6434b` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/components/Reveal.tsx` | `a0aeb2881f` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/components/Section.tsx` | `193f4fa01c` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/components/StatusChip.tsx` | `eb1098572b` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/HandField.tsx` | `659bec1e7b` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/HandField3D.tsx` | `2a74ed279a` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/LandingPage.tsx` | `856a9adfc8` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/LiveDemo.tsx` | `e451ab082f` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/Nav.tsx` | `8680282714` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Features.tsx` | `9f89a1b526` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/FinalCTA.tsx` | `3ea71b5bfc` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Footer.tsx` | `b958a01c4a` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Hero.tsx` | `7f419c2e55` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/HowItWorks.tsx` | `982def3f19` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Limitations.tsx` | `ea571685e2` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Problem.tsx` | `1bf4c270b0` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Solution.tsx` | `9977661878` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/landing/sections/Technology.tsx` | `02425c302c` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/api.ts` | `504942129d` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/handLandmarks.ts` | `165b7cf175` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/status.ts` | `54306b57f3` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/transcript.test.ts` | `cfcd84e4ea` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/transcript.ts` | `34c5e8213a` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/types.ts` | `834f4b5b01` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/useCamera.ts` | `34d744356d` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/lib/useRecognition.ts` | `78fb31c3ad` | update | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/main.tsx` | `e9ea457d59` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/pages/DatasetStudio.tsx` | `0af51ccd06` | add | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/styles/index.css` | `41d43954d1` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/src/test/setup.ts` | `fc0813033f` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/tailwind.config.js` | `6ca766c8e1` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/tsconfig.app.json` | `1e8123a631` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/tsconfig.json` | `1ffef600d9` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/tsconfig.node.json` | `1e497dbd94` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `frontend/vite.config.ts` | `e8c1481427` | already present | frontend reconciliation: routes, API client, stabiliser, copy |
| `legacy/LICENSE` | `548be7cd39` | already present | root metadata |
| `legacy/ML.py` | `56a7f32c01` | already present | root metadata |
| `legacy/README.md` | `c2a1a2f28c` | already present | root metadata |
| `legacy/app.py` | `246d0bd88e` | already present | root metadata |
| `legacy/frontend.html` | `5e7c23c24b` | already present | root metadata |
| `legacy/labels.json` | `a2aa69a084` | already present | root metadata |
| `legacy/project.py` | `bda9258778` | already present | root metadata |
| `legacy/requirements.txt` | `c9fec581db` | already present | root metadata |
| `legacy/split_data.py` | `ab6b034b65` | already present | root metadata |
| `legacy/train.py` | `e0aa92b963` | already present | root metadata |
| `scripts/run.ps1` | `0ed9830dd3` | update | launch helper aligned to 127.0.0.1 |

## 6. Post-port reconciliation

The verbatim port is commits `3de48d2` (application state) and `e4860a3` (Mission 04 documents). Reconciliation on top of it:

| Area | Action | Reason |
|---|---|---|
| `README.md` | rewritten | The ported README described the SIGN repository and carried stale test counts (88/13). It now describes SignSync, states the product codename is unapproved, and quotes only freshly measured results. |
| `LICENSE` | merged, not overwritten | The ported licence weakened the upstream attribution from an explicit "portions derived from" clause to a "Note:". SignSync's stronger clause was restored and the owner's copyright line kept. |
| `docs/REPOSITORY_IDENTITY.md` | rewritten | It previously forbade reading SIGN at all. Issue #2 supersedes that with a narrow read-only migration authorisation; the file now records the narrower rule. |
| `docs/SYNC_STATUS.md` | rewritten | It previously instructed that Mission 04 must not be copied into SignSync. That instruction is obsolete and contradicted by issue #2. |
| `.gitignore` | added `.venv-*/` | The verification environment is a separate venv from `.venv/`. |
| Mission 04 documents | provenance banner added | Each document now names its source repository, branch, base commit, and the fact that zero human participants were measured. |
| Repository URLs inside ported docs | reviewed | Historical references to `ashishkumartripathi/SIGN` remain only where the text is describing the provenance of the ported baseline (`BASELINE_RECONCILIATION_REPORT.md`, `ENGINEERING_AUDIT.md`). They are accurate history, not active instructions. |

## 7. Reproduction

```powershell
git clone https://github.com/ashishkumartripathi/SignSync
cd SignSync
git switch feature/sign-main-integration

# read-only source of the manifest
git remote add sign-source https://github.com/ashishkumartripathi/SIGN
git fetch sign-source main mission-04/human-validation
git rev-parse sign-source/main sign-source/mission-04/human-validation
```
