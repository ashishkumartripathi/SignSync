import { Link } from 'react-router-dom'

const STEPS = [
  ['Decode', 'Bounded base64 or multipart input is validated for size, pixel count and type before decode.'],
  ['Locate', 'MediaPipe HandLandmarker returns up to two hands; the highest-scoring one is kept. Cost: ~150 ms of the ~175 ms total.'],
  ['Normalise', 'Aspect ratio correction, palm-anchored translation, palm-scale unit, 2D rotation invariance, handedness parity.'],
  ['Classify', 'Twelve geometric rules score the normalised pose. No artefact is loaded; the classifier costs ~2–5 ms.'],
  ['Decide', 'Two gates — confidence 0.62 and margin 0.14 — then the transcript stabiliser commits a token.'],
] as const

const EVIDENCE = [
  ['Latency, hand present', 'p50 175.1 ms · p95 216.8 ms', 'n = 26 photographs, warm-up excluded · docs/mission04_raw/latency_probe.json'],
  ['Detector miss', '3 of 26', '11.5% of real hands produced no landmarks'],
  ['Geometric rules', '22 synthetic tests', 'Synthetic poses only — not human validation'],
  ['Inherited CNN', '3.85% top-1', '1 of 26 classes; 0 of 5 on real images. Quarantined'],
  ['Human accuracy', 'not computable', '0 participants, 0 consented samples'],
] as const

export default function Guide() {
  return (
    <main id="main" className="page">
      <p className="kicker">03 · Guide</p>
      <h1 style={{ fontSize: 26, margin: '6px 0 10px' }}>How it decides, and where it stops.</h1>
      <p className="lede">
        This page exists because the honest limits of a recognition system are part of its interface. If
        the pipeline is not described here, it is not a capability — it is a guess.
      </p>

      <section style={{ marginTop: 28 }}>
        <h2 style={{ fontSize: 15, fontFamily: 'var(--mono)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-2)' }}>
          Pipeline
        </h2>
        <ol style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', borderTop: '1px solid var(--line)' }}>
          {STEPS.map(([title, body], index) => (
            <li
              key={title}
              style={{
                display: 'grid',
                gridTemplateColumns: '46px 120px 1fr',
                gap: 20,
                padding: '14px 0',
                borderBottom: '1px solid var(--line)',
              }}
            >
              <span className="mono small">{String(index + 1).padStart(2, '0')}</span>
              <strong style={{ fontSize: 14 }}>{title}</strong>
              <span style={{ color: 'var(--ink-2)' }}>{body}</span>
            </li>
          ))}
        </ol>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 15, fontFamily: 'var(--mono)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-2)' }}>
          Evidence
        </h2>
        <table className="table" style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th scope="col">Claim</th>
              <th scope="col">Value</th>
              <th scope="col">Basis</th>
            </tr>
          </thead>
          <tbody>
            {EVIDENCE.map(([claim, value, basis]) => (
              <tr key={claim}>
                <td>{claim}</td>
                <td className="tok">{value}</td>
                <td style={{ color: 'var(--ink-2)' }}>{basis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 15, fontFamily: 'var(--mono)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-2)' }}>
          Out of scope
        </h2>
        <div className="split" style={{ marginTop: 12 }}>
          <div>
            <h4>Not implemented</h4>
            <ul>
              <li>Temporal or motion signs</li>
              <li>Two-handed signs</li>
              <li>Facial or body grammar</li>
              <li>Sentence-level translation</li>
            </ul>
          </div>
          <div>
            <h4>Why</h4>
            <ul>
              <li>One frame per request</li>
              <li>Only the best hand is kept</li>
              <li>No pose or face model</li>
              <li>No language model</li>
            </ul>
          </div>
          <div>
            <h4>What would unlock it</h4>
            <ul>
              <li>A short frame window with timestamps</li>
              <li>Both hands retained and paired</li>
              <li>Body/face anchor points</li>
              <li>Signer-reviewed definitions first</li>
            </ul>
          </div>
        </div>
        <p className="small" style={{ marginTop: 10 }}>
          The 19-sign study reached the same conclusion: 1 of 19 targets is genuinely static, 1 is arguable,
          17 need motion, two hands, or body context.
        </p>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 15, fontFamily: 'var(--mono)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-2)' }}>
          Source documents
        </h2>
        <div className="actions" style={{ marginTop: 12 }}>
          <a className="btn btn--sm" href="/docs/AI_MODEL_CARD.md">Model card</a>
          <a className="btn btn--sm" href="/docs/RECOGNITION_RELIABILITY_REPORT.md">Reliability report</a>
          <a className="btn btn--sm" href="/docs/MISSION_04_HUMAN_VALIDATION_REPORT.md">Human validation</a>
          <a className="btn btn--sm" href="/docs/SECURITY_AND_PRIVACY.md">Security &amp; privacy</a>
          <Link className="btn btn--sm" to="/engine">Engine state</Link>
        </div>
      </section>
    </main>
  )
}
