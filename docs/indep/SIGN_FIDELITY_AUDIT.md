# Sign fidelity audit

Mission 07 asked whether the signs in the 3D library are faithful to their
documented ASL descriptions. This is the answer, and it is not a comfortable one:
**the gestures are largely faithful in handshape and in the direction of travel,
and systematically unfaithful wherever a sign depends on contact, on the body, or
on the face.**

Nothing here is a claim about ASL. It is a measurement of this build against the
descriptions this repository cites.

---

## 1. What was and was not done

Done: a full inventory of the nineteen entries, a per-parameter fidelity
assessment, a geometric measurement of what the scene actually does, a test suite
that binds the assessment to the code, and a reviewer packet.

Not done, deliberately:

- No animation data was retuned. Changing where a hand goes is inventing a
  description the sources do not give.
- No entry was marked validated. No qualified reviewer has seen this build.
- The recognition engine, its thresholds and the catalogue's sources were not
  touched.

---

## 2. Method

1. **Inventory.** Every entry's documented handshape, orientation, starting
   position, movement, contact, repetition, hand count and non-manual feature
   was read from `catalogue.js` and recorded per sign, with the source for each
   claim.
2. **Assessment.** Each parameter was given one verdict from the mission's
   vocabulary, with a one-line basis. The vocabulary separates claims about the
   *source* (`SOURCE_SUPPORTED`, `SOURCE_AMBIGUOUS`) from claims about the
   *render* (`IMPLEMENTATION_MATCHES_DESCRIPTION`, `IMPLEMENTATION_APPROXIMATE`,
   `IMPLEMENTATION_MISSING_FEATURE`) and marks what only a human can settle
   (`REQUIRES_SIGNER_REVIEW`).
3. **Measurement.** Claims that can be checked numerically were checked. The
   decisive one is hand-to-hand separation, computed from the same modules the
   viewer ships: build both hands, apply the sign at 24 points through its
   duration, and find the closest approach between the two surfaces with a
   spatial hash over world-space vertices.
4. **Binding.** `tests/fidelity.test.mjs` fails if an assessment claims a contact
   the geometry does not make, or if the scene drifts away from the recorded
   measurements. The audit cannot rot silently.
5. **Packet.** `tools/review-packet.mjs` assembles source text, four rendered
   views and a blank record per sign into `SIGN_REVIEW_PACKET.md`.

Outputs:

| Artefact | Contents |
| --- | --- |
| `SIGN_FIDELITY_MATRIX.md` | the full matrix, generated |
| `sign-fidelity.json` | the same data, machine-readable |
| `SIGN_REVIEW_PACKET.md` | the reviewer's working document |
| `shots/asl/v2/review-*.png` | 76 frames — start, end, back, side per sign |

---

## 3. What the software proves, and what it cannot

| This build can establish | Only a qualified signer can establish |
| --- | --- |
| The handshape rendered is the one the catalogue names | Whether that handshape is the one a Deaf signer produces |
| The hands travel in the direction and over the distance the animation data encodes | Whether that path is the sign's path, and whether the movement is natural |
| Whether two hands make contact, measured to 0.01 units | Where they should make contact, and with which part of the hand |
| Whether a pose is reproduced identically from the same data | Whether the pose is acceptable at all |
| That no facial marker is rendered, because there is no face | Whether the sign is intelligible without it, and whether it is required |
| That the catalogue's source text is carried into the packet unaltered | Whether the source itself is a good description |

Every statement below is from the left column. None is from the right.

---

## 4. Findings

### F1 — No two-handed sign that requires contact makes contact

This is the central finding. Seven of the eight two-handed entries describe
contact between the hands; measured closest approach over each full sequence:

| Sign | Required contact | Closest approach | One palm = |
| --- | --- | --- | --- |
| My Name Is | dominant contacts non-dominant, twice | 0.566 | 0.91 |
| Help | dominant supported by non-dominant palm | 0.672 | 0.91 |
| Stop | dominant chops onto non-dominant palm | 0.472 | 0.91 |
| Pain | index tips approach or touch | 0.572 | 0.91 |
| More | fingertips of both hands tap | 0.568 | 0.91 |
| How | knuckles touching at the start | 0.320 | 0.91 |
| When | fingertips touch at the end of the circle | 0.448 | 0.91 |
| What | *none required* | 0.001 | 0.91 |

The gap is between a third and three quarters of a palm. These are not near
misses; the hands are visibly apart, and a viewer reads STOP as a hand coming
down near another hand, not onto it.

The cause is a units mismatch, not a modelling error. Each hand sits in a stage
slot offset by `SLOT_X = 0.68` stage units. The animation data offsets each hand
by `pos[0]` in *hand* units, with magnitudes between 0.02 and 0.24 — an order of
magnitude too small to close a 1.36-unit gap. The `pos` values were authored
against an earlier layout and were never reconciled with it.

### F2 — Both palms face the viewer where the source says they face each other

MORE is described as "palms facing each other". Both hands render with the palm
normal at +Z, i.e. facing the camera. No animation in the library rotates a hand
about its own axis to face the other hand, so the one sign that states
face-to-face orientation is the one sign that contradicts it.

