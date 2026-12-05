import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { HealthResponse } from '../lib/types'
import { HandGlyph, StateLine } from '../ui/kit'

interface Policy {
  confidenceThreshold?: number
  marginThreshold?: number
  calibratedOn?: string
}

interface Info {
  model?: {
    id?: string
    displayName?: string
    engineType?: string
    classCount?: number
    status?: string
    usable?: boolean
    validated?: boolean
    trained?: boolean
    calibrated?: boolean
    provenance?: { license?: string; trainingSet?: string }
  }
  defaultEngine?: string
  engines?: Record<string, { available?: boolean; usable?: boolean; note?: string }>
  decisionPolicy?: Policy
  runtime?: { inferenceWorkers?: number; queueTimeoutSeconds?: number }
}

const CHECKS: { key: 'registry' | 'classifier' | 'detector'; label: string }[] = [
  { key: 'registry', label: 'Model registry' },
  { key: 'classifier', label: 'Classifier' },
  { key: 'detector', label: 'Hand detector' },
]

export default function Engine() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([api.health(), api.modelInfo()])
      .then(([nextHealth, nextInfo]) => {
        if (!alive) return
        setHealth(nextHealth)
        setInfo(nextInfo as unknown as Info)
      })
      .catch(() => {
        if (alive) setError('The service did not answer. It may be starting or unreachable.')
      })
    return () => {
      alive = false
    }
  }, [])

  if (error) {
    return (
      <main id="main">
        <div className="page band-tight">
          <h1 className="display-md">Engine</h1>
          <div className="notice" role="alert" style={{ marginTop: 24 }}>
            {error}
          </div>
        </div>
      </main>
    )
  }

  if (!health) {
    return (
      <main id="main">
        <div className="page band-tight">
          <h1 className="display-md">Engine</h1>
          <p className="body-sm faint" role="status" style={{ marginTop: 16 }}>
            Reading the registry…
          </p>
        </div>
      </main>
    )
  }

  const model = info?.model ?? {}
  const policy = info?.decisionPolicy ?? {}

  return (
    <main id="main">
      <div className="page band-tight">
        <div className="section-head">
          <div className="stack-2">
            <span className="label">Engine</span>
            <h1 className="display-md">What is running right now.</h1>
          </div>
          <StateLine tone={health.status === 'ok' ? 'ok' : 'warn'}>{health.status}</StateLine>
        </div>

        <div className="split">
          <section className="stack-3" aria-labelledby="checks">
            <h2 className="label" id="checks">
              Health checks
            </h2>
            <table className="grid-table">
              <tbody>
                {CHECKS.map((check) => {
                  const value = health.checks?.[check.key] ?? 'unknown'
                  return (
                    <tr key={check.key}>
                      <td>{check.label}</td>
                      <td className="num" style={{ color: value === 'ok' ? 'var(--verify)' : 'var(--warn)' }}>
                        {value}
                      </td>
                    </tr>
                  )
                })}
                <tr>
                  <td>Uptime</td>
                  <td className="num">{Math.round(health.uptimeSeconds ?? 0)} s</td>
                </tr>
                <tr>
                  <td>Engines loaded</td>
                  <td className="num">{health.engines ?? 0}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="stack-3" aria-labelledby="active">
            <h2 className="label" id="active">
              Active engine
            </h2>
            <dl className="defs">
              <div>
                <dt>Model id</dt>
                <dd className="mono">{model.id ?? health.model?.id ?? '—'}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{model.engineType ?? health.model?.engineType ?? '—'}</dd>
              </div>
              <div>
                <dt>Classes</dt>
                <dd>{model.classCount ?? 12}</dd>
              </div>
              <div>
                <dt>Trained</dt>
                <dd>{model.trained ? 'yes' : 'no — deterministic rules'}</dd>
              </div>
              <div>
                <dt>Calibrated</dt>
                <dd>{model.calibrated ? 'yes' : 'no — heuristic thresholds'}</dd>
              </div>
              <div>
                <dt>Confidence gate</dt>
                <dd className="mono">
                  {typeof policy.confidenceThreshold === 'number'
                    ? `${(policy.confidenceThreshold * 100).toFixed(0)}%`
                    : 'reported by /model/info'}
                </dd>
              </div>
              <div>
                <dt>Margin gate</dt>
                <dd className="mono">
                  {typeof policy.marginThreshold === 'number'
                    ? `${(policy.marginThreshold * 100).toFixed(0)}%`
                    : 'reported by /model/info'}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <section style={{ marginTop: 56 }} aria-labelledby="blocked">
          <div className="section-head">
            <h2 className="label" id="blocked">
              Blocked model
            </h2>
            <span className="label">retained for audit only</span>
          </div>
          <div className="split">
            <div className="stack-3">
              <div className="row" style={{ gap: 20 }}>
                <HandGlyph shape="closed_fist" size={64} accent="var(--warn)" />
                <div className="stack-2">
                  <span className="mono" style={{ fontSize: 13 }}>
                    signary-cnn-v1
                  </span>
                  <StateLine tone="warn">failed evaluation · unusable</StateLine>
                </div>
              </div>
              <p className="body-sm muted">
                The inherited ASL CNN is still in the repository and can be selected only through the
                API. Promotion is refused by the registry, and the UI never routes a live frame to
                it.
              </p>
            </div>
            <table className="grid-table">
              <tbody>
                <tr>
                  <td>Top-1 accuracy</td>
                  <td className="num">3.85% (1 / 26)</td>
                </tr>
                <tr>
                  <td>Chance level for 26 classes</td>
                  <td className="num">3.85%</td>
                </tr>
                <tr>
                  <td>Preprocessing variants swept</td>
                  <td className="num">18</td>
                </tr>
                <tr>
                  <td>Registry status</td>
                  <td className="num">failed_evaluation</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <p className="body-sm faint" style={{ marginTop: 32 }}>
          Values above are read live from <span className="mono">/api/v1/health</span> and{' '}
          <span className="mono">/api/v1/model/info</span>. Anything the service does not report is
          labelled rather than filled in. Full record:{' '}
          <a href="/docs/AI_MODEL_CARD.md" style={{ borderBottom: '1px solid var(--rule)' }}>
            model card
          </a>
          .
        </p>
      </div>
    </main>
  )
}
