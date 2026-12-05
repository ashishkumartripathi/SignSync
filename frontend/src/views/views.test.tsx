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
    retryable = false
    constructor(status = 0, code = 'unknown', message = '') {
      super(message)
      this.status = status
      this.code = code
    }
  },
}))

import { ApiError } from '../lib/api'
import Landing from './Landing'
import Reference from './Reference'
import Lab from './Lab'
import Workspace from './Workspace'

const at = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.health.mockResolvedValue({ status: 'ok', model: { id: 'signary-landmark-core-v1' }, checks: {}, uptimeSeconds: 1, engines: 1 })
  mocks.modelInfo.mockResolvedValue({ model: { id: 'signary-landmark-core-v1' }, decisionPolicy: { confidenceThreshold: 0.62 } })
  mocks.vocabulary.mockResolvedValue({
    coreCount: 12,
    activeEngine: 'landmark_core',
    coreGestures: [
      { id: 'open_palm', display: 'HELLO', kind: 'word', handConfiguration: 'Five digits extended.', limitations: 'Spread required.' },
      { id: 'l_sign', display: ' ', kind: 'control', handConfiguration: 'Thumb and index perpendicular.', limitations: 'Separator only.' },
    ],
  })
})

describe('overview', () => {
  it('states the scope and the unmeasured claim', async () => {
    at(<Landing />)
    expect(screen.getByRole('heading', { level: 1, name: /twelve handshapes/i })).toBeInTheDocument()
    expect(screen.getAllByText(/0 participants/i).length).toBeGreaterThan(0)
    expect(await screen.findByText('landmark_core')).toBeInTheDocument()
  })
})

describe('reference', () => {
  it('renders classes returned by the API, not a hardcoded list', async () => {
    at(<Reference />)
    expect(await screen.findByText('HELLO')).toBeInTheDocument()
    expect(screen.getByText('open_palm')).toBeInTheDocument()
  })

  it('offers a retry when the vocabulary fails', async () => {
    mocks.vocabulary.mockRejectedValueOnce(new Error('down'))
    at(<Reference />)
    expect(await screen.findByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})

describe('workspace', () => {
  it('offers camera and image input without claiming a reading', () => {
    at(<Workspace />)
    expect(screen.getByRole('button', { name: /start camera/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /transcript/i })).toBeInTheDocument()
    expect(screen.getByText(/no reading/i)).toBeInTheDocument()
  })
})

describe('lab', () => {
  it('reports a disabled capture gate instead of showing a dead form', async () => {
    mocks.listDatasets.mockRejectedValue(new ApiError(403, 'dataset_capture_disabled', 'disabled'))
    at(<Lab />)
    expect(await screen.findByText(/capture is disabled on this server/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /capture sample/i })).not.toBeInTheDocument()
  })

  it('asks for an operator token when the deployment requires one', async () => {
    mocks.listDatasets.mockRejectedValue(new ApiError(401, 'operator_auth_required', 'token'))
    at(<Lab />)
    expect(await screen.findByLabelText(/operator token/i)).toBeInTheDocument()
  })
})