### F3 — There is no body

PLEASE and SORRY are performed on the chest; THANK YOU starts at the lips; EAT
and DRINK end at the mouth. The scene contains two hands and nothing else, so
each of those anchors is a point in space at a fixed offset. The hand reaches the
offset correctly; the contact itself cannot occur.

This is recorded as `APPROX` rather than `MISSING` because the position is
represented, only the body is absent — unlike F1, where both actors exist and
demonstrably fail to meet.

### F4 — There is no face, and thirteen entries describe one

| Entry | Non-manual feature the source states |
| --- | --- |
| Hello | Pleasant expression matching tone |
| My Name Is | Brow furrow and head tilt for NAME YOU? |
| Thank You | A smile |
| No | Negative headshake |
| Help | Raised brows for the question form |
| Please | Head lowered, lip pouted |
| Sorry | A "sorry" facial expression |
| Pain | "The more it hurts, the more facial contortions" |
| Eat | Mouth kept closed |
| Bathroom | Head tilt and raised brows |
| How | Furrowed or raised brows — the marker that distinguishes the two readings |
| What | Wh-expression, hunched shoulders, head jutting forward |
| Where | Furrowed eyebrows — the wh-question marker |

For HOW and WHAT this is not decoration: the brow marker is what makes the
utterance a question. A hand-only render of HOW is a rolling gesture with no
grammatical force. This is the strongest argument in the audit for treating the
model as a handshape reference rather than a sign reference.

### F5 — Locational anchors are fractional

"Raised to head height", "near the lips", "on the centre of the chest" are
encoded as `pos.y` and `pos.z` offsets of 0.02–0.52 units with nothing in the
scene to measure them against. They are consistent between signs — EAT and DRINK
both end near the same point — but they are not calibrated to a body, and no
source gives them numerically.

### F6 — Three movements are stand-ins rather than the described motion

| Sign | Source | Render |
| --- | --- | --- |
| Sorry | Clockwise rotation *on the chest* | The wrist pronates 1.4 rad in place; the hand does not travel |
| Bathroom | Shaken side to side | The wrist twists; the source accepts this as a variant, so it is the variant rather than the primary form |
| Stop | A "sharp" chop | The descent is eased, so it decelerates into its stop |

### F7 — WHAT grazes where nothing should touch

WHAT describes no contact, yet the two hands pass within 0.001 units as they
open. It is the only two-handed sign that touches, and it is the one that should
not. The incidental contact is between the left hand's thumb side and the right
hand's ulnar edge.

### F8 — WHEN circles the wrong centre, and its catalogue pose disagrees

The dominant index traces a closed loop of 0.08 units radius — the right shape —
but centred on its own slot 1.47 units from the non-dominant hand, so it orbits
empty space instead of the non-dominant index. Separately, the entry lists
`index_both` as its pose while the animation uses `index_one`; they differ only
in thumb curl and opposition (0.05), so the visible consequence is nil, but the
catalogue and the animation disagree and the test suite now pins that as the only
such divergence.

### F9 — The non-dominant handshape is not recorded anywhere but the animation

`hand_configuration_secondary` is null on all nineteen entries. STOP's upturned
palm and HELP's supporting hand exist only as animation data. A reader of the
catalogue cannot tell what the second hand is doing without running the viewer,
and the fidelity audit has no catalogue field to check it against.

---

## 5. The separation experiment

If F1 is a layout artefact, changing the one layout constant should move all
eight signs at once. It does:

| `SLOT_X` | My Name Is | Help | Stop | Pain | More | How | What | When |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **0.68** (current) | 0.566 | 0.672 | 0.472 | 0.572 | 0.568 | 0.320 | 0.001 | 0.448 |
| 0.52 | 0.263 | 0.380 | 0.316 | 0.252 | 0.248 | 0.000 | 0.000 | 0.136 |
| 0.44 | 0.127 | 0.265 | 0.178 | 0.092 | 0.088 | 0.002 | 0.000 | 0.004 |

At 0.52, HOW reaches contact for the first time. At 0.44, WHEN does too and MORE
and PAIN are within a tenth of a palm. But even at 0.44 five signs still do not
touch, and WHAT — which requires no contact — is already interpenetrating.

So a single global constant cannot fix this. **Separation has to be per sign**,
derived from the contact the source describes: two hands that tap need to close;
two hands that roll together need to touch at the knuckles; WHAT needs to stay
apart. That is a data change to the animation or layout layer, not a rendering
change, and choosing where the hands meet is a description decision that belongs
with a signer.

This is the recommended first remediation, and it is the reason the mission ends
with a protocol rather than a fix.

---

## 6. Per-sign summary

Two entries match every manual parameter the source states: **I Love You** and
**Where**. Twenty of 152 parameter verdicts are `SOURCE_AMBIGUOUS` — the
source is silent, so the render is a presentation decision, not a fact. Full
detail, with the source line and the basis for every verdict, is in
`SIGN_FIDELITY_MATRIX.md`.

