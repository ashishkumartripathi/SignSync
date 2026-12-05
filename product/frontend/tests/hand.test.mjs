/**
 * Validation suite for the V2 hand model, its rig and its animation.
 *
 * Everything here runs on the real geometry and the real joint hierarchy in
 * Node — no browser, no GPU. The checks are geometric rather than visual: they
 * can prove that the palm narrows towards the wrist, that a full curl closes
 * onto the palm instead of into a ring in front of it, that opposition carries
 * the thumb across the palm, and that no pose drives a joint past its
 * anatomical limit. They cannot prove the model *looks* like a hand; that is
 * what tools/model-capture.mjs and the screenshots are for.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { ANATOMY, JOINT_LIMITS, buildHand, createHandMaterials, disposeHandMaterials } from '../src/asl/hand.js'
import { POSES, pose } from '../src/asl/poses.js'
import { ANIMATIONS, sample } from '../src/asl/animations.js'
import { EXPRESSIONS } from '../src/asl/catalogue.js'
import { resolveContact } from '../src/asl/contact.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const read = (file) => readFile(path.join(here, '..', 'src', 'asl', file), 'utf8')

const neutral = (over = {}) => pose({ ...over })

function signedVolume(geometry) {
  const position = geometry.attributes.position
  const index = geometry.index
  const a = new THREE_VEC()
  const b = new THREE_VEC()
  const c = new THREE_VEC()
  let volume = 0
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    const i0 = index ? index.getX(i) : i
    const i1 = index ? index.getX(i + 1) : i + 1
    const i2 = index ? index.getX(i + 2) : i + 2
    a.set(position.getX(i0), position.getY(i0), position.getZ(i0))
    b.set(position.getX(i1), position.getY(i1), position.getZ(i1))
    c.set(position.getX(i2), position.getY(i2), position.getZ(i2))
    volume += a.dot(b.clone().cross(c)) / 6
  }
  return volume
}

/** Minimal vector so the suite does not need three for this helper. */
class THREE_VEC {
  constructor() {
    this.x = 0
    this.y = 0
    this.z = 0
  }

  set(x, y, z) {
    this.x = x
    this.y = y
    this.z = z
    return this
  }

  clone() {
    return new THREE_VEC().set(this.x, this.y, this.z)
  }

  cross(other) {
    return new THREE_VEC().set(
      this.y * other.z - this.z * other.y,
      this.z * other.x - this.x * other.z,
      this.x * other.y - this.y * other.x,
    )
  }

  dot(other) {
    return this.x * other.x + this.y * other.y + this.z * other.z
  }
}

function widthAt(geometry, y, tolerance = 0.02) {
  const position = geometry.attributes.position
  let width = 0
  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(position.getY(i) - y) > tolerance) continue
    width = Math.max(width, Math.abs(position.getX(i)))
  }
  return width
}

/** Deepest palmar surface point in an X window at a given height. */
function palmarDepth(geometry, y, xMin, xMax, tolerance = 0.03) {
  const position = geometry.attributes.position
  let depth = -Infinity
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    if (x < xMin || x > xMax) continue
    if (Math.abs(position.getY(i) - y) > tolerance) continue
    depth = Math.max(depth, position.getZ(i))
  }
  return depth
}

test('both hands build as a closed surface with outward faces', () => {
  for (const side of ['right', 'left']) {
    const hand = buildHand({ side })
    let meshes = 0
    hand.group.traverse((object) => {
      if (!object.isMesh) return
      meshes += 1
      const position = object.geometry.attributes.position
      assert.ok(position.count > 32, `${side} ${object.name} is degenerate`)
      for (let i = 0; i < position.count; i += 1) {
        assert.ok(Number.isFinite(position.getX(i)), `${side} ${object.name} has a non-finite vertex`)
      }
    })
    assert.ok(meshes >= 20, `${side} hand has only ${meshes} meshes`)

    // A closed, outward-facing mesh has positive signed volume. A winding
    // mistake — including the one a negative-scale mirror produces — turns it
    // negative and makes the model render inside out.
    assert.ok(signedVolume(hand.rig.palm.geometry) > 0, `${side} palm faces inward`)
    for (const finger of Object.values(hand.rig.fingers)) {
      for (const bone of finger.bones) {
        assert.ok(signedVolume(bone.geometry) > 0, `${side} ${bone.name} faces inward`)
      }
    }
    hand.dispose()
  }
})

