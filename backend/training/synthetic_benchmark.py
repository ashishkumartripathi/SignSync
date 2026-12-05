"""Deterministic multi-participant synthetic dataset & reproducible evaluation runner.

Strictly marks all generated artifacts and metrics as ``synthetic`` so they can
never be misrepresented as human webcam accuracy.
"""

from __future__ import annotations

import json
import math
import shutil
from pathlib import Path
from typing import Any

import numpy as np

from app.config import Settings
from app.dataset.annotations import AnnotationLedger
from app.dataset.sessions import RecordingSessionManager
from app.dataset.store import DatasetStore
from app.dataset.versioning import DatasetVersionManager
from app.model_registry import ModelRegistry
from app.vision.hand_detector import HandObservation
from app.vision.landmark_classifier import LandmarkCoreClassifier
from app.vision.landmark_features import extract_landmark_features
from training.evaluate_landmarks import compute_landmark_metrics
from training.train_landmark import train_landmark_model

SYNTHETIC_POSE_SPECS: list[tuple[str, dict[str, Any]]] = [
    ("open_palm", {"extended": {"thumb": True, "index": True, "middle": True, "ring": True, "pinky": True}, "spread": 0.08}),
    ("closed_fist", {"extended": {"thumb": False, "index": False, "middle": False, "ring": False, "pinky": False}}),
    ("thumbs_up", {"extended": {"thumb": True, "index": False, "middle": False, "ring": False, "pinky": False}, "thumb_up": True}),
    ("thumbs_down", {"extended": {"thumb": True, "index": False, "middle": False, "ring": False, "pinky": False}, "thumb_down": True}),
    ("ok_sign", {"extended": {"thumb": False, "index": False, "middle": True, "ring": True, "pinky": True}, "pinch_thumb_index": True}),
    ("peace_sign", {"extended": {"thumb": False, "index": True, "middle": True, "ring": False, "pinky": False}, "spread": 0.07}),
    ("pointing_index", {"extended": {"thumb": False, "index": True, "middle": False, "ring": False, "pinky": False}}),
    ("three_fingers", {"extended": {"thumb": False, "index": True, "middle": True, "ring": True, "pinky": False}}),
    ("four_fingers", {"extended": {"thumb": False, "index": True, "middle": True, "ring": True, "pinky": True}}),
    ("i_love_you", {"extended": {"thumb": True, "index": True, "middle": False, "ring": False, "pinky": True}}),
    ("call_me", {"extended": {"thumb": True, "index": False, "middle": False, "ring": False, "pinky": True}}),
    ("l_sign", {"extended": {"thumb": True, "index": True, "middle": False, "ring": False, "pinky": False}}),
]


