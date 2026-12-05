import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { HealthResponse } from '../lib/types'
import { StateDot } from '../ui'

interface Info {
  model?: { id?: string; displayName?: string; engineType?: string; classCount?: number; trained?: boolean; calibrated?: boolean; usable?: boolean }
  decisionPolicy?: { confidenceThreshold?: number; marginThreshold?: number; calibratedOn?: string }
  runtime?: Record<string, unknown>
}

export default function Engine() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([api.health(), api.modelInfo()])
      .then(([h, i]) => {
        if (!alive) return
        setHealth(h)
        setInfo(i as unknown as Info)
      })
      .catch(() => {
        if (alive) setError('The engine state could not be read. The API may be down.')
      })
    return () => {
      alive = false
    }
  }, [])

  const model = info?.model
  const policy = info?.decisionPolicy
  const flag = (value: boolean | undefined) => (value === true ? 'true' : value === false ? 'false' : '—')

  return (
    <main id="main" className="page">
      <p className="kicker">04 · Engine</p>
      <h1 style={{ fontSize: 26, margin: '6px 0 10px' }}>What is running, stated plainly.</h1>
      <p className="lede">
        No model in this product is trained on human sign data. The default engine is a fixed rule set over
        landmarks; the trained artefact that shipped with the upstream project is quarantined.
      </p>

      {error && <div className="notice notice--err" role="alert" style={{ marginTop: 16 }}>{error}</div>}

      <div className="grid2" style={{ marginTop: 22 }}>
        <section className="panel" aria-labelledby="h-checks">
          <h3 id="h-checks">Health</h3>
          {!health && !error && <p className="small">Reading…</p>}
          {health && (
            <div className="stack-sm">
              <div className="state">
                <StateDot state={health.status === 'ok' ? 'up' : 'down'} />
                {health.status}
              </div>
              <dl style={{ margin: 0, display: 'grid', gap: 6, fontFamily: 'var(--mono)', fontSize: 12 }}>
                {Object.entries(health.checks ?? {}).map(([key, value]) => (
                  <div className="rowline" key={key}>
                    <dt style={{ color: 'var(--ink-3)' }}>{key}</dt>
                    <dd style={{ margin: 0 }}>{String(value)}</dd>
                  </div>
                ))}
                <div className="rowline">
                  <dt style={{ color: 'var(--ink-3)' }}>uptime</dt>
                  <dd style={{ margin: 0 }}>{Math.round(health.uptimeSeconds ?? 0)} s</dd>
                </div>
                <div className="rowline">
                  <dt style={{ color: 'var(--ink-3)' }}>engines</dt>
                  <dd style={{ margin: 0 }}>{health.engines ?? '—'}</dd>
                </div>
              </dl>
            </div>
          )}
        </section>

        <section className="panel" aria-labelledby="h-model">
          <h3 id="h-model">Active model</h3>
          <dl style={{ margin: 0, display: 'grid', gap: 6, fontFamily: 'var(--mono)', fontSize: 12 }}>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>id</dt><dd style={{ margin: 0 }}>{model?.id ?? health?.model?.id ?? '—'}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>type</dt><dd style={{ margin: 0 }}>{model?.engineType ?? '—'}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>classes</dt><dd style={{ margin: 0 }}>{model?.classCount ?? '—'}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>trained</dt><dd style={{ margin: 0, color: 'var(--amber)' }}>{flag(model?.trained)}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>calibrated</dt><dd style={{ margin: 0, color: 'var(--amber)' }}>{flag(model?.calibrated)}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>usable</dt><dd style={{ margin: 0 }}>{flag(model?.usable)}</dd></div>
          </dl>
        </section>

        <section className="panel" aria-labelledby="h-policy">
          <h3 id="h-policy">Decision policy</h3>
          <dl style={{ margin: 0, display: 'grid', gap: 6, fontFamily: 'var(--mono)', fontSize: 12 }}>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>confidence ≥</dt><dd style={{ margin: 0 }}>{policy?.confidenceThreshold ?? '—'}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>margin ≥</dt><dd style={{ margin: 0 }}>{policy?.marginThreshold ?? '—'}</dd></div>
            <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>calibrated on</dt><dd style={{ margin: 0 }}>{policy?.calibratedOn ?? 'nothing'}</dd></div>
          </dl>
          <p className="small" style={{ marginTop: 10 }}>
            Softmax output is treated as a score, not a probability. The gates are fixed, not learned.
          </p>
        </section>

        <section className="panel" aria-labelledby="h-cnn">
          <h3 id="h-cnn">Quarantined artefact</h3>
          <p style={{ color: 'var(--ink-2)', fontSize: 14 }}>
            <span className="mono">signary-cnn-v1</span> scores 3.85% top-1 — 1 of 26 classes — and 0 of 5 on
            real photographs. It is retained for comparison and is never loaded by default.
          </p>
          <p className="small" style={{ marginTop: 8 }}>
            Model identifiers keep their original prefix; the product name is SignSync.
          </p>
        </section>
      </div>

      <p className="small" style={{ marginTop: 16 }}>
        Registry integrity: artefact digests are verified before unpickling. A mismatched hash fails closed.
      </p>
    </main>
  )
}
