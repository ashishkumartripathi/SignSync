import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ApiStatus from '../components/ApiStatus'
import Logo from '../components/Logo'
import { ApiError, api } from '../lib/api'
import type { Prediction, RecognitionEngineName } from '../lib/types'
import { useCamera } from '../lib/useCamera'
import { useRecognition } from '../lib/useRecognition'
import RecognitionPanel from './RecognitionPanel'
import Stage from './Stage'
import TranscriptPanel from './TranscriptPanel'
import VocabularyStrip from './VocabularyStrip'
import { useTranscript } from './useTranscript'

interface HistoryEntry {
  id: number
  label: string
  display: string
  confidence: number
  at: number
}

const DEFAULT_THRESHOLDS = { confidence: 0.62, margin: 0.14 }

export default function RecognitionApp() {
  const [mode, setMode] = useState<'camera' | 'upload'>('camera')
  const [paused, setPaused] = useState(false)
  const [engine, setEngine] = useState<RecognitionEngineName>('landmark_core')
  const [mlAvailable, setMlAvailable] = useState(false)
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  const [uploadPreview, setUploadPreview] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const latestPrediction = useRef<Prediction | null>(null)
  const startGuard = useRef(false)
  const requestSeqRef = useRef(0)
  const uploadAbortRef = useRef<AbortController | null>(null)

  const camera = useCamera()
  const transcript = useTranscript()

  const onResult = useCallback(
    (result: Prediction) => {
      latestPrediction.current = result
      setPrediction(result)
      transcript.feed(result)
    },
    [transcript],
  )

  const loop = useRecognition({
    videoRef: camera.videoRef,
    enabled: mode === 'camera' && camera.state === 'active',
    paused,
    engine,
    fps: 4,
    onResult,
  })

  useEffect(() => {
    let cancelled = false
    api
      .modelInfo({ timeoutMs: 5000 })
      .then((info) => {
        if (cancelled) return
        setThresholds({
          confidence: info.decisionPolicy.confidenceThreshold,
          margin: info.decisionPolicy.marginThreshold,
        })
        const mlInfo = info.engines?.landmark_ml as { available?: boolean } | undefined
        setMlAvailable(Boolean(mlInfo?.available))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (mode !== 'camera') return
    if (camera.state !== 'idle' && camera.state !== 'denied' && camera.state !== 'error') return
    if (startGuard.current) return
    startGuard.current = true
    void camera.start().finally(() => {
      window.setTimeout(() => {
        startGuard.current = false
      }, 800)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    if (mode === 'upload') {
      camera.stop()
      setPaused(false)
      transcript.resetPending()
      setPrediction(null)
      latestPrediction.current = null
    } else {
      uploadAbortRef.current?.abort()
      uploadAbortRef.current = null
      requestSeqRef.current += 1
      setUploading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    const event = transcript.lastEvent
    if (!event || event.kind === 'delete' || event.kind === 'space') return
    setHistory((previous) => {
      if (previous[0]?.label === event.label && event.at - previous[0].at < 1200) return previous
      const entry: HistoryEntry = {
        id: event.at,
        label: event.label,
        display: event.display,
        confidence: latestPrediction.current?.confidence ?? 0,
        at: event.at,
      }
      return [entry, ...previous].slice(0, 12)
    })
  }, [transcript.lastEvent])

  const pickFile = useCallback(() => fileInputRef.current?.click(), [])

  const runUpload = useCallback(async (file: File) => {
    setUploadError(null)
    if (!file.type.startsWith('image/')) {
      setUploadError('That file is not an image. Use PNG, JPEG, WebP or BMP.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('That image is larger than the 8 MB limit. Resize it and try again.')
      return
    }
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller
    requestSeqRef.current += 1
    const seq = requestSeqRef.current

    const url = URL.createObjectURL(file)
    setUploadPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous)
      return url
    })
    setUploading(true)
    try {
      const result = await api.predictImage(file, { engine, signal: controller.signal })
      if (seq !== requestSeqRef.current) return
      latestPrediction.current = result
      setPrediction(result)
      transcript.feed(result)
    } catch (error) {
      if ((error as DOMException)?.name === 'AbortError' || seq !== requestSeqRef.current) return
      setUploadError(
        error instanceof ApiError
          ? `${error.message}${error.requestId ? ` (request ${error.requestId.slice(0, 8)})` : ''}`
          : 'The image could not be processed.',
      )
    } finally {
      if (seq === requestSeqRef.current) setUploading(false)
    }
  }, [engine, transcript])

  const clearUpload = useCallback(() => {
    uploadAbortRef.current?.abort()
    uploadAbortRef.current = null
    requestSeqRef.current += 1
    setUploadPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous)
      return null
    })
    setPrediction(null)
    setUploadError(null)
    setUploading(false)
    transcript.resetPending()
  }, [transcript])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev
      if (next) transcript.resetPending()
      return next
    })
  }, [transcript])

  useEffect(
    () => () => {
      if (uploadPreview) URL.revokeObjectURL(uploadPreview)
    },
    [uploadPreview],
  )

  const stageError = mode === 'upload' ? uploadError : loop.error
  const activeLabel = prediction?.gesture?.label ?? null

  return (
    <div className="min-h-screen bg-canvas text-ivory">
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="container-page flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" aria-label="SignSync home">
              <Logo size={26} />
            </Link>
            <span className="hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-ivory-muted sm:block">
              Workspace
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ApiStatus className="hidden md:inline-flex" />
            <label className="sr-only" htmlFor="engine-select">Recognition engine</label>
            <select
              id="engine-select"
              value={engine}
              onChange={(e) => {
                uploadAbortRef.current?.abort()
                requestSeqRef.current += 1
                setEngine(e.target.value as RecognitionEngineName)
                setPrediction(null)
                transcript.resetPending()
              }}
              className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-ivory focus:border-accent focus:outline-none"
            >
              <option value="landmark_core">Landmark Core · 12 Handshapes (Geometry)</option>
              <option value="landmark_ml" disabled={!mlAvailable}>
                Landmark ML {mlAvailable ? '(Trained Active)' : '(Untrained)'}
              </option>
              <option value="asl_cnn">ASL CNN · Failed Eval 3.85% (Diagnostic Only)</option>
            </select>
            <div className="flex rounded-full border border-line bg-surface p-0.5" role="tablist" aria-label="Input mode">
              {(['camera', 'upload'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={mode === value}
                  onClick={() => setMode(value)}
                  className={`rounded-full px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] transition-colors ${
                    mode === value ? 'bg-accent text-ivory' : 'text-ivory-muted hover:text-ivory'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            <Link to="/dataset" className="btn-quiet !px-2.5 !py-1.5 !text-[11.5px]">
              Dataset Lab
            </Link>
            <Link to="/" className="btn-quiet !px-2.5 !py-1.5 !text-[11.5px]">
              Home
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="container-page py-6">
        {engine === 'asl_cnn' && (
          <div role="alert" className="mb-4 rounded-xl border border-status-danger/40 bg-status-danger-soft px-4 py-3 text-xs text-status-danger">
            <strong>Diagnostic mode only — Unusable model:</strong> <code>signary-cnn-v1</code> scored <strong>3.85% top-1 accuracy (1/26, chance-level)</strong> on external evaluation and is blocked from promotion. Do not rely on its outputs.
          </div>
        )}
        {engine === 'landmark_core' && (
          <div className="mb-4 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ivory-muted">
            <strong className="text-ivory">Active baseline:</strong> <code>signary-landmark-core-v1</code> uses deterministic geometry over 21 MediaPipe landmarks (12 static handshape classes). Not a trained model; no human accuracy has been measured.
          </div>
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)]">
          <div className="grid gap-4">
            <Stage
              camera={camera}
              prediction={prediction}
              mode={mode}
              paused={paused}
              uploadedPreview={uploadPreview}
              uploading={uploading}
              error={stageError}
              onTogglePause={togglePause}
              onPickFile={pickFile}
              onClearUpload={clearUpload}
              onRequestCamera={() => {
                setPaused(false)
                void camera.start()
              }}
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="Frames classified" value={mode === 'camera' ? String(loop.framesSent) : prediction ? '1' : '0'} />
              <Metric
                label="Latency (client)"
                value={mode === 'camera' ? (loop.latencyMs ? `${loop.latencyMs} ms` : '—') : prediction ? `${prediction.timing.total.toFixed(0)} ms` : '—'}
              />
              <Metric
                label="Model"
                value={prediction ? `${prediction.model.id.replace('signary-', '')} v${prediction.model.version}` : 'awaiting input'}
                mono
              />
            </div>

            <VocabularyStrip activeLabel={activeLabel} engine={engine} />
          </div>

          <div className="grid gap-4">
            <RecognitionPanel
              prediction={prediction}
              pendingRatio={transcript.pendingRatio}
              pendingLabel={transcript.pendingLabel}
              holding={transcript.holding}
              confidenceThreshold={thresholds.confidence}
              marginThreshold={thresholds.margin}
            />

            <TranscriptPanel
              text={transcript.text}
              onChange={transcript.setText}
              onUndo={transcript.undo}
              onClear={transcript.clear}
              onSpace={transcript.appendSpace}
              lastEvent={transcript.lastEvent}
            />

            <section className="rounded-xl2 border border-line bg-surface p-5 shadow-card" aria-labelledby="history-heading">
              <div className="flex items-center justify-between">
                <h2 id="history-heading" className="label-mono">
                  Session history
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ivory-faint">
                  {history.length} committed
                </span>
              </div>
              {history.length === 0 ? (
                <p className="mt-3 text-[11.5px] leading-relaxed text-ivory-muted">
                  Committed handshape tokens appear here as you hold a shape. Nothing commits until
                  three consecutive frames match.
                </p>
              ) : (
                <ul className="mt-3 grid gap-1.5">
                  {history.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-inset px-2.5 py-1.5">
                      <span className="flex items-center gap-2.5">
                        <span className="font-display text-[1.05rem] leading-none text-ivory">{entry.display}</span>
                        <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ivory-faint">
                          {new Date(performance.timeOrigin + entry.at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-status-ok">{(entry.confidence * 100).toFixed(0)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        <p className="mt-8 border-t border-line pt-4 text-[11px] leading-relaxed text-ivory-faint">
          SignSync matches <strong className="font-medium text-ivory-muted">twelve static handshapes</strong> using
          deterministic geometry over 21 landmarks. It is not a trained ML model, not validated for ASL/ISL sign
          language fluency, and retains zero camera frames during inference.
        </p>
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void runUpload(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}

function Metric({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
      <span className="label-mono">{label}</span>
      <p className={`mt-1 truncate text-[0.9rem] text-ivory ${mono ? 'font-mono text-[0.78rem]' : 'tabular'}`}>{value}</p>
    </div>
  )
}
