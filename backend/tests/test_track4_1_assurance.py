"""Adversarial Track 4.1 assurance tests: immutability, kappa, splits, metrics & provenance."""

from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np
import pytest

from app.dataset.annotations import AnnotationError, AnnotationLedger
from app.dataset.versioning import DatasetVersionManager, VersioningError
from app.model_registry import ModelRegistry, RegistryError
from test_track4_pipeline import _build_consented_store
from training.evaluation_metrics import compute_calibration_metrics, evaluate_classifier_predictions
from training.split_dataset import (
    SplitValidationError,
    split_participant_independent,
    validate_split_integrity,
)
from training.train_landmark import train_landmark_model


# ---------------------------------------------------------------------------
# 1. Dataset Immutability, Withdrawal & Deletion After Publication
# ---------------------------------------------------------------------------


def test_published_version_tampering_reordering_image_replacement_and_repro(tmp_path: Path):
    cfg, store, _, _ = _build_consented_store(tmp_path, num_subjects=4, annotate=True)
    vm = DatasetVersionManager(cfg.data_dir)

    v1 = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="ver_alpha",
        data_source="human_consented",
        require_annotations=True,
        split_seed=19,
    )
    v2 = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="ver_beta",
        data_source="human_consented",
        require_annotations=True,
        split_seed=19,
    )
    # Historical reproducibility across distinct publish runs
    assert v1["content_sha256"] == v2["content_sha256"]
    assert v1["split_version_id"] == v2["split_version_id"]

    # Collision blocked cleanly
    with pytest.raises(VersioningError) as dup_v:
        vm.publish_version(store=store, dataset_id="ds_t4", version_id="ver_alpha")
    assert dup_v.value.code == "version_immutable"

    ver_path = cfg.data_dir / "versions" / "ds_t4" / "ver_alpha" / "manifest.json"
    orig_text = ver_path.read_text(encoding="utf-8")

    # A. Reordered manifest sample entries MUST fail manifest_hash_mismatch
    reordered = json.loads(orig_text)
    reordered["samples"] = list(reversed(reordered["samples"]))
    ver_path.write_text(json.dumps(reordered, indent=2), encoding="utf-8")
    res_reord = vm.verify_version("ds_t4", "ver_alpha", store=store, verify_disk_files=False)
    assert res_reord["verified"] is False
    assert res_reord["training_eligible"] is False
    assert res_reord["error"] == "manifest_hash_mismatch"

    # Restore clean manifest, then modify raw manifest feature_vector -> feature_sha256 mismatch
    ver_path.write_text(orig_text, encoding="utf-8")
    raw_manifest = cfg.data_dir / "raw" / "ds_t4" / "manifest.jsonl"
    raw_orig = raw_manifest.read_text(encoding="utf-8")
    raw_rows = [json.loads(l) for l in raw_orig.splitlines() if l.strip()]
    raw_rows[0]["feature_vector"][0] += 0.5
    raw_manifest.write_text("\n".join(json.dumps(r) for r in raw_rows) + "\n", encoding="utf-8")
    res_feat = vm.verify_version("ds_t4", "ver_alpha", store=store, verify_disk_files=True)
    assert res_feat["verified"] is False
    assert "feature_sha256_mismatch" in str(res_feat["mismatches"])

    # Restore raw manifest, then overwrite one referenced PNG with different bytes
    raw_manifest.write_text(raw_orig, encoding="utf-8")
    target_img = cfg.data_dir / "raw" / "ds_t4" / v1["samples"][0]["image_path"]
    orig_png = target_img.read_bytes()
    target_img.write_bytes(b"replaced-image-payload")
    res_img = vm.verify_version("ds_t4", "ver_alpha", store=store, verify_disk_files=True)
    assert res_img["verified"] is False
    assert "image_sha256_mismatch" in str(res_img["mismatches"])

    # Delete PNG altogether -> missing_image detected
    target_img.unlink()
    res_miss = vm.verify_version("ds_t4", "ver_alpha", store=store, verify_disk_files=True)
    assert res_miss["verified"] is False
    assert "missing_image" in str(res_miss["mismatches"])

    # Restore PNG -> passes verification & eligibility
    target_img.write_bytes(orig_png)
    assert vm.verify_version("ds_t4", "ver_alpha", store=store, verify_disk_files=True)["training_eligible"] is True


