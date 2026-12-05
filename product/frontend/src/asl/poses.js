/**
 * Hand poses as a small, readable DSL.
 *
 * Authors do not set twenty joint rotations per keyframe. They set what the sign
 * actually specifies — how curled each finger is, how far the thumb opposes, how
 * the wrist is turned, where the hand sits — and the rig converts that into joint
 * angles. Every number below traces to a cited description in the catalogue.
 *
 * Hand local axes: fingers +Y, palm +Z (toward the viewer), thumb toward -X for
 * the right hand and +X for the left.
 */

const ZERO4 = [0, 0, 0, 0]

export function pose(partial = {}) {
  return {
    curl: partial.curl ? [...partial.curl] : [...ZERO4],
    spread: partial.spread ? [...partial.spread] : [...ZERO4],
    thumbCurl: partial.thumbCurl ?? 0,
    thumbOpp: partial.thumbOpp ?? 0,
    thumbSpread: partial.thumbSpread ?? 0,
    wrist: partial.wrist ? [...partial.wrist] : [0, 0, 0],
    pos: partial.pos ? [...partial.pos] : [0, 0, 0],
    roll: partial.roll ?? 0,
  }
}

/** Named configurations. Names are linguistic, not numeric, where possible. */
export const POSES = {
  // Open hand: HELLO, THANK-YOU, PLEASE, STOP (dominant).
  flat_open: pose({ curl: [0, 0, 0, 0], spread: [0.06, 0.02, 0, 0.02], thumbSpread: 0.35 }),

  // Fist with the thumb across: YES (S hand).
  fist_s: pose({ curl: [1, 1, 1, 1], thumbCurl: 0.95, thumbOpp: 0.75 }),

  // A hand: SORRY.
  fist_a: pose({ curl: [1, 1, 1, 1], thumbCurl: 0.15, thumbOpp: 0.15 }),

  // Loose-thumb A: HELP.
  a_loose: pose({ curl: [1, 1, 1, 1], thumbCurl: 0.4, thumbOpp: 0.35 }),

  // H hand: NAME. Index and middle together, ring and pinky folded.
  h_both: pose({ curl: [0.12, 0.12, 1, 1], spread: [-0.04, -0.04, 0, 0], thumbCurl: 0.6, thumbOpp: 0.45 }),

  // C hand: DRINK.
  c_hand: pose({ curl: [0.42, 0.42, 0.42, 0.42], spread: [0.04, 0.02, 0, 0], thumbCurl: 0.45, thumbOpp: 0.3 }),

  // Squished O: EAT.
  o_squish: pose({ curl: [0.72, 0.72, 0.72, 0.72], thumbCurl: 0.7, thumbOpp: 0.8 }),

  // Flat-O: MORE.
  o_flat: pose({ curl: [0.6, 0.6, 0.6, 0.6], thumbCurl: 0.55, thumbOpp: 0.85 }),

  // T hand: BATHROOM.
  t_hand: pose({ curl: [1, 1, 1, 1], thumbCurl: 0.5, thumbOpp: 0.55 }),

  // INDEX: WHERE, and the two-handed WHEN / PAIN.
  index_one: pose({ curl: [0, 1, 1, 1], thumbCurl: 0.8, thumbOpp: 0.6 }),
  index_both: pose({ curl: [0, 1, 1, 1], thumbCurl: 0.85, thumbOpp: 0.65 }),

  // ILY: thumb, index and pinky extended.
  ily: pose({ curl: [0, 1, 1, 0], thumbCurl: 0, thumbOpp: 0, thumbSpread: 0.5 }),

  // Curved, thumbs alongside: HOW.
  curved_both: pose({ curl: [0.45, 0.45, 0.45, 0.45], thumbCurl: 0.25, thumbOpp: 0.2 }),

  // Relaxed 5: WHAT.
  five_relaxed: pose({ curl: [0.12, 0.12, 0.12, 0.12], spread: [0.05, 0.03, 0, 0], thumbSpread: 0.2 }),

  // NO: index and middle tapping the thumb.
  no_hand: pose({ curl: [0.32, 0.32, 1, 1], thumbCurl: 0.75, thumbOpp: 0.55, thumbSpread: 0.1 }),
}

const lerp = (a, b, t) => a + (b - a) * t

/** Linear interpolation between two poses; the rig smooths the joints. */
export function mix(a, b, t) {
  const out = pose()
  for (let i = 0; i < 4; i += 1) {
    out.curl[i] = lerp(a.curl[i], b.curl[i], t)
    out.spread[i] = lerp(a.spread[i], b.spread[i], t)
  }
  out.thumbCurl = lerp(a.thumbCurl, b.thumbCurl, t)
  out.thumbOpp = lerp(a.thumbOpp, b.thumbOpp, t)
  out.thumbSpread = lerp(a.thumbSpread, b.thumbSpread, t)
  for (let i = 0; i < 3; i += 1) {
    out.wrist[i] = lerp(a.wrist[i], b.wrist[i], t)
    out.pos[i] = lerp(a.pos[i], b.pos[i], t)
  }
  out.roll = lerp(a.roll, b.roll, t)
  return out
}

export function merge(base, overrides = {}) {
  const out = pose({ ...base, ...overrides })
  return out
}

/** Ease-in-out so keyframes do not look mechanical. */
export function ease(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}
