"""A small forward-kinematic hand used to generate conformance landmarks.

This is **not** a model of accuracy. It is a way to produce anatomically-shaped
21-point hands with known joint angles so that the rule engine can be checked for
two things it must get right regardless of photographs:

* a pose built to satisfy a rule is recognised as that shape;
* translating, scaling or rotating the same pose does not change the answer.

Real-photograph accuracy is a separate measurement and is reported separately
(see docs/EVALUATION.md). Nothing here is evidence about real hands.
"""

from __future__ import annotations

import math

import numpy as np

# MediaPipe indices, repeated here so the fixture is readable without the engine.
WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20

_MCP = {
    "index": (-0.28, 0.92, 0.00),
    "middle": (-0.02, 1.00, 0.02),
    "ring": (0.22, 0.94, 0.01),
    "pinky": (0.42, 0.82, -0.01),
}
_SEGMENTS = {
    "index": (0.42, 0.24, 0.18),
    "middle": (0.46, 0.26, 0.20),
    "ring": (0.42, 0.24, 0.18),
    "pinky": (0.32, 0.19, 0.15),
}
_JOINTS = {
    "index": (INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP),
    "middle": (MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP),
    "ring": (RING_MCP, RING_PIP, RING_DIP, RING_TIP),
    "pinky": (PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP),
}
_SPREAD_DEG = {"index": 14.0, "middle": 4.0, "ring": -6.0, "pinky": -16.0}


def _rotate_z(vector: np.ndarray, radians: float) -> np.ndarray:
    cos, sin = math.cos(radians), math.sin(radians)
    x, y, z = vector
    return np.array([cos * x - sin * y, sin * x + cos * y, z], dtype=float)


def _direction(degrees: float) -> np.ndarray:
    radians = math.radians(degrees)
    return np.array([math.cos(radians), math.sin(radians), 0.0], dtype=float)


def make_hand(
    *,
    curl: dict[str, float] | None = None,
    thumb_angle: float = 165.0,
    thumb_bend: float = 0.0,
    spread_scale: float = 1.0,
    rotate_deg: float = 0.0,
    scale: float = 1.0,
    translate: tuple[float, float] = (0.0, 0.0),
) -> np.ndarray:
    """Build 21 landmarks in normalised image coordinates.

    ``curl`` maps finger name to a bend in radians applied at both the PIP and
    DIP joints (0 = straight, ~2.2 = folded into the palm). ``thumb_bend`` does
    the same for the thumb's IP joint.
    """

    curl = curl or {}
    points = np.zeros((21, 3), dtype=float)
    points[WRIST] = (0.0, 0.0, 0.0)

    for name, (mcp_index, pip_index, dip_index, tip_index) in _JOINTS.items():
        mcp = np.array(_MCP[name], dtype=float)
        base = mcp / np.linalg.norm(mcp)
        base = _rotate_z(base, math.radians(_SPREAD_DEG[name] * spread_scale))
        length_1, length_2, length_3 = _SEGMENTS[name]
        bend = float(curl.get(name, 0.0))

        pip = mcp + base * length_1
        middle_dir = _rotate_z(base, bend)
        dip = pip + middle_dir * length_2
        tip_dir = _rotate_z(middle_dir, bend)
        tip = dip + tip_dir * length_3

        points[mcp_index] = mcp
        points[pip_index] = pip
        points[dip_index] = dip
        points[tip_index] = tip

    cmc = np.array([-0.46, 0.24, 0.05])
    spread = _direction(thumb_angle)
    length_1, length_2, length_3 = 0.30, 0.24, 0.20

    mcp = cmc + spread * length_1
    ip_dir = _rotate_z(spread, thumb_bend)
    ip = mcp + ip_dir * length_2
    tip_dir = _rotate_z(ip_dir, thumb_bend)
    tip = ip + tip_dir * length_3

    points[THUMB_CMC] = cmc
    points[THUMB_MCP] = mcp
    points[THUMB_IP] = ip
    points[THUMB_TIP] = tip

    if rotate_deg:
        points = np.array([_rotate_z(point, math.radians(rotate_deg)) for point in points])

    points *= float(scale)
    points[:, 0] += translate[0]
    points[:, 1] += translate[1]

    # World y points up; image y points down. Scale into the frame so the hand
    # occupies a realistic share of it.
    normalised = np.empty_like(points)
    normalised[:, 0] = 0.5 + points[:, 0] * 0.26
    normalised[:, 1] = 0.5 - points[:, 1] * 0.26
    normalised[:, 2] = points[:, 2] * 0.26
    return normalised


CURLED = {"index": 2.25, "middle": 2.35, "ring": 2.30, "pinky": 2.20}

POSES: dict[str, dict] = {
    "open_palm": dict(curl={}, thumb_angle=150.0, spread_scale=1.0),
    "closed_fist": dict(curl=CURLED, thumb_angle=35.0, thumb_bend=0.9),
    "thumbs_up": dict(curl=CURLED, thumb_angle=100.0),
    "thumbs_down": dict(curl=CURLED, thumb_angle=-80.0),
    "peace_sign": dict(
        curl={"ring": 2.30, "pinky": 2.20}, thumb_angle=35.0, thumb_bend=0.9, spread_scale=1.9
    ),
    "pointing_index": dict(
        curl={"middle": 2.30, "ring": 2.30, "pinky": 2.20}, thumb_angle=35.0, thumb_bend=0.9
    ),
    "three_fingers": dict(curl={"pinky": 2.20}, thumb_angle=35.0, thumb_bend=0.9),
    "four_fingers": dict(curl={}, thumb_angle=35.0, thumb_bend=0.9),
    "i_love_you": dict(
        curl={"middle": 2.35, "ring": 2.30}, thumb_angle=160.0
    ),
    "call_me": dict(
        curl={"index": 2.25, "middle": 2.35, "ring": 2.30}, thumb_angle=175.0
    ),
    "ok_sign": dict(
        curl={"index": 1.30, "middle": 0.0, "ring": 0.0, "pinky": 0.0},
        thumb_angle=110.0,
    ),
    "l_sign": dict(
        curl={"middle": 2.35, "ring": 2.30, "pinky": 2.20}, thumb_angle=170.0
    ),
}
