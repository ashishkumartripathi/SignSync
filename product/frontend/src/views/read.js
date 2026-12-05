/**
 * The reading surface.
 *
 * The loop is deliberately boring: grab a frame, send it, print what came back.
 * Everything on screen is either a measurement from that response or an explicit
 * statement that there is no measurement yet. No placeholder confidence exists.
 */

import { api, ApiError } from '../api.js'
import { CameraController, CameraState } from '../camera.js'
import { icon } from '../icons.js'
import { appendToken, backspace, createTranscript, pushReading } from '../transcript.js'
import { chip, el, formatMs, toast } from '../ui.js'

const FRAME_INTERVAL_MS = 420

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

/** Camera state as the user experiences it, not as the code names it. */
const CAMERA_STATUS = {
  [CameraState.IDLE]: { label: 'Camera idle', tone: 'plain', iconName: 'cameraOff' },
  [CameraState.REQUESTING]: { label: 'Camera starting', tone: 'active', iconName: 'refresh' },
  [CameraState.LIVE]: { label: 'Camera active', tone: 'ok', iconName: 'camera' },
  [CameraState.PAUSED]: { label: 'Camera paused', tone: 'active', iconName: 'pause' },
  [CameraState.DENIED]: { label: 'Permission required', tone: 'warn', iconName: 'alert' },
  [CameraState.UNAVAILABLE]: { label: 'No camera found', tone: 'error', iconName: 'cameraOff' },
}

const RESULT_STATUS = {
  recognised: { label: 'Recognised', tone: 'ok', iconName: 'check' },
  no_hand: { label: 'No hand', tone: 'plain', iconName: 'hand' },
  too_far: { label: 'Hand too small', tone: 'warn', iconName: 'alert' },
  unknown: { label: 'Unknown gesture', tone: 'warn', iconName: 'alert' },
  ambiguous: { label: 'Ambiguous', tone: 'warn', iconName: 'alert' },
}

const STATE_COPY = {
  idle: 'Nothing has been read yet. Start the camera, or read a still image.',
  no_hand: 'No hand in frame. Show one hand, palm or back, filling the guide.',
  too_far: 'The hand is too small in frame. Move closer to the camera.',
  unknown: 'That handshape is outside the twelve this build supports.',
  ambiguous: 'The hand sits between two shapes. Straighten the fingers and try again.',
  recognised: 'Reading committed after three matching frames.',
}

const EMPTY_COPY = {
  [CameraState.IDLE]: {
    title: 'Camera is off',
    body: 'Start the camera to read a hand, or open a still image. Nothing is recorded until you do.',
  },
  [CameraState.DENIED]: {
    title: 'Camera permission is blocked',
    body: 'Allow camera access for this page in your browser settings, then press Start camera. Reading a still image works without it.',
  },
  [CameraState.UNAVAILABLE]: {
    title: 'No camera is available',
    body: 'This device or browser exposes no camera. Use Read an image — the same engine runs on the upload.',
  },
}

function button(label, iconName, { primary = false, small = false, quiet = false } = {}) {
  const classes = ['btn']
  if (primary) classes.push('btn--primary')
  if (small) classes.push('btn--small')
  if (quiet) classes.push('btn--quiet')
  return el('button', { class: classes.join(' '), type: 'button' }, icon(iconName, { size: 16 }), label)
}

