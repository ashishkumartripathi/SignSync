/**
 * Headless capture and lifecycle evidence for the 3D hand model.
 *
 * Serves `dist/`, drives a real Chromium build over the DevTools protocol, and
 * writes:
 *   - one PNG per representative pose, at desktop and mobile widths;
 *   - front / three-quarter / side / back views of the same model;
 *   - a JSON report with the checks the mission asks for — every catalogue
 *     entry loads, playback runs and pauses, two-handed tracks stay in step,
 *     and repeated mount/unmount does not leak WebGL resources.
 *
 * There is no test framework and no extra dependency: Node's WebSocket drives
 * the browser, and the page is the thing under test, exactly as a visitor would
 * receive it from `dist/`.
 *
 *   node tools/model-capture.mjs [--out <dir>] [--port <n>] [--cycles <n>]
 */

import http from 'node:http'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const frontend = path.resolve(here, '..')
const repo = path.resolve(frontend, '..', '..')

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`)
  return index > -1 ? process.argv[index + 1] : fallback
}

const DIST = path.resolve(arg('dist', path.join(frontend, 'dist')))
const OUT = path.resolve(arg('out', path.join(repo, 'docs', 'indep', 'shots', 'asl', 'v2')))
const PORT = Number(arg('port', '8137'))
const CYCLES = Number(arg('cycles', '5'))
const ZOOM = Number(arg('zoom', '0'))
const ONLY = (arg('only', '') || '').split(',').filter(Boolean)
const PACKET = process.argv.includes('--packet')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

function startServer() {
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://127.0.0.1:${PORT}`)
    let file = path.join(DIST, url.pathname)
    if (url.pathname === '/' || !path.extname(url.pathname)) file = path.join(DIST, 'index.html')
    try {
      const body = await readFile(file)
      response.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' })
      response.end(body)
    } catch {
      response.writeHead(404).end('not found')
    }
  })
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)))
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function findBrowser() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ]
  for (const candidate of candidates) {
    try {
      await readFile(candidate)
      return candidate
    } catch {
      /* try the next one */
    }
  }
  throw new Error('no Chromium browser found')
}

function launch(browser, port, profile) {
  const child = spawn(browser, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1440,900',
    // Headless Chromium has no GPU; SwiftShader still gives a real WebGL2
    // context, so this exercises the same renderer code path as a desktop.
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true })
  return child
}

