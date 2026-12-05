/**
 * Application shell: hash routing, shared store, connection state.
 *
 * The store is deliberately tiny — a transcript string and a session id. All
 * durable state lives behind the API.
 *
 * Health is still polled, but it is no longer a badge in the header: the result
 * is written to <html data-api="…"> so diagnostics and tests can read it while a
 * first-time visitor is not shown a server version number.
 */

import './styles.css'
import { api } from './api.js'
import { el } from './ui.js'
import { LandingView } from './views/landing.js'
import { MethodView } from './views/method.js'
import { ReadView } from './views/read.js'
import { SessionsView } from './views/sessions.js'
import { ShapesView } from './views/shapes.js'

const ROUTES = [
  { path: '#/', label: 'Home', title: 'SignSync', view: LandingView, mode: 'landing' },
  { path: '#/read', label: 'Read', title: 'Read', view: ReadView, mode: 'app' },
  { path: '#/shapes', label: 'Gestures', title: 'Gesture reference', view: ShapesView, mode: 'app' },
  { path: '#/sessions', label: 'Sessions', title: 'Sessions', view: SessionsView, mode: 'app' },
  { path: '#/method', label: 'Method', title: 'Method and limits', view: MethodView, mode: 'app' },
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
const appbar = document.querySelector('.appbar')

let current = null

function navigate(hash) {
  if (window.location.hash === hash) {
    render()
    return
  }
  window.location.hash = hash
}

function normalise(hash) {
  // "", "#" and "#/" are all the front door.
  if (!hash || hash === '#' || hash === '#/') return '#/'
  return hash
}

function routeFor(hash) {
  const target = normalise(hash)
  return ROUTES.find((route) => route.path === target) || ROUTES[0]
}

function render() {
  const route = routeFor(window.location.hash)
  const landing = route.mode === 'landing'

  document.body.dataset.mode = route.mode
  appbar.classList.toggle('appbar--landing', landing)
  main.className = landing ? 'main main--landing' : 'main'

  for (const link of tabs.querySelectorAll('a')) {
    if (link.getAttribute('href') === route.path) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }

  if (current) current.dispose()
  const view = route.view({ store, navigate })
  current = view
  main.replaceChildren(view.element)
  window.scrollTo({ top: 0, behavior: 'instant' })
  document.title =
    route.path === '#/' ? 'SignSync — every gesture deserves to be understood' : `SignSync — ${route.title}`
}

for (const route of ROUTES) {
  tabs.append(el('a', { class: 'nav__link', href: route.path }, route.label))
}

window.addEventListener('hashchange', render)

async function pollHealth() {
  const root = document.documentElement
  try {
    const health = await api.health()
    root.dataset.api = health.status === 'ok' ? 'ok' : 'degraded'
    root.dataset.apiVersion = health.version || ''
  } catch {
    root.dataset.api = 'offline'
    root.dataset.apiVersion = ''
  }
}

void pollHealth()
window.setInterval(pollHealth, 15000)

render()
