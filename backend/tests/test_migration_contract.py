"""Invariants that the SIGN -> SignSync migration (#2) must not silently lose.

These are not model tests. They guard the repository-level promises that the
ported tree could have broken: upstream attribution in the licence, the
repository/product naming split, documentation links the landing page exposes,
and which engine the registry actually activates.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
DOCS = REPO_ROOT / "docs"
FRONTEND_SRC = REPO_ROOT / "frontend" / "src"
REGISTRY = REPO_ROOT / "backend" / "models" / "registry.json"


def test_licence_keeps_upstream_attribution() -> None:
    """The ported licence softened this to a note once; it must not regress."""
    text = (REPO_ROOT / "LICENSE").read_text(encoding="utf-8")
    assert "314Harsh" in text, "upstream copyright holder missing from LICENSE"
    assert "derived from" in text.lower(), "derivation clause missing from LICENSE"
    assert "MIT License" in text


def test_readme_names_the_product_signsync() -> None:
    """The product and the repository share one name as of the 2026-12-05 rename.

    Replaces the earlier assertion that the README must describe Signary as an
    unapproved codename; that premise was retired by ADR-002.
    """
    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert readme.startswith("# SignSync"), "README heading must be the product name"
    assert "github.com/ashishkumartripathi/SignSync" in readme
    assert "Signary is a working codename" not in readme
    # The migrated README kept stale counts from the SIGN baseline; counts belong
    # in the testing report, where the command that produced them is recorded.
    assert "3.85%" in readme, "README must disclose the failed CNN evaluation"


def test_landing_page_doc_links_resolve() -> None:
    """Every /docs/<file>.md the UI links to must exist in docs/."""
    if not FRONTEND_SRC.is_dir():  # pragma: no cover - frontend not checked out
        pytest.skip("frontend sources are not present")

    pattern = re.compile(r"/docs/([A-Za-z0-9_.-]+\.(?:md|txt))")
    linked: set[str] = set()
    for path in FRONTEND_SRC.rglob("*"):
        if path.suffix not in {".ts", ".tsx"}:
            continue
        linked.update(pattern.findall(path.read_text(encoding="utf-8", errors="replace")))

    assert linked, "no documentation links found in the frontend; extraction likely broke"
    missing = sorted(name for name in linked if not (DOCS / name).is_file())
    assert not missing, f"frontend links to missing documentation: {missing}"


def import_error_guard() -> None:  # pragma: no cover - only hit without a frontend
    import pytest

    pytest.skip("frontend sources are not present")


def test_training_model_ids_are_unique_inside_one_second() -> None:
    """Regression: second-resolution ids collided on train -> promote -> retrain.

    Observed during this migration as
    ``RegistryError: Model id 'signary-landmark-ml-bench_ds-20261205-103542' already exists``,
    which made the backend suite fail intermittently depending on where the
    second boundary fell.
    """
    from training.train_landmark import _generate_model_id

    ids = [_generate_model_id("bench_ds")[1] for _ in range(50)]
    assert len(set(ids)) == len(ids), "model ids are not unique within a second"
    assert all(identifier.startswith("signary-landmark-ml-bench_ds-") for identifier in ids)


def test_registry_activates_landmark_core_and_blocks_the_cnn() -> None:
    registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
    assert registry["activeByEngine"]["landmark_core"] == registry["active"]

    models = {model["id"]: model for model in registry["models"]}
    active = models[registry["active"]]
    assert active["engineType"] == "deterministic_geometric_rules"
    assert active["trained"] is False, "landmark_core must never be described as trained"
    assert len(active["rawClasses"]) == 12

    cnn = models["signary-cnn-v1"]
    assert cnn["usable"] is False
    assert cnn["status"] == "failed_evaluation"
