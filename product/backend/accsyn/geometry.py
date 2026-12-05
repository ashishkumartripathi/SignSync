"""Handshape classification from 21 landmarks — the recognition engine.

Why geometry instead of a trained classifier
--------------------------------------------
The product claims to read a small, closed set of static handshapes. A learned
model can serve that claim, but it makes every failure opaque: a wrong answer
arrives as a single number with no explanation. A rule engine over measured
joint angles can be read, argued about and tested case by case, and it has no
training artefact to go stale. The cost is that it only covers shapes somebody
wrote a rule for — which is exactly the capability contract this product makes.

Coordinate handling
-------------------
MediaPipe returns ``x`` and ``y`` normalised by frame width and height, and a
relative ``z``. Multiplying by the frame size puts all three axes in one metric;
without that, a 16:9 frame would make every horizontal distance look smaller
than it is and the angle measurements would drift with aspect ratio.

Every feature below is a ratio or an angle, so it is invariant to where the hand
is, how big it is in frame, and — except for the two thumb-direction rules — how
the hand is rotated.

What this engine cannot do
--------------------------
It reads one hand, one frame, at a time. It has no notion of motion, of two
hands together, of grammar, or of the many signs that differ only in movement.
Those are not "unsupported for now"; they are outside the contract, and the API
says so in ``/capabilities``.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20

#: name -> (mcp, pip, dip, tip)
FINGERS: dict[str, tuple[int, int, int, int]] = {
    "index": (INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP),
    "middle": (MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP),
    "ring": (RING_MCP, RING_PIP, RING_DIP, RING_TIP),
    "pinky": (PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP),
}


@dataclass(frozen=True, slots=True)
class Shape:
    """One supported static handshape and the reason it can be missed."""

    id: str
    token: str
    label: str
    description: str
    limitation: str


SHAPES: tuple[Shape, ...] = (
    Shape("open_palm", "HELLO", "Open palm", "All five digits extended and spread.", "Fingers held together lose the spread cue."),
    Shape("closed_fist", "STOP", "Closed fist", "All four fingers curled, thumb folded in.", "A side-on view can hide a protruding thumb."),
    Shape("thumbs_up", "YES", "Thumb up", "Thumb extended upward, fingers curled.", "Depends on the hand being upright in frame."),
    Shape("thumbs_down", "NO", "Thumb down", "Thumb extended downward, fingers curled.", "Depends on the hand being upright in frame."),
    Shape("ok_sign", "OK", "Pinch", "Thumb and index tips together, three fingers up.", "Needs a visible gap between thumb and index."),
    Shape("peace_sign", "PEACE", "Peace", "Index and middle extended and separated.", "Fingers pressed together read as a single point."),
    Shape("pointing_index", "POINT", "Point", "Index extended, all others curled.", "Foreshortening when pointing at the lens."),
    Shape("three_fingers", "THREE", "Three", "Index, middle and ring extended; thumb tucked.", "A loose thumb breaks the tuck condition."),
    Shape("four_fingers", "FOUR", "Four", "Four fingers extended, thumb folded across.", "Thumb position is the deciding factor."),
    Shape("i_love_you", "LOVE", "I love you", "Thumb, index and pinky extended.", "Needs the ring and middle to stay clearly curled."),
    Shape("call_me", "CALL", "Call me", "Thumb and pinky extended, three curled.", "A half-curled pinky reads as a fist."),
    Shape("l_sign", " ", "L", "Thumb and index at right angles, others curled.", "Also the word separator in the transcript."),
)

SHAPE_BY_ID: dict[str, Shape] = {shape.id: shape for shape in SHAPES}

#: Rule gate over rule satisfaction (0..1). Not a probability.
SCORE_GATE = 0.85
#: Required separation between the best and the runner-up rule.
MARGIN_GATE = 0.06

# Landmark indices are fixed by the MediaPipe hand topology; the tuple below is
# the single place that knowledge appears.
_FINGER_ORDER = ("index", "middle", "ring", "pinky")


def _clip01(value: float) -> float:
    return float(min(1.0, max(0.0, value)))


def _rising(value: float, low: float, high: float) -> float:
    """0 at ``low``, 1 at ``high``, linear between."""

    if high <= low:  # pragma: no cover - guarded by callers
        return 1.0 if value >= high else 0.0
    return _clip01((value - low) / (high - low))


def _falling(value: float, low: float, high: float) -> float:
    return 1.0 - _rising(value, low, high)


def _unit(vector: np.ndarray) -> np.ndarray:
    length = float(np.linalg.norm(vector))
    return vector / length if length > 1e-9 else np.zeros(3)


def _angle(a: np.ndarray, b: np.ndarray) -> float:
    """Angle between two vectors, in radians, robust to zero-length input."""

    cosine = float(np.dot(_unit(a), _unit(b)))
    return float(np.arccos(min(1.0, max(-1.0, cosine))))


def to_metric(points: np.ndarray, width: int, height: int) -> np.ndarray:
    """Scale normalised landmarks onto one metric so angles are aspect-correct."""

    metric = np.asarray(points, dtype=float).reshape(21, 3).copy()
    metric[:, 0] *= float(max(1, width))
    metric[:, 1] *= float(max(1, height))
    metric[:, 2] *= float(max(1, width))
    return metric


@dataclass(frozen=True, slots=True)
class Features:
    """Every measurement the rules are allowed to look at."""

    extension: dict[str, float]
    thumb: float
    pinch: float
    thumb_offset: float
    thumb_centre: float
    spread_index_middle: float
    thumb_index_angle: float
    thumb_upright: float
    palm: float

    def as_public(self) -> dict:
        return {
            "extension": {k: round(v, 3) for k, v in self.extension.items()},
            "thumb": round(self.thumb, 3),
            "pinch": round(self.pinch, 3),
            "thumbAxisOffset": round(self.thumb_offset, 3),
            "thumbToPalm": round(self.thumb_centre, 3),
            "spreadIndexMiddle": round(self.spread_index_middle, 3),
            "thumbIndexAngle": round(self.thumb_index_angle, 3),
            "thumbUpright": round(self.thumb_upright, 3),
        }


def measure(points: np.ndarray, width: int, height: int) -> Features:
    """Turn 21 landmarks into the feature set the rules use."""

    p = to_metric(points, width, height)
    palm = float(np.linalg.norm(p[MIDDLE_MCP] - p[WRIST])) or 1.0

    extension: dict[str, float] = {}
    for name, (mcp, pip, _dip, tip) in FINGERS.items():
        reach = float(np.linalg.norm(p[tip] - p[WRIST])) / (float(np.linalg.norm(p[mcp] - p[WRIST])) or 1.0)
        straight = _angle(p[mcp] - p[pip], p[tip] - p[pip]) / np.pi
        extension[name] = _clip01(
            0.60 * _rising(reach, 1.15, 2.05) + 0.40 * _rising(straight, 0.70, 0.95)
        )

    thumb_reach = float(np.linalg.norm(p[THUMB_TIP] - p[WRIST])) / palm
    # Joint angles carry most of the signal. Reach alone was misleading: a thumb
    # extended straight down starts near the wrist, so its tip is close to it even
    # though the thumb is perfectly straight. Both thumb joints are measured, so a
    # genuinely folded thumb cannot pass on one lucky angle.
    thumb_mcp = _angle(p[THUMB_IP] - p[THUMB_MCP], p[THUMB_CMC] - p[THUMB_MCP]) / np.pi
    thumb_ip = _angle(p[THUMB_TIP] - p[THUMB_IP], p[THUMB_MCP] - p[THUMB_IP]) / np.pi
    thumb = _clip01(
        0.75 * _rising((thumb_mcp + thumb_ip) / 2.0, 0.80, 0.96)
        + 0.25 * _rising(thumb_reach, 0.55, 0.95)
    )

    # How far the thumb tip sits off the palm's long axis, and how close it is to
    # the palm centre. Both are kept because neither is sufficient alone: a thumb
    # extended straight down stays near the axis, and an extended thumb can pass
    # near the palm centre on its way out.
    axis = _unit(p[MIDDLE_MCP] - p[WRIST])
    radial = p[THUMB_TIP] - p[WRIST]
    offset = float(np.linalg.norm(radial - np.dot(radial, axis) * axis)) / palm
    palm_centre = np.mean([p[INDEX_MCP], p[MIDDLE_MCP], p[RING_MCP], p[PINKY_MCP]], axis=0)
    centre = float(np.linalg.norm(p[THUMB_TIP] - palm_centre)) / palm

    return Features(
        extension=extension,
        thumb=thumb,
        pinch=float(np.linalg.norm(p[THUMB_TIP] - p[INDEX_TIP])) / palm,
        thumb_offset=offset,
        thumb_centre=centre,
        spread_index_middle=_angle(p[INDEX_TIP] - p[INDEX_MCP], p[MIDDLE_TIP] - p[MIDDLE_MCP]),
        thumb_index_angle=_angle(p[THUMB_TIP] - p[THUMB_MCP], p[INDEX_TIP] - p[INDEX_MCP]),
        # The vertical component of the *unit* thumb vector, in image space.
        # Dividing by the thumb's own length rather than the palm length keeps
        # this stable when the hand is tilted: a palm-length denominator shrinks
        # with the hand's rotation and made a 20-degree tilt look like "no longer
        # pointing down".
        thumb_upright=float(
            np.dot(
                _unit(p[THUMB_TIP] - p[WRIST]),
                np.array([0.0, -1.0, 0.0]),
            )
        ),
        palm=palm,
    )


# A rule is a list of (weight, satisfaction 0..1). The score is the weighted
# mean, so every shape's number can be explained by printing its terms.
Rule = list[tuple[float, float]]


def _rules(f: Features) -> dict[str, Rule]:
    ex = f.extension
    curled = {name: _falling(ex[name], 0.25, 0.55) for name in _FINGER_ORDER}
    raised = {name: _rising(ex[name], 0.55, 0.80) for name in _FINGER_ORDER}
    thumb_up = _rising(f.thumb, 0.55, 0.80)
    # Tucked needs both: near the palm centre and not extended. Either alone
    # misfires — an extended thumb passes near the centre, a relaxed one sits
    # off-axis.
    thumb_tucked = _falling(f.thumb_centre, 0.60, 0.95) * _falling(f.thumb, 0.45, 0.65)
    thumb_folded = _falling(f.thumb, 0.45, 0.70)

    return {
        # No spread requirement. An earlier version demanded visibly separated
        # fingers; three public-domain photographs of open palms held their
        # fingers together, which made that term score zero and pushed the shape
        # into "ambiguous" against four fingers. Finger spread is a presentation
        # habit, not part of the handshape, so the thumb — which actually
        # separates a palm from a four — carries the extra weight instead.
        "open_palm": [
            (1.5, raised["index"]), (1.5, raised["middle"]),
            (1.5, raised["ring"]), (1.5, raised["pinky"]),
            (2.0, thumb_up),
        ],
        "closed_fist": [
            (1.0, curled["index"]), (1.0, curled["middle"]),
            (1.0, curled["ring"]), (1.0, curled["pinky"]),
            # The thumb is weighted double so a hand with four curled fingers and
            # a clearly extended thumb cannot reach the gate as a fist. Without
            # this, any point cloud with short finger spans scored exactly 0.80.
            (2.0, thumb_tucked),
        ],
        # Each finger is listed separately rather than averaged. An average lets a
        # single raised index hide behind three curled fingers, which is exactly
        # how an "L" used to be read as "thumbs up".
        "thumbs_up": [
            (2.0, thumb_up),
            (3.0, _rising(f.thumb_upright, 0.15, 0.60)),
            (3.0, curled["index"]), (1.5, curled["middle"]),
            (1.5, curled["ring"]), (1.5, curled["pinky"]),
        ],
        "thumbs_down": [
            (2.0, thumb_up),
            (3.0, _rising(-f.thumb_upright, 0.15, 0.60)),
            (3.0, curled["index"]), (1.5, curled["middle"]),
            (1.5, curled["ring"]), (1.5, curled["pinky"]),
        ],
        "ok_sign": [
            (3.0, _falling(f.pinch, 0.22, 0.40)),
            (2.0, raised["middle"]), (2.0, raised["ring"]), (2.0, raised["pinky"]),
        ],
        "peace_sign": [
            (2.0, raised["index"]), (2.0, raised["middle"]),
            (2.0, curled["ring"]), (2.0, curled["pinky"]),
            (2.0, _rising(f.spread_index_middle, 0.12, 0.40)),
            (2.0, thumb_folded),
        ],
        "pointing_index": [
            (3.0, raised["index"]),
            (2.0, curled["middle"]), (2.0, curled["ring"]), (2.0, curled["pinky"]),
            # An extended thumb is the clearest visual difference between a point
            # and an "L", so it carries enough weight to decide the two.
            (3.0, thumb_folded),
        ],
        "three_fingers": [
            (2.0, raised["index"]), (2.0, raised["middle"]), (2.0, raised["ring"]),
            (2.0, curled["pinky"]),
            (2.0, thumb_folded),
        ],
        "four_fingers": [
            (2.0, raised["index"]), (2.0, raised["middle"]),
            (2.0, raised["ring"]), (2.0, raised["pinky"]),
            # The thumb decides this shape: with it extended the hand is a palm,
            # not a four. The weight has to be large enough that "all fingers up,
            # thumb out" cannot tie with open_palm.
            (3.0, thumb_folded),
        ],
        "i_love_you": [
            (2.0, thumb_up), (2.0, raised["index"]), (2.0, raised["pinky"]),
            (2.0, curled["middle"]), (2.0, curled["ring"]),
        ],
        "call_me": [
            (2.0, thumb_up), (2.0, raised["pinky"]),
            (2.0, curled["index"]), (2.0, curled["middle"]), (2.0, curled["ring"]),
        ],
        "l_sign": [
            (2.0, thumb_up), (3.0, raised["index"]),
            (2.0, curled["middle"]), (2.0, curled["ring"]), (2.0, curled["pinky"]),
            (3.0, _rising(f.thumb_index_angle, 0.60, 1.20)),
            (1.0, _rising(f.pinch, 0.60, 1.00)),
        ],
    }


@dataclass(frozen=True, slots=True)
class Candidate:
    shape: Shape
    score: float

    def as_public(self) -> dict:
        return {"id": self.shape.id, "token": self.shape.token, "score": round(self.score, 4)}


@dataclass(frozen=True, slots=True)
class Reading:
    """The outcome of one classification, including why it was rejected."""

    state: str  # recognised | unknown | ambiguous
    shape: Shape | None
    score: float
    margin: float
    features: Features
    alternatives: tuple[Candidate, ...]
    reason: str | None

    def as_public(self) -> dict:
        return {
            "state": self.state,
            "shape": (
                {
                    "id": self.shape.id,
                    "token": self.shape.token,
                    "label": self.shape.label,
                    "limitation": self.shape.limitation,
                }
                if self.shape
                else None
            ),
            "score": round(self.score, 4),
            "margin": round(self.margin, 4),
            "reason": self.reason,
            "alternatives": [item.as_public() for item in self.alternatives],
            "features": self.features.as_public(),
        }


#: Segment lengths as a fraction of palm length. Bounds are wide on purpose: they
#: are meant to catch a broken detector, not to grade anatomy. Below the lower
#: bound the joints have collapsed onto each other; above the upper bound the
#: points are not a hand.
_BONE_BOUNDS: tuple[tuple[float, float], ...] = (
    (0.18, 0.80),  # proximal phalanx
    (0.10, 0.60),  # middle phalanx
    (0.07, 0.50),  # distal phalanx
)
_THUMB_BOUNDS: tuple[tuple[float, float], ...] = (
    (0.15, 0.70),
    (0.10, 0.55),
    (0.08, 0.45),
)
_KNUCKLE_BOUNDS = (0.15, 0.75)


def plausible(points: np.ndarray, width: int, height: int) -> bool:
    """Cheap anatomical sanity check on a landmark set.

    Sixteen ratios, each bounded. A real hand passes comfortably; a random point
    cloud or a partially tracked hand fails at least one.
    """

    p = to_metric(points, width, height)
    palm = float(np.linalg.norm(p[MIDDLE_MCP] - p[WRIST]))
    if palm <= 1e-6:
        return False

    for mcp, pip, dip, tip in FINGERS.values():
        bones = (
            float(np.linalg.norm(p[pip] - p[mcp])),
            float(np.linalg.norm(p[dip] - p[pip])),
            float(np.linalg.norm(p[tip] - p[dip])),
        )
        for length, (low, high) in zip(bones, _BONE_BOUNDS):
            if not low * palm <= length <= high * palm:
                return False

    thumb_bones = (
        float(np.linalg.norm(p[THUMB_MCP] - p[THUMB_CMC])),
        float(np.linalg.norm(p[THUMB_IP] - p[THUMB_MCP])),
        float(np.linalg.norm(p[THUMB_TIP] - p[THUMB_IP])),
    )
    for length, (low, high) in zip(thumb_bones, _THUMB_BOUNDS):
        if not low * palm <= length <= high * palm:
            return False

    knuckles = (INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP)
    for left, right in zip(knuckles, knuckles[1:]):
        gap = float(np.linalg.norm(p[right] - p[left]))
        if not _KNUCKLE_BOUNDS[0] * palm <= gap <= _KNUCKLE_BOUNDS[1] * palm:
            return False

    return True


def classify(
    points: np.ndarray,
    width: int,
    height: int,
    *,
    score_gate: float = SCORE_GATE,
    margin_gate: float = MARGIN_GATE,
) -> Reading:
    """Score every rule and apply the two gates.

    ``score_gate`` answers "is any shape a good fit at all"; ``margin_gate``
    answers "is it clearly better than the next one". A result must pass both,
    because a hand between two shapes is exactly the case a user needs told,
    not guessed at.
    """

    array = np.asarray(points, dtype=float)
    if array.shape != (21, 3):
        raise ValueError(f"expected 21x3 landmarks, got {array.shape}")
    if not np.isfinite(array).all():
        raise ValueError("landmarks contain non-finite values")

    features = measure(array, width, height)
    if not plausible(array, width, height):
        # Detector glitches produce point clouds whose proportions no hand can
        # have. Naming a shape from them would be a fabricated reading, so this
        # is rejected before any rule is scored.
        return Reading(
            state="unknown",
            shape=None,
            score=0.0,
            margin=0.0,
            features=features,
            alternatives=(),
            reason="implausible_landmarks",
        )

    scored: list[Candidate] = []
    for shape_id, terms in _rules(features).items():
        total = sum(weight for weight, _ in terms)
        value = sum(weight * satisfaction for weight, satisfaction in terms) / total
        scored.append(Candidate(SHAPE_BY_ID[shape_id], value))

    scored.sort(key=lambda candidate: candidate.score, reverse=True)
    top = scored[0]
    runner_up = scored[1] if len(scored) > 1 else Candidate(top.shape, 0.0)
    margin = top.score - runner_up.score

    if top.score < score_gate:
        state, reason = "unknown", "low_score"
    elif margin < margin_gate:
        state, reason = "ambiguous", "close_call"
    else:
        state, reason = "recognised", None

    return Reading(
        state=state,
        shape=top.shape if state == "recognised" else None,
        score=top.score,
        margin=margin,
        features=features,
        alternatives=tuple(scored[:3]),
        reason=reason,
    )


def catalogue() -> list[dict]:
    """Public description of every shape the engine can name."""

    return [
        {
            "id": shape.id,
            "token": shape.token,
            "label": shape.label,
            "description": shape.description,
            "limitation": shape.limitation,
        }
        for shape in SHAPES
    ]


def capability_contract() -> dict:
    """What is implemented, measured, validated and merely planned.

    Kept next to the engine so the claim and the code that backs it cannot drift
    apart without a reviewer noticing.
    """

    return {
        "implemented": [
            "single-frame, single-hand static handshape classification over 21 landmarks",
            "two-gate rejection (absolute rule fit and separation from the runner-up)",
            "explicit 'no hand', 'too far', 'unknown shape' and 'ambiguous' outcomes",
            "transcript sessions with local SQLite persistence and text export",
        ],
        "measured": [
            "rule conformance on a generated landmark suite (see docs/EVALUATION.md)",
            "end-to-end latency on this machine (see docs/EVALUATION.md)",
        ],
        "not_measured": [
            "accuracy on photographs of real hands",
            "accuracy across skin tones, lighting, camera angles or hand sizes",
        ],
        "out_of_scope": [
            "fingerspelling of the full alphabet",
            "motion, two-handed signs, body context",
            "grammar, translation, sentence-level meaning",
        ],
    }
