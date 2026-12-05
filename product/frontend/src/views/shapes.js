/**
 * The ASL expression library.
 *
 * A list and a detail panel, driven entirely by `asl/catalogue.js`. Selecting an
 * entry loads its pose or its verified keyframe sequence into one 3D viewer —
 * the viewer is created once and re-pointed, so rotating the camera survives a
 * change of sign.
 */

import { CATEGORIES, EXPRESSIONS, LANGUAGE, RECOGNITION, SHAPES, byId, matches, summary } from '../asl/catalogue.js'
import { animationFor } from '../asl/animations.js'
import { POSES } from '../asl/poses.js'
import { handGlyph, icon } from '../icons.js'
import { el } from '../ui.js'

const STATUS_TEXT = {
  [RECOGNITION.STATIC]: 'Read by the existing engine',
  [RECOGNITION.DYNAMIC]: 'Movement signs are not recognised yet',
  [RECOGNITION.TWO_HAND]: 'Two-handed signs are not recognised yet',
  [RECOGNITION.PHRASE]: 'Phrases and sequences are not recognised yet',
  [RECOGNITION.PENDING]: 'Research pending',
}

const VERIFY_TEXT = {
  verified: 'Verified against the cited source',
  partially_verified: 'Partly verified — see notes',
  unresolved: 'Unresolved',
}

