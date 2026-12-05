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


def validate_annotation_label(label: str | None, state: str) -> str | None:
    if state in ("uncertain", "unclassifiable"):
        if label is None:
            return None
    if not isinstance(label, str) or not label.strip():
        raise AnnotationError(
            "invalid_annotation_label",
            "assigned_label is required when annotation_state='labeled'.",
            400,
        )
    if label in CORE_LANDMARK_MAP or label in EXTENDED_ANNOTATION_LABELS:
        return label
    # Also permit explicit custom gesture IDs validated cleanly as safe identifiers
    try:
        return validate_safe_identifier(label, "assigned_label")
    except DatasetError as exc:
        raise AnnotationError(exc.code, exc.message, exc.status_code) from exc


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

        clean_label = validate_annotation_label(assigned_label, annotation_state)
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
