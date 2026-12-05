/**
 * Application shell: hash routing, shared store, connection state.
 *
 * The store is deliberately tiny — a transcript string and a session id. All
 * durable state lives behind the API.
 */

import './styles.css'
import { api } from './api.js'
import { el } from './ui.js'
import { MethodView } from './views/method.js'
import { ReadView } from './views/read.js'
import { SessionsView } from './views/sessions.js'
import { ShapesView } from './views/shapes.js'

const ROUTES = [
  { path: '#/read', label: 'Read', title: 'Read', view: ReadView },
  { path: '#/shapes', label: 'Gestures', title: 'Gesture reference', view: ShapesView },
  { path: '#/sessions', label: 'Sessions', title: 'Sessions', view: SessionsView },
  { path: '#/method', label: 'Method', title: 'Method and limits', view: MethodView },
]

const store = {
  transcript: localStorage.getItem('accsyn.transcript') || '',
  sessionId: null,
  sessionTitle: null,
}

// Persist the transcript so a reload does not destroy work the user typed.
const originalSetItem = localStorage.setItem.bind(localStorage)
window.setInterval(() => {
  try {
    originalSetItem('accsyn.transcript', store.transcript)
  } catch {
    /* private mode: the transcript simply does not persist */
  }
}, 2000)

const main = document.querySelector('#main')
const tabs = document.querySelector('#tabs')
const conn = document.querySelector('#conn')
const connDot = conn.querySelector('.dot')
const connLabel = conn.querySelector('span:last-child')

let current = null

function navigate(hash) {
  if (window.location.hash === hash) {
    render()
    return
  }
  window.location.hash = hash
}

function routeFor(hash) {
  return ROUTES.find((route) => route.path === hash) || ROUTES[0]
}

function render() {
  const route = routeFor(window.location.hash || '#/read')
  for (const link of tabs.querySelectorAll('a')) {
    if (link.getAttribute('href') === route.path) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }

  if (current) current.dispose()
  const view = route.view({ store, navigate })
  current = view
  main.replaceChildren(view.element)
  main.focus({ preventScroll: true })
  document.title = `SignSync — ${route.title}`
}

for (const route of ROUTES) {
  tabs.append(el('a', { class: 'nav__link', href: route.path }, route.label))
}

window.addEventListener('hashchange', render)

async function pollHealth() {
  try {
    const health = await api.health()
    const ready = health.status === 'ok'
    conn.dataset.state = ready ? 'ok' : 'warn'
    connDot.dataset.tone = ready ? 'ok' : 'warn'
    connLabel.textContent = ready ? `API ready · v${health.version}` : 'Engine unavailable'
  } catch {
    conn.dataset.state = 'down'
    connDot.dataset.tone = 'error'
    connLabel.textContent = 'API offline'
  }
}

void pollHealth()
window.setInterval(pollHealth, 15000)

render()
