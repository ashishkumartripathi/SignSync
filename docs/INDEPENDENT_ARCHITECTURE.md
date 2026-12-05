# Independent architecture — Accio SignSync

Status: implemented and runnable on this branch. Everything below was verified on
2026-12-05 on the machine named in §1; figures are measurements, not estimates.

## 1. Verified baseline

| Fact | Value | How it was checked |
|---|---|---|
| Repository | `https://github.com/ashishkumartripathi/SignSync.git` | `git remote -v` — the only remote |
| Workspace | `K:\All Project - One Place\SIGN LANGUAGE\SignSync-Accio` | clone used for all work |
| Branch | `feature/accio-integration` | `git rev-parse --abbrev-ref HEAD` |
| HEAD at start | `9e1a04d` | `git rev-parse HEAD` |
| Python | 3.12.2 in a workspace-local `.venv` | `python --version` |
| Inherited suite | 67 tests: 65 passed, 2 skipped, 0 failed, 2.3 s | `pytest --junitxml` in `backend/` |
| Skips | 2, both "Keras is not installed" (NumPy/Keras equivalence) | junit XML `<skipped>` reason |
| Frontend in this branch | none — the tree has no `frontend/` directory | file listing |
| Sibling app on port 8100 | an `app.main:app` process was already listening | `Get-NetTCPConnection` + process command line |

The two skips are environmental, not failures: the inherited CNN has a NumPy
forward pass and an optional Keras equivalence test. The inherited suite was run
only to record the baseline; none of its results are reused as evidence for this
build.

## 2. What "independent" means here, concretely

This branch also contains a complete sibling application under `backend/` (the
`/api/v1` service, its models, its vocabulary and its tests). This build does not
use it:

* `product/backend/accsyn/**` imports nothing from `app`, `backend`, `legacy` or
  `training`. Enforced by `tests/test_independence.py`, which parses every module
  with `ast` and fails on a forbidden root import.
* Configuration is read only from the `ACCSYN_` namespace. Nothing reads
  `SIGNARY_`, which is the sibling's namespace.
* Default paths resolve inside `product/`. A test asserts each one is contained
  by the product root.
* The server listens on **8110**, not on the sibling's 8100/8123, and serves
  `product/frontend/dist`.
* The MediaPipe model is re-downloaded from the vendor URL and hash-verified
  (`tools/fetch_model.py --verify`), so even the binary is not borrowed from the
  other tree: it is the same upstream artefact, proven by SHA-256.

What is shared is the repository, the product idea, and third-party libraries
(FastAPI, MediaPipe, NumPy, Pillow). No code, schema, component or style is
shared.

## 3. Product capability contract

The product makes one promise: *read one static handshape from one hand in one
frame, and say so honestly when it cannot.*

| Status | Content |
|---|---|
| **Implemented** | single-frame, single-hand classification over 21 landmarks; two-gate rejection; explicit `no_hand` / `too_far` / `unknown` / `ambiguous` outcomes; transcript sessions with local persistence and text export; consent-gated dataset capture; model registry with an evaluation-gated promotion step |
| **Measured** | rule conformance 12/12 on a generated landmark suite; invariance 60/60 across translation, scale and ±15° rotation; rejection 20/20 random clouds; classifier latency p50 0.154 ms, p95 0.166 ms (n=300); detector pass p50 8.7 ms on a blank 640×480 frame; a 3-image open-palm smoke run on real photographs |
| **Not measured** | accuracy on photographs; accuracy by skin tone, lighting, camera angle or hand size. **No accuracy percentage is claimed anywhere in the product.** |
| **Out of scope** | the full alphabet, motion, two-handed signs, body context, grammar, translation |

The same table is served at `GET /api/v2/capabilities` and rendered on the
Method page, so the claim and the code cannot drift apart silently.

## 4. Decisions, and what was rejected

### ADR-1 — A separate package, not an extension of the sibling API

*Chosen:* `product/backend/accsyn`, own config, own routes, own database.

*Rejected:* adding `/api/v2` to the existing `backend/app`. It is less code, but
it would make every future change entangled with a tree that is being developed
in parallel, and "independent" would become a comment rather than a property.

