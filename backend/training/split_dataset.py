"""Leakage-resistant dataset splitting.

The inherited `split_data.py` had two defects that make its evaluation meaningless:

1. It split **files** at random. Consecutive stills from one recording are almost
   identical, so near-duplicates landed in both train and test and the reported
   accuracy measured memorisation.
2. It never checked for duplicate files, so an image copied into two folders
   appeared on both sides of the split.

This module splits **groups**, not files, and refuses to let a content hash appear
in more than one split.

Group inference
---------------
A group is "one recording session" — the unit that must not straddle splits. Two
sources, in order of preference:

* a ``groups.json`` mapping ``{"filename": "group-id"}`` supplied by the operator,
  which is what a capture tool should emit;
* otherwise a filename heuristic: the leading run of characters before the first
  digit boundary (``B_session3_frame017.jpg`` -> ``B_session3``). This is a
  conservative guess and is reported as such in the manifest.

Usage:
    python -m training.split_dataset --source data/raw --out data/split
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
from collections import defaultdict
from pathlib import Path

_SAFE_PARTICIPANT_RE = re.compile(r"\A[a-zA-Z0-9_-]{1,64}\Z")
_WINDOWS_RESERVED_NAMES = frozenset(
    {
        "CON",
        "PRN",
        "AUX",
        "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
    }
)

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def file_hash(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def infer_group(filename: str) -> str:
    """Best-effort session id from a filename; see the module docstring."""
    stem = Path(filename).stem
    cut = len(stem)
    for index, char in enumerate(stem):
        if char.isdigit():
            cut = index
            break
    group = stem[:cut].rstrip("_-.")
    return group or stem


def collect(source: Path, groups_file: Path | None) -> dict[str, list[tuple[Path, str, str]]]:
    """Return {class: [(path, sha256, group)]} with duplicates removed."""
    mapping: dict[str, str] = {}
    if groups_file and groups_file.exists():
        mapping = json.loads(groups_file.read_text(encoding="utf-8"))

    seen_hashes: dict[str, Path] = {}
    duplicates: list[tuple[Path, Path]] = []
    collected: dict[str, list[tuple[Path, str, str]]] = defaultdict(list)

    for class_dir in sorted(p for p in source.iterdir() if p.is_dir()):
        for image in sorted(class_dir.iterdir()):
            if image.suffix.lower() not in IMAGE_SUFFIXES:
                continue
            digest = file_hash(image)
            if digest in seen_hashes:
                duplicates.append((image, seen_hashes[digest]))
                continue
            seen_hashes[digest] = image
            group = mapping.get(image.name) or infer_group(image.name)
            collected[class_dir.name].append((image, digest, group))

    if duplicates:
        print(f"  dropped {len(duplicates)} byte-identical duplicate(s)")
    return collected


def split(source: Path, out: Path, *, train: float, val: float, test: float, seed: int) -> dict:
    if abs(train + val + test - 1.0) > 1e-6:
        raise ValueError("split ratios must sum to 1.0")

    groups_file = source / "groups.json"
    collected = collect(source, groups_file if groups_file.exists() else None)
    if not collected:
        raise SystemExit(f"no class folders with images found under {source}")

    rng = random.Random(seed)
    assignments: dict[str, str] = {}
    manifest: dict = {
        "seed": seed,
        "ratios": {"train": train, "val": val, "test": test},
        "groupsSource": "groups.json" if groups_file.exists() else "filename heuristic",
        "classes": {},
    }

    for class_name, entries in collected.items():
        by_group: dict[str, list[tuple[Path, str, str]]] = defaultdict(list)
        for entry in entries:
            by_group[entry[2]].append(entry)

        group_names = sorted(by_group)
        rng.shuffle(group_names)
        group_count = len(group_names)

        # Guarantee at least one group in val and test whenever the class has
        # enough groups; tiny classes otherwise collapse into train-only.
        n_test = max(1, round(group_count * test)) if group_count >= 3 else 0
        n_val = max(1, round(group_count * val)) if group_count >= 3 else 0
        if n_test + n_val >= group_count:
            n_test = 1 if group_count >= 3 else 0
            n_val = 1 if group_count >= 4 else 0

        test_groups = set(group_names[:n_test])
        val_groups = set(group_names[n_test : n_test + n_val])

        for group in group_names:
            split_name = "test" if group in test_groups else "val" if group in val_groups else "train"
            for path, _digest, _g in by_group[group]:
                assignments[str(path)] = split_name

        manifest["classes"][class_name] = {
            "images": len(entries),
            "groups": group_count,
            "train": sum(1 for g in group_names if g not in test_groups and g not in val_groups),
            "val": len(val_groups),
            "test": len(test_groups),
        }

    # Materialise the split as directory copies; training code reads directories.
    for split_name in ("train", "val", "test"):
        for class_name in collected:
            (out / split_name / class_name).mkdir(parents=True, exist_ok=True)

    copied = 0
    for class_name, entries in collected.items():
        for path, digest, _group in entries:
            split_name = assignments[str(path)]
            destination = out / split_name / class_name / path.name
            if not destination.exists():
                destination.write_bytes(path.read_bytes())
            copied += 1

    manifest["files"] = {Path(k).name if False else k: v for k, v in assignments.items()}
    manifest["copied"] = copied
    out.mkdir(parents=True, exist_ok=True)
    (out / "split_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Assert the invariant the whole exercise exists to protect.
    seen: dict[str, set[str]] = defaultdict(set)
    for class_name, entries in collected.items():
        for _path, digest, _group in entries:
            seen[digest].add(assignments[str(_path)])
    straddling = [d for d, splits in seen.items() if len(splits) > 1]
    assert not straddling, f"{len(straddling)} content hash(es) appear in more than one split"

    print(f"  wrote {copied} files to {out}")
    for split_name, ratio in (("train", train), ("val", val), ("test", test)):
        total = sum(len(list((out / split_name / c).glob("*"))) for c in collected)
        print(f"  {split_name:<5} {total:6d} files ({ratio:.0%} target)")
    return manifest


class SplitValidationError(ValueError):
    """Raised when a split violates participant independence, dedup, or coverage constraints."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _validate_participant_id(raw_id: object) -> str:
    if raw_id is None:
        raise SplitValidationError(
            "missing_participant_id", "Record missing required subject_id for splitting."
        )
    if (
        not isinstance(raw_id, str)
        or not _SAFE_PARTICIPANT_RE.fullmatch(raw_id)
        or raw_id.upper() in _WINDOWS_RESERVED_NAMES
    ):
        raise SplitValidationError(
            "invalid_participant_id",
            f"Participant subject_id {raw_id!r} must match ASCII [a-zA-Z0-9_-] (1..64 chars).",
        )
    return raw_id


