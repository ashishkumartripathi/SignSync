import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { EDGES, FINGERTIPS, LANDMARKS, project2D } from '../lib/handLandmarks'

const HandField3D = lazy(() => import('./HandField3D'))

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const context =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')
    return Boolean(context)
  } catch {
    return false
  }
}

/** Static 2D rendering of the 21-point hand landmark graph for reduced-motion,
 *  narrow viewports, or environments without WebGL. */
function HandFieldFallback({ className }: { className?: string }) {
  const nodes = useMemo(() => LANDMARKS.map((lm) => project2D(lm)), [])
  return (
    <div className={className}>
      <div className="flex h-full w-full items-center justify-center">
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label="Schematic 21-point hand landmark reference graph"
          className="h-full max-h-[440px] w-full max-w-[440px]"
        >
          <circle cx="50" cy="50" r="41" fill="#1B1E25" stroke="#262932" strokeWidth="0.6" />
          <circle cx="50" cy="50" r="30" fill="none" stroke="#262932" strokeDasharray="1.5 2.5" strokeWidth="0.45" />
          {EDGES.map(([a, b], i) => (
            <line
              key={i}
              x1={nodes[a][0]}
              y1={nodes[a][1]}
              x2={nodes[b][0]}
              y2={nodes[b][1]}
              stroke="#6B707B"
              strokeWidth="0.65"
              strokeLinecap="round"
            />
          ))}
          {nodes.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={FINGERTIPS.has(i) ? 2.1 : 1.35}
              fill={FINGERTIPS.has(i) ? '#D95D2B' : '#F3EFE6'}
            />
          ))}
        </svg>
      </div>
    </div>
  )
}

export interface HandFieldProps {
  className?: string
  scrollRef?: React.MutableRefObject<number>
}

export default function HandField({ className, scrollRef }: HandFieldProps) {
  const [mode, setMode] = useState<'checking' | 'webgl' | 'fallback'>('checking')

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
    const tiny = window.innerWidth < 420
    setMode(!reduce && !tiny && supportsWebGL() ? 'webgl' : 'fallback')
  }, [])

  if (mode === 'webgl') {
    return (
      <Suspense fallback={<HandFieldFallback className={className} />}>
        <HandField3D className={className} scrollRef={scrollRef} />
      </Suspense>
    )
  }

  return <HandFieldFallback className={className} />
}
