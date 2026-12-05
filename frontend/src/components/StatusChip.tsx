import { STATUS_META } from '../lib/status'
import type { RecognitionStatus } from '../lib/types'

const TONES: Record<string, string> = {
  ok: 'border-status-ok/30 bg-status-ok-soft text-status-ok',
  hold: 'border-status-warn/30 bg-status-warn-soft text-status-warn',
  warn: 'border-status-danger/30 bg-status-danger-soft text-status-danger',
  idle: 'border-line bg-surface-inset text-ivory-muted',
}

const DOTS: Record<string, string> = {
  ok: 'bg-status-ok',
  hold: 'bg-status-warn',
  warn: 'bg-status-danger',
  idle: 'bg-ivory-faint',
}

export default function StatusChip({
  status,
  className = '',
  size = 'md',
}: {
  status: RecognitionStatus
  className?: string
  size?: 'sm' | 'md'
}) {
  const meta = STATUS_META[status]
  const padding = size === 'sm' ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-mono uppercase tracking-[0.1em] ${padding} ${TONES[meta.tone]} ${className}`}
      role="status"
      aria-live="polite"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[meta.tone]}`} aria-hidden="true" />
      {meta.label}
    </span>
  )
}