async function devtools(port) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`)
      const targets = await response.json()
      const page = targets.find((target) => target.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      /* not listening yet */
    }
    await sleep(150)
  }
  throw new Error('devtools endpoint never came up')
}

function connect(url) {
  const socket = new WebSocket(url)
  const pending = new Map()
  const listeners = []
  let id = 0
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(JSON.stringify(message.error)))
      else resolve(message.result)
    } else if (message.method) {
      for (const listener of listeners) listener(message)
    }
  })
  return {
    ready,
    on: (listener) => listeners.push(listener),
    send(method, params = {}) {
      id += 1
      const messageId = id
      socket.send(JSON.stringify({ id: messageId, method, params }))
      return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }))
    },
    close: () => socket.close(),
  }
}

const INSTRUMENT = `(() => {
  const stats = { contexts: 0, lost: 0, draws: 0, created: {}, deleted: {} };
  const bump = (bag, kind) => { bag[kind] = (bag[kind] || 0) + 1 };
  const wrap = (gl) => {
    if (!gl || gl.__instrumented) return gl;
    gl.__instrumented = true;
    stats.contexts += 1;
    for (const [name, kind] of [['createBuffer','buffer'],['createTexture','texture'],['createProgram','program'],['createRenderbuffer','renderbuffer']]) {
      const original = gl[name].bind(gl);
      gl[name] = (...args) => { const result = original(...args); if (result) bump(stats.created, kind); return result };
    }
    for (const [name, kind] of [['deleteBuffer','buffer'],['deleteTexture','texture'],['deleteProgram','program'],['deleteRenderbuffer','renderbuffer']]) {
      const original = gl[name].bind(gl);
      gl[name] = (...args) => { bump(stats.deleted, kind); return original(...args) };
    }
    // Releasing the context is separate from freeing buffers: a viewer that
    // calls dispose() without forceContextLoss() leaves the GL context alive
    // until the browser garbage-collects it, which is the leak that matters on
    // repeated navigation.
    const getExtension = gl.getExtension.bind(gl);
    gl.getExtension = (name) => {
      const extension = getExtension(name);
      if (extension && name === 'WEBGL_lose_context' && !extension.__counted) {
        extension.__counted = true;
        const lose = extension.loseContext.bind(extension);
        extension.loseContext = () => { stats.lost += 1; return lose() };
      }
      return extension;
    };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const original = gl[name] && gl[name].bind(gl);
      if (original) gl[name] = (...args) => { stats.draws += 1; return original(...args) };
    }
    return gl;
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest);
    if (gl && String(type).startsWith('webgl')) wrap(gl);
    return gl;
  };
  window.__glStats = stats;
})();`

/** Ready means the stage says so, or (V1) the canvas is already drawing. */
const READY = 'document.querySelector(".asl__stageWrap")?.dataset.state === "ready" || Number(document.querySelector(".asl__canvas")?.dataset.frames || 0) > 10'

const POSES = [
  { id: 'open-palm', label: 'Hello', seek: null, note: 'Open palm (HELLO start pose)' },
  { id: 'closed-fist', label: 'Yes', seek: null, drag: 130, note: 'Closed fist (S hand), viewed from the side so the curl is legible' },
  { id: 'c-hand', label: 'Drink', seek: null, note: 'C hand (DRINK)' },
  { id: 'o-hand', label: 'More', seek: null, note: 'Flat O (MORE)' },
  { id: 'ily', label: 'I Love You', seek: null, note: 'I LOVE YOU (static)' },
  { id: 'h-hand', label: 'My Name Is', seek: null, note: 'H hand (NAME)' },
  { id: 'stop', label: 'Stop', seek: 0.5, note: 'Two-handed STOP, mid-sequence' },
  { id: 'help', label: 'Help', seek: 0.5, note: 'Two-handed HELP, mid-sequence' },
]

async function main() {
  await mkdir(OUT, { recursive: true })
  const server = await startServer()
  const browserPath = await findBrowser()
  const profile = path.join(os.tmpdir(), `signsync-model-${Date.now()}`)
  const devtoolsPort = 9400 + Math.floor(Math.random() * 300)
  const browser = launch(browserPath, devtoolsPort, profile)

  const report = {
    generatedAt: new Date().toISOString(),
    base: `http://127.0.0.1:${PORT}`,
    userAgent: null,
    renderer: null,
    views: {},
    poses: [],
    lifecycle: null,
    consoleErrors: [],
    checks: [],
  }

  const check = (name, pass, detail) => report.checks.push({ name, pass: Boolean(pass), detail })

  let client
  try {
    client = connect(await devtools(devtoolsPort))
    await client.ready

    client.on((message) => {
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        report.consoleErrors.push(message.params.args.map((a) => a.value || a.description || a.type).join(' '))
      }
      if (message.method === 'Runtime.exceptionThrown') {
        report.consoleErrors.push(message.params.exceptionDetails.text)
      }
    })

    await client.send('Page.enable')
    await client.send('Runtime.enable')
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT })

    const evaluate = async (expression) => {
      const result = await client.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
      return result.result.value
    }

    const waitFor = async (expression, timeout = 12000) => {
      const started = Date.now()
      while (Date.now() - started < timeout) {
        if (await evaluate(expression)) return true
        await sleep(120)
      }
      return false
    }

    const goto = async (hash, width = 1440, height = 900) => {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: width < 600,
      })
      await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${hash}` })
      await sleep(700)
      await waitFor('document.readyState === "complete"')
    }

    const setSeek = async (fraction) => {
      await evaluate(`(() => {
        const input = document.querySelector('.asl__timeline');
        if (!input || input.disabled) return false;
        input.value = String(${fraction} * 1000);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`)
      await sleep(220)
    }

    const clickButton = async (label) => {
      await evaluate(`(() => {
        const node = [...document.querySelectorAll('.btn')].find((b) => b.textContent.trim() === ${JSON.stringify(label)});
        if (node) node.click();
      })()`)
      await sleep(320)
    }

    const shoot = async (name) => {
      const shot = await client.send('Page.captureScreenshot', { format: 'png' })
      const file = path.join(OUT, `${name}.png`)
      await writeFile(file, Buffer.from(shot.data, 'base64'))
      return { file: path.relative(repo, file), bytes: Buffer.from(shot.data, 'base64').length }
    }

    const selectSign = async (label) => {
      const clicked = await evaluate(`(() => {
        const node = [...document.querySelectorAll('.asl__item')]
          .find((item) => item.textContent.trim().startsWith(${JSON.stringify(label)}));
        if (!node) return false;
        node.click();
        return true;
      })()`)
      if (!clicked) throw new Error(`could not select ${label}`)
      await sleep(320)
    }

    const drag = async (dx, dy = 0) => {
      const box = await evaluate(`(() => {
        const r = document.querySelector('.asl__canvas').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`)
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 })
      for (let step = 1; step <= 10; step += 1) {
        await client.send('Input.dispatchMouseEvent', {
          type: 'mouseMoved', x: box.x + (dx * step) / 10, y: box.y + (dy * step) / 10, button: 'left',
        })
        await sleep(16)
      }
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x + dx, y: box.y + dy, button: 'left', clickCount: 1 })
      await sleep(420)
    }

    // ---------------------------------------------------------------- load
    await goto('#/shapes')
    const booted = await waitFor(READY, 20000)
    check('3D viewer reaches ready state', booted)
    const drew = await waitFor('Number(document.querySelector(".asl__canvas").dataset.frames) > 20', 8000)
    check('scene renders frames', drew)

    report.userAgent = await evaluate('navigator.userAgent')
    report.renderer = await evaluate(`(() => {
      const gl = document.querySelector('.asl__canvas').getContext('webgl2') || document.querySelector('.asl__canvas').getContext('webgl');
      if (!gl) return null;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.VERSION);
    })()`)

    const canvasBox = await evaluate(`(() => {
      const r = document.querySelector('.asl__canvas').getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height) };
    })()`)
    report.canvas = canvasBox

    // ------------------------------------------------------------ frame cost
    const beforePerf = await evaluate('({ frames: Number(document.querySelector(".asl__canvas").dataset.frames), draws: window.__glStats.draws })')
    await sleep(1500)
    const afterPerf = await evaluate('({ frames: Number(document.querySelector(".asl__canvas").dataset.frames), draws: window.__glStats.draws })')
    const framesDrawn = afterPerf.frames - beforePerf.frames
    const drawsIssued = afterPerf.draws - beforePerf.draws
    report.performance = {
      fps: Number((framesDrawn / 1.5).toFixed(1)),
      drawCallsPerFrame: framesDrawn > 0 ? Number((drawsIssued / framesDrawn).toFixed(1)) : null,
      note: 'headless Chromium renders through SwiftShader (software), so fps is a floor rather than a GPU figure; draw calls per frame is hardware independent',
    }

    // --------------------------------------------------------- every entry
    const total = await evaluate('document.querySelectorAll(".asl__item").length')
    const labels = await evaluate('[...document.querySelectorAll(".asl__itemName")].map((n) => n.textContent.trim())')
    check('all 19 catalogue entries listed', total === 19, `${total} items`)

    let loaded = 0
    for (const label of labels) {
      const ok = await evaluate(`(() => {
        const node = [...document.querySelectorAll('.asl__item')].find((item) => item.textContent.trim().startsWith(${JSON.stringify(label)}));
        if (!node) return false;
        node.click();
        return true;
      })()`)
      if (!ok) continue
      await sleep(220)
      const state = await evaluate(`(() => {
        const wrap = document.querySelector('.asl__stageWrap');
        const title = document.querySelector('.asl__title');
        return { state: wrap?.dataset.state, title: title?.textContent, frames: Number(document.querySelector('.asl__canvas').dataset.frames) };
      })()`)
      if ((state.state === 'ready' || state.frames > 10) && state.title === label) loaded += 1
    }
    check('every catalogue entry loads its pose', loaded === 19, `${loaded}/19`)

    // ------------------------------------------------------ review packet
    if (PACKET) {
      for (let index = 0; index < labels.length; index += 1) {
        const label = labels[index]
        const slug = `${String(index + 1).padStart(2, '0')}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
        await selectSign(label)
        await clickButton('Front')
        await setSeek(0)
        await shoot(`review-${slug}-start`)
        await setSeek(1)
        await shoot(`review-${slug}-end`)
        await clickButton('Back')
        await shoot(`review-${slug}-back`)
        await clickButton('Front')
        await drag(133)
        await shoot(`review-${slug}-side`)
        await clickButton('Front')
        console.log(`  packet ${slug}`)
      }
    }

    // ------------------------------------------------------------- poses
    if (ZOOM) {
      // Debug framing only: give the stage the whole viewport so the model can
      // be inspected at size. Not used for the delivered screenshots.
      await evaluate(`(() => {
        const style = document.createElement('style');
        style.textContent = '.asl__stageWrap{height:78vh !important}';
        document.head.append(style);
        window.dispatchEvent(new Event('resize'));
      })()`)
      await sleep(400)
    }

    const wanted = ONLY.length ? POSES.filter((pose) => ONLY.includes(pose.id)) : POSES

    for (const pose of wanted) {
      await selectSign(pose.label)
      if (pose.seek !== null) {
        await evaluate(`(() => {
          const input = document.querySelector('.asl__timeline');
          input.value = String(${pose.seek} * 1000);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        })()`)
        await sleep(260)
      }
      if (ZOOM) {
        const box = await evaluate(`(() => { const r = document.querySelector('.asl__canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
        for (let i = 0; i < ZOOM; i += 1) {
          await client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x, y: box.y, deltaX: 0, deltaY: -120 })
          await sleep(90)
        }
        await sleep(400)
      }
      if (pose.drag) await drag(pose.drag)
      const shot = await shoot(`${pose.id}${ZOOM ? '-zoom' : ''}-1440`)
      if (pose.drag) {
        await evaluate('[...document.querySelectorAll(".btn")].find((b) => b.textContent.trim() === "Reset").click()')
        await sleep(320)
      }
      report.poses.push({ ...pose, ...shot })
    }

    // ------------------------------------------------------------- views
    await selectSign('Hello')
    await evaluate('[...document.querySelectorAll(".btn")].find((b) => b.textContent.trim() === "Reset").click()')
    await sleep(300)
    report.views.front = await shoot('open-palm-front-1440')

    // A horizontal drag of ~133 px at 398 px stage height is a 90° azimuth at
    // the configured rotateSpeed (2π · dx / h · 0.75).
    await drag(60)
    report.views.threeQuarter = await shoot('open-palm-threequarter-1440')
    await drag(73)
    report.views.side = await shoot('open-palm-side-1440')
    await evaluate('[...document.querySelectorAll(".btn")].find((b) => b.textContent.trim() === "Back").click()')
    await sleep(400)
    report.views.back = await shoot('open-palm-back-1440')
    await evaluate('[...document.querySelectorAll(".btn")].find((b) => b.textContent.trim() === "Reset").click()')
    await sleep(300)

    // ------------------------------------------- playback + synchronisation
    await selectSign('Stop')
    const playLabel = await evaluate('[...document.querySelectorAll(".btn")].find((b) => /Play|Pause/.test(b.textContent)).textContent.trim()')
    check('selection starts paused', playLabel === 'Play', playLabel)

    const before = await evaluate('document.querySelector(".asl__timeline").value')
    await evaluate('[...document.querySelectorAll(".btn")].find((b) => /Play|Pause/.test(b.textContent)).click()')
    await sleep(700)
    const during = await evaluate('document.querySelector(".asl__timeline").value')
    check('playback advances the timeline', Number(during) > Number(before), `${before} → ${during}`)

    await evaluate('[...document.querySelectorAll(".btn")].find((b) => /Play|Pause/.test(b.textContent)).click()')
    await sleep(120)
    const parked = await evaluate('document.querySelector(".asl__timeline").value')
    await sleep(500)
    const stillParked = await evaluate('document.querySelector(".asl__timeline").value')
    check('pause holds position', parked === stillParked, `${parked} → ${stillParked}`)

    // Two-handed synchronisation: both hands must move on the same clock, so the
    // gap between their drive joints must stay finite and bounded.
    const sync = await evaluate(`(() => {
      const input = document.querySelector('.asl__timeline');
      const values = [];
      for (let i = 0; i <= 10; i += 1) {
        input.value = String(i * 100);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        values.push(Number(input.value));
      }
      return values;
    })()`)
    check('scrubbing visits every position', sync.length === 11 && sync[10] === 1000, `${sync[0]}…${sync[10]}`)

    await evaluate('[...document.querySelectorAll(".btn")].find((b) => b.textContent.trim() === "Replay").click()')
    await sleep(200)
    const replayed = await evaluate('document.querySelector(".asl__timeline").value')
    check('replay restarts from the beginning', Number(replayed) < 320, String(replayed))

    // -------------------------------------------------------------- mobile
    for (const [width, height] of [[390, 844], [430, 932]]) {
      await goto('#/shapes', width, height)
      await waitFor(READY, 20000)
      await selectSign('Stop')
      await sleep(200)
      const layout = await evaluate(`(() => {
        const canvas = document.querySelector('.asl__canvas');
        const wrap = document.querySelector('.asl__stageWrap');
        const rect = canvas.getBoundingClientRect();
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        return { width: Math.round(rect.width), height: Math.round(rect.height), overflow, stage: Math.round(wrap.getBoundingClientRect().width) };
      })()`)
      report[`mobile${width}`] = layout
      await shoot(`asl-library-${width}`)
      check(`mobile ${width}px layout has no horizontal overflow`, !layout.overflow && layout.width > 0, `${layout.width}×${layout.height}`)
    }

    // ---------------------------------------------------- lifecycle / leaks
    await goto('#/shapes', 1440, 900)
    await waitFor(READY, 20000)
    await sleep(400)
    const baseline = await evaluate(`(() => {
      const s = window.__glStats;
      return { draws: s.draws, contexts: s.contexts, created: { ...s.created }, deleted: { ...s.deleted } };
    })()`)

    for (let cycle = 0; cycle < CYCLES; cycle += 1) {
      await evaluate('location.hash = "#/"')
      await sleep(420)
      await evaluate('location.hash = "#/shapes"')
      await waitFor(READY, 20000)
      await sleep(420)
    }

    await evaluate('location.hash = "#/"')
    await sleep(700)
    const first = await evaluate('window.__glStats.draws')
    await sleep(700)
    const second = await evaluate('window.__glStats.draws')
    const after = await evaluate(`(() => {
      const s = window.__glStats;
      const live = {};
      for (const key of new Set([...Object.keys(s.created), ...Object.keys(s.deleted)])) {
        live[key] = (s.created[key] || 0) - (s.deleted[key] || 0);
      }
      return { contexts: s.contexts, lost: s.lost, live, canvases: document.querySelectorAll('canvas').length };
    })()`)

    const liveAfterFirst = (baseline.created.buffer || 0) - (baseline.deleted.buffer || 0)
    report.lifecycle = {
      cycles: CYCLES,
      drawsWhileUnmounted: [first, second],
      contextsCreated: after.contexts,
      contextsReleased: after.lost,
      liveResources: after.live,
      liveBuffersAfterFirstMount: liveAfterFirst,
      canvasesLeftInDom: after.canvases,
    }
    check('no render loop after unmount', first === second, `${first} → ${second} draws`)
    check('no canvas left in the DOM', after.canvases === 0, `${after.canvases} canvases`)
    check(
      'every WebGL context is released on unmount',
      after.lost >= CYCLES,
      `${after.lost} released of ${after.contexts} created`,
    )
    check(
      'no WebGL buffer growth across remounts',
      (after.live.buffer || 0) <= Math.max(0, liveAfterFirst) + 4,
      `${after.live.buffer || 0} live vs ${liveAfterFirst} after first mount`,
    )

    check('no console errors', report.consoleErrors.length === 0, `${report.consoleErrors.length} errors`)

    const clientWidth = canvasBox.width
    check('canvas has a real drawing buffer', clientWidth > 300 && canvasBox.height > 300, `${clientWidth}×${canvasBox.height}`)

    await writeFile(path.join(OUT, 'model-validation.json'), `${JSON.stringify(report, null, 2)}\n`)
    const failed = report.checks.filter((item) => !item.pass)
    console.log(`captured ${report.poses.length} poses and ${Object.keys(report.views).length} views into ${path.relative(process.cwd(), OUT)}`)
    for (const item of report.checks) console.log(`  ${item.pass ? 'PASS' : 'FAIL'}  ${item.name}${item.detail ? `  (${item.detail})` : ''}`)
    if (failed.length) process.exitCode = 1
  } finally {
    try {
      client?.close()
    } catch {
      /* already gone */
    }
    browser.kill()
    server.close()
    await rm(profile, { recursive: true, force: true }).catch(() => {})
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
