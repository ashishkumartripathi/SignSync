# SYNC STATUS — Accio work → SignSync

This is the repository synchronisation and provenance record. It must be updated when branch ownership, repository identity, or verified implementation state changes. Do not use it as a substitute for fresh test execution.

## 1. Canonical identity

| Field | Verified value |
|---|---|
| Canonical repository | https://github.com/ashishkumartripathi/SignSync |
| Repository name | SignSync |
| Agent owner | Accio |
| Current published branch | feature/accio-integration |
| Reconciliation branch | accio/identity-and-provenance-reconciliation |
| Remote main branch | Not present in the branch listing checked for this reconciliation |
| Product codename | Signary (temporary; final public brand not approved) |
| Source working copy | Accio local workspace |

The repository name is SignSync. Signary is the current product codename in the source tree, not a confirmed final brand. Do not silently rename either.

See [REPOSITORY_IDENTITY.md](REPOSITORY_IDENTITY.md) for the binding ownership and separation rules.

## 2. Commit provenance and correction to the earlier record

The Accio integration branch contains the Signary implementation and its measurement documentation. GitHub confirms that the exact commit objects 1d0f72e62a881a4a07ae5000f99ece2b13d3503a (initial implementation) and af1d7a881d0c58579630729f31c8ec23c9014f83 (latency and legacy comparison) are present in both SignSync and SIGN.

Therefore, the earlier statement that the SIGN repository had an entirely unrelated baseline with no relationship to this work was inaccurate. The shared commit hashes establish shared historical commit objects. They do not grant either agent permission to operate in the other repository, and they do not make the current branches interchangeable.

The latest verified SignSync branch head at the time of this reconciliation was:

    9fb10040124d260e7b211a6d171454091dee781f
    docs: record synchronisation status and correct one carried-over issue

The SIGN Mission 03 baseline e085823e78e40ec699ac7a388202c7b1c456668b is not present in SignSync (GitHub returned no commit for that SHA in SignSync). The SIGN-only Mission 04 commits d8a872890c1e6b171001cdcaade1a94149ccb4fc and ffd39aa0114d2153c908092edbf2dfdb8feee46b are not SignSync commits.

## 3. Mission 04 attribution and applicability

The supplied Mission 04 report describes the landmark_core engine, 12 handshape classes, and a 19-sign feasibility study. That report is present on the SIGN branch mission-04/human-validation, based on SIGN commit e085823.

It is not yet a verified SignSync milestone:

- SignSync's README defines its scope as static ASL fingerspelling (letters).
- SignSync's current service imports the CNN and model-registry pipeline.
- The paths backend/app/vision/landmark_classifier.py and backend/app/vision/landmark_features.py do not exist on the inspected SignSync branch.
- The SIGN Mission 04 measurements therefore cannot be represented as measurements of the current SignSync code.

Do not copy the Mission 04 reports into the canonical SignSync documentation or claim their tests/latency/results for SignSync. They may be retained as external comparative reference material only, with their original repository, branch, base commit, and non-applicability clearly labelled. Any equivalent SignSync mission must be re-scoped to SignSync's actual code and independently executed.

## 4. Existing SignSync engineering status (historical evidence)

The following values are recorded in the existing SignSync documentation and historical commit reports; they are not a fresh test run from this reconciliation:

| Area | Recorded status |
|---|---|
| Backend tests | 67 passed after the vocabulary/model-registry refactor, as recorded at 9fb1004 |
| Frontend tests | 12 passed |
| Frontend type-check/build | Previously reported clean |
| Browser end-to-end / real webcam | Not verified |
| CNN top-1 evaluation | 3.85% on 26 external corpus images; at chance |
| Corpus licence | Undeclared in the evaluated corpus; commercial use not cleared |
| End-to-end latency | Historical p50 ~1.07 s / p95 ~1.48 s |
| Retraining | training/train_cnn.py was not present in the recorded roadmap |
| Release readiness | Blocked |

Source documents: [AI_MODEL_CARD.md](AI_MODEL_CARD.md), [TESTING_REPORT.md](TESTING_REPORT.md), and [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md).

## 5. Known issue list carried from the prior handover

| # | Issue | Recorded state |
|---|---|---|
| 1 | Inherited CNN scored 3.85% top-1 and is unusable | Confirmed in the model card |
| 2 | Engineering audit and model card differ on the cause of failure | Confirmed; audit reconciliation remains required |
| 3 | Evaluation corpus licence is undeclared | Confirmed; commercial distribution is not cleared |
| 4 | Backend allegedly broken after vocabulary/model-registry refactor | Incorrect as of af1d7a8; 67 backend tests were recorded passing after refactor |
| 5 | Frontend type-check, 12 tests, build pass; browser E2E and webcam unverified | Historical report; not re-run here |
| 6 | Latency ~1.07 s p50 / 1.48 s p95 | Historical measured result |
| 7 | Dataset capture endpoints and manifest HTTP workflow absent | Recorded in requirements and roadmap |
| 8 | Product not release-ready | Confirmed by recorded blockers |

## 6. Files deliberately excluded from the original Accio integration

| Excluded | Reason |
|---|---|
| .venv/ | Local Python environment |
| frontend/node_modules/ | Reproducible from lockfile |
| backend/frontend_dist/ | Build output |
| backend/data/, backend/.cache/ | Downloaded corpora and caches |
| _source_ref/ | Upstream clone; useful files preserved under legacy/ |
| Debug crops of real people's hands | Privacy; not evidence |
| Scratch scripts | One-off inspection scripts |
| *.env | Secrets; only example configuration should be tracked |

The MediaPipe task bundle and inherited CNN artefact were retained because the runtime/model registry expects them. Moving binaries to LFS or release assets requires a separate, tested change.

## 7. Safe next steps for SignSync

1. Keep Accio work on SignSync only.
2. Reconcile ENGINEERING_AUDIT.md §5.1 with AI_MODEL_CARD.md §3.
3. Implement and verify the retraining path only after acquiring a dataset with a clear licence and complete class coverage.
4. Measure Keras and NumPy inference paths separately before latency optimisation.
5. Add browser and real-webcam acceptance tests.
6. Do not claim recognition accuracy, sign-language translation, or release readiness without matching evaluation evidence.