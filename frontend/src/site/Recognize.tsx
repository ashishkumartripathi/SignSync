import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, api } from '../lib/api'
import { EDGES } from '../lib/handLandmarks'
import { STATUS_META, rejectionReason } from '../lib/status'
import type { Prediction } from '../lib/types'
import { useCamera } from '../lib/useCamera'
import { useRecognition } from '../lib/useRecognition'
import { useTranscript } from '../app/useTranscript'
import { Meter, StateLine, TONE_BY_STATUS } from '../ui/kit'

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (box) setSize({ width: box.width, height: box.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return { ref, size }
}

/** Map normalised landmarks into the letterboxed video rect. */
function Overlay({
  prediction,
  width,
  height,
}: {
  prediction: Prediction
  width: number
  height: number
}) {
  const points = prediction.hand?.landmarks
  const frame = prediction.frame
  if (!points || points.length < 21 || !frame?.width || !frame?.height || !width || !height) {
    return null
  }

  const scale = Math.min(width / frame.width, height / frame.height)
  const contentW = frame.width * scale
  const contentH = frame.height * scale
  const left = (width - contentW) / 2
  const top = (height - contentH) / 2

  return (
    <svg
      className="overlay"
      style={{ left, top, width: contentW, height: contentH, position: 'absolute' }}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {EDGES.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={points[a][0]}
          y1={points[a][1]}
          x2={points[b][0]}
          y2={points[b][1]}
          stroke="rgba(236,232,225,0.55)"
          strokeWidth="0.004"
        />
      ))}
      {points.map((point, index) => (
        <circle
          key={index}
          cx={point[0]}
          cy={point[1]}
          r={[4, 8, 12, 16, 20].includes(index) ? '0.011' : '0.006'}
          fill={[4, 8, 12, 16, 20].includes(index) ? '#e4572e' : '#ece8e1'}
        />
      ))}
    </svg>
  )
}

