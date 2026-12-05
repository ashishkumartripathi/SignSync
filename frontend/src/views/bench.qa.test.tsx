import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
;(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= RO

/**
 * jsdom cannot run WebRTC, so the camera hook is replaced by a controllable
 * contract with the same shape. Presentation and wiring are tested here; the
 * real state machine is exercised in a real browser by scripts/qa-evidence.mjs.
 */
const cam = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const state = { status: 'idle', message: null as string | null }
  return {
    state,
    start: null as unknown as ReturnType<typeof vi.fn>,
    stop: null as unknown as ReturnType<typeof vi.fn>,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get() {
      return state.status
    },
    set(status: string, message: string | null = null) {
      state.status = status
      state.message = message
      listeners.forEach((listener) => listener())
    },
  }
})

cam.start = vi.fn(() => cam.set('active'))
cam.stop = vi.fn(() => cam.set('idle'))

vi.mock('../lib/useCamera', async () => {
  const React = await import('react')
  const useCamera = () => ({
    state: React.useSyncExternalStore(cam.subscribe, cam.get, cam.get),
    message: cam.state.message,
    videoRef: { current: null },
    start: cam.start,
    stop: cam.stop,
  })
  return { useCamera }
})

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
    status: number
    code: string
    retryable = false
    constructor(status = 0, code = 'unknown', message = '') {
      super(message)
      this.status = status
      this.code = code
    }
  },
}))

import { ApiError } from '../lib/api'
import Workspace from './Workspace'
import Lab from './Lab'

const at = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

/** Text of the viewfinder header, which is the state the product claims. */
const viewfinder = () => document.querySelectorAll('.pane-head')[1]?.textContent?.trim() ?? ''

const prediction = (over: Record<string, unknown> = {}) => ({
  status: 'recognized',
  gesture: { id: 'open_palm', label: 'Open Palm', display: 'HELLO', kind: 'word', meaning: 'HELLO' },
  confidence: 0.93,
  margin: 0.7,
  rejection: { reason: null, confidenceAccepted: true },
  alternatives: [],
  hand: { detected: true, count: 1, handedness: 'Right', score: 0.99, bbox: null, tooSmall: false },
  frame: { width: 640, height: 480 },
  timing: { detect: 10, classify: 2, total: 12 },
  source: 'frame',
  model: { id: 'signary-landmark-core-v1', version: '1.0.0' },
  ...over,
})

const upload = (markup: ReactElement) => {
  const view = at(markup)
  const select = view.container.querySelector('#source') as HTMLSelectElement
  fireEvent.change(select, { target: { value: 'image' } })
  const input = view.container.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File(['x'], 'hand.jpg', { type: 'image/jpeg' })] } })
  return view
}