def test_post_publication_withdrawal_blocks_training_without_rewriting_history_and_allows_reconsent(
    tmp_path: Path,
):
    cfg, store, ann, _ = _build_consented_store(tmp_path, num_subjects=5, annotate=True)
    vm = DatasetVersionManager(cfg.data_dir)
    reg = ModelRegistry(cfg.model_dir).load()

    snap = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="v_pre_withdraw",
        data_source="human_consented",
        require_annotations=True,
        split_seed=7,
    )
    ver_file = cfg.data_dir / "versions" / "ds_t4" / "v_pre_withdraw" / "manifest.json"
    pre_bytes = ver_file.read_bytes()

    # Withdraw p_05 consent WITHOUT deleting existing PNGs first
    store.consent.withdraw_consent(subject_id="p_05", dataset_id="ds_t4", reason="opt_out")

    # Published snapshot is NOT silently rewritten
    assert ver_file.read_bytes() == pre_bytes

    # Integrity of historical snapshot still passes, but training_eligible MUST be False!
    chk = vm.verify_version("ds_t4", "v_pre_withdraw", store=store, verify_disk_files=True)
    assert chk["verified"] is True
    assert chk["training_eligible"] is False
    assert chk["withdrawn_or_deleted_subjects"] == ["p_05"]

    with pytest.raises(ValueError, match="ineligible for training"):
        train_landmark_model(
            settings=cfg,
            store=store,
            registry=reg,
            dataset_id="ds_t4",
            version_id="v_pre_withdraw",
        )

    # Publishing a new version excludes withdrawn p_05 automatically
    v_clean = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="v_post_withdraw",
        data_source="human_consented",
        require_annotations=True,
        split_seed=7,
    )
    assert "p_05" not in {s["subject_id"] for s in v_clean["samples"]}
    assert v_clean["exclusion_counts"]["withdrawn_consent"] >= 1

    # Full deletion deletes raw PNGs, manifests, AND p_05 annotations
    p05_ids = {s["sample_id"] for s in snap["samples"] if s["subject_id"] == "p_05"}
    store.delete_subject_data("p_05", dataset_id="ds_t4")
    for sid in p05_ids:
        assert ann.get_sample_history("ds_t4", sid) == []
    assert store.tombstones.is_subject_quarantined("p_05", dataset_id="ds_t4", consent_ledger=store.consent)

    # Explicit re-consent AFTER deletion lifts quarantine cleanly for NEW consent/samples
    time.sleep(0.01)
    store.consent.grant_consent(
        subject_id="p_05",
        purpose="landmark_training",
        dataset_id="ds_t4",
        consent_granted=True,
        allow_reconsent=True,
    )
    assert not store.tombstones.is_subject_quarantined(
        "p_05", dataset_id="ds_t4", consent_ledger=store.consent
    )


# ---------------------------------------------------------------------------
# 2. Annotation Validation & Inter-Annotator Agreement Honesty
# ---------------------------------------------------------------------------


