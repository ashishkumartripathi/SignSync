/** Small DOM helpers. No framework: the app is small enough that one is a cost. */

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

let toastTimer = null
export function toast(message, tone = 'info') {
  let host = document.querySelector('.toast-host')
  if (!host) {
    host = el('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' })
    document.body.append(host)
  }
  clear(host)
  host.append(el('div', { class: `toast toast--${tone}` }, message))
  host.dataset.visible = 'true'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    host.dataset.visible = 'false'
    setTimeout(() => clear(host), 200)
  }, 3800)
}
