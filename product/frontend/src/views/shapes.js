/** The closed vocabulary, including what each shape is bad at. */

import { api } from '../api.js'
import { el } from '../ui.js'

export function ShapesView() {
  const grid = el('div', { class: 'grid grid--cards' }, el('div', { class: 'empty' }, 'Loading shapes…'))
  const count = el('span', { class: 'muted small' }, '')
  const filter = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'Filter by name or token',
    'aria-label': 'Filter shapes',
  })

  let shapes = []

  function render() {
    const needle = filter.value.trim().toLowerCase()
    const visible = shapes.filter(
      (shape) =>
        !needle ||
        shape.label.toLowerCase().includes(needle) ||
        shape.token.toLowerCase().includes(needle) ||
        shape.id.includes(needle),
    )

    count.textContent = `${visible.length} of ${shapes.length} shapes`
    grid.replaceChildren(
      ...visible.map((shape) =>
        el(
          'article',
          { class: 'card' },
          el('h3', {}, shape.label),
          el('div', { class: 'card__token', title: shape.token.trim() ? null : 'Word separator' }, shape.token.trim() || '␣'),
          el('p', {}, shape.description),
          el('p', { class: 'card__limit' }, `Can miss: ${shape.limitation}`),
        ),
      ),
    )
    if (!visible.length) {
      grid.replaceChildren(el('div', { class: 'empty' }, 'No shape matches that filter.'))
    }
  }

  filter.addEventListener('input', render)

  const element = el(
    'div',
    {},
    el('p', { class: 'eyebrow' }, '02 · Shapes'),
    el('h1', {}, 'Twelve shapes, and their failure modes.'),
    el(
      'p',
      { class: 'lede' },
      'This is the entire vocabulary. Anything outside it is rejected rather than approximated, which is why each card states the condition most likely to make it fail.',
    ),
    el('div', { class: 'filters' }, filter, count),
    grid,
  )

  let cancelled = false
  api
    .shapes()
    .then((payload) => {
      if (cancelled) return
      shapes = payload.shapes
      render()
    })
    .catch((error) => {
      if (cancelled) return
      grid.replaceChildren(el('div', { class: 'empty' }, `Could not load the catalogue: ${error.message}`))
    })

  return {
    element,
    dispose() {
      cancelled = true
    },
  }
}
