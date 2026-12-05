/**
 * An articulated hand built from a real joint hierarchy.
 *
 * The palm is an extruded hand silhouette rather than a rounded box: a box read
 * as a soap bar, while an outline carries the shape people recognise — narrower
 * at the wrist, wider across the knuckles, with the thumb root on the radial
 * side. Every finger is still a chain of joints, so poses are genuine
 * articulations, not swapped models.
 *
 * Dimensions are in hand units: palm ≈ 1.0 tall, wrist at the origin, fingers
 * along +Y, palm facing +Z.
 */

import * as THREE from 'three'

const SKIN = new THREE.MeshStandardMaterial({
  color: 0xeef2fa,
  roughness: 0.62,
  metalness: 0.03,
})

const JOINT = new THREE.MeshStandardMaterial({
  color: 0x83a9ff,
  roughness: 0.45,
  metalness: 0.08,
})

const FINGERS = [
  { name: 'index', x: -0.245, y: 0.40, radius: 0.070, lengths: [0.235, 0.155, 0.115] },
  { name: 'middle', x: -0.082, y: 0.42, radius: 0.072, lengths: [0.255, 0.17, 0.125] },
  { name: 'ring', x: 0.078, y: 0.405, radius: 0.066, lengths: [0.23, 0.16, 0.115] },
  { name: 'pinky', x: 0.222, y: 0.365, radius: 0.056, lengths: [0.18, 0.125, 0.095] },
]

const THUMB = { x: -0.30, y: 0.12, z: 0.02, radius: 0.075, lengths: [0.185, 0.14, 0.10] }

/** Hand outline in the XY plane: wrist bottom, radial edge, knuckles, ulnar edge. */
function palmShape() {
  const shape = new THREE.Shape()
  shape.moveTo(-0.15, -0.66)
  shape.quadraticCurveTo(-0.26, -0.62, -0.27, -0.44)
  shape.quadraticCurveTo(-0.33, -0.2, -0.36, 0.1)
  shape.quadraticCurveTo(-0.37, 0.28, -0.30, 0.38)
  shape.quadraticCurveTo(-0.22, 0.46, -0.12, 0.44)
  shape.quadraticCurveTo(0.02, 0.49, 0.16, 0.45)
  shape.quadraticCurveTo(0.30, 0.42, 0.36, 0.30)
  shape.quadraticCurveTo(0.40, 0.02, 0.34, -0.26)
  shape.quadraticCurveTo(0.30, -0.48, 0.22, -0.56)
  shape.quadraticCurveTo(0.15, -0.64, 0.06, -0.68)
  shape.quadraticCurveTo(-0.06, -0.70, -0.15, -0.66)
  return shape
}

function capsule(radius, length) {
  const geometry = new THREE.CapsuleGeometry(radius, Math.max(0.02, length), 8, 14)
  const mesh = new THREE.Mesh(geometry, SKIN)
  mesh.position.y = length / 2
  return mesh
}

function knuckle(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.04, 16, 12), JOINT)
}

export function buildHand({ side = 'right' } = {}) {
  const sign = side === 'right' ? 1 : -1
  const group = new THREE.Group()
  group.name = `${side}-hand`

  const palmGeometry = new THREE.ExtrudeGeometry(palmShape(), {
    depth: 0.17,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 14,
  })
  const palm = new THREE.Mesh(palmGeometry, SKIN)
  // Centre the extrusion on the palm plane and mirror it for the left hand.
  palm.position.z = -0.085
  palm.scale.x = sign
  group.add(palm)

  const joints = {}

  for (const finger of FINGERS) {
    const mcp = new THREE.Group()
    mcp.position.set(finger.x * sign, finger.y, 0)
    group.add(mcp)

    let parent = mcp
    const chain = []
    finger.lengths.forEach((length, index) => {
      const radius = finger.radius * (1 - index * 0.08)
      parent.add(capsule(radius, length))
      parent.add(knuckle(radius))
      chain.push(parent)

      if (index < finger.lengths.length - 1) {
        const next = new THREE.Group()
        next.position.y = length
        parent.add(next)
        parent = next
      }
    })

    const fan = finger.name === 'index' ? 1 : finger.name === 'pinky' ? -1 : 0
    joints[finger.name] = { mcp, chain, fan }
  }

  // Thumb: rooted inside the palm on the radial side, angled out and forward so
  // opposition has somewhere to travel.
  const thumbBase = new THREE.Group()
  thumbBase.position.set(THUMB.x * sign, THUMB.y, 0.02)
  thumbBase.rotation.z = 0.9 * sign
  thumbBase.rotation.x = 0.25
  group.add(thumbBase)

  let thumbParent = thumbBase
  const thumbChain = []
  THUMB.lengths.forEach((length, index) => {
    const radius = THUMB.radius * (1 - index * 0.09)
    thumbParent.add(capsule(radius, length))
    thumbParent.add(knuckle(radius))
    thumbChain.push(thumbParent)
    if (index < THUMB.lengths.length - 1) {
      const next = new THREE.Group()
      next.position.y = length
      thumbParent.add(next)
      thumbParent = next
    }
  })

  const restThumbZ = thumbBase.rotation.z
  const restThumbX = thumbBase.rotation.x

  /**
   * Apply a pose from `poses.js`: 0 curl is a flat hand, 1 folds the finger into
   * the palm.
   */
  function apply(pose) {
    for (const [name, data] of Object.entries(joints)) {
      const index = ['index', 'middle', 'ring', 'pinky'].indexOf(name)
      const curl = pose.curl[index]
      const spread = pose.spread[index]

      data.mcp.rotation.x = 0.06 + curl * 1.15
      data.mcp.rotation.z = (spread * 2.4 + data.fan * 0.03) * sign

      const [, pip, dip] = data.chain
      if (pip) pip.rotation.x = curl * 1.5
      if (dip) dip.rotation.x = curl * 0.9
    }

    const opp = pose.thumbOpp
    thumbBase.rotation.z = restThumbZ - opp * 0.8 * sign
    thumbBase.rotation.x = restThumbX + opp * 0.42 - pose.thumbSpread * 0.35
    thumbBase.rotation.y = -pose.thumbSpread * 0.55 * sign
    if (thumbChain[1]) thumbChain[1].rotation.x = pose.thumbCurl * 1.05
    if (thumbChain[2]) thumbChain[2].rotation.x = pose.thumbCurl * 0.65

    group.rotation.set(pose.wrist[0], pose.wrist[1], pose.wrist[2])
    group.position.set(pose.pos[0] * sign, pose.pos[1], pose.pos[2])
  }

  return { group, apply, side }
}

export const HAND_MATERIALS = { SKIN, JOINT }
