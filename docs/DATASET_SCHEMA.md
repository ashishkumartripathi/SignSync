# SignSync — Dataset Schema (`Track 4`)

**Status:** Reconciled against [`backend/app/dataset/store.py`](../backend/app/dataset/store.py), [`backend/app/dataset/sessions.py`](../backend/app/dataset/sessions.py), [`backend/app/dataset/annotations.py`](../backend/app/dataset/annotations.py), [`backend/app/dataset/versioning.py`](../backend/app/dataset/versioning.py), and [`backend/app/dataset/tombstones.py`](../backend/app/dataset/tombstones.py).

---

## 1. Storage Directory Layout (`SIGNARY_DATA_DIR`)

When `SIGNARY_ENABLE_DATA_CAPTURE=false` (the default), nothing is written under `SIGNARY_DATA_DIR`.  
When enabled by an authorized operator, local artifacts organize cleanly into isolated JSON/JSONL ledgers under advisory file locks:

```text
SIGNARY_DATA_DIR/
├── consent/
│   ├── consent_records.jsonl       # Purpose-bound grants & withdrawals (consent.lock)
│   └── deleted_subjects.jsonl      # Tombstones blocking reappearance of deleted subjects
├── sessions/
│   └── <session_id>.json           # Recording session lifecycle & camera/quality metadata
├── annotations/
│   └── <dataset_id>_annotations.jsonl  # Append-only reviewer & adjudicator history
├── raw/
│   └── <dataset_id>/
│       ├── <label>/<sample_id>.png # Consented or synthetic RGB sample frames
│       └── manifest.jsonl          # Sample features, consent_id, SHA-256, data_source
├── versions/
│   └── <dataset_id>/<version_id>/
│       └── manifest.json           # Immutable snapshot, exclusions, splits & manifest_sha256
└── audit/
    └── security_audit.jsonl        # Sanitized hash/HMAC-chained operator & privacy events
```

---

## 2. Entity Schemas

### A. Recording Session (`sessions/<session_id>.json`)
| Field | Type | Constraints / Semantics |
| --- | --- | --- |
| `session_id` | string | ASCII `[a-zA-Z0-9_-]{1,64}`; no path traversal or Windows device names |
| `dataset_id` | string | Safe identifier scoping session samples |
| `participant_id` | string | Pseudonymous participant key (no real names, emails, or external IDs) |
| `consent_id` | string | `cns_...` reference from `ConsentLedger` for `human`; `"synthetic_exempt"` for `synthetic` |
| `purpose` | enum | `landmark_training` \| `gesture_evaluation` \| `temporal_training` |
| `consent_version` | string | Consent form slug `[a-zA-Z0-9_.-]{1,64}` |
| `target_label` | string | Intended vocabulary gesture or `"multi_class"` |
| `source_mode` | enum | `"human"` \| `"synthetic"` |
| `synthetic` | boolean | Always `true` when `source_mode == "synthetic"` |
| `status` | enum | State machine: `created` -> `active` -> (`completed` \| `aborted`) |
| `created_at` / `updated_at` | string | UTC ISO-8601 timestamps |
| `camera_metadata` | object | Strictly whitelisted technical fields: `device_profile`, `lighting`, `background`, `distance_tag`, `orientation`, `resolution {width,height}`, `nominal_fps` |
| `quality_indicators` | object | `accepted_samples`, `rejected_attempts`, `rejection_reasons`, `mean_hand_score` |
| `sample_ids` | string[] | Sample IDs committed within the session |
| `history` | object[] | Append-only lifecycle status transitions |

### B. Raw Sample Manifest Record (`raw/<dataset_id>/manifest.jsonl`)
| Field | Type | Notes |
| --- | --- | --- |
| `sample_id` | string | `<label>_<hex12>` |
| `dataset_id`, `label`, `subject_id`, `session_id` | string | Strictly validated identifiers |
| `handedness` | `"Left"` \| `"Right"` | MediaPipe / detector handedness prediction |
| `consent_granted` | boolean | Must be `true` at ingestion time |
| `consent_id`, `consent_purpose`, `consent_version` | string | Bound `ConsentLedger` provenance |
| `data_source` | enum | `"human"` or `"synthetic"` |
| `image_path` | string | Dataset-relative `<label>/<sample_id>.png` |
| `image_sha256` | string | 64-hex SHA-256 of PNG bytes for dedup & tamper detection |
| `width`, `height`, `aspect_ratio` | number | Frame pixel geometry |
| `lighting`, `background`, `distance_tag` | string \| null | Optional environmental slice tags |
| `feature_vector` | float[79] | Canonical normalized 21x3 landmarks (63) + 16 invariant geometric cues |
| `created_at` | string | UTC ISO-8601 timestamp |

### C. Privacy Minimization Rules
- Never store names, emails, IP addresses, raw browser User-Agents, or unmasked audio/face descriptors inside session or sample manifests.
- Sample images and derived `79`-float vectors are treated as biometric-adjacent personal data when `data_source == "human"` and are co-deleted upon sample/subject deletion or retention purge.
