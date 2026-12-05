/**
 * Sign-fidelity assessments.
 *
 * One record per catalogue entry, judging each documented parameter separately.
 * This module is audit data, not runtime code: nothing in the application
 * imports it, so it never reaches the bundle, but the generator and the tests
 * share it so the matrix and the test suite cannot drift apart.
 *
 * Verdict vocabulary
 * ------------------
 *   SUPPORTED   the cited source states this parameter explicitly
 *   AMBIG       no cited source states this parameter; anything rendered is a
 *               presentation decision, not a documented fact
 *   MATCH       the rendered result matches what the source states
 *   APPROX      the rendered result is a defensible stand-in, not the thing
 *               the source describes
 *   MISSING     the source describes this and the scene cannot show it, or the
 *               animation does not attempt it
 *   REVIEW      a qualified signer has to adjudicate; the software cannot
 *
 * A record's `overall` is the most severe verdict among the seven *manual*
 * parameters, ordered MISSING > APPROX > MATCH. Two exclusions, both deliberate:
 *
 *   - `AMBIG` is neutral. A parameter no source states cannot be matched or
 *     missed; it is recorded so the presentation decision is visible.
 *   - `nonManual` does not affect `overall`. The scene has no head, so every
 *     entry with a facial or head marker is MISSING for the same reason. Letting
 *     that drive nineteen identical verdicts would hide the per-sign findings,
 *     so it is reported as a column and as a top-level limitation instead.
 *
 * Contact with the body is APPROX: the hand is placed in the mouth or chest
 * region, which is the most the scene can represent of a body that is not
 * modelled. Contact between the two hands is different — both hands exist and
 * measurably fail to meet — so it is MISSING wherever a source requires it.
 *
 * Nothing here is community validation: `reviewStatus` is `NOT_REVIEWED` for
 * all nineteen entries and only a recorded human review may change that.
 */

export const VERDICTS = {
  SUPPORTED: 'SOURCE_SUPPORTED',
  AMBIG: 'SOURCE_AMBIGUOUS',
  MATCH: 'IMPLEMENTATION_MATCHES_DESCRIPTION',
  APPROX: 'IMPLEMENTATION_APPROXIMATE',
  MISSING: 'IMPLEMENTATION_MISSING_FEATURE',
  REVIEW: 'REQUIRES_SIGNER_REVIEW',
}

export const FEATURES = [
  ['handshape', 'Handshape'],
  ['orientation', 'Orientation'],
  ['location', 'Starting position'],
  ['movement', 'Movement path'],
  ['contact', 'Contact'],
  ['repetition', 'Repetition'],
  ['twoHanded', 'Two-hand roles'],
  ['nonManual', 'Non-manual features'],
]

