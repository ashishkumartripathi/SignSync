/**
 * An anatomically informed hand: lofted surfaces on a real joint hierarchy.
 *
 * Why this is not a capsule chain
 * -------------------------------
 * V1 built the palm as a constant-depth extrusion and every phalanx as a
 * `CapsuleGeometry` of constant radius with a slightly larger sphere at each
 * joint. That construction cannot help reading as mechanical: a capsule has the
 * same diameter at the base as at the tip, so nothing tapers towards the finger
 * tip; a sphere bigger than the capsule around it reads as a bead on a string;
 * and an extrusion has one depth everywhere, so the palm has no thickness
 * profile, no thenar mass and no hollow.
 *
 * V2 replaces both primitives with lofted parametric surfaces:
 *
 *   - The palm is swept from horizontal cross-sections whose half-width,
 *     half-depth and centre drift along the height, with Gaussian masses added
 *     for the thenar and hypothenar eminences and a negative mass for the
 *     palmar hollow. Superellipse cross-sections (n = 2.45) give the palm its
 *     flattened, slightly squared slab shape instead of a cylinder.
 *   - Each phalanx is swept along its own axis with a radius *profile*: it
 *     flares at the joint, narrows through the shaft and, on the distal bone,
 *     necks in before the tuft widens again.
 *   - Joints are ellipsoids (r, 0.92 r, 0.88 r) baked into the *parent* bone.
 *     Because a child's base ring is (r, 0.88 r) at the pivot, it stays inside
 *     that ellipsoid for every rotation, so the hand stays watertight when it
 *     bends — with no bead, because the ellipsoid never exceeds the silhouette
 *     of the segments it joins.
 *   - The wrist continues into a short, rounded forearm stub that flares and
 *     then closes, so there is no flat cut at the wrist.
 *
 * Conventions (unchanged from V1 so poses.js keeps its meaning):
 *   hand units, wrist crease at y = 0, fingers along +Y, palm facing +Z,
 *   thumb towards -X for the right hand. The left hand is the same model
 *   mirrored on X — mirrored at build time, with the triangle winding reversed,
 *   rather than with a negative scale, which would invert the surface normals.
 */

import * as THREE from 'three'

const TAU = Math.PI * 2
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}
const bell = (x, mu, sigma) => Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma))

/**
 * Every dimension the model depends on, in hand units where the palm is
 * 1.06 long (wrist crease to the metacarpophalangeal line). Anatomical
 * proportions are taken to an adult hand: palm length : middle finger length
 * is 1.06 : 0.85, close to the 10.5 cm : 8.2 cm measured ratio.
 */
