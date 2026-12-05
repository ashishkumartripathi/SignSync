/**
 * The reading surface.
 *
 * The loop is deliberately boring: grab a frame, send it, print what came back.
 * Everything the user can see is either a measurement from that response or an
 * explicit statement that there is no measurement yet.
 */

import { api, ApiError } from '../api.js'
import { CameraController, CameraState } from '../camera.js'
import { appendToken, backspace, createTranscript, pushReading } from '../transcript.js'
import { el, formatMs, toast } from '../ui.js'

const FRAME_INTERVAL_MS = 420

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

const CAMERA_LABEL = {
  [CameraState.IDLE]: 'idle',
  [CameraState.REQUESTING]: 'requesting',
  [CameraState.LIVE]: 'live',
  [CameraState.PAUSED]: 'paused',
  [CameraState.DENIED]: 'denied',
  [CameraState.UNAVAILABLE]: 'unavailable',
}

const STATE_COPY = {
  no_hand: 'No hand in frame. Show one hand, palm or back, filling the guide.',
  too_far: 'The hand is too small in frame. Move closer.',
  unknown: 'That handshape is outside the twelve this build supports.',
  ambiguous: 'The hand sits between two shapes. Straighten the fingers and try again.',
}

export function ReadView({ store }) {
  const state = createTranscript()
  const camera = new CameraController(el('video', { muted: true, playsInline: true, autoplay: true }))
  let disposed = false
  let timer = null
  let inFlight = false
  let mode = 'camera'
  let lastFrame = { width: 0, height: 0 }
  let imageUrl = null
  let busy = false

  // ---------------------------------------------------------------- markup

  const video = camera.video
  const overlay = el('canvas', { class: 'stage__overlay' })
  const image = el('img', { class: 'stage__image', alt: '', hidden: true })
  const empty = el(
    'div',
    { class: 'stage__empty' },
    el('strong', {}, 'No camera stream'),
    el('span', { class: 'small' }, 'Start the camera, or read a still image.'),
  )
  const badge = el('div', { class: 'stage__badge', 'data-live': 'false' }, 'idle')
  const meta = el('div', { class: 'stage__meta' }, '—')

  const startBtn = el('button', { class: 'btn btn--primary', type: 'button' }, 'Start camera')
  const pauseBtn = el('button', { class: 'btn', type: 'button', disabled: true }, 'Pause')
  const stopBtn = el('button', { class: 'btn', type: 'button', disabled: true }, 'Stop')
  const fileInput = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/bmp',
    class: 'sr-only',
    id: 'image-input',
  })
  const imageBtn = el('label', { class: 'btn', for: 'image-input' }, 'Read an image')

  const tokenEl = el('div', { class: 'reading__token', 'data-empty': 'true' }, '—')
  const labelEl = el('div', { class: 'reading__label' }, 'Nothing read yet')
  const msgEl = el('p', { class: 'reading__msg' }, STATE_COPY.no_hand)
  const meterFill = el('span')
  const scoreEl = el('dd', {}, '—')
  const marginEl = el('dd', {}, '—')
  const detectEl = el('dd', {}, '—')
  const totalEl = el('dd', {}, '—')
  const handsEl = el('dd', {}, '—')
  const altsEl = el('div', { class: 'alts' })

  const textarea = el('textarea', {
    'aria-label': 'Transcript',
    placeholder: 'Committed shapes appear here. Edit freely.',
    spellcheck: false,
  })
  textarea.value = store.transcript

  const sessionDot = el('strong', {}, 'No session')
  const sessionHint = el('span', {}, 'Commits are local until you start one.')
  const sessionBtn = el('button', { class: 'btn btn--small', type: 'button' }, 'Start session')
  const exportBtn = el('button', { class: 'btn btn--small', type: 'button', disabled: true }, 'Export .txt')

  const statusRegion = el('p', { class: 'sr-only', 'aria-live': 'polite' })

  const stage = el(
    'section',
    { class: 'panel stage', 'aria-label': 'Camera and image input' },
    el('div', { class: 'panel__head' }, el('span', {}, 'Input'), el('span', { class: 'mono' }, 'one hand')),
    el(
      'div',
      { class: 'stage__viewport' },
      empty,
      video,
      image,
      overlay,
      badge,
      meta,
    ),
    el('div', { class: 'stage__controls' }, startBtn, pauseBtn, stopBtn, imageBtn, fileInput),
  )

  const reading = el(
    'section',
    { class: 'panel reading', 'aria-label': 'Current reading', 'aria-live': 'polite' },
    el('p', { class: 'eyebrow' }, 'Reading'),
    tokenEl,
    labelEl,
    msgEl,
    el(
      'dl',
      { class: 'meters' },
      el('div', {}, el('dt', {}, 'rule score'), scoreEl),
      el('div', {}, el('dt', {}, 'margin'), marginEl),
      el('div', {}, el('dt', {}, 'detect'), detectEl),
      el('div', {}, el('dt', {}, 'total'), totalEl),
      el('div', {}, el('dt', {}, 'hands'), handsEl),
    ),
    el('div', { class: 'meterbar', role: 'presentation' }, meterFill),
    altsEl,
  )

  const transcript = el(
    'section',
    { class: 'panel transcript', 'aria-label': 'Transcript' },
    el('p', { class: 'eyebrow' }, 'Transcript'),
    textarea,
    el(
      'div',
      { class: 'transcript__row' },
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit(backspace) }, 'Undo word'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit((text) => `${text.trimEnd()} `) }, 'Space'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit(() => '') }, 'Clear'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: copy }, 'Copy'),
    ),
    el('div', { class: 'sessionbar' }, sessionDot, sessionHint, sessionBtn, exportBtn),
  )

  const element = el(
    'div',
    {},
    el('p', { class: 'eyebrow' }, '01 · Read'),
    el('h1', {}, 'Read a hand into text.'),
    el(
      'p',
      { class: 'lede' },
      'Twelve static handshapes, one hand, one frame at a time. A reading is a measurement, not a translation — the method page states exactly what was measured.',
    ),
    el('div', { class: 'read' }, stage, el('div', { class: 'grid' }, reading, transcript)),
    statusRegion,
  )

  // ---------------------------------------------------------------- helpers

  function setBadge() {
    badge.textContent = CAMERA_LABEL[camera.state] || camera.state
    badge.dataset.live = camera.active ? 'true' : 'false'
    empty.hidden = camera.state === CameraState.LIVE || (mode === 'image' && imageUrl)
  }

  function setButtons() {
    const live = camera.state === CameraState.LIVE
    const paused = camera.state === CameraState.PAUSED
    startBtn.disabled = live || paused || camera.state === CameraState.REQUESTING
    pauseBtn.disabled = !live
    pauseBtn.textContent = 'Pause'
    stopBtn.disabled = !(live || paused || camera.state === CameraState.REQUESTING)
    if (paused) {
      pauseBtn.disabled = false
      pauseBtn.textContent = 'Resume'
    }
  }

  function drawOverlay(landmarks) {
    const rect = overlay.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    overlay.width = Math.max(1, Math.round(rect.width * dpr))
    overlay.height = Math.max(1, Math.round(rect.height * dpr))
    const ctx = overlay.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, rect.width, rect.height)
    if (!landmarks || !lastFrame.width) return

    // Same mapping the CSS uses: cover for video, contain for an image.
    const fit = mode === 'camera' ? 'cover' : 'contain'
    const scale =
      fit === 'cover'
        ? Math.max(rect.width / lastFrame.width, rect.height / lastFrame.height)
        : Math.min(rect.width / lastFrame.width, rect.height / lastFrame.height)
    const drawW = lastFrame.width * scale
    const drawH = lastFrame.height * scale
    const offsetX = (rect.width - drawW) / 2
    const offsetY = (rect.height - drawH) / 2

    const point = ([x, y]) => {
      const px = offsetX + x * drawW
      return [mode === 'camera' ? rect.width - px : px, offsetY + y * drawH]
    }

    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(110, 231, 168, 0.75)'
    ctx.beginPath()
    for (const [from, to] of HAND_CONNECTIONS) {
      const [x1, y1] = point(landmarks[from])
      const [x2, y2] = point(landmarks[to])
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
    }
    ctx.stroke()

    ctx.fillStyle = '#eafff5'
    for (const landmark of landmarks) {
      const [x, y] = point(landmark)
      ctx.beginPath()
      ctx.arc(x, y, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function setReading(payload) {
    const reading = payload.reading
    const stateName = payload.state
    tokenEl.dataset.empty = reading && reading.shape ? 'false' : 'true'
    tokenEl.textContent = reading && reading.shape ? reading.shape.token || '␣' : ''
    labelEl.textContent = reading && reading.shape ? reading.shape.label : 'No supported shape'
    msgEl.textContent = payload.message || STATE_COPY[stateName] || ''

    scoreEl.textContent = reading ? reading.score.toFixed(3) : '—'
    marginEl.textContent = reading ? reading.margin.toFixed(3) : '—'
    detectEl.textContent = formatMs(payload.timing?.detectMs)
    totalEl.textContent = formatMs(payload.timing?.totalMs)
    handsEl.textContent = payload.hand ? `${payload.hand.handsVisible}` : '0'
    meterFill.style.width = reading ? `${Math.round(reading.score * 100)}%` : '0%'

    altsEl.replaceChildren(
      ...(reading?.alternatives || []).map((item, index) =>
        el('span', { class: 'alt', 'data-first': index === 0 ? 'true' : 'false' },
          `${item.id} ${item.score.toFixed(2)}`),
      ),
    )
    drawOverlay(payload.hand?.landmarks || null)
  }

  function commit(token) {
    if (!token) return
    state.text = appendToken(state.text, token)
    textarea.value = state.text
    store.transcript = state.text
    if (store.sessionId) void saveEntry(token)
  }

  async function saveEntry(token) {
    try {
      await api.addEntry(store.sessionId, { token, shape: token, score: 0 })
    } catch (error) {
      toast(`Could not save to the session: ${error.message}`, 'error')
    }
  }

  function edit(fn) {
    state.text = fn(textarea.value)
    textarea.value = state.text
    store.transcript = state.text
    textarea.focus()
  }

  async function copy() {
    const text = textarea.value.trim()
    if (!text) {
      toast('Nothing to copy yet.')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast('Transcript copied.', 'ok')
    } catch {
      toast('Clipboard permission was refused.', 'error')
    }
  }

  function handle(payload) {
    setReading(payload)
    const result = pushReading(state, payload.reading)
    if (result.committed) commit(result.token)
  }

  async function tick() {
    if (disposed) return
    if (camera.state === CameraState.LIVE && mode === 'camera' && !inFlight && !document.hidden) {
      inFlight = true
      try {
        const blob = await camera.grab()
        if (blob) {
          lastFrame = {
            width: camera.video.videoWidth,
            height: camera.video.videoHeight,
          }
          const payload = await api.recognizeBlob(blob)
          if (!disposed) handle(payload)
        }
      } catch (error) {
        if (error instanceof ApiError && error.code === 'offline') {
          msgEl.textContent = 'Lost the server. Retrying…'
        }
      } finally {
        inFlight = false
      }
    }
    timer = setTimeout(tick, FRAME_INTERVAL_MS)
  }

  // ----------------------------------------------------------------- wiring

  const offCamera = camera.onChange(() => {
    setBadge()
    setButtons()
    if (camera.state === CameraState.DENIED) {
      msgEl.textContent = 'Camera permission was denied. Allow it in the browser, or read an image.'
    }
    if (camera.state === CameraState.UNAVAILABLE) {
      msgEl.textContent = 'This browser exposes no camera. Reading an image works the same way.'
    }
  })

  startBtn.addEventListener('click', async () => {
    mode = 'camera'
    image.hidden = true
    await camera.start()
    if (camera.state === CameraState.LIVE) meta.textContent = 'live frame'
  })

  pauseBtn.addEventListener('click', () => {
    if (camera.state === CameraState.LIVE) {
      camera.pause()
      meta.textContent = 'paused'
    } else if (camera.state === CameraState.PAUSED) {
      camera.resume()
      meta.textContent = 'live frame'
    }
  })

  stopBtn.addEventListener('click', () => {
    camera.stop()
    mode = 'image'
    empty.hidden = false
    drawOverlay(null)
    meta.textContent = 'idle'
  })

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    camera.stop()
    mode = 'image'
    if (imageUrl) URL.revokeObjectURL(imageUrl)
    imageUrl = URL.createObjectURL(file)
    image.src = imageUrl
    image.hidden = false
    empty.hidden = true
    meta.textContent = `${Math.round(file.size / 1024)} KiB · still`
    badge.textContent = 'image'
    badge.dataset.live = 'false'

    try {
      await new Promise((resolve) => {
        if (image.complete) resolve()
        else image.addEventListener('load', resolve, { once: true })
      })
      lastFrame = { width: image.naturalWidth, height: image.naturalHeight }
      busy = true
      const payload = await api.recognizeBlob(file)
      if (!disposed) handle(payload)
    } catch (error) {
      toast(error.message || 'That image could not be read.', 'error')
    } finally {
      busy = false
      fileInput.value = ''
    }
  })

  textarea.addEventListener('input', () => {
    state.text = textarea.value
    store.transcript = state.text
  })

  sessionBtn.addEventListener('click', async () => {
    if (store.sessionId) {
      try {
        await api.deleteSession(store.sessionId)
      } catch {
        /* deleting a session that is already gone is not an error the user needs */
      }
      store.sessionId = null
      store.sessionTitle = null
      sessionDot.textContent = 'No session'
      sessionHint.textContent = 'Commits are local until you start one.'
      sessionBtn.textContent = 'Start session'
      exportBtn.disabled = true
      toast('Session closed.')
      return
    }
    try {
      const created = await api.createSession(`Reading ${new Date().toLocaleString()}`)
      store.sessionId = created.id
      store.sessionTitle = created.title
      sessionDot.textContent = created.title
      sessionHint.textContent = 'Commits are saved to this session.'
      sessionBtn.textContent = 'End session'
      exportBtn.disabled = false
      toast('Session started.', 'ok')
    } catch (error) {
      toast(error.message, 'error')
    }
  })

  exportBtn.addEventListener('click', async () => {
    if (!store.sessionId) return
    try {
      const text = await api.exportSession(store.sessionId)
      const blob = new Blob([`${text.text}\n`], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      const link = el('a', { href: url, download: 'signsync-transcript.txt' })
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast(error.message, 'error')
    }
  })

  if (store.sessionId) {
    sessionDot.textContent = store.sessionTitle || 'Session'
    sessionHint.textContent = 'Commits are saved to this session.'
    sessionBtn.textContent = 'End session'
    exportBtn.disabled = false
  }

  const resize = () => drawOverlay(null)
  window.addEventListener('resize', resize)
  resize()

  setBadge()
  setButtons()
  void tick()

  return {
    element,
    dispose() {
      disposed = true
      clearTimeout(timer)
      offCamera()
      window.removeEventListener('resize', resize)
      camera.stop()
      if (imageUrl) URL.revokeObjectURL(imageUrl)
      void busy
    },
  }
}
