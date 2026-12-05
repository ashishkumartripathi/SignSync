# Running this build

Everything lives under `product/`. The sibling `backend/` application is not used
and does not need to be running.

## Requirements

* Python 3.12 (tested on 3.12.2)
* Node 20+ (tested on 22.23.2) — build time only; the browser runs the bundle
* Windows, macOS or Linux. Commands below are PowerShell; the Python and npm
  commands are identical on other shells.

## First run

```powershell
$root = "K:\All Project - One Place\SIGN LANGUAGE\SignSync-Accio"

# 1. environment
python -m venv "$root\.venv"
& "$root\.venv\Scripts\python.exe" -m pip install -r "$root\product\backend\requirements.txt"

# 2. detector (idempotent, verifies SHA-256)
& "$root\.venv\Scripts\python.exe" "$root\product\backend\tools\fetch_model.py"

# 3. frontend bundle
Push-Location "$root\product\frontend"
npm ci
npm run build
Pop-Location

# 4. database + server
Push-Location "$root\product\backend"
& "$root\.venv\Scripts\python.exe" -m uvicorn accsyn.app:create_app --factory --host 127.0.0.1 --port 8110
Pop-Location
```

Open <http://127.0.0.1:8110>. The database is created on first start; the schema
version is reported at `/api/v2/health`.

`npm ci` needs `package-lock.json`, which is committed. If it is missing, use
`npm install` once and commit the lock file.

## Configuration

All variables are optional and namespaced `ACCSYN_`; see
`product/backend/.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `ACCSYN_HOST` / `ACCSYN_PORT` | `127.0.0.1` / `8110` | bind address |
| `ACCSYN_DB_PATH` | `product/backend/var/accsyn.db` | SQLite file |
| `ACCSYN_VAR_DIR` | `product/backend/var` | runtime root |
| `ACCSYN_DATASET_DIR` | `var/dataset` | consented samples |
| `ACCSYN_STATIC_DIR` | `product/frontend/dist` | built SPA; empty disables hosting |
| `ACCSYN_API_TOKEN` | empty | bearer token for every route except `/health` |
| `ACCSYN_CORS_ORIGINS` | empty | comma list; empty means same-origin only |
| `ACCSYN_SCORE_GATE` / `ACCSYN_MARGIN_GATE` | `0.85` / `0.06` | recognition gates |
| `ACCSYN_MIN_HAND_FRACTION` | `0.12` | below this the hand is "too far" |
| `ACCSYN_MAX_UPLOAD_BYTES` / `ACCSYN_MAX_FRAME_BYTES` | 8 MiB / 2 MiB | input caps |
| `ACCSYN_MAX_IMAGE_PIXELS` | 20 000 000 | decompression-bomb guard |
| `ACCSYN_ENABLE_DATASET_CAPTURE` | `false` | operator switch for sample storage |
| `ACCSYN_PROMOTION_MIN_SAMPLES` / `ACCSYN_PROMOTION_MIN_ACCURACY` | `40` / `0.80` | model promotion gate |
| `ACCSYN_LOG_LEVEL` / `ACCSYN_LOG_JSON` | `INFO` / `true` | logging |

## Startup script

```powershell
.\product\scripts\run.ps1            # build if needed, then serve on 8110
.\product\scripts\run.ps1 -Port 8120
```

The script refuses to start if the venv, model or bundle is missing, and prints
the exact command it did not run rather than failing halfway.

## Verification

```powershell
.\product\scripts\verify.ps1
```

Runs the backend suite, the frontend unit tests, the production build, the
evaluation harness, and a live health/recognize probe against a temporary server.
Exit code is non-zero if any step fails.

## Deploying beyond loopback

1. Set `ACCSYN_API_TOKEN` to a long random value; without it the API is open.
2. Keep CORS empty unless a separate origin genuinely needs access.
3. Put TLS in front (reverse proxy). The app speaks plain HTTP.
4. Serve `product/frontend/dist` through the app so the page and API share an
   origin.
5. Back up `var/accsyn.db` if sessions matter; it is a single file.

The app is a single process with one SQLite writer. That is appropriate for a
small team or a demo and is not a multi-tenant design.

## Ports used by this workspace

| Port | Owner |
|---|---|
| 8110 | this build |
| 8100, 8123 | the sibling application, already running on this machine — untouched |
