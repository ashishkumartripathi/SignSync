/**
 * Inline SVG icons. Twelve glyphs, drawn on a 24px grid with a 1.75 stroke, so
 * they sit on the same optical weight as the text instead of shouting.
 *
 * Icons never carry meaning alone: every use is paired with a text label in the
 * markup. They are therefore aria-hidden by default.
 */

const NS = 'http://www.w3.org/2000/svg'

const PATHS = {
  play: 'M8 5.5v13l11-6.5z',
  pause: 'M9 5v14M15 5v14',
  stop: 'M6.5 6.5h11v11h-11z',
  camera: 'M3 8.5A1.5 1.5 0 0 1 4.5 7h8A1.5 1.5 0 0 1 14 8.5v7A1.5 1.5 0 0 1 12.5 17h-8A1.5 1.5 0 0 1 3 15.5zM14 11l7-3.5v9L14 13',
  cameraOff: 'M3 3l18 18M14 8.6V8.5A1.5 1.5 0 0 0 12.5 7h-3M3 9.2v6.3A1.5 1.5 0 0 0 4.5 17h1.9M14 11l7-3.5v9l-4-2',
  hand: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V12m0-5.5v-1a1.5 1.5 0 0 1 3 0V12m0-4.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a5 5 0 0 1-3.6-1.5L4 15.6a1.7 1.7 0 0 1 2.5-2.3L8 15',
  check: 'M5 12.5l4.5 4.5L19 7',
  alert: 'M12 4.5 21 20H3zM12 10v4.2M12 17.2v.1',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.6v.1',
  x: 'M6 6l12 12M18 6L6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2 21 21',
  trash: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 13h9.2l.9-13M10.5 11v5M13.5 11v5',
  download: 'M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19.5h14',
  copy: 'M9 9V5.5A1.5 1.5 0 0 1 10.5 4h8A1.5 1.5 0 0 1 20 5.5v8a1.5 1.5 0 0 1-1.5 1.5H15M4 10.5A1.5 1.5 0 0 1 5.5 9h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 18.5z',
  undo: 'M4 9h10.5a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4',
  refresh: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5',
  shield: 'M12 3.5 19.5 6v6c0 4.4-3.1 7.6-7.5 9-4.4-1.4-7.5-4.6-7.5-9V6z',
  server: 'M4 5.5h16v5H4zM4 13.5h16v5H4zM7.5 8v.1M7.5 16v.1',
  'arrow-right': 'M4 12h15m0 0-5.5-5.5M19 12l-5.5 5.5',
  scan: 'M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15M8 12h8',
}

export function icon(name, { size = 18, className = 'icon', style = null } = {}) {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.75')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('class', className)
  if (style) svg.setAttribute('style', style)

  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', PATHS[name] || PATHS.info)
  if (name === 'play' || name === 'stop') {
    path.setAttribute('fill', 'currentColor')
    path.setAttribute('stroke', 'none')
  }
  svg.append(path)
  return svg
}

/**
 * A schematic hand, not a photograph: five strokes whose lengths and curls encode
 * which fingers are extended. Used on gesture cards so the reference page shows a
 * diagram for every shape without shipping artwork we cannot license.
 */
const FINGER_CURL = {
  open_palm: [0, 0, 0, 0],
  closed_fist: [2, 2, 2, 2],
  thumbs_up: [2, 2, 2, 2],
  thumbs_down: [2, 2, 2, 2],
  peace_sign: [0, 0, 2, 2],
  pointing_index: [0, 2, 2, 2],
  three_fingers: [0, 0, 0, 2],
  four_fingers: [0, 0, 0, 0],
  i_love_you: [0, 2, 2, 0],
  call_me: [2, 2, 2, 0],
  ok_sign: [0, 0, 0, 0],
  l_sign: [0, 2, 2, 2],
}

export function handGlyph(shapeId, { width = 64, height = 72 } = {}) {
  const curls = FINGER_CURL[shapeId] || [2, 2, 2, 2]
  const thumb = ['open_palm', 'thumbs_up', 'thumbs_down', 'l_sign', 'i_love_you', 'call_me', 'ok_sign'].includes(shapeId)
  const thumbUp = shapeId === 'thumbs_up'
  const thumbDown = shapeId === 'thumbs_down'
  const pinch = shapeId === 'ok_sign'

  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 64 72')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2.2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'hand-glyph')

  const palm = document.createElementNS(NS, 'path')
  palm.setAttribute('d', 'M22 40h20v10a10 10 0 0 1-10 10 10 10 0 0 1-10-10z')
  svg.append(palm)

  // Extended fingers are long strokes of slightly different lengths; curled ones
  // fold back as a short hook at the knuckle. Without that difference every glyph
  // read as the same four lines.
  const xs = [24, 31, 38, 45]
  const tips = [17, 13, 15, 21]
  xs.forEach((x, index) => {
    const p = document.createElementNS(NS, 'path')
    if (curls[index] === 0) {
      p.setAttribute('d', `M${x} 40V${tips[index]}`)
    } else {
      p.setAttribute('d', `M${x} 40V34q0 6-6 4`)
    }
    svg.append(p)
  })

  if (shapeId === 'four_fingers') {
    // Thumb folded across the palm: otherwise this glyph is identical to open palm.
    const folded = document.createElementNS(NS, 'path')
    folded.setAttribute('d', 'M21 44h19')
    svg.append(folded)
  }

  if (thumb) {
    const p = document.createElementNS(NS, 'path')
    if (thumbUp) p.setAttribute('d', 'M20 42c-6-4-9-12-8-20')
    else if (thumbDown) p.setAttribute('d', 'M20 52c-6 4-9 12-8 18')
    else if (pinch) p.setAttribute('d', 'M20 42c-5 0-8-4-8-8M24 34c-2-6 0-11 4-12')
    else p.setAttribute('d', 'M20 42c-6-2-9-7-10-12')
    svg.append(p)
  }
  return svg
}
