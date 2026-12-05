"""Track 4 adversarial dataset, session, annotation, versioning, split & metric tests."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.dataset.annotations import AnnotationError, AnnotationLedger
from app.dataset.sessions import RecordingSessionManager, SessionError
from app.dataset.store import DatasetStore
from app.dataset.versioning import DatasetVersionManager, VersioningError
from app.model_registry import ModelRegistry
from test_privacy_and_security import _isolated_settings, _wire_app
from test_vision import make_hand_landmarks
from training.evaluation_metrics import compute_calibration_metrics, evaluate_classifier_predictions
from training.split_dataset import (
    SplitValidationError,
    split_participant_independent,
    validate_split_integrity,
)
from training.synthetic_benchmark import _ProgrammableDetector, _synth_landmarks, run_synthetic_benchmark
from training.train_landmark import train_landmark_model


def _build_consented_store(
    tmp_path: Path,
    *,
    num_subjects: int = 4,
    classes: tuple[str, ...] = ("open_palm", "closed_fist", "peace_sign"),
    annotate: bool = True,
) -> tuple[Settings, DatasetStore, AnnotationLedger, list[dict]]:
    cfg = _isolated_settings(tmp_path)
    det = _ProgrammableDetector()
    store = DatasetStore(cfg, det)  # type: ignore[arg-type]
    ann = AnnotationLedger(cfg.data_dir)
    rng = np.random.default_rng(123)
    specs = {
        "open_palm": {"extended": {"thumb": True, "index": True, "middle": True, "ring": True, "pinky": True}, "spread": 0.08},
        "closed_fist": {"extended": {"thumb": False, "index": False, "middle": False, "ring": False, "pinky": False}},
        "peace_sign": {"extended": {"thumb": False, "index": True, "middle": True, "ring": False, "pinky": False}, "spread": 0.07},
    }
    saved_items = []
    for s_idx in range(num_subjects):
        subj = f"p_{s_idx + 1:02d}"
        store.consent.grant_consent(subject_id=subj, purpose="landmark_training", dataset_id="ds_t4")
        for c_idx, cls in enumerate(classes):
            det.next_pts = _synth_landmarks(
                **specs[cls],
                angle_deg=float(rng.uniform(-12, 12)),
                scale=float(rng.uniform(0.86, 1.14)),
                rng=rng,
                jitter_std=0.015,
            )
            rgb = np.full(
                (110, 110, 3), (25 + s_idx * 35 + c_idx * 19, 80, 145), dtype=np.uint8
            )
            saved = store.add_sample(
                dataset_id="ds_t4",
                label=cls,
                rgb=rgb,
                consent_granted=True,
                subject_id=subj,
                session_id=f"sess_{s_idx + 1}",
                allow_duplicates=False,
            )
            if annotate:
                ann.add_annotation(
                    dataset_id="ds_t4",
                    sample_id=saved["sample_id"],
                    annotator_id="rev_human_1",
                    assigned_label=cls,
                    truth_source="human_annotator",
                )
            saved_items.append(saved)
    return cfg, store, ann, saved_items


# ---------------------------------------------------------------------------
# 1. Recording Sessions & Consent Binding
# ---------------------------------------------------------------------------


def test_recording_session_lifecycle_enforces_consent_and_synthetic_mode(tmp_path: Path):
    cfg = _isolated_settings(tmp_path)
    mgr = RecordingSessionManager(cfg.data_dir)

    # Human session MUST fail without explicit consent_granted=True
    with pytest.raises(SessionError) as exc:
        mgr.create_session(
            dataset_id="ds_sess",
            participant_id="p_01",
            target_label="open_palm",
            purpose="landmark_training",
            source_mode="human",
            consent_granted=False,
        )
    assert exc.value.code == "consent_required"

    # Synthetic session succeeds cleanly without fabricating real human consent
    syn = mgr.create_session(
        dataset_id="ds_sess",
        participant_id="syn_01",
        target_label="open_palm",
        purpose="landmark_training",
        source_mode="synthetic",
        camera_metadata={"device_profile": "synthetic", "width": 128, "height": 128, "lighting": "bright"},
    )
    assert syn["synthetic"] is True
    assert syn["consent_id"] == "synthetic_exempt"
    assert syn["status"] == "created"

    active = mgr.transition_session(syn["session_id"], new_status="active")
    assert active["status"] == "active"
    done = mgr.transition_session(syn["session_id"], new_status="completed")
    assert done["status"] == "completed"

    # Cannot reopen completed session
    with pytest.raises(SessionError) as trans_exc:
        mgr.transition_session(syn["session_id"], new_status="active")
    assert trans_exc.value.code == "invalid_session_transition"


# ---------------------------------------------------------------------------
# 2. Human Annotation Provenance, Disagreement, Adjudication & Model Separation
# ---------------------------------------------------------------------------


def test_annotation_history_disagreement_adjudication_and_model_prediction_refusal(tmp_path: Path):
    ann = AnnotationLedger(tmp_path / "data")

    # Never allow model predictions as ground truth
    with pytest.raises(AnnotationError) as model_exc:
        ann.add_annotation(
            dataset_id="ds1",
            sample_id="s_1",
            annotator_id="model_v1",
            assigned_label="open_palm",
            truth_source="model_prediction",
        )
    assert model_exc.value.code == "invalid_truth_source"

    a1 = ann.add_annotation(
        dataset_id="ds1",
        sample_id="s_1",
        annotator_id="rev_a",
        assigned_label="open_palm",
        truth_source="human_annotator",
    )
    a2 = ann.add_annotation(
        dataset_id="ds1",
        sample_id="s_1",
        annotator_id="rev_b",
        assigned_label="four_fingers",
        truth_source="human_annotator",
    )
    # Append-only history preserved (neither overwritten)
    hist = ann.get_sample_history("ds1", "s_1")
    assert [h["annotation_version"] for h in hist] == [1, 2]

    # Disagreement detected until adjudicated
    summary = ann.summarize_dataset("ds1")
    assert summary["disputed_count"] == 1
    assert summary["resolutions"]["s_1"]["resolved_label"] is None
    assert summary["resolutions"]["s_1"]["needs_adjudication"] is True

    # Adjudicator resolves disagreement cleanly
    a3 = ann.add_annotation(
        dataset_id="ds1",
        sample_id="s_1",
        annotator_id="adj_lead",
        assigned_label="open_palm",
        truth_source="adjudicator",
        adjudicated_from_ids=[a1["annotation_id"], a2["annotation_id"]],
    )
    assert a3["annotation_version"] == 3
    summary_after = ann.summarize_dataset("ds1")
    assert summary_after["disputed_count"] == 0
    assert summary_after["resolutions"]["s_1"]["status"] == "adjudicated"
    assert summary_after["resolutions"]["s_1"]["resolved_label"] == "open_palm"

    # Unclassifiable exclusion is handled cleanly
    ann.add_annotation(
        dataset_id="ds1",
        sample_id="s_2",
        annotator_id="rev_a",
        assigned_label=None,
        annotation_state="unclassifiable",
        truth_source="human_annotator",
    )
    assert ann.summarize_dataset("ds1")["resolutions"]["s_2"]["status"] == "excluded_unclassifiable"


# ---------------------------------------------------------------------------
# 3. Adversarial Split & Leakage Tests
# ---------------------------------------------------------------------------


def test_split_adversarial_participant_leakage_duplicates_coverage_and_imbalance():
    # A. Fewer than 3 unique participants across multiple sessions MUST be rejected
    two_participant_records = []
    for subj in ("p_1", "p_2"):
        for sess in ("s_1", "s_2", "s_3"):
            for cls in ("open_palm", "closed_fist"):
                two_participant_records.append(
                    {
                        "sample_id": f"{subj}_{sess}_{cls}",
                        "subject_id": subj,
                        "session_id": sess,
                        "label": cls,
                        "image_sha256": f"h_{subj}_{sess}_{cls}",
                        "feature_vector": list(np.linspace(0, 1, 79)),
                    }
                )
    with pytest.raises(SplitValidationError) as part_exc:
        split_participant_independent(two_participant_records)
    assert part_exc.value.code == "insufficient_participants"

    # B. Explicit manual split validation catches cross-split participant leakage
    leaked = {
        "train": [{"sample_id": "a", "subject_id": "p_1", "label": "open_palm", "image_sha256": "1"}],
        "val": [{"sample_id": "b", "subject_id": "p_2", "label": "closed_fist", "image_sha256": "2"}],
        "test": [{"sample_id": "c", "subject_id": "p_1", "label": "open_palm", "image_sha256": "3"}],
    }
    with pytest.raises(SplitValidationError) as leak_exc:
        validate_split_integrity(leaked)
    assert leak_exc.value.code == "participant_leakage"

    # C. Near-duplicate pose leakage across different participants is rejected
    base_vec = [0.25] * 63 + [0.0] * 16
    near_dup_split = {
        "train": [{"sample_id": "a", "subject_id": "p_1", "label": "open_palm", "image_sha256": "1", "feature_vector": base_vec}],
        "val": [{"sample_id": "b", "subject_id": "p_2", "label": "closed_fist", "image_sha256": "2", "feature_vector": [0.9] * 79}],
        "test": [{"sample_id": "c", "subject_id": "p_3", "label": "open_palm", "image_sha256": "3", "feature_vector": base_vec}],
    }
    with pytest.raises(SplitValidationError) as dup_exc:
        validate_split_integrity(near_dup_split, near_duplicate_threshold=0.015)
    assert dup_exc.value.code == "near_duplicate_leakage"

    # D. Incomplete class coverage rejected when required, and imbalance ratio computed
    incomplete = {
        "train": [
            {"sample_id": f"tr_{i}", "subject_id": "p_1", "label": "open_palm", "image_sha256": f"t{i}"}
            for i in range(6)
        ]
        + [{"sample_id": "tr_cf", "subject_id": "p_1", "label": "closed_fist", "image_sha256": "tcf"}],
        "val": [{"sample_id": "va_1", "subject_id": "p_2", "label": "open_palm", "image_sha256": "v1"}],
        "test": [{"sample_id": "te_1", "subject_id": "p_3", "label": "open_palm", "image_sha256": "te1"}],
    }
    with pytest.raises(SplitValidationError) as cov_exc:
        validate_split_integrity(incomplete, require_full_class_coverage=True)
    assert cov_exc.value.code == "incomplete_class_coverage"

    # Without strict full coverage check, severe imbalance ratio (8:1) is still surfaced explicitly
    report = validate_split_integrity(incomplete, require_full_class_coverage=False, imbalance_ratio_warn=5.0)
    assert report["imbalance_ratio"] == 8.0
    assert report["imbalanced_warning"] is True


# ---------------------------------------------------------------------------
# 4. Versioning Immutability, Tampering, Missing Annotations, Bad Consent & Tombstones
# ---------------------------------------------------------------------------


def test_versioning_filters_missing_annotations_bad_consent_and_deleted_subjects_forever(tmp_path: Path):
    cfg, store, ann, _ = _build_consented_store(tmp_path, num_subjects=5, annotate=True)
    vm = DatasetVersionManager(cfg.data_dir)

    # Add an extra unannotated sample for p_05 & an unclassifiable disputed/broken sample
    # and corrupt consent_id for a bogus raw manifest entry to verify exclusion audit
    raw_manifest = cfg.data_dir / "raw" / "ds_t4" / "manifest.jsonl"
    rows = [json.loads(line) for line in raw_manifest.read_text(encoding="utf-8").splitlines() if line.strip()]
    bad_consent_row = dict(rows[0])
    bad_consent_row["sample_id"] = "bad_consent_row_1"
    bad_consent_row["consent_id"] = "cns_forged_999"
    rows.append(bad_consent_row)
    ann.add_annotation(
        dataset_id="ds_t4",
        sample_id="bad_consent_row_1",
        annotator_id="rev_human_1",
        assigned_label="open_palm",
    )

    unannotated_row = dict(rows[0])
    unannotated_row["sample_id"] = "unannotated_row_1"
    rows.append(unannotated_row)
    raw_manifest.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")

    # Delete p_05 entirely -> recorded in TombstoneLedger!
    store.delete_subject_data("p_05", dataset_id="ds_t4")

    # Attempt to sneak a deleted p_05 record back into manifest.jsonl out-of-band
    sneak_row = dict(rows[-3])
    sneak_row["sample_id"] = "sneak_deleted_p05"
    sneak_row["subject_id"] = "p_05"
    ann.add_annotation(
        dataset_id="ds_t4",
        sample_id="sneak_deleted_p05",
        annotator_id="rev_human_1",
        assigned_label="open_palm",
    )
    raw_manifest.write_text(
        raw_manifest.read_text(encoding="utf-8") + json.dumps(sneak_row) + "\n",
        encoding="utf-8",
    )

    version = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="v1_immutable",
        data_source="human_consented",
        require_annotations=True,
        split_seed=77,
    )
    assert version["exclusion_counts"]["invalid_consent_ref"] == 1
    assert version["exclusion_counts"]["missing_annotation"] == 1
    assert version["exclusion_counts"]["deleted_subject_tombstone"] == 1
    assert "p_05" not in {s["subject_id"] for s in version["samples"]}

    # Immutability: republishing v1_immutable fails 409
    with pytest.raises(VersioningError) as imm_exc:
        vm.publish_version(store=store, dataset_id="ds_t4", version_id="v1_immutable")
    assert imm_exc.value.code == "version_immutable"

    # Verify passes cleanly first
    ok = vm.verify_version("ds_t4", "v1_immutable", store=store, verify_disk_files=True)
    assert ok["verified"] is True

    # Tamper with version manifest label -> verify_version catches manifest_hash_mismatch
    v_path = cfg.data_dir / "versions" / "ds_t4" / "v1_immutable" / "manifest.json"
    tampered = json.loads(v_path.read_text(encoding="utf-8"))
    tampered["samples"][0]["label"] = "corrupted_label"
    v_path.write_text(json.dumps(tampered, indent=2), encoding="utf-8")
    bad_check = vm.verify_version("ds_t4", "v1_immutable", store=store, verify_disk_files=False)
    assert bad_check["verified"] is False
    assert bad_check["error"] == "manifest_hash_mismatch"


# ---------------------------------------------------------------------------
# 5. Reproducibility, Calibration, Metrics & Provenance
# ---------------------------------------------------------------------------


def test_reproducibility_metrics_calibration_and_synthetic_benchmark(tmp_path: Path):
    run1 = run_synthetic_benchmark(tmp_path / "run_a", seed=42, num_participants=4, samples_per_class_per_participant=2)
    run2 = run_synthetic_benchmark(tmp_path / "run_b", seed=42, num_participants=4, samples_per_class_per_participant=2)

    assert run1["human_evaluation_conducted"] is False
    assert run1["landmark_ml_run"]["auto_promoted"] is False
    assert run1["split_version_id"] == run2["split_version_id"]
    assert run1["landmark_ml_run"]["metrics"]["macro_f1"] == run2["landmark_ml_run"]["metrics"]["macro_f1"]
    assert run1["landmark_ml_run"]["metrics"]["weighted_f1"] == run2["landmark_ml_run"]["metrics"]["weighted_f1"]

    ml_metrics = run1["landmark_ml_run"]["metrics"]
    assert "weighted_f1" in ml_metrics
    assert "false_acceptance_analysis" in ml_metrics
    assert "false_rejection_analysis" in ml_metrics
    assert "confidence_calibration" in ml_metrics
    assert "expected_calibration_error" in ml_metrics["confidence_calibration"]

    prov = run1["landmark_ml_run"]["provenance"]
    assert prov["dataset_version_id"] == run1["dataset_version_id"]
    assert prov["split_version_id"] == run1["split_version_id"]
    assert "scikit_learn" in prov["software_versions"]
    assert len(prov["artifact_sha256"]) == 64
    assert prov["data_source"] == "synthetic"
    assert prov["human_evaluation_conducted"] is False

    # Direct calibration verification: uncalibrated vs calibrated flag & ECE calculation
    probs = np.array([[0.9, 0.1], [0.85, 0.15], [0.6, 0.4], [0.55, 0.45]])
    cal = compute_calibration_metrics(
        probs, ["a", "b", "a", "b"], ["a", "b"], is_calibrated=False, probability_source="uncalibrated_ensemble_vote_fraction"
    )
    assert cal["empirically_calibrated"] is False
    assert 0.0 <= cal["expected_calibration_error"] <= 1.0
    assert cal["brier_score"] is not None

    eval_summary = evaluate_classifier_predictions(
        classes=["a", "b"],
        y_true=["a", "b", "a", "b"],
        probs_matrix=probs,
        latencies_ms=[1.2, 1.5, 1.4, 1.3],
        min_confidence=0.62,
        min_margin=0.14,
        ood_probs_matrix=np.array([[0.51, 0.49]]),
        is_calibrated=False,
    )
    assert eval_summary["accuracy"] == 0.5
    assert eval_summary["weighted_f1"] is not None
    assert eval_summary["false_acceptance_analysis"]["ood_false_acceptance_rate"] == 0.0
    assert eval_summary["false_rejection_analysis"]["reasons"]["low_confidence"] >= 1


# ---------------------------------------------------------------------------
# 6. Operator API Routes & Public Non-Leakage
# ---------------------------------------------------------------------------


def test_track4_operator_api_workflow_and_public_non_leakage(tmp_path: Path):
    cfg = _isolated_settings(tmp_path, enable_data_capture=True, operator_token="t4-op-secret")
    app, det = _wire_app(cfg)
    det.next_pts = make_hand_landmarks(
        {"thumb": True, "index": True, "middle": True, "ring": True, "pinky": True}
    )
    headers = {"Authorization": "Bearer t4-op-secret"}

    with TestClient(app) as client:
        # Unauthenticated session creation blocked 403
        assert client.post(
            "/api/v1/dataset/sessions",
            json={"dataset_id": "ds_api", "participant_id": "p1", "target_label": "open_palm"},
        ).status_code == 403

        # Synthetic session created cleanly by operator
        r_sess = client.post(
            "/api/v1/dataset/sessions",
            headers=headers,
            json={
                "dataset_id": "ds_api",
                "participant_id": "syn_api_1",
                "target_label": "open_palm",
                "source_mode": "synthetic",
            },
        )
        assert r_sess.status_code == 201
        sess_id = r_sess.json()["session"]["session_id"]

        # Reject model prediction annotation over API
        r_bad_ann = client.post(
            "/api/v1/dataset/annotations",
            headers=headers,
            json={
                "dataset_id": "ds_api",
                "sample_id": "sample_1",
                "annotator_id": "bot",
                "assigned_label": "open_palm",
                "truth_source": "model_prediction",
            },
        )
        assert r_bad_ann.status_code == 400
        assert r_bad_ann.json()["error"]["code"] == "invalid_truth_source"

        # Valid human annotation succeeds & preserves history
        r_ann = client.post(
            "/api/v1/dataset/annotations",
            headers=headers,
            json={
                "dataset_id": "ds_api",
                "sample_id": "sample_1",
                "annotator_id": "rev_1",
                "assigned_label": "open_palm",
                "truth_source": "human_annotator",
            },
        )
        assert r_ann.status_code == 201
        assert client.get("/api/v1/dataset/ds_api/annotations/sample_1/history", headers=headers).status_code == 200

        # Public /models and /health never expose participant IDs
        pub_models = client.get("/api/v1/models").text
        assert "syn_api_1" not in pub_models
        assert "t4-op-secret" not in pub_models