test('the palm narrows towards the wrist and widens across the knuckles', () => {
  const hand = buildHand({ side: 'right' })
  const geometry = hand.rig.palm.geometry
  const wrist = widthAt(geometry, 0)
  const mid = widthAt(geometry, 0.5)
  const knuckles = widthAt(geometry, 0.9)
  // The thenar eminence pushes the radial edge out as far as the knuckle line,
  // which is correct anatomy — so the wrist is the only guaranteed narrow point.
  assert.ok(wrist < mid, `wrist ${wrist} is not narrower than mid-palm ${mid}`)
  assert.ok(wrist < knuckles, `wrist ${wrist} is not narrower than the knuckles ${knuckles}`)
  assert.ok(Math.min(mid, knuckles) / wrist > 1.25, `palm only widens by ${(Math.min(mid, knuckles) / wrist).toFixed(2)}x`)

  let widest = 0
  let widestY = 0
  for (let y = -0.15; y <= 1.0; y += 0.02) {
    const width = widthAt(geometry, y, 0.011)
    if (width > widest) {
      widest = width
      widestY = y
    }
  }
  assert.ok(widestY > 0.45, `the palm is widest at y ${widestY.toFixed(2)}, too close to the wrist`)
  hand.dispose()
})

test('the thenar mass is deeper than the hypothenar', () => {
  const hand = buildHand({ side: 'right' })
  const geometry = hand.rig.palm.geometry
  // Radial side of a right hand is -X.
  const thenar = palmarDepth(geometry, 0.4, -0.34, -0.1)
  const hypothenar = palmarDepth(geometry, 0.4, 0.1, 0.34)
  assert.ok(thenar > hypothenar + 0.025, `thenar ${thenar.toFixed(3)} vs hypothenar ${hypothenar.toFixed(3)}`)
  hand.dispose()
})

test('finger lengths follow adult proportions', () => {
  const total = Object.fromEntries(
    ANATOMY.fingers.map((finger) => [finger.name, finger.lengths.reduce((sum, part) => sum + part, 0)]),
  )
  assert.ok(total.middle > total.ring, 'middle finger must be the longest')
  assert.ok(total.ring > total.index, 'ring must sit between middle and index')
  assert.ok(total.index > total.pinky, 'pinky must be the shortest')
  assert.ok(Math.abs(total.index / total.middle - 0.95) < 0.05, `index/middle ${total.index / total.middle}`)
  assert.ok(Math.abs(total.pinky / total.middle - 0.75) < 0.05, `pinky/middle ${total.pinky / total.middle}`)
  const palmToFinger = ANATOMY.palm.length / total.middle
  assert.ok(palmToFinger > 1.1 && palmToFinger < 1.35, `palm:middle ${palmToFinger.toFixed(2)}`)

  for (const finger of ANATOMY.fingers) {
    const [proximal, middle, distal] = finger.lengths
    assert.ok(proximal > middle && middle > distal, `${finger.name} phalanges are not in descending order`)
    assert.ok(proximal / finger.lengths.reduce((a, b) => a + b, 0) > 0.4, `${finger.name} proximal phalanx is short`)
  }
})

test('every finger is a three-joint chain hung off the wrist', () => {
  const hand = buildHand({ side: 'right' })
  for (const [name, finger] of Object.entries(hand.rig.fingers)) {
    assert.equal(finger.mcp.parent, hand.wrist, `${name} mcp is not parented to the wrist`)
    assert.equal(finger.pip.parent, finger.mcp, `${name} pip is not a child of the mcp`)
    assert.equal(finger.dip.parent, finger.pip, `${name} dip is not a child of the pip`)
    const lengths = ANATOMY.fingers[finger.index].lengths
    assert.ok(Math.abs(finger.pip.position.y - lengths[0]) < 1e-9, `${name} pip offset`)
    assert.ok(Math.abs(finger.dip.position.y - lengths[1]) < 1e-9, `${name} dip offset`)
    assert.equal(finger.bones.length, 3, `${name} does not have three bones`)
  }
  assert.equal(hand.rig.thumb.bones.length, 3, 'thumb does not have three bones')
  assert.equal(hand.rig.thumb.mcp.parent, hand.rig.thumb.cmc, 'thumb mcp is not a child of the cmc')
  hand.dispose()
})

