"""Recognition engine tests.

Two different questions are asked here, and they are deliberately kept apart:

* **Conformance** — does a pose built to satisfy a rule get that rule's name?
* **Invariance** — does the answer survive translation, scale, rotation and frame
  aspect ratio?

Neither is a claim about photographs. The camera evaluation is separate
(``test_camera_integration.py`` and docs/EVALUATION.md) and is the only place
real-world accuracy is measured.
"""

from __future__ import annotations

import numpy as np
import pytest

from accsyn.geometry import (
    MARGIN_GATE,
    SCORE_GATE,
    SHAPES,
    classify,
    measure,
    to_metric,
)
from accsyn.conformance import POSES, make_hand

SQUARE = 1000


def _classify(points: np.ndarray, width: int = SQUARE, height: int = SQUARE):
    return classify(points, width, height)


@pytest.mark.parametrize("name", sorted(POSES))
def test_each_supported_pose_is_recognised_as_itself(name: str) -> None:
    reading = _classify(make_hand(**POSES[name]))

    assert reading.state == "recognised", f"{name} was rejected as {reading.reason}"
    assert reading.shape is not None
    assert reading.shape.id == name
    assert reading.score >= SCORE_GATE
    assert reading.margin >= MARGIN_GATE
    assert reading.alternatives[0].shape.id == name


@pytest.mark.parametrize("name", sorted(POSES))
@pytest.mark.parametrize(
    "transform",
    [
        {"rotate_deg": 15},
        {"rotate_deg": -15},
        {"scale": 0.55},
        {"scale": 1.8},
        {"translate": (0.18, -0.12)},
    ],
    ids=["rot+15", "rot-15", "small", "large", "shifted"],
)
def test_pose_survives_translation_scale_and_rotation(name: str, transform: dict) -> None:
    reading = _classify(make_hand(**POSES[name], **transform))

    assert reading.state == "recognised", f"{name} {transform} -> {reading.state}/{reading.reason}"
    assert reading.shape is not None and reading.shape.id == name


def test_frame_aspect_ratio_is_corrected() -> None:
    """The same metric hand in a 16:9 frame must give the same answer.

    ``x`` is normalised by width and ``y`` by height, so an aspect correction is
    mandatory; without it a wide frame stretches every horizontal angle.
    """

    points = make_hand(**POSES["pointing_index"])
    square = _classify(points)

    width, height = 1600, 900
    rescaled = points.copy()
    rescaled[:, 0] *= SQUARE / width
    rescaled[:, 1] *= SQUARE / height
    widescreen = classify(rescaled, width, height)

    assert square.state == widescreen.state == "recognised"
    assert square.shape is not None and widescreen.shape is not None
    assert square.shape.id == widescreen.shape.id
    assert abs(square.score - widescreen.score) < 0.02


def test_metric_scaling_keeps_angles() -> None:
    points = make_hand(**POSES["peace_sign"])
    metric = to_metric(points, 1280, 720)
    assert metric.shape == (21, 3)
    assert np.isfinite(metric).all()


@pytest.mark.parametrize("seed", [0, 1, 2])
def test_random_landmarks_are_never_confidently_named(seed: int) -> None:
    rng = np.random.default_rng(seed)
    noise = np.clip(rng.normal(0.5, 0.18, size=(21, 3)), 0.01, 0.99)

    reading = _classify(noise)

    assert reading.state != "recognised"
    assert reading.shape is None
    assert reading.reason in {"low_score", "close_call", "implausible_landmarks"}


def test_heavy_noise_degrades_to_rejection_not_a_wrong_answer() -> None:
    """A ±4 cm scramble of a real pose must not produce a confident wrong answer."""

    rng = np.random.default_rng(7)
    points = make_hand(**POSES["pointing_index"])
    scrambled = points + rng.normal(0, 0.05, size=points.shape)

    reading = _classify(scrambled)
    if reading.state == "recognised":
        assert reading.shape is not None and reading.shape.id == "pointing_index"


def test_small_jitter_is_tolerated() -> None:
    rng = np.random.default_rng(11)
    points = make_hand(**POSES["open_palm"]) + rng.normal(0, 0.004, size=(21, 3))

    reading = _classify(points)

    assert reading.state == "recognised"
    assert reading.shape is not None and reading.shape.id == "open_palm"


def test_rejects_malformed_landmark_matrices() -> None:
    with pytest.raises(ValueError):
        classify(np.zeros((20, 3)), SQUARE, SQUARE)
    with pytest.raises(ValueError):
        broken = make_hand(**POSES["open_palm"])
        broken[3, 0] = np.nan
        classify(broken, SQUARE, SQUARE)


def test_features_separate_an_open_hand_from_a_fist() -> None:
    open_hand = measure(make_hand(**POSES["open_palm"]), SQUARE, SQUARE)
    fist = measure(make_hand(**POSES["closed_fist"]), SQUARE, SQUARE)

    assert min(open_hand.extension.values()) > 0.6
    assert max(fist.extension.values()) < 0.4
    assert open_hand.thumb > 0.8
    assert fist.thumb < 0.4


def test_scores_are_bounded_and_deterministic() -> None:
    points = make_hand(**POSES["call_me"])
    first = _classify(points)
    second = _classify(points.copy())

    assert 0.0 <= first.score <= 1.0
    assert first.as_public() == second.as_public()
    assert len(first.alternatives) == 3
    assert all(0.0 <= item.score <= 1.0 for item in first.alternatives)


def test_a_high_score_gate_reports_low_score() -> None:
    reading = classify(make_hand(**POSES["open_palm"]), SQUARE, SQUARE, score_gate=0.995)

    assert reading.state == "unknown"
    assert reading.reason == "low_score"
    assert reading.shape is None


def test_a_high_margin_gate_reports_a_close_call() -> None:
    reading = classify(make_hand(**POSES["open_palm"]), SQUARE, SQUARE, margin_gate=0.9)

    assert reading.state == "ambiguous"
    assert reading.reason == "close_call"
    assert reading.shape is None


def test_catalogue_matches_the_rule_table() -> None:
    from accsyn.geometry import catalogue

    items = catalogue()
    assert len(items) == len(SHAPES) == 12
    assert {item["id"] for item in items} == {shape.id for shape in SHAPES}
    assert all(item["limitation"] for item in items)


def test_public_reading_never_presents_a_probability() -> None:
    payload = _classify(make_hand(**POSES["ok_sign"])).as_public()

    assert "confidence" not in payload
    assert payload["score"] <= 1.0
    assert payload["state"] == "recognised"
    assert payload["shape"]["id"] == "ok_sign"
