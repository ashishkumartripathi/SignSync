/** Small DOM helpers. No framework: the app is small enough that one is a cost. */

import { icon } from './icons.js'

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue
    if (key === 'class') node.className = value
    else if (key === 'dataset') Object.assign(node.dataset, value)
    else if (key === 'style') Object.assign(node.style, value)
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value)
    } else if (key === 'text') node.textContent = value
    else if (key in node) node[key] = value
    else node.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue
    node.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
  return node
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild)
}

export function formatMs(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${value.toFixed(1)} ms`
}

export function formatTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * A state pill. The label is the accessible content; the icon and tint only
 * reinforce it, so a monochrome or colour-blind reading still works.
 */
export function chip(label, { tone = 'plain', iconName = null } = {}) {
  const node = el('span', { class: 'chip', dataset: { tone } })
  if (iconName) node.append(icon(iconName, { size: 14 }))
  node.append(el('span', { text: label }))
  return node
}

let toastTimer = null

export function toast(message, tone = 'info') {
  let host = document.querySelector('.toast-host')
  if (!host) {
    host = el('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' })
    document.body.append(host)
  }
  clear(host)
  const toneName = tone === 'ok' ? 'ok' : tone === 'error' ? 'error' : 'info'
  const glyph = toneName === 'ok' ? 'check' : toneName === 'error' ? 'alert' : 'info'
  host.append(
    el('div', { class: 'toast', dataset: { tone: toneName } }, icon(glyph, { size: 17 }), el('span', { text: message })),
  )
  host.dataset.visible = 'true'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    host.dataset.visible = 'false'
    setTimeout(() => clear(host), 200)
  }, 3800)
}