export const ANATOMY = {
  version: 'v2',
  palm: {
    // Wrist crease to the metacarpophalangeal line. Length : middle-finger
    // length is 0.99 : 0.87 — inside the range measured on adult hands.
    length: 0.99,
    wristHalfWidth: 0.268,
    wristHalfDepth: 0.162,
    // [u, halfWidth, halfDepth, centreX] — u is 0 at the wrist, 1 at the knuckles.
    sections: [
      [0.0, 0.268, 0.162, 0.0],
      [0.1, 0.296, 0.161, -0.007],
      [0.24, 0.332, 0.156, -0.014],
      [0.4, 0.364, 0.15, -0.018],
      [0.56, 0.39, 0.143, -0.015],
      [0.72, 0.405, 0.135, -0.01],
      [0.86, 0.413, 0.127, -0.004],
      [0.96, 0.409, 0.119, 0.0],
      [1.0, 0.399, 0.113, 0.0],
    ],
    squareness: 2.45,
    eminences: {
      // Radial-palmar mass. The thenar is the larger of the two and reaches
      // further distally; losing it is what makes a hand read as a paddle.
      thenar: { angle: 2.24, spread: 0.62, u: 0.32, uSpread: 0.21, height: 0.082 },
      hypothenar: { angle: 0.8, spread: 0.66, u: 0.24, uSpread: 0.17, height: 0.044 },
      hollow: { angle: Math.PI / 2, spread: 0.45, u: 0.44, uSpread: 0.26, height: -0.028 },
      dorsalArch: { angle: (3 * Math.PI) / 2, spread: 0.95, u: 0.52, uSpread: 0.34, height: 0.012 },
    },
    // The palm is fuller on the palmar side than the back of the hand.
    palmarBias: 0.085,
  },
  forearm: { flare: 0.05, flareOver: 0.1, capStart: 0.075, capLength: 0.105 },
  fingers: [
    {
      name: 'index',
      index: 0,
      x: -0.328,
      y: 0.955,
      z: 0.004,
      fan: 1,
      lengths: [0.355, 0.242, 0.198],
      radius: 0.090,
    },
    {
      name: 'middle',
      index: 1,
      x: -0.104,
      y: 0.985,
      z: 0.0,
      fan: 0,
      lengths: [0.372, 0.253, 0.204],
      radius: 0.092,
    },
    {
      name: 'ring',
      index: 2,
      x: 0.088,
      y: 0.958,
      z: -0.002,
      fan: 0,
      lengths: [0.358, 0.243, 0.198],
      radius: 0.086,
    },
    {
      name: 'pinky',
      index: 3,
      x: 0.258,
      y: 0.918,
      z: -0.008,
      fan: -1,
      lengths: [0.286, 0.193, 0.157],
      radius: 0.076,
    },
  ],
  thumb: {
    // The thumb's carpometacarpal joint sits low and palmar, inside the thenar
    // mass, and its column leaves at about 35 degrees to the fingers. Setting it
    // high, or close to the palm, makes it read as a fifth finger.
    cmc: [-0.252, 0.3, 0.098],
    lengths: [0.285, 0.2, 0.165],
    radius: 0.124,
    // At rest the thumb column leaves the thenar mass at ~23° from the palm's
    // long axis and tilts forward; opposition swings it across the palm from
    // there. A larger rest angle is what makes a thumb look hitched out.
    rest: { z: 0.52, x: 0.3, y: 0.3 },
  },
  articulation: {
    // Full curl (curl = 1) has to close the fist onto the palm, not into a
    // hollow ring in front of it. 90 / 100 / 60 degrees puts the fingertip in
    // the distal palmar crease; the earlier 77 / 90 / 56 left a 2 cm gap.
    mcpRest: 0.05,
    mcpFlex: 1.52,
    pipRest: 0.03,
    pipFlex: 1.7,
    dipRest: 0.02,
    dipFlex: 1.02,
    spreadGain: 2.4,
    fanGain: 0.03,
    thumbMcpRest: 0.12,
    thumbMcpFlex: 1.05,
    thumbIpRest: 0.1,
    thumbIpFlex: 0.8,
    thumbOppositionZ: 1.05,
    thumbOppositionX: 0.55,
    thumbSpreadZ: 0.32,
  },
}

/** Anatomical limits, in radians, used by the validation suite. */
export const JOINT_LIMITS = {
  mcpFlex: [0, 1.6],
  pipFlex: [0, 1.75],
  dipFlex: [0, 1.2],
  mcpAbduction: [-0.35, 0.35],
  wrist: [-1.6, 1.6],
  thumbMcp: [-0.2, 1.4],
  thumbIp: [-0.1, 1.1],
}

// ---------------------------------------------------------------- materials

/**
 * Materials belong to the viewer instance, not to the module, so that
 * disposing a viewer really frees everything it created.
 */
export function createHandMaterials() {
  const skin = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fd,
    roughness: 0.58,
    metalness: 0,
    // A little coat and sheen gives porcelain its soft edge without the wet
    // highlight that reads as injection-moulded plastic.
    clearcoat: 0.16,
    clearcoatRoughness: 0.82,
    sheen: 0.35,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color(0xdbe6ff),
  })
  const landmark = new THREE.MeshStandardMaterial({
    color: 0x3f6fe0,
    roughness: 0.35,
    metalness: 0.05,
    emissive: new THREE.Color(0x1b3fa8),
    emissiveIntensity: 0.25,
  })
  return { skin, landmark }
}

export function disposeHandMaterials(materials) {
  for (const material of Object.values(materials || {})) {
    if (material && typeof material.dispose === 'function') material.dispose()
  }
}