def _feature_collision_check(
    split_buckets: dict[str, list[dict]],
    *,
    near_duplicate_threshold: float,
) -> None:
    """Reject near-identical canonical poses straddling different splits."""
    import numpy as np

    split_names = ("train", "val", "test")
    entries_by_split: dict[str, list[tuple[str, str, np.ndarray]]] = {}
    for sname in split_names:
        items: list[tuple[str, str, np.ndarray]] = []
        for rec in split_buckets[sname]:
            vec = rec.get("feature_vector")
            if vec and len(vec) >= 63:
                items.append(
                    (
                        str(rec.get("sample_id", "")),
                        str(rec.get("label", "")),
                        np.asarray(vec[:63], dtype=np.float32),
                    )
                )
        entries_by_split[sname] = items

    for i, s1 in enumerate(split_names):
        for s2 in split_names[i + 1 :]:
            for sid1, lbl1, v1 in entries_by_split[s1]:
                for sid2, lbl2, v2 in entries_by_split[s2]:
                    dist = float(np.linalg.norm(v1 - v2) / np.sqrt(63.0))
                    if dist < near_duplicate_threshold:
                        raise SplitValidationError(
                            "near_duplicate_leakage",
                            (
                                f"Near-duplicate landmark pose across '{s1}' ({sid1}, {lbl1}) and "
                                f"'{s2}' ({sid2}, {lbl2}): distance={dist:.5f} < {near_duplicate_threshold}."
                            ),
                        )


