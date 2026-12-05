/**
 * Sign-fidelity contracts.
 *
 * These tests do not judge ASL. They enforce that the audit tells the truth
 * about the code, and that the code keeps the properties the audit depends on:
 *
 *   - every catalogue entry has an assessment, and its overall verdict follows
 *     the documented rule;
 *   - every claim about contact agrees with the geometry that renders;
 *   - the recorded measurements still match the scene, so a change to an
 *     animation fails here instead of silently invalidating the audit;
 *   - poses, animations and catalogue records stay consistent with each other.
 *
 * Anything genuinely about sign production belongs to a human reviewer, not to
 * this file.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'

import { EXPRESSIONS } from '../src/asl/catalogue.js'
import { POSES } from '../src/asl/poses.js'
import { ANIMATIONS, animationFor, sample } from '../src/asl/animations.js'
import { ASSESSMENTS, FEATURES, MEASURED, REVIEW_STATUS, VERDICTS } from '../src/asl/fidelity.js'
import { buildHand } from '../src/asl/hand.js'
import { createStage, handSeparation, worldVertices } from '../tools/fidelity-measure.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..', '..', '..')

const MANUAL = ['handshape', 'orientation', 'location', 'movement', 'contact', 'repetition', 'twoHanded']
const SEVERITY = { MATCH: 0, AMBIG: 0, APPROX: 1, MISSING: 2 }
// Records store the short code; VERDICTS maps it to the published name. Both are
// valid, so the vocabulary accepts either.
const VOCABULARY = new Set([...Object.values(VERDICTS), ...Object.keys(VERDICTS)])

const SHORT = {
  SOURCE_SUPPORTED: 'SUPPORTED',
  SOURCE_AMBIGUOUS: 'AMBIG',
  IMPLEMENTATION_MATCHES_DESCRIPTION: 'MATCH',
  IMPLEMENTATION_APPROXIMATE: 'APPROX',
  IMPLEMENTATION_MISSING_FEATURE: 'MISSING',
  REQUIRES_SIGNER_REVIEW: 'REVIEW',
}
const short = (code) => SHORT[code] || code

function deriveOverall(record) {
  let worst = 'MATCH'
  for (const key of MANUAL) {
    const code = record[key][0]
    if ((SEVERITY[code] ?? 0) > SEVERITY[worst]) worst = code
  }
  return worst
}

const stage = createStage()
const separation = new Map()
for (const entry of EXPRESSIONS.filter((item) => item.hand_count > 1)) {
  separation.set(entry.id, handSeparation(stage, entry, 24, 6).minimum)
}

test('every catalogue entry has a complete fidelity assessment', () => {
  const ids = new Set(EXPRESSIONS.map((entry) => entry.id))
  assert.equal(Object.keys(ASSESSMENTS).length, ids.size, 'assessment count does not match the catalogue')
  for (const entry of EXPRESSIONS) {
    const record = ASSESSMENTS[entry.id]
    assert.ok(record, `${entry.id} has no assessment`)
    for (const [key] of FEATURES) {
      assert.ok(record[key], `${entry.id} has no verdict for ${key}`)
      assert.ok(VOCABULARY.has(record[key][0]), `${entry.id}.${key}: ${record[key][0]} is not a classification`)
      assert.ok(record[key][1].length > 10, `${entry.id}.${key} has no stated basis`)
    }
    assert.ok(VOCABULARY.has(record.overall), `${entry.id}: ${record.overall} is not a classification`)
  }
  for (const id of Object.keys(ASSESSMENTS)) assert.ok(ids.has(id), `${id} is assessed but not catalogued`)
})

test('overall verdicts follow the documented rule rather than a feeling', () => {
  for (const entry of EXPRESSIONS) {
    const record = ASSESSMENTS[entry.id]
    assert.equal(
      short(record.overall),
      deriveOverall(record),
      `${entry.id}: overall says ${record.overall} but its manual features give ${short(deriveOverall(record))}`,
    )
  }
})

test('nothing is marked community-reviewed', async () => {
  assert.equal(REVIEW_STATUS, 'NOT_REVIEWED')
  const audit = JSON.parse(await readFile(path.join(repo, 'docs', 'indep', 'sign-fidelity.json'), 'utf8'))
  assert.equal(audit.reviewed, false, 'the audit claims a human review')
  assert.equal(audit.reviewStatus, 'NOT_REVIEWED')
  for (const entry of audit.assessments) {
    assert.notEqual(entry.overall, 'REQUIRES_SIGNER_REVIEW', `${entry.id} is resting on an unrecorded review`)
  }
})

test('every claim about two-hand contact agrees with the geometry', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.hand_count > 1)) {
    const { minimum } = handSeparation(stage, entry, 24, 6)
    const claim = ASSESSMENTS[entry.id].contact[0]
    const text = `measured ${minimum.toFixed(3)}`
    if (claim === 'IMPLEMENTATION_MISSING_FEATURE') {
      // "Missing" must mean the hands really do not meet.
      assert.ok(minimum > 0.15, `${entry.id} claims its contact is missing but the hands come within ${text}`)
    }
    if (claim === 'IMPLEMENTATION_MATCHES_DESCRIPTION') {
      assert.ok(minimum < 0.03, `${entry.id} claims its contact matches but the hands only reach ${text}`)
    }
  }
})

test('missing contact on a one-handed sign is about the hand, not the other hand', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.hand_count === 1)) {
    const claim = ASSESSMENTS[entry.id].contact[0]
    if (claim !== 'IMPLEMENTATION_MISSING_FEATURE') continue
    assert.doesNotMatch(
      entry.contact_points,
      /non-dominant|both hands|other hand/i,
      `${entry.id} is one-handed but its missing contact describes a second hand`,
    )
  }
})

test('the recorded measurements still match the scene', async () => {
  const audit = JSON.parse(await readFile(path.join(repo, 'docs', 'indep', 'sign-fidelity.json'), 'utf8'))
  for (const [id, recorded] of Object.entries(MEASURED.handSeparation)) {
    const live = separation.get(id)
    assert.ok(live !== undefined, `${id} is recorded as two-handed but the catalogue disagrees`)
    assert.ok(
      Math.abs(live - recorded) <= 0.03,
      `${id}: closest approach moved from ${recorded} to ${live.toFixed(3)} — re-run tools/fidelity-audit.mjs`,
    )
    const published = audit.measurements.handSeparation[id]
    assert.ok(Math.abs(published - recorded) <= 0.03, `${id}: published matrix is stale`)
  }
  assert.equal(audit.reviewed, false, 'the audit must not claim it has been reviewed')
})

test('dynamic entries animate, static entries do not, and nothing moves by accident', () => {
  for (const entry of EXPRESSIONS) {
    const animation = animationFor(entry)
    if (entry.animation === null) {
      assert.equal(animation, null, `${entry.id} has an animation but declares none`)
      assert.equal(entry.dynamic, false, `${entry.id} is marked dynamic without movement`)
      continue
    }
    assert.ok(animation, `${entry.id} names a missing animation`)
    assert.ok(animation.duration > 0, `${entry.id} has no duration`)
    const track = animation.right
    assert.ok(track.length >= 2, `${entry.id} has a single keyframe, so nothing moves`)
    const first = track[0].pose
    const last = track[track.length - 1].pose
    const moved = JSON.stringify(first) !== JSON.stringify(last) || animation.loop
    assert.ok(moved, `${entry.id} has keyframes that never differ`)
  }
})

test('missing movement data is recorded as missing, not invented', () => {
  for (const entry of EXPRESSIONS) {
    const saysNone = /^none\b/i.test(entry.movement.trim())
    if (saysNone) {
      assert.equal(entry.animation, null, `${entry.id} says there is no movement but animates anyway`)
      assert.equal(entry.dynamic, false, `${entry.id} says there is no movement but is marked dynamic`)
    } else {
      assert.ok(entry.animation, `${entry.id} describes movement but has no sequence`)
    }
  }
})

test('a sign with no verified movement has no decorative animation', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.verification === 'verified')) {
    if (entry.animation === null) {
      assert.match(entry.movement, /^none\b/i, `${entry.id} has no animation but describes movement`)
    }
  }
})

test('the catalogue pose and the animation handshape agree', () => {
  // Only the dominant track is comparable: `pose` names the dominant handshape,
  // and `hand_configuration_secondary` is null on every entry, so the
  // non-dominant shape is carried by the animation alone.
  const differing = []
  for (const entry of EXPRESSIONS) {
    if (!entry.animation) continue
    const animation = ANIMATIONS[entry.animation]
    const declared = POSES[entry.pose]
    const first = sample(animation, 'right', 0)
    let worst = 0
    for (let i = 0; i < 4; i += 1) {
      worst = Math.max(worst, Math.abs(first.curl[i] - declared.curl[i]))
      worst = Math.max(worst, Math.abs(first.spread[i] - declared.spread[i]))
    }
    worst = Math.max(worst, Math.abs(first.thumbCurl - declared.thumbCurl))
    worst = Math.max(worst, Math.abs(first.thumbOpp - declared.thumbOpp))
    assert.ok(worst <= 0.2, `${entry.id}: first keyframe differs from ${entry.pose} by ${worst.toFixed(2)}`)
    if (worst > 1e-9) differing.push(entry.id)
  }
  // Documented in the audit: WHEN lists index_both in the catalogue and uses
  // index_one in its animation. Any new divergence has to be explained too.
  assert.deepEqual(differing, ['when'], `unexpected handshape divergence: ${differing.join(', ')}`)
})

test('hand orientation stays finite and readable through every sequence', () => {
  const hand = buildHand({ side: 'right' })
  const normal = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  for (const [name, animation] of Object.entries(ANIMATIONS)) {
    let previous = null
    for (let i = 0; i <= 60; i += 1) {
      const value = sample(animation, 'right', i / 60)
      if (!value) continue
      hand.apply(value)
      hand.group.updateMatrixWorld(true)
      hand.wrist.getWorldQuaternion(quaternion)
      normal.set(0, 0, 1).applyQuaternion(quaternion)
      assert.ok(Number.isFinite(normal.x + normal.y + normal.z), `${name} produced a non-finite orientation`)
      assert.ok(Math.abs(normal.length() - 1) < 1e-6, `${name} produced a non-unit palm normal`)
      if (previous) {
        // The palm must not flip hemisphere in a single step; a 90° jump is an
        // orientation discontinuity, not animation.
        assert.ok(normal.dot(previous) > 0, `${name} flips the palm at ${(i / 60).toFixed(2)}`)
      }
      previous = normal.clone()
    }
  }
  hand.dispose()
})

test('two-handed sequences drive both hands from one clock', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.two_handed)) {
    const animation = ANIMATIONS[entry.animation]
    assert.ok(animation.left, `${entry.id} has no non-dominant track`)
    assert.equal(animation.left[0].t, 0, `${entry.id} left track does not start at 0`)
    assert.equal(animation.left[animation.left.length - 1].t, 1, `${entry.id} left track does not end at 1`)
    for (const t of [0, 0.33, 0.5, 0.67, 1]) {
      assert.ok(sample(animation, 'left', t), `${entry.id} has no left pose at ${t}`)
      assert.ok(sample(animation, 'right', t), `${entry.id} has no right pose at ${t}`)
    }
    // Roles: a sign whose hands are described differently must not have two
    // identical tracks.
    const rightMotion = animation.right.map((key) => JSON.stringify([key.pose.pos, key.pose.wrist]))
    const leftMotion = animation.left.map((key) => JSON.stringify([key.pose.pos, key.pose.wrist]))
    const identical = rightMotion.length === leftMotion.length && rightMotion.every((value, i) => value === leftMotion[i])
    if (entry.id === 'when' || entry.id === 'stop' || entry.id === 'help' || entry.id === 'my-name-is') {
      assert.ok(!identical, `${entry.id} describes asymmetrical roles but animates identical tracks`)
    }
  }
})

test('the same pose data renders identically twice', () => {
  const a = createStage()
  const b = createStage()
  try {
    for (const entry of EXPRESSIONS) {
      a.applyAt(entry, 0.35)
      b.applyAt(entry, 0.35)
      for (const side of ['right', 'left']) {
        const left = worldVertices(a[side], 17)
        const right = worldVertices(b[side], 17)
        assert.equal(left.length, right.length, `${entry.id}/${side}: vertex count differs between builds`)
        let worst = 0
        for (let i = 0; i < left.length; i += 1) worst = Math.max(worst, Math.abs(left[i] - right[i]))
        assert.ok(worst < 1e-9, `${entry.id}/${side}: renders differ by ${worst}`)
      }
    }
  } finally {
    a.dispose()
    b.dispose()
  }
})

test('every pose is complete', () => {
  for (const [name, value] of Object.entries(POSES)) {
    assert.ok(value, `${name} is referenced but not defined`)
    assert.equal(value.curl.length, 4, `${name}.curl`)
    assert.equal(value.spread.length, 4, `${name}.spread`)
    assert.equal(value.wrist.length, 3, `${name}.wrist`)
    assert.equal(value.pos.length, 3, `${name}.pos`)
    for (const key of ['thumbCurl', 'thumbOpp', 'thumbSpread', 'roll']) {
      assert.equal(typeof value[key], 'number', `${name}.${key} is not a number`)
    }
    for (const curl of value.curl) assert.ok(curl >= 0 && curl <= 1, `${name}.curl out of range`)
    for (const spread of value.spread) assert.ok(Math.abs(spread) <= 1, `${name}.spread out of range`)
  }
})
