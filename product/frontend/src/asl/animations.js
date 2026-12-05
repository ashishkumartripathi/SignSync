/**
 * Keyframe sequences for the signs whose movement is described by a cited source.
 *
 * Each keyframe is a named pose plus the parameters that actually move for that
 * sign — the wrist for a wave, the whole hand for a chop, both hands for a tap.
 * A sign with no verified movement (ILY) has no sequence at all rather than a
 * decorative one.
 *
 * `loop` is true only where the source describes repetition for its own sake
 * (a wave, a chest circle, a two-tap).
 */

import { POSES, pose } from './poses.js'

const base = (name, over = {}) => ({ ...POSES[name], ...pose(over) })

/** Shorthand: keyframe at t (0..1) with a pose. */
const key = (t, name, over) => ({ t, pose: base(name, over || {}) })

export const ANIMATIONS = {
  hello: {
    duration: 1500,
    loop: true,
    right: [
      // Flat hand raised to head height, sweeping side to side.
      key(0.0, 'flat_open', { wrist: [0, -0.35, 0.12], pos: [-0.18, 0.52, 0] }),
      key(0.5, 'flat_open', { wrist: [0, 0.28, 0.12], pos: [0.1, 0.52, 0] }),
      key(1.0, 'flat_open', { wrist: [0, -0.35, 0.12], pos: [-0.18, 0.52, 0] }),
    ],
  },

  thank_you: {
    duration: 1300,
    loop: false,
    right: [
      // Fingertips at the lips, then forward and slightly down.
      key(0.0, 'flat_open', { wrist: [0.1, 0, -0.25], pos: [-0.05, 0.42, 0.06] }),
      key(0.45, 'flat_open', { wrist: [0.18, 0.05, -0.1], pos: [-0.02, 0.36, 0.28] }),
      key(1.0, 'flat_open', { wrist: [0.35, 0.08, 0], pos: [0.0, 0.24, 0.42] }),
    ],
  },

  yes: {
    duration: 900,
    loop: true,
    right: [
      // The fist nods: the wrist bends, the arm barely moves.
      key(0.0, 'fist_s', { wrist: [-0.22, 0, 0], pos: [0, 0.3, 0.1] }),
      key(0.5, 'fist_s', { wrist: [0.28, 0, 0], pos: [0, 0.32, 0.1] }),
      key(1.0, 'fist_s', { wrist: [-0.22, 0, 0], pos: [0, 0.3, 0.1] }),
    ],
  },

  no: {
    duration: 1000,
    loop: true,
    right: [
      // Index and middle tap down onto the thumb, twice.
      key(0.0, 'no_hand', { wrist: [0.1, 0, 0], pos: [0, 0.3, 0.12] }),
      key(0.25, 'no_hand', { wrist: [0.32, 0, 0], pos: [0, 0.28, 0.12], curl: [0.55, 0.55, 1, 1] }),
      key(0.5, 'no_hand', { wrist: [0.1, 0, 0], pos: [0, 0.3, 0.12] }),
      key(0.75, 'no_hand', { wrist: [0.32, 0, 0], pos: [0, 0.28, 0.12], curl: [0.55, 0.55, 1, 1] }),
      key(1.0, 'no_hand', { wrist: [0.1, 0, 0], pos: [0, 0.3, 0.12] }),
    ],
  },

  help: {
    duration: 1200,
    loop: false,
    right: [
      // Dominant fist, lifted by the non-dominant hand.
      key(0.0, 'a_loose', { wrist: [0.15, 0, 0], pos: [0.02, 0.02, 0.16] }),
      key(0.55, 'a_loose', { wrist: [0.05, 0, 0], pos: [0.02, 0.2, 0.18] }),
      key(1.0, 'a_loose', { wrist: [0.0, 0, 0], pos: [0.02, 0.26, 0.18] }),
    ],
    left: [
      // Palm up under the dominant hand, rising with it.
      key(0.0, 'flat_open', { wrist: [1.35, 0, 0.2], pos: [-0.16, -0.1, 0.16] }),
      key(0.55, 'flat_open', { wrist: [1.35, 0, 0.2], pos: [-0.16, 0.08, 0.18] }),
      key(1.0, 'flat_open', { wrist: [1.35, 0, 0.2], pos: [-0.16, 0.14, 0.18] }),
    ],
  },

  please: {
    duration: 1600,
    loop: true,
    right: [
      // Flat hand on the chest, circling clockwise.
      key(0.0, 'flat_open', { wrist: [0.95, 0, 0], pos: [0.0, 0.05, 0.24] }),
      key(0.25, 'flat_open', { wrist: [0.95, -0.18, 0], pos: [0.1, 0.02, 0.24] }),
      key(0.5, 'flat_open', { wrist: [0.95, 0, 0], pos: [0.0, -0.08, 0.24] }),
      key(0.75, 'flat_open', { wrist: [0.95, 0.18, 0], pos: [-0.1, 0.02, 0.24] }),
      key(1.0, 'flat_open', { wrist: [0.95, 0, 0], pos: [0.0, 0.05, 0.24] }),
    ],
  },

  sorry: {
    duration: 1400,
    loop: false,
    right: [
      // A hand rotating clockwise on the chest.
      key(0.0, 'fist_a', { wrist: [0.9, 0, 0], pos: [0, 0.02, 0.22] }),
      key(0.35, 'fist_a', { wrist: [0.9, 0.5, 0], pos: [0, 0.02, 0.22] }),
      key(0.7, 'fist_a', { wrist: [0.9, 1.0, 0], pos: [0, 0.02, 0.22] }),
      key(1.0, 'fist_a', { wrist: [0.9, 1.4, 0], pos: [0, 0.02, 0.22] }),
    ],
  },

  stop: {
    duration: 900,
    loop: false,
    right: [
      // Open hand raised, chopping down onto the upturned non-dominant palm.
      key(0.0, 'flat_open', { wrist: [0.2, 0, 0.35], pos: [0.04, 0.42, 0.1] }),
      key(0.55, 'flat_open', { wrist: [-0.35, 0, 0.15], pos: [0.02, 0.06, 0.16] }),
      key(1.0, 'flat_open', { wrist: [-0.55, 0, 0.05], pos: [0.02, 0.0, 0.16] }),
    ],
    left: [
      // Palm up, but angled toward the viewer: fully horizontal foreshortens
      // the palm into an unreadable lump at the default camera.
      key(0.0, 'flat_open', { wrist: [0.98, 0.12, 0.34], pos: [-0.2, -0.08, 0.16] }),
      key(0.55, 'flat_open', { wrist: [0.98, 0.12, 0.34], pos: [-0.2, -0.08, 0.16] }),
      key(1.0, 'flat_open', { wrist: [0.98, 0.12, 0.34], pos: [-0.2, -0.08, 0.16] }),
    ],
  },

  pain: {
    duration: 1100,
    loop: true,
    right: [
      // Two index fingers jabbing toward each other, twice.
      key(0.0, 'index_both', { wrist: [0, -0.5, 0], pos: [0.24, 0.16, 0.14] }),
      key(0.25, 'index_both', { wrist: [0, -0.2, 0], pos: [0.1, 0.16, 0.14] }),
      key(0.5, 'index_both', { wrist: [0, -0.5, 0], pos: [0.24, 0.16, 0.14] }),
      key(0.75, 'index_both', { wrist: [0, -0.2, 0], pos: [0.1, 0.16, 0.14] }),
      key(1.0, 'index_both', { wrist: [0, -0.5, 0], pos: [0.24, 0.16, 0.14] }),
    ],
    left: [
      key(0.0, 'index_both', { wrist: [0, 0.5, 0], pos: [-0.24, 0.16, 0.14] }),
      key(0.25, 'index_both', { wrist: [0, 0.2, 0], pos: [-0.1, 0.16, 0.14] }),
      key(0.5, 'index_both', { wrist: [0, 0.5, 0], pos: [-0.24, 0.16, 0.14] }),
      key(0.75, 'index_both', { wrist: [0, 0.2, 0], pos: [-0.1, 0.16, 0.14] }),
      key(1.0, 'index_both', { wrist: [0, 0.5, 0], pos: [-0.24, 0.16, 0.14] }),
    ],
  },

  eat: {
    duration: 1300,
    loop: false,
    right: [
      // Squished O moving to the mouth.
      key(0.0, 'o_squish', { wrist: [0.15, 0, 0], pos: [0, 0.02, 0.3] }),
      key(0.6, 'o_squish', { wrist: [0.5, 0, 0], pos: [0, 0.3, 0.22] }),
      key(1.0, 'o_squish', { wrist: [0.62, 0, 0], pos: [0, 0.36, 0.18] }),
    ],
  },

  drink: {
    duration: 1300,
    loop: false,
    right: [
      // C hand arcing to the mouth.
      key(0.0, 'c_hand', { wrist: [0.1, 0, 0], pos: [0, 0.0, 0.3] }),
      key(0.6, 'c_hand', { wrist: [0.45, 0, 0], pos: [0, 0.26, 0.22] }),
      key(1.0, 'c_hand', { wrist: [0.62, 0, 0], pos: [0, 0.34, 0.18] }),
    ],
  },

  more: {
    duration: 1100,
    loop: true,
    right: [
      key(0.0, 'o_flat', { wrist: [0, 0, 0], pos: [0.14, 0.16, 0.2] }),
      key(0.25, 'o_flat', { wrist: [0, 0, 0], pos: [0.05, 0.16, 0.2] }),
      key(0.5, 'o_flat', { wrist: [0, 0, 0], pos: [0.14, 0.16, 0.2] }),
      key(0.75, 'o_flat', { wrist: [0, 0, 0], pos: [0.05, 0.16, 0.2] }),
      key(1.0, 'o_flat', { wrist: [0, 0, 0], pos: [0.14, 0.16, 0.2] }),
    ],
    left: [
      key(0.0, 'o_flat', { wrist: [0, 0, 0], pos: [-0.14, 0.16, 0.2] }),
      key(0.25, 'o_flat', { wrist: [0, 0, 0], pos: [-0.05, 0.16, 0.2] }),
      key(0.5, 'o_flat', { wrist: [0, 0, 0], pos: [-0.14, 0.16, 0.2] }),
      key(0.75, 'o_flat', { wrist: [0, 0, 0], pos: [-0.05, 0.16, 0.2] }),
      key(1.0, 'o_flat', { wrist: [0, 0, 0], pos: [-0.14, 0.16, 0.2] }),
    ],
  },

  bathroom: {
    duration: 1200,
    loop: true,
    right: [
      // T hand shaken side to side.
      key(0.0, 't_hand', { wrist: [0, -0.3, 0], pos: [0, 0.3, 0.16] }),
      key(0.3, 't_hand', { wrist: [0, 0.3, 0], pos: [0, 0.3, 0.16] }),
      key(0.6, 't_hand', { wrist: [0, -0.3, 0], pos: [0, 0.3, 0.16] }),
      key(0.85, 't_hand', { wrist: [0, 0.28, 0], pos: [0, 0.3, 0.16] }),
      key(1.0, 't_hand', { wrist: [0, -0.3, 0], pos: [0, 0.3, 0.16] }),
    ],
  },

  how: {
    duration: 1300,
    loop: false,
    right: [
      // Knuckles together, rolling forward to palms up.
      key(0.0, 'curved_both', { wrist: [0.15, -0.3, 0], pos: [0.12, 0.1, 0.2] }),
      key(0.55, 'curved_both', { wrist: [-0.5, -0.3, 0], pos: [0.12, 0.16, 0.2] }),
      key(1.0, 'curved_both', { wrist: [-0.9, -0.3, 0], pos: [0.12, 0.2, 0.2] }),
    ],
    left: [
      key(0.0, 'curved_both', { wrist: [0.15, 0.3, 0], pos: [-0.12, 0.1, 0.2] }),
      key(0.55, 'curved_both', { wrist: [-0.5, 0.3, 0], pos: [-0.12, 0.16, 0.2] }),
      key(1.0, 'curved_both', { wrist: [-0.9, 0.3, 0], pos: [-0.12, 0.2, 0.2] }),
    ],
  },

  what: {
    duration: 1100,
    loop: false,
    right: [
      key(0.0, 'five_relaxed', { wrist: [0.1, -0.15, 0], pos: [0.14, 0.12, 0.22] }),
      key(0.55, 'five_relaxed', { wrist: [0.1, -0.3, 0], pos: [0.24, 0.1, 0.16] }),
      key(1.0, 'five_relaxed', { wrist: [0.1, -0.35, 0], pos: [0.26, 0.08, 0.12] }),
    ],
    left: [
      key(0.0, 'five_relaxed', { wrist: [0.1, 0.15, 0], pos: [-0.14, 0.12, 0.22] }),
      key(0.55, 'five_relaxed', { wrist: [0.1, 0.3, 0], pos: [-0.24, 0.1, 0.16] }),
      key(1.0, 'five_relaxed', { wrist: [0.1, 0.35, 0], pos: [-0.26, 0.08, 0.12] }),
    ],
  },

  where: {
    duration: 1200,
    loop: true,
    right: [
      // INDEX hand pivoting side to side.
      key(0.0, 'index_one', { wrist: [0, -0.4, 0], pos: [0, 0.2, 0.2] }),
      key(0.5, 'index_one', { wrist: [0, 0.4, 0], pos: [0, 0.2, 0.2] }),
      key(1.0, 'index_one', { wrist: [0, -0.4, 0], pos: [0, 0.2, 0.2] }),
    ],
  },

  when: {
    duration: 1500,
    loop: false,
    right: [
      // Dominant index draws a circle around the upright non-dominant index.
      key(0.0, 'index_one', { wrist: [0.1, -0.4, 0.2], pos: [0.14, 0.24, 0.14] }),
      key(0.3, 'index_one', { wrist: [-0.2, -0.4, 0.1], pos: [0.06, 0.3, 0.2] }),
      key(0.6, 'index_one', { wrist: [-0.1, -0.4, -0.1], pos: [-0.02, 0.24, 0.2] }),
      key(0.85, 'index_one', { wrist: [0.2, -0.4, 0.0], pos: [0.04, 0.18, 0.16] }),
      key(1.0, 'index_one', { wrist: [0.2, -0.4, 0.1], pos: [0.06, 0.22, 0.14] }),
    ],
    left: [
      // Upright index, still.
      key(0.0, 'index_one', { wrist: [-0.1, 0.4, 0], pos: [-0.06, 0.22, 0.12] }),
      key(1.0, 'index_one', { wrist: [-0.1, 0.4, 0], pos: [-0.06, 0.22, 0.12] }),
    ],
  },

  name: {
    duration: 1500,
    loop: false,
    right: [
      // NAME: the dominant H hand contacts the non-dominant H hand twice.
      key(0.0, 'h_both', { wrist: [0.1, 0, 0], pos: [0.04, 0.24, 0.16] }),
      key(0.2, 'h_both', { wrist: [0.1, 0, 0], pos: [0.04, 0.1, 0.16] }),
      key(0.4, 'h_both', { wrist: [0.1, 0, 0], pos: [0.04, 0.24, 0.16] }),
      key(0.6, 'h_both', { wrist: [0.1, 0, 0], pos: [0.04, 0.1, 0.16] }),
      // Then the hand moves away, which is where fingerspelling would begin.
      key(1.0, 'h_both', { wrist: [0.1, 0, 0], pos: [0.16, 0.26, 0.1] }),
    ],
    left: [
      key(0.0, 'h_both', { wrist: [-0.1, 0, 0], pos: [-0.06, 0.06, 0.16] }),
      key(1.0, 'h_both', { wrist: [-0.1, 0, 0], pos: [-0.06, 0.06, 0.16] }),
    ],
  },
}