def validate_split_integrity(
    splits: dict[str, list[dict]],
    *,
    expected_classes: set[str] | None = None,
    require_full_class_coverage: bool = False,
    near_duplicate_threshold: float = 0.0,
    imbalance_ratio_warn: float = 5.0,
) -> dict:
    """Enforce participant independence, duplicate exclusion, coverage & class balance checks."""
    from collections import Counter

    for key in ("train", "val", "test"):
        if not splits.get(key):
            raise SplitValidationError("empty_split", f"Split '{key}' contains 0 samples.")

    subj_sets: dict[str, set[str]] = {}
    for k in ("train", "val", "test"):
        subjs: set[str] = set()
        for r in splits[k]:
            subjs.add(_validate_participant_id(r.get("subject_id")))
        subj_sets[k] = subjs

    for s1, s2 in (("train", "val"), ("train", "test"), ("val", "test")):
        overlap = subj_sets[s1] & subj_sets[s2]
        if overlap:
            raise SplitValidationError(
                "participant_leakage",
                f"Participant leakage between '{s1}' and '{s2}': {sorted(overlap)}.",
            )

    # Check sample_id and content SHA-256 disjunction
    id_sets = {
        k: {str(r.get("sample_id")) for r in splits[k] if r.get("sample_id")}
        for k in ("train", "val", "test")
    }
    sha_sets = {
        k: {str(r.get("image_sha256")) for r in splits[k] if r.get("image_sha256")}
        for k in ("train", "val", "test")
    }
    for s1, s2 in (("train", "val"), ("train", "test"), ("val", "test")):
        if id_sets[s1] & id_sets[s2]:
            raise SplitValidationError(
                "duplicate_sample_leakage",
                f"Sample IDs straddle '{s1}' and '{s2}': {sorted(id_sets[s1] & id_sets[s2])}.",
            )
        if sha_sets[s1] & sha_sets[s2]:
            raise SplitValidationError(
                "duplicate_sample_leakage",
                f"Content image SHA-256 digests straddle '{s1}' and '{s2}'.",
            )

    if near_duplicate_threshold > 0.0:
        _feature_collision_check(splits, near_duplicate_threshold=near_duplicate_threshold)

    train_classes = {str(r["label"]) for r in splits["train"]}
    val_classes = {str(r["label"]) for r in splits["val"]}
    test_classes = {str(r["label"]) for r in splits["test"]}
    target_classes = set(expected_classes) if expected_classes is not None else train_classes

    missing_val = sorted(target_classes - val_classes)
    missing_test = sorted(target_classes - test_classes)
    missing_train = sorted(target_classes - train_classes)
    if require_full_class_coverage and (missing_train or missing_val or missing_test):
        raise SplitValidationError(
            "incomplete_class_coverage",
            (
                f"Split does not cover all classes across train/val/test: "
                f"missing_train={missing_train}, missing_val={missing_val}, missing_test={missing_test}."
            ),
        )

    all_records = splits["train"] + splits["val"] + splits["test"]
    counts = dict(sorted(Counter(str(r["label"]) for r in all_records).items()))
    min_c = min(counts.values())
    max_c = max(counts.values())
    imbalance_ratio = round(max_c / max(1, min_c), 3)

    participants_per_class: dict[str, set[str]] = defaultdict(set)
    for r in all_records:
        participants_per_class[str(r["label"])].add(str(r["subject_id"]))
    underrepresented_classes = sorted(
        cls for cls, pset in participants_per_class.items() if len(pset) < 3
    )

    assignment_pairs = []
    for sname in ("train", "val", "test"):
        for r in splits[sname]:
            stable_key = (
                f"{r.get('subject_id', '')}:{r.get('label', '')}:"
                f"{r.get('image_sha256') or r.get('sample_id', '')}"
            )
            assignment_pairs.append(f"{stable_key}:{sname}")
    split_version_id = "spl_" + hashlib.sha256(
        "\n".join(sorted(assignment_pairs)).encode("utf-8")
    ).hexdigest()[:12]

    return {
        "valid": True,
        "split_version_id": split_version_id,
        "participants": {k: len(v) for k, v in subj_sets.items()},
        "samples": {k: len(splits[k]) for k in ("train", "val", "test")},
        "class_coverage": {
            "train": sorted(train_classes),
            "val": sorted(val_classes),
            "test": sorted(test_classes),
            "missing_val": missing_val,
            "missing_test": missing_test,
        },
        "class_distribution": counts,
        "participants_per_class": {
            cls: len(pset) for cls, pset in sorted(participants_per_class.items())
        },
        "underrepresented_classes": underrepresented_classes,
        "imbalance_ratio": imbalance_ratio,
        "imbalanced_warning": imbalance_ratio > imbalance_ratio_warn,
    }


