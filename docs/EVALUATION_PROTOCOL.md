# SignSync — Scientific Evaluation Protocol (`Track 4`)

**Implementation:** [`backend/training/split_dataset.py`](../backend/training/split_dataset.py), [`backend/training/evaluation_metrics.py`](../backend/training/evaluation_metrics.py), [`backend/training/evaluate_landmarks.py`](../backend/training/evaluate_landmarks.py), [`backend/training/train_landmark.py`](../backend/training/train_landmark.py).

---

## 1. Participant-Independent Splitting Standard

1. **Strict Participant Isolation (`subject_id`):** Train, validation, and test splits are grouped strictly by pseudonymous `subject_id` via `split_participant_independent()`. Sharing `subject_id` across two sessions (`p01::s1` vs `p01::s2`) is never allowed to straddle splits.
2. **Rejection of Insufficient Participants:** Single-group sample-level fallback is banned for evaluation splits. Fewer than **3 distinct participants** raises `SplitValidationError("insufficient_participants")`.
3. **Near-Duplicate & Artifact Guards:** `validate_split_integrity()` verifies:
   - Non-empty `train`, `val`, and `test` partitions.
   - Disjoint `subject_id`, `sample_id`, and `image_sha256` sets across all split pairs.
   - Cross-split canonical pose distance check (`np.linalg.norm(v1[:63] - v2[:63]) / sqrt(63) >= near_duplicate_threshold`, default `0.015` on published versions) preventing leaked duplicate poses across participants.
   - Optional `require_full_class_coverage=true` enforcing that every class present in training is also represented in both `val` and `test`.
   - Deterministic class imbalance inspection (`imbalance_ratio = max_class / min_class`, warning when `> 5.0`).
4. **Strict Validation vs. Test Separation:** Candidate algorithms (`extra_trees`, `random_forest`, calibrated `rbf_svm`) are fitted ONLY on `train`, compared ONLY on `val` macro-F1, and the single winning candidate is evaluated ONCE on `test`.

---

## 2. Required Evaluation Metrics

Every `train_landmark.py` / `evaluation_metrics.py` run reports:
- **Overall Accuracy** & **Gated Accuracy** (accuracy among samples accepted above `confidenceThreshold` and `marginThreshold`).
- **Coverage** & **Unknown / Rejection Rate**.
- **Per-Class Precision, Recall, F1, Support, Answered, Rejected, False Rejection Rate**.
- **Macro-F1** and **Weighted-F1** (accounting for class support under imbalance).
- **Raw & Gated Confusion Matrices** (`__rejected__` explicit column).
- **False Acceptance Analysis:** In-vocab wrong accepts AND out-of-distribution (`ood`) false accepts.
- **False Rejection Analysis:** In-vocab samples rejected, decomposed into `low_confidence`, `low_margin`, and `no_hand`.
- **Latency:** `mean_latency_ms`, `median_latency_ms` (`p50`), and `p95_latency_ms`.

---

## 3. Confidence Calibration vs. Model Confidence

SignSync explicitly forbids reporting heuristic rule scores or raw tree vote fractions as calibrated probabilities:
- `compute_calibration_metrics()` computes **Expected Calibration Error (ECE)**, **Maximum Calibration Error (MCE)**, **multiclass Brier Score**, and per-bin `reliability_bins`.
- Outputs explicitly declare:
  - `empirically_calibrated: true` (`probability_source="calibrated_cross_validated_probability"`) **only** for `CalibratedClassifierCV` models (`rbf_svm`).
  - `empirically_calibrated: false` (`uncalibrated_ensemble_vote_fraction` or geometric heuristics) for tree ensembles and `landmark_core`.

---

## 4. Synthetic vs. Human Evidence Separation

- Reports generated from synthetic data (`training/synthetic_benchmark.py`, `evaluate_landmarks(..., evaluation_type="synthetic_benchmark")`) set `"human_evaluation_conducted": false` and carry explicit non-human disclaimers.
- Synthetic accuracy may verify pipeline determinism, schema correctness, and software regressions, **never** real-world accuracy with human signers.
