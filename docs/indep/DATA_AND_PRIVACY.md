# Data model, security and privacy

## Storage layout

| Path | Contents | Committed? |
|---|---|---|
| `product/backend/var/accsyn.db` | SQLite database (sessions, consent, dataset index, models) | no — gitignored |
| `product/backend/var/dataset/<sha256>.<ext>` | consented sample images | no |
| `product/backend/models/hand_landmarker.task` | vendor detector, 7.5 MB | yes, hash-pinned |

Nothing is written outside `product/` by default. `ACCSYN_VAR_DIR`,
`ACCSYN_DB_PATH` and `ACCSYN_DATASET_DIR` can move it; a test asserts the
defaults stay inside the product tree.

## Schema

Migrations are numbered and append-only; `schema_version` records what ran.

### v1 — transcript

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  token TEXT NOT NULL, shape TEXT NOT NULL, score REAL NOT NULL,
  created_at TEXT NOT NULL);

CREATE INDEX entries_by_session ON entries(session_id, id);
```

Note what is absent: no image, no thumbnail, no crop, no landmark blob. The
privacy statement on the site is a property of this schema, not a policy someone
has to remember to apply.

### v2 — consent and dataset

```sql
CREATE TABLE consent (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  dataset_capture INTEGER NOT NULL DEFAULT 0,
  version TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE dataset_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL, shape_id TEXT, sha256 TEXT NOT NULL, mime TEXT NOT NULL,
  bytes INTEGER NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
  captured_at TEXT NOT NULL, consent_version TEXT NOT NULL,
  UNIQUE (sha256, label));

CREATE INDEX samples_by_label ON dataset_samples(label, id);
```

`consent_version` records which consent text was in force when the sample was
taken, so a later change of terms does not retroactively relicense old data.

### v3 — model lifecycle

```sql
CREATE TABLE models (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('candidate','active','quarantined','retired')),
  provenance TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  dataset TEXT NOT NULL, samples INTEGER NOT NULL, top1 REAL NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);

CREATE INDEX evaluations_by_model ON evaluations(model_id, id DESC);
```

The `CHECK` constraint means an invalid status cannot be written even by a bug.
`provenance` is JSON so a future model can carry a training manifest without a
schema change.

## Security controls

| Threat | Control | Where |
|---|---|---|
| Oversized body | byte cap checked before decoding | `api._read_upload`, `imaging.decode_image` |
| Decompression bomb | pixel count checked from the header before `load()` | `imaging.decode_image` |
| Spoiled file type | format confirmed from magic bytes, not `Content-Type` | `imaging.sniff_mime` |
| Path traversal | dataset filenames are content hashes; `label` never touches the filesystem; SPA serving resolves and requires containment | `db.add_sample`, `app.serve_spa` |
| Log injection | request id accepted only if 8–64 chars of `[A-Za-z0-9-_]` | `app.request_context` |
| Token leakage to third parties | same origin, `cors_origins` empty by default, `Referrer-Policy: no-referrer` | `app` middleware |
| Clickjacking / MIME sniffing | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` | `app` middleware |
| Camera abuse by embedded frames | `Permissions-Policy: camera=(self)` | `app` middleware |
| Unbounded body on JSON path | `max_base64_chars` before base64 decode | `imaging.decode_base64_image` |
| Error leakage | one opaque 500 with a request id; traceback stays in the server log | `app.handle_unexpected` |
| Cross-origin API use | optional bearer token | `api.require_token` |

Verified by `tests/test_api.py` (size, MIME, auth, 404 shape, 500 redaction,
security headers, request-id sanitisation), `tests/test_imaging.py` (bomb, truncation,
lying content type) and `tests/test_db.py` (label traversal, dedupe, deletion).

## Privacy behaviour

* A frame exists only for the duration of a request. It is decoded into an array,
  used, and dropped. Nothing writes it anywhere unless consent is on.
* With consent on, the sample is stored by content hash with the label the user
  chose, and the consent version. Withdrawal (`DELETE /dataset`) deletes rows and
  files.
* Deleting a session deletes its entries in the same transaction; there is no
  soft delete and no backup copy.
* The browser keeps the transcript in `localStorage` so a reload does not destroy
  typing. That is the only client-side persistence, and "Clear" empties it.
* No analytics, no telemetry, no third-party requests. The page loads two files
  from its own origin and nothing else.

## What is not protected

* The default deployment has no authentication. It binds `127.0.0.1`; if you
  change the host, set `ACCSYN_API_TOKEN`.
* SQLite is unencrypted at rest. Disk encryption is the operator's job.
* A person with local file access can read the database. This is a single-user
  local tool, and the documentation says so rather than implying otherwise.
