import StatusChip from '../components/StatusChip'
import { STATUS_META, rejectionReason } from '../lib/status'
import type { Prediction } from '../lib/types'

interface Props {
  prediction: Prediction | null
  pendingRatio: number
  pendingLabel: string | null
  holding: boolean
  confidenceThreshold: number
  marginThreshold: number
}

export default function RecognitionPanel({
  prediction,
  pendingRatio,
  pendingLabel,
  holding,
  confidenceThreshold,
  marginThreshold,
}: Props) {
  const gesture = prediction?.gesture ?? null
  const confidence = prediction?.confidence ?? 0
  const margin = prediction?.margin ?? 0
  const meta = prediction ? STATUS_META[prediction.status] : null

  return (
    <section className="rounded-xl2 border border-line bg-surface p-5 shadow-card" aria-labelledby="current-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="current-heading" className="label-mono">
          Current handshape
        </h2>
        {prediction ? <StatusChip status={prediction.status} size="sm" /> : <span className="label-mono">idle</span>}
      </div>

      <div className="mt-4 flex items-end gap-4">
        <div className="flex h-[86px] min-w-[76px] max-w-[132px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface-inset px-2.5 text-center">
          <span className="font-display text-[2rem] leading-none text-ivory">
            {gesture?.display?.trim() || '—'}
          </span>
        </div>

        <div className="min-w-0 flex-1 pb-1">
          <p className="truncate text-[0.95rem] text-ivory">{gesture?.meaning ?? 'Nothing recognised yet'}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ivory-muted">
            {meta?.description ?? 'Enable the camera or upload an image to begin.'}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ivory-faint">
            <span className={confidence >= confidenceThreshold ? 'text-status-ok' : ''}>
              conf {(confidence * 100).toFixed(1)}%
            </span>
            <span className={margin >= marginThreshold ? 'text-status-ok' : ''}>
              margin {(margin * 100).toFixed(1)}
            </span>
            {prediction?.hand.detected && <span>{prediction.hand.handedness ?? 'hand'}</span>}
            {prediction && <span>{prediction.timing.total.toFixed(0)} ms</span>}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-line">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              prediction?.status === 'recognized' ? 'bg-accent' : 'bg-line-strong'
            }`}
            style={{ width: `${Math.max(2, Math.round(confidence * 100))}%` }}
          />
        </div>
        <div className="relative h-3">
          <span
            className="absolute top-0 h-2 w-px bg-ivory-muted"
            style={{ left: `${confidenceThreshold * 100}%` }}
            title={`Acceptance threshold ${(confidenceThreshold * 100).toFixed(0)}%`}
          />
          <span
            className="absolute top-1 -translate-x-1/2 font-mono text-[8.5px] uppercase tracking-[0.1em] text-ivory-faint"
            style={{ left: `${confidenceThreshold * 100}%` }}
          >
            gate
          </span>
        </div>
      </div>

      {prediction && prediction.alternatives.length > 1 && (
        <div className="mt-3">
          <p className="label-mono">Candidates</p>
          <ul className="mt-2 grid gap-1">
            {prediction.alternatives.slice(0, 4).map((alt) => (
              <li key={alt.id} className="flex items-center gap-2">
                <span className="w-16 shrink-0 truncate font-mono text-[10.5px] text-ivory">{alt.display.trim() || alt.id}</span>
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full rounded-full bg-accent/70"
                    style={{ width: `${Math.max(1, Math.round(alt.confidence * 100))}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right font-mono text-[9.5px] text-ivory-faint">
                  {(alt.confidence * 100).toFixed(0)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        {holding ? (
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-status-warn">
            Holding — release to repeat “{pendingLabel}”
          </p>
        ) : pendingLabel ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ivory-muted">
              Confirming {pendingLabel}
            </span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-line">
              <span
                className="block h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${Math.round(pendingRatio * 100)}%` }}
              />
            </span>
          </div>
        ) : (
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ivory-faint">
            {prediction && prediction.status !== 'recognized'
              ? rejectionReason(prediction.rejection.reason) ?? 'No insertion'
              : 'Waiting for three stable frames'}
          </p>
        )}
      </div>
    </section>
  )
}