def _synth_landmarks(
    *,
    extended: dict[str, bool],
    thumb_up: bool = False,
    thumb_down: bool = False,
    pinch_thumb_index: bool = False,
    spread: float = 0.08,
    angle_deg: float = 0.0,
    scale: float = 1.0,
    offset: tuple[float, float] = (0.5, 0.72),
    mirror_x: bool = False,
    rng: np.random.Generator | None = None,
    jitter_std: float = 0.008,
) -> np.ndarray:
    pts = np.zeros((21, 3), dtype=np.float32)
    mcp_x = {"index": -0.055, "middle": -0.015, "ring": 0.025, "pinky": 0.065}
    mcp_y = {"index": -0.17, "middle": -0.18, "ring": -0.17, "pinky": -0.155}
    lengths = {"index": 0.055, "middle": 0.062, "ring": 0.057, "pinky": 0.046}
    indices = {
        "index": (5, 6, 7, 8),
        "middle": (9, 10, 11, 12),
        "ring": (13, 14, 15, 16),
        "pinky": (17, 18, 19, 20),
    }
    for idx_pos, name in enumerate(["index", "middle", "ring", "pinky"]):
        mcp, pip, dip, tip = indices[name]
        bx, by = mcp_x[name], mcp_y[name]
        seg = lengths[name]
        pts[mcp] = [bx, by, 0.0]
        fan = (idx_pos - 1.5) * spread
        if extended.get(name, False):
            pts[pip] = [bx + fan * 0.35, by - seg, 0.0]
            pts[dip] = [bx + fan * 0.70, by - seg * 1.85, 0.0]
            pts[tip] = [bx + fan * 1.05, by - seg * 2.65, 0.0]
        else:
            pts[pip] = [bx, by - seg * 0.55, -0.02]
            pts[dip] = [bx, by + seg * 0.15, -0.04]
            pts[tip] = [bx, by + seg * 0.65, -0.03]

    pts[1] = [-0.045, -0.045, 0.0]
    pts[2] = [-0.08, -0.095, 0.0]
    if pinch_thumb_index:
        pts[6] = [-0.065, -0.21, -0.01]
        pts[7] = [-0.075, -0.18, -0.02]
        pts[8] = [-0.085, -0.15, -0.02]
        pts[3] = [-0.09, -0.125, -0.01]
        pts[4] = [-0.086, -0.148, -0.02]
    elif thumb_up:
        pts[2] = [-0.06, -0.13, 0.0]
        pts[3] = [-0.06, -0.21, 0.0]
        pts[4] = [-0.06, -0.29, 0.0]
    elif thumb_down:
        pts[1] = [-0.04, 0.04, 0.0]
        pts[2] = [-0.06, 0.11, 0.0]
        pts[3] = [-0.06, 0.19, 0.0]
        pts[4] = [-0.06, 0.27, 0.0]
    elif extended.get("thumb", False):
        pts[3] = [-0.135, -0.13, 0.0]
        pts[4] = [-0.185, -0.165, 0.0]
    else:
        pts[3] = [-0.03, -0.11, -0.02]
        pts[4] = [0.02, -0.12, -0.03]

    if rng is not None and jitter_std > 0.0:
        pts[1:] += rng.normal(0.0, jitter_std, size=(20, 3)).astype(np.float32)

    if mirror_x:
        pts[:, 0] = -pts[:, 0]

    rad = math.radians(angle_deg)
    c, s = math.cos(rad), math.sin(rad)
    rot_xy = np.stack([pts[:, 0] * c - pts[:, 1] * s, pts[:, 0] * s + pts[:, 1] * c], axis=1)
    pts[:, :2] = rot_xy * scale
    pts[:, 2] *= scale
    pts[:, 0] += offset[0]
    pts[:, 1] += offset[1]
    return np.clip(pts, 0.04, 0.96).astype(np.float32)


class _ProgrammableDetector:
    """In-memory deterministic HandDetector test/benchmark stand-in keyed by queued landmarks."""

    def __init__(self) -> None:
        self.next_pts: np.ndarray | None = None
        self.next_handedness: str = "Right"

    def detect(self, rgb: np.ndarray) -> HandObservation:
        assert self.next_pts is not None
        h, w = rgb.shape[:2]
        pts = self.next_pts.copy()
        px = np.stack([pts[:, 0] * w, pts[:, 1] * h], axis=1).astype(np.float32)
        return HandObservation(
            present=True,
            hand_count=1,
            landmarks=pts,
            landmarks_px=px,
            handedness=self.next_handedness,
            score=0.98,
            bbox_px=(8, 8, w - 8, h - 8),
            too_small=False,
        )


