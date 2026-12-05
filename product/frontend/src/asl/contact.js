/**
 * Coarse contact resolution between the two hands.
 *
 * This is not a collision solver and does not pretend to be one. It models each
 * hand as a single palm-sized box and separates them on whichever axis is least
 * penetrated, so that:
 *
 *   - a contact sign still reads as contact — the boxes are allowed to overlap
 *     by `TOLERANCE` before anything moves, so the hands can touch;
 *   - poses that would drive one hand through the other are pushed apart
 *     instead of interpenetrating.
 *
 * Finger-level collisions are out of scope and are listed as a known
 * limitation in docs/indep/ANATOMICAL_HAND_MODEL_V2.md.
 */

export const CONTACT_TOLERANCE = 0.15

/**
 * @param {{x:number,y:number}} a  palm centre of the dominant hand, stage units
 * @param {{x:number,y:number}} b  palm centre of the non-dominant hand
 * @param {{x:number,y:number}} half  half-extents of one palm box
 * @returns {{x:number,y:number}} offset to add to `b`
 */
export function resolveContact(a, b, half, tolerance = CONTACT_TOLERANCE) {
  if (!a || !b || !half) return { x: 0, y: 0 }
  const dx = b.x - a.x
  const dy = b.y - a.y
  const limitX = half.x * 2 * (1 - tolerance)
  const limitY = half.y * 2 * (1 - tolerance)
  const overlapX = limitX - Math.abs(dx)
  const overlapY = limitY - Math.abs(dy)
  if (overlapX <= 0 || overlapY <= 0) return { x: 0, y: 0 }
  // Separate along the axis that needs the smaller correction.
  if (overlapY <= overlapX) return { x: 0, y: dy >= 0 ? overlapY : -overlapY }
  return { x: dx >= 0 ? overlapX : -overlapX, y: 0 }
}