export function ShapesView() {
  let query = ''
  let category = 'all'
  let shape = 'all'
  let selectedId = EXPRESSIONS[0].id

  const counts = summary()

  // ------------------------------------------------------------- the viewer
  // The stage and its canvas are created once and re-attached on every
  // selection, so changing sign never tears down the WebGL context. The viewer
  // module itself — and with it all of three.js — is imported only when this
  // page is opened.
  const canvas = el('canvas', { class: 'asl__canvas', 'aria-label': 'Interactive three-dimensional hand model' })
  const loadingNote = el('span', { class: 'asl__loading' }, 'Loading 3D model…')
  const stageWrap = el(
    'div',
    { class: 'asl__stageWrap', dataset: { state: 'loading' } },
    canvas,
    el('span', { class: 'asl__viewportBadge' }, 'Model · not live detection'),
    loadingNote,
  )
  const timeline = el('input', {
    class: 'asl__timeline',
    type: 'range',
    min: '0',
    max: '1000',
    value: '0',
    'aria-label': 'Animation position',
    oninput: (event) => withViewer((instance) => instance.seek(Number(event.target.value) / 1000)),
  })
  const playBtn = el('button', { class: 'btn btn--small', type: 'button' })
  const replayBtn = el('button', { class: 'btn btn--small', type: 'button' }, icon('refresh', { size: 14 }), 'Replay')
  const startBtn = el('button', { class: 'btn btn--small btn--quiet', type: 'button' }, 'Start pose')
  const endBtn = el('button', { class: 'btn btn--small btn--quiet', type: 'button' }, 'End pose')
  const motionNote = el('p', { class: 'asl__motion' })

  let viewer = null
  let disposed = false
  let pending = null

  function onTick({ t, playing, hasAnimation }) {
    timeline.value = String(Math.round(t * 1000))
    timeline.disabled = !hasAnimation
    playBtn.replaceChildren(
      icon(playing ? 'pause' : 'play', { size: 14 }),
      playing ? 'Pause' : 'Play',
    )
    playBtn.disabled = !hasAnimation
    replayBtn.disabled = !hasAnimation
    startBtn.disabled = !hasAnimation
    endBtn.disabled = !hasAnimation
  }

  /** Run a viewer command now, or as soon as the engine has loaded. */
  function withViewer(command) {
    if (viewer) command(viewer)
    else pending = command
  }

  const ready = import('../asl/viewer.js')
    .then(({ createViewer }) => {
      if (disposed) return null
      const instance = createViewer(canvas, { onTick })
      viewer = instance
      stageWrap.dataset.state = 'ready'
      canvas.dataset.viewer = 'ready'
      onTick({ t: 0, playing: false, hasAnimation: false })
      if (pending) {
        const command = pending
        pending = null
        command(instance)
      }
      return instance
    })
    .catch((error) => {
      stageWrap.dataset.state = 'error'
      canvas.dataset.viewer = 'error'
      loadingNote.textContent = 'The 3D model could not load.'
      console.error('3D viewer failed to load', error)
      return null
    })

  // ------------------------------------------------------------------- list
  const list = el('div', { class: 'asl__list', role: 'list' })
  const countLabel = el('span', { class: 'small muted' })
  const search = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'Search expressions',
    'aria-label': 'Search expressions',
    oninput: (event) => {
      query = event.target.value
      renderList()
    },
  })

  const categoryRow = el('div', { class: 'asl__filters', role: 'group', 'aria-label': 'Filter by category' })
  for (const item of CATEGORIES) {
    categoryRow.append(
      el(
        'button',
        {
          class: 'asl__chip',
          type: 'button',
          'aria-pressed': item.id === 'all' ? 'true' : 'false',
          dataset: { filter: item.id },
          onclick: () => {
            category = item.id
            syncFilters()
            renderList()
          },
        },
        item.label,
      ),
    )
  }

  const shapeRow = el('div', { class: 'asl__filters', role: 'group', 'aria-label': 'Filter by sign type' })
  for (const item of SHAPES) {
    shapeRow.append(
      el(
        'button',
        {
          class: 'asl__chip asl__chip--soft',
          type: 'button',
          'aria-pressed': item.id === 'all' ? 'true' : 'false',
          dataset: { shape: item.id },
          onclick: () => {
            shape = item.id
            syncFilters()
            renderList()
          },
        },
        item.label,
      ),
    )
  }

  function syncFilters() {
    for (const node of categoryRow.children) {
      node.setAttribute('aria-pressed', node.dataset.filter === category ? 'true' : 'false')
    }
    for (const node of shapeRow.children) {
      node.setAttribute('aria-pressed', node.dataset.shape === shape ? 'true' : 'false')
    }
  }

  function renderList() {
    const visible = EXPRESSIONS.filter((entry) => matches(entry, { query, category, shape }))
    countLabel.textContent = `${visible.length} of ${counts.total} expressions · ${LANGUAGE}`

    if (!visible.length) {
      list.replaceChildren(el('div', { class: 'empty' }, 'No expression matches those filters.'))
      return
    }

    list.replaceChildren(
      ...visible.map((entry) => {
        const active = entry.id === selectedId
        return el(
          'button',
          {
            class: 'asl__item',
            type: 'button',
            role: 'listitem',
            'aria-pressed': active ? 'true' : 'false',
            onclick: () => select(entry.id),
          },
          el('span', { class: 'asl__glyph' }, handGlyph(entry.id, { width: 34, height: 40 })),
          el(
            'span',
            { class: 'asl__itemText' },
            el('span', { class: 'asl__itemName' }, entry.label),
            el('span', { class: 'asl__itemGloss' }, entry.asl_gloss),
          ),
          el('span', {
            class: 'asl__dot',
            dataset: { verify: entry.verification },
            title: VERIFY_TEXT[entry.verification],
            'aria-label': VERIFY_TEXT[entry.verification],
          }),
        )
      }),
    )
  }

  // ----------------------------------------------------------------- detail
  const detail = el('article', { class: 'asl__detail', 'aria-live': 'polite' })

  function select(id) {
    selectedId = id
    const entry = byId(id)
    renderList()
    renderDetail(entry)
    const animation = animationFor(entry)
    motionNote.textContent = animation
      ? (animation.loop
        ? 'Loops: the source describes a repeated movement.'
        : 'Plays once: the source describes a single movement.')
      : 'Static handshape — there is no movement to play. Rotate the model to inspect it.'
    withViewer((instance) => {
      if (animation) instance.setAnimation(animation, entry.hand_count > 1)
      else instance.setStatic(POSES[entry.pose] || POSES.flat_open, entry.hand_count > 1)
    })
  }

  function renderDetail(entry) {
    const animation = animationFor(entry)
    const index = EXPRESSIONS.findIndex((item) => item.id === entry.id)
    const previous = EXPRESSIONS[(index - 1 + EXPRESSIONS.length) % EXPRESSIONS.length]
    const next = EXPRESSIONS[(index + 1) % EXPRESSIONS.length]

    detail.replaceChildren(
      el(
        'header',
        { class: 'asl__head' },
        el('p', { class: 'eyebrow' }, `${LANGUAGE} · ${entry.category}`),
        el('h2', { class: 'asl__title' }, entry.label),
        el('p', { class: 'asl__gloss' }, entry.asl_gloss),
        el(
          'div',
          { class: 'chips' },
          el('span', { class: 'chip', dataset: { tone: entry.verification === 'verified' ? 'ok' : 'warn' } },
            icon(entry.verification === 'verified' ? 'check' : 'alert', { size: 13 }),
            el('span', {}, VERIFY_TEXT[entry.verification]),
          ),
          el('span', { class: 'chip' }, `${entry.hand_count} hand${entry.hand_count > 1 ? 's' : ''}`),
          el('span', { class: 'chip' }, entry.sign_type === 'phrase' ? 'Phrase' : 'Single sign'),
        ),
      ),

      el(
        'section',
        { class: 'asl__viewer', 'aria-label': 'Three-dimensional hand model' },
        stageWrap,
        el(
          'div',
          { class: 'asl__controls' },
          playBtn,
          replayBtn,
          startBtn,
          endBtn,
          el('span', { class: 'asl__spacer' }),
          el('button', { class: 'btn btn--small btn--quiet', type: 'button', onclick: () => withViewer((instance) => instance.setView('front')) }, 'Front'),
          el('button', { class: 'btn btn--small btn--quiet', type: 'button', onclick: () => withViewer((instance) => instance.setView('back')) }, 'Back'),
          el('button', { class: 'btn btn--small btn--quiet', type: 'button', onclick: () => withViewer((instance) => instance.resetCamera()) }, 'Reset'),
        ),
        timeline,
        motionNote,
        el('p', { class: 'asl__hint' }, 'Drag to rotate · scroll or pinch to zoom'),
      ),

      el(
        'div',
        { class: 'asl__cols' },
        el(
          'section',
          {},
          el('h3', {}, 'Meaning and usage'),
          el('p', { class: 'asl__body' }, entry.meaning),
          el('p', { class: 'asl__body asl__body--muted' }, entry.usage),
        ),
        el(
          'section',
          {},
          el('h3', {}, 'Hand configuration'),
          el(
            'dl',
            { class: 'asl__params' },
            pair('Dominant hand', entry.hand_configuration),
            pair('Non-dominant hand', entry.hand_configuration_secondary || (entry.hand_count > 1 ? 'See sources — described with the dominant hand' : 'None (one-handed)')),
            pair('Starting position', entry.starting_pose),
            pair('Palm orientation', entry.palm_orientation),
            pair('Contact', entry.contact_points),
            pair('Repetition', entry.repetition),
            pair('Non-manual', entry.non_manual),
          ),
        ),
      ),

      el(
        'section',
        {},
        el('h3', {}, 'Movement'),
        el('p', { class: 'asl__body' }, entry.movement),
      ),

      el(
        'section',
        { class: 'asl__recognition' },
        el('h3', {}, 'Recognition status'),
        el(
          'div',
          { class: 'chips' },
          el('code', { class: 'asl__enum', dataset: { tone: 'on' } }, RECOGNITION.VISUALISATION),
          el('code', { class: 'asl__enum', dataset: { tone: entry.recognition_status === RECOGNITION.STATIC ? 'on' : 'off' } }, entry.recognition_status),
        ),
        el('p', { class: 'asl__body' }, entry.recognition_note),
        el('p', { class: 'asl__body asl__body--muted' },
          entry.recognition_status === RECOGNITION.STATIC
            ? 'This is the one expression in the library the twelve-shape engine can read today.'
            : 'The 3D viewer is a visualisation. It is not evidence that the engine recognises this sign.',
        ),
      ),

      // Spread rather than a bare conditional: replaceChildren turns `null` into
      // the literal text "null" on the page.
      ...(entry.notes
        ? [el('section', {}, el('h3', {}, 'Notes'), el('p', { class: 'asl__body asl__body--muted' }, entry.notes))]
        : []),

      el(
        'section',
        {},
        el('h3', {}, 'Sources'),
        el(
          'ul',
          { class: 'asl__sources' },
          ...entry.sources.map((source) =>
            el('li', {},
              el('a', { href: source.url, target: '_blank', rel: 'noreferrer noopener' }, source.title, icon('arrow-right', { size: 13 })),
              el('span', { class: 'asl__sourceKind' }, source.kind),
            ),
          ),
        ),
      ),

      el(
        'nav',
        { class: 'asl__pager', 'aria-label': 'Expression navigation' },
        el('button', { class: 'btn btn--small', type: 'button', onclick: () => select(previous.id) }, '← ' + previous.label),
        el('button', { class: 'btn btn--small', type: 'button', onclick: () => select(next.id) }, next.label + ' →'),
      ),
    )
  }

  function pair(term, value) {
    return el('div', { class: 'asl__pair' }, el('dt', {}, term), el('dd', {}, value))
  }

  playBtn.addEventListener('click', () => {
    withViewer((instance) => (instance.playing ? instance.pause() : instance.play()))
  })
  replayBtn.addEventListener('click', () => withViewer((instance) => instance.replay()))
  startBtn.addEventListener('click', () => withViewer((instance) => instance.seek(0)))
  endBtn.addEventListener('click', () => withViewer((instance) => instance.seek(1)))

  const element = el(
    'div',
    {},
    el(
      'header',
      { class: 'page__head' },
      el('p', { class: 'eyebrow' }, 'Library'),
      el('h1', {}, 'Nineteen ASL expressions.'),
      el(
        'p',
        { class: 'lede' },
        'Each entry states its handshape, movement and orientation from a cited source, and whether this build can recognise it. The 3D model is a visualisation of the description — not a recording and not live detection.',
      ),
      el(
        'div',
        { class: 'chips asl__summary' },
        el('span', { class: 'chip' }, `${counts.total} expressions`),
        el('span', { class: 'chip' }, `${counts.verified} verified`),
        counts.partial ? el('span', { class: 'chip', dataset: { tone: 'warn' } }, `${counts.partial} partly verified`) : null,
        el('span', { class: 'chip' }, '1 recognised today'),
        el('span', { class: 'chip', dataset: { tone: 'active' } }, LANGUAGE),
      ),
    ),
    el(
      'div',
      { class: 'asl' },
      el(
        'aside',
        { class: 'asl__sidebar', 'aria-label': 'Expression list' },
        el('div', { class: 'asl__search' }, icon('search', { size: 16 }), search),
        categoryRow,
        shapeRow,
        countLabel,
        list,
      ),
      detail,
    ),
  )

  renderList()
  select(selectedId)

  return {
    element,
    dispose() {
      disposed = true
      pending = null
      if (viewer) viewer.dispose()
      else ready.then((instance) => { if (instance) instance.dispose() })
    },
  }
}

