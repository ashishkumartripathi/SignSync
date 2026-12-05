/**
 * Real-browser evidence for the Bench candidate.
 *
 * Requires: npm install --no-save playwright-core  (uses the installed Edge)
 * Run from frontend/:  node scripts/qa-evidence.mjs
 *
 * Writes screenshots to ../docs/redesign/shots/qa and prints a JSON summary.
 * The camera is Chromium's synthetic test device, not a physical webcam; the
 * script labels it as such so no screenshot is mistaken for a human test.
 */
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(here, '../../docs/redesign/shots/qa')
const BASE = process.env.BASE ?? 'http://127.0.0.1:8100'
const EDGE = process.env.EDGE ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--no-sandbox',
  ],
})

const report = { base: BASE, browser: 'Edge (Playwright, headless)', routes: [], consoleErrors: [], failedRequests: [], redirects: {}, zoom: {}, camera: {}, overflow: [] }

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['camera'],
  deviceScaleFactor: 1,
})

context.on('page', (page) => {
  page.on('console', (msg) => {
    if (msg.type() === 'error') report.consoleErrors.push({ url: page.url(), text: msg.text() })
  })
  page.on('pageerror', (err) => report.consoleErrors.push({ url: page.url(), text: String(err) }))
  page.on('requestfailed', (req) => {
    report.failedRequests.push({ url: req.url(), reason: req.failure()?.errorText ?? 'unknown' })
  })
})

const page = await context.newPage()

const overflow = async () =>
  page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }))

const shot = async (name) => {
  const file = path.join(outDir, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  return path.relative(path.resolve(here, '../..'), file).replaceAll('\\', '/')
}

/* ---------------------------------------------------------------- routes */

const routes = [
  ['overview', '/'],
  ['workspace-idle', '/workspace'],
  ['reference', '/reference'],
  ['guide', '/guide'],
  ['engine', '/engine'],
  ['lab', '/lab'],
]

for (const [name, route] of routes) {
  await page.goto(BASE + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const box = await overflow()
  if (box.overflowing) report.overflow.push({ viewport: '1440x900', route, ...box })
  const image = await shot(`desktop-${name}`)
  report.routes.push({ route, status: 'ok', screenshot: image })
}

/* ---------------------------------------------------------------- camera */

await page.goto(BASE + '/workspace', { waitUntil: 'networkidle' })
const headerIdle = await page.locator('.pane-head').nth(1).innerText()
await page.getByRole('button', { name: /start camera/i }).click()
await page.waitForTimeout(1500)
const headerLive = await page.locator('.pane-head').nth(1).innerText()
const liveShot = await shot('desktop-workspace-live-synthetic-device')

await page.getByRole('button', { name: /pause frames/i }).click()
await page.waitForTimeout(300)
const headerPaused = await page.locator('.pane-head').nth(1).innerText()

await page.getByRole('button', { name: /resume frames/i }).click()
await page.waitForTimeout(300)
const headerResumed = await page.locator('.pane-head').nth(1).innerText()

await page.getByRole('button', { name: /stop camera/i }).click()
await page.waitForTimeout(400)
const headerStopped = await page.locator('.pane-head').nth(1).innerText()

report.camera = {
  device: 'Chromium synthetic test device (not a physical webcam)',
  idle: headerIdle,
  live: headerLive,
  paused: headerPaused,
  resumed: headerResumed,
  stopped: headerStopped,
  screenshot: liveShot,
}

/* ---------------------------------------------------------------- redirects */

await page.goto(BASE + '/app', { waitUntil: 'networkidle' })
report.redirects['/app'] = new URL(page.url()).pathname
await page.goto(BASE + '/dataset', { waitUntil: 'networkidle' })
report.redirects['/dataset'] = new URL(page.url()).pathname

/* ---------------------------------------------------------------- mobile */

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  permissions: ['camera'],
})
const mobilePage = await mobile.newPage()

for (const [name, route] of [['overview', '/'], ['workspace', '/workspace'], ['reference', '/reference']]) {
  await mobilePage.goto(BASE + route, { waitUntil: 'networkidle' })
  await mobilePage.waitForTimeout(300)
  const box = await mobilePage.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }))
  if (box.overflowing) report.overflow.push({ viewport: '390x844', route, ...box })
  const file = path.join(outDir, `mobile-${name}.png`)
  await mobilePage.screenshot({ path: file })
  report.routes.push({ route: `mobile ${route}`, status: 'ok', screenshot: path.relative(path.resolve(here, '../..'), file).replaceAll('\\', '/') })
}

/* ---------------------------------------------------------------- tablet + zoom */

const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 }, permissions: ['camera'] })
const tabletPage = await tablet.newPage()
await tabletPage.goto(BASE + '/workspace', { waitUntil: 'networkidle' })
const tabletBox = await tabletPage.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
  overflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
}))
if (tabletBox.overflowing) report.overflow.push({ viewport: '768x1024', route: '/workspace', ...tabletBox })
await tabletPage.screenshot({ path: path.join(outDir, 'tablet-workspace.png') })

/* 200% zoom is emulated as half the CSS viewport at 2x scale. */
const zoom = await browser.newContext({ viewport: { width: 720, height: 450 }, deviceScaleFactor: 2, permissions: ['camera'] })
const zoomPage = await zoom.newPage()
for (const route of ['/', '/workspace', '/reference']) {
  await zoomPage.goto(BASE + route, { waitUntil: 'networkidle' })
  const box = await zoomPage.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }))
  report.zoom[route] = { ...box, note: '720x450 CSS px at DPR 2 ≈ 200% zoom' }
  if (box.overflowing) report.overflow.push({ viewport: '720x450@2x (200% zoom)', route, ...box })
}
await zoomPage.goto(BASE + '/', { waitUntil: 'networkidle' })
await zoomPage.screenshot({ path: path.join(outDir, 'zoom-200-overview.png') })

await browser.close()

report.summary = {
  routes: report.routes.length,
  consoleErrors: report.consoleErrors.length,
  failedRequests: report.failedRequests.length,
  overflowIssues: report.overflow.length,
}
console.log(JSON.stringify(report, null, 2))
