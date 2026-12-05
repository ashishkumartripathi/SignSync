"""Guards that keep this build independent of the neighbouring implementation.

These are not style checks. The product claim is that this tree runs on its own;
that claim is only true while no module imports the sibling application, no
default path points into it, and no environment variable from its namespace is
read. A test is the cheapest way to keep that true.
"""

from __future__ import annotations

import ast
from pathlib import Path

PACKAGE = Path(__file__).resolve().parent.parent / "accsyn"
PROJECT_ROOT = PACKAGE.parent.parent  # product/

#: Anything in this set would mean this build depends on the other one.
FORBIDDEN_IMPORT_PREFIXES = ("app", "backend", "legacy", "training")


def _modules() -> list[Path]:
    return sorted(PACKAGE.rglob("*.py"))


def test_package_has_modules() -> None:
    assert len(_modules()) >= 7


def test_no_module_imports_the_sibling_application() -> None:
    offenders: list[str] = []
    for path in _modules():
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""]
            else:
                continue
            for name in names:
                root = name.split(".")[0]
                if root in FORBIDDEN_IMPORT_PREFIXES:
                    offenders.append(f"{path.name}: {name}")
    assert offenders == [], f"sibling imports found: {offenders}"


def test_only_the_accsyn_environment_namespace_is_read() -> None:
    offenders: list[str] = []
    for path in _modules():
        text = path.read_text(encoding="utf-8")
        for marker in ('os.environ.get("SIGNARY', 'os.environ["SIGNARY', "ACCIO_DB_PATH", "ANTIGRAVITY_"):
            if marker in text:
                offenders.append(f"{path.name}: {marker}")
    assert offenders == [], f"foreign configuration read: {offenders}"


def test_default_paths_stay_inside_the_product_tree() -> None:
    from accsyn.config import load_settings

    settings = load_settings()
    root = PROJECT_ROOT.resolve()

    for candidate in (
        settings.database_path,
        settings.dataset_dir,
        settings.landmark_model,
        settings.var_dir,
    ):
        resolved = Path(candidate).resolve()
        assert root in resolved.parents or resolved == root, f"{resolved} escapes {root}"


def test_no_training_stack_in_runtime_requirements() -> None:
    raw = (PACKAGE.parent / "requirements.txt").read_text(encoding="utf-8")
    requirements = "\n".join(
        line for line in raw.splitlines() if not line.strip().startswith("#")
    ).lower()

    assert "tensorflow" not in requirements
    assert "keras" not in requirements
    assert "mediapipe" in requirements  # the one third-party vision dependency


def test_engine_and_detector_do_not_import_the_web_framework() -> None:
    """The recognition core must be usable outside the API (scripts, notebooks)."""

    for name in ("geometry.py", "landmarks.py", "imaging.py"):
        text = (PACKAGE / name).read_text(encoding="utf-8")
        assert "fastapi" not in text, f"{name} couples the core to the web layer"