// ------------------------------------------------------------- mesh building

class MeshBuilder {
  constructor() {
    this.positions = []
    this.indices = []
  }

  vertex(x, y, z) {
    this.positions.push(x, y, z)
    return this.positions.length / 3 - 1
  }

  triangle(a, b, c) {
    this.indices.push(a, b, c)
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}

/**
 * Emit one ring of points. `mirror` flips the X axis for the left hand; the
 * caller must then also reverse the triangle winding, which `stitch`/`fan` do.
 */
function emitRing(builder, points, mirror) {
  const indices = []
  for (const point of points) {
    const x = mirror ? -point[0] : point[0]
    indices.push(builder.vertex(x, point[1], point[2]))
  }
  return indices
}

function stitch(builder, lower, upper, mirror) {
  const count = lower.length
  for (let j = 0; j < count; j += 1) {
    const k = (j + 1) % count
    if (mirror) {
      builder.triangle(lower[j], lower[k], upper[k])
      builder.triangle(lower[j], upper[k], upper[j])
    } else {
      builder.triangle(lower[j], upper[k], lower[k])
      builder.triangle(lower[j], upper[j], upper[k])
    }
  }
}

function fan(builder, ring, pole, mirror, outwardUp) {
  const count = ring.length
  for (let j = 0; j < count; j += 1) {
    const k = (j + 1) % count
    if (outwardUp === mirror) builder.triangle(pole, ring[j], ring[k])
    else builder.triangle(pole, ring[k], ring[j])
  }
}

/** Superellipse: |x/a|^n + |z/b|^n = 1, sampled by angle. */
function superellipse(angle, a, b, n) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const e = 2 / n
  return [a * Math.sign(cos) * Math.abs(cos) ** e, b * Math.sign(sin) * Math.abs(sin) ** e]
}

// ------------------------------------------------------------------- palm

function sampleSections(sections, u) {
  if (u <= sections[0][0]) return sections[0].slice(1)
  const last = sections.length - 1
  if (u >= sections[last][0]) return sections[last].slice(1)
  for (let i = 0; i < last; i += 1) {
    const a = sections[i]
    const b = sections[i + 1]
    if (u <= b[0]) {
      const k = smoothstep(a[0], b[0], u)
      return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)]
    }
  }
  return sections[last].slice(1)
}

/** Radial offset contributed by the thenar, hypothenar, hollow and arch. */
function eminenceOffset(angle, u) {
  const { thenar, hypothenar, hollow, dorsalArch } = ANATOMY.palm.eminences
  let offset = 0
  for (const mass of [thenar, hypothenar, hollow, dorsalArch]) {
    const delta = Math.atan2(Math.sin(angle - mass.angle), Math.cos(angle - mass.angle))
    offset += mass.height * Math.exp(-(delta ** 2) / (2 * mass.spread ** 2)) * bell(u, mass.u, mass.uSpread)
  }
  return offset
}

function palmSection(y) {
  const palm = ANATOMY.palm
  const forearm = ANATOMY.forearm
  if (y < 0) {
    const depth = -y
    const flare = 1 + forearm.flare * smoothstep(0, forearm.flareOver, depth)
    const cap = Math.cos(clamp((depth - forearm.capStart) / forearm.capLength, 0, 1) * (Math.PI / 2))
    return {
      a: palm.wristHalfWidth * flare * cap,
      b: palm.wristHalfDepth * flare * cap,
      cx: 0,
      u: 0,
    }
  }
  const u = clamp(y / palm.length, 0, 1)
  const [a, b, cx] = sampleSections(palm.sections, u)
  return { a, b, cx, u }
}

function palmRingPoints(y) {
  const palm = ANATOMY.palm
  const section = palmSection(y)
  const points = []
  const segments = 48
  for (let j = 0; j < segments; j += 1) {
    const angle = (j / segments) * TAU
    const [x, z] = superellipse(angle, section.a, section.b, palm.squareness)
    const offset = eminenceOffset(angle, section.u)
    const bias = 1 + palm.palmarBias * Math.sin(angle)
    points.push([
      section.cx + x + offset * Math.cos(angle),
      y,
      (z + offset * Math.sin(angle)) * bias,
    ])
  }
  return points
}