def test_annotation_strict_vocabulary_and_inter_annotator_kappa(tmp_path: Path):
    ann = AnnotationLedger(tmp_path / "data")

    # Missing/invalid annotator_id & invalid vocabulary label MUST fail cleanly
    with pytest.raises(AnnotationError) as e_id:
        ann.add_annotation(
            dataset_id="ds_k", sample_id="s1", annotator_id="", assigned_label="open_palm"
        )
    assert e_id.value.code == "invalid_identifier"

    with pytest.raises(AnnotationError) as e_vocab:
        ann.add_annotation(
            dataset_id="ds_k", sample_id="s1", annotator_id="rev_1", assigned_label="not_a_real_sign"
        )
    assert e_vocab.value.code == "invalid_annotation_label"

    # Empty / insufficient human ratings -> never fabricate kappa
    empty_agr = ann.compute_inter_annotator_agreement("ds_k")
    assert empty_agr["mean_cohens_kappa"] is None
    assert empty_agr["fleiss_kappa"] is None

    # Degenerate zero-variance marginal: both raters always pick open_palm -> undefined (None)
    for i in range(6):
        ann.add_annotation(
            dataset_id="ds_deg", sample_id=f"s_{i}", annotator_id="r1", assigned_label="open_palm"
        )
        ann.add_annotation(
            dataset_id="ds_deg", sample_id=f"s_{i}", annotator_id="r2", assigned_label="open_palm"
        )
    deg = ann.compute_inter_annotator_agreement("ds_deg")
    assert deg["pairwise_cohens_kappa"]["r1__vs__r2"]["cohens_kappa"] is None
    assert deg["pairwise_cohens_kappa"]["r1__vs__r2"]["status"] == "undefined_degenerate_marginal"
    assert deg["fleiss_kappa"] is None
    assert deg["fleiss_kappa_status"] == "undefined_degenerate_marginal"

    # Non-degenerate balanced 10-item 2-rater dataset with 1 disagreement:
    # r1: [A,A,A,A,A, B,B,B,B,B], r2: [A,A,A,A,B, B,B,B,B,B] -> po = 0.9, pe = 0.5*0.4 + 0.5*0.6 = 0.5 -> kappa = 0.8
    # Also add an adjudicator event to confirm adjudicator does NOT inflate independent human agreement
    for idx in range(10):
        lbl1 = "open_palm" if idx < 5 else "closed_fist"
        lbl2 = "closed_fist" if idx == 4 else lbl1
        ann.add_annotation(dataset_id="ds_ok", sample_id=f"s_{idx}", annotator_id="r1", assigned_label=lbl1)
        ann.add_annotation(dataset_id="ds_ok", sample_id=f"s_{idx}", annotator_id="r2", assigned_label=lbl2)
    ann.add_annotation(
        dataset_id="ds_ok",
        sample_id="s_4",
        annotator_id="adj_lead",
        assigned_label="open_palm",
        truth_source="adjudicator",
    )
    agr = ann.compute_inter_annotator_agreement("ds_ok", min_shared_samples=5)
    assert agr["pairwise_cohens_kappa"]["r1__vs__r2"]["cohens_kappa"] == pytest.approx(0.8, abs=1e-4)
    assert agr["mean_cohens_kappa"] == pytest.approx(0.8, abs=1e-4)
    assert agr["cohens_kappa_status"] == "ok"
    assert agr["fleiss_kappa"] == pytest.approx(0.798, abs=1e-3)

    # Adding a 3rd rater on ONLY 1 sample causes unequal rater counts -> Fleiss honestly undefined
    ann.add_annotation(dataset_id="ds_ok", sample_id="s_0", annotator_id="r3", assigned_label="open_palm")
    agr_unequal = ann.compute_inter_annotator_agreement("ds_ok")
    assert agr_unequal["fleiss_kappa"] is None
    assert agr_unequal["fleiss_kappa_status"] == "unequal_rater_counts_across_samples"


# ---------------------------------------------------------------------------
# 3. Participant-Independent Split Stress Tests
# ---------------------------------------------------------------------------


