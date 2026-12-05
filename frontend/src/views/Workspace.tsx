import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, api } from '../lib/api'
import { EDGES } from '../lib/handLandmarks'
import { STATUS_META, rejectionReason } from '../lib/status'
import type { Prediction } from '../lib/types'
import { useCamera } from '../lib/useCamera'
import { useRecognition } from '../lib/useRecognition'
import { useTranscript } from '../app/useTranscript'
import { Meter, StateDot } from '../ui'

type Source = 'camera' | 'image'

interface LogLine {
  n: number
  word: string
  conf: string
  reject: boolean
}

const TONE: Record<string, 'ok' | 'warn'> = {
  recognized: 'ok',
  uncertain: 'warn',
  unknown: 'warn',
}

export default function Workspace() {
  const camera = useCamera()
  const transcript = useTranscript()

  /* Explicit teardown so a route change cannot leave the stream running. The
     hook also stops tracks on unmount; stop() is idempotent. */
  const stopRef = useRef(camera.stop)
  stopRef.current = camera.stop
  useEffect(() => () => stopRef.current(), [])
  const [source, setSource] = useState<Source>('camera')
  const [paused, setPaused] = useState(false)
  const [latest, setLatest] = useState<Prediction | null>(null)
  const [log, setLog] = useState<LogLine[]>([])
  const [upload, setUpload] = useState<Prediction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })

  useRecognition({
    videoRef: camera.videoRef,
    enabled: camera.state === 'active',
    paused: paused || source !== 'camera',
    onResult: (prediction) => {
      setLatest(prediction)
      transcript.feed(prediction)
      setLog((previous) => {
        const word = prediction.gesture?.display ?? prediction.status
        const conf = typeof prediction.confidence === 'number' ? prediction.confidence.toFixed(2) : '—'
        const last = previous[previous.length - 1]
        if (last && last.word === word) return previous
        return [...previous.slice(-7), { n: (last?.n ?? 0) + 1, word, conf, reject: prediction.status !== 'recognized' }]
      })
    },
  })

  useEffect(() => {
    const element = viewRef.current
    if (!element) return
    const read = () => setBox({ w: element.clientWidth, h: element.clientHeight })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') camera.stop()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [camera])

  const reading = source === 'image' ? upload : latest
  const meta = reading ? STATUS_META[reading.status] : null
  const reason = reading ? rejectionReason(reading.rejection?.reason) : null
  const word = reading?.gesture?.display ?? null
  const confidence = reading?.confidence ?? 0

  const overlay = useMemo(() => {
    if (source !== 'camera' || !latest?.hand?.landmarks || !latest.frame || !box.w || !box.h) return null
    const vw = latest.frame.width
    const vh = latest.frame.height
    if (!vw || !vh) return null
    const scale = Math.min(box.w / vw, box.h / vh)
    return {
      left: (box.w - vw * scale) / 2,
      top: (box.h - vh * scale) / 2,
      width: vw * scale,
      height: vh * scale,
      points: latest.hand.landmarks,
    }
  }, [latest, box, source])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const prediction = await api.predictImage(file)
      setUpload(prediction)
      setSource('image')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The image could not be read.')
      setUpload(null)
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(transcript.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      setError('Clipboard access was refused by the browser.')
    }
  }

  return (
    <main id="main" className="page">
      <div className="rowline" style={{ marginBottom: 14 }}>
        <div>
          <p className="kicker">01 · Workspace</p>
          <h1 style={{ fontSize: 26, marginTop: 6 }}>Read one hand into text.</h1>
        </div>
        <div className="actions">
          <span className="state" aria-live="polite">
            <StateDot state={camera.state === 'active' ? 'up' : camera.state === 'error' ? 'down' : 'checking'} />
            {camera.state === 'active' ? 'camera live' : camera.state}
          </span>
        </div>
      </div>

      <div className="work">
        <section className="pane" aria-label="Source and constraints">
          <div className="pane-head">Source</div>
          <div className="pane-body">
            <div className="field">
              <label htmlFor="source">Input</label>
              <select
                id="source"
                value={source}
                onChange={(event) => setSource(event.target.value as Source)}
              >
                <option value="camera">Camera</option>
                <option value="image">Still image</option>
              </select>
            </div>

            {source === 'camera' ? (
              <div className="stack-sm">
                <button
                  className="btn btn--primary"
                  onClick={() => void (camera.state === 'active' ? camera.stop() : camera.start())}
                  disabled={camera.state === 'requesting'}
                >
                  {camera.state === 'active' ? 'Stop camera' : camera.state === 'requesting' ? 'Requesting…' : 'Start camera'}
                </button>
                <button
                  className="btn"
                  onClick={() => setPaused((value) => !value)}
                  disabled={camera.state !== 'active'}
                  aria-pressed={paused}
                >
                  {paused ? 'Resume frames' : 'Pause frames'}
                </button>
              </div>
            ) : (
              <div className="stack-sm">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="skip"
                  id="image-input"
                  onChange={(event) => void onFile(event.target.files?.[0])}
                />
                <button className="btn btn--primary" onClick={() => fileInput.current?.click()} disabled={busy}>
                  {busy ? 'Reading…' : 'Choose image'}
                </button>
              </div>
            )}

            {camera.message && <p className="small">{camera.message}</p>}

            <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '4px 0' }} />
            <dl style={{ margin: 0, display: 'grid', gap: 8, fontFamily: 'var(--mono)', fontSize: 11 }}>
              <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>conf gate</dt><dd style={{ margin: 0 }}>0.62</dd></div>
              <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>margin gate</dt><dd style={{ margin: 0 }}>0.14</dd></div>
              <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>hands read</dt><dd style={{ margin: 0 }}>1 of 2</dd></div>
              <div className="rowline"><dt style={{ color: 'var(--ink-3)' }}>engine</dt><dd style={{ margin: 0 }}>landmark_core</dd></div>
            </dl>
            <p className="small" style={{ marginTop: 'auto' }}>
              Frames are decoded in memory and never stored. Esc stops the camera.
            </p>
          </div>
        </section>

        <section className="pane" aria-label="Viewfinder">
          <div className="pane-head">
            <span>Viewfinder</span>
            <span>
              {source === 'image'
                ? 'still image'
                : camera.state === 'active'
                  ? paused ? 'paused' : 'live'
                  : camera.state}
            </span>
          </div>
          <div className="view" ref={viewRef}>
            {source === 'camera' && (
              <video ref={camera.videoRef} playsInline muted autoPlay aria-label="Camera preview" />
            )}
            {overlay && (
              <svg
                className="overlay"
                style={{ left: overlay.left, top: overlay.top, width: overlay.width, height: overlay.height }}
                viewBox="0 0 1 1"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {EDGES.map(([a, b]) => (
                  <line
                    key={`${a}-${b}`}
                    x1={overlay.points[a][0]}
                    y1={overlay.points[a][1]}
                    x2={overlay.points[b][0]}
                    y2={overlay.points[b][1]}
                  />
                ))}
                {overlay.points.map((point, index) => (
                  <circle key={index} cx={point[0]} cy={point[1]} r={0.004} />
                ))}
              </svg>
            )}
            {(source === 'image' || (camera.state !== 'active' && source === 'camera')) && (
              <div className="view-empty">
                {source === 'image'
                  ? upload
                    ? 'Still image read. Landmarks are not stored.'
                    : 'Choose an image to read one hand.'
                  : 'No camera stream. Start the camera to read a hand.'}
              </div>
            )}
            <span className="corner tl" aria-hidden="true" />
            <span className="corner tr" aria-hidden="true" />
            <span className="corner bl" aria-hidden="true" />
            <span className="corner br" aria-hidden="true" />
          </div>

          <div className="readout">
            <div>state<b>{reading?.status ?? '—'}</b></div>
            <div>token<b>{word ?? '—'}</b></div>
            <div>confidence<b>{reading ? confidence.toFixed(3) : '—'}</b></div>
            <div>latency<b>{reading?.timing?.total ? `${Math.round(reading.timing.total)} ms` : '—'}</b></div>
          </div>
        </section>

        <section className="pane pane--tape" aria-label="Reading and transcript">
          <div className="pane-head">
            <span>Tape</span>
            <span>{transcript.text.length} chars</span>
          </div>
          <div className="pane-body" style={{ gap: 10 }}>
            <div className="stack-sm">
              <div className="stack-sm" style={{ gap: 4 }}>
                <span className="kicker">Reading</span>
                <strong style={{ fontSize: 20 }}>{word ?? 'No reading'}</strong>
                <span className="small">{meta?.description ?? 'Nothing has been read yet.'}</span>
              </div>
              <Meter value={confidence} tone={TONE[reading?.status ?? ''] ?? 'warn'} />
              {reason && <p className="small" style={{ color: 'var(--amber)' }}>{reason}</p>}
            </div>

            <div className="tape">
              <div className="tape-log" aria-live="polite" aria-label="Recent state changes">
                {log.length === 0 && <p className="tape-idle">No frames read yet.</p>}
                {log.map((line) => (
                  <div key={line.n} className={`tape-line${line.reject ? ' tape-line--reject' : ''}`}>
                    <span className="t">{String(line.n).padStart(2, '0')}</span>
                    <span className="tok">{line.word}</span>
                    <span className="conf">{line.conf}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="ledger">Transcript</label>
              <textarea
                id="ledger"
                rows={4}
                value={transcript.text}
                onChange={(event) => transcript.setText(event.target.value)}
                placeholder="Committed tokens appear here. Edit freely."
              />
            </div>

            <div className="actions">
              <button className="btn btn--sm" onClick={transcript.undo} disabled={!transcript.text}>Undo</button>
              <button className="btn btn--sm" onClick={transcript.appendSpace} disabled={!transcript.text}>Space</button>
              <button className="btn btn--sm" onClick={transcript.clear} disabled={!transcript.text}>Clear</button>
              <button className="btn btn--sm" onClick={() => void copy()} disabled={!transcript.text}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              {source === 'image' && upload?.gesture && (
                <button
                  className="btn btn--sm btn--primary actions-end"
                  onClick={() => transcript.feed(upload)}
                >
                  Append reading
                </button>
              )}
            </div>

            {error && <div className="notice notice--err" role="alert">{error}</div>}
          </div>
        </section>
      </div>

      <p className="small" style={{ marginTop: 14 }}>
        A reading is a measurement, not a translation. Motion, two-handed signs and grammar are outside
        this engine — see <Link to="/guide" style={{ color: 'var(--blue)' }}>Method</Link>.
      </p>
    </main>
  )
}