export function ReadView({ store }) {
  const state = createTranscript()
  const camera = new CameraController(el('video', { muted: true, playsInline: true, autoplay: true, class: 'stage__video' }))
  let disposed = false
  let timer = null
  let inFlight = false
  let mode = 'camera'
  let lastFrame = { width: 0, height: 0 }
  let imageUrl = null

  // ---------------------------------------------------------------- markup

  const video = camera.video
  const overlay = el('canvas', { class: 'stage__overlay', 'aria-hidden': 'true' })
  const image = el('img', { class: 'stage__image', alt: 'Uploaded still image', hidden: true })
  const emptyTitle = el('strong', {})
  const emptyBody = el('span', { class: 'small' })
  const empty = el('div', { class: 'stage__empty' }, icon('cameraOff', { size: 28 }), emptyTitle, emptyBody)
  const badge = el('div', { class: 'stage__badge', dataset: { tone: 'plain' } })
  const meta = el('div', { class: 'stage__meta' }, 'no frame')
  const frame = el('div', { class: 'stage__frame', dataset: { live: 'false' } }, empty, image, video, overlay, badge, meta)

  const startBtn = button('Start camera', 'play', { primary: true })
  const pauseBtn = button('Pause', 'pause')
  const stopBtn = button('Stop', 'stop')
  const fileInput = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/bmp',
    class: 'sr-only',
    id: 'image-input',
  })
  const imageBtn = el('label', { class: 'btn', for: 'image-input' }, icon('download', { size: 16 }), 'Read an image')

  const tokenEl = el('div', { class: 'reading__token', dataset: { empty: 'true' } })
  const labelEl = el('div', { class: 'reading__label' }, 'Waiting for a reading')
  const msgEl = el('p', { class: 'reading__msg' }, STATE_COPY.idle)
  const cameraChip = el('span', { class: 'chip', dataset: { tone: 'plain' } })
  const resultChip = el('span', { class: 'chip', dataset: { tone: 'plain' } })
  const meterFill = el('span')
  const scoreEl = el('dd', {}, '—')
  const marginEl = el('dd', {}, '—')
  const detectEl = el('dd', {}, '—')
  const totalEl = el('dd', {}, '—')
  const handsEl = el('dd', {}, '—')
  const altsEl = el('div', { class: 'alts' })

  const textarea = el('textarea', {
    class: 'transcript__area',
    'aria-label': 'Transcript',
    placeholder: 'Recognised shapes appear here. Edit freely.',
    spellcheck: false,
  })
  textarea.value = store.transcript

  const sessionDot = el('strong', {}, 'No session')
  const sessionHint = el('span', {}, 'Commits stay in this tab until you start one.')
  const sessionBtn = el('button', { class: 'btn btn--small', type: 'button' }, 'Start session')
  const exportBtn = el('button', { class: 'btn btn--small', type: 'button', disabled: true }, icon('download', { size: 14 }), 'Export .txt')

  const liveRegion = el('p', { class: 'sr-only', 'aria-live': 'polite' })

  const stage = el(
    'section',
    { class: 'panel stage', 'aria-label': 'Camera and image input' },
    el('div', { class: 'panel__head' }, el('span', { class: 'panel__title' }, 'Input'), el('span', { class: 'panel__hint' }, 'one hand · one frame')),
    frame,
    el(
      'div',
      { class: 'stage__controls' },
      startBtn,
      pauseBtn,
      stopBtn,
      el('span', { class: 'stage__spacer' }),
      imageBtn,
      fileInput,
    ),
  )

  const reading = el(
    'section',
    { class: 'panel reading', 'aria-label': 'Current reading' },
    el('p', { class: 'panel__title' }, 'Reading'),
    el('div', { class: 'reading__state chips' }, cameraChip, resultChip),
    tokenEl,
    labelEl,
    msgEl,
    el(
      'dl',
      { class: 'meters' },
      el('div', {}, el('dt', {}, 'rule score'), scoreEl),
      el('div', {}, el('dt', {}, 'margin'), marginEl),
      el('div', {}, el('dt', {}, 'hands'), handsEl),
      el('div', {}, el('dt', {}, 'detect'), detectEl),
      el('div', {}, el('dt', {}, 'total'), totalEl),
      el('div', {}, el('dt', {}, 'gate'), el('dd', {}, '0.85 / 0.06')),
    ),
    el('div', { class: 'meterbar', role: 'presentation' }, meterFill),
    altsEl,
  )

  const transcript = el(
    'section',
    { class: 'panel transcript', 'aria-label': 'Transcript' },
    el('p', { class: 'panel__title' }, 'Transcript'),
    textarea,
    el(
      'div',
      { class: 'transcript__row' },
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit(backspace) }, icon('undo', { size: 14 }), 'Undo word'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit((text) => `${text.trimEnd()} `) }, 'Space'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: () => edit(() => '') }, 'Clear'),
      el('button', { class: 'btn btn--small', type: 'button', onclick: copy }, icon('copy', { size: 14 }), 'Copy'),
    ),
    el('div', { class: 'sessionbar' }, sessionDot, sessionHint, el('div', { class: 'sessionbar__actions' }, sessionBtn, exportBtn)),
  )

  const element = el(
    'div',
    {},
    el(
      'header',
      { class: 'page__head' },
      el('p', { class: 'eyebrow' }, 'Read'),
      el('h1', {}, 'Read a hand into text.'),
      el(
        'p',
        { class: 'lede' },
        'Twelve static handshapes, one hand, one frame at a time. SignSync names what it measured and refuses the rest — the method page states exactly what was verified.',
      ),
    ),
    el('div', { class: 'read' }, stage, el('div', {}, reading, transcript)),
    el(
      'div',
      { class: 'note' },
      icon('info', { size: 16 }),
      el('span', {}, 'A reading is a measurement, not a translation. Motion, two-handed signs and grammar are outside this engine.'),
    ),
    liveRegion,
  )

  // ---------------------------------------------------------------- helpers

  function applyStatus(node, status) {
    node.replaceChildren(icon(status.iconName, { size: 14 }), el('span', { text: status.label }))
    node.dataset.tone = status.tone
  }

  function setCameraStatus() {
    const status = CAMERA_STATUS[camera.state] || CAMERA_STATUS[CameraState.IDLE]
    applyStatus(cameraChip, status)
    badge.replaceChildren(icon(status.iconName, { size: 13 }), el('span', { text: status.label }))
    badge.dataset.tone = camera.state === CameraState.LIVE ? 'live' : status.tone === 'error' ? 'error' : 'plain'
    frame.dataset.live = camera.state === CameraState.LIVE ? 'true' : 'false'

    const copy = EMPTY_COPY[camera.state]
    if (copy) {
      emptyTitle.textContent = copy.title
      emptyBody.textContent = copy.body
    }
    empty.hidden = camera.state === CameraState.LIVE || (mode === 'image' && Boolean(imageUrl))
  }

  function setButtons() {
    const live = camera.state === CameraState.LIVE
    const paused = camera.state === CameraState.PAUSED
    startBtn.disabled = live || paused || camera.state === CameraState.REQUESTING
    pauseBtn.disabled = !(live || paused)
    pauseBtn.replaceChildren(icon(paused ? 'play' : 'pause', { size: 16 }), paused ? 'Resume' : 'Pause')
    stopBtn.disabled = !(live || paused || camera.state === CameraState.REQUESTING)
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

    // Bones in electric blue, joints white with a blue rim: legible over a bright
    // wall and over a dark sleeve alike.
    ctx.lineWidth = 2.2
    ctx.strokeStyle = 'rgba(40, 88, 199, 0.9)'
    ctx.beginPath()
    for (const [from, to] of HAND_CONNECTIONS) {
      const [x1, y1] = point(landmarks[from])
      const [x2, y2] = point(landmarks[to])
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
    }
    ctx.stroke()

    for (const landmark of landmarks) {
      const [x, y] = point(landmark)
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = '#2858c7'
      ctx.stroke()
    }
  }

  function setReading(payload) {
    const reading = payload.reading
    const stateName = payload.state
    const handSeen = (payload.hand?.handsVisible || 0) > 0

    tokenEl.dataset.empty = reading && reading.shape ? 'false' : 'true'
    tokenEl.textContent = reading && reading.shape ? reading.shape.token || '␣' : ''
    labelEl.textContent = reading && reading.shape ? reading.shape.label : 'No supported shape'
    msgEl.textContent = payload.message || STATE_COPY[stateName] || ''

    let status = RESULT_STATUS[stateName] || RESULT_STATUS.no_hand
    if (stateName === 'no_hand' && handSeen) status = { label: 'Hand detected', tone: 'warn', iconName: 'hand' }
    applyStatus(resultChip, status)

    scoreEl.textContent = reading ? reading.score.toFixed(3) : '—'
    marginEl.textContent = reading ? reading.margin.toFixed(3) : '—'
    detectEl.textContent = formatMs(payload.timing?.detectMs)
    totalEl.textContent = formatMs(payload.timing?.totalMs)
    handsEl.textContent = String(payload.hand?.handsVisible ?? 0)
    meterFill.style.width = reading ? `${Math.round(reading.score * 100)}%` : '0%'

    altsEl.replaceChildren(
      ...(reading?.alternatives || []).map((item, index) =>
        el('span', { class: 'alt', dataset: { first: index === 0 ? 'true' : 'false' } },
          `${item.id} ${item.score.toFixed(2)}`),
      ),
    )

    if (reading && reading.shape) liveRegion.textContent = `Read ${reading.shape.label}`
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
          lastFrame = { width: camera.video.videoWidth, height: camera.video.videoHeight }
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
    setCameraStatus()
    setButtons()
    if (camera.state === CameraState.DENIED) {
      msgEl.textContent = 'Camera permission was denied. Allow it, or read an image instead.'
      liveRegion.textContent = 'Camera permission denied'
    }
    if (camera.state === CameraState.UNAVAILABLE) {
      msgEl.textContent = 'No camera is exposed by this browser. Reading an image works the same way.'
      liveRegion.textContent = 'No camera available'
    }
    if (camera.state === CameraState.LIVE) liveRegion.textContent = 'Camera active'
  })

  startBtn.addEventListener('click', async () => {
    mode = 'camera'
    image.hidden = true
    imageUrl = null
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
    meta.textContent = 'no frame'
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
    badge.replaceChildren(icon('download', { size: 13 }), el('span', { text: 'Still image' }))
    badge.dataset.tone = 'plain'

    try {
      await new Promise((resolve) => {
        if (image.complete) resolve()
        else image.addEventListener('load', resolve, { once: true })
      })
      lastFrame = { width: image.naturalWidth, height: image.naturalHeight }
      const payload = await api.recognizeBlob(file)
      if (!disposed) handle(payload)
    } catch (error) {
      toast(error.message || 'That image could not be read.', 'error')
    } finally {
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
      sessionHint.textContent = 'Commits stay in this tab until you start one.'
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

  setCameraStatus()
  setButtons()
  applyStatus(resultChip, { label: 'No reading yet', tone: 'plain', iconName: 'info' })
  resize()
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
    },
  }
}