beforeEach(() => {
  vi.clearAllMocks()
  cam.set('idle')
  mocks.health.mockResolvedValue({ status: 'ok', model: { id: 'm' }, checks: {}, uptimeSeconds: 1, engines: 1 })
  mocks.modelInfo.mockResolvedValue({})
  mocks.vocabulary.mockResolvedValue({ coreCount: 12, coreGestures: [] })
  mocks.predictImage.mockResolvedValue(prediction())
  mocks.predictFrame.mockResolvedValue(prediction())
  mocks.listDatasets.mockResolvedValue({ datasets: [] })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('workspace · camera presentation', () => {
  it('does not claim streaming while idle', () => {
    at(<Workspace />)
    expect(viewfinder()).toBe('Viewfinderidle')
    expect(screen.queryByText(/streaming/i)).not.toBeInTheDocument()
  })

  it('reports denied permission', () => {
    cam.set('denied', 'Camera permission was denied. Allow access in the browser and try again.')
    at(<Workspace />)
    expect(viewfinder()).toContain('denied')
    expect(screen.getByText(/permission was denied/i)).toBeInTheDocument()
  })

  it('reports an unavailable camera', () => {
    cam.set('unavailable', 'No camera was found on this device.')
    at(<Workspace />)
    expect(viewfinder()).toContain('unavailable')
  })

  it('walks live → paused → live → idle', async () => {
    at(<Workspace />)
    fireEvent.click(screen.getByRole('button', { name: /start camera/i }))
    await waitFor(() => expect(viewfinder()).toContain('live'))

    fireEvent.click(screen.getByRole('button', { name: /pause frames/i }))
    await waitFor(() => expect(viewfinder()).toContain('paused'))

    fireEvent.click(screen.getByRole('button', { name: /resume frames/i }))
    await waitFor(() => expect(viewfinder()).toContain('live'))

    fireEvent.click(screen.getByRole('button', { name: /stop camera/i }))
    await waitFor(() => expect(viewfinder()).toContain('idle'))
    expect(cam.stop).toHaveBeenCalled()
  })

  it('stops the camera when the component unmounts', async () => {
    const view = at(<Workspace />)
    fireEvent.click(screen.getByRole('button', { name: /start camera/i }))
    await waitFor(() => expect(viewfinder()).toContain('live'))
    view.unmount()
    expect(cam.stop).toHaveBeenCalled()
  })
})

describe('workspace · image mode', () => {
  it('reads an uploaded image and shows the token', async () => {
    upload(<Workspace />)
    await waitFor(() => expect(screen.getAllByText('HELLO').length).toBeGreaterThan(0))
    expect(viewfinder()).toContain('still image')
  })

  it('surfaces an API error on upload', async () => {
    mocks.predictImage.mockRejectedValueOnce(new ApiError(422, 'image_decode_error', 'That file is not a readable image.'))
    upload(<Workspace />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/not a readable image/i)
  })

  it('presents no_hand without inventing a token', async () => {
    mocks.predictImage.mockResolvedValueOnce(prediction({ status: 'no_hand', gesture: null, confidence: 0 }))
    upload(<Workspace />)
    expect(await screen.findByText('no_hand')).toBeInTheDocument()
    expect(screen.getByText('No reading')).toBeInTheDocument()
  })

  it('presents uncertain with its rejection reason', async () => {
    mocks.predictImage.mockResolvedValueOnce(
      prediction({
        status: 'uncertain',
        gesture: null,
        confidence: 0.58,
        rejection: { reason: 'ambiguous_margin', confidenceAccepted: false },
      }),
    )
    upload(<Workspace />)
    expect(await screen.findByText('uncertain')).toBeInTheDocument()
    expect(screen.getAllByText(/margin|close/i).length).toBeGreaterThan(0)
  })
})

describe('workspace · transcript', () => {
  it('edits, spaces, undoes and clears', async () => {
    upload(<Workspace />)
    const box = screen.getByRole('textbox', { name: /transcript/i }) as HTMLTextAreaElement

    fireEvent.change(box, { target: { value: 'HELLO' } })
    expect(box.value).toBe('HELLO')

    fireEvent.click(screen.getByRole('button', { name: /^space$/i }))
    expect(box.value).toBe('HELLO ')

    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }))
    expect(box.value).toBe('HELLO')

    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }))
    expect(box.value).toBe('')
  })
})

describe('lab · consent, gate and training', () => {
  const dataset = { dataset_id: 'ds', total_samples: 4, subject_count: 2, class_counts: {}, recent_samples: [], path_exists: true }

  it('disables capture until consent is given and never calls save', async () => {
    mocks.listDatasets.mockResolvedValue({ datasets: [dataset] })
    act(() => cam.set('active'))
    at(<Lab />)

    const capture = await screen.findByRole('button', { name: /capture sample/i })
    expect(capture).toBeDisabled()

    fireEvent.click(capture)
    expect(mocks.saveDatasetSample).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: /capture sample/i })).toBeEnabled()
    expect(mocks.saveDatasetSample).not.toHaveBeenCalled()
  })

  it('cannot capture without an active camera even with consent', async () => {
    mocks.listDatasets.mockResolvedValue({ datasets: [dataset] })
    at(<Lab />)
    fireEvent.click(await screen.findByRole('checkbox'))
    expect(screen.getByRole('button', { name: /capture sample/i })).toBeDisabled()
  })

  it('trains with the F1 floor and does not auto-promote', async () => {
    mocks.listDatasets.mockResolvedValue({ datasets: [dataset] })
    mocks.trainDataset.mockResolvedValue({ validated: true, auto_promoted: false, metrics: { macro_f1: 0.81 } })
    at(<Lab />)
    fireEvent.click(await screen.findByRole('button', { name: /train/i }))
    await waitFor(() => expect(mocks.trainDataset).toHaveBeenCalled())
    const [id, payload] = mocks.trainDataset.mock.calls[0]
    expect(id).toBe('ds')
    expect(payload).toEqual({ min_test_f1: 0.7, auto_promote: false })
  })
})
