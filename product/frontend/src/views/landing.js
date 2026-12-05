/**
 * The public front door. It has one job: let a first-time visitor understand what
 * this is, why it matters, what it can do, and what it cannot — before they reach
 * for the camera.
 *
 * The hero drawing is a landmark diagram, not artwork: 21 points on the same
 * topology the engine reads, so the illustration is literally the data model.
 */

import { icon } from '../icons.js'
import { el } from '../ui.js'

/** Normalised 21-point hand, open palm. Same indices as MediaPipe. */
const LANDMARKS = [
  [0.50, 0.94],
  [0.36, 0.84], [0.28, 0.75], [0.21, 0.67], [0.15, 0.60],
  [0.39, 0.63], [0.35, 0.46], [0.33, 0.35], [0.32, 0.25],
  [0.50, 0.61], [0.50, 0.41], [0.50, 0.29], [0.50, 0.19],
  [0.61, 0.63], [0.64, 0.44], [0.66, 0.33], [0.67, 0.23],
  [0.71, 0.69], [0.76, 0.55], [0.79, 0.46], [0.81, 0.37],
]

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

const NS = 'http://www.w3.org/2000/svg'

function svgEl(name, attrs) {
  const node = document.createElementNS(NS, name)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  return node
}

/** The hero figure: landmark skeleton, capture brackets, and one measurement arc. */
function landmarkFigure() {
  const width = 340
  const height = 380
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Diagram of a hand with 21 landmark points connected as a skeleton',
    class: 'hero__figure',
  })

  svg.append(svgEl('circle', { cx: 170, cy: 190, r: 150, class: 'hero__halo' }))

  // Capture brackets: the same corners the camera frame uses.
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = dx ? width - 26 : 10
    const y = dy ? height - 26 : 10
    const path = svgEl('path', {
      d: `M${x + (dx ? -18 : 18)} ${y} H${x} V${y + (dy ? -18 : 18)}`,
      class: 'hero__bracket',
    })
    svg.append(path)
  }

  const px = (point) => [point[0] * width, point[1] * height]

  for (const [from, to] of BONES) {
    const [x1, y1] = px(LANDMARKS[from])
    const [x2, y2] = px(LANDMARKS[to])
    svg.append(svgEl('line', { x1, y1, x2, y2, class: 'hero__bone' }))
  }

  LANDMARKS.forEach((point, index) => {
    const [cx, cy] = px(point)
    svg.append(svgEl('circle', { cx, cy, r: index === 0 ? 5 : 3.4, class: 'hero__joint' }))
  })

  // One annotated measurement, showing that the engine reads distances.
  svg.append(
    svgEl('path', {
      d: 'M108 215 A 96 96 0 0 1 232 215',
      class: 'hero__measure',
    }),
  )
  const label = svgEl('text', { x: 170, y: 214, class: 'hero__label', 'text-anchor': 'middle' })
  label.textContent = 'palm span'
  svg.append(label)

  return svg
}

function step(number, title, body, glyph) {
  return el(
    'li',
    { class: 'step' },
    el(
      'div',
      { class: 'step__head' },
      el('span', { class: 'step__num' }, number),
      el('span', { class: 'step__icon' }, icon(glyph, { size: 20 })),
    ),
    el('h3', { class: 'step__title' }, title),
    el('p', { class: 'step__body' }, body),
  )
}

function capability(text) {
  return el('li', {}, icon('check', { size: 16 }), el('span', {}, text))
}

/**
 * A static mock of the workspace, built from the same class names so it cannot
 * drift from the real thing. It is captioned and carries no reading: showing a
 * result here would be inventing one.
 */
function preview() {
  return el(
    'div',
    { class: 'preview', 'aria-label': 'Illustrative preview of the reading workspace' },
    el(
      'div',
      { class: 'preview__stage' },
      el('span', { class: 'preview__badge' }, icon('camera', { size: 13 }), 'Camera idle'),
      el(
        'div',
        { class: 'preview__figure' },
        el('div', { class: 'preview__grid', 'aria-hidden': 'true' }),
        landmarkFigure(),
      ),
      el('span', { class: 'preview__meta' }, 'no frame'),
    ),
    el(
      'div',
      { class: 'preview__side' },
      el('p', { class: 'panel__title' }, 'Reading'),
      el('div', { class: 'chips preview__chips' },
        el('span', { class: 'chip', dataset: { tone: 'plain' } }, icon('info', { size: 14 }), el('span', {}, 'No reading yet')),
      ),
      el('p', { class: 'preview__label' }, 'Waiting for a reading'),
      el('p', { class: 'preview__msg' }, 'Nothing has been read yet. Start the camera, or read a still image.'),
      el('p', { class: 'panel__title preview__tlabel' }, 'Transcript'),
      el('div', { class: 'preview__transcript' }, 'Recognised shapes appear here. Edit freely.'),
    ),
    el('p', { class: 'preview__caption' }, 'Illustrative preview — the workspace as it opens, with the landmark overlay drawn on a diagram.'),
  )
}