function addPalm(builder, mirror) {
  const palm = ANATOMY.palm
  const heights = []
  // Forearm stub, wrist crease, then the palm body.
  for (const depth of [0.18, 0.155, 0.125, 0.09, 0.055, 0.025]) {
    heights.push(-depth)
  }
  const steps = 22
  for (let i = 0; i <= steps; i += 1) {
    heights.push((i / steps) * palm.length)
  }

  let previous = null
  for (const y of heights) {
    const ring = emitRing(builder, palmRingPoints(y), mirror)
    if (previous) stitch(builder, previous, ring, mirror)
    previous = ring
  }

  // Rounded distal ridge over the knuckle line.
  for (const [lift, scale] of [[0.012, 0.8], [0.024, 0.42]]) {
    const section = palmSection(palm.length)
    const points = []
    for (let j = 0; j < 48; j += 1) {
      const angle = (j / 48) * TAU
      const [x, z] = superellipse(angle, section.a * scale, section.b * scale, palm.squareness)
      points.push([x, palm.length + lift, z])
    }
    const ring = emitRing(builder, points, mirror)
    stitch(builder, previous, ring, mirror)
    previous = ring
  }
  const top = builder.vertex(0, palm.length + 0.032, 0)
  fan(builder, previous, top, mirror, true)

  // Rounded forearm terminus at the bottom.
  const bottomRing = emitRing(builder, palmRingPoints(-0.18), mirror)
  const bottom = builder.vertex(0, -0.196, 0)
  fan(builder, bottomRing, bottom, mirror, false)

  // Thenar / CMC mass and one boss per knuckle, so the finger roots emerge from
  // a mound instead of a hole.
  addEllipsoid(builder, mirror, -0.244, 0.312, 0.074, 0.132, 0.142, 0.122)
  for (const finger of ANATOMY.fingers) {
    const jointRadius = finger.radius * 1.1
    addEllipsoid(
      builder,
      mirror,
      finger.x,
      finger.y,
      finger.z,
      jointRadius * 1.08,
      jointRadius * 0.95,
      jointRadius * 1.02,
    )
  }
  // Interdigital webbing. Filling the valley between two finger bases is what
  // turns the distal palm edge into a row of arches instead of a straight wall,
  // and it stops a splayed finger from showing a notch at its root.
  const fingers = ANATOMY.fingers
  for (let i = 0; i < fingers.length - 1; i += 1) {
    const a = fingers[i]
    const b = fingers[i + 1]
    const midX = (a.x + b.x) / 2
    const gap = Math.abs(b.x - a.x)
    const baseY = Math.min(a.y, b.y) - 0.012
    addEllipsoid(
      builder,
      mirror,
      midX,
      baseY,
      (a.z + b.z) / 2,
      gap * 0.52,
      (a.radius + b.radius) * 0.46,
      (a.radius + b.radius) * 0.82,
    )
  }
  return builder
}

function addEllipsoid(builder, mirror, cx, cy, cz, rx, ry, rz, segments = 22, rows = 12) {
  const ringIndexes = []
  for (let i = 1; i < rows; i += 1) {
    const phi = (i / rows) * Math.PI
    const ringRadius = Math.sin(phi)
    const points = []
    for (let j = 0; j < segments; j += 1) {
      const theta = (j / segments) * TAU
      points.push([
        cx + Math.cos(theta) * ringRadius * rx,
        cy + Math.cos(phi) * ry,
        cz + Math.sin(theta) * ringRadius * rz,
      ])
    }
    ringIndexes.push(emitRing(builder, points, mirror))
  }
  for (let i = 0; i < ringIndexes.length - 1; i += 1) {
    stitch(builder, ringIndexes[i], ringIndexes[i + 1], mirror)
  }
  const north = builder.vertex(mirror ? -cx : cx, cy + ry, cz)
  const south = builder.vertex(mirror ? -cx : cx, cy - ry, cz)
  fan(builder, ringIndexes[0], north, mirror, true)
  fan(builder, ringIndexes[ringIndexes.length - 1], south, mirror, false)
}

// ------------------------------------------------------------------- bones

