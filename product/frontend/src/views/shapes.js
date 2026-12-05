/**
 * The twelve gestures this build supports, each with a schematic hand and its
 * known failure mode. Selection is a real state: picking a card marks it as the
 * gesture being studied, it does not pretend to run recognition.
 */

import { api } from '../api.js'
import { handGlyph, icon } from '../icons.js'
import { el } from '../ui.js'

export function ShapesView() {
  const grid = el('div', { class: 'grid-cards' }, el('div', { class: 'empty' }, 'Loading gestures…'))
  const count = el('span', { class: 'small muted' }, '')
  const announce = el('p', { class: 'sr-only', 'aria-live': 'polite' })
  const filter = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'Search by name or token',
    'aria-label': 'Search gestures',
  })

  let shapes = []
  let selected = null

  function renderCards() {
    const query = filter.value.trim().toLowerCase()
    const visible = shapes.filter(
      (shape) =>
        !query ||
        shape.label.toLowerCase().includes(query) ||
        shape.id.toLowerCase().includes(query) ||
        String(shape.token || '').toLowerCase().includes(query),
    )

    count.textContent = query
      ? `${visible.length} of ${shapes.length} gestures`
      : `${shapes.length} gestures · all static · one hand`

    if (!visible.length) {
      grid.replaceChildren(el('div', { class: 'empty' }, `No gesture matches “${filter.value.trim()}”.`))
      return
    }

    grid.replaceChildren(
      ...visible.map((shape) => {
        const pressed = selected === shape.id
        const token = shape.token && shape.token.trim() ? shape.token : 'space'
        return el(
          'button',
          {
            class: 'card',
            type: 'button',
            'aria-pressed': pressed ? 'true' : 'false',
            onclick: () => {
              selected = pressed ? null : shape.id
              renderCards()
              announce.textContent = pressed ? 'Selection cleared' : `${shape.label} selected`
            },
          },
          el('span', { class: 'card__glyph' }, handGlyph(shape.id, { width: 44, height: 52 })),
          el(
            'span',
            {},
            el('span', { class: 'card__name' }, shape.label, el('span', { class: 'card__token' }, token)),
            el('span', { class: 'card__desc' }, shape.description || ''),
            shape.limitation
              ? el('span', { class: 'card__limit' }, icon('alert', { size: 13 }), el('span', {}, shape.limitation))
              : null,
          ),
        )
      }),
    )
  }

  const element = el(
    'div',
    {},
    el(
      'header',
      { class: 'page__head' },
      el('p', { class: 'eyebrow' }, 'Reference'),
      el('h1', {}, 'The twelve gestures.'),
      el(
        'p',
        { class: 'lede' },
        'A closed vocabulary, chosen because each shape is separable from a single frame with one hand. The limits line is part of the definition, not a disclaimer bolted on afterwards.',
      ),
    ),
    el('div', { class: 'toolbar' }, el('div', { class: 'field' }, icon('search', { size: 16 }), filter), count),
    grid,
    announce,
  )

  filter.addEventListener('input', renderCards)

  api
    .shapes()
    .then((payload) => {
      shapes = payload.shapes || []
      renderCards()
    })
    .catch((error) => {
      grid.replaceChildren(el('div', { class: 'empty' }, `Could not load gestures: ${error.message}`))
    })

  return { element, dispose() {} }
}
