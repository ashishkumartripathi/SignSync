import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { api } from '../lib/api'

/* --------------------------------------------------------------- hand glyph */

type Thumb = 'up' | 'down' | 'tuck' | 'perp' | 'pinch'
type Finger = 'ext' | 'curl' | 'pinch'

interface Anatomy {
  thumb: Thumb
  fingers: [Finger, Finger, Finger, Finger]
  spread?: number
}

const HANDS: Record<string, Anatomy> = {
  open_palm: { thumb: 'up', fingers: ['ext', 'ext', 'ext', 'ext'], spread: 4 },
  closed_fist: { thumb: 'tuck', fingers: ['curl', 'curl', 'curl', 'curl'] },
  thumbs_up: { thumb: 'up', fingers: ['curl', 'curl', 'curl', 'curl'] },
  thumbs_down: { thumb: 'down', fingers: ['curl', 'curl', 'curl', 'curl'] },
  ok_sign: { thumb: 'pinch', fingers: ['pinch', 'ext', 'ext', 'ext'], spread: 2 },
  peace_sign: { thumb: 'tuck', fingers: ['ext', 'ext', 'curl', 'curl'], spread: 4 },
  pointing_index: { thumb: 'tuck', fingers: ['ext', 'curl', 'curl', 'curl'] },
  three_fingers: { thumb: 'tuck', fingers: ['ext', 'ext', 'ext', 'curl'], spread: 2 },
  four_fingers: { thumb: 'tuck', fingers: ['ext', 'ext', 'ext', 'ext'], spread: 2 },
  i_love_you: { thumb: 'up', fingers: ['ext', 'curl', 'curl', 'ext'], spread: 3 },
  call_me: { thumb: 'up', fingers: ['curl', 'curl', 'curl', 'ext'] },
  l_sign: { thumb: 'perp', fingers: ['ext', 'curl', 'curl', 'curl'] },
}

export function HandGlyph({ shape, label }: { shape: string; label?: string }) {
  const a = HANDS[shape] ?? HANDS.open_palm
  const spread = a.spread ?? 0
  const baseY = 56

  return (
    <svg
      className="glyph"
      viewBox="0 0 96 120"
      role="img"
      aria-label={label ? `${label} handshape` : 'handshape diagram'}
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* wrist */}
      <path d="M41 96v12h14V96" strokeWidth={2.4} opacity={0.75} />
      {/* palm */}
      <rect x={34} y={54} width={28} height={44} rx={9} strokeWidth={2.6} />

      {a.fingers.map((state, i) => {
        const x = 40 + i * 7.3
        const dx = (i - 1.5) * spread
        if (state === 'curl') {
          return (
            <g key={i}>
              <path d={`M${x} ${baseY} q0 -7 ${i < 2 ? 3 : -3} -9`} strokeWidth={4} opacity={0.85} />
            </g>
          )
        }
        if (state === 'pinch') {
          return <path key={i} d={`M${x} ${baseY} Q${x - 6} 34 24 42`} strokeWidth={4} />
        }
        return (
          <g key={i}>
            <line x1={x} y1={baseY} x2={x + dx} y2={16} strokeWidth={4.6} />
            <circle cx={x + dx} cy={16} r={2.1} fill="currentColor" stroke="none" />
          </g>
        )
      })}

      {a.thumb === 'up' && <line x1={34} y1={74} x2={19} y2={49} strokeWidth={4.6} />}
      {a.thumb === 'down' && <line x1={40} y1={94} x2={42} y2={112} strokeWidth={4.6} />}
      {a.thumb === 'tuck' && <path d="M34 76 q9 6 16 4" strokeWidth={4.4} />}
      {a.thumb === 'perp' && <line x1={34} y1={72} x2={14} y2={72} strokeWidth={4.6} />}
      {a.thumb === 'pinch' && <path d="M34 72 Q26 56 24 44" strokeWidth={4.4} />}
      {a.thumb === 'pinch' && <circle cx={24} cy={42} r={2.1} fill="currentColor" stroke="none" />}
    </svg>
  )
}

/* --------------------------------------------------------------- primitives */

export function Meter({ value, tone }: { value: number; tone?: 'ok' | 'warn' }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={`meter${tone ? ` meter--${tone}` : ''}`} role="presentation">
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

export function StateDot({ state }: { state: 'up' | 'down' | 'checking' }) {
  return <span className={`dot dot--${state}`} aria-hidden="true" />
}

/* --------------------------------------------------------------- shell */

const DESTINATIONS = [
  { to: '/', label: 'Overview', idx: '00', end: true },
  { to: '/workspace', label: 'Workspace', idx: '01' },
  { to: '/reference', label: 'Reference', idx: '02' },
  { to: '/guide', label: 'Guide', idx: '03' },
  { to: '/engine', label: 'Engine', idx: '04' },
  { to: '/lab', label: 'Lab', idx: '05' },
]

export function useHealth() {
  const [state, setState] = useState<'checking' | 'up' | 'down'>('checking')
  const [model, setModel] = useState<string>('—')

  useEffect(() => {
    let alive = true
    const read = async () => {
      try {
        const health = await api.health()
        if (!alive) return
        setState(health.status === 'ok' ? 'up' : 'down')
        setModel(health.model?.id ?? '—')
      } catch {
        if (alive) setState('down')
      }
    }
    void read()
    const timer = setInterval(() => void read(), 30_000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  return { state, model }
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { state, model } = useHealth()
  const label = state === 'up' ? 'API connected' : state === 'down' ? 'API unreachable' : 'Checking API'

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="rail">
        <Link to="/" className="rail-brand">
          <span className="mark" aria-hidden="true" />
          SignSync
        </Link>
        <nav className="rail-nav" aria-label="Primary">
          {DESTINATIONS.map((d) => (
            <NavLink
              key={d.to}
              to={d.to}
              end={d.end}
              className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
            >
              <span className="idx" aria-hidden="true">{d.idx}</span>
              {d.label}
            </NavLink>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="state" aria-live="polite">
            <StateDot state={state} />
            {label}
          </div>
          <dl>
            <dt>model</dt>
            <dd title={model}>{model}</dd>
            <dt>engine</dt>
            <dd>landmark_core</dd>
          </dl>
        </div>
      </aside>

      <div className="main">
        {children}
        <footer className="footer">
          <span>SignSync · MIT · upstream 314Harsh preserved</span>
          <Link to="/guide">Method &amp; limits</Link>
          <a href="/api/docs">API</a>
          <a href="/docs/AI_MODEL_CARD.md">Model card</a>
          <span className="actions-end">deterministic geometry · not a translator</span>
        </footer>
      </div>
    </div>
  )
}
