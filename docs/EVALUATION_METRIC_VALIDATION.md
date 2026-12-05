# SignSync — Evaluation Metric & Calibration Validation (`Track 4.1`)

**Modules Validated:** [`backend/training/evaluation_metrics.py`](../backend/training/evaluation_metrics.py), [`backend/training/evaluate_landmarks.py`](../backend/training/evaluate_landmarks.py), [`backend/training/split_dataset.py`](../backend/training/split_dataset.py).

---

## 1. Metric Edge-Case Matrix Verified

Every edge case below is covered directly in [`backend/tests/test_track4_1_assurance.py`](../backend/tests/test_track4_1_assurance.py):

| Edge Case | Expected Scientific Behavior | Verified Output |
| --- | --- | --- |
| **Empty `y_true` / shape mismatch** | Fail fast rather than returning fake `0.0` accuracy. | Raises `ValueError`. |
| **All predictions rejected** (`coverage = 0.0`) | Must NOT report `0.0` gated accuracy as if accepted items failed. | `coverage = 0.0`, `unknown_rejection_rate = 1.0`, `gated_accuracy = null`, `in_vocab_false_rejection_rate = 1.0`. |
| **All predictions accepted** (`coverage = 1.0`) | Rejection counts equal zero cleanly across both classes and reasons. | `coverage = 1.0`, `unknown_rejection_rate = 0.0`. |
| **Missing class in `y_true`** (`support = 0`) | Mark recall undefined rather than hiding zero-support state. | `support = 0`, `recall_defined = false`, `false_rejection_rate = null`. |
| **Unpredicted class** (`tp + fp = 0`) | Mark precision undefined cleanly. | `precision = 0.0`, `precision_defined = false`. |
| **Unknown/OOV truth labels** (`__unknown__`) | Evaluate under OOV/unknown acceptance analysis instead of corrupting in-vocab macro recall; appear consistently in `gated_confusion_matrix`. | Separated into `unknown_truth_samples`, `unknown_truth_false_acceptance_rate`, and `__unknown__` row in `gated_confusion_matrix`. |
| **Highly imbalanced classes** | Report both `macro_f1` and `weighted_f1` + `imbalance_ratio` & `imbalanced_warning`. | Verified deterministic flagging at `ratio > 5.0`. |

---

## 2. Calibration Methodology & Confidence Semantics

SignSync enforces explicit separation across all four confidence regimes:

| Classifier Family | Score Nature | `empirically_calibrated` | Reliability Rule |
| --- | --- | --- | --- |
| `landmark_core` | Heuristic anatomical geometry satisfaction | `false` | Thresholds (`0.62`, margin `0.14`) are heuristic, not probabilities. |
| `extra_trees` / `random_forest` | Uncalibrated tree vote fraction | `false` (`uncalibrated_ensemble_vote_fraction`) | Measured `ECE = 0.2085` on synthetic test set even at `100%` top-1 accuracy due to conservative tree spreads. |
| `rbf_svm` (`CalibratedClassifierCV`) | Cross-validated sigmoid probability | `true` (`calibrated_cross_validated_probability`) | Still marked `assessment_status = "insufficient_sample_size"` when evaluated on `< 100` test samples (`sample_size_sufficient = false`). |
| `signary-cnn-v1` (Keras softmax) | Uncalibrated / failed softmax (`3.85%` smoke test) | `false` (`failed_evaluation`) | Permanently blocked (`usable = false`). |

---

## 3. Synthetic vs. Human vs. Operational Performance Boundary

1. **Synthetic Benchmark (`human_evaluation_conducted = false`):** Verifies software pipeline determinism, leakage rejection, metric calculations, and calibration accounting (`docs/eval_smoke/synthetic_track4_report.json`). **Never represents human accuracy.**
2. **Human-Collected Evaluation (`evaluationType = "real_human_recorded"`):** Requires consented multi-participant webcam recordings verified end-to-end from raw RGB PNGs through `HandDetector` -> normalization -> classifier (`evaluate_landmarks.py`), with `>= 100` held-out test samples for reliable ECE assessment.
3. **Real-World Operational Performance:** Additionally encompasses unseen cameras, motion blur, dynamic transition frames, occlusion, lighting extremes, and continuous temporal debouncing (`3`-frame hysteresis), which remain unmeasured until human pilot testing is executed.
