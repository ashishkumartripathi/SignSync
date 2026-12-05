/**
 * Geometric measurements the sign-fidelity audit is built on.
 *
 * These are not opinions about ASL. They are facts about the scene the viewer
 * renders: how far apart the two hands get, whether a hand ever reaches the
 * region its description names, and whether a pose is reproduced identically
 * from the same data. Everything here is computed from the same modules the
 * application ships.
 */

import * as THREE from 'three'

import { buildHand } from '../src/asl/hand.js'
import { POSES } from '../src/asl/poses.js'
import { ANIMATIONS, sample } from '../src/asl/animations.js'
import { EXPRESSIONS } from '../src/asl/catalogue.js'
import { HAND_SCALE, SLOT_X, STAGE_Y } from '../src/asl/layout.js'

/** The non-dominant hand's idle pose, as the viewer sets it. */
export const RESTING = { ...POSES.five_relaxed, pos: [0, -0.46, -0.12], wrist: [0.25, 0, 0] }

export function createStage() {
  const right = buildHand({ side: 'right' })
  const left = buildHand({ side: 'left' })
  const rightSlot = new THREE.Group()
  rightSlot.scale.setScalar(HAND_SCALE)
  rightSlot.add(right.group)
  const leftSlot = new THREE.Group()
  leftSlot.scale.setScalar(HAND_SCALE)
  leftSlot.add(left.group)
  const stage = new THREE.Group()
  stage.add(rightSlot, leftSlot)

  function layout(twoHanded) {
    leftSlot.visible = twoHanded
    rightSlot.position.set(twoHanded ? SLOT_X : 0, STAGE_Y, 0)
    leftSlot.position.set(-SLOT_X, STAGE_Y, 0)
  }

  /** Apply a sign at normalised time t, exactly as the viewer does. */
  function applyAt(entry, t) {
    const animation = entry.animation ? ANIMATIONS[entry.animation] : null
    layout(entry.hand_count > 1)
    if (!animation) {
      right.apply(POSES[entry.pose] || POSES.flat_open)
      left.apply(RESTING)
    } else {
      const rightPose = sample(animation, 'right', t)
      const leftPose = sample(animation, 'left', t)
      if (rightPose) right.apply(rightPose)
      if (leftPose) left.apply(leftPose)
      else left.apply(RESTING)
    }
    stage.updateMatrixWorld(true)
  }

  return {
    stage,
    right,
    left,
    rightSlot,
    leftSlot,
    layout,
    applyAt,
    dispose() {
      right.dispose()
      left.dispose()
    },
  }
}

const scratch = new THREE.Vector3()

/** World-space vertices of a hand, optionally decimated. */
export function worldVertices(hand, stride = 1) {
  const points = []
  hand.group.traverse((object) => {
    if (!object.isMesh) return
    const position = object.geometry.attributes.position
    for (let i = 0; i < position.count; i += stride) {
      scratch.fromBufferAttribute(position, i)
      object.localToWorld(scratch)
      points.push(scratch.x, scratch.y, scratch.z)
    }
  })
  return points
}

/**
 * Nearest distance between two point clouds, via a uniform spatial hash.
 * Returns Infinity when nothing is within `cell * 2`.
 */
export function nearestDistance(a, b, initialCell = 0.08) {
  // Widen the grid until the two clouds have a neighbour in range, so a distant
  // pair returns a number rather than Infinity.
  for (let cell = initialCell; cell <= 3; cell *= 2) {
    const found = nearestDistanceAt(a, b, cell)
    if (found !== Infinity) return found
  }
  return Infinity
}

function nearestDistanceAt(a, b, cell) {
  const grid = new Map()
  const key = (x, y, z) => `${x}|${y}|${z}`
  for (let i = 0; i < b.length; i += 3) {
    const k = key(Math.floor(b[i] / cell), Math.floor(b[i + 1] / cell), Math.floor(b[i + 2] / cell))
    const bucket = grid.get(k)
    if (bucket) bucket.push(b[i], b[i + 1], b[i + 2])
    else grid.set(k, [b[i], b[i + 1], b[i + 2]])
  }
  let best = Infinity
  for (let i = 0; i < a.length; i += 3) {
    const cx = Math.floor(a[i] / cell)
    const cy = Math.floor(a[i + 1] / cell)
    const cz = Math.floor(a[i + 2] / cell)
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const bucket = grid.get(key(cx + dx, cy + dy, cz + dz))
          if (!bucket) continue
          for (let j = 0; j < bucket.length; j += 3) {
            const d = Math.hypot(a[i] - bucket[j], a[i + 1] - bucket[j + 1], a[i + 2] - bucket[j + 2])
            if (d < best) best = d
          }
        }
      }
    }
  }
  return best
}

/** Closest approach between the two hands over a sign's full duration. */
export function handSeparation(stage, entry, frames = 24, stride = 6) {
  let minimum = Infinity
  let at = 0
  for (let i = 0; i <= frames; i += 1) {
    const t = i / frames
    stage.applyAt(entry, t)
    if (entry.hand_count < 2) continue
    const rightPoints = worldVertices(stage.right, stride)
    const leftPoints = worldVertices(stage.left, stride)
    const distance = nearestDistance(rightPoints, leftPoints)
    if (distance < minimum) {
      minimum = distance
      at = t
    }
  }
  return { minimum, at }
}

/** Horizontal reach of a hand from its slot centre, for region checks. */
export function handReach(hand) {
  const points = worldVertices(hand, 4)
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 0; i < points.length; i += 3) {
    minX = Math.min(minX, points[i])
    maxX = Math.max(maxX, points[i])
    minY = Math.min(minY, points[i + 1])
    maxY = Math.max(maxY, points[i + 1])
    minZ = Math.min(minZ, points[i + 2])
    maxZ = Math.max(maxZ, points[i + 2])
  }
  return { minX, maxX, minY, maxY, minZ, maxZ }
}

export { EXPRESSIONS }
