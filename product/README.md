# Accio SignSync

An independent implementation of the SignSync product: read one static handshape
from one hand into text, and say so plainly when it cannot.

This tree is self-contained. It shares a repository with the sibling
`backend/` application and nothing else — no imports, no configuration
namespace, no database, no model files, no port. The independence is enforced by
tests, not by convention.

## What it is, exactly

* **Twelve static handshapes**, one hand, one frame at a time.
* **A rule engine**, not a trained classifier: 21 landmarks in, measured joint
  angles out, twelve explicit rules scored, two gates applied.
* **Rejection is a feature**: `no_hand`, `too_far`, `unknown`, `ambiguous` are
  first-class states. The product would rather say nothing than guess.
* **Not a translator.** No motion, no two hands, no grammar, no sentences.

The Method page in the app is generated from `GET /api/v2/capabilities`, so the
claims and the code cannot drift apart quietly.

## Quick start

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r product\backend\requirements.txt
.\.venv\Scripts\python.exe product\backend\tools\fetch_model.py
cd product\frontend; npm ci; npm run build; cd ../..
.\product\scripts\run.ps1
```

Then open <http://127.0.0.1:8110>.

Verify everything in one command:

```powershell
.\product\scripts\verify.ps1
```

## Layout

```
product/
  backend/
    accsyn/            the application (config, db, geometry, landmarks, api, app)
    models/            vendor detector + PROVENANCE.json
    tools/             fetch_model.py, evaluate.py
    tests/             141 tests + generated-hand fixtures
  frontend/
    src/               framework-free ES modules and the design system
    build.mjs          esbuild bundle with content hashing
    tests/             transcript logic unit tests
  scripts/             run.ps1, verify.ps1, probe.py
```

## Documents

| Document | Contents |
|---|---|
| [../docs/INDEPENDENT_ARCHITECTURE.md](../docs/INDEPENDENT_ARCHITECTURE.md) | baseline, decisions, alternatives, milestones, evidence |
| [../docs/indep/API.md](../docs/indep/API.md) | every endpoint and error code |
| [../docs/indep/DATA_AND_PRIVACY.md](../docs/indep/DATA_AND_PRIVACY.md) | schema, migrations, security controls, privacy |
| [../docs/indep/EVALUATION.md](../docs/indep/EVALUATION.md) | what was measured, how, and what it does not prove |
| [../docs/indep/DEPLOYMENT.md](../docs/indep/DEPLOYMENT.md) | install, configuration, deployment |

## Licence

MIT, inherited from the repository. The MediaPipe detector is Apache-2.0 and its
provenance is recorded in `backend/models/PROVENANCE.json`.
