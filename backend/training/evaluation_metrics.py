"""Reusable evaluation metrics, false-accept/reject breakdown, and confidence calibration."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support


def compute_calibration_metrics(
    probs_matrix: np.ndarray,
    y_true: list[str] | np.ndarray,
    classes: list[str],
    *,
    n_bins: int = 10,
    is_calibrated: bool = False,
    probability_source: str = "uncalibrated_model_score",
) -> dict[str, Any]:
    """Compute ECE, MCE, multiclass Brier score, and reliability diagram bins.

    Explicitly separates raw model confidence scores from empirically calibrated
    probabilities via ``is_calibrated`` and ``probability_source``.
    """
    n_samples = len(y_true)
    if n_samples == 0 or len(probs_matrix) == 0:
        return {
            "empirically_calibrated": is_calibrated,
            "probability_source": probability_source,
            "note": (
                "Probabilities produced via cross-validated Platt/isotonic scaling."
                if is_calibrated
                else "Raw uncalibrated model confidence scores; do not interpret as calibrated probabilities."
            ),
            "expected_calibration_error": None,
            "max_calibration_error": None,
            "brier_score": None,
            "num_bins": n_bins,
            "reliability_bins": [],
        }

    class_to_idx = {c: idx for idx, c in enumerate(classes)}
    probs = np.asarray(probs_matrix, dtype=np.float64)
    row_sums = probs.sum(axis=1, keepdims=True)
    probs = np.where(row_sums > 0.0, probs / np.maximum(row_sums, 1e-12), 1.0 / max(1, len(classes)))

    pred_indices = np.argmax(probs, axis=1)
    confidences = probs[np.arange(n_samples), pred_indices]
    correct = np.array(
        [1.0 if classes[int(pred_indices[i])] == str(y_true[i]) else 0.0 for i in range(n_samples)],
        dtype=np.float64,
    )

    # Multiclass Brier score: mean over samples of sum_k (p_ik - y_ik)^2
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

    return {
        "empirically_calibrated": is_calibrated,
        "probability_source": probability_source,
        "note": (
            "Probabilities produced via cross-validated calibration (CalibratedClassifierCV)."
            if is_calibrated
            else "Raw uncalibrated model confidence scores; do not interpret as calibrated probabilities."
        ),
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
    """Compute complete classification, rejection, false-accept/reject, latency & calibration report."""
    y_true_list = [str(y) for y in y_true]
    probs = np.asarray(probs_matrix, dtype=np.float64)
    n_samples = len(y_true_list)
    if n_samples == 0:
        raise ValueError("Cannot evaluate empty test set.")

    y_raw_pred = [classes[int(i)] for i in np.argmax(probs, axis=1)]

    accepted_indices: list[int] = []
    rejected_indices: list[int] = []
    rejection_reasons = {"low_confidence": 0, "low_margin": 0}
    y_pred_gated: list[str] = []

    for idx, p_vec in enumerate(probs):
        order = np.argsort(p_vec)[::-1]
        top_p = float(p_vec[order[0]])
        sec_p = float(p_vec[order[1]]) if len(order) > 1 else 0.0
        margin = top_p - sec_p
        if top_p < min_confidence:
            rejected_indices.append(idx)
            rejection_reasons["low_confidence"] += 1
            y_pred_gated.append("__rejected__")
        elif margin < min_margin:
            rejected_indices.append(idx)
            rejection_reasons["low_margin"] += 1
            y_pred_gated.append("__rejected__")
        else:
            accepted_indices.append(idx)
            y_pred_gated.append(y_raw_pred[idx])

    raw_acc = float(accuracy_score(y_true_list, y_raw_pred))
    accepted_correct = sum(
        1 for i in accepted_indices if y_raw_pred[i] == y_true_list[i]
    )
    wrong_accepted = len(accepted_indices) - accepted_correct

    p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(
        y_true_list, y_raw_pred, labels=classes, average=None, zero_division=0
    )
    macro_p, macro_r, macro_f1, _ = precision_recall_fscore_support(
        y_true_list, y_raw_pred, labels=classes, average="macro", zero_division=0
    )
    _, _, weighted_f1, _ = precision_recall_fscore_support(
        y_true_list, y_raw_pred, labels=classes, average="weighted", zero_division=0
    )

    per_class: dict[str, dict[str, Any]] = {}
    for idx, lbl in enumerate(classes):
        cls_indices = [i for i, y in enumerate(y_true_list) if y == lbl]
        cls_rejected = sum(1 for i in cls_indices if y_pred_gated[i] == "__rejected__")
        per_class[lbl] = {
            "precision": round(float(p_cls[idx]), 4),
            "recall": round(float(r_cls[idx]), 4),
            "f1": round(float(f1_cls[idx]), 4),
            "support": int(sup_cls[idx]),
            "answered": len(cls_indices) - cls_rejected,
            "rejected": cls_rejected,
            "false_rejection_rate": (
                round(cls_rejected / len(cls_indices), 4) if cls_indices else 0.0
            ),
        }

    cm_raw = confusion_matrix(y_true_list, y_raw_pred, labels=classes)
    cols_gated = classes + ["__rejected__"]
    gated_col_idx = {lbl: idx for idx, lbl in enumerate(cols_gated)}
    row_idx = {lbl: idx for idx, lbl in enumerate(classes)}
    cm_gated = [[0 for _ in cols_gated] for _ in classes]
    for truth_lbl, pred_lbl in zip(y_true_list, y_pred_gated):
        ti = row_idx.get(truth_lbl)
        ci = gated_col_idx.get(pred_lbl, gated_col_idx["__rejected__"])
        if ti is not None:
            cm_gated[ti][ci] += 1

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
        probs,
        y_true_list,
        classes,
        is_calibrated=is_calibrated,
        probability_source=probability_source,
    )

    lat_arr = np.asarray(latencies_ms, dtype=np.float64) if latencies_ms else np.array([0.0])

    return {
        "test_samples": int(n_samples),
        "accuracy": round(raw_acc, 4),
        "gated_accuracy": round(accepted_correct / max(1, len(accepted_indices)), 4)
        if accepted_indices
        else 0.0,
        "coverage": round(len(accepted_indices) / n_samples, 4),
        "unknown_rejection_rate": round(len(rejected_indices) / n_samples, 4),
        "macro_precision": round(float(macro_p), 4),
        "macro_recall": round(float(macro_r), 4),
        "macro_f1": round(float(macro_f1), 4),
        "weighted_f1": round(float(weighted_f1), 4),
        "false_acceptance_analysis": {
            "in_vocab_false_acceptance_count": wrong_accepted,
            "in_vocab_false_acceptance_rate": round(wrong_accepted / n_samples, 4),
            "ood_sample_count": ood_total,
            "ood_false_acceptance_count": ood_accepted,
            "ood_false_acceptance_rate": (
                round(ood_accepted / ood_total, 4) if ood_total else 0.0
            ),
        },
        "false_rejection_analysis": {
            "in_vocab_false_rejection_count": len(rejected_indices),
            "in_vocab_false_rejection_rate": round(len(rejected_indices) / n_samples, 4),
            "reasons": rejection_reasons,
        },
        "ood_false_acceptance_rate": round(ood_accepted / max(1, ood_total), 4),
        "per_class": per_class,
        "confidence_calibration": calibration,
        "mean_latency_ms": round(float(np.mean(lat_arr)), 3),
        "median_latency_ms": round(float(np.median(lat_arr)), 3),
        "p95_latency_ms": round(float(np.percentile(lat_arr, 95)), 3),
        "confusion_matrix": {"labels": classes, "matrix": cm_raw.tolist()},
        "gated_confusion_matrix": {"rows_truth": classes, "cols_pred": cols_gated, "matrix": cm_gated},
    }