export const ASSESSMENTS = {
  hello: {
    overall: 'APPROX',
    handshape: ['MATCH', '`flat_open`. Lifeprint describes "a natural wave", Handspeak a flat hand; a flat hand is the one shape both allow.'],
    orientation: ['AMBIG', 'Neither source states palm orientation. The sequence sweeps `wrist.y` −0.35 → 0.28, which reads as a wave either way.'],
    location: ['APPROX', 'Raised by `pos.y = 0.52` with no head in the scene, so "about head height" is fractional, not measured.'],
    movement: ['MATCH', 'Side-to-side sweep of 0.28 units returning to its start, as described.'],
    contact: ['MATCH', 'None described, none present.'],
    repetition: ['APPROX', 'No source gives a count; `loop: true` invents an indefinite repeat.'],
    twoHanded: ['MATCH', 'One-handed. The non-dominant hand is hidden, not idled beside it.'],
    nonManual: ['MISSING', '"Pleasant expression matching tone" — there is no face in the scene.'],
    concerns: ['Wave amplitude and hand height are presentation choices.', 'Looping is not sourced.'],
  },
  'my-name-is': {
    overall: 'MISSING',
    handshape: ['MATCH', '`h_both` on both hands, as the source states explicitly.'],
    orientation: ['AMBIG', 'Sources do not state palm orientation for either hand.'],
    location: ['MATCH', 'Dominant hand starts 0.17 stage units above the non-dominant one, matching "one above the other".'],
    movement: ['APPROX', 'Two downward excursions, then a move away where fingerspelling would begin. The excursions are 0.13 units; the source gives no amplitude.'],
    contact: ['MISSING', 'The double contact is the noun. Measured closest approach between the hands is 0.57 units — over half a palm — so no contact occurs.'],
    repetition: ['APPROX', 'Two dips for the noun and none for the verb, but with no contact the distinction the source draws is not visible.'],
    twoHanded: ['MATCH', 'Both hands use the H handshape and the dominant acts on the non-dominant, as described.'],
    nonManual: ['MISSING', 'Neutral expression for NAME; furrowed brows and a forward head tilt for NAME YOU? Neither is representable.'],
    concerns: ['No contact between the H hands.', 'The fingerspelled half of the phrase is absent by design.'],
  },
  'thank-you': {
    overall: 'APPROX',
    handshape: ['MATCH', '`flat_open`, flat hand as stated.'],
    orientation: ['AMBIG', 'Palm orientation is not stated in the source.'],
    location: ['APPROX', 'Starts at `pos.z = 0.06`; "near the lips" cannot be measured without a head.'],
    movement: ['MATCH', 'Forward and down: +0.36 in z and −0.18 in y, matching "forward and a bit down".'],
    contact: ['APPROX', 'The source calls it proximity, not contact. The hand starts near the implicit mouth and leaves; nothing is touched.'],
    repetition: ['MATCH', 'Single movement, single sequence.'],
    twoHanded: ['MATCH', 'One-handed; the two-handed intensifier is not modelled, which the source presents as a variant.'],
    nonManual: ['MISSING', 'A smile is described as part of the sign. There is no face.'],
    concerns: ['Start position relative to the face is not verifiable in-scene.'],
  },
  yes: {
    overall: 'APPROX',
    handshape: ['MATCH', '`fist_s`, S hand as stated.'],
    orientation: ['AMBIG', 'Palm orientation is not stated in the source.'],
    location: ['APPROX', 'Held at `pos.y = 0.30` in front of the body; the source does not give a location.'],
    movement: ['MATCH', 'The wrist bends −0.22 → 0.28 → −0.22. That is the described nod, and nothing else moves.'],
    contact: ['MATCH', 'None described, none present.'],
    repetition: ['APPROX', 'The source does not say whether YES repeats. `loop: true` makes it repeat indefinitely.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MATCH', 'The catalogue records the wrist nod as standing in for the head nod, i.e. no separate facial marker is described.'],
    concerns: ['Looping is not sourced.'],
  },
  no: {
    overall: 'MISSING',
    handshape: ['AMBIG', 'Only the secondary source (Handspeak) describes the shape. Lifeprint does not, and the catalogue records that.'],
    orientation: ['AMBIG', 'Palm orientation comes from the secondary source alone.'],
    location: ['AMBIG', 'No source gives a starting position.'],
    movement: ['APPROX', 'The index and middle fingers flex 0.32 → 0.55 twice against a thumb that does not move, which suggests the tap without performing it.'],
    contact: ['MISSING', 'The tap of the fingertips on the thumb is the sign. No contact is computed between them and none occurs.'],
    repetition: ['APPROX', 'Two taps match "double motion normal"; the single-forceful and triple variants are absent.'],
    twoHanded: ['MATCH', 'One-handed, as described.'],
    nonManual: ['MISSING', 'A negative headshake accompanies the double motion. There is no head.'],
    concerns: ['The tap is implied by finger flexion rather than contact.', 'Handshape rests on one secondary source.'],
  },
  help: {
    overall: 'MISSING',
    handshape: ['APPROX', 'Dominant `a_loose` (loose A) and non-dominant `flat_open`. The source notes an S variant; the loose A is a third reading of "A hand".'],
    orientation: ['APPROX', 'The non-dominant palm is turned up by a 1.35 rad wrist rotation; the source does not state orientation, so this is a presentation decision.'],
    location: ['MATCH', 'Dominant hand sits above the non-dominant one and both rise; measured closest approach 0.67 units.'],
    movement: ['MATCH', 'Both hands rise, the dominant 0.24 units and the non-dominant 0.24 — same direction, as "the non-dominant lifts the dominant" requires.'],
    contact: ['MISSING', 'The dominant hand is supported by the non-dominant palm. Measured closest approach is 0.67 units, so the support is not shown.'],
    repetition: ['MATCH', 'Single movement.'],
    twoHanded: ['MATCH', 'Roles are distinct: fist above, open palm below, both animated.'],
    nonManual: ['MISSING', 'Raised brows for the question form are not representable.'],
    concerns: ['The support contact is absent, so the sign reads as two hands rising in parallel.'],
  },
  'i-love-you': {
    overall: 'MATCH',
    handshape: ['MATCH', '`ily`: thumb, index and pinky extended, middle and ring folded — exactly I + L + Y.'],
    orientation: ['AMBIG', 'Palm orientation is not stated in the source.'],
    location: ['MATCH', 'Static, held up; no location is claimed beyond that.'],
    movement: ['MATCH', 'None. The entry has no animation rather than a decorative one.'],
    contact: ['MATCH', 'None described, none present.'],
    repetition: ['MATCH', 'None described, and the entry has no motion to repeat.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['AMBIG', 'The source gives no non-manual marker.'],
    concerns: ['The only entry whose every documented parameter is either matched or genuinely absent from the source.'],
  },
  please: {
    overall: 'APPROX',
    handshape: ['MATCH', '`flat_open`, flat hand as stated.'],
    orientation: ['MATCH', 'Palm toward the chest, produced by a 0.95 rad wrist flex.'],
    location: ['APPROX', 'Placed at `pos.z = 0.24` in front of an implied chest; there is no torso in the scene.'],
    movement: ['MATCH', 'A closed circular path in the plane of the chest: (0, 0.05) → (0.10, 0.02) → (0, −0.08) → (−0.10, 0.02), returning to start.'],
    contact: ['APPROX', '"Hand on the centre of the chest": the hand is held in the chest region, but no torso exists to touch, so the contact itself cannot be evaluated.'],
    repetition: ['MATCH', 'Loops, so "a few circles" is produced.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MISSING', 'Pleading variants (head lowered, lip pouted) are not representable.'],
    concerns: ['Contact with the chest cannot occur; the circle is performed in mid-air.'],
  },
  sorry: {
    overall: 'APPROX',
    handshape: ['MATCH', '`fist_a`, A hand as stated.'],
    orientation: ['AMBIG', 'Palm orientation is not stated in the source.'],
    location: ['APPROX', 'Held at `pos.z = 0.22`; "on the chest" cannot be measured without a torso.'],
    movement: ['APPROX', 'The wrist pronates 0 → 1.4 rad in place. The source describes a clockwise rotation on the chest; a twist about the forearm axis is a stand-in for that path, not the path.'],
    contact: ['APPROX', 'The hand is held in the chest region; there is no torso to touch, so the contact cannot be evaluated.'],
    repetition: ['APPROX', 'One rotation over 1.4 s where the source asks for a couple, and the sequence does not loop.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MISSING', 'A "sorry" facial expression is part of the sign. There is no face.'],
    concerns: ['Rotation direction and plane are not the described circle on the chest.', 'Only one rotation, where the source says a couple.'],
  },
  stop: {
    overall: 'MISSING',
    handshape: ['MATCH', 'Dominant `flat_open`, non-dominant `flat_open` turned palm up.'],
    orientation: ['MATCH', 'The dominant hand stays vertical so its ulnar edge leads the chop, which is the right angle the source describes; the non-dominant palm faces up.'],
    location: ['MATCH', 'Dominant hand starts 0.42 units above the non-dominant palm.'],
    movement: ['APPROX', 'The dominant hand descends 0.42 units and pitches back 0.75 rad. The source says "sharp"; the easing makes the descent accelerate and settle rather than stop hard.'],
    contact: ['MISSING', 'The chop lands on the palm. Measured closest approach is 0.47 units, so the hands never meet.'],
    repetition: ['MATCH', 'Single sharp motion.'],
    twoHanded: ['MATCH', 'Distinct roles: the dominant chops, the non-dominant is a static upturned palm.'],
    nonManual: ['AMBIG', 'The source gives no non-manual marker for STOP.'],
    concerns: ['The chop stops in mid-air half a palm above the target.'],
  },
  pain: {
    overall: 'MISSING',
    handshape: ['MATCH', '`index_both`, index extended on both hands.'],
    orientation: ['AMBIG', 'The source does not state palm orientation.'],
    location: ['MATCH', 'Index tips face each other at `pos.x = ±0.24`.'],
    movement: ['MATCH', 'Both hands converge 0.14 units and separate again, twice, mirrored.'],
    contact: ['MISSING', '"Tips approach or touch". Measured closest approach is 0.57 units, so they only approach.'],
    repetition: ['MATCH', 'Two jabs, as described for the default form.'],
    twoHanded: ['MATCH', 'Symmetric: both hands perform the same movement, mirrored.'],
    nonManual: ['MISSING', 'A pain expression is explicitly part of the sign ("the more it hurts, the more facial contortions"). There is no face.'],
    concerns: ['Convergence stops well short of contact.'],
  },
  eat: {
    overall: 'APPROX',
    handshape: ['MATCH', '`o_squish`, squished O.'],
    orientation: ['AMBIG', 'The source does not state palm orientation.'],
    location: ['APPROX', 'Starts at `pos.y = 0.02` and rises to 0.36; "in front of the mouth area" is fractional without a head.'],
    movement: ['MATCH', 'Rises 0.34 and closes 0.12 toward the body, matching "moves to the mouth as if stuffing food in".'],
    contact: ['APPROX', 'The hand reaches the mouth region, the closest the scene can come without a head.'],
    repetition: ['MATCH', 'Single movement, as described.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MISSING', '"Mouth kept closed" is part of the sign. There is no face.'],
    concerns: ['The destination is a point in space, not a mouth.'],
  },
  drink: {
    overall: 'APPROX',
    handshape: ['MATCH', '`c_hand`, C hand.'],
    orientation: ['AMBIG', 'The source does not state palm orientation.'],
    location: ['APPROX', 'Starts at `pos.y = 0.0`, rising to 0.34. No head to measure the mouth against.'],
    movement: ['MATCH', 'A short arc: 0.34 up and 0.12 back, matching "short arc to the mouth".'],
    contact: ['APPROX', 'The hand reaches the mouth region, the closest the scene can come without a head.'],
    repetition: ['MATCH', 'Single arc.'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['AMBIG', 'The source gives no non-manual marker, though manner can be modified.'],
    concerns: ['The destination is a point in space, not a mouth.'],
  },
  more: {
    overall: 'MISSING',
    handshape: ['MATCH', '`o_flat` on both hands, flat O as described.'],
    orientation: ['MISSING', '"Palms facing each other" is not produced: both hands render with their palms toward the viewer, so they face the camera rather than each other.'],
    location: ['MATCH', 'Both hands at `±0.14`, slightly apart, at the same height.'],
    movement: ['MATCH', 'Both hands approach 0.09 units and return, twice, mirrored.'],
    contact: ['MISSING', '"Fingertips of both hands tap." Measured closest approach is 0.57 units, so no tap occurs.'],
    repetition: ['MATCH', 'Two taps, as the source states.'],
    twoHanded: ['MATCH', 'Symmetric: both hands do the same thing, mirrored.'],
    nonManual: ['AMBIG', 'The source gives no non-manual marker.'],
    concerns: ['Palms do not face each other.', 'No tap: the hands close toward each other and stop short.'],
  },
  bathroom: {
    overall: 'APPROX',
    handshape: ['MATCH', '`t_hand`, T hand.'],
    orientation: ['MATCH', 'Palm facing away from the signer is the default hand orientation in this rig.'],
    location: ['APPROX', 'Raised to `pos.y = 0.30`; the source only says "in front of the body".'],
    movement: ['APPROX', 'The wrist twists ±0.30 rad. The source describes a side-to-side shake, and also accepts a twist as a variant, so this is the variant rather than the primary form.'],
    contact: ['MATCH', 'None described, none present.'],
    repetition: ['MATCH', 'Two full shakes over 1.2 s, "a couple of times".'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MISSING', 'Head tilt and raised brows for the question form are not representable.'],
    concerns: ['Rendered as the twisting variant, not the shaking primary form.'],
  },
  how: {
    overall: 'MISSING',
    handshape: ['MATCH', '`curved_both` on both hands, a modified C with the thumbs alongside.'],
    orientation: ['APPROX', 'Both wrists roll 0.15 → −0.9 rad, which ends with the palms upward as described, but the starting "palms down or slightly back" is a judgement call.'],
    location: ['MISSING', '"Hands together, knuckles touching" cannot be produced: measured closest approach is 0.32 units, so the hands are apart from the first frame.'],
    movement: ['MATCH', 'Both hands roll forward together by the same amount, mirrored.'],
    contact: ['MISSING', 'Knuckles touching at the start is the anchor of this sign. It does not happen.'],
    repetition: ['APPROX', 'The source allows single or double; the sequence performs a single roll once.'],
    twoHanded: ['MATCH', 'Symmetric roll.'],
    nonManual: ['MISSING', 'Furrowed brows for the wh-question, or raised brows for "How are you?", drive the meaning. Not representable.'],
    concerns: ['The hands never meet, so the sign loses its contact anchor.', 'Brow marker is what distinguishes the two readings.'],
  },
  what: {
    overall: 'APPROX',
    handshape: ['MATCH', '`five_relaxed` on both hands, relaxed 5.'],
    orientation: ['AMBIG', 'The source does not state palm orientation.'],
    location: ['MATCH', 'Both hands in front of the body at `±0.14`.'],
    movement: ['MATCH', 'Outward and slightly forward: 0.12 units apart and 0.10 toward the viewer.'],
    contact: ['APPROX', 'No contact is described, but the two hands pass within 0.00–0.08 units of each other as they open, so they graze. That is incidental, not authored.'],
    repetition: ['MATCH', 'Single movement.'],
    twoHanded: ['MATCH', 'Symmetric: both hands do the same thing, mirrored.'],
    nonManual: ['MISSING', 'Wh-expression, hunched shoulders and a jutting head are part of the sign. None is representable.'],
    concerns: ['The hands graze each other at the start of the movement, which no source describes.'],
  },
  where: {
    overall: 'MATCH',
    handshape: ['MATCH', '`index_one`, INDEX handshape, explicitly not a D as the catalogue records.'],
    orientation: ['AMBIG', 'The source does not state palm orientation.'],
    location: ['MATCH', 'Held in front of the body at `pos.y = 0.20`.'],
    movement: ['MATCH', 'The wrist pivots ±0.40 rad, as "pivot side to side from the wrist and elbow" describes.'],
    contact: ['MATCH', 'None described, none present.'],
    repetition: ['MATCH', 'Loops one pivot cycle, matching "a couple of pivots".'],
    twoHanded: ['MATCH', 'One-handed.'],
    nonManual: ['MISSING', 'Furrowed eyebrows carry the wh-question. Not representable.'],
    concerns: ['Only the brow marker is missing; every manual parameter matches.'],
  },
  when: {
    overall: 'MISSING',
    handshape: ['APPROX', 'The animation uses `index_one` while the catalogue lists `index_both` as the entry pose; the two differ only in thumb curl and opposition (0.80/0.60 against 0.85/0.65).'],
    orientation: ['AMBIG', 'Only the non-dominant palm orientation is stated; the dominant hand is not described.'],
    location: ['MISSING', '"Index tips near each other, non-dominant upright". The dominant hand circles its own position 1.47 units from the non-dominant hand, so the two index tips are never near each other.'],
    movement: ['APPROX', 'A closed loop of 0.08 units radius is drawn, which is the right shape, but around the wrong centre.'],
    contact: ['MISSING', '"Fingertips touch at the end of the circle." Measured closest approach is 0.45 units.'],
    repetition: ['MATCH', 'A single circle.'],
    twoHanded: ['MATCH', 'Asymmetric and correctly so: the non-dominant track is static and upright, the dominant one orbits.'],
    nonManual: ['AMBIG', 'The source gives no non-manual marker.'],
    concerns: ['The orbit is centred on the dominant hand instead of the non-dominant index.', 'Catalogue pose and animation handshape disagree.'],
  },
}

/**
 * Measurements taken from the rendered scene, in stage units. Regenerate with
 * `node tools/fidelity-audit.mjs`; `tests/fidelity.test.mjs` fails if the live
 * scene stops matching them, which is what forces a re-audit after a change.
 */
export const MEASURED = {
  unit: 'stage units (1 palm length = 0.91)',
  handSeparation: {
    'my-name-is': 0.566,
    help: 0.672,
    stop: 0.472,
    pain: 0.572,
    more: 0.568,
    how: 0.32,
    what: 0.001,
    when: 0.448,
  },
}

export const REVIEW_STATUS = 'NOT_REVIEWED'