test('a full curl closes the fist onto the palm, not into a ring in front of it', () => {
  const hand = buildHand({ side: 'right' })
  hand.apply(neutral({ curl: [0, 0, 0, 0] }))
  const straight = hand.tipWorld('middle')
  hand.apply(neutral({ curl: [1, 1, 1, 1] }))
  const closed = hand.tipWorld('middle')

  assert.ok(straight.y > 1.6, `straight fingertip only reaches ${straight.y.toFixed(2)}`)
  assert.ok(straight.z < 0.2, `straight fingertip is already curled to z ${straight.z.toFixed(2)}`)
  // Palm surface sits near z = 0.2 at this height; the tip has to stop around
  // there, not float a third of a palm-length in front of it.
  assert.ok(closed.z < 0.26, `closed fingertip sits at z ${closed.z.toFixed(3)}, in front of the palm`)
  assert.ok(closed.y < 0.85 && closed.y > 0.45, `closed fingertip lands at y ${closed.y.toFixed(2)}`)
  hand.dispose()
})

test('articulation is finger-specific and monotonic', () => {
  const hand = buildHand({ side: 'right' })
  const rest = hand.tipWorld('index')
  hand.apply(neutral({ curl: [0.5, 0, 0, 0] }))
  const half = hand.tipWorld('index')
  hand.apply(neutral({ curl: [1, 0, 0, 0] }))
  const full = hand.tipWorld('index')

  // Curling swings the fingertip forward and then back down towards the palm,
  // so height — not depth — is the monotonic measure of how far it has folded.
  assert.ok(half.z > rest.z + 0.1, 'half curl did not move the index finger')
  assert.ok(half.y < rest.y - 0.3, 'half curl did not fold the finger')
  assert.ok(full.y < half.y - 0.2, 'full curl did not fold further than half curl')

  // Curling the index must not move the middle finger.
  hand.apply(neutral({ curl: [0, 0, 0, 0] }))
  const middleRest = hand.tipWorld('middle')
  hand.apply(neutral({ curl: [1, 0, 0, 0] }))
  const middleWhileIndexCurls = hand.tipWorld('middle')
  assert.ok(middleRest.distanceTo(middleWhileIndexCurls) < 1e-6, 'curling one finger moved another')
  hand.dispose()
})

test('thumb opposition carries the pad across the palm', () => {
  const hand = buildHand({ side: 'right' })
  hand.apply(neutral({ curl: [0, 0, 0, 0], thumbOpp: 0, thumbCurl: 0 }))
  const open = hand.thumbTipWorld()
  hand.apply(neutral({ curl: [1, 1, 1, 1], thumbOpp: 1, thumbCurl: 0.8 }))
  const opposed = hand.thumbTipWorld()

  assert.ok(open.x < -0.3, `resting thumb tip is at x ${open.x.toFixed(2)}, not out on the radial side`)
  assert.ok(opposed.x > open.x + 0.35, `opposition only moved the tip ${(opposed.x - open.x).toFixed(2)}`)
  assert.ok(opposed.x > 0, 'opposed thumb tip did not cross the palm')

  // Opposition is judged against the middle fingertip, which is the pad the
  // thumb is supposed to meet — not against the index base on the far side.
  hand.apply(neutral({ curl: [1, 1, 1, 1], thumbOpp: 0, thumbCurl: 0.8 }))
  const folded = hand.tipWorld('middle')
  hand.apply(neutral({ curl: [0, 0, 0, 0], thumbOpp: 0, thumbCurl: 0 }))
  const openHand = hand.tipWorld('middle')
  const before = Math.hypot(open.x - openHand.x, open.y - openHand.y, open.z - openHand.z)
  const after = Math.hypot(opposed.x - folded.x, opposed.y - folded.y, opposed.z - folded.z)
  assert.ok(after < before * 0.75, `opposition left the tip ${after.toFixed(2)} from the fingers`)
  hand.dispose()
})