/**
 * Sweep one bone along +Y. `radiusAt(t)` and `depthAt(t)` are normalised so a
 * caller can express flare, waist and tuft as a few control points.
 */
function addBone(builder, mirror, { length, radiusAt, depthAt, segments = 20, rings = 14, tip = false }) {
  let first = null
  let previous = null
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings
    const radius = radiusAt(t)
    const depth = depthAt(t)
    const points = []
    for (let j = 0; j < segments; j += 1) {
      const angle = (j / segments) * TAU
      const [x, z] = superellipse(angle, radius, radius * depth, 2.1)
      points.push([x, t * length, z])
    }
    const ring = emitRing(builder, points, mirror)
    if (previous) stitch(builder, previous, ring, mirror)
    else first = ring
    previous = ring
  }
  // Root closes just below the pivot so the cap sits inside the parent's joint
  // ellipsoid; the tip is domed, because a fingertip is a pad, not a cut pipe.
  const root = builder.vertex(0, -radiusAt(0) * 0.3, 0)
  fan(builder, first, root, mirror, false)

  if (tip) {
    const cap = builder.vertex(0, length + radiusAt(1) * 0.62, 0)
    fan(builder, previous, cap, mirror, true)
  }
  return previous
}

/** Radius control points: [t, r]. Smoothstep between neighbours. */
function radiusProfile(keys, scale) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1] * scale
    const last = keys.length - 1
    if (t >= keys[last][0]) return keys[last][1] * scale
    for (let i = 0; i < last; i += 1) {
      if (t <= keys[i + 1][0]) {
        const k = smoothstep(keys[i][0], keys[i + 1][0], t)
        return lerp(keys[i][1], keys[i + 1][1], k) * scale
      }
    }
    return keys[last][1] * scale
  }
}

function depthProfile(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1]
    const last = keys.length - 1
    if (t >= keys[last][0]) return keys[last][1]
    for (let i = 0; i < last; i += 1) {
      if (t <= keys[i + 1][0]) {
        const k = smoothstep(keys[i][0], keys[i + 1][0], t)
        return lerp(keys[i][1], keys[i + 1][1], k)
      }
    }
    return keys[last][1]
  }
}

// -------------------------------------------------------------------- hand

