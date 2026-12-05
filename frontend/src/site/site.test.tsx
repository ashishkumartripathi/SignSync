import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
    constructor(status: number, code: string, message: string) {
      super(message)
      this.status = status
      this.code = code
    }
    get retryable() {
      return false
    }
  },
}))

import { ApiError } from '../lib/api'
import Landing from './Landing'
import Lab from './Lab'
import Recognize from './Recognize'
import Reference from './Reference'

const renderAt = (node: ReactElement) =>
  render(<MemoryRouter initialEntries={['/']}>{node}</MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.health.mockResolvedValue({ status: 'ok' })
  mocks.listDatasets.mockResolvedValue({ datasets: [] })
})

describe('landing', () => {
  it('states the closed vocabulary rather than claiming translation', () => {
    renderAt(<Landing />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Twelve handshapes/i)
    expect(screen.getByText(/Translate sign language/i)).toBeInTheDocument()
    expect(screen.getByText(/0 participants/i)).toBeInTheDocument()
  })
})

describe('reference', () => {
  it('renders plates from the live vocabulary payload', async () => {
    mocks.vocabulary.mockResolvedValue({
      coreGestures: [
        { id: 'open_palm', display: 'HELLO', kind: 'word', limitations: 'Digits must be spread.' },
        { id: 'l_sign', display: ' ', kind: 'control', limitations: 'Word separator.' },
      ],
    })
    renderAt(<Reference />)
    expect(await screen.findByText('HELLO')).toBeInTheDocument()
    expect(screen.getByText(/Digits must be spread/i)).toBeInTheDocument()
  })

  it('surfaces a retry path when the vocabulary cannot be read', async () => {
    mocks.vocabulary.mockRejectedValue(new Error('offline'))
    renderAt(<Reference />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})

describe('lab', () => {
  it('reports the server-side capture gate instead of pretending to collect', async () => {
    mocks.listDatasets.mockRejectedValue(
      new ApiError(403, 'dataset_capture_disabled', 'Dataset collection is disabled.'),
    )
    renderAt(<Lab />)
    expect(await screen.findByText(/Capture is disabled on this server/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /capture sample/i })).toBeDisabled()
  })
})

describe('workspace', () => {
  it('offers camera and image input without claiming a reading', () => {
    renderAt(<Recognize />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Read one hand/i)
    expect(screen.getByRole('button', { name: /start camera/i })).toBeEnabled()
    expect(screen.getByRole('button', { name: /load image/i })).toBeEnabled()
    expect(screen.getByLabelText(/transcript/i)).toBeInTheDocument()
    expect(screen.getByText(/no frame read/i)).toBeInTheDocument()
  })
})