test('every catalogue pose stays inside the anatomical joint limits', () => {
  const hand = buildHand({ side: 'right' })
  const check = (label, value) => {
    for (const [name, finger] of Object.entries(hand.rig.fingers)) {
      const mcp = finger.mcp.rotation
      assert.ok(mcp.x >= JOINT_LIMITS.mcpFlex[0] - 1e-6 && mcp.x <= JOINT_LIMITS.mcpFlex[1] + 1e-6,
        `${label} ${name} mcp ${mcp.x.toFixed(3)}`)
      assert.ok(Math.abs(mcp.z) <= JOINT_LIMITS.mcpAbduction[1] + 1e-6, `${label} ${name} abduction ${mcp.z.toFixed(3)}`)
      assert.ok(finger.pip.rotation.x <= JOINT_LIMITS.pipFlex[1] + 1e-6, `${label} ${name} pip`)
      assert.ok(finger.dip.rotation.x <= JOINT_LIMITS.dipFlex[1] + 1e-6, `${label} ${name} dip`)
    }
    const thumb = hand.rig.thumb
    assert.ok(thumb.mcp.rotation.x <= JOINT_LIMITS.thumbMcp[1] + 1e-6, `${label} thumb mcp`)
    assert.ok(thumb.ip.rotation.x <= JOINT_LIMITS.thumbIp[1] + 1e-6, `${label} thumb ip`)
    for (const axis of hand.wrist.rotation.toArray().slice(0, 3)) {
      assert.ok(Math.abs(axis) <= JOINT_LIMITS.wrist[1] + 1e-6, `${label} wrist ${axis.toFixed(3)}`)
    }
  }

  for (const [name, value] of Object.entries(POSES)) check(`pose:${name}`, value)
  for (const [name, animation] of Object.entries(ANIMATIONS)) {
    for (let i = 0; i <= 20; i += 1) {
      const value = sample(animation, 'right', i / 20)
      if (value) check(`anim:${name}@${i}`, value)
    }
  }
  hand.dispose()
})

test('poses and samples are reproducible', () => {
  const a = buildHand({ side: 'right' })
  const b = buildHand({ side: 'right' })
  const value = POSES.o_squish
  a.apply(value)
  b.apply(value)
  a.apply(value)
  for (const finger of Object.keys(a.rig.fingers)) {
    const first = a.tipWorld(finger)
    const second = b.tipWorld(finger)
    assert.ok(first.distanceTo(second) < 1e-9, `${finger} tip differs between two identical builds`)
  }

  const animation = ANIMATIONS.stop
  const s1 = sample(animation, 'left', 0.42)
  const s2 = sample(animation, 'left', 0.42)
  assert.deepEqual(s1, s2, 'sampling the same time twice gave different poses')
  a.dispose()
  b.dispose()
})

test('animation sampling is continuous for every sequence', () => {
  const hand = buildHand({ side: 'right' })
  let worst = 0
  for (const [name, animation] of Object.entries(ANIMATIONS)) {
    for (const side of ['right', 'left']) {
      if (!animation[side]) continue
      const poses = []
      for (let i = 0; i <= 120; i += 1) {
        const value = sample(animation, side, i / 120)
        poses.push(value)
      }
      for (let i = 1; i < poses.length; i += 1) {
        hand.apply(poses[i - 1])
        const before = hand.tipWorld('middle')
        hand.apply(poses[i])
        const after = hand.tipWorld('middle')
        const step = before.distanceTo(after)
        worst = Math.max(worst, step)
        assert.ok(step < 0.06, `${name}/${side} jumps ${step.toFixed(3)} units between samples`)
      }
    }
  }
  assert.ok(worst > 0, 'no animation actually moved')
  hand.dispose()
})

test('two-handed sequences drive both hands on one clock', () => {
  for (const entry of EXPRESSIONS.filter((item) => item.two_handed)) {
    const animation = ANIMATIONS[entry.animation]
    assert.ok(animation, `${entry.id} has no animation`)
    assert.ok(animation.left && animation.left.length > 1, `${entry.id} has no left track`)
    assert.equal(animation.left[0].t, 0, `${entry.id} left track does not start at 0`)
    assert.equal(animation.left[animation.left.length - 1].t, 1, `${entry.id} left track does not end at 1`)
    // The two hands share the sequence duration because the viewer drives both
    // from the same normalised time; a quarter and a half through must return
    // poses for both sides rather than falling back to rest.
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      assert.ok(sample(animation, 'right', t), `${entry.id} right at ${t}`)
      assert.ok(sample(animation, 'left', t), `${entry.id} left at ${t}`)
    }
  }
})

