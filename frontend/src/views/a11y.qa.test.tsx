import { render } from '@testing-library/react'
import axe from 'axe-core'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
;(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= RO

const mocks = vi.hoisted(() => ({
  health: vi.fn(),
  vocabulary: vi.fn(),
  modelInfo: vi.fn(),
  listDatasets: vi.fn(),
  predictImage: vi.fn(),
  predictFrame: vi.fn(),
  saveDatasetSample: vi.fn(),
  trainDataset: vi.fn(),
}))

vi.mock('../lib/api', () => ({
  api: mocks,
  ApiError: class ApiError extends Error {
    status = 0
    code = 'unknown'
    retryable = false
  },
}))

import Landing from './Landing'
import Workspace from './Workspace'
import Reference from './Reference'
import Guide from './Guide'
import Engine from './Engine'
import Lab from './Lab'

/* ------------------------------------------------------------------ contrast */

const channel = (value: number) => {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

const luminance = (hex: string) => {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export const contrast = (foreground: string, background: string) => {
  const a = luminance(foreground)
  const b = luminance(background)
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
}

const PAPER = '#f3f3ef'
const PANEL = '#ffffff'
const INK = '#111318'
const INK2 = '#4b5058'
const INK3 = '#656b73'
const BLUE = '#1b4dff'
const AMBER = '#9a5b00'
const AMBER_SOFT = '#fdf1dd'
const GREEN = '#1f7a4d'
const RED = '#b3261e'
const RED_SOFT = '#fdf0ef'
const VIEW = '#0d0f13'
const VIEW_TEXT = '#8d939d'

describe('contrast (WCAG 2.1 AA, normal text 4.5:1)', () => {
  const pairs: [string, string, string][] = [
    ['ink on paper', INK, PAPER],
    ['ink on panel', INK, PANEL],
    ['ink-2 on paper', INK2, PAPER],
    ['ink-3 on paper', INK3, PAPER],
    ['ink-3 on panel', INK3, PANEL],
    ['white on blue', '#ffffff', BLUE],
    ['amber on amber-soft', AMBER, AMBER_SOFT],
    ['green on panel', GREEN, PANEL],
    ['red on red-soft', RED, RED_SOFT],
    ['viewfinder text', VIEW_TEXT, VIEW],
  ]

  it.each(pairs)('%s meets AA', (_label, fg, bg) => {
    const ratio = contrast(fg, bg)
    expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  })

  it('records the corrected muted token', () => {
    const before = contrast('#7b818b', PAPER)
    expect(before).toBeLessThan(4.5)
    expect(contrast(INK3, PAPER)).toBeGreaterThan(4.5)
  })
})

/* ------------------------------------------------------------------ axe */

const ROUTES: [string, ReactElement][] = [
  ['overview', <Landing />],
  ['workspace', <Workspace />],
  ['reference', <Reference />],
  ['guide', <Guide />],
  ['engine', <Engine />],
  ['lab', <Lab />],
]

beforeEach(() => {
  vi.clearAllMocks()
  mocks.health.mockResolvedValue({ status: 'ok', model: { id: 'm' }, checks: { registry: 'ok' }, uptimeSeconds: 1, engines: 1 })
  mocks.modelInfo.mockResolvedValue({ model: { id: 'm', trained: false, calibrated: false }, decisionPolicy: { confidenceThreshold: 0.62, marginThreshold: 0.14 } })
  mocks.vocabulary.mockResolvedValue({
    coreCount: 1,
    coreGestures: [{ id: 'open_palm', display: 'HELLO', kind: 'word', handConfiguration: 'Five digits.', limitations: 'Spread.' }],
  })
  mocks.listDatasets.mockResolvedValue({ datasets: [] })
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [], getVideoTracks: () => [] }) },
  })
})

describe('axe (WCAG 2.0 A/AA)', () => {
  it.each(ROUTES)('%s has no serious or critical violations', async (_name, element) => {
    const { container } = render(<MemoryRouter>{element}</MemoryRouter>)
    const results = await axe.run(container, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
      rules: { 'color-contrast': { enabled: false } },
    })
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    if (serious.length) {
      console.log(JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.length, help: v.help })), null, 2))
    }
    expect(serious.map((v) => v.id)).toEqual([])
  })
})
