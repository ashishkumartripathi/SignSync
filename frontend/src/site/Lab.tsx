import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../lib/api'
import type { DatasetSummary } from '../lib/types'
import { useCamera } from '../lib/useCamera'
import { StateLine } from '../ui/kit'

type Gate = 'checking' | 'open' | 'disabled' | 'needs-token'

const LABELS = [
  'open_palm',
  'closed_fist',
  'thumbs_up',
  'thumbs_down',
  'ok_sign',
  'peace_sign',
  'pointing_index',
  'three_fingers',
  'four_fingers',
  'i_love_you',
  'call_me',
  'l_sign',
]

export default function Lab() {
  const camera = useCamera()
  const [token, setToken] = useState('')
  const [gate, setGate] = useState<Gate>('checking')
  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [consent, setConsent] = useState(false)
  const [datasetId, setDatasetId] = useState('local_custom')
  const [label, setLabel] = useState('open_palm')
  const [subject, setSubject] = useState('local_user')
  const [session, setSession] = useState('session_1')
  const [saving, setSaving] = useState(false)
  const [training, setTraining] = useState<string | null>(null)

  const load = useCallback(async () => {
    setGate('checking')
    setError(null)
    try {
      const data = await api.listDatasets({ operatorToken: token || undefined })
      setDatasets(data.datasets ?? [])
      setGate('open')
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'dataset_capture_disabled') {
          setGate('disabled')
          setDatasets([])
          return
        }
        if (err.code === 'operator_auth_required') {
          setGate('needs-token')
          setError(err.message)
          return
        }
        setError(err.message)
      } else {
        setError('The dataset service did not answer.')
      }
      setGate('disabled')
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const capture = async () => {
    const video = camera.videoRef.current
    if (!video || video.videoWidth === 0) {
      setError('The camera has no frame yet. Start it and wait for the preview.')
      return
    }
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const image = canvas.toDataURL('image/jpeg', 0.85)

    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const result = await api.saveDatasetSample(
        {
          dataset_id: datasetId,
          label,
          subject_id: subject,
          session_id: session,
          consent_granted: consent,
          image_base64: image,
        },
        { operatorToken: token || undefined },
      )
      setNotice(`Saved ${result.saved.label} (${result.saved.sample_id})`)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The sample could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const train = async (id: string) => {
    setTraining(id)
    setError(null)
    setNotice(null)
    try {
      const result = await api.trainDataset(
        id,
        { min_test_f1: 0.7, auto_promote: false },
        { operatorToken: token || undefined },
      )
      setNotice(
        result.validated
          ? `Training finished and passed the F1 floor. ${result.auto_promoted ? 'Promoted.' : 'Not promoted.'}`
          : 'Training finished below the F1 floor. The candidate was not promoted.',
      )
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Training failed.')
    } finally {
      setTraining(null)
    }
  }

  const captureReady = gate === 'open' && consent && camera.state === 'active' && !saving

  return (
    <main id="main">
      <div className="page band-tight">
        <div className="section-head">
          <div className="stack-2">
            <span className="label">Lab · operator</span>
            <h1 className="display-md">Consent-gated collection.</h1>
          </div>
          <StateLine
            tone={gate === 'open' ? 'ok' : gate === 'checking' ? 'idle' : 'warn'}
          >
            {gate === 'open' ? 'capture enabled' : gate === 'checking' ? 'checking' : 'capture disabled'}
          </StateLine>
        </div>

        <p className="lede" style={{ marginBottom: 24 }}>
          Samples are written to this machine only, and only after you tick consent. The server
          refuses every capture while <span className="mono">SIGNARY_ENABLE_DATA_CAPTURE</span> is
          false, and requires an operator token for any non-loopback client.
        </p>

        {gate === 'disabled' ? (
          <div className="notice" role="status">
            <div className="stack-2">
              <strong style={{ color: 'var(--text)' }}>Capture is disabled on this server.</strong>
              <span>
                Restart the backend with{' '}
                <span className="mono">SIGNARY_ENABLE_DATA_CAPTURE=true</span> to collect samples or
                train. Read-only registry inspection stays available on the Engine page.
              </span>
            </div>
          </div>
        ) : null}

        {gate === 'needs-token' ? (
          <div className="notice">
            This client is not on loopback, so an operator bearer token is required.
          </div>
        ) : null}

        {error ? (
          <div className="notice" style={{ marginTop: 16 }} role="alert">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="notice" data-tone="ok" style={{ marginTop: 16 }} role="status">
            {notice}
          </div>
        ) : null}

        <div className="workspace" style={{ marginTop: 24 }}>
          <section className="stack-3" aria-labelledby="capture">
            <h2 className="label" id="capture">
              Capture
            </h2>

            <div className="specimen">
              <video
                ref={camera.videoRef}
                playsInline
                muted
                aria-label="Camera preview for sample capture"
                style={{ objectFit: 'cover', background: '#000', width: '100%', height: '100%' }}
              />
              {camera.state !== 'active' ? (
                <div className="specimen-empty">
                  <span className="label">Camera off</span>
                  <p className="body-sm" style={{ maxWidth: '30ch' }}>
                    Start the camera to capture a sample. Nothing is recorded before you press
                    capture.
                  </p>
                </div>
              ) : null}
              <span className="corner corner-tl" />
              <span className="corner corner-tr" />
              <span className="corner corner-bl" />
              <span className="corner corner-br" />
            </div>

            {camera.message ? <div className="notice">{camera.message}</div> : null}

            <div className="toolbar">
              {camera.state === 'active' ? (
                <button type="button" className="btn btn-quiet" onClick={camera.stop}>
                  Stop camera
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => void camera.start()}>
                  Start camera
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void capture()}
                disabled={!captureReady}
              >
                {saving ? 'Saving…' : 'Capture sample'}
              </button>
            </div>

            <label className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                style={{ marginTop: 3, width: 16, height: 16 }}
              />
              <span className="body-sm">
                I consent to storing this hand sample locally under{' '}
                <span className="mono">backend/data/raw/</span> for dataset curation and evaluation.
                Capture stays disabled until this is ticked.
              </span>
            </label>
          </section>

          <section className="stack-3" aria-labelledby="labels">
            <h2 className="label" id="labels">
              Sample metadata
            </h2>

            <div className="stack-2">
              <label className="field-label" htmlFor="dataset-id">
                Dataset
              </label>
              <input
                id="dataset-id"
                className="field"
                value={datasetId}
                onChange={(event) => setDatasetId(event.target.value)}
                spellCheck={false}
              />
            </div>

            <div className="stack-2">
              <label className="field-label" htmlFor="label">
                Handshape label
              </label>
              <select
                id="label"
                className="field"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              >
                {LABELS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="split" style={{ gap: 16 }}>
              <div className="stack-2">
                <label className="field-label" htmlFor="subject">
                  Subject
                </label>
                <input
                  id="subject"
                  className="field"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                />
              </div>
              <div className="stack-2">
                <label className="field-label" htmlFor="session">
                  Session
                </label>
                <input
                  id="session"
                  className="field"
                  value={session}
                  onChange={(event) => setSession(event.target.value)}
                />
              </div>
            </div>

            <div className="stack-2">
              <label className="field-label" htmlFor="token">
                Operator token (only for non-loopback clients)
              </label>
              <input
                id="token"
                className="field"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
              />
              <p className="hint">Sent as a bearer token; never stored.</p>
            </div>

            <button type="button" className="btn btn-quiet" onClick={() => void load()}>
              Refresh datasets
            </button>
          </section>
        </div>

        <section style={{ marginTop: 56 }} aria-labelledby="datasets">
          <div className="section-head">
            <h2 className="label" id="datasets">
              Datasets
            </h2>
            <span className="label">{datasets.length} on disk</span>
          </div>

          {gate === 'checking' ? <p className="body-sm faint">Reading datasets…</p> : null}

          {gate !== 'checking' && datasets.length === 0 ? (
            <p className="body-sm faint">No datasets yet. Capture a sample to create one.</p>
          ) : null}

          {datasets.map((dataset) => (
            <div key={dataset.dataset_id} className="stack-3" style={{ paddingBottom: 24 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="stack-2">
                  <span className="mono" style={{ fontSize: 14 }}>
                    {dataset.dataset_id}
                  </span>
                  <span className="body-sm faint">
                    {dataset.total_samples} samples · {dataset.subject_count} subjects ·{' '}
                    {Object.keys(dataset.class_counts ?? {}).length} classes
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => void train(dataset.dataset_id)}
                  disabled={gate !== 'open' || training === dataset.dataset_id}
                >
                  {training === dataset.dataset_id ? 'Training…' : 'Train candidate'}
                </button>
              </div>

              <div className="plates" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                {Object.entries(dataset.class_counts ?? {}).map(([name, count]) => (
                  <div key={name} className="plate" style={{ minHeight: 0, gap: 6 }}>
                    <span className="plate-token">{name}</span>
                    <span className="num faint">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <p className="body-sm faint" style={{ marginTop: 24 }}>
          Training compares extra-trees, random forest and an RBF SVM, selects on validation, and
          registers a candidate that must clear an F1 floor before promotion. Nothing is promoted
          automatically here.
        </p>
      </div>
    </main>
  )
}
