"""Landmark ML training pipeline with model selection on validation data and registry gating."""

from __future__ import annotations

import hashlib
import json
import pickle
import platform
import subprocess
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import PIL
import pydantic
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from app.config import Settings
from app.dataset.store import DatasetStore
from app.dataset.versioning import DatasetVersionManager
from app.model_registry import ModelRegistry, compute_sha256
from training.evaluation_metrics import evaluate_classifier_predictions
from training.split_dataset import split_feature_records


def _generate_model_id(dataset_id: str) -> tuple[str, str]:
    """Return a ``(timestamp, model_id)`` pair that is unique within a second.

    A second-resolution timestamp is not enough: the training endpoint can be
    called twice inside the same second (train → promote → retrain), which raised
    ``RegistryError: Model id '...' already exists``. The random suffix keeps ids
    sortable by time while making collisions negligible.
    """
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    suffix = uuid.uuid4().hex[:6]
    return stamp, f"signary-landmark-ml-{dataset_id}-{stamp}-{suffix}"


def _build_candidate_pipelines(seed: int = 42) -> dict[str, Pipeline]:
    return {
        "extra_trees": Pipeline(
            [
                ("scaler", StandardScaler()),
                (
                    "clf",
                    ExtraTreesClassifier(
                        n_estimators=200,
                        random_state=seed,
                        class_weight="balanced",
                    ),
                ),
            ]
        ),
        "random_forest": Pipeline(
            [
                ("scaler", StandardScaler()),
                (
                    "clf",
                    RandomForestClassifier(
                        n_estimators=200,
                        random_state=seed,
                        class_weight="balanced",
                    ),
                ),
            ]
        ),
        "rbf_svm": Pipeline(
            [
                ("scaler", StandardScaler()),
                (
                    "clf",
                    CalibratedClassifierCV(
                        SVC(
                            kernel="rbf",
                            C=3.0,
                            gamma="scale",
                            class_weight="balanced",
                            random_state=seed,
                        ),
                        cv=2,
                    ),
                ),
            ]
        ),
    }


def _git_revision() -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=2.0,
            check=False,
        )
        if res.returncode == 0:
            return res.stdout.strip()
    except Exception:
        pass
    return "unavailable"


def _software_versions() -> dict[str, str]:
    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scikit_learn": sklearn.__version__,
        "pillow": PIL.__version__,
        "pydantic": pydantic.__version__,
    }


def _extract_hyperparameters(name: str, pipe: Pipeline) -> dict[str, Any]:
    clf = pipe.named_steps.get("clf")
    if name in ("extra_trees", "random_forest") and clf is not None:
        return {
            "estimator": type(clf).__name__,
            "n_estimators": getattr(clf, "n_estimators", None),
            "class_weight": getattr(clf, "class_weight", None),
            "random_state": getattr(clf, "random_state", None),
        }
    if name == "rbf_svm" and clf is not None:
        base = getattr(clf, "estimator", None)
        return {
            "estimator": "CalibratedClassifierCV(SVC)",
            "calibration_method": getattr(clf, "method", "sigmoid"),
            "cv": getattr(clf, "cv", None),
            "kernel": getattr(base, "kernel", "rbf"),
            "C": getattr(base, "C", None),
            "gamma": getattr(base, "gamma", None),
            "class_weight": getattr(base, "class_weight", None),
            "random_state": getattr(base, "random_state", None),
        }
    return {"estimator": type(clf).__name__ if clf else "unknown"}


def _evaluate_landmark_pipeline(
    pipeline: Any,
    classes: list[str],
    x_test: np.ndarray,
    y_test: np.ndarray,
    min_confidence: float,
    min_margin: float,
    ood_features: np.ndarray,
    *,
    is_calibrated: bool = False,
    probability_source: str = "uncalibrated_model_score",
) -> dict[str, Any]:
    import time

    latencies_ms: list[float] = []
    probs_list: list[np.ndarray] = []
    for row in x_test:
        t0 = time.perf_counter()
        probs = np.asarray(pipeline.predict_proba(row.reshape(1, -1))[0], dtype=np.float64)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        probs_list.append(probs)

    probs_mat = np.vstack(probs_list)
    ood_probs = np.asarray(pipeline.predict_proba(ood_features), dtype=np.float64)
    return evaluate_classifier_predictions(
        classes=classes,
        y_true=y_test,
        probs_matrix=probs_mat,
        latencies_ms=latencies_ms,
        min_confidence=min_confidence,
        min_margin=min_margin,
        ood_probs_matrix=ood_probs,
        is_calibrated=is_calibrated,
        probability_source=probability_source,
    )


