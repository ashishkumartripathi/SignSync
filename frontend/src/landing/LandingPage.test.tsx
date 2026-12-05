import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import LandingPage from './LandingPage'

const TWELVE_CLASS_IDS = [
  'open_palm',
  'closed_fist',
  'thumbs_up',
  'thumbs_down',
  'ok_sign',
  'peace_sign',
  'pointing_index',
  'three_fingers',
  'four_fingers',
  'i_love_you',
  'call_me',
  'l_sign',
]

describe('SignSync dark editorial LandingPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'health').mockRejectedValue(new Error('offline during unit test'))
    vi.spyOn(api, 'vocabulary').mockRejectedValue(new Error('offline during unit test'))
  })

  it('renders dark editorial hero messaging, honest disclosures, CTAs, and schematic label', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Static handshape recognition · Pre-release/i)).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: /Twelve handshapes,\s*read honestly\./i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Deterministic geometry over 21 landmarks\. Not a trained model\. No human accuracy has been measured\./i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Schematic only — not a live camera capture/i)).toBeInTheDocument()

    const workspaceLinks = screen.getAllByRole('link', { name: /Open the workspace/i })
    expect(workspaceLinks.length).toBeGreaterThanOrEqual(2)
    expect(workspaceLinks[0]).toHaveAttribute('href', '/app')

    const decidesLink = screen.getByRole('link', { name: /How it decides/i })
    expect(decidesLink).toHaveAttribute('href', '#how-it-works')

    const labLinks = screen.getAllByRole('link', { name: /Dataset Studio|Dataset Lab/i })
    expect(labLinks.some((link) => link.getAttribute('href') === '/dataset')).toBe(true)
  })

  it('presents all 12 landmark_core classes honestly without A–Z or validated-sign claims', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    for (const id of TWELVE_CLASS_IDS) {
      expect(screen.getAllByText(new RegExp(`^${id}$`)).length).toBeGreaterThanOrEqual(1)
    }
    expect(screen.getByText(/not twelve linguistically validated ASL or ISL signs/i)).toBeInTheDocument()
    expect(screen.getByText(/3\.85% top-1/i)).toBeInTheDocument()

    const text = container.textContent ?? ''
    expect(text).not.toMatch(/Start spelling/i)
    expect(text).not.toMatch(/J and Z are approximations/i)
  })

  it('supports accessible mobile navigation toggle', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    const toggle = screen.getByRole('button', { name: /Open menu/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggle)
    expect(screen.getByRole('button', { name: /Close menu/i })).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('mobile-nav')).toBeInTheDocument()
  })
})
