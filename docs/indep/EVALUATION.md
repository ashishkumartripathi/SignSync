# Recognition evaluation

Regenerate with:

```powershell
.\.venv\Scripts\python.exe product\backend\tools\evaluate.py
```

Machine-readable output: [EVALUATION.json](EVALUATION.json), written by the tool.
Every figure below is copied from that file or from the smoke run recorded in
[REAL_PHOTO_SMOKE.json](REAL_PHOTO_SMOKE.json).

## 1. What is being evaluated

Two separate things, deliberately not merged:

1. **Rule conformance** — given landmarks with known joint angles, does the
   engine return the intended shape? This tests the implementation of the rules.
2. **Real-photograph behaviour** — given a photograph, what happens? This tests
   the detector, the plausibility check and the rules together.

Only the second can support an accuracy claim, and this build does not have a
labelled photograph set large enough to make one. It says so.

## 2. Method — conformance suite

`accsyn/conformance.py` builds a 21-point hand by forward kinematics: a palm
frame, four three-segment fingers and a three-segment thumb, with a curl angle
per finger and a direction angle for the thumb. Each of the twelve poses is
generated from parameters chosen to satisfy that shape's rule, then classified.

The suite is then repeated under five transforms per shape — rotate +15°, rotate
−15°, scale 0.55, scale 1.8, translate (0.18, −0.12) — for 60 invariance cases.

Rejection is probed with 20 random point clouds (seeded 0–19) and one hand whose
fingertips are collapsed onto the middle knuckle.

**This is not accuracy.** A generator written to satisfy the rules is close to
circular: it proves the rules do what they say, not that they match human hands.
That is why §4 exists.

## 3. Results — conformance and invariance

| Check | Result |
|---|---|
| Poses recognised as themselves | **12 / 12** |
| Invariance cases passed | **60 / 60** |
| Random clouds refused | **20 / 20** |
| Collapsed hand | refused as `unknown` / `implausible_landmarks` |
| Classifier latency | p50 **0.154 ms**, p95 **0.166 ms** (n = 300) |
| Detector pass, blank 640×480 | p50 **8.7 ms**, p95 **9.8 ms** (n = 30, no hand present) |

Per-shape scores and margins at the time of the run:

| Shape | Score | Margin |
|---|---|---|
| open_palm | 0.975 | 0.272 |
| closed_fist | 1.000 | 0.160 |
| thumbs_up | 1.000 | 0.200 |
| thumbs_down | 0.985 | 0.198 |
| ok_sign | 0.970 | 0.183 |
| peace_sign | 1.000 | 0.167 |
| pointing_index | 1.000 | 0.167 |
| three_fingers | 1.000 | 0.167 |
| four_fingers | 0.976 | 0.176 |
| i_love_you | 0.973 | 0.200 |
| call_me | 0.973 | 0.200 |
| l_sign | 0.886 | 0.086 |

`l_sign` is the weakest at 0.086 margin against the 0.06 gate. It is the shape
most likely to fall to "ambiguous" in real use, and that is the honest outcome —
it is not silently accepted.

## 4. Real photographs

### 4.1 Labelled subset — open palm

Three Wikimedia Commons photographs of an open palm were posted to the running
endpoint. All three are now recognised as `open_palm`:

| Image | Score | Margin |
|---|---|---|
| `Hand Gesture - Open Palm.gif` | 1.000 | 0.273 |
| `Open Palm of the Left Hand, Fingers.jpg` | 1.000 | 0.273 |
| `Right Hand Palm.png` | 0.910 | 0.183 |

**Calibration warning, stated plainly:** on the first run all three were
rejected as `ambiguous`. The cause was a rule error — `open_palm` required
visibly separated fingers, and all three hold their fingers together, so that
term scored zero and the shape tied with `four_fingers`. The rule was changed
(no spread requirement; the thumb, which actually distinguishes a palm from a
four, carries more weight), and the same three images then passed.

Because the fix was informed by these images, **3/3 is debugging evidence, not
accuracy.** They are no longer a held-out set.

### 4.2 Unlabelled run — does the pipeline survive contact with real images?

22 images from a Commons search were posted without labels, to check crash
behaviour and rejection quality rather than correctness:

| Outcome | Count |
|---|---|
| `no_hand` | 10 |
| `recognised` | 10 |
| `ambiguous` | 1 |
| `too_far` | 1 |

Since the images are unlabelled, "recognised" says nothing about being right.
One result is a useful warning: a press photograph containing a hand in a crowd
was read as `closed_fist`. The product has no way to know which hand the user
meant; it reads the highest-confidence hand in frame. Recorded as a limitation.

## 5. What would be needed to claim accuracy

1. A labelled set of real photographs for all twelve shapes, at least ~40 per
   shape, with variation in skin tone, lighting, camera angle, distance and
   handedness.
2. A held-out split fixed *before* any threshold is chosen; tuning on the test
   split invalidates the number, as §4.1 shows.
3. Per-class precision and recall, plus a confusion matrix, reported with
   confidence intervals.
4. The same protocol re-run on any model that replaces `accsyn-geometry-v1`.

`tools/evaluate.py --images <folder with <label>/<image>>` already implements
step 3 and writes the same report shape; it refuses to invent numbers when the
folder is absent.

## 6. Known limitations, in the engine's own words

* Static, single frame, single hand.
* `thumbs_up` / `thumbs_down` read the thumb's direction in image space, so they
  need the hand roughly upright. A hand rotated ≈20° can fall to `ambiguous`.
* A hand whose landmarks are partially occluded can still be classified if the
  visible joints are geometrically consistent; there is no occlusion flag.
* Two hands: the more confident one is read, and `handsVisible` reports the
  other. It is not combined.
* Thresholds were set against the generated suite, not fitted to photographs.
  They are documented constants in `accsyn/geometry.py` and can be overridden
  per deployment through `ACCSYN_SCORE_GATE` / `ACCSYN_MARGIN_GATE`.
