import { Link } from 'react-router-dom'
import { HandGlyph, Plate } from '../ui/kit'

const CLASSES = [
  { id: 'open_palm', token: 'HELLO', note: 'Five digits extended, palm to camera.' },
  { id: 'closed_fist', token: 'STOP', note: 'Four fingers curled into the palm.' },
  { id: 'thumbs_up', token: 'YES', note: 'Thumb above the wrist, fingers curled.' },
  { id: 'thumbs_down', token: 'NO', note: 'Thumb below the wrist, fingers curled.' },
  { id: 'ok_sign', token: 'OK', note: 'Thumb tip and index tip pinched.' },
  { id: 'peace_sign', token: 'PEACE', note: 'Index and middle extended in a V.' },
  { id: 'pointing_index', token: 'ATTENTION', note: 'Index only; other digits curled.' },
  { id: 'three_fingers', token: 'THREE', note: 'Index, middle and ring extended.' },
  { id: 'four_fingers', token: 'FOUR', note: 'Four extended, thumb tucked across.' },
  { id: 'i_love_you', token: 'I LOVE YOU', note: 'Thumb, index and little extended.' },
  { id: 'call_me', token: 'CALL', note: 'Thumb and little extended.' },
  { id: 'l_sign', token: 'SPACE', note: 'Thumb and index at right angles.' },
]

