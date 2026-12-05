# SignSync — Human Annotation & Adjudication Protocol (`Track 4`)

**Implementation:** [`backend/app/dataset/annotations.py`](../backend/app/dataset/annotations.py) (`AnnotationLedger`), routes in [`backend/app/dataset_routes.py`](../backend/app/dataset_routes.py).

---

## 1. Core Ground-Truth Principles

1. **Human Ground Truth vs. Model Predictions:** Model predictions are **never** accepted as ground truth labels (`truth_source="model_prediction"` is rejected with `400 invalid_truth_source`). Allowed values for `truth_source` are strictly:
   - `"human_annotator"` — independent human reviewer judgment.
   - `"adjudicator"` — senior reviewer resolving annotator disagreement or ambiguous footage.
   - `"synthetic_generator"` — programmatic ground truth restricted solely to `data_source="synthetic"` benchmarks.
2. **Immutable Append-Only History:** Previous annotations are never edited in place or deleted on relabeling. Every annotation assigns an incrementing `annotation_version` (`1, 2, 3, ...`) scoped to `(dataset_id, sample_id)` with UTC timestamp `recorded_at`, `annotator_id` (pseudonymous reviewer identifier), optional self-reported certainty (`0.0..1.0`), and sanitized notes.
3. **Closed Vocabulary + Explicit Non-Class States:**
   - Valid `assigned_label` values cover the 12 static classes in `CORE_LANDMARK_VOCABULARY` (`open_palm`, `closed_fist`, `thumbs_up`, `thumbs_down`, `ok_sign`, `peace_sign`, `pointing_index`, `three_fingers`, `four_fingers`, `i_love_you`, `call_me`, `l_sign`), explicit negative/out-of-vocabulary tags (`__unknown__`, `__negative__`), or validated domain extensions.
   - Ambiguous frames MUST NOT be force-fitted into a gesture class; annotators use `annotation_state="uncertain"` or `"unclassifiable"`.

---

## 2. Disagreement Resolution & Dataset Filtering Rules

When `AnnotationLedger.summarize_dataset(dataset_id)` or `DatasetVersionManager.publish_version(...)` evaluates sample history:

1. **`unannotated`**: Sample has 0 annotation events -> **Excluded** (`missing_annotation`) when publishing annotated versions (`require_annotations=true`).
2. **`agreed`**: One or more human reviewers assigned identical `(annotation_state="labeled", assigned_label)` with zero conflicting active labels -> **Included** cleanly with `resolved_label`.
3. **`disputed`**: Two or more reviewers' latest judgments conflict in either `annotation_state` or `assigned_label` without a newer adjudicator ruling -> **Excluded** (`disputed_annotation`, `needs_adjudication=true`) until adjudicated.
4. **`adjudicated`**: An entry with `truth_source="adjudicator"` referencing prior `adjudicated_from_ids` is the latest decision -> **Included** under the adjudicator's resolved label (or excluded cleanly if marked `uncertain` / `unclassifiable`).
5. **`excluded_uncertain` / `excluded_unclassifiable`**: Marked indeterminate by consensus or adjudicator -> **Excluded** automatically from clean supervised training/evaluation splits and tracked in `exclusion_counts`.

---

## 3. Cascading Privacy Deletion

When a participant withdraws consent or a sample/subject is deleted (`DELETE /api/v1/dataset/subjects/{subject_id}` or `POST /api/v1/dataset/consent/withdraw`), corresponding annotations are only isolated/removed alongside sample deletion so stale reviewer logs cannot reconstruct withdrawn subjects in future dataset publications.
