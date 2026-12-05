"""Reproducible evaluation of the Accio SignSync recognition engine.

What this tool measures
-----------------------
1. **Conformance** — for each of the twelve supported shapes, does a generated
   pose with known joint angles get that shape's name back?
2. **Invariance** — does the same pose survive translation, scaling and ±15°
   rotation?
3. **Rejection** — are random point clouds and collapsed landmarks refused
   rather than named?
4. **Latency** — wall-clock time of the classifier on landmark input, and of the
   detector on a real 640x480 frame when the landmark model is present.

What it deliberately does not measure
-------------------------------------
Accuracy on photographs of real hands. That needs a labelled image set, and
inventing one would turn a conformance check into a false accuracy claim. Point
``--images`` at a folder of ``<label>/<file>.jpg`` and the tool will measure it
for real, writing the same report shape.

Usage
-----
    python tools/evaluate.py                      # writes docs/indep/EVALUATION.json
    python tools/evaluate.py --images path/to/set # adds real-photo accuracy
"""

from __future__ import annotations

import argparse
import json
import platform
import statistics
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from accsyn import __version__  # noqa: E402
from accsyn.conformance import POSES, make_hand  # noqa: E402
from accsyn.geometry import (  # noqa: E402
    MARGIN_GATE,
    SCORE_GATE,
    SHAPES,
    classify,
)

FRAME = 1000


def _git_commit() -> str:
    try:
        return subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=BACKEND,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except Exception:
        return "unknown"


def _percentile(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round(fraction * (len(ordered) - 1)))))
    return round(ordered[index], 3)


def conformance() -> dict:
    results = {}
    recognised = 0
    for name in sorted(POSES):
        reading = classify(make_hand(**POSES[name]), FRAME, FRAME)
        hit = reading.state == "recognised" and reading.shape is not None and reading.shape.id == name
        recognised += int(hit)
        results[name] = {
            "expected": name,
            "state": reading.state,
            "predicted": reading.shape.id if reading.shape else (reading.alternatives[0].shape.id if reading.alternatives else None),
            "score": round(reading.score, 4),
            "margin": round(reading.margin, 4),
            "correct": hit,
        }
    return {
        "total": len(POSES),
        "correct": recognised,
        "accuracy": round(recognised / len(POSES), 4),
        "perShape": results,
    }


def invariance() -> dict:
    transforms = {
        "rotate+15": {"rotate_deg": 15},
        "rotate-15": {"rotate_deg": -15},
        "scale0.55": {"scale": 0.55},
        "scale1.8": {"scale": 1.8},
        "translate": {"translate": (0.18, -0.12)},
    }
    failures = []
    total = 0
    passed = 0
    for name in sorted(POSES):
        for label, transform in transforms.items():
            total += 1
            reading = classify(make_hand(**POSES[name], **transform), FRAME, FRAME)
            ok = reading.state == "recognised" and reading.shape is not None and reading.shape.id == name
            passed += int(ok)
            if not ok:
                failures.append({"shape": name, "transform": label, "state": reading.state})
    return {
        "total": total,
        "passed": passed,
        "rate": round(passed / total, 4),
        "failures": failures,
    }


def rejection() -> dict:
    random_refused = 0
    seeds = list(range(20))
    for seed in seeds:
        rng = np.random.default_rng(seed)
        cloud = np.clip(rng.normal(0.5, 0.18, size=(21, 3)), 0.01, 0.99)
        random_refused += int(classify(cloud, FRAME, FRAME).state != "recognised")

    collapsed = make_hand(**POSES["open_palm"])
    collapsed[[6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20]] = collapsed[9]
    collapsed_state = classify(collapsed, FRAME, FRAME).state

    return {
        "randomClouds": {"total": len(seeds), "refused": random_refused},
        "collapsedHand": {"state": collapsed_state, "refused": collapsed_state != "recognised"},
    }


def latency(iterations: int = 300) -> dict:
    points = make_hand(**POSES["open_palm"])
    for _ in range(5):  # warm-up, excluded from the sample
        classify(points, 640, 480)

    samples = []
    for _ in range(iterations):
        started = time.perf_counter()
        classify(points, 640, 480)
        samples.append((time.perf_counter() - started) * 1000.0)

    summary = {
        "classify": {
            "n": iterations,
            "p50Ms": _percentile(samples, 0.50),
            "p95Ms": _percentile(samples, 0.95),
            "meanMs": round(statistics.fmean(samples), 3),
            "maxMs": round(max(samples), 3),
        }
    }

    model = BACKEND / "models" / "hand_landmarker.task"
    if model.is_file():
        try:
            from accsyn.landmarks import LandmarkEngine

            engine = LandmarkEngine(model)
            frame = np.full((480, 640, 3), 220, dtype=np.uint8)
            for _ in range(3):
                engine.detect(frame)
            detect_samples = []
            detected = None
            for _ in range(30):
                started = time.perf_counter()
                observation = engine.detect(frame)
                detect_samples.append((time.perf_counter() - started) * 1000.0)
                detected = observation.present
            engine.close()
            summary["detect"] = {
                "n": len(detect_samples),
                "p50Ms": _percentile(detect_samples, 0.50),
                "p95Ms": _percentile(detect_samples, 0.95),
                "frame": "640x480 blank",
                "handDetected": bool(detected),
                "note": (
                    "Detector pass on a blank frame; it bounds detector cost but does not "
                    "include a hand to find." if not detected else "A hand was detected in the frame."
                ),
            }
        except Exception as exc:  # pragma: no cover - environment dependent
            summary["detect"] = {"error": str(exc)}
    else:
        summary["detect"] = {"skipped": "landmark model not present"}

    return summary


