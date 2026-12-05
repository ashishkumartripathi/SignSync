"""Reusable evaluation metrics, false-accept/reject breakdown, and confidence calibration."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

NEGATIVE_TRUTH_LABELS = frozenset(
    {"__unknown__", "__no_hand__", "unknown", "no_hand", "negative", "__negative__"}
)


def compute_calibration_metrics(
    probs_matrix: np.ndarray,
    y_true: list[str] | np.ndarray,
    classes: list[str],
    *,
    n_bins: int = 10,
    is_calibrated: bool = False,
    probability_source: str = "uncalibrated_model_score",
    min_recommended_samples: int = 100,
) -> dict[str, Any]:
    """Compute ECE, MCE, multiclass Brier score, and reliability diagram bins.

    Explicitly separates raw model confidence scores from empirically calibrated
    probabilities and guards against overclaiming calibration on small test sets.
    """
    n_samples = len(y_true)
    if n_samples == 0 or len(probs_matrix) == 0:
        return {
            "empirically_calibrated": is_calibrated,
            "probability_source": probability_source,
            "sample_count": 0,
            "min_recommended_samples": min_recommended_samples,
            "sample_size_sufficient": False,
            "assessment_status": "no_samples",
            "note": "No samples available for calibration assessment.",
            "expected_calibration_error": None,
            "max_calibration_error": None,
            "brier_score": None,
            "num_bins": n_bins,
            "reliability_bins": [],
        }

    class_to_idx = {c: idx for idx, c in enumerate(classes)}
    probs = np.asarray(probs_matrix, dtype=np.float64)
    if probs.ndim != 2 or probs.shape != (n_samples, len(classes)):
        raise ValueError(
            f"probs_matrix shape {probs.shape} does not match ({n_samples}, {len(classes)})."
        )
    row_sums = probs.sum(axis=1, keepdims=True)
    probs = np.where(row_sums > 0.0, probs / np.maximum(row_sums, 1e-12), 1.0 / max(1, len(classes)))

    pred_indices = np.argmax(probs, axis=1)
    confidences = probs[np.arange(n_samples), pred_indices]
    correct = np.array(
        [1.0 if classes[int(pred_indices[i])] == str(y_true[i]) else 0.0 for i in range(n_samples)],
        dtype=np.float64,
    )

    one_hot = np.zeros_like(probs)
    for i, label in enumerate(y_true):
        idx = class_to_idx.get(str(label))
        if idx is not None:
            one_hot[i, idx] = 1.0
    brier = float(np.mean(np.sum((probs - one_hot) ** 2, axis=1)))

    edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    mce = 0.0
    bins_out: list[dict[str, Any]] = []
    for b in range(n_bins):
        lo = float(edges[b])
        hi = float(edges[b + 1])
        if b == n_bins - 1:
            mask = (confidences >= lo) & (confidences <= hi)
        else:
            mask = (confidences >= lo) & (confidences < hi)
        cnt = int(np.sum(mask))
        if cnt == 0:
            continue
        avg_conf = float(np.mean(confidences[mask]))
        emp_acc = float(np.mean(correct[mask]))
        gap = abs(emp_acc - avg_conf)
        ece += (cnt / n_samples) * gap
        mce = max(mce, gap)
        bins_out.append(
            {
                "bin_lower": round(lo, 3),
                "bin_upper": round(hi, 3),
                "count": cnt,
                "avg_confidence": round(avg_conf, 4),
                "empirical_accuracy": round(emp_acc, 4),
                "calibration_gap": round(gap, 4),
            }
        )

    sample_size_sufficient = n_samples >= min_recommended_samples
    if not is_calibrated:
        assessment_status = "uncalibrated_score"
        note = (
            "Raw uncalibrated model confidence scores; do not interpret as calibrated probabilities."
        )
    elif not sample_size_sufficient:
        assessment_status = "insufficient_sample_size"
        note = (
            f"Calibrated classifier evaluated on only {n_samples} (< {min_recommended_samples}) "
            "samples; ECE/MCE estimates have high variance and cannot establish reliable calibration."
        )
    else:
        assessment_status = "calibrated_cross_validated"
        note = "Probabilities produced via cross-validated calibration (CalibratedClassifierCV)."

    return {
        "empirically_calibrated": is_calibrated,
        "probability_source": probability_source,
        "sample_count": int(n_samples),
        "min_recommended_samples": min_recommended_samples,
        "sample_size_sufficient": sample_size_sufficient,
        "assessment_status": assessment_status,
        "note": note,
        "expected_calibration_error": round(ece, 4),
        "max_calibration_error": round(mce, 4),
        "brier_score": round(brier, 4),
        "num_bins": n_bins,
        "reliability_bins": bins_out,
    }


def evaluate_classifier_predictions(
    *,
    classes: list[str],
    y_true: np.ndarray | list[str],
    probs_matrix: np.ndarray,
    latencies_ms: list[float],
    min_confidence: float,
    min_margin: float,
    ood_probs_matrix: np.ndarray | None = None,
    is_calibrated: bool = False,
    probability_source: str = "uncalibrated_model_score",
) -> dict[str, Any]:
    """Compute classification, rejection, false-accept/reject, latency & calibration metrics.

    Handles edge cases consistently: empty inputs raise ``ValueError``, total
    rejection sets ``gated_accuracy=None``, undefined precision/recall surface via
    ``precision_defined`` / ``recall_defined``, and unknown ground-truth labels
    are evaluated under unknown/OOV rejection rather than distorting in-vocab recall.
    """
    if not classes:
        raise ValueError("classes list cannot be empty.")
    y_true_list = [str(y) for y in y_true]
    n_total = len(y_true_list)
    if n_total == 0:
        raise ValueError("Cannot evaluate empty predictions / test set.")

    probs = np.asarray(probs_matrix, dtype=np.float64)
    if probs.ndim != 2 or probs.shape != (n_total, len(classes)):
        raise ValueError(
            f"probs_matrix shape {probs.shape} does not match expected ({n_total}, {len(classes)})."
        )

    class_set = set(classes)
    in_vocab_indices = [
        i for i, lbl in enumerate(y_true_list) if lbl in class_set and lbl not in NEGATIVE_TRUTH_LABELS
    ]
    unknown_truth_indices = [i for i in range(n_total) if i not in set(in_vocab_indices)]

    y_raw_pred = [classes[int(i)] for i in np.argmax(probs, axis=1)]
    y_pred_gated: list[str] = []
    accepted_flags: list[bool] = []
    rejection_reasons = {"low_confidence": 0, "low_margin": 0}

    for idx, p_vec in enumerate(probs):
        order = np.argsort(p_vec)[::-1]
        top_p = float(p_vec[order[0]])
        sec_p = float(p_vec[order[1]]) if len(order) > 1 else 0.0
        margin = top_p - sec_p
        if top_p < min_confidence:
            accepted_flags.append(False)
            y_pred_gated.append("__rejected__")
            if idx in in_vocab_indices:
                rejection_reasons["low_confidence"] += 1
        elif margin < min_margin:
            accepted_flags.append(False)
            y_pred_gated.append("__rejected__")
            if idx in in_vocab_indices:
                rejection_reasons["low_margin"] += 1
        else:
            accepted_flags.append(True)
            y_pred_gated.append(y_raw_pred[idx])

    n_in_vocab = len(in_vocab_indices)
    in_vocab_y = [y_true_list[i] for i in in_vocab_indices]
    in_vocab_raw_pred = [y_raw_pred[i] for i in in_vocab_indices]
    in_vocab_accepted = [i for i in in_vocab_indices if accepted_flags[i]]
    in_vocab_rejected = [i for i in in_vocab_indices if not accepted_flags[i]]

    if n_in_vocab > 0:
        raw_acc: float | None = round(float(accuracy_score(in_vocab_y, in_vocab_raw_pred)), 4)
        accepted_correct = sum(1 for i in in_vocab_accepted if y_raw_pred[i] == y_true_list[i])
        wrong_accepted = len(in_vocab_accepted) - accepted_correct
        gated_acc: float | None = (
            round(accepted_correct / len(in_vocab_accepted), 4) if in_vocab_accepted else None
        )
        coverage: float | None = round(len(in_vocab_accepted) / n_in_vocab, 4)
        rej_rate: float | None = round(len(in_vocab_rejected) / n_in_vocab, 4)

        p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(
            in_vocab_y, in_vocab_raw_pred, labels=classes, average=None, zero_division=0
        )
        macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(
            in_vocab_y, in_vocab_raw_pred, labels=classes, average="macro", zero_division=0
        )
        _, _, weighted_f1, _ = precision_recall_fscore_support(
            in_vocab_y, in_vocab_raw_pred, labels=classes, average="weighted", zero_division=0
        )
        cm_raw = confusion_matrix(in_vocab_y, in_vocab_raw_pred, labels=classes)
    else:
        raw_acc = None
        wrong_accepted = 0
        gated_acc = None
        coverage = None
        rej_rate = None
        p_cls = np.zeros(len(classes))
        r_cls = np.zeros(len(classes))
        f1_cls = np.zeros(len(classes))
        sup_cls = np.zeros(len(classes), dtype=int)
        macro_p = 0.0
        macro_r = 0.0
        macro_f1 = 0.0
        weighted_f1 = 0.0
        cm_raw = np.zeros((len(classes), len(classes)), dtype=int)

    per_class: dict[str, dict[str, Any]] = {}
    for idx, lbl in enumerate(classes):
        cls_indices = [i for i in in_vocab_indices if y_true_list[i] == lbl]
        cls_rejected = sum(1 for i in cls_indices if not accepted_flags[i])
        predicted_cnt = sum(1 for p in in_vocab_raw_pred if p == lbl)
        support_cnt = int(sup_cls[idx])
        per_class[lbl] = {
            "precision": round(float(p_cls[idx]), 4),
            "recall": round(float(r_cls[idx]), 4),
            "f1": round(float(f1_cls[idx]), 4),
            "support": support_cnt,
            "precision_defined": predicted_cnt > 0,
            "recall_defined": support_cnt > 0,
            "answered": len(cls_indices) - cls_rejected,
            "rejected": cls_rejected,
            "false_rejection_rate": (
                round(cls_rejected / len(cls_indices), 4) if cls_indices else None
            ),
        }

    cols_gated = classes + ["__rejected__"]
    rows_gated = list(classes) + (["__unknown__"] if unknown_truth_indices else [])
    gated_col_idx = {lbl: idx for idx, lbl in enumerate(cols_gated)}
    row_idx = {lbl: idx for idx, lbl in enumerate(rows_gated)}
    cm_gated = [[0 for _ in cols_gated] for _ in rows_gated]
    for i, truth_lbl in enumerate(y_true_list):
        r_key = truth_lbl if truth_lbl in class_set else "__unknown__"
        ti = row_idx[r_key]
        ci = gated_col_idx.get(y_pred_gated[i], gated_col_idx["__rejected__"])
        cm_gated[ti][ci] += 1

    # Unknown / OOV acceptance evaluation across BOTH unknown y_true rows and explicit ood_probs_matrix
    unknown_truth_accepted = sum(1 for i in unknown_truth_indices if accepted_flags[i])
    ood_accepted = 0
    ood_total = 0
    if ood_probs_matrix is not None and len(ood_probs_matrix) > 0:
        ood_probs = np.asarray(ood_probs_matrix, dtype=np.float64)
        ood_total = len(ood_probs)
        for p_vec in ood_probs:
            order = np.argsort(p_vec)[::-1]
            top_p = float(p_vec[order[0]])
            sec_p = float(p_vec[order[1]]) if len(order) > 1 else 0.0
            if top_p >= min_confidence and (top_p - sec_p) >= min_margin:
                ood_accepted += 1

    calibration = compute_calibration_metrics(
        probs[in_vocab_indices] if n_in_vocab > 0 else np.empty((0, len(classes))),
        in_vocab_y,
        classes,
        is_calibrated=is_calibrated,
        probability_source=probability_source,
    )

    lat_arr = np.asarray(latencies_ms, dtype=np.float64) if latencies_ms else np.array([0.0])

    return {
        "test_samples": int(n_total),
        "in_vocab_samples": int(n_in_vocab),
        "unknown_truth_samples": int(len(unknown_truth_indices)),
        "accuracy": raw_acc,
        "gated_accuracy": gated_acc,
        "coverage": coverage,
        "unknown_rejection_rate": rej_rate,
        "macro_precision": round(float(macro_p), 4) if n_in_vocab else None,
        "macro_recall": round(float(macro_r), 4) if n_in_vocab else None,
        "macro_f1": round(float(macro_f1), 4) if n_in_vocab else None,
        "weighted_f1": round(float(weighted_f1), 4) if n_in_vocab else None,
        "false_acceptance_analysis": {
            "in_vocab_false_acceptance_count": wrong_accepted,
            "in_vocab_false_acceptance_rate": (
                round(wrong_accepted / n_in_vocab, 4) if n_in_vocab else None
            ),
            "unknown_truth_count": len(unknown_truth_indices),
            "unknown_truth_false_acceptance_count": unknown_truth_accepted,
            "unknown_truth_false_acceptance_rate": (
                round(unknown_truth_accepted / len(unknown_truth_indices), 4)
                if unknown_truth_indices
                else None
            ),
            "ood_sample_count": ood_total,
            "ood_false_acceptance_count": ood_accepted,
            "ood_false_acceptance_rate": (
                round(ood_accepted / ood_total, 4) if ood_total else 0.0
            ),
        },
        "false_rejection_analysis": {
            "in_vocab_false_rejection_count": len(in_vocab_rejected),
            "in_vocab_false_rejection_rate": (
                round(len(in_vocab_rejected) / n_in_vocab, 4) if n_in_vocab else None
            ),
            "reasons": rejection_reasons,
        },
        "ood_false_acceptance_rate": round(ood_accepted / max(1, ood_total), 4),
        "per_class": per_class,
        "confidence_calibration": calibration,
        "mean_latency_ms": round(float(np.mean(lat_arr)), 3),
        "median_latency_ms": round(float(np.median(lat_arr)), 3),
        "p95_latency_ms": round(float(np.percentile(lat_arr, 95)), 3),
        "confusion_matrix": {"labels": classes, "matrix": cm_raw.tolist()},
        "gated_confusion_matrix": {
            "rows_truth": rows_gated,
            "cols_pred": cols_gated,
            "matrix": cm_gated,
        },
    }
