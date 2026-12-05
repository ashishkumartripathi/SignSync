"""Persistence, consent and model-promotion tests."""

from __future__ import annotations

from pathlib import Path

import pytest

from accsyn.db import MIGRATIONS, Repository
from accsyn.errors import AccsynError, NotFound
from conftest import png_bytes


@pytest.fixture
def repo(tmp_path: Path) -> Repository:
    return Repository(tmp_path / "accsyn.db", dataset_dir=tmp_path / "dataset")


def test_migrations_apply_once_and_are_idempotent(tmp_path: Path) -> None:
    path = tmp_path / "accsyn.db"
    first = Repository(path)
    assert first.schema_version() == max(version for version, _ in MIGRATIONS)

    second = Repository(path)  # re-opening must not replay the scripts
    assert second.schema_version() == first.schema_version()


def test_session_lifecycle_and_cascade(repo: Repository) -> None:
    session = repo.create_session("Morning practice")
    assert session["entries"] == 0

    entry = repo.add_entry(session["id"], "HELLO", "open_palm", 0.94)
    assert entry["token"] == "HELLO"

    listed = repo.list_sessions()
    assert len(listed) == 1 and listed[0]["entries"] == 1
    assert repo.get_session(session["id"])["entries"] == 1

    exported = repo.export(session["id"])
    assert exported["text"] == "HELLO"
    assert exported["entries"][0]["shape"] == "open_palm"

    repo.delete_session(session["id"])
    assert repo.list_sessions() == []
    assert repo.entries(session["id"]) == []


def test_missing_session_is_a_typed_not_found(repo: Repository) -> None:
    with pytest.raises(NotFound):
        repo.get_session("nope")
    with pytest.raises(NotFound):
        repo.add_entry("nope", "HELLO", "open_palm", 0.9)
    with pytest.raises(NotFound):
        repo.delete_session("nope")


def test_purge_removes_everything(repo: Repository) -> None:
    for title in ("one", "two", "three"):
        repo.create_session(title)
    assert repo.purge_sessions() == 3
    assert repo.list_sessions() == []


def test_consent_defaults_to_off(repo: Repository) -> None:
    state = repo.consent("2026-12-1")
    assert state["datasetCapture"] is False
    assert state["updatedAt"] is None


def test_consent_round_trip(repo: Repository) -> None:
    repo.set_consent(True, "2026-12-1")
    assert repo.consent("2026-12-1")["datasetCapture"] is True
    repo.set_consent(False, "2026-12-1")
    assert repo.consent("2026-12-1")["datasetCapture"] is False


def test_samples_are_content_addressed_and_deduplicated(repo: Repository) -> None:
    data = png_bytes()
    first = repo.add_sample(
        label="open_palm", shape_id="open_palm", data=data, mime="image/png",
        width=320, height=240, consent_version="2026-12-1",
    )
    again = repo.add_sample(
        label="open_palm", shape_id="open_palm", data=data, mime="image/png",
        width=320, height=240, consent_version="2026-12-1",
    )

    assert first["duplicate"] is False
    assert again["duplicate"] is True
    assert repo.sample_counts() == {"open_palm": 1}
    stored = list((repo.dataset_dir).iterdir())
    assert len(stored) == 1
    # The filename is the hash, never anything the client supplied.
    assert stored[0].name == f"{first['sha256']}.png"


def test_label_cannot_escape_the_dataset_directory(repo: Repository) -> None:
    repo.add_sample(
        label="../../etc/passwd", shape_id=None, data=png_bytes(), mime="image/png",
        width=320, height=240, consent_version="2026-12-1",
    )
    for item in repo.dataset_dir.iterdir():
        assert item.parent == repo.dataset_dir


def test_delete_dataset_removes_rows_and_files(repo: Repository) -> None:
    repo.add_sample(
        label="ok_sign", shape_id="ok_sign", data=png_bytes(), mime="image/png",
        width=320, height=240, consent_version="2026-12-1",
    )
    assert repo.delete_dataset() >= 1
    assert repo.samples() == []
    assert list(repo.dataset_dir.iterdir()) == []


def test_model_promotion_requires_an_evaluation(repo: Repository) -> None:
    repo.register_model(model_id="m1", kind="geometry", status="candidate")
    with pytest.raises(AccsynError) as error:
        repo.promote("m1", min_samples=10, min_accuracy=0.8)
    assert error.value.code == "evaluation_required"


def test_model_promotion_enforces_both_gates(repo: Repository) -> None:
    repo.register_model(model_id="m1", kind="geometry", status="candidate")
    repo.record_evaluation(model_id="m1", dataset="unit", samples=5, top1=0.95)

    with pytest.raises(AccsynError) as too_few:
        repo.promote("m1", min_samples=10, min_accuracy=0.8)
    assert too_few.value.code == "insufficient_samples"

    repo.record_evaluation(model_id="m1", dataset="unit", samples=50, top1=0.51)
    with pytest.raises(AccsynError) as too_weak:
        repo.promote("m1", min_samples=10, min_accuracy=0.8)
    assert too_weak.value.code == "below_accuracy_gate"


def test_promotion_retires_the_previous_active_model(repo: Repository) -> None:
    repo.register_model(model_id="old", kind="geometry", status="active")
    repo.register_model(model_id="new", kind="geometry", status="candidate")
    repo.record_evaluation(model_id="new", dataset="unit", samples=60, top1=0.91)

    promoted = repo.promote("new", min_samples=10, min_accuracy=0.8)

    assert promoted["status"] == "active"
    assert repo.model("old")["status"] == "retired"
    assert repo.model("new")["latestEvaluation"]["samples"] == 60


def test_unknown_model_is_a_typed_not_found(repo: Repository) -> None:
    with pytest.raises(NotFound):
        repo.model("ghost")
