"""Human ground-truth annotation ledger with append-only revision history & adjudication."""

from __future__ import annotations

import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ..vocabulary import CORE_LANDMARK_MAP
from .file_lock import append_fsync_line, atomic_fsync_write, ensure_not_symlink, interprocess_file_lock
from .store import DatasetError, validate_safe_identifier

EXTENDED_ANNOTATION_LABELS = frozenset({"__unknown__", "__negative__", "__unclassifiable__"})
ALLOWED_ANNOTATION_STATES = frozenset({"labeled", "uncertain", "unclassifiable"})
ALLOWED_TRUTH_SOURCES = frozenset({"human_annotator", "adjudicator", "synthetic_generator"})


class AnnotationError(ValueError):
    """Raised on invalid annotation labels, reviewer IDs, or model-as-truth violations."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def validate_annotation_label(
    label: str | None,
    state: str,
    *,
    allowed_labels: frozenset[str] | set[str] | None = None,
) -> str | None:
    if state in ("uncertain", "unclassifiable"):
        if label is None:
            return None
    if not isinstance(label, str) or not label.strip():
        raise AnnotationError(
            "invalid_annotation_label",
            "assigned_label is required when annotation_state='labeled'.",
            400,
        )
    valid_vocab = (
        set(allowed_labels)
        if allowed_labels is not None
        else (set(CORE_LANDMARK_MAP.keys()) | set(EXTENDED_ANNOTATION_LABELS))
    )
    if label not in valid_vocab:
        raise AnnotationError(
            "invalid_annotation_label",
            (
                f"Label {label!r} is outside the defined SignSync vocabulary. "
                f"Use one of {sorted(CORE_LANDMARK_MAP.keys())} or {sorted(EXTENDED_ANNOTATION_LABELS)}."
            ),
            400,
        )
    return label


class AnnotationLedger:
    """Append-only annotation log separating human ground truth from model predictions."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = Path(data_dir).resolve()
        self.ann_dir = (self.data_dir / "annotations").resolve()
        self.lock_path = self.ann_dir / "annotations.lock"

    def _ledger_path(self, dataset_id: str) -> Path:
        try:
            safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
        except DatasetError as exc:
            raise AnnotationError(exc.code, exc.message, exc.status_code) from exc
        p = self.ann_dir / f"{safe_ds}_annotations.jsonl"
        try:
            ensure_not_symlink(self.ann_dir)
            ensure_not_symlink(p)
        except ValueError as exc:
            raise AnnotationError("invalid_path", str(exc), 400) from exc
        return p

    def _load_unlocked(self, dataset_id: str) -> list[dict[str, Any]]:
        path = self._ledger_path(dataset_id)
        if not path.exists():
            return []
        out: list[dict[str, Any]] = []
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                stripped = line.strip()
                if stripped:
                    out.append(json.loads(stripped))
        return out

    def add_annotation(
        self,
        *,
        dataset_id: str,
        sample_id: str,
        annotator_id: str,
        assigned_label: str | None,
        annotation_state: str = "labeled",
        truth_source: str = "human_annotator",
        confidence_self_report: float | None = None,
        notes: str = "",
        adjudicated_from_ids: list[str] | None = None,
        allowed_labels: frozenset[str] | set[str] | None = None,
    ) -> dict[str, Any]:
        """Append an immutable annotation revision; never overwrites prior annotations."""
        if truth_source not in ALLOWED_TRUTH_SOURCES:
            raise AnnotationError(
                "invalid_truth_source",
                (
                    f"truth_source={truth_source!r} rejected; model predictions cannot act as "
                    f"ground truth. Allowed: {sorted(ALLOWED_TRUTH_SOURCES)}."
                ),
                400,
            )
        if annotation_state not in ALLOWED_ANNOTATION_STATES:
            raise AnnotationError(
                "invalid_annotation_state",
                f"annotation_state must be one of {sorted(ALLOWED_ANNOTATION_STATES)}.",
                400,
            )
        try:
            safe_ds = validate_safe_identifier(dataset_id, "dataset_id")
            safe_sample = validate_safe_identifier(sample_id, "sample_id")
            safe_annotator = validate_safe_identifier(annotator_id, "annotator_id")
        except DatasetError as exc:
            raise AnnotationError(exc.code, exc.message, exc.status_code) from exc

        clean_label = validate_annotation_label(
            assigned_label, annotation_state, allowed_labels=allowed_labels
        )
        if confidence_self_report is not None and not (0.0 <= float(confidence_self_report) <= 1.0):
            raise AnnotationError(
                "invalid_confidence_report",
                "confidence_self_report must be between 0.0 and 1.0.",
                400,
            )

        with interprocess_file_lock(self.lock_path):
            self.ann_dir.mkdir(parents=True, exist_ok=True)
            path = self._ledger_path(safe_ds)
            existing = [
                r for r in self._load_unlocked(safe_ds) if r.get("sample_id") == safe_sample
            ]
            revision = len(existing) + 1
            entry: dict[str, Any] = {
                "annotation_id": f"ann_{uuid.uuid4().hex[:12]}",
                "annotation_version": revision,
                "dataset_id": safe_ds,
                "sample_id": safe_sample,
                "annotator_id": safe_annotator,
                "truth_source": truth_source,
                "annotation_state": annotation_state,
                "assigned_label": clean_label,
                "confidence_self_report": (
                    round(float(confidence_self_report), 4)
                    if confidence_self_report is not None
                    else None
                ),
                "adjudicated_from_ids": list(adjudicated_from_ids or []),
                "notes": str(notes).strip()[:256],
                "recorded_at": datetime.now(timezone.utc).isoformat(),
            }
            append_fsync_line(path, json.dumps(entry) + "\n")
            return entry

    def get_sample_history(self, dataset_id: str, sample_id: str) -> list[dict[str, Any]]:
        safe_sample = validate_safe_identifier(sample_id, "sample_id")
        with interprocess_file_lock(self.lock_path):
            return [
                r for r in self._load_unlocked(dataset_id) if r.get("sample_id") == safe_sample
            ]

    @staticmethod
    def resolve_sample_events(history: list[dict[str, Any]]) -> dict[str, Any]:
        """Resolve multi-reviewer state, flagging disagreements until adjudicated."""
        if not history:
            return {
                "status": "unannotated",
                "resolved_label": None,
                "latest_version": 0,
                "needs_adjudication": False,
                "annotators": [],
                "distinct_labels": [],
                "truth_source": None,
            }

        annotators = sorted({str(r["annotator_id"]) for r in history})
        # Check if any adjudicator decision follows prior events
        adj_indices = [i for i, r in enumerate(history) if r.get("truth_source") == "adjudicator"]
        if adj_indices:
            latest_adj = history[adj_indices[-1]]
            trailing_human = history[adj_indices[-1] + 1 :]
            if not trailing_human:
                state = latest_adj.get("annotation_state")
                lbl = latest_adj.get("assigned_label")
                if state in ("uncertain", "unclassifiable"):
                    return {
                        "status": f"excluded_{state}",
                        "resolved_label": None,
                        "latest_version": int(latest_adj["annotation_version"]),
                        "needs_adjudication": False,
                        "annotators": annotators,
                        "distinct_labels": [lbl] if lbl else [],
                        "truth_source": "adjudicator",
                    }
                return {
                    "status": "adjudicated",
                    "resolved_label": lbl,
                    "latest_version": int(latest_adj["annotation_version"]),
                    "needs_adjudication": False,
                    "annotators": annotators,
                    "distinct_labels": [lbl] if lbl else [],
                    "truth_source": "adjudicator",
                }

        # Latest decision per annotator determines current inter-annotator agreement
        latest_by_annotator: dict[str, dict[str, Any]] = {}
        for ev in history:
            latest_by_annotator[str(ev["annotator_id"])] = ev

        active_events = list(latest_by_annotator.values())
        latest_ev = history[-1]
        states = {str(e.get("annotation_state")) for e in active_events}
        labels = {e.get("assigned_label") for e in active_events if e.get("assigned_label") is not None}

        if len(active_events) > 1 and (len(states) > 1 or len(labels) > 1):
            return {
                "status": "disputed",
                "resolved_label": None,
                "latest_version": int(latest_ev["annotation_version"]),
                "needs_adjudication": True,
                "annotators": annotators,
                "distinct_labels": sorted(str(x) for x in labels),
                "truth_source": None,
            }

        single_state = next(iter(states))
        if single_state in ("uncertain", "unclassifiable"):
            return {
                "status": f"excluded_{single_state}",
                "resolved_label": None,
                "latest_version": int(latest_ev["annotation_version"]),
                "needs_adjudication": False,
                "annotators": annotators,
                "distinct_labels": sorted(str(x) for x in labels),
                "truth_source": str(latest_ev.get("truth_source")),
            }

        resolved = next(iter(labels)) if len(labels) == 1 else None
        return {
            "status": "agreed" if resolved is not None else "unannotated",
            "resolved_label": resolved,
            "latest_version": int(latest_ev["annotation_version"]),
            "needs_adjudication": False,
            "annotators": annotators,
            "distinct_labels": sorted(str(x) for x in labels),
            "truth_source": str(latest_ev.get("truth_source")),
        }

    def summarize_dataset(self, dataset_id: str) -> dict[str, Any]:
        with interprocess_file_lock(self.lock_path):
            events = self._load_unlocked(dataset_id)

        by_sample: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for ev in events:
            by_sample[str(ev["sample_id"])].append(ev)

        resolutions: dict[str, dict[str, Any]] = {}
        counts: dict[str, int] = defaultdict(int)
        for sid, hist in by_sample.items():
            res = self.resolve_sample_events(hist)
            resolutions[sid] = res
            counts[res["status"]] += 1

        disputed = counts.get("disputed", 0)
        return {
            "dataset_id": dataset_id,
            "total_annotation_events": len(events),
            "annotated_samples": len(resolutions),
            "status_counts": dict(sorted(counts.items())),
            "disputed_count": disputed,
            "resolutions": resolutions,
        }

    def delete_sample_annotations(self, dataset_id: str, sample_ids: set[str]) -> int:
        if not sample_ids:
            return 0
        with interprocess_file_lock(self.lock_path):
            path = self._ledger_path(dataset_id)
            if not path.exists():
                return 0
            events = self._load_unlocked(dataset_id)
            kept = [e for e in events if e.get("sample_id") not in sample_ids]
            removed = len(events) - len(kept)
            if removed:
                atomic_fsync_write(path, "".join(json.dumps(e) + "\n" for e in kept))
            return removed

    @staticmethod
    def _cohens_kappa_pair(
        labels_a: list[str], labels_b: list[str], *, min_shared_samples: int = 5
    ) -> dict[str, Any]:
        n = len(labels_a)
        if n < 2:
            return {
                "shared_samples": n,
                "observed_agreement": None,
                "expected_agreement": None,
                "cohens_kappa": None,
                "sufficient_sample_size": False,
                "status": "insufficient_shared_samples",
            }
        observed = sum(1 for a, b in zip(labels_a, labels_b) if a == b) / n
        cats = sorted(set(labels_a) | set(labels_b))
        expected = sum(
            (labels_a.count(c) / n) * (labels_b.count(c) / n) for c in cats
        )
        if abs(1.0 - expected) < 1e-12:
            return {
                "shared_samples": n,
                "observed_agreement": round(observed, 4),
                "expected_agreement": round(expected, 4),
                "cohens_kappa": None,
                "sufficient_sample_size": n >= min_shared_samples,
                "status": "undefined_degenerate_marginal",
            }
        kappa = (observed - expected) / (1.0 - expected)
        return {
            "shared_samples": n,
            "observed_agreement": round(observed, 4),
            "expected_agreement": round(expected, 4),
            "cohens_kappa": round(float(kappa), 4),
            "sufficient_sample_size": n >= min_shared_samples,
            "status": "ok" if n >= min_shared_samples else "computed_low_sample_warning",
        }

    def compute_inter_annotator_agreement(
        self,
        dataset_id: str,
        *,
        min_shared_samples: int = 5,
    ) -> dict[str, Any]:
        """Compute pairwise Cohen's kappa and Fleiss' kappa across independent human ratings.

        Excludes adjudicator decisions (post-hoc tie-breakers) and synthetic generator
        labels. Never fabricates scores when sample overlap or variance is insufficient.
        """
        with interprocess_file_lock(self.lock_path):
            events = self._load_unlocked(dataset_id)

        human_events = [e for e in events if e.get("truth_source") == "human_annotator"]
        if not human_events:
            return {
                "dataset_id": dataset_id,
                "human_rating_events": 0,
                "independent_raters": [],
                "pairwise_cohens_kappa": {},
                "mean_cohens_kappa": None,
                "cohens_kappa_status": "insufficient_human_ratings",
                "fleiss_kappa": None,
                "fleiss_kappa_status": "insufficient_human_ratings",
                "multi_rated_samples": 0,
            }

        # Latest independent human decision per (sample_id, annotator_id)
        per_sample_rater: dict[str, dict[str, str]] = defaultdict(dict)
        raters_set: set[str] = set()
        for ev in human_events:
            sid = str(ev["sample_id"])
            rid = str(ev["annotator_id"])
            state = str(ev.get("annotation_state") or "labeled")
            token = (
                str(ev["assigned_label"])
                if state == "labeled" and ev.get("assigned_label")
                else f"__{state}__"
            )
            per_sample_rater[sid][rid] = token
            raters_set.add(rid)

        raters = sorted(raters_set)
        pairwise: dict[str, dict[str, Any]] = {}
        valid_kappas: list[float] = []
        reliable_kappas: list[float] = []

        for idx, r1 in enumerate(raters):
            for r2 in raters[idx + 1 :]:
                shared = [
                    (ratings[r1], ratings[r2])
                    for ratings in per_sample_rater.values()
                    if r1 in ratings and r2 in ratings
                ]
                pair_res = self._cohens_kappa_pair(
                    [p[0] for p in shared],
                    [p[1] for p in shared],
                    min_shared_samples=min_shared_samples,
                )
                pairwise[f"{r1}__vs__{r2}"] = pair_res
                if pair_res["cohens_kappa"] is not None:
                    valid_kappas.append(pair_res["cohens_kappa"])
                    if pair_res["sufficient_sample_size"]:
                        reliable_kappas.append(pair_res["cohens_kappa"])

        mean_kappa: float | None = None
        cohens_status = "insufficient_overlapping_pairs"
        if reliable_kappas:
            mean_kappa = round(sum(reliable_kappas) / len(reliable_kappas), 4)
            cohens_status = "ok"
        elif valid_kappas:
            mean_kappa = round(sum(valid_kappas) / len(valid_kappas), 4)
            cohens_status = "computed_low_sample_warning"

        # Fleiss' kappa requires uniform n_raters >= 2 per item across >= 2 items
        multi_items = {
            sid: ratings for sid, ratings in per_sample_rater.items() if len(ratings) >= 2
        }
        fleiss_kappa: float | None = None
        fleiss_status = "insufficient_multi_rater_items"
        if len(multi_items) >= 2:
            rater_counts = {len(r) for r in multi_items.values()}
            if len(rater_counts) != 1:
                fleiss_status = "unequal_rater_counts_across_samples"
            else:
                k_raters = next(iter(rater_counts))
                n_items = len(multi_items)
                cats = sorted(
                    {lbl for r_map in multi_items.values() for lbl in r_map.values()}
                )
                cat_totals: dict[str, int] = defaultdict(int)
                p_items: list[float] = []
                for r_map in multi_items.values():
                    counts_per_cat: dict[str, int] = defaultdict(int)
                    for lbl in r_map.values():
                        counts_per_cat[lbl] += 1
                        cat_totals[lbl] += 1
                    sum_sq = sum(c * c for c in counts_per_cat.values())
                    p_i = (sum_sq - k_raters) / (k_raters * (k_raters - 1))
                    p_items.append(p_i)
                p_bar = sum(p_items) / n_items
                total_assign = n_items * k_raters
                p_e = sum((cat_totals[c] / total_assign) ** 2 for c in cats)
                if abs(1.0 - p_e) < 1e-12:
                    fleiss_status = "undefined_degenerate_marginal"
                else:
                    fleiss_kappa = round(float((p_bar - p_e) / (1.0 - p_e)), 4)
                    fleiss_status = (
                        "ok"
                        if n_items >= min_shared_samples
                        else "computed_low_sample_warning"
                    )

        return {
            "dataset_id": dataset_id,
            "human_rating_events": len(human_events),
            "independent_raters": raters,
            "multi_rated_samples": len(multi_items),
            "pairwise_cohens_kappa": pairwise,
            "mean_cohens_kappa": mean_kappa,
            "cohens_kappa_status": cohens_status,
            "fleiss_kappa": fleiss_kappa,
            "fleiss_kappa_status": fleiss_status,
        }
