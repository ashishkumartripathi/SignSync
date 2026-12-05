import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { api } from '../lib/api'

const DESTINATIONS = [
  { to: '/recognise', label: 'Recognise' },
  { to: '/reference', label: 'Reference' },
  { to: '/method', label: 'Method' },
  { to: '/engine', label: 'Engine' },
  { to: '/lab', label: 'Lab' },
]

export function useHealth() {
  const [state, setState] = useState<'checking' | 'up' | 'down'>('checking')
  const [modelId, setModelId] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const read = () => {
      api
        .health()
        .then((health) => {
          if (!alive) return
          setState(health.status === 'ok' ? 'up' : 'down')
          setModelId(health.model?.id ?? null)
        })
        .catch(() => {
          if (alive) setState('down')
        })
    }
    read()
    const timer = window.setInterval(read, 30000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  return { state, modelId }
}

const STATE_COPY = {
  checking: 'checking service',
  up: 'service online',
  down: 'service offline',
} as const

export function Masthead() {
  const [open, setOpen] = useState(false)
  const { state } = useHealth()
  const location = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  return (
    <header className="masthead">
      <div className="page masthead-inner">
        <Link to="/" className="wordmark" aria-label="SignSync home">
          SignSync
        </Link>

        <span className="status-dot" data-state={state} role="status">
          {STATE_COPY[state]}
        </span>

        <button
          type="button"
          className="menu-button"
          aria-expanded={open}
          aria-controls="primary-nav"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="label" style={{ color: 'inherit' }}>
            {open ? 'Close' : 'Menu'}
          </span>
        </button>

        <nav className="nav" id="primary-nav" data-open={open} aria-label="Primary">
          {DESTINATIONS.map((item) => (
            <NavLink key={item.to} to={item.to}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="page footer-grid">
        <div className="stack-2">
          <span className="wordmark">SignSync</span>
          <p className="body-sm" style={{ maxWidth: '42ch' }}>
            Static handshape recognition over 21 MediaPipe landmarks. Twelve classes, one hand, one
            frame. Not a sign-language translator.
          </p>
        </div>

        <div className="stack-2">
          <span className="label">Documents</span>
          <a className="body-sm" href="/docs/AI_MODEL_CARD.md">
            Model card
          </a>
          <a className="body-sm" href="/docs/TESTING_REPORT.md">
            Test report
          </a>
          <a className="body-sm" href="/docs/THIRD_PARTY_NOTICES.md">
            Third-party notices
          </a>
          <a className="body-sm" href="/LICENSE">
            Licence
          </a>
        </div>

        <div className="stack-2">
          <span className="label">Status</span>
          <p className="body-sm">Pre-release. No human accuracy has been measured.</p>
          <p className="body-sm">MIT licensed. Upstream attribution preserved.</p>
        </div>
      </div>
    </footer>
  )
}
