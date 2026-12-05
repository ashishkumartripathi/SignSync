# API — `/api/v2`

Base URL locally: `http://127.0.0.1:8110/api/v2`. Interactive schema at
`/api/docs`, OpenAPI at `/api/openapi.json`.

Every response carries `X-Request-Id` and `X-Response-Time-Ms`. Errors share one
shape:

```json
{ "error": { "code": "payload_too_large", "message": "…", "requestId": "…" } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `invalid_payload` | 400 | Empty, malformed or undecodable image |
| `invalid_body` | 400 | Neither multipart nor `{"image": …}` |
| `validation_error` | 422 | A field failed its constraint (details included) |
| `unauthorized` | 401 | Bearer token configured and missing or wrong |
| `consent_required` | 403 | Consent off and a sample was posted |
| `capture_disabled` | 403 | Operator disabled capture |
| `payload_too_large` | 413 | Byte or pixel limit exceeded |
| `unsupported_media` | 415 | Not PNG/JPEG/WebP/BMP by magic bytes |
| `not_found` | 404 | No such session, model or endpoint |
| `evaluation_required` / `insufficient_samples` / `below_accuracy_gate` | 409 | Promotion refused |
| `engine_unavailable` | 503 | Landmark model could not be loaded |
| `internal_error` | 500 | Unexpected; the message is opaque by design |

---

## GET `/health`

```json
{ "status": "ok", "version": "0.1.0", "api": "/api/v2",
  "engine": "accsyn-geometry-v1", "schemaVersion": 3, "uptimeSeconds": 11.1 }
```

`status` is `degraded` when the landmark model could not be loaded. Never
requires a token, so a monitor can reach it.

## GET `/capabilities`

The product contract: `implemented`, `measured`, `not_measured`, `out_of_scope`,
plus gates, engine facts and scope flags (`motion: false`, `twoHanded: false`,
`grammar: false`, `translation: false`).

## GET `/shapes`

```json
{ "count": 12, "shapes": [ { "id": "open_palm", "token": "HELLO", "label": "Open palm",
  "description": "…", "limitation": "…" } ] }
```

## POST `/recognize`

Accepts **either** `multipart/form-data` with a `file` part **or**
`application/json` with `{"image": "data:image/jpeg;base64,…"}`. JSON frames are
limited to `max_frame_bytes` (2 MiB default); uploads to `max_upload_bytes`
(8 MiB).

```json
{
  "state": "recognised",            // recognised | unknown | ambiguous | no_hand | too_far
  "reading": {
    "state": "recognised",
    "shape": { "id": "open_palm", "token": "HELLO", "label": "Open palm", "limitation": "…" },
    "score": 1.0,                   // fraction of rule conditions met, NOT a probability
    "margin": 0.2727,               // best minus runner-up
    "reason": null,                 // low_score | close_call | implausible_landmarks
    "alternatives": [ { "id": "open_palm", "token": "HELLO", "score": 1.0 } ],
    "features": { "extension": { "index": 0.96, "middle": 1.0, "ring": 0.99, "pinky": 0.93 },
                  "thumb": 0.98, "pinch": 1.45, "thumbAxisOffset": 1.21,
                  "thumbToPalm": 1.29, "spreadIndexMiddle": 0.03,
                  "thumbIndexAngle": 0.79, "thumbUpright": 0.79 }
  },
  "hand": { "handedness": "Right", "detectionScore": 0.98, "handsVisible": 1,
            "span": 0.81, "landmarks": [[0.51, 0.62], "…21 points…"] },
  "frame": { "width": 800, "height": 600, "mime": "image/png" },
  "timing": { "detectMs": 21.4, "classifyMs": 0.2, "totalMs": 21.7 },
  "engine": "accsyn-geometry-v1",
  "message": "…"                    // present only when the state is not recognised
}
```

`reading.shape` is `null` unless `state` is `recognised`. `features` is included
so a rejected frame can be argued about instead of guessed at.

## Sessions

| Method | Path | Notes |
|---|---|---|
| GET | `/sessions` | newest first, with entry counts |
| POST | `/sessions` | `{ "title": "…" }`, 201, title trimmed to 80 chars |
| GET | `/sessions/{id}` | 404 if missing |
| DELETE | `/sessions/{id}` | removes the session and its entries |
| DELETE | `/sessions` | purge; returns `{ "deleted": n }` |
| POST | `/sessions/{id}/entries` | `{ token, shape, score }`, 201 |
| GET | `/sessions/{id}/export` | JSON, or `?format=txt` for `text/plain` |

Storage is text only: no frame, crop or landmark column exists.

## Consent and dataset

| Method | Path | Notes |
|---|---|---|
| GET | `/consent` | `{ datasetCapture, version, updatedAt, captureAvailable }` |
| PUT | `/consent` | `{ "datasetCapture": true }` |
| GET | `/dataset` | `{ counts: { label: n }, total }` |
| POST | `/dataset/samples?label=…&shape_id=…` | multipart `file`; 403 unless the operator enabled capture **and** the user consented |
| DELETE | `/dataset` | deletes rows and stored files |

Duplicate samples are detected by content hash and reported as
`{"duplicate": true}` rather than stored twice.

## Models

| Method | Path | Notes |
|---|---|---|
| GET | `/models` | registry list |
| GET | `/models/{id}` | includes `latestEvaluation` |
| POST | `/models` | `{ id, kind, status, provenance }`, 201 |
| POST | `/models/{id}/evaluations` | `{ dataset, samples, top1, detail }`, 201 |
| POST | `/models/{id}/promote` | 409 unless the latest evaluation clears both gates; retires the previous active model of the same kind |

## Authentication

If `ACCSYN_API_TOKEN` is set, every route above except `GET /health` requires
`Authorization: Bearer <token>`. Unset (the default) leaves the API open on the
loopback interface, which is the intended single-user configuration.
