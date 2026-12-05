import type { ReactNode } from 'react'
import type { RecognitionStatus } from '../lib/types'

/* ------------------------------------------------------------------ glyphs */

type Finger = 0 | 1 | 2 | 3 | 4 | 5
// 0 curled · 1 extended · 2 pinched to thumb · 3 thumb down · 4 thumb tucked · 5 thumb perpendicular

interface Shape {
  thumb: Finger
  index: Finger
  middle: Finger
  ring: Finger
  little: Finger
}

const SHAPES: Record<string, Shape> = {
  open_palm: { thumb: 1, index: 1, middle: 1, ring: 1, little: 1 },
  closed_fist: { thumb: 4, index: 0, middle: 0, ring: 0, little: 0 },
  thumbs_up: { thumb: 1, index: 0, middle: 0, ring: 0, little: 0 },
  thumbs_down: { thumb: 3, index: 0, middle: 0, ring: 0, little: 0 },
  ok_sign: { thumb: 2, index: 2, middle: 1, ring: 1, little: 1 },
  peace_sign: { thumb: 0, index: 1, middle: 1, ring: 0, little: 0 },
  pointing_index: { thumb: 0, index: 1, middle: 0, ring: 0, little: 0 },
  three_fingers: { thumb: 0, index: 1, middle: 1, ring: 1, little: 0 },
  four_fingers: { thumb: 4, index: 1, middle: 1, ring: 1, little: 1 },
  i_love_you: { thumb: 1, index: 1, middle: 0, ring: 0, little: 1 },
  call_me: { thumb: 1, index: 0, middle: 0, ring: 0, little: 1 },
  l_sign: { thumb: 5, index: 1, middle: 0, ring: 0, little: 0 },
}

const FINGER_X = [50, 62, 74, 86]
const BASE_Y = 70

function fingerPaths(state: Finger[], accent: string): ReactNode[] {
  /* index, middle, ring, little */
  return state.slice(1).map((value, i) => {
    const x = FINGER_X[i]
    const spread = (i - 1.5) * 4

    if (value === 1) {
      const tipX = x + spread
      return (
        <g key={x}>
          <line x1={x} y1={BASE_Y} x2={tipX} y2={26} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <circle cx={tipX} cy={26} r="2.2" fill={accent} />
        </g>
      )
    }

    if (value === 2) {
      /* index folded into the pinch: short curve toward the thumb */
      return (
        <path
          key={x}
          d={`M ${x} ${BASE_Y} q 6 -10 14 -14`}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )
    }

    /* curled: a short knuckle arc */
    return (
      <path
        key={x}
        d={`M ${x} ${BASE_Y} q 0 -12 7 -13`}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    )
  })
}

function thumbPath(value: Finger, accent: string): ReactNode {
  if (value === 1) {
    return (
      <g>
        <line x1="40" y1="78" x2="26" y2="44" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="26" cy="44" r="2.2" fill={accent} />
      </g>
    )
  }
  if (value === 3) {
    return (
      <g>
        <line x1="44" y1="86" x2="52" y2="110" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="52" cy="110" r="2.2" fill={accent} />
      </g>
    )
  }
  if (value === 2) {
    return (
      <g>
        <path d="M 42 82 q 4 -18 22 -24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="64" cy="58" r="2.2" fill={accent} />
      </g>
    )
  }
  if (value === 5) {
    return (
      <g>
        <line x1="44" y1="80" x2="20" y2="70" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="20" cy="70" r="2.2" fill={accent} />
      </g>
    )
  }
  /* tucked across the palm */
  return (
    <path
      d="M 46 84 q 12 -2 20 4"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  )
}

export function HandGlyph({
  shape,
  size = 96,
  accent = 'var(--signal)',
  label,
}: {
  shape: string
  size?: number
  accent?: string
  label?: string
}) {
  const config = SHAPES[shape] ?? SHAPES.open_palm
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={label ? 'img' : 'presentation'}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <rect x="46" y="58" width="44" height="44" rx="10" fill="none" stroke="currentColor" strokeWidth="3" />
      {fingerPaths(
        [config.thumb, config.index, config.middle, config.ring, config.little] as Finger[],
        accent,
      )}
      {thumbPath(config.thumb, accent)}
    </svg>
  )
}

/* ------------------------------------------------------------------ status */

export function StateLine({
  tone,
  children,
}: {
  tone: 'ok' | 'hold' | 'warn' | 'idle'
  children: ReactNode
}) {
  return (
    <span className="state-line" data-tone={tone}>
      {children}
    </span>
  )
}

export function Meter({ value, tone = 'hold' }: { value: number; tone?: 'ok' | 'hold' }) {
  const width = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className="meter" data-tone={tone} role="presentation">
      <span style={{ width: `${width}%` }} />
    </div>
  )
}

export function Notice({
  children,
  tone = 'warn',
}: {
  children: ReactNode
  tone?: 'warn' | 'info' | 'ok'
}) {
  return (
    <div className="notice" data-tone={tone} role={tone === 'warn' ? 'alert' : undefined}>
      <div>{children}</div>
    </div>
  )
}

/* ------------------------------------------------------------------- plate */

export function Plate({
  index,
  shape,
  token,
  note,
  caption,
}: {
  index: string
  shape: string
  token: string
  note?: string
  caption?: string
}) {
  return (
    <article className="plate">
      <span className="plate-index">{index}</span>
      <div className="plate-glyph">
        <HandGlyph shape={shape} label={caption ?? token} size={84} />
      </div>
      <span className="plate-token">{token}</span>
      {note ? <p className="plate-note">{note}</p> : null}
    </article>
  )
}

/* -------------------------------------------------------------- status map */

export const TONE_BY_STATUS: Record<RecognitionStatus, 'ok' | 'hold' | 'warn' | 'idle'> = {
  recognized: 'ok',
  uncertain: 'hold',
  unknown: 'warn',
  rest: 'idle',
  no_hand: 'idle',
}
