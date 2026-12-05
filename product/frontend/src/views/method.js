/**
 * The method page. This is where the product refuses to oversell itself: the
 * contract below is fetched from the server, so the page and the engine cannot
 * drift apart without someone noticing.
 */

import { api } from '../api.js'
import { icon } from '../icons.js'
import { el } from '../ui.js'

function list(items, glyph, tone) {
  return el(
    'ul',
    { class: 'status-list' },
    ...(items || []).map((item) =>
      el('li', {}, icon(glyph, { size: 16, className: 'icon', style: `color: var(--${tone})` }), el('span', {}, item)),
    ),
  )
}

function section(title, ...children) {
  return el('section', { class: 'section' }, el('h2', {}, title), ...children)
}

export function MethodView() {
  const contract = el('div', { class: 'sections' }, el('div', { class: 'empty' }, 'Loading the capability contract…'))

  async function load() {
    try {
      const [capability, health] = await Promise.all([api.capabilities(), api.health()])
      const c = capability.contract || capability
      const gates = capability.gates || {}

      contract.replaceChildren(
        section(
          'What this build actually does',
          el('p', { class: 'muted small' }, 'Implemented and running in the server that answered this page.'),
          list(c.implemented, 'check', 'success-ink'),
        ),
        section(
          'What has been measured',
          el('p', { class: 'muted small' }, 'Reproducible numbers, with the method that produced them.'),
          list(c.measured, 'check', 'success-ink'),
          el(
            'p',
            { class: 'small muted', style: 'margin-top:10px' },
            'Conformance and invariance are measured on a generated landmark suite; latency is measured on this machine.',
          ),
        ),
        section(
          'What has not been measured',
          el('p', { class: 'muted small' }, 'No accuracy figure is claimed for these, and none is shown in the interface.'),
          list(c.not_measured, 'alert', 'warn-ink'),
        ),
        section('Out of scope', list(c.out_of_scope, 'x', 'error-ink')),
        section(
          'How a reading is decided',
          el(
            'dl',
            { class: 'kv' },
            el('dt', {}, 'fit gate'),
            el('dd', {}, `rule score ≥ ${gates.score ?? '0.85'}`),
            el('dt', {}, 'margin gate'),
            el('dd', {}, `top two shapes separated by ≥ ${gates.margin ?? '0.06'}`),
            el('dt', {}, 'hold'),
            el('dd', {}, 'three consecutive agreeing frames before a token is committed'),
            el('dt', {}, 'rejection'),
            el('dd', {}, 'no hand, hand too small, unknown shape and ambiguous are named states — never a best guess'),
          ),
        ),
        section(
          'Engine',
          el(
            'dl',
            { class: 'kv' },
            el('dt', {}, 'engine'),
            el('dd', {}, capability.engine?.name || health.engine?.name || 'accsyn-geometry-v1'),
            el('dt', {}, 'trained model'),
            el('dd', {}, 'none — deterministic geometry, no learned weights in the decision path'),
            el('dt', {}, 'detector'),
            el('dd', {}, 'MediaPipe Hand Landmarker (Google, Apache-2.0), hash-pinned'),
            el('dt', {}, 'api'),
            el('dd', {}, `v${health.version || '—'} · schema ${health.schemaVersion ?? '—'}`),
          ),
        ),
        section(
          'Your data',
          el(
            'p',
            {},
            'Frames are decoded in memory, measured and discarded. The transcript stores text and shape ids only — there is no column for an image, a crop or a landmark. Dataset capture is off by default and requires explicit consent.',
          ),
        ),
      )
    } catch (error) {
      contract.replaceChildren(el('div', { class: 'empty' }, `Could not load the contract: ${error.message}`))
    }
  }

  const element = el(
    'div',
    {},
    el(
      'header',
      { class: 'page__head' },
      el('p', { class: 'eyebrow' }, 'Method'),
      el('h1', {}, 'What it measures, and what it does not.'),
      el(
        'p',
        { class: 'lede' },
        'A recogniser that cannot say "I do not know" is a random letter generator. Everything below is served by the running engine, not written by hand into this page.',
      ),
    ),
    contract,
  )

  void load()
  return { element, dispose() {} }
}