def split_participant_independent(
    records: list[dict],
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
    *,
    expected_classes: set[str] | None = None,
    require_full_class_coverage: bool = False,
    near_duplicate_threshold: float = 0.015,
    imbalance_ratio_warn: float = 5.0,
) -> dict:
    """Partition records strictly by ``subject_id`` with deterministic distribution optimization."""
    if abs(train_ratio + val_ratio + test_ratio - 1.0) > 1e-6:
        raise SplitValidationError("invalid_ratios", "Split ratios must sum to 1.0.")
    if train_ratio <= 0 or val_ratio <= 0 or test_ratio <= 0:
        raise SplitValidationError("invalid_ratios", "All split ratios must be strictly > 0.")
    if len(records) < 6:
        raise SplitValidationError(
            "insufficient_samples", "At least 6 records are required for train/val/test splits."
        )

    by_subject: dict[str, list[dict]] = defaultdict(list)
    for rec in records:
        sid = _validate_participant_id(rec.get("subject_id"))
        by_subject[sid].append(rec)

    subjects = sorted(by_subject.keys())
    if len(subjects) < 3:
        raise SplitValidationError(
            "insufficient_participants",
            (
                f"Participant-independent 3-way split requires at least 3 distinct participants; "
                f"found {len(subjects)} ({subjects})."
            ),
        )

    all_labels = {str(r["label"]) for r in records}
    if len(all_labels) < 2:
        raise SplitValidationError(
            "insufficient_classes", "At least 2 distinct classes are required for evaluation."
        )

    # Determine feasible integer participant counts per split matching requested ratios
    n_subj = len(subjects)
    n_test = max(1, round(n_subj * test_ratio))
    n_val = max(1, round(n_subj * val_ratio))
    if n_test + n_val >= n_subj:
        n_test = 1
        n_val = 1
    n_train = n_subj - n_val - n_test
    if n_train < 1:
        raise SplitValidationError(
            "insufficient_participants",
            "Cannot allocate at least 1 participant each to train, val, and test.",
        )

    # Search deterministically over candidate permutations to maximize class coverage
    # across train/val/test and match desired label proportions.
    rng = random.Random(seed)
    total_count = len(records)
    trials = 1 if n_subj <= 2 else min(200, max(24, n_subj * 12))

    best_score: tuple[int, float] | None = None
    best_split_subjects: tuple[list[str], list[str], list[str]] | None = None

    for _ in range(trials):
        perm = list(subjects)
        rng.shuffle(perm)
        tr_sub = perm[:n_train]
        va_sub = perm[n_train : n_train + n_val]
        te_sub = perm[n_train + n_val :]

        tr_cls = {str(r["label"]) for s in tr_sub for r in by_subject[s]}
        va_cls = {str(r["label"]) for s in va_sub for r in by_subject[s]}
        te_cls = {str(r["label"]) for s in te_sub for r in by_subject[s]}

        coverage_score = len(tr_cls) * 3 + len(va_cls) * 2 + len(te_cls) * 2
        tr_frac = sum(len(by_subject[s]) for s in tr_sub) / total_count
        va_frac = sum(len(by_subject[s]) for s in va_sub) / total_count
        te_frac = sum(len(by_subject[s]) for s in te_sub) / total_count
        dist_err = -(abs(tr_frac - train_ratio) + abs(va_frac - val_ratio) + abs(te_frac - test_ratio))
        candidate_score = (coverage_score, dist_err)
        if best_score is None or candidate_score > best_score:
            best_score = candidate_score
            best_split_subjects = (tr_sub, va_sub, te_sub)

    assert best_split_subjects is not None
    tr_sub, va_sub, te_sub = best_split_subjects
    splits = {
        "strategy": "strict_participant_group_split",
        "train": [r for s in sorted(tr_sub) for r in by_subject[s]],
        "val": [r for s in sorted(va_sub) for r in by_subject[s]],
        "test": [r for s in sorted(te_sub) for r in by_subject[s]],
    }
    report = validate_split_integrity(
        splits,
        expected_classes=expected_classes,
        require_full_class_coverage=require_full_class_coverage,
        near_duplicate_threshold=near_duplicate_threshold,
        imbalance_ratio_warn=imbalance_ratio_warn,
    )
    splits["validation"] = report
    return splits


def split_feature_records(
    records: list[dict],
    train_ratio: float = 0.7,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
    *,
    near_duplicate_threshold: float = 0.0,
    require_full_class_coverage: bool = False,
) -> dict:
    """Split manifest feature records with strict participant (subject_id) isolation."""
    return split_participant_independent(
        records,
        train_ratio=train_ratio,
        val_ratio=val_ratio,
        test_ratio=test_ratio,
        seed=seed,
        near_duplicate_threshold=near_duplicate_threshold,
        require_full_class_coverage=require_full_class_coverage,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Grouped, duplicate-aware dataset split")
    parser.add_argument("--source", required=True)
    parser.add_argument("--out", default="data/split")
    parser.add_argument("--train", type=float, default=0.8)
    parser.add_argument("--val", type=float, default=0.1)
    parser.add_argument("--test", type=float, default=0.1)
    parser.add_argument("--seed", type=int, default=1337)
    args = parser.parse_args()

    split(
        Path(args.source),
        Path(args.out),
        train=args.train,
        val=args.val,
        test=args.test,
        seed=args.seed,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