export default function Recognize() {
  const camera = useCamera()
  const transcript = useTranscript()
  const [paused, setPaused] = useState(false)
  const [upload, setUpload] = useState<Prediction | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const stage = useElementSize<HTMLDivElement>()

  const loop = useRecognition({
    videoRef: camera.videoRef,
    enabled: camera.state === 'active',
    paused,
    onResult: transcript.feed,
  })

  const prediction = camera.state === 'active' ? loop.prediction : upload
  const status = prediction?.status ?? null
  const meta = status ? STATUS_META[status] : null
  const reason = prediction ? rejectionReason(prediction.rejection?.reason) : null
  const word = prediction?.gesture?.display ?? null

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (event.key === 'Escape' && camera.state === 'active') {
        camera.stop()
        setPaused(false)
      }
      if (!typing && event.key.toLowerCase() === 'p' && camera.state === 'active') {
        setPaused((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [camera])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(transcript.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setUploadError(null)
    try {
      setUpload(await api.predictImage(file))
    } catch (error) {
      setUpload(null)
      setUploadError(
        error instanceof ApiError ? error.message : 'The image could not be read by the service.',
      )
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const readingTone = status ? TONE_BY_STATUS[status] : 'idle'
  const confidence = prediction?.confidence ?? 0

  const cameraHint = useMemo(() => {
    if (camera.state === 'active') return paused ? 'Camera paused' : 'Camera live'
    if (camera.state === 'requesting') return 'Requesting camera permission'
    if (camera.state === 'denied') return 'Camera permission blocked'
    return 'Camera idle'
  }, [camera.state, paused])

  return (
    <main id="main">
      <div className="page band-tight">
        <div className="section-head">
          <div className="stack-2">
            <span className="label">Workspace</span>
            <h1 className="display-md">Read one hand.</h1>
          </div>
          <Link className="btn btn-quiet" to="/reference">
            Reference
          </Link>
        </div>

        <div className="workspace">
          {/* ------------------------------------------------- specimen */}
          <section aria-labelledby="specimen-title">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <h2 className="label" id="specimen-title">
                Specimen
              </h2>
              <span className="label" aria-live="polite">
                {cameraHint}
              </span>
            </div>

            <div className="specimen" ref={stage.ref} style={{ aspectRatio: '4 / 3' }}>
              <video
                ref={camera.videoRef}
                playsInline
                muted
                aria-label="Live camera preview"
                style={{ objectFit: 'contain', background: '#000', width: '100%', height: '100%' }}
              />

              {camera.state === 'active' ? null : (
                <div className="specimen-empty">
                  <span className="label">No signal</span>
                  <p className="body-sm" style={{ maxWidth: '34ch' }}>
                    Start the camera, or load a still image. Nothing is uploaded from the live
                    preview.
                  </p>
                </div>
              )}

              {prediction && camera.state === 'active' ? (
                <Overlay prediction={prediction} width={stage.size.width} height={stage.size.height} />
              ) : null}

              <span className="corner corner-tl" />
              <span className="corner corner-tr" />
              <span className="corner corner-bl" />
              <span className="corner corner-br" />
            </div>

            {camera.message ? (
              <div style={{ marginTop: 12 }}>
                <div className="notice" data-tone="warn">
                  {camera.message}
                </div>
              </div>
            ) : null}

            {uploadError ? (
              <div style={{ marginTop: 12 }}>
                <div className="notice" data-tone="warn">
                  {uploadError}
                </div>
              </div>
            ) : null}

            <div className="toolbar">
              {camera.state === 'active' ? (
                <>
                  <button type="button" className="btn" onClick={() => setPaused((v) => !v)}>
                    {paused ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={camera.stop}>
                    Stop camera
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void camera.start()}
                  disabled={camera.state === 'requesting'}
                >
                  {camera.state === 'requesting' ? 'Requesting…' : 'Start camera'}
                </button>
              )}

              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? 'Reading…' : 'Load image'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp"
                hidden
                onChange={(event) => void onFile(event.target.files?.[0])}
              />
            </div>

            <dl className="readout">
              <div>
                <dt>Engine</dt>
                <dd>{prediction?.model?.engine ?? prediction?.model?.id ?? 'landmark_core'}</dd>
              </div>
              <div>
                <dt>Hand</dt>
                <dd>{prediction?.hand?.handedness ?? '—'}</dd>
              </div>
              <div>
                <dt>Latency</dt>
                <dd>{loop.latencyMs ? `${loop.latencyMs} ms` : prediction?.timing ? `${Math.round(prediction.timing.total)} ms` : '—'}</dd>
              </div>
              <div>
                <dt>Frames</dt>
                <dd>{camera.state === 'active' ? loop.framesSent : upload ? 'still' : '0'}</dd>
              </div>
            </dl>
          </section>

          {/* --------------------------------------------------- ledger */}
          <section className="ledger" aria-labelledby="ledger-title">
            <div className="ledger-head">
              <h2 className="label" id="ledger-title">
                Reading
              </h2>
              {meta && status ? (
                <StateLine tone={readingTone} aria-live="polite">
                  {meta.label}
                </StateLine>
              ) : (
                <span className="label">no frame read</span>
              )}
            </div>

            <div className="stack-2">
              <div className="ledger-word" aria-live="polite">
                {word ?? (status === 'no_hand' ? '—' : '·')}
              </div>
              <p className="body-sm faint">
                {meta
                  ? meta.description
                  : 'Point the camera at one hand, palm or back toward the lens, and hold the shape.'}
              </p>
            </div>

            <div className="stack-2">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="label">Confidence</span>
                <span className="num" style={{ fontSize: 13 }}>
                  {(confidence * 100).toFixed(1)}%
                </span>
              </div>
              <Meter value={confidence} tone={status === 'recognized' ? 'ok' : 'hold'} />
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="label">Margin</span>
                <span className="num" style={{ fontSize: 13 }}>
                  {((prediction?.margin ?? 0) * 100).toFixed(1)}%
                </span>
              </div>
              {reason ? <p className="body-sm faint">{reason}</p> : null}
            </div>

            {transcript.pendingLabel ? (
              <div className="pending">
                <span>confirming {transcript.pendingLabel}</span>
                <Meter value={transcript.pendingRatio} />
              </div>
            ) : null}

            {loop.error ? <div className="notice">{loop.error}</div> : null}

            <div className="stack-2" style={{ flex: 1 }}>
              <label className="label" htmlFor="ledger-text">
                Transcript
              </label>
              <textarea
                id="ledger-text"
                className="field ledger-text"
                value={transcript.text}
                onChange={(event) => transcript.setText(event.target.value)}
                placeholder="Confirmed handshapes appear here."
                rows={6}
                spellCheck={false}
                style={{ minHeight: 140 }}
              />
            </div>

            <div className="ledger-actions">
              <button type="button" className="btn btn-quiet" onClick={transcript.undo} disabled={!transcript.text}>
                Undo
              </button>
              <button type="button" className="btn btn-quiet" onClick={transcript.appendSpace} disabled={!transcript.text}>
                Space
              </button>
              <button type="button" className="btn btn-quiet" onClick={transcript.clear} disabled={!transcript.text}>
                Clear
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => void copy()} disabled={!transcript.text}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              {upload && upload.gesture ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => transcript.feed(upload)}
                >
                  Take “{upload.gesture.display}”
                </button>
              ) : null}
            </div>

            <p className="body-sm faint">
              A token is inserted only after three consecutive identical readings. Holding a word
              does not repeat it until you release the handshape.
            </p>
          </section>
        </div>

        <div className="notice" data-tone="info" style={{ marginTop: 24 }}>
          <strong style={{ color: 'var(--text)' }}>One hand, one frame.</strong> Motion signs,
          two-handed shapes, and grammatical context are outside this engine. Signs that need them
          will read as <em>uncertain</em> or <em>not in vocabulary</em> — that is the intended
          behaviour, not a fault.
        </div>
      </div>
    </main>
  )
}