*Cost:* duplicated image validation and error plumbing, roughly 300 lines.
Accepted: the duplication is shallow and self-contained.

### ADR-2 — Explicit geometric rules, not a trained classifier

*Chosen:* twelve hand-written rules over measured joint angles, plus a landmark
plausibility check and two gates.

*Rejected:* training a CNN on the inherited dataset. The inherited CNN scores
3.85 % top-1 on its own evaluation and 0/5 on real photographs (recorded in the
sibling tree's audit); more importantly, a learned model answers with a number
that cannot be argued with. With a closed twelve-shape vocabulary, a rule engine
is testable case by case, has no training artefact to go stale, and can explain
every rejection.

*Cost:* it only covers shapes someone wrote a rule for, and thresholds are
hand-set. Documented as a limitation, not hidden.

### ADR-3 — MediaPipe Tasks, `RunningMode.IMAGE`

*Chosen:* the Tasks API in image mode for camera frames and uploads alike.

*Rejected:* `VIDEO` mode. It requires strictly increasing timestamps per stream
and carries tracker state between calls — a contract an HTTP endpoint with
several clients cannot honour. Image mode makes a live frame and an uploaded
photo go through identical code, so "same pipeline" is literally true.

### ADR-4 — SQLite with ordered SQL migrations, no ORM

*Chosen:* `sqlite3` from the standard library, schema in numbered scripts,
`schema_version` table, one connection per operation behind a lock.

*Rejected:* SQLAlchemy + Alembic. For two tables and a single local user, an ORM
adds a dependency and a migration toolchain without removing any code that
matters. Migrations stay append-only, so history is preserved.

### ADR-5 — Framework-free frontend, esbuild for the build step

*Chosen:* plain ES modules, a hand-written design system, esbuild bundling and
content hashing. 21 KiB of JS and 11 KiB of CSS after minification.

*Rejected:* React + Vite. It is the obvious choice, and it is also the choice
that would make this build look like the other one. A four-view application with
one live loop does not need a virtual DOM; the whole interface is ~700 lines of
DOM code, and there is no runtime dependency to audit.

*Cost:* no component ecosystem, manual DOM updates. Accepted at this size.

### ADR-6 — One origin, no CORS by default

The built SPA is served by the same FastAPI process. `cors_origins` is empty
unless an operator sets it, so there is no cross-origin credential path and no
wildcard. The dev loop is `node build.mjs --dev` (watch) against the same server,
so development does not require a second origin either.

### ADR-7 — No accounts; optional bearer token

The product is a local single-user tool. There is no user table, no password, no
session cookie. For a non-loopback deployment an operator can set
`ACCSYN_API_TOKEN`, and every `/api` route except `/health` then requires
`Authorization: Bearer …`. This is deliberately the smallest thing that is safe
to expose on a LAN, and it is documented as such — not as multi-tenancy.

### ADR-8 — Consent-gated capture and an evaluation gate before promotion

Dataset capture is off by default at two independent levels: the operator must
set `ACCSYN_ENABLE_DATASET_CAPTURE=true`, and the user must turn consent on in the
UI. Withdrawal deletes rows and files. A model cannot become `active` without a
recorded evaluation that clears both a sample-count and a top-1 threshold
(`POST /models/{id}/promote` returns 409 otherwise).

### ADR-9 — No TensorFlow in the runtime

The build has no learned classifier, so TensorFlow and Keras are absent from
`requirements.txt`. That removes ~600 MB of install, plus a whole class of
version conflicts, from a product that would not use it.

## 5. Components

```
browser
  ├─ index.html + hashed assets (esbuild bundle)
  ├─ views: Read · Shapes · Sessions · Method   (hash router, no framework)
  ├─ camera.js   getUserMedia state machine -> idle|requesting|live|paused|denied|unavailable
  └─ transcript.js  hold-3 commit rule, pure and unit-tested
        │  multipart frame, every ~420 ms
        ▼
FastAPI (product/backend/accsyn)
  ├─ api.py        /api/v2 contracts, optional bearer auth
  ├─ imaging.py    magic-byte sniffing, byte cap, pixel cap, decode
  ├─ landmarks.py  MediaPipe HandLandmarker, IMAGE mode, one hand
  ├─ geometry.py   plausibility check -> 12 rules -> gates -> Reading
  └─ db.py         SQLite: sessions, entries, consent, dataset, models
        │
        ▼
product/backend/var/accsyn.db   +   var/dataset/<sha256>.<ext>
```

## 6. API surface

`/api/v2`: `health`, `capabilities`, `shapes`, `recognize`, `sessions` (list,
create, get, delete, purge), `sessions/{id}/entries`, `sessions/{id}/export`,
`consent` (get, put), `dataset` (get, post sample, delete), `models` (list, get,
register, evaluate, promote). Full contracts in [indep/API.md](indep/API.md).

## 7. Data model

Three migrations, applied in order, recorded in `schema_version`:

1. `sessions`, `entries` — transcript storage, text only.
2. `consent`, `dataset_samples` — opt-in capture with content-addressed files.
3. `models`, `evaluations` — provenance and promotion history.

The transcript tables have no column capable of holding an image, a crop or a
landmark. Schema and rationale in [indep/DATA_AND_PRIVACY.md](indep/DATA_AND_PRIVACY.md).

## 8. Model lifecycle

```
detector  hand_landmarker.task   vendor binary, SHA-256 pinned, Apache-2.0
classifier accsyn-geometry-v1    source code, no learned parameters
```

A shape is only ever produced by `accsyn-geometry-v1`. The registry exists for
future models: a candidate must have an evaluation row that clears
`promotion_min_samples` and `promotion_min_accuracy`, otherwise promotion is
refused with a specific error code. Nothing is promoted automatically, and no
model is downloaded at request time.

## 9. Logging and observability

One JSON object per line, with a per-request id echoed in `X-Request-Id` and
`X-Response-Time-Ms`. Method, path, status and duration are logged for `/api`;
request bodies, image bytes, landmarks and tokens are never logged. `GET
/api/v2/health` reports engine presence, schema version and uptime;
`/api/v2/capabilities` reports the contract.

## 10. Milestones and evidence

Commands were run in this workspace; figures below are their output.

| Milestone | Acceptance | Evidence |
|---|---|---|
| M0 baseline & architecture | audited, documented, contract fixed | inherited suite 67 tests (65 pass, 2 skip); this document |
| M1 backend foundation | starts independently, migrations work, tests pass | `/api/v2/health` returned `status: ok`, `schemaVersion: 3`; suite 141 passed |
| M2 recognition engine | explicit rejection, provenance, reproducible evaluation | 12/12 conformance, 60/60 invariance, 20/20 random refusal; `docs/indep/EVALUATION.json` |
| M3 independent frontend | original design, real API, states, responsive | `node --test` 9 passed; `node build.mjs` → 21.0 KiB JS + 11.1 KiB CSS |
| M4 dataset & model lifecycle | consent, provenance, promotion gate | `tests/test_db.py` promotion/consent cases; capture returns 403 without both switches |
| M5 integration & security | end-to-end, adversarial input handling | `tests/test_api.py` (auth, size, MIME, 404, 500 redaction); real-photo smoke run |
| M6 release candidate | clean start, full tests, production build, browser verification | see §11 and `docs/indep/DEPLOYMENT.md` |

## 11. Known limitations

Stated on the Method page and in [indep/EVALUATION.md](indep/EVALUATION.md):

* Static shapes only. A sign that differs by movement is not readable, and the
  API says `motion: false` rather than guessing.
* One hand. A second hand is counted and reported, but not read.
* `thumbs_up` / `thumbs_down` depend on the hand being roughly upright in frame;
  a hand rotated about 20° can fall to "ambiguous". Measured, and reported as a
  rejection rather than a wrong answer.
* No accuracy figure on photographs. Three open-palm photographs are a smoke
  test, not a validation set, and they were also used to fix a rule — so they
  cannot be quoted as accuracy.
* A background hand in a photograph can be read as a shape. The product assumes
  the hand in frame is the one the user means.
* No accounts. Concurrency is bounded by one SQLite writer and a Python process
  lock, which suits a local tool and not a multi-tenant service.