export function buildHand({ side = 'right', materials = createHandMaterials() } = {}) {
  const mirror = side === 'left'
  const sign = mirror ? -1 : 1
  const rig = ANATOMY.articulation

  const group = new THREE.Group()
  group.name = `${side}-hand`
  const wrist = new THREE.Group()
  wrist.name = `${side}-wrist`
  group.add(wrist)

  const meshes = []
  const shadowed = (mesh) => {
    mesh.castShadow = true
    mesh.receiveShadow = true
    meshes.push(mesh)
    return mesh
  }

  // Palm, forearm stub, knuckle bosses — one merged surface.
  const palm = shadowed(new THREE.Mesh(addPalm(new MeshBuilder(), mirror).geometry(), materials.skin))
  palm.name = `${side}-palm`
  wrist.add(palm)

  // ------------------------------------------------------------- fingers
  const fingers = {}
  for (const finger of ANATOMY.fingers) {
    const r = finger.radius
    const mcpRadius = r * 1.1
    const pipRadius = r * 0.955
    const dipRadius = r * 0.875

    const mcp = new THREE.Group()
    mcp.name = `${side}-${finger.name}-mcp`
    mcp.position.set(finger.x * sign, finger.y, finger.z)
    wrist.add(mcp)

    const bones = []
    const chain = [mcp]
    let parent = mcp
    const jointRadii = [mcpRadius, pipRadius, dipRadius, r * 0.72]

    finger.lengths.forEach((length, index) => {
      const isLast = index === 2
      const base = jointRadii[index]
      const next = jointRadii[index + 1]
      const builder = new MeshBuilder()
      // Flare at the proximal end to meet the joint, taper through the shaft.
      // A phalanx is widest at its joints and waisted between them. An even
      // taper from base to tip is what makes a finger read as a tube; the waist
      // is what makes it read as a bone with knuckles on either side.
      const keys = isLast
        ? [
            [0, base],
            [0.15, base * 0.93],
            [0.55, r * 0.735],
            [0.82, r * 0.665],
            [1, r * 0.715],
          ]
        : [
            [0, base],
            [0.16, base * 0.93],
            [0.55, next * 0.945],
            [0.85, next * 0.975],
            [1, next],
          ]
      addBone(builder, mirror, {
        length,
        radiusAt: radiusProfile(keys, 1),
        depthAt: depthProfile(isLast
          ? [[0, 0.9], [0.25, 0.84], [0.8, 0.82], [1, 0.9]]
          : [[0, 0.9], [0.2, 0.85], [0.85, 0.86], [1, 0.88]]),
        segments: 18,
        rings: 12,
        tip: isLast,
      })
      // The joint at the far end belongs to this bone so it does not spin with
      // the child.
      if (!isLast) {
        addEllipsoid(builder, mirror, 0, length, 0, next, next * 0.92, next * 0.88, 18, 10)
      }
      const mesh = shadowed(new THREE.Mesh(builder.geometry(), materials.skin))
      mesh.name = `${side}-${finger.name}-bone-${index}`
      parent.add(mesh)
      bones.push(mesh)

      if (!isLast) {
        const child = new THREE.Group()
        child.name = `${side}-${finger.name}-${index === 0 ? 'pip' : 'dip'}`
        child.position.y = length
        parent.add(child)
        parent = child
        chain.push(child)
      }
    })

    fingers[finger.name] = {
      index: finger.index,
      fan: finger.fan,
      mcp,
      pip: chain[1] || null,
      dip: chain[2] || null,
      bones,
      tip: { y: finger.y + finger.lengths.reduce((a, b) => a + b, 0), x: finger.x },
    }
  }

  // --------------------------------------------------------------- thumb
  const [cmcX, cmcY, cmcZ] = ANATOMY.thumb.cmc
  const cmc = new THREE.Group()
  cmc.name = `${side}-thumb-cmc`
  cmc.position.set(cmcX * sign, cmcY, cmcZ)
  wrist.add(cmc)

  const thumbBones = []
  let thumbParent = cmc
  const thumbJoints = [ANATOMY.thumb.radius * 1.02, ANATOMY.thumb.radius * 0.93, ANATOMY.thumb.radius * 0.83, ANATOMY.thumb.radius * 0.6]
  ANATOMY.thumb.lengths.forEach((length, index) => {
    const isLast = index === 2
    const base = thumbJoints[index]
    const next = thumbJoints[index + 1]
    const keys = isLast
      ? [[0, base], [0.15, base * 0.94], [0.6, ANATOMY.thumb.radius * 0.64], [1, ANATOMY.thumb.radius * 0.69]]
      : [[0, base], [0.17, base * 0.93], [0.6, next * 0.95], [1, next]]
    const builder = new MeshBuilder()
    addBone(builder, mirror, {
      length,
      radiusAt: radiusProfile(keys, 1),
      depthAt: depthProfile([[0, 0.92], [0.24, 0.88], [0.86, 0.86], [1, 0.9]]),
      segments: 20,
      rings: 13,
      tip: isLast,
    })
    if (!isLast) addEllipsoid(builder, mirror, 0, length, 0, next, next * 0.93, next * 0.9, 18, 10)
    const mesh = shadowed(new THREE.Mesh(builder.geometry(), materials.skin))
    mesh.name = `${side}-thumb-bone-${index}`
    thumbParent.add(mesh)
    thumbBones.push(mesh)
    if (!isLast) {
      const child = new THREE.Group()
      child.name = `${side}-thumb-${index === 0 ? 'mcp' : 'ip'}`
      child.position.y = length
      thumbParent.add(child)
      thumbParent = child
    }
  })

  const thumb = {
    cmc,
    mcp: cmc.children.find((child) => child.name.endsWith('-mcp')),
    ip: thumbBones[2].parent,
    bones: thumbBones,
  }

  // ------------------------------------------------------------ landmarks
  // Six Electric Blue reference studs, one per metacarpophalangeal joint and
  // one at the thumb base. They are deliberately small: an anatomical marker,
  // not a robot joint.
  const landmarks = []
  for (const finger of ANATOMY.fingers) {
    const stud = new THREE.Mesh(
      new THREE.SphereGeometry(finger.radius * 0.19, 16, 12),
      materials.landmark,
    )
    stud.name = `${side}-landmark-${finger.name}`
    stud.position.set(finger.x * sign, finger.y + finger.radius * 0.16, -finger.radius * 0.86)
    wrist.add(stud)
    landmarks.push(stud)
  }
  const thumbStud = new THREE.Mesh(
    new THREE.SphereGeometry(ANATOMY.thumb.radius * 0.17, 16, 12),
    materials.landmark,
  )
  thumbStud.name = `${side}-landmark-thumb`
  thumbStud.position.set(-0.19 * sign, 0.38, -0.06)
  wrist.add(thumbStud)
  landmarks.push(thumbStud)

  // ------------------------------------------------------------- the pose
  const rest = ANATOMY.thumb.rest

  function apply(pose) {
    const curl = pose.curl
    const spread = pose.spread
    for (const finger of Object.values(fingers)) {
      const index = finger.index
      const value = curl[index]
      finger.mcp.rotation.x = rig.mcpRest + value * rig.mcpFlex
      finger.mcp.rotation.z = (spread[index] * rig.spreadGain + finger.fan * rig.fanGain) * sign
      if (finger.pip) finger.pip.rotation.x = rig.pipRest + value * rig.pipFlex
      if (finger.dip) finger.dip.rotation.x = rig.dipRest + value * rig.dipFlex
    }

    const opposition = pose.thumbOpp
    const abduction = pose.thumbSpread
    // Opposition is not a single hinge: the thumb column adducts across the
    // palm (Z), flexes towards it (X) and rotates medially (Y). Driving all
    // three is what brings the pad to face the fingers.
    cmc.rotation.z = (rest.z - opposition * rig.thumbOppositionZ + abduction * rig.thumbSpreadZ) * sign
    cmc.rotation.x = rest.x + opposition * rig.thumbOppositionX
    cmc.rotation.y = (rest.y + opposition * 0.72) * sign
    if (thumb.mcp) thumb.mcp.rotation.x = rig.thumbMcpRest + pose.thumbCurl * rig.thumbMcpFlex
    if (thumb.ip) thumb.ip.rotation.x = rig.thumbIpRest + pose.thumbCurl * rig.thumbIpFlex

    wrist.rotation.set(pose.wrist[0], pose.wrist[1] + (pose.roll || 0), pose.wrist[2])
    group.position.set(pose.pos[0] * sign, pose.pos[1], pose.pos[2])
  }

  /** Rest pose so a freshly built hand is never in a T-pose. */
  apply({
    curl: [0.12, 0.12, 0.12, 0.12],
    spread: [0, 0, 0, 0],
    thumbCurl: 0.2,
    thumbOpp: 0.1,
    thumbSpread: 0.2,
    wrist: [0, 0, 0],
    pos: [0, 0, 0],
    roll: 0,
  })

  const tipLocal = new THREE.Vector3()
  function tipWorld(fingerName) {
    const finger = fingers[fingerName]
    if (!finger) return null
    const bone = finger.bones[2]
    tipLocal.set(0, ANATOMY.fingers[finger.index].lengths[2], 0)
    group.updateMatrixWorld(true)
    return bone.localToWorld(tipLocal.clone())
  }

  function palmWorldCentre() {
    group.updateMatrixWorld(true)
    return wrist.localToWorld(new THREE.Vector3(0, ANATOMY.palm.length * 0.5, 0))
  }

  function thumbTipWorld() {
    group.updateMatrixWorld(true)
    return thumbBones[2].localToWorld(
      new THREE.Vector3(0, ANATOMY.thumb.lengths[2], 0),
    )
  }

  function dispose() {
    for (const mesh of [...meshes, ...landmarks]) {
      mesh.geometry.dispose()
    }
  }

  return {
    group,
    wrist,
    side,
    apply,
    rig: { palm, fingers, thumb, landmarks },
    tipWorld,
    palmWorldCentre,
    thumbTipWorld,
    dispose,
  }
}