def test_split_stress_unequal_sessions_rare_classes_imbalance_and_invalid_ids():
    # Invalid participant IDs rejected strictly (newline bypass / reserved device / blank)
    base_records = [
        {"sample_id": f"s{i}", "subject_id": f"p{i}", "label": "open_palm" if i % 2 == 0 else "closed_fist", "image_sha256": f"h{i}"}
        for i in range(6)
    ]
    for bad in ("p1\n", "CON", "../etc", ""):
        bad_set = [dict(r) for r in base_records]
        bad_set[0]["subject_id"] = bad
        with pytest.raises(SplitValidationError) as exc:
            split_participant_independent(bad_set)
        assert exc.value.code in {"invalid_participant_id", "missing_participant_id"}

    # Unequal session counts + rare class present in only 2 of 5 participants
    stress_records = []
    # 5 participants, uneven samples; thumbs_up only on p_1 & p_2
    for p_idx in range(1, 6):
        n_sess = 1 if p_idx < 3 else p_idx
        for s_idx in range(n_sess):
            stress_records.append(
                {
                    "sample_id": f"op_{p_idx}_{s_idx}",
                    "subject_id": f"p_{p_idx}",
                    "session_id": f"sess_{s_idx}",
                    "label": "open_palm",
                    "image_sha256": f"hop_{p_idx}_{s_idx}",
                    "feature_vector": [0.1 * p_idx] * 63 + [0.0] * 16,
                }
            )
        stress_records.append(
            {
                "sample_id": f"cf_{p_idx}",
                "subject_id": f"p_{p_idx}",
                "session_id": "sess_0",
                "label": "closed_fist",
                "image_sha256": f"hcf_{p_idx}",
                "feature_vector": [0.5 + 0.05 * p_idx] * 63 + [0.0] * 16,
            }
        )
    # Inject rare class on ONLY p_1 and p_2 (cannot populate all 3 splits cleanly!)
    stress_records.append(
        {
            "sample_id": "tu_1",
            "subject_id": "p_1",
            "session_id": "sess_rare",
            "label": "thumbs_up",
            "image_sha256": "htu1",
            "feature_vector": [0.81] * 63 + [0.0] * 16,
        }
    )
    stress_records.append(
        {
            "sample_id": "tu_2",
            "subject_id": "p_2",
            "session_id": "sess_rare",
            "label": "thumbs_up",
            "image_sha256": "htu2",
            "feature_vector": [0.88] * 63 + [0.0] * 16,
        }
    )

    with pytest.raises(SplitValidationError) as cov_exc:
        split_participant_independent(
            stress_records,
            expected_classes={"open_palm", "closed_fist", "thumbs_up"},
            require_full_class_coverage=True,
            near_duplicate_threshold=0.01,
        )
    assert cov_exc.value.code == "incomplete_class_coverage"

    # Without strict full coverage, it splits strictly by participant & reports underrepresented class
    res1 = split_participant_independent(stress_records, seed=11, near_duplicate_threshold=0.01)
    res2 = split_participant_independent(stress_records, seed=11, near_duplicate_threshold=0.01)
    assert res1["validation"]["split_version_id"] == res2["validation"]["split_version_id"]
    assert "thumbs_up" in res1["validation"]["underrepresented_classes"]
    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        assert {r["subject_id"] for r in res1[a]}.isdisjoint({r["subject_id"] for r in res1[b]})


# ---------------------------------------------------------------------------
# 4. Metric & Calibration Independent Edge-Case Validation
# ---------------------------------------------------------------------------


def test_metrics_edge_cases_empty_all_rejected_all_accepted_undefined_and_unknown_labels():
    classes = ["open_palm", "closed_fist", "peace_sign"]

    # Empty / mismatch errors
    with pytest.raises(ValueError):
        evaluate_classifier_predictions(
            classes=classes, y_true=[], probs_matrix=np.empty((0, 3)), latencies_ms=[], min_confidence=0.6, min_margin=0.1
        )
    with pytest.raises(ValueError):
        evaluate_classifier_predictions(
            classes=classes, y_true=["open_palm"], probs_matrix=np.array([[0.5, 0.5]]), latencies_ms=[1.0], min_confidence=0.6, min_margin=0.1
        )

    # All predictions rejected -> coverage=0.0, unknown_rejection_rate=1.0, gated_accuracy=None
    probs_low = np.array([[0.40, 0.35, 0.25], [0.34, 0.33, 0.33]])
    res_rej = evaluate_classifier_predictions(
        classes=classes,
        y_true=["open_palm", "closed_fist"],
        probs_matrix=probs_low,
        latencies_ms=[1.0, 3.0],
        min_confidence=0.62,
        min_margin=0.14,
    )
    assert res_rej["coverage"] == 0.0
    assert res_rej["unknown_rejection_rate"] == 1.0
    assert res_rej["gated_accuracy"] is None
    assert res_rej["false_rejection_analysis"]["in_vocab_false_rejection_rate"] == 1.0

    # Missing class ("peace_sign" absent in y_true AND never predicted) + unknown truth label
    probs_mixed = np.array(
        [
            [0.92, 0.05, 0.03],  # true open_palm -> TP open_palm
            [0.88, 0.10, 0.02],  # true closed_fist -> FP open_palm, FN closed_fist (never predicted!)
            [0.90, 0.05, 0.05],  # true __unknown__ -> accepted OOV false accept!
            [0.45, 0.40, 0.15],  # true __unknown__ -> rejected properly!
        ]
    )
    res_mix = evaluate_classifier_predictions(
        classes=classes,
        y_true=["open_palm", "closed_fist", "__unknown__", "__unknown__"],
        probs_matrix=probs_mixed,
        latencies_ms=[1.0, 2.0, 3.0, 4.0],
        min_confidence=0.62,
        min_margin=0.14,
    )
    assert res_mix["in_vocab_samples"] == 2
    assert res_mix["unknown_truth_samples"] == 2
    assert res_mix["accuracy"] == 0.5
    assert res_mix["coverage"] == 1.0
    assert res_mix["unknown_rejection_rate"] == 0.0
    assert res_mix["per_class"]["open_palm"]["precision"] == 0.5
    assert res_mix["per_class"]["open_palm"]["recall"] == 1.0
    assert res_mix["per_class"]["closed_fist"]["precision_defined"] is False
    assert res_mix["per_class"]["peace_sign"]["recall_defined"] is False
    assert res_mix["per_class"]["peace_sign"]["false_rejection_rate"] is None
    assert res_mix["false_acceptance_analysis"]["unknown_truth_false_acceptance_rate"] == 0.5
    assert "__unknown__" in res_mix["gated_confusion_matrix"]["rows_truth"]

    # Calibration small-sample guard: even with is_calibrated=True, <100 samples is insufficient!
    cal_small = compute_calibration_metrics(
        np.array([[0.9, 0.1]] * 10),
        ["a"] * 9 + ["b"],
        ["a", "b"],
        is_calibrated=True,
        probability_source="calibrated_cross_validated_probability",
    )
    assert cal_small["sample_size_sufficient"] is False
    assert cal_small["assessment_status"] == "insufficient_sample_size"

    cal_large = compute_calibration_metrics(
        np.array([[0.8, 0.2]] * 100),
        ["a"] * 80 + ["b"] * 20,
        ["a", "b"],
        is_calibrated=True,
        probability_source="calibrated_cross_validated_probability",
    )
    assert cal_large["sample_size_sufficient"] is True
    assert cal_large["assessment_status"] == "calibrated_cross_validated"
    assert cal_large["expected_calibration_error"] == pytest.approx(0.0, abs=1e-6)