export function animationFor(entry) {
  return entry.animation ? ANIMATIONS[entry.animation] || null : null
}

/**
 * Sample an animation at normalised time t (0..1) and return the pose for one
 * side. Missing side data yields a neutral pose, so a one-handed sign does not
 * pop the other hand into existence.
 */
export function sample(animation, side, t) {
  const track = animation[side]
  if (!track || track.length === 0) return null
  const time = Math.min(1, Math.max(0, t))
  if (time <= track[0].t) return track[0].pose
  if (time >= track[track.length - 1].t) return track[track.length - 1].pose
  for (let i = 0; i < track.length - 1; i += 1) {
    const a = track[i]
    const b = track[i + 1]
    if (time >= a.t && time <= b.t) {
      const span = b.t - a.t || 1
      const local = (time - a.t) / span
      return mixPose(a.pose, b.pose, local)
    }
  }
  return track[track.length - 1].pose
}

function mixPose(a, b, t) {
  const out = pose()
  for (let i = 0; i < 4; i += 1) {
    out.curl[i] = a.curl[i] + (b.curl[i] - a.curl[i]) * t
    out.spread[i] = a.spread[i] + (b.spread[i] - a.spread[i]) * t
  }
  out.thumbCurl = a.thumbCurl + (b.thumbCurl - a.thumbCurl) * t
  out.thumbOpp = a.thumbOpp + (b.thumbOpp - a.thumbOpp) * t
  out.thumbSpread = a.thumbSpread + (b.thumbSpread - a.thumbSpread) * t
  for (let i = 0; i < 3; i += 1) {
    out.wrist[i] = a.wrist[i] + (b.wrist[i] - a.wrist[i]) * t
    out.pos[i] = a.pos[i] + (b.pos[i] - a.pos[i]) * t
  }
  return out
}
