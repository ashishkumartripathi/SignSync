import assert from 'node:assert/strict'
import test from 'node:test'

import {
  EXPRESSIONS,
  LANGUAGE,
  RECOGNITION,
  byId,
  matches,
  summary,
} from '../src/asl/catalogue.js'
import { ANIMATIONS, animationFor, sample } from '../src/asl/animations.js'
import { POSES, mix, pose } from '../src/asl/poses.js'

const STATUSES = new Set(Object.values(RECOGNITION))
const VERIFICATION = new Set(['verified', 'partially_verified', 'unresolved'])

test('exactly nineteen expressions, all ASL, with unique ids', () => {
  assert.equal(EXPRESSIONS.length, 19)
  const ids = new Set(EXPRESSIONS.map((entry) => entry.id))
  assert.equal(ids.size, 19)
  for (const entry of EXPRESSIONS) {
    assert.equal(entry.language, LANGUAGE)
    assert.ok(entry.label.length > 1)
    assert.ok(entry.category)
    assert.ok(entry.sign_type === 'single_sign' || entry.sign_type === 'phrase')
    assert.ok([1, 2].includes(entry.hand_count))
  }
})

test('every entry is sourced and carries an explicit verification status', () => {
  for (const entry of EXPRESSIONS) {
    assert.ok(entry.sources.length > 0, `${entry.id} has no source`)
    for (const source of entry.sources) {
      assert.match(source.url, /^https:\/\//, `${entry.id} source must be https`)
      assert.ok(source.title)
    }
    assert.ok(VERIFICATION.has(entry.verification), `${entry.id} verification`)
    assert.ok(STATUSES.has(entry.recognition_status), `${entry.id} status`)
    assert.ok(entry.recognition_note.length > 10)
  }
})

test('only ILY is within the existing static engine', () => {
  const statics = EXPRESSIONS.filter((entry) => entry.recognition_status === RECOGNITION.STATIC)
  assert.deepEqual(statics.map((entry) => entry.id), ['i-love-you'])
  assert.equal(statics[0].static_capable, true)
})

test('pending research is never presented as complete', () => {
  const pending = EXPRESSIONS.filter((entry) => entry.verification === 'unresolved')
  for (const entry of pending) {
    assert.equal(entry.recognition_status, RECOGNITION.PENDING)
  }
  // The library must at least be honest about partial entries.
  assert.ok(summary().verified + summary().partial === 19)
})

test('every referenced pose exists', () => {
  for (const entry of EXPRESSIONS) {
    assert.ok(POSES[entry.pose], `${entry.id} references missing pose ${entry.pose}`)
  }
})

test('every referenced animation exists, and only where movement is verified', () => {
  for (const entry of EXPRESSIONS) {
    if (entry.animation === null) {
      assert.equal(entry.dynamic, false, `${entry.id} is dynamic but has no animation`)
      continue
    }
    assert.ok(ANIMATIONS[entry.animation], `${entry.id} references missing animation`)
    assert.equal(animationFor(entry).loop !== undefined, true)
    assert.ok(entry.dynamic || entry.phrase, `${entry.id} has animation but is not dynamic`)
  }
})

test('two-handed entries animate both hands', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.two_handed)) {
    const animation = animationFor(entry)
    assert.ok(animation, `${entry.id} is two-handed without an animation`)
    assert.ok(Array.isArray(animation.left) && animation.left.length > 0, `${entry.id} has no left-hand track`)
  }
})

test('animation tracks are ordered, bounded and sample correctly', () => {
  for (const [name, animation] of Object.entries(ANIMATIONS)) {
    assert.ok(animation.duration > 300, `${name} duration`)
    for (const side of ['right', 'left']) {
      const track = animation[side]
      if (!track) continue
      assert.equal(track[0].t, 0, `${name}/${side} must start at 0`)
      assert.equal(track[track.length - 1].t, 1, `${name}/${side} must end at 1`)
      for (let i = 1; i < track.length; i += 1) {
        assert.ok(track[i].t >= track[i - 1].t, `${name}/${side} out of order at ${i}`)
      }
    }
    const start = sample(animation, 'right', 0)
    const mid = sample(animation, 'right', 0.5)
    const end = sample(animation, 'right', 1)
    assert.ok(start && mid && end)
    assert.equal(start.pos.length, 3)
    assert.ok(sample(animation, 'right', -1).pos[1] === start.pos[1])
    assert.ok(sample(animation, 'right', 9).pos[1] === end.pos[1])
  }
})

test('poses stay inside the legal ranges', () => {
  for (const [name, value] of Object.entries(POSES)) {
    for (const curl of value.curl) assert.ok(curl >= 0 && curl <= 1, `${name} curl`)
    assert.ok(value.thumbCurl >= 0 && value.thumbCurl <= 1, `${name} thumbCurl`)
    assert.ok(value.thumbOpp >= 0 && value.thumbOpp <= 1, `${name} thumbOpp`)
    assert.equal(value.pos.length, 3)
  }
})

test('mix interpolates endpoints exactly', () => {
  const a = pose({ curl: [0, 0, 0, 0], pos: [0, 1, 2] })
  const b = pose({ curl: [1, 1, 1, 1], pos: [2, 3, 4] })
  assert.deepEqual(mix(a, b, 0).curl, [0, 0, 0, 0])
  assert.deepEqual(mix(a, b, 1).curl, [1, 1, 1, 1])
  assert.equal(mix(a, b, 0.5).pos[1], 2)
})

test('filters and search behave', () => {
  assert.equal(EXPRESSIONS.filter((e) => matches(e, { shape: 'two_handed' })).length, 8)
  assert.equal(EXPRESSIONS.filter((e) => matches(e, { shape: 'static' })).length, 1)
  assert.equal(EXPRESSIONS.filter((e) => matches(e, { query: 'thank' })).length, 1)
  assert.equal(EXPRESSIONS.filter((e) => matches(e, { category: 'questions' })).length, 4)
  assert.equal(byId('stop').label, 'Stop')
  assert.equal(byId('nope'), null)
})

test('summary counts are derived, not hardcoded', () => {
  const counts = summary()
  assert.equal(counts.total, 19)
  assert.equal(counts.verified + counts.partial + counts.pending, 19)
  assert.equal(counts.static, EXPRESSIONS.filter((e) => e.static_capable).length)
  assert.equal(counts.dynamic, EXPRESSIONS.filter((e) => e.dynamic).length)
})
