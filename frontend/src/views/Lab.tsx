import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../lib/api'
import type { DatasetSummary } from '../lib/types'
import { useCamera } from '../lib/useCamera'
import { StateDot } from '../ui'

type Gate = 'checking' | 'open' | 'disabled' | 'needs-token'

const LABELS = [
  'open_palm', 'closed_fist', 'thumbs_up', 'thumbs_down', 'ok_sign', 'peace_sign',
  'pointing_index', 'three_fingers', 'four_fingers', 'i_love_you', 'call_me', 'l_sign',
]

export default function Lab() {
  const camera = useCamera()
  const [gate, setGate] = useState<Gate>('checking')
  const [token, setToken] = useState('')
  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [consent, setConsent] = useState(false)
  const [datasetId, setDatasetId] = useState('local_ds')
  const [label, setLabel] = useState(LABELS[0])
  const [subject, setSubject] = useState('subject_1')
  const [session, setSession] = useState('session_1')

  const load = useCallback(async () => {
    setGate('checking')
    setError(null)
    try {
      const data = await api.listDatasets({ operatorToken: token || undefined })
      setDatasets(data.datasets)
      setGate('open')
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      if (code === 'dataset_capture_disabled') setGate('disabled')
      else if (code === 'operator_auth_required') setGate('needs-token')
      else {
        setGate('disabled')
        setError(err instanceof ApiError ? err.message : 'The dataset API could not be reached.')
      }
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const capture = async () => {
    const video = camera.videoRef.current
    if (!video || !consent) return
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d')?.drawImage(video, 0, 0)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
      const result = await api.saveDatasetSample(
        {
          dataset_id: datasetId,
          label,
          subject_id: subject,
          session_id: session,
          consent_granted: consent,
          image_base64: dataUrl,
        },
        { operatorToken: token || undefined },
      )
      setNote(`Saved ${result.saved.label} as ${result.saved.sample_id} (${result.saved.handedness}).`)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The sample could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const train = async (id: string) => {
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      const result = await api.trainDataset(id, { min_test_f1: 0.7, auto_promote: false }, { operatorToken: token || undefined })
      setNote(
        `Training finished. validated=${result.validated} promoted=${result.auto_promoted} ` +
          `macroF1=${String(result.metrics?.macro_f1 ?? '—')}`,
      )
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Training failed.')
    } finally {
      setBusy(false)
    }
  }

  const ready = gate === 'open' && consent && camera.state === 'active'

  return (
    <main id="main" className="page">
      <div className="rowline" style={{ marginBottom: 14 }}>
        <div>
          <p className="kicker">05 · Lab</p>
          <h1 style={{ fontSize: 26, marginTop: 6 }}>Consent-controlled capture and training.</h1>
        </div>
        <button className="btn btn--sm" onClick={() => void load()}>Refresh</button>
      </div>

      <p className="lede" style={{ marginBottom: 18 }}>
        Captured frames are written to local disk only. The server refuses every sample without
        <span className="mono"> consent_granted: true</span>, and refuses the whole endpoint unless capture is
        enabled for the deployment.
      </p>

      {gate === 'checking' && <div className="notice">Checking the capture gate…</div>}

      {gate === 'disabled' && (
        <div className="notice notice--warn" role="status">
          <div>
            <strong>Capture is disabled on this server.</strong> The dataset API is not exposed, so no form
            is shown. Start the server with <span className="mono">SIGNARY_ENABLE_DATA_CAPTURE=true</span> to
            use this page on loopback.
          </div>
        </div>
      )}

      {gate === 'needs-token' && (
        <div className="stack-sm" style={{ maxWidth: 420 }}>
          <div className="notice notice--warn">
            This deployment requires an operator token for dataset access.
          </div>
          <div className="field">
            <label htmlFor="token">Operator token</label>
            <input
              id="token"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Bearer token"
            />
          </div>
          <button className="btn" onClick={() => void load()}>Re-check</button>
        </div>
      )}

      {gate === 'open' && (
        <div className="work" style={{ gridTemplateColumns: '320px minmax(0, 1fr)', minHeight: 0 }}>
          <section className="pane" aria-label="Capture form">
            <div className="pane-head">Capture</div>
            <div className="pane-body">
              <div className="field">
                <label htmlFor="dataset">Dataset</label>
                <input id="dataset" value={datasetId} onChange={(event) => setDatasetId(event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="label">Class</label>
                <select id="label" value={label} onChange={(event) => setLabel(event.target.value)}>
                  {LABELS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <div className="grid2" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="subject">Subject</label>
                  <input id="subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="session">Session</label>
                  <input id="session" value={session} onChange={(event) => setSession(event.target.value)} />
                </div>
              </div>

              <label className="check">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>
                  The person on camera has agreed to this capture being stored locally for evaluation. This
                  cannot be undone per sample.
                </span>
              </label>

              <div className="actions">
                <button
                  className="btn"
                  onClick={() => void (camera.state === 'active' ? camera.stop() : camera.start())}
                >
                  {camera.state === 'active' ? 'Stop camera' : 'Start camera'}
                </button>
                <button className="btn btn--primary" onClick={() => void capture()} disabled={!ready || busy}>
                  {busy ? 'Saving…' : 'Capture sample'}
                </button>
              </div>
              <div className="state">
                <StateDot state={camera.state === 'active' ? 'up' : 'checking'} />
                {camera.state === 'active' ? 'camera live' : 'camera idle'}
                {!consent && ' · consent required'}
              </div>
              {camera.message && <p className="small">{camera.message}</p>}
            </div>
          </section>

          <section className="pane" aria-label="Datasets">
            <div className="pane-head">
              <span>Datasets</span>
              <span>{datasets.length}</span>
            </div>
            <div className="pane-body">
              {datasets.length === 0 && <p className="small">No datasets on disk yet.</p>}
              {datasets.map((item) => (
                <div className="panel" key={item.dataset_id}>
                  <div className="rowline">
                    <strong className="mono">{item.dataset_id}</strong>
                    <span className="small">{item.total_samples} samples · {item.subject_count} subjects</span>
                  </div>
                  <div className="classline">
                    {Object.entries(item.class_counts ?? {}).map(([name, count]) => (
                      <span className="chip" key={name}>{name} {count}</span>
                    ))}
                  </div>
                  <div className="actions" style={{ marginTop: 10 }}>
                    <button className="btn btn--sm" onClick={() => void train(item.dataset_id)} disabled={busy}>
                      Train (F1 ≥ 0.70)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {note && <div className="notice notice--ok" role="status" style={{ marginTop: 12 }}>{note}</div>}
      {error && <div className="notice notice--err" role="alert" style={{ marginTop: 12 }}>{error}</div>}

      <p className="small" style={{ marginTop: 14 }}>
        Training is local scikit-learn work with a grouped split. A model that fails the F1 floor is written to
        the registry as failed and cannot be promoted.
      </p>
    </main>
  )
}