def train_landmark_model(
    *,
    settings: Settings,
    store: DatasetStore,
    registry: ModelRegistry,
    dataset_id: str,
    version_id: str | None = None,
    min_test_f1: float = 0.70,
    auto_promote: bool = False,
    seed: int = 42,
    near_duplicate_threshold: float = 0.0,
) -> dict[str, Any]:
    """Train candidate landmark ML models, select on validation data, evaluate on test, and register."""
    if version_id is not None:
        vm = DatasetVersionManager(settings.data_dir)
        ver_check = vm.verify_version(
            dataset_id,
            version_id,
            store=store,
            verify_disk_files=True,
            check_consent_eligibility=True,
        )
        if not ver_check.get("verified"):
            raise ValueError(
                f"Dataset version '{version_id}' failed verification: {ver_check.get('error')}"
            )
        if not ver_check.get("training_eligible"):
            raise ValueError(
                f"Dataset version '{version_id}' is ineligible for training due to post-publication "
                f"consent withdrawal or deletion for subjects: "
                f"{ver_check.get('withdrawn_or_deleted_subjects', [])}. Publish a new version."
            )
        ver_manifest = vm.get_version(dataset_id, version_id)
        raw_by_id = {
            str(r["sample_id"]): r for r in store.load_feature_records(dataset_id)
        }
        splits: dict[str, Any] = {
            "strategy": ver_manifest["split_config"]["strategy"],
            "train": [],
            "val": [],
            "test": [],
            "validation": ver_manifest["split_validation"],
        }
        for s in ver_manifest["samples"]:
            raw_rec = dict(raw_by_id[s["sample_id"]])
            raw_rec["label"] = s["label"]
            splits[s["split"]].append(raw_rec)
        dataset_version_ref = version_id
        data_source = ver_manifest.get("data_source", "human_consented")
        split_version_id = ver_manifest["split_version_id"]
    else:
        records = store.load_feature_records(dataset_id)
        sources = {str(r.get("data_source", "human")) for r in records}
        data_source = "synthetic" if sources == {"synthetic"} else "human_consented"
        if data_source != "synthetic":
            for rec in records:
                subj = str(rec.get("subject_id") or "")
                purpose = str(rec.get("consent_purpose") or "landmark_training")
                if store.tombstones.is_subject_quarantined(
                    subj, dataset_id=dataset_id, consent_ledger=store.consent
                ):
                    raise ValueError(
                        f"Subject '{subj}' has an active deletion tombstone; clean/re-publish before training."
                    )
                st = store.consent.get_subject_status(subj, dataset_id=dataset_id)
                if st.get("global_withdrawn") or purpose in st.get("withdrawn_purposes", []):
                    raise ValueError(
                        f"Subject '{subj}' withdrew consent for '{purpose}'; training is blocked."
                    )
        splits = split_feature_records(
            records,
            seed=seed,
            near_duplicate_threshold=near_duplicate_threshold,
        )
        raw_digest = hashlib.sha256(
            json.dumps(
                [r.get("sample_id") for r in records], separators=(",", ":")
            ).encode("utf-8")
        ).hexdigest()[:10]
        dataset_version_ref = f"{dataset_id}:unversioned:{len(records)}:{raw_digest}"
        split_version_id = splits["validation"]["split_version_id"]

    x_train = np.asarray([r["feature_vector"] for r in splits["train"]], dtype=np.float32)
    y_train = np.asarray([r["label"] for r in splits["train"]])
    x_val = np.asarray([r["feature_vector"] for r in splits["val"]], dtype=np.float32)
    y_val = np.asarray([r["label"] for r in splits["val"]])
    x_test = np.asarray([r["feature_vector"] for r in splits["test"]], dtype=np.float32)
    y_test = np.asarray([r["label"] for r in splits["test"]])

    classes = sorted(set(y_train.tolist()))
    candidates = _build_candidate_pipelines(seed=seed)

    val_leaderboard: list[dict[str, Any]] = []
    best_name = ""
    best_pipeline: Any = None
    best_val_f1 = -1.0

    for name, pipe in candidates.items():
        pipe.fit(x_train, y_train)
        val_pred = pipe.predict(x_val)
        val_acc = float(accuracy_score(y_val, val_pred))
        val_f1 = float(f1_score(y_val, val_pred, average="macro", zero_division=0))
        val_leaderboard.append(
            {
                "algorithm": name,
                "hyperparameters": _extract_hyperparameters(name, pipe),
                "val_accuracy": round(val_acc, 4),
                "val_macro_f1": round(val_f1, 4),
            }
        )
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_name = name
            best_pipeline = pipe

    is_calibrated = best_name == "rbf_svm"
    probability_source = (
        "calibrated_cross_validated_probability"
        if is_calibrated
        else "uncalibrated_ensemble_vote_fraction"
    )

    rng = np.random.default_rng(seed)
    ood_vectors = rng.normal(loc=0.0, scale=2.5, size=(30, x_train.shape[1])).astype(
        np.float32
    )

    # Test data remains completely isolated until after validation model selection
    test_metrics = _evaluate_landmark_pipeline(
        best_pipeline,
        classes=list(best_pipeline.classes_),
        x_test=x_test,
        y_test=y_test,
        min_confidence=settings.confidence_threshold,
        min_margin=settings.margin_threshold,
        ood_features=ood_vectors,
        is_calibrated=is_calibrated,
        probability_source=probability_source,
    )
    test_metrics["validation_leaderboard"] = val_leaderboard
    test_metrics["split_strategy"] = splits["strategy"]
    test_metrics["split_validation"] = splits["validation"]
    test_metrics["data_source"] = data_source
    test_metrics["human_evaluation_conducted"] = False

    validated = bool(test_metrics["macro_f1"] >= min_test_f1)
    stamp, model_id = _generate_model_id(dataset_id)

    out_dir = settings.model_dir / "landmark_ml" / model_id
    out_dir.mkdir(parents=True, exist_ok=True)
    artifact_abs = out_dir / "model.pkl"
    with open(artifact_abs, "wb") as f:
        pickle.dump(
            {
                "pipeline": best_pipeline,
                "classes": list(best_pipeline.classes_),
                "algorithm": best_name,
                "version": stamp,
                "dataset_version": dataset_version_ref,
                "split_version_id": split_version_id,
            },
            f,
        )

    artifact_sha256 = compute_sha256(artifact_abs)
    hyperparams = _extract_hyperparameters(best_name, best_pipeline)
    sw_versions = _software_versions()
    git_rev = _git_revision()
    trained_at = datetime.now(timezone.utc).isoformat()

    training_config = {
        "selected_algorithm": best_name,
        "hyperparameters": hyperparams,
        "empirically_calibrated": is_calibrated,
        "feature_dim": int(x_train.shape[1]),
        "min_test_f1_gate": min_test_f1,
        "seed": seed,
        "dataset_version_id": dataset_version_ref,
        "split_version_id": split_version_id,
        "data_source": data_source,
        "human_evaluation_conducted": False,
        "software_versions": sw_versions,
        "git_revision": git_rev,
        "trained_at": trained_at,
        "artifact_sha256": artifact_sha256,
    }
    manifest_abs = out_dir / "manifest.json"
    manifest_abs.write_text(
        json.dumps(
            {
                "id": model_id,
                "dataset_id": dataset_id,
                "dataset_version_id": dataset_version_ref,
                "split_version_id": split_version_id,
                "trained_at": trained_at,
                "classes": classes,
                "metrics": test_metrics,
                "training_config": training_config,
                "artifact_sha256": artifact_sha256,
                "validated": validated,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    artifact_rel = str(artifact_abs.relative_to(settings.model_dir)).replace("\\", "/")
    entry = registry.register_landmark_ml(
        model_id=model_id,
        version=stamp,
        dataset_version=dataset_version_ref,
        classes=classes,
        metrics=test_metrics,
        training_config=training_config,
        artifact_rel_path=artifact_rel,
        validated=validated,
        auto_promote=auto_promote and validated,
    )

    return {
        "model": entry.public_info(),
        "validated": validated,
        "auto_promoted": bool(auto_promote and validated),
        "metrics": test_metrics,
        "provenance": training_config,
    }