test('the palm does not deform when a pose is applied', () => {
  const hand = buildHand({ side: 'right' })
  const position = hand.rig.palm.geometry.attributes.position
  const sample = [0, 37, 101, 501, 1203].map((i) => position.getX(i) + position.getY(i) * 7 + position.getZ(i) * 13)
  hand.apply(POSES.fist_s)
  hand.apply(POSES.flat_open)
  hand.apply(neutral({ curl: [0.4, 0.9, 0.2, 1], thumbOpp: 1, wrist: [0.6, -0.4, 0.3], roll: 0.5 }))
  const after = [0, 37, 101, 501, 1203].map((i) => position.getX(i) + position.getY(i) * 7 + position.getZ(i) * 13)
  assert.deepEqual(after, sample, 'the palm mesh was mutated by posing')
  hand.dispose()
})

test('the model reads as a hand from the side as well as the front', () => {
  const hand = buildHand({ side: 'right' })
  hand.apply(POSES.flat_open)
  hand.group.updateMatrixWorld(true)
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  hand.group.traverse((object) => {
    if (!object.isMesh) return
    const position = object.geometry.attributes.position
    for (let i = 0; i < position.count; i += 1) {
      minX = Math.min(minX, position.getX(i))
      maxX = Math.max(maxX, position.getX(i))
      minY = Math.min(minY, position.getY(i))
      maxY = Math.max(maxY, position.getY(i))
      minZ = Math.min(minZ, position.getZ(i))
      maxZ = Math.max(maxZ, position.getZ(i))
    }
  })
  const width = maxX - minX
  const height = maxY - minY
  const depth = maxZ - minZ
  // An open hand is roughly as wide as it is tall and about a third as deep. A
  // regression to a flat slab or to a box breaks one of these.
  assert.ok(height / width > 1.15 && height / width < 2.1, `height/width ${(height / width).toFixed(2)}`)
  assert.ok(width / depth > 2.2 && width / depth < 4.4, `width/depth ${(width / depth).toFixed(2)}`)
  hand.dispose()
})

test('the renderer and the rig contain no sign-specific branching', async () => {
  const sources = await Promise.all([read('viewer.js'), read('hand.js'), read('contact.js')])
  const haystack = sources.join('\n').toLowerCase()
  for (const entry of EXPRESSIONS) {
    assert.ok(!haystack.includes(`'${entry.id}'`), `${entry.id} is hardcoded in the renderer`)
    if (entry.animation) {
      assert.ok(!haystack.includes(`'${entry.animation}'`), `${entry.animation} is hardcoded in the renderer`)
    }
  }
})

test('hand materials are owned by the caller and can be disposed', () => {
  const materials = createHandMaterials()
  assert.ok(materials.skin && materials.landmark)
  assert.equal(materials.skin.type, 'MeshPhysicalMaterial')
  const hand = buildHand({ side: 'right', materials })
  assert.equal(hand.rig.palm.material, materials.skin, 'the hand did not use the injected material')
  hand.dispose()
  disposeHandMaterials(materials)
  disposeHandMaterials(materials)
})

test('contact resolution separates overlapping hands and leaves touching ones alone', () => {
  const half = { x: 0.4, y: 0.4 }
  const still = resolveContact({ x: -0.7, y: 0 }, { x: 0.7, y: 0 }, half)
  assert.deepEqual(still, { x: 0, y: 0 }, 'distant hands were moved')

  const side = resolveContact({ x: -0.05, y: 0 }, { x: 0.05, y: 0 }, half)
  assert.ok(side.x > 0, 'side-by-side overlap was not pushed apart on X')
  assert.equal(side.y, 0)

  const stacked = resolveContact({ x: 0, y: 0 }, { x: 0.02, y: 0.12 }, half)
  assert.ok(stacked.y > 0, 'stacked overlap was not separated on Y')

  const touching = resolveContact({ x: -0.6, y: 0 }, { x: 0.62, y: 0 }, half)
  assert.deepEqual(touching, { x: 0, y: 0 }, 'hands that only touch were pushed apart')
})
