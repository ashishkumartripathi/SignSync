/**
 * Stage layout constants, shared by the viewer and the validation tooling.
 *
 * The viewer places each hand in a slot so that a sign's own position offsets
 * do not fight the layout. Those numbers are the difference between a sign that
 * contacts and a sign that floats, so they live here rather than inside the
 * renderer: the fidelity audit measures hand separation against exactly the
 * values the viewer renders with.
 */

export const HAND_SCALE = 0.92
export const STAGE_Y = -0.41
export const SLOT_X = 0.68

/** Height of the palm's centre inside the hand, in hand units. */
export const PALM_CENTRE_Y = 0.495

/** Palm extent in stage units, used by the contact resolver. */
export const PALM_HALF = { x: 0.386, y: 0.46 }

/**
 * Where a hand's slot sits, in stage units.
 * @param {'right'|'left'} side
 * @param {boolean} twoHanded
 */
export function slotPosition(side, twoHanded) {
  if (side === 'left' && !twoHanded) return { x: -SLOT_X, y: STAGE_Y, visible: false }
  return { x: side === 'right' ? (twoHanded ? SLOT_X : 0) : -SLOT_X, y: STAGE_Y, visible: true }
}