# ---------------------------------------------------------------------------
# 5. Training Provenance Traceability & Experimental Promotion Guard
# ---------------------------------------------------------------------------


def test_training_provenance_tracks_inputs_and_blocks_accidental_promotion(tmp_path: Path):
    cfg, store, _, _ = _build_consented_store(tmp_path, num_subjects=4, annotate=True)
    vm = DatasetVersionManager(cfg.data_dir)
    reg = ModelRegistry(cfg.model_dir).load()

    snap = vm.publish_version(
        store=store,
        dataset_id="ds_t4",
        version_id="ver_prov",
        data_source="human_consented",
        require_annotations=True,
        split_seed=21,
    )

    r1 = train_landmark_model(
        settings=cfg,
        store=store,
        registry=reg,
        dataset_id="ds_t4",
        version_id="ver_prov",
        min_test_f1=0.5,
        auto_promote=False,
        seed=21,
    )
    r2 = train_landmark_model(
        settings=cfg,
        store=store,
        registry=reg,
        dataset_id="ds_t4",
        version_id="ver_prov",
        min_test_f1=0.999999,  # force validation gate failure unless 1.0, check below or seed diff
        auto_promote=False,
        seed=99,
    )

    assert r1["model"]["status"] == "staged"
    assert r1["auto_promoted"] is False
    assert r1["provenance"]["dataset_version_id"] == "ver_prov"
    assert r1["provenance"]["split_version_id"] == snap["split_version_id"]
    assert r1["provenance"]["seed"] == 21
    assert r2["provenance"]["seed"] == 99
    assert r1["model"]["provenance"]["randomSeed"] == 21
    assert r2["model"]["provenance"]["randomSeed"] == 99
    assert r1["provenance"]["artifact_sha256"] != ""
    assert reg.active_for_family("landmark_ml") is None

    # Unvalidated failed_evaluation model cannot be promoted
    failed = reg.register_landmark_ml(
        model_id="exp-failed-gate",
        version="0.0.1",
        dataset_version="ver_prov",
        classes=["a", "b"],
        metrics={"macro_f1": 0.1},
        training_config={"selected_algorithm": "extra_trees", "feature_dim": 79},
        artifact_rel_path=r1["model"]["id"] and f"landmark_ml/{r1['model']['id']}/model.pkl",
        validated=False,
        auto_promote=False,
    )
    with pytest.raises(RegistryError):
        reg.promote(failed.id)
