import { Link } from 'react-router-dom'

const STEPS = [
  {
    title: 'Decode',
    body: 'The frame arrives as base64 JPEG or a multipart image. Size, pixel count and MIME type are bounded before decoding, so a hostile payload fails early.',
  },
  {
    title: 'Locate',
    body: 'MediaPipe HandLandmarker returns up to two hands with 21 landmarks each. The highest-scoring hand is kept; the second is discarded, which is why two-handed signs are out of scope.',
  },
  {
    title: 'Normalise',
    body: 'Coordinates are aspect-corrected, translated so the palm is the origin, scaled by palm size, and rotated to a canonical orientation. Handedness is normalised so left and right score alike.',
  },
  {
    title: 'Score',
    body: 'Twelve rule sets test extension, joint angle and tip proximity. Each returns a score; the top two scores and their gap become the confidence and the margin.',
  },
  {
    title: 'Gate',
    body: 'A reading is accepted only if confidence and margin both clear their thresholds. Otherwise the frame is reported as uncertain, unknown, rest, or no hand — and nothing is inserted.',
  },
]

export default function Method() {
  return (
    <main id="main">
      <div className="page band-tight">
        <div className="stack-2" style={{ marginBottom: 40 }}>
          <span className="label">Method</span>
          <h1 className="display-md" style={{ maxWidth: '24ch' }}>
            Arithmetic on landmarks, with the gate left visible.
          </h1>
          <p className="lede">
            SignSync does not run a trained network by default. The active engine compares normalised
            geometry against twelve hand-written rule sets, which makes every decision inspectable
            and every failure reproducible.
          </p>
        </div>

        <section aria-labelledby="pipeline">
          <div className="section-head">
            <h2 className="label" id="pipeline">
              Pipeline
            </h2>
            <span className="label">one frame · one hand</span>
          </div>
          <ol className="steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <div className="stack-2">
                  <strong>{step.title}</strong>
                  <span className="body-sm">{step.body}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section style={{ marginTop: 56 }} aria-labelledby="evidence">
          <div className="section-head">
            <h2 className="label" id="evidence">
              Evidence
            </h2>
            <span className="label">what has actually been measured</span>
          </div>

          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col">Statement</th>
                <th scope="col">Basis</th>
                <th scope="col" className="num">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Synthetic landmark suite passes all twelve classes, both handings</td>
                <td className="muted">Automated test, generated poses</td>
                <td className="num">103 backend tests</td>
              </tr>
              <tr>
                <td>Recognition latency on real photographs, hand present</td>
                <td className="muted">Measured on the source baseline</td>
                <td className="num">p50 175 ms</td>
              </tr>
              <tr>
                <td>Inherited CNN accuracy</td>
                <td className="muted">External corpus, 26 images</td>
                <td className="num">3.85%</td>
              </tr>
              <tr>
                <td>Accuracy on human signers</td>
                <td className="muted">Not attempted</td>
                <td className="num">0 participants</td>
              </tr>
              <tr>
                <td>Two-handed, motion, and grammar support</td>
                <td className="muted">Outside the architecture</td>
                <td className="num">not implemented</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section style={{ marginTop: 56 }} aria-labelledby="out-of-scope">
          <div className="section-head">
            <h2 className="label" id="out-of-scope">
              Out of scope
            </h2>
          </div>
          <div className="split">
            <div className="stack-2">
              <h3 className="display-sm">Motion</h3>
              <p className="body-sm muted">
                J and Z exist in ASL only as movement. This engine can match a static shape that
                resembles them and flags both as low reliability rather than pretending otherwise.
              </p>
            </div>
            <div className="stack-2">
              <h3 className="display-sm">Two hands and grammar</h3>
              <p className="body-sm muted">
                The pipeline scores one hand and returns one token per frame. There is no sentence
                model, no agreement, no spatial reference, and no non-manual marking.
              </p>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 56 }} aria-labelledby="documents">
          <div className="section-head">
            <h2 className="label" id="documents">
              Source documents
            </h2>
            <Link className="btn btn-quiet" to="/engine">
              Engine state
            </Link>
          </div>
          <div className="split">
            <div className="stack-2">
              <a className="body-sm" href="/docs/AI_MODEL_CARD.md">
                Model card — engines, thresholds, failure disclosure →
              </a>
              <a className="body-sm" href="/docs/RECOGNITION_RELIABILITY_REPORT.md">
                Reliability report — profiling and pipeline audit →
              </a>
              <a className="body-sm" href="/docs/RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md">
                Gap analysis — why 17 of 19 target signs cannot work →
              </a>
            </div>
            <div className="stack-2">
              <a className="body-sm" href="/docs/TESTING_REPORT.md">
                Test report — commands and raw counts →
              </a>
              <a className="body-sm" href="/docs/MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md">
                Feasibility matrix — 19 signs assessed →
              </a>
              <a className="body-sm" href="/docs/SECURITY_AND_PRIVACY.md">
                Security and privacy — retention posture →
              </a>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
