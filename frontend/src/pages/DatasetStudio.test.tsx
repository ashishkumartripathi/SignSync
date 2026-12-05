import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '../lib/api'
import DatasetStudio from './DatasetStudio'

describe('DatasetStudio operator privacy governance controls', () => {
  beforeEach(() => {
    vi.spyOn(api, 'models').mockResolvedValue({
      schemaVersion: 1,
      active: 'landmark-core-v1',
      activeByEngine: { landmark_core: 'landmark-core-v1' },
      models: [
        {
          id: 'landmark-core-v1',
          version: '1.0',
          modelFamily: 'landmark_core',
          engineType: 'landmark_core',
          displayName: 'Landmark Core Rules',
          status: 'active',
          usable: true,
          validated: true,
          trained: false,
          calibrated: true,
          sha256: {},
          metrics: {},
          notes: '',
        },
      ],
    })
    vi.spyOn(api, 'vocabulary').mockResolvedValue({
      schemaVersion: 1,
      scope: {
        summary: 'Core landmarks',
        isFullLanguageTranslation: false,
        supportsMotion: false,
        supportsGrammar: false,
        supportsFacialExpression: false,
        notes: '',
      },
      counts: { controls: 0, total: 1 },
      engine: 'landmark_core',
      gestures: [
        {
          id: 'open_palm',
          label: 'Open Palm',
          display: 'Open Palm',
          kind: 'word',
          meaning: 'Open palm handshape',
          handConfiguration: 'Extended fingers',
          limitations: '',
          modelSupport: {
            supported: true,
            rawClasses: ['open_palm'],
            trainSamples: null,
            trainSamplesKnown: false,
          },
          tags: ['core'],
        },
      ],
    })
  })

  it('disables capture and privacy mutation actions when backend capture flag is off', async () => {
    vi.spyOn(api, 'listDatasets').mockRejectedValue(
      new ApiError(403, 'dataset_capture_disabled', 'Dataset endpoints are disabled.'),
    )

    render(
      <MemoryRouter>
        <DatasetStudio />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/Dataset capture disabled on server:/i)).toBeInTheDocument()
    })

    expect(screen.getByRole('button', { name: /Inspect consent/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Withdraw & delete subject/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Dry-run retention check/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Verify & inspect audit log/i })).toBeDisabled()
  })

  it('requires explicit confirmation before withdrawing consent and surfaces real auth errors', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'listDatasets').mockResolvedValue({
      datasets: [
        {
          dataset_id: 'local_custom',
          path_exists: true,
          total_samples: 1,
          class_counts: { open_palm: 1 },
          subject_count: 1,
          recent_samples: [
            {
              sample_id: 'open_palm_abc123',
              label: 'open_palm',
              subject_id: 'user_1',
              handedness: 'Right',
              created_at: '2026-06-01T12:00:00Z',
            },
          ],
        },
      ],
    })
    const withdrawSpy = vi
      .spyOn(api, 'withdrawConsent')
      .mockRejectedValue(
        new ApiError(403, 'operator_auth_required', 'Valid operator bearer token is required.'),
      )

    render(
      <MemoryRouter>
        <DatasetStudio />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Withdraw & delete subject/i })).toBeEnabled()
    })

    // First click only opens the confirmation bar; API must NOT be called yet.
    await user.click(screen.getByRole('button', { name: /Withdraw & delete subject/i }))
    expect(withdrawSpy).not.toHaveBeenCalled()
    expect(
      screen.getByText(/Confirm irreversible withdrawal and deletion/i),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Confirm withdrawal & delete/i }))

    await waitFor(() => {
      expect(withdrawSpy).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      /Valid operator bearer token is required\./i,
    )
  })

  it('displays dry-run retention malformed timestamps and audit integrity summary', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'listDatasets').mockResolvedValue({ datasets: [] })
    vi.spyOn(api, 'purgeRetention').mockResolvedValue({
      retention_days: 30,
      cutoff_iso: '2026-05-02T00:00:00Z',
      dry_run: true,
      expired_samples: 2,
      deleted_samples: 0,
      deleted_images: 0,
      datasets_affected: ['local_custom'],
      malformed_timestamp_count: 1,
      malformed_samples: [{ dataset_id: 'local_custom', sample_id: 's_bad', raw_created_at: 'bad' }],
    })
    vi.spyOn(api, 'getAuditEvents').mockResolvedValue({
      chainIntact: true,
      hmacVerified: true,
      hmacMode: 'hmac-sha256',
      activeKeyId: 'abcd1234',
      totalEvents: 5,
      integrityError: null,
      events: [],
    })

    render(
      <MemoryRouter>
        <DatasetStudio />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Dry-run retention check/i })).toBeEnabled()
    })

    await user.click(screen.getByRole('button', { name: /Dry-run retention check/i }))
    await waitFor(() => {
      expect(screen.getByText(/Expired matched: 2/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Malformed timestamps:/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Verify & inspect audit log/i }))
    await waitFor(() => {
      expect(screen.getByText(/Total verified events: 5/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/HMAC auth \(hmac-sha256\): verified/i)).toBeInTheDocument()
  })
})