| Overall | Signs |
| --- | --- |
| MATCH | I Love You, Where |
| APPROX | Hello, Thank You, Yes, Please, Sorry, Eat, Drink, Bathroom, What |
| MISSING | My Name Is, No, Help, Stop, Pain, More, How, When |

`MISSING` overall does not mean the sign is unrecognisable. It means at least one
documented parameter is not produced at all — usually the contact, sometimes the
non-manual marker.

---

## 7. Remediation plan

| Priority | Finding | Change | Prerequisite |
| --- | --- | --- | --- |
| P1 | F1, F7 | Replace the global slot spacing with per-sign separation driven by the described contact | A signer says where each pair of hands meets; measurable acceptance is closest approach < 0.02 for contact signs and > 0.05 for WHAT |
| P2 | F2 | Add the ability to roll a hand about its own axis, and use it for MORE | The source states "palms facing each other", so this needs no invention |
| P3 | F9 | Record the non-dominant handshape in the catalogue | None — it is already in the animation data |
| P4 | F5 | Add a body reference frame (chest, mouth, head-height planes) as scene constants, even without geometry | Product decision on whether a torso or head proxy is in scope |
| P5 | F4 | Facial and head markers | Out of scope for a hand model; requires a head rig and a product decision |
| P6 | F6 | Decide whether stand-ins are acceptable and say so in the catalogue | Signer review of each |

None of these were implemented in this mission. Applying P1 or P2 changes what
eight signs look like, and the description of *where* the hands meet is exactly
the kind of detail the mission forbids inventing.

---

## 8. Tests added

`tests/fidelity.test.mjs` — 14 tests, added to the existing 38:

| Test | Contract |
| --- | --- |
| Every catalogue entry has a complete assessment | coverage, vocabulary, and a stated basis for every verdict |
| Overall verdicts follow the documented rule | the rule is code, not a feeling |
| Nothing is marked community-reviewed | the audit cannot claim a review |
| Every claim about two-hand contact agrees with the geometry | `MISSING` requires a measured gap > 0.15; `MATCH` requires < 0.03 |
| Missing contact on a one-handed sign is about the hand | no one-handed entry blames a second hand |
| The recorded measurements still match the scene | drift beyond 0.03 fails with instructions to re-audit |
| Dynamic entries animate, static entries do not | no decorative motion, no still sequence |
| Missing movement data is recorded as missing | "None" implies no animation; a described movement implies one |
| A sign with no verified movement has no decorative animation | ILY stays static |
| The catalogue pose and the animation handshape agree | with WHEN pinned as the only divergence |
| Hand orientation stays finite and readable | unit palm normal, no hemisphere flip between frames |
| Two-handed sequences drive both hands from one clock | shared normalised time, asymmetric roles preserved |
| The same pose data renders identically twice | vertex-for-vertex equality between two builds |
| Every pose is complete | all fields present and in range |

All 52 frontend tests pass. The backend is untouched at 141 tests. The production
build succeeds.

---

## 9. Files changed

| File | Change |
| --- | --- |
| `product/frontend/src/asl/fidelity.js` | new — the per-sign assessment and recorded measurements |
| `product/frontend/src/asl/layout.js` | new — stage layout constants, so the audit measures what the viewer renders |
| `product/frontend/src/asl/viewer.js` | imports the layout constants instead of declaring them |
| `product/frontend/tools/fidelity-measure.mjs` | new — world-space measurement helpers |
| `product/frontend/tools/fidelity-audit.mjs` | new — generator for the matrix and JSON |
| `product/frontend/tools/review-packet.mjs` | new — assembles the reviewer packet |
| `product/frontend/tools/model-capture.mjs` | `--packet` mode capturing four views of every sign |
| `product/frontend/tests/fidelity.test.mjs` | new — 14 tests |
| `docs/indep/SIGN_FIDELITY_AUDIT.md` | this document |
| `docs/indep/SIGN_FIDELITY_MATRIX.md` | generated matrix |
| `docs/indep/sign-fidelity.json` | generated data |
| `docs/indep/SIGN_REVIEW_PACKET.md` | generated reviewer packet |
| `docs/indep/REVIEWER_VALIDATION_PROTOCOL.md` | the review workflow |
| `docs/indep/reviews/` | record schema; `log.json` is empty |
| `docs/indep/shots/asl/v2/review-*.png` | 76 frames |

Unchanged: the ASL catalogue and its sources, `poses.js`, `animations.js`,
`hand.js`, `contact.js`, the recognition engine, its thresholds and the backend.

---

## 10. Boundaries

- This build demonstrates handshapes and movement paths. It is not a translation
  tool, not an interpreter and not evidence of ASL fluency.
- No entry is community-validated. `docs/indep/reviews/log.json` is empty and
  stays empty until a qualified reviewer completes a session.
- The fidelity verdicts describe this build against the descriptions this
  repository cites. Where the sources disagree — HELLO is the clearest case —
  the disagreement is preserved rather than resolved.
- The recognition engine is a separate claim entirely. That one sign, ILY, can be
  read by the twelve-shape engine says nothing about whether the other eighteen
  are rendered correctly, and neither does rendering them correctly say anything
  about recognition.
