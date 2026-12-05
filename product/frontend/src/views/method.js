/**
 * The method page. This is where the product refuses to oversell itself: the
 * contract below is fetched from the server, so the page and the engine cannot
 * drift apart without someone noticing.
 */

import { api } from '../api.js'
import { el } from '../ui.js'

function chip(text, tone) {
  return el('span', { class: 'chip', 'data-tone': tone || 'plain' }, text)
}

export function MethodView() {
  const contract = el('div', { class: 'sections' }, el('div', { class: 'empty' }, 'Loading the capability contract…'))

  api
    .capabilities()
    .then((payload) => {
      const { contract: terms, gates, engine, scope } = payload
      contract.replaceChildren(
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'What this build does'),
          el('p', { class: 'small muted' }, 'Implemented and covered by automated tests.'),
          el('div', { class: 'chips' }, ...terms.implemented.map((item) => chip(item, 'ok'))),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'What has been measured'),
          el('p', { class: 'small muted' }, 'Measured on this machine, reproducible with tools/evaluate.py.'),
          el('div', { class: 'chips' }, ...terms.measured.map((item) => chip(item))),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'What has not been measured'),
          el('p', { class: 'small muted' },
            'No accuracy figure is claimed for photographs. A conformance suite is not an accuracy study.'),
          el('div', { class: 'chips' }, ...terms.not_measured.map((item) => chip(item, 'warn'))),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'Out of scope'),
          el('p', { class: 'small muted' }, 'Not "coming later" — outside the product contract.'),
          el('div', { class: 'chips' }, ...terms.out_of_scope.map((item) => chip(item, 'warn'))),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'How a reading is produced'),
          el(
            'ol',
            { class: 'small', style: { paddingLeft: '18px', color: 'var(--ink-2)', lineHeight: '1.7' } },
            el('li', {}, 'The browser sends one frame. Nothing else leaves the page.'),
            el('li', {}, 'A MediaPipe landmark model finds 21 points on the hand.'),
            el('li', {}, 'The frame is checked to be a plausible hand; a broken detection is refused.'),
            el('li', {}, 'Each digit is scored for extension from joint angles and reach, all scale- and rotation-normalised.'),
            el('li', {}, 'Twelve explicit rules are scored; the best two must clear a fit gate and a separation gate.'),
            el('li', {}, 'Only then is a token returned — otherwise the answer is "unknown" or "ambiguous".'),
          ),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'Engine facts'),
          el(
            'dl',
            { class: 'kv' },
            el('dt', {}, 'engine'),
            el('dd', {}, engine.name),
            el('dt', {}, 'learned parameters'),
            el('dd', {}, engine.trained ? 'yes' : 'none — explicit rules'),
            el('dt', {}, 'score meaning'),
            el('dd', {}, engine.scoreMeaning),
            el('dt', {}, 'score gate'),
            el('dd', {}, gates.score.toFixed(2)),
            el('dt', {}, 'margin gate'),
            el('dd', {}, gates.margin.toFixed(2)),
            el('dt', {}, 'hands / frames'),
            el('dd', {}, `${scope.hands} hand, ${scope.frames} frame`),
            el('dt', {}, 'motion / grammar'),
            el('dd', {}, `${scope.motion ? 'yes' : 'no'} / ${scope.grammar ? 'yes' : 'no'}`),
          ),
        ),
        el(
          'section',
          { class: 'section' },
          el('h2', {}, 'Privacy'),
          el(
            'p',
            { class: 'small muted' },
            'Frames are decoded in memory and discarded after the response. The transcript table has no column for an image, a crop or a landmark, so a saved session cannot contain one. Dataset capture is off unless an operator enables it and you consent, and consent can be withdrawn at any time.',
          ),
        ),
      )
    })
    .catch((error) => {
      contract.replaceChildren(el('div', { class: 'empty' }, `Could not load the contract: ${error.message}`))
    })

  const element = el(
    'div',
    {},
    el('p', { class: 'eyebrow' }, '04 · Method & limits'),
    el('h1', {}, 'What the numbers mean.'),
    el(
      'p',
      { class: 'lede' },
      'A rule score is the fraction of a handshape\'s conditions that the hand satisfies. It is not a probability, it is not calibrated, and it is not comparable to another product\'s confidence figure.',
    ),
    contract,
  )

  return { element, dispose() {} }
}
