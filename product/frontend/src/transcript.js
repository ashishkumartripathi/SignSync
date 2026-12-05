/**
 * Transcript rules, kept free of the DOM so they can be tested on their own.
 *
 * A token is committed only after the same shape has been read `hold` times in a
 * row. One frame agreeing with itself is not evidence; a hand held still is. The
 * rule is deliberately conservative because a wrong word costs the user more
 * than a missing one.
 */

export const HOLD_FRAMES = 3

export function createTranscript(hold = HOLD_FRAMES) {
  return {
    text: '',
    hold,
    candidate: null,
    streak: 0,
    // -Infinity, not 0: a cooldown measured from "never" would otherwise block
    // the very first commit whenever the clock starts near zero.
    lastCommittedAt: Number.NEGATIVE_INFINITY,
  }
}

/**
 * Feed one reading. Returns the transcript and whether a token was committed.
 * `reading` is the API's `reading` object or null.
 */
export function pushReading(state, reading, now = Date.now(), cooldownMs = 900) {
  if (!reading || reading.state !== 'recognised' || !reading.shape) {
    state.candidate = null
    state.streak = 0
    return { committed: false, token: null }
  }

  const token = reading.shape.token
  if (token === state.candidate) {
    state.streak += 1
  } else {
    state.candidate = token
    state.streak = 1
  }

  if (state.streak < state.hold) return { committed: false, token }
  if (now - state.lastCommittedAt < cooldownMs) return { committed: false, token }
  if (state.text.endsWith(token) && !token.trim()) return { committed: false, token }

  state.lastCommittedAt = now
  state.streak = 0
  state.candidate = null
  return { committed: true, token }
}

export function appendToken(text, token) {
  if (!token) return text
  // A space token is the word separator: never double it, never lead with it.
  if (!token.trim()) return text.trimEnd().length ? `${text.trimEnd()} ` : ''
  const needsSpace = text.length > 0 && !text.endsWith(' ')
  return `${text}${needsSpace ? ' ' : ''}${token}`
}

export function backspace(text) {
  const trimmed = text.replace(/\s+$/, '')
  if (!trimmed) return ''
  const cut = trimmed.lastIndexOf(' ')
  return cut === -1 ? '' : `${trimmed.slice(0, cut)} `
}

export function normaliseForCopy(text) {
  return text.replace(/\s+/g, ' ').trim()
}