def run_synthetic_benchmark(
    work_dir: Path,
    *,
    source_models_dir: Path | None = None,
    seed: int = 42,
    num_participants: int = 6,
    samples_per_class_per_participant: int = 2,
    dataset_id: str = "synthetic_12class_v1",
) -> dict[str, Any]:
    """Run an end-to-end reproducible synthetic dataset, versioning, training, and evaluation pipeline."""
    src_models = source_models_dir or (Path(__file__).resolve().parent.parent / "models")
    models_dir = work_dir / "models"
    if not models_dir.exists():
        shutil.copytree(src_models, models_dir)
    data_dir = work_dir / "data"

    cfg = Settings(
        model_dir=models_dir,
        data_dir=data_dir,
        enable_data_capture=True,
        operator_token="synthetic-benchmark-token",
        dataset_retention_days=30,
        static_dir=None,
    )
    det = _ProgrammableDetector()
    store = DatasetStore(cfg, det)  # type: ignore[arg-type]
    sessions = RecordingSessionManager(data_dir, consent=store.consent)
    annotations = AnnotationLedger(data_dir)
    versions = DatasetVersionManager(data_dir)
    registry = ModelRegistry(models_dir).load()

    rng = np.random.default_rng(seed)
    participants = [f"syn_p{i + 1:02d}" for i in range(num_participants)]
    sample_index: list[dict[str, Any]] = []

    for p_idx, part_id in enumerate(participants):
        sess = sessions.create_session(
            dataset_id=dataset_id,
            participant_id=part_id,
            target_label="multi_class",
            purpose="landmark_training",
            source_mode="synthetic",
            camera_metadata={
                "device_profile": "synthetic_generator",
                "lighting": "nominal" if p_idx % 2 == 0 else "dim",
                "background": "uniform",
                "distance_tag": "medium",
                "width": 128,
                "height": 128,
                "nominal_fps": 30,
            },
        )
        sessions.transition_session(sess["session_id"], new_status="active", note="synthetic_run")

        for cls_idx, (label, spec) in enumerate(SYNTHETIC_POSE_SPECS):
            for rep in range(samples_per_class_per_participant):
                handedness = "Left" if (p_idx + rep) % 2 == 1 else "Right"
                pts = _synth_landmarks(
                    **spec,
                    angle_deg=float(rng.uniform(-14.0, 14.0)),
                    scale=float(rng.uniform(0.84, 1.14)),
                    offset=(0.5 + float(rng.uniform(-0.04, 0.04)), 0.72),
                    mirror_x=(handedness == "Left"),
                    rng=rng,
                    jitter_std=0.011 + 0.002 * ((p_idx + rep) % 3),
                )
                det.next_pts = pts
                det.next_handedness = handedness
                rgb = np.full(
                    (128, 128, 3),
                    ((p_idx * 31 + cls_idx * 17 + rep * 13) % 220 + 20, 90, 140),
                    dtype=np.uint8,
                )
                saved = store.add_sample(
                    dataset_id=dataset_id,
                    label=label,
                    rgb=rgb,
                    consent_granted=True,
                    subject_id=part_id,
                    session_id=sess["session_id"],
                    allow_duplicates=False,
                    lighting="nominal" if p_idx % 2 == 0 else "dim",
                    background="uniform",
                    distance_tag="medium",
                    data_source="synthetic",
                )
                sessions.record_capture_outcome(
                    sess["session_id"],
                    accepted=True,
                    sample_id=saved["sample_id"],
                    hand_score=0.98,
                )
                # Dual synthetic annotator records (adjudicate first sample to verify history path)
                a1 = annotations.add_annotation(
                    dataset_id=dataset_id,
                    sample_id=saved["sample_id"],
                    annotator_id="rev_syn_1",
                    assigned_label=label,
                    truth_source="synthetic_generator",
                )
                if p_idx == 0 and cls_idx == 0 and rep == 0:
                    a2 = annotations.add_annotation(
                        dataset_id=dataset_id,
                        sample_id=saved["sample_id"],
                        annotator_id="rev_syn_2",
                        assigned_label="four_fingers",
                        truth_source="human_annotator",
                        notes="intentional disagreement test fixture",
                    )
                    annotations.add_annotation(
                        dataset_id=dataset_id,
                        sample_id=saved["sample_id"],
                        annotator_id="adj_syn_lead",
                        assigned_label=label,
                        truth_source="adjudicator",
                        adjudicated_from_ids=[a1["annotation_id"], a2["annotation_id"]],
                        notes="adjudicated back to ground truth pose",
                    )
                sample_index.append({"sample_id": saved["sample_id"], "label": label, "pts": pts, "handedness": handedness})

        sessions.transition_session(sess["session_id"], new_status="completed", note="finished")

    version = versions.publish_version(
        store=store,
        dataset_id=dataset_id,
        data_source="synthetic",
        require_annotations=True,
        split_seed=seed,
        near_duplicate_threshold=0.015,
        require_full_class_coverage=True,
    )
    verify = versions.verify_version(
        dataset_id, version["dataset_version_id"], store=store, verify_disk_files=True
    )
    assert verify["verified"] is True

    # Train landmark ML on immutable snapshot (auto_promote=False always!)
    trained = train_landmark_model(
        settings=cfg,
        store=store,
        registry=registry,
        dataset_id=dataset_id,
        version_id=version["dataset_version_id"],
        min_test_f1=0.60,
        auto_promote=False,
        seed=seed,
    )

    # Evaluate deterministic landmark_core on the exact same held-out test split
    test_sample_ids = {s["sample_id"] for s in version["samples"] if s["split"] == "test"}
    raw_by_id = {r["sample_id"]: r for r in store.load_feature_records(dataset_id)}
    by_id_pts = {x["sample_id"]: x for x in sample_index}
    core_clf = LandmarkCoreClassifier()
    core_eval_records: list[dict[str, Any]] = []
    import time

    for sid in sorted(test_sample_ids):
        rec = raw_by_id[sid]
        item = by_id_pts[sid]
        t0 = time.perf_counter()
        feats = extract_landmark_features(item["pts"], handedness=item["handedness"], aspect_ratio=1.0)
        out = core_clf.predict(feats)
        classify_ms = (time.perf_counter() - t0) * 1000.0
        core_eval_records.append(
            {
                "sample_id": sid,
                "truth": rec["label"],
                "pred": None if out.rejected else out.gesture_id,
                "status": "unknown" if out.rejected else "recognized",
                "confidence": float(out.confidence),
                "detect_ms": 0.0,
                "classify_ms": classify_ms,
                "total_ms": classify_ms,
                "subject_id": rec["subject_id"],
                "session_id": rec["session_id"],
                "handedness": rec["handedness"],
                "lighting": rec.get("lighting"),
                "background": rec.get("background"),
                "distance_tag": rec.get("distance_tag"),
            }
        )

    core_metrics = compute_landmark_metrics(
        core_eval_records,
        evaluation_type="synthetic_benchmark",
    )

    return {
        "report_type": "synthetic_benchmark_non_human",
        "human_evaluation_conducted": False,
        "disclaimer": (
            "Synthetic benchmark over geometrically perturbed 21-point poses. "
            "Must NOT be cited as real-world human recognition accuracy."
        ),
        "dataset_id": dataset_id,
        "dataset_version_id": version["dataset_version_id"],
        "split_version_id": version["split_version_id"],
        "manifest_sha256": version["manifest_sha256"],
        "verification": verify,
        "split_validation": version["split_validation"],
        "landmark_ml_run": {
            "model_id": trained["model"]["id"],
            "validated": trained["validated"],
            "auto_promoted": trained["auto_promoted"],
            "metrics": trained["metrics"],
            "provenance": trained["provenance"],
        },
        "landmark_core_test_split": core_metrics,
    }


def main() -> None:
    import tempfile

    out_path = Path(__file__).resolve().parent.parent.parent / "docs" / "eval_smoke" / "synthetic_track4_report.json"
    with tempfile.TemporaryDirectory() as td:
        report = run_synthetic_benchmark(Path(td))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({"written": str(out_path), "ml_macro_f1": report["landmark_ml_run"]["metrics"]["macro_f1"], "core_macro_f1": report["landmark_core_test_split"]["metrics"]["macroF1"]}, indent=2))


if __name__ == "__main__":
    main()
