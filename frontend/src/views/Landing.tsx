import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { HandGlyph } from '../ui'

const CLASSES = [
  ['open_palm', 'HELLO'],
  ['closed_fist', 'STOP'],
  ['thumbs_up', 'YES'],
  ['thumbs_down', 'NO'],
  ['ok_sign', 'OK'],
  ['peace_sign', 'PEACE'],
  ['pointing_index', 'ATTENTION'],
  ['three_fingers', 'THREE'],
  ['four_fingers', 'FOUR'],
  ['i_love_you', 'I LOVE YOU'],
  ['call_me', 'CALL'],
  ['l_sign', 'space'],
] as const

export default function Landing() {
  const [facts, setFacts] = useState<{ classes: string; threshold: string; engine: string }>({
    classes: '—',
    threshold: '—',
    engine: '—',
  })

  useEffect(() => {
    let alive = true
    api
      .vocabulary()
      .then((v) => {
        if (!alive) return
        const count = (v as unknown as { coreCount?: number }).coreCount
        setFacts((f) => ({
          ...f,
          classes: typeof count === 'number' ? String(count) : '—',
          engine: (v as unknown as { activeEngine?: string }).activeEngine ?? '—',
        }))
      })
      .catch(() => undefined)
    api
      .modelInfo()
      .then((m) => {
        if (!alive) return
        const policy = (m as unknown as { decisionPolicy?: { confidenceThreshold?: number } }).decisionPolicy
        const value = policy?.confidenceThreshold
        setFacts((f) => ({ ...f, threshold: typeof value === 'number' ? value.toFixed(2) : '—' }))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  return (
    <main id="main" className="page">
      <div className="spec-head">
        <div>
          <p className="kicker">Static handshape recognition · pre-release</p>
          <h1 style={{ marginTop: 12 }}>Twelve handshapes, read as measurements.</h1>
          <p className="lede" style={{ marginTop: 16 }}>
            SignSync reads one hand from 21 MediaPipe landmarks with fixed geometric rules. It prints a
            token only when two independent gates agree, and says which gate refused when they do not. It
            is not a sign-language translator.
          </p>
          <div className="actions" style={{ marginTop: 22 }}>
            <Link className="btn btn--primary" to="/workspace">Open the workspace</Link>
            <Link className="btn" to="/reference">See the twelve</Link>
          </div>
        </div>

        <dl className="figures">
          <div className="figure"><dt>classes</dt><dd>{facts.classes}</dd></div>
          <div className="figure"><dt>confidence gate</dt><dd>{facts.threshold}</dd></div>
          <div className="figure"><dt>engine</dt><dd className="mono" style={{ fontSize: 12 }}>{facts.engine}</dd></div>
          <div className="figure"><dt>trained</dt><dd>no</dd></div>
          <div className="figure"><dt>human validation</dt><dd>0 participants</dd></div>
        </dl>
      </div>

      <section className="row" aria-labelledby="r01">
        <span className="row-num">01</span>
        <span className="row-title" id="r01">Scope</span>
        <div className="row-body">
          <h3>One hand, held still, in frame.</h3>
          <p>
            The detector is asked for two hands and keeps the highest-scoring one. There is no temporal
            window, so a sign that depends on movement cannot be read — the second frame is never
            consulted.
          </p>
          <div className="classline">
            {CLASSES.map(([id, token]) => (
              <span className="chip" key={id}>
                {token} <span style={{ color: 'var(--ink-3)' }}>{id}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="row" aria-labelledby="r02">
        <span className="row-num">02</span>
        <span className="row-title" id="r02">Refusal</span>
        <div className="row-body">
          <h3>It is allowed to say nothing.</h3>
          <p>
            Every frame ends in one of five states: no hand, rest, unknown, uncertain, or recognised.
            A reading is committed only when top-1 confidence and the margin over top-2 both clear their
            thresholds. Rejection is a product feature here, not an error path.
          </p>
        </div>
      </section>

      <section className="row" aria-labelledby="r03">
        <span className="row-num">03</span>
        <span className="row-title" id="r03">Evidence</span>
        <div className="row-body">
          <h3>What is measured, and what is not.</h3>
          <div className="split" style={{ marginTop: 14 }}>
            <div>
              <h4 className="good">Measured</h4>
              <ul>
                <li>Latency: p50 175 ms, p95 217 ms over 26 photographs</li>
                <li>Detector miss on real hands: 3 of 26</li>
                <li>Geometric rules pass 22 synthetic pose tests</li>
              </ul>
            </div>
            <div>
              <h4 className="bad">Not supported</h4>
              <ul>
                <li>Motion, two hands, face or body context</li>
                <li>Grammar, sentences, fingerspelling to words</li>
                <li>Any claim of translation</li>
              </ul>
            </div>
            <div>
              <h4 className="unmeasured">Not yet measured</h4>
              <ul>
                <li>Accuracy on real signers (0 participants)</li>
                <li>Fairness across skin tone and lighting</li>
                <li>Webcam acceptance run</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="row" aria-labelledby="r04">
        <span className="row-num">04</span>
        <span className="row-title" id="r04">Substrate</span>
        <div className="row-body">
          <h3>Deterministic rules, not a trained classifier.</h3>
          <p>
            The default engine is <span className="mono">landmark_core</span>: hand-authored geometry over
            normalised landmarks, with <span className="mono">trained: false</span> and{' '}
            <span className="mono">calibrated: false</span>. The inherited CNN is quarantined at 3.85% top-1
            and is never loaded by default. Both facts are stated on the engine page and in the model card.
          </p>
          <div className="actions" style={{ marginTop: 14 }}>
            <Link className="btn btn--sm" to="/engine">Engine detail</Link>
            <Link className="btn btn--sm" to="/guide">Method</Link>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 40 }}>
        <p className="kicker">Twelve plates</p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))',
            gap: 1,
            background: 'var(--line)',
            border: '1px solid var(--line)',
            marginTop: 12,
          }}
        >
          {CLASSES.map(([id, token]) => (
            <div key={id} style={{ background: 'var(--panel)', padding: '14px 12px', textAlign: 'center' }}>
              <div style={{ display: 'grid', placeItems: 'center', height: 64, color: 'var(--ink)' }}>
                <HandGlyph shape={id} label={token} />
              </div>
              <div className="mono" style={{ fontSize: 11, marginTop: 8 }}>{token}</div>
            </div>
          ))}
        </div>
        <p className="small" style={{ marginTop: 10 }}>
          Diagrams are schematic: they describe finger states, not sign production. A handshape is not a
          sign — the mapping from shape to English word is a product convention, not a translation.
        </p>
      </section>
    </main>
  )
}