def image_accuracy(folder: Path) -> dict:
    """Measure real-photo accuracy from ``<label>/<image>`` folders."""

    from accsyn.imaging import decode_image
    from accsyn.landmarks import LandmarkEngine

    model = BACKEND / "models" / "hand_landmarker.task"
    if not model.is_file():
        return {"error": "landmark model not present"}

    engine = LandmarkEngine(model)
    per_class: dict[str, dict[str, int]] = {}
    confusion: dict[str, dict[str, int]] = {}
    correct = 0
    total = 0
    no_hand = 0

    try:
        for label_dir in sorted(path for path in folder.iterdir() if path.is_dir()):
            label = label_dir.name
            per_class.setdefault(label, {"total": 0, "correct": 0})
            for image_path in sorted(label_dir.glob("*")):
                if image_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
                    continue
                total += 1
                per_class[label]["total"] += 1
                raw = image_path.read_bytes()
                rgb, _ = decode_image(
                    raw, max_bytes=20_000_000, max_pixels=30_000_000,
                    allowed=("image/png", "image/jpeg", "image/webp", "image/bmp"),
                )
                observation = engine.detect(rgb)
                if not observation.present:
                    no_hand += 1
                    predicted = "no_hand"
                else:
                    reading = classify(
                        observation.points, rgb.shape[1], rgb.shape[0],
                        score_gate=SCORE_GATE, margin_gate=MARGIN_GATE,
                    )
                    predicted = reading.shape.id if reading.shape else reading.reason or reading.state
                confusion.setdefault(label, {})
                confusion[label][predicted] = confusion[label].get(predicted, 0) + 1
                if predicted == label:
                    correct += 1
                    per_class[label]["correct"] += 1
    finally:
        engine.close()

    return {
        "dataset": str(folder),
        "total": total,
        "correct": correct,
        "accuracy": round(correct / total, 4) if total else 0.0,
        "noHand": no_hand,
        "perClass": {
            label: {**values, "accuracy": round(values["correct"] / values["total"], 4) if values["total"] else 0.0}
            for label, values in per_class.items()
        },
        "confusion": confusion,
        "note": "Measured with the detector and the shipped gates. Not re-tuned on this set.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate the Accio SignSync engine.")
    parser.add_argument("--images", type=Path, default=None, help="folder of <label>/<image>")
    parser.add_argument("--output", type=Path, default=BACKEND.parent.parent / "docs" / "indep" / "EVALUATION.json")
    parser.add_argument("--iterations", type=int, default=300)
    args = parser.parse_args()

    report = {
        "engine": "accsyn-geometry-v1",
        "version": __version__,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "gitCommit": _git_commit(),
        "environment": {
            "python": platform.python_version(),
            "platform": platform.platform(),
            "numpy": np.__version__,
        },
        "gates": {"score": SCORE_GATE, "margin": MARGIN_GATE},
        "vocabulary": [shape.id for shape in SHAPES],
        "conformance": conformance(),
        "invariance": invariance(),
        "rejection": rejection(),
        "latency": latency(args.iterations),
        "realPhotoAccuracy": image_accuracy(args.images) if args.images else {
            "status": "not measured",
            "why": "no labelled image set was supplied",
            "howToMeasure": "python tools/evaluate.py --images <folder with <label>/<image>>",
        },
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    conformance_result = report["conformance"]
    print(f"conformance   {conformance_result['correct']}/{conformance_result['total']}")
    print(f"invariance    {report['invariance']['passed']}/{report['invariance']['total']}")
    print(f"random refused {report['rejection']['randomClouds']['refused']}/{report['rejection']['randomClouds']['total']}")
    print(f"classify p50  {report['latency']['classify']['p50Ms']} ms")
    if "detect" in report["latency"] and "p50Ms" in report["latency"]["detect"]:
        print(f"detect p50    {report['latency']['detect']['p50Ms']} ms")
    print(f"written       {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