export default function Landing() {
  return (
    <main id="main">
      {/* ---------------------------------------------------------- hero */}
      <section className="page band">
        <div className="split" style={{ alignItems: 'end' }}>
          <div className="stack-4">
            <span className="label">Static handshape recognition · pre-release</span>
            <h1 className="display-xl">
              Twelve handshapes,
              <br />
              read honestly.
            </h1>
            <p className="lede">
              SignSync reads one hand through your camera, matches it against a closed set of twelve
              static handshapes, and appends text only when it is sure. When it is not sure, it says
              so and inserts nothing.
            </p>
            <div className="row">
              <Link className="btn btn-primary" to="/recognise">
                Open the workspace
              </Link>
              <Link className="btn btn-quiet" to="/method">
                How it decides
              </Link>
            </div>
            <p className="body-sm faint">
              Deterministic geometry over 21 landmarks. Not a trained model. No human accuracy has
              been measured.
            </p>
          </div>

          <div className="stack-3">
            <div className="specimen" style={{ aspectRatio: '1 / 1' }}>
              <div className="specimen-empty" style={{ position: 'static', height: '100%' }}>
                <HandGlyph shape="i_love_you" size={150} label="Reference drawing of the I LOVE YOU handshape" />
                <span className="label">plate 10 · reference drawing</span>
                <span className="mono" style={{ fontSize: 12, letterSpacing: '0.12em' }}>
                  I LOVE YOU
                </span>
              </div>
              <span className="corner corner-tl" />
              <span className="corner corner-tr" />
              <span className="corner corner-bl" />
              <span className="corner corner-br" />
            </div>
            <p className="body-sm faint">
              Illustrations are schematic, not photographs. They show the handshape the engine
              scores, not a captured frame.
            </p>
          </div>
        </div>
      </section>

      <hr className="rule" />

      {/* ------------------------------------------------------- the register */}
      <section className="page band" aria-labelledby="register-title">
        <div className="section-head">
          <div className="stack-2">
            <span className="label">01 — The register</span>
            <h2 className="display-md" id="register-title">
              Twelve classes. That is the whole vocabulary.
            </h2>
          </div>
          <Link className="btn btn-quiet" to="/reference">
            Open reference
          </Link>
        </div>

        <div className="plates">
          {CLASSES.map((item, index) => (
            <Plate
              key={item.id}
              index={String(index + 1).padStart(2, '0')}
              shape={item.id}
              token={item.token}
              note={item.note}
            />
          ))}
        </div>

        <p className="body-sm faint" style={{ marginTop: 16 }}>
          The word beside each plate is the token that class inserts. An open palm is a handshape,
          not the sign for “hello” — the engine has no notion of meaning.
        </p>
      </section>

      <hr className="rule" />

      {/* --------------------------------------------------------- the truth */}
      <section className="page band" aria-labelledby="truth-title">
        <div className="stack-2" style={{ marginBottom: 32 }}>
          <span className="label">02 — Scope</span>
          <h2 className="display-md" id="truth-title">
            What it does, what it refuses, what is unmeasured.
          </h2>
        </div>

        <div className="split">
          <div className="stack-3">
            <span className="label" style={{ color: 'var(--verify)' }}>
              Works
            </span>
            <ul className="stack-2 body-sm">
              <li>Detects one hand in a frame and returns 21 landmarks.</li>
              <li>Scores twelve static handshapes with a confidence and a margin.</li>
              <li>Rejects low-confidence and ambiguous readings instead of guessing.</li>
              <li>Composes confirmed tokens into an editable transcript.</li>
              <li>Runs entirely on this machine; frames are not stored.</li>
            </ul>
          </div>

          <div className="stack-3">
            <span className="label" style={{ color: 'var(--warn)' }}>
              Does not
            </span>
            <ul className="stack-2 body-sm">
              <li>Translate sign language. There is no grammar layer.</li>
              <li>Read motion. J and Z are static approximations and are flagged.</li>
              <li>Use a second hand. Two hands in frame are scored as one.</li>
              <li>Read face, body, or non-manual markers.</li>
              <li>Learn. The active engine is a rule system, not a trained network.</li>
            </ul>
          </div>
        </div>

        <div className="stack-3" style={{ marginTop: 40 }}>
          <span className="label" style={{ color: 'var(--text-faint)' }}>
            Not yet measured
          </span>
          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col">Claim</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">
                  Evidence
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Accuracy on people</td>
                <td className="muted">No study run</td>
                <td className="num">0 participants</td>
              </tr>
              <tr>
                <td>Inherited CNN usability</td>
                <td className="muted">Failed evaluation, blocked</td>
                <td className="num">3.85% top-1</td>
              </tr>
              <tr>
                <td>Target 19-sign vocabulary</td>
                <td className="muted">Structurally unreachable</td>
                <td className="num">17 / 19 need motion, two hands or body</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <hr className="rule" />

      {/* --------------------------------------------------------- pipeline */}
      <section className="page band" aria-labelledby="pipeline-title">
        <div className="split">
          <div className="stack-3">
            <span className="label">03 — Method</span>
            <h2 className="display-md" id="pipeline-title">
              Five steps, no hidden model.
            </h2>
            <p className="body-sm muted">
              Every frame takes the same path. The classifier is arithmetic on normalised
              coordinates, so the same handshape produces the same score — there is nothing to
              retrain and nothing to drift.
            </p>
            <Link className="btn btn-quiet" to="/method" style={{ justifySelf: 'start' }}>
              Read the method
            </Link>
          </div>

          <ol className="steps">
            <li>
              <div className="stack-2">
                <strong>Decode</strong>
                <span className="body-sm">JPEG or PNG to RGB, with size and pixel guards.</span>
              </div>
            </li>
            <li>
              <div className="stack-2">
                <strong>Locate</strong>
                <span className="body-sm">MediaPipe finds up to two hands; the highest-scoring one is kept.</span>
              </div>
            </li>
            <li>
              <div className="stack-2">
                <strong>Normalise</strong>
                <span className="body-sm">Aspect correction, palm centring, palm scaling, rotation.</span>
              </div>
            </li>
            <li>
              <div className="stack-2">
                <strong>Score</strong>
                <span className="body-sm">Twelve rule sets over extension, angle and pinch geometry.</span>
              </div>
            </li>
            <li>
              <div className="stack-2">
                <strong>Gate</strong>
                <span className="body-sm">Confidence and margin both decide; failure means no token.</span>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <hr className="rule" />

      {/* ------------------------------------------------------------- cta */}
      <section className="page band">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="display-md">Try it with your own hand.</h2>
          <Link className="btn btn-primary" to="/recognise">
            Open the workspace
          </Link>
        </div>
        <p className="body-sm faint" style={{ marginTop: 12, maxWidth: '62ch' }}>
          The camera stays on this device. Nothing is uploaded, and no frame is written to disk
          unless you explicitly enable the lab and grant consent.
        </p>
      </section>
    </main>
  )
}