export function LandingView({ navigate }) {
  const go = (hash) => (event) => {
    event.preventDefault()
    navigate(hash)
  }

  const element = el(
    'div',
    { class: 'landing' },

    el(
      'section',
      { class: 'hero', 'aria-labelledby': 'hero-title' },
      el(
        'div',
        { class: 'hero__copy' },
        el('p', { class: 'eyebrow' }, 'SignSync · handshape recognition'),
        el('h1', { id: 'hero-title' }, 'Every gesture deserves to be understood.'),
        el(
          'p',
          { class: 'hero__lede' },
          'SignSync explores how computer vision can recognise hand gestures and turn visual signals into readable text. Start with individual handshapes, explore the recognition process, and see what technology can — and cannot — interpret.',
        ),
        el(
          'div',
          { class: 'hero__actions' },
          el('a', { class: 'btn btn--primary btn--lg', href: '#/read', onclick: go('#/read') }, 'Try SignSync', icon('arrow-right', { size: 17 })),
          el('a', { class: 'btn btn--lg', href: '#/shapes', onclick: go('#/shapes') }, 'Explore gestures'),
        ),
        el(
          'p',
          { class: 'hero__note' },
          'No account. Nothing uploaded is stored. Twelve static handshapes, read from one hand at a time.',
        ),
      ),
      el('div', { class: 'hero__visual' }, landmarkFigure(),
        el('span', { class: 'hero__tag' }, '21 landmarks', ' · ', 'one hand'),
      ),
    ),

    el(
      'section',
      { class: 'band', 'aria-labelledby': 'problem-title' },
      el(
        'div',
        { class: 'band__grid' },
        el(
          'div',
          {},
          el('p', { class: 'eyebrow' }, 'The problem'),
          el('h2', { id: 'problem-title' }, 'Communication breaks down long before the technology does.'),
        ),
        el(
          'div',
          { class: 'band__body' },
          el(
            'p',
            {},
            'Millions of people communicate through sign languages. In a hospital, a bank, or a classroom, the barrier is rarely willingness — it is that the person opposite does not know the language, and there is no interpreter in the room.',
          ),
          el(
            'p',
            {},
            'Computer vision offers one possible approach: a camera that perceives hand configuration directly, without gloves or markers. SignSync is an exploration of that approach, built in the open and measured honestly.',
          ),
          el(
            'div',
            { class: 'callout' },
            icon('alert', { size: 17 }),
            el(
              'div',
              {},
              el('strong', {}, 'Sign language is not a collection of static poses.'),
              el('p', {}, 'Meaning depends on movement, facial expression, body posture and grammar. A single frame carries a fraction of what a signed sentence says.'),
            ),
          ),
        ),
      ),
    ),

    el(
      'section',
      { class: 'band band--tint', 'aria-labelledby': 'how-title' },
      el('p', { class: 'eyebrow' }, 'How it works'),
      el('h2', { id: 'how-title' }, 'Three steps, no magic.'),
      el(
        'ol',
        { class: 'steps' },
        step('01', 'Capture', 'Use a camera or upload a still image containing a hand.', 'camera'),
        step('02', 'Analyse', 'The pipeline locates 21 hand landmarks and evaluates the supported handshape rules.', 'scan'),
        step('03', 'Read', 'The application presents a recognised shape — or explains why it could not confidently identify one.', 'check'),
      ),
    ),

    el(
      'section',
      { class: 'band', 'aria-labelledby': 'capabilities-title' },
      el(
        'div',
        { class: 'band__grid' },
        el(
          'div',
          {},
          el('p', { class: 'eyebrow' }, 'Capabilities'),
          el('h2', { id: 'capabilities-title' }, 'What this version does.'),
          el('p', { class: 'band__aside' }, 'Every item below runs today, in the build you are looking at.'),
        ),
        el(
          'div',
          {},
          el(
            'ul',
            { class: 'capabilities' },
            capability('Twelve supported static handshapes'),
            capability('Single-hand recognition'),
            capability('Camera-based recognition'),
            capability('Still-image input'),
            capability('Explicit rejection states when a reading is not reliable'),
            capability('Editable transcript'),
            capability('Local reading sessions with text export'),
            capability('A method page that states the engine’s limits'),
          ),
          el(
            'div',
            { class: 'limits' },
            el('p', { class: 'limits__quote' }, '“A reading is a measurement, not a translation.”'),
            el(
              'p',
              { class: 'limits__body' },
              'Motion-based signs, two-handed signs, facial expression and sign-language grammar are outside the current recognition engine. It reads one static handshape from one hand.',
            ),
            el(
              'p',
              { class: 'limits__body' },
              'No accuracy figure is claimed for photographs: that measurement has not been made. The method page explains what has been verified and what has not.',
            ),
          ),
        ),
      ),
    ),

    el(
      'section',
      { class: 'band band--tint', 'aria-labelledby': 'preview-title' },
      el('p', { class: 'eyebrow' }, 'The workspace'),
      el('h2', { id: 'preview-title' }, 'One reading surface, nothing in the way.'),
      el(
        'p',
        { class: 'band__lede' },
        'The camera is the centre of the product. Beside it: what was measured, why it was accepted or refused, and the text you are building.',
      ),
      preview(),
      el(
        'div',
        { class: 'preview__actions' },
        el('a', { class: 'btn btn--primary', href: '#/read', onclick: go('#/read') }, 'Open the workspace', icon('arrow-right', { size: 16 })),
        el('a', { class: 'btn btn--quiet', href: '#/method', onclick: go('#/method') }, 'Read the method'),
      ),
    ),

    el(
      'section',
      { class: 'closing', 'aria-labelledby': 'closing-title' },
      el('h2', { id: 'closing-title' }, 'Start with a gesture. Explore what is possible.'),
      el(
        'p',
        { class: 'closing__lede' },
        'Twelve handshapes are a beginning, not a claim. Try the ones this build supports, then read exactly what the engine can and cannot do.',
      ),
      el(
        'div',
        { class: 'closing__actions' },
        el('a', { class: 'btn btn--primary btn--lg', href: '#/read', onclick: go('#/read') }, 'Try SignSync', icon('arrow-right', { size: 17 })),
        el('a', { class: 'btn btn--lg', href: '#/method', onclick: go('#/method') }, 'How it works'),
      ),
    ),
  )

  return { element, dispose() {} }
}
