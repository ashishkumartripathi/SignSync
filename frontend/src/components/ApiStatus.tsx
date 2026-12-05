import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { HealthResponse } from '../lib/types'

type Phase = 'checking' | 'online' | 'degraded' | 'offline'

/**
 * Displays live `/api/v1/health` status from the FastAPI backend so the UI
 * never fakes engine availability.
 */
export default function ApiStatus({ className = '' }: { className?: string }) {
  const [phase, setPhase] = useState<Phase>('checking')
  const [detail, setDetail] = useState<HealthResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const check = async () => {
      try {
        const health = await api.health({ timeoutMs: 3500 })
        if (cancelled) return
        setDetail(health)
        setPhase(health.status === 'ok' ? 'online' : 'degraded')
      } catch {
        if (cancelled) return
        setPhase('offline')
        setDetail(null)
      }
      timer = window.setTimeout(check, 20000)
    }

    void check()
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [])

  const label =
    phase === 'online'
      ? `API online${detail?.model ? ` · ${detail.model.id} v${detail.model.version}` : ''}`
      : phase === 'degraded'
        ? 'API degraded — detector unavailable'
        : phase === 'offline'
          ? 'API offline — start the backend server'
          : 'Checking API…'

  const dot =
    phase === 'online'
      ? 'bg-status-ok'
      : phase === 'degraded'
        ? 'bg-status-warn'
        : phase === 'offline'
          ? 'bg-status-danger'
          : 'bg-ivory-faint'

  return (
    <span className={`inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-ivory-muted ${className}`}>
      <span className="relative flex h-1.5 w-1.5">
        <span className={`absolute inline-flex h-full w-full rounded-full ${dot} ${phase === 'online' ? 'animate-breathe' : ''}`} />
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      {label}
    </span>
  )
}
