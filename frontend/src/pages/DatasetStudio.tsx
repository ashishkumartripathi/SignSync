import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { ApiError, api } from '../lib/api'
import type {
  AuditEventsResponse,
  ConsentPurpose,
  ConsentStatusResponse,
  DatasetSummary,
  GestureEntry,
  ModelRegistryManifest,
  RetentionPurgeResponse,
} from '../lib/types'

export default function DatasetStudio() {
  const [consentGranted, setConsentGranted] = useState(false)
  const [operatorToken, setOperatorToken] = useState('')
  const [datasetId, setDatasetId] = useState('local_custom')
  const [label, setLabel] = useState('open_palm')
  const [subjectId, setSubjectId] = useState('user_1')
  const [sessionId, setSessionId] = useState('session_1')
  const [consentPurpose, setConsentPurpose] = useState<ConsentPurpose>('landmark_training')

  const [gestures, setGestures] = useState<GestureEntry[]>([])
  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [manifest, setManifest] = useState<ModelRegistryManifest | null>(null)
  const [captureEnabled, setCaptureEnabled] = useState(true)
  const [cameraActive, setCameraActive] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [trainingReport, setTrainingReport] = useState<Record<string, unknown> | null>(null)
  const [isTraining, setIsTraining] = useState(false)
  const [consentStatus, setConsentStatus] = useState<ConsentStatusResponse | null>(null)
  const [retentionReport, setRetentionReport] = useState<RetentionPurgeResponse | null>(null)
  const [auditReport, setAuditReport] = useState<AuditEventsResponse | null>(null)
  const [pendingAction, setPendingAction] = useState<'withdraw' | 'purge_live' | null>(null)
  const [pendingDeleteSampleId, setPendingDeleteSampleId] = useState<string | null>(null)
  const [privacyBusy, setPrivacyBusy] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const refreshAll = useCallback(async () => {
    try {
      const [reg, vocab] = await Promise.all([
        api.models(),
        api.vocabulary({ engine: 'landmark_core' }),
      ])
      setManifest(reg)
      setGestures(vocab.gestures)
    } catch {
      setFeedback({ kind: 'err', text: 'Failed to load model registry and vocabulary.' })
    }

    try {
      const ds = await api.listDatasets({ operatorToken: operatorToken || undefined })
      setDatasets(ds.datasets)
      setCaptureEnabled(true)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'dataset_capture_disabled') {
        setCaptureEnabled(false)
      } else if (err instanceof ApiError && err.code === 'operator_auth_required') {
        setFeedback({ kind: 'err', text: err.message })
      }
    }
  }, [operatorToken])

  useEffect(() => {
    void refreshAll()
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [refreshAll])

  const toggleCamera = async () => {
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      setCameraActive(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCameraActive(true)
    } catch {
      setFeedback({ kind: 'err', text: 'Could not open webcam for sample capture.' })
    }
  }

  const submitBase64Sample = async (b64: string) => {
    setFeedback(null)
    try {
      const res = await api.saveDatasetSample(
        {
          dataset_id: datasetId,
          label,
          subject_id: subjectId,
          session_id: sessionId,
          consent_granted: consentGranted,
          consent_purpose: consentPurpose,
          image_base64: b64,
        },
        { operatorToken: operatorToken || undefined },
      )
      setFeedback({
        kind: 'ok',
        text: `Saved ${res.saved.sample_id} (${res.saved.handedness} hand) to '${datasetId}'.`,
      })
      await refreshAll()
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Sample capture failed.',
      })
    }
  }

  const handleCaptureFrame = async () => {
    const video = videoRef.current
    if (!video || video.readyState < 2) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    await submitBase64Sample(canvas.toDataURL('image/png'))
  }

  const handleUploadSample = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void submitBase64Sample(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleTrain = async () => {
    setIsTraining(true)
    setFeedback(null)
    try {
      const res = await api.trainDataset(
        datasetId,
        { min_test_f1: 0.7, auto_promote: false },
        { operatorToken: operatorToken || undefined },
      )
      setTrainingReport(res.metrics)
      setFeedback({
        kind: res.validated ? 'ok' : 'err',
        text: res.validated
          ? 'Training complete. Validation gate passed — review metrics before promoting.'
          : 'Training complete, but model failed the F1 gate and cannot be promoted.',
      })
      await refreshAll()
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Training failed.',
      })
    } finally {
      setIsTraining(false)
    }
  }

  const handleInspectConsent = async () => {
    setPrivacyBusy(true)
    setFeedback(null)
    try {
      const status = await api.getConsentStatus(subjectId, datasetId || undefined, {
        operatorToken: operatorToken || undefined,
      })
      setConsentStatus(status)
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to inspect subject consent.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const handleWithdrawAndDelete = async () => {
    setPrivacyBusy(true)
    setFeedback(null)
    try {
      const res = await api.withdrawConsent(
        {
          subject_id: subjectId,
          dataset_id: datasetId || undefined,
          delete_existing_data: true,
          reason: 'operator_panel_request',
        },
        { operatorToken: operatorToken || undefined },
      )
      setPendingAction(null)
      const deletedCount = res.deletion?.deleted_samples ?? 0
      setFeedback({
        kind: 'ok',
        text: `Consent withdrawn for '${subjectId}' (${deletedCount} sample(s) deleted; retrain models to remove derived weights).`,
      })
      await Promise.all([refreshAll(), handleInspectConsent()])
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Consent withdrawal failed.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const handleRetentionPurge = async (dryRun: boolean) => {
    setPrivacyBusy(true)
    setFeedback(null)
    try {
      const res = await api.purgeRetention(
        { dataset_id: datasetId || undefined, dry_run: dryRun },
        { operatorToken: operatorToken || undefined },
      )
      setRetentionReport(res)
      if (!dryRun) {
        setPendingAction(null)
      }
      setFeedback({
        kind: 'ok',
        text: dryRun
          ? `Dry run: ${res.expired_samples} expired sample(s) found (${res.malformed_timestamp_count} malformed timestamp(s)).`
          : `Purged ${res.deleted_samples} expired sample(s) and ${res.deleted_images} image(s).`,
      })
      if (!dryRun) {
        await refreshAll()
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Retention check failed.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const handleDeleteSample = async (sampleId: string) => {
    setPrivacyBusy(true)
    setFeedback(null)
    try {
      const res = await api.deleteSample(datasetId, sampleId, {
        operatorToken: operatorToken || undefined,
      })
      setPendingDeleteSampleId(null)
      setFeedback({
        kind: 'ok',
        text: `Deleted sample ${res.deleted.sample_id} (${res.deleted.deleted_samples} row removed).`,
      })
      await refreshAll()
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Sample deletion failed.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const handleLoadAudit = async () => {
    setPrivacyBusy(true)
    setFeedback(null)
    try {
      const res = await api.getAuditEvents(20, { operatorToken: operatorToken || undefined })
      setAuditReport(res)
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to load audit log.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const currentDataset = datasets.find((d) => d.dataset_id === datasetId)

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
              Dataset Lab & Model Registry
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/app" className="btn-quiet !px-2.5 !py-1.5 !text-[11.5px]">
              Workspace
            </Link>
            <Link to="/" className="btn-quiet !px-2.5 !py-1.5 !text-[11.5px]">
              Home
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="container-page space-y-6 py-8">
        <section className="rounded-xl2 border border-line bg-surface p-6 shadow-card">
          <span className="eyebrow text-accent">Operator-Gated Local Curation</span>
          <h1 className="mt-2 font-display text-3xl text-ivory">Dataset Collection & Registry</h1>
          <p className="mt-2 max-w-[68ch] text-sm text-ivory-muted">
            Dataset capture and training endpoints are disabled by default (
            <code>SIGNARY_ENABLE_DATA_CAPTURE=false</code>) and restricted to loopback or an
            authenticated operator token. Live recognition never persists camera frames.
          </p>

          {!captureEnabled && (
            <div className="mt-4 rounded-xl border border-status-warn/40 bg-status-warn-soft px-4 py-3 text-xs text-status-warn">
              <strong>Dataset capture disabled on server:</strong> Restart the backend with{' '}
              <code>SIGNARY_ENABLE_DATA_CAPTURE=true</code> (and optionally{' '}
              <code>SIGNARY_OPERATOR_TOKEN</code> for non-local operators) to collect samples or train.
              Read-only model registry inspection remains available below.
            </div>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-surface-inset p-3.5 text-xs text-ivory-soft">
              <input
                type="checkbox"
                checked={consentGranted}
                onChange={(e) => setConsentGranted(e.target.checked)}
                className="mt-0.5 rounded border-line-strong bg-canvas text-accent focus:ring-accent"
              />
              <span>
                <strong>Explicit local consent:</strong> I consent to storing captured hand samples
                locally under <code>backend/data/raw/</code> for dataset curation and evaluation.
              </span>
            </label>

            <div className="rounded-xl border border-line bg-surface-inset p-3.5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ivory-muted">
                Operator Bearer Token (optional on localhost)
              </label>
              <input
                type="password"
                value={operatorToken}
                onChange={(e) => setOperatorToken(e.target.value)}
                placeholder="SIGNARY_OPERATOR_TOKEN"
                className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ivory placeholder:text-ivory-faint focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs ${
              feedback.kind === 'ok'
                ? 'border-status-ok/40 bg-status-ok-soft text-status-ok'
                : 'border-status-danger/40 bg-status-danger-soft text-status-danger'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-xl2 border border-line bg-surface p-6 shadow-card">
            <h2 className="font-display text-xl text-ivory">1. Controlled Sample Capture</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label-mono">Dataset ID</label>
                <input
                  value={datasetId}
                  onChange={(e) => setDatasetId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-ivory focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="label-mono">Handshape Label</label>
                <select
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-inset px-3 py-2 text-xs text-ivory focus:border-accent focus:outline-none"
                >
                  {gestures.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label} ({g.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-mono">Subject ID</label>
                <input
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-ivory focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="label-mono">Session ID</label>
                <input
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-ivory focus:border-accent focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label-mono">Consent Purpose</label>
                <select
                  value={consentPurpose}
                  onChange={(e) => setConsentPurpose(e.target.value as ConsentPurpose)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-inset px-3 py-2 font-mono text-xs text-ivory focus:border-accent focus:outline-none"
                >
                  <option value="landmark_training">landmark_training</option>
                  <option value="gesture_evaluation">gesture_evaluation</option>
                  <option value="temporal_training">temporal_training</option>
                </select>
              </div>
            </div>

            <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-canvas">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && (
                <div className="flex h-full items-center justify-center px-4 text-center text-xs text-ivory-faint">
                  Camera off — start camera or upload a sample image below
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={toggleCamera} className="btn-quiet">
                {cameraActive ? 'Stop camera' : 'Start camera'}
              </button>
              <button
                type="button"
                disabled={!cameraActive || !consentGranted || !captureEnabled}
                onClick={handleCaptureFrame}
                className="btn-primary disabled:opacity-40"
              >
                Capture sample
              </button>
              <label
                className={`btn-quiet ${
                  consentGranted && captureEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'
                }`}
              >
                Upload sample
                <input
                  type="file"
                  disabled={!consentGranted || !captureEnabled}
                  accept="image/png,image/jpeg,image/webp,image/bmp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleUploadSample(f)
                    e.currentTarget.value = ''
                  }}
                />
              </label>
            </div>
          </section>

          <section className="space-y-6">
            <div className="rounded-xl2 border border-line bg-surface p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl text-ivory">2. Group-Split Training</h2>
                <button
                  type="button"
                  disabled={
                    isTraining ||
                    !captureEnabled ||
                    !currentDataset ||
                    currentDataset.total_samples < 6
                  }
                  onClick={handleTrain}
                  className="btn-primary !px-4 !py-2 !text-xs disabled:opacity-40"
                >
                  {isTraining ? 'Training…' : 'Train & evaluate'}
                </button>
              </div>
              {currentDataset && currentDataset.total_samples > 0 ? (
                <div className="mt-3 space-y-2 text-xs">
                  <div className="font-mono text-ivory-muted">
                    Samples: {currentDataset.total_samples} · Subjects: {currentDataset.subject_count}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(currentDataset.class_counts).map(([cls, count]) => (
                      <span key={cls} className="rounded border border-line bg-surface-inset px-2 py-0.5 font-mono text-ivory-soft">
                        {cls}: {count}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-ivory-muted">
                  No local samples recorded for <code>{datasetId}</code>.
                </p>
              )}
              {trainingReport && (
                <div className="mt-3 rounded-xl border border-line bg-surface-inset p-3 font-mono text-[11px] text-ivory-soft">
                  <div>Accuracy: {String(trainingReport.accuracy ?? 'n/a')}</div>
                  <div>Macro F1: {String(trainingReport.macro_f1 ?? 'n/a')}</div>
                  <div>OOD FAR: {String(trainingReport.ood_false_acceptance_rate ?? 'n/a')}</div>
                </div>
              )}
            </div>

            <div className="rounded-xl2 border border-line bg-surface p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl text-ivory">3. Model Registry</h2>
                <button
                  type="button"
                  disabled={!captureEnabled}
                  onClick={async () => {
                    try {
                      await api.rollbackModel('landmark_ml', {
                        operatorToken: operatorToken || undefined,
                      })
                      setFeedback({ kind: 'ok', text: 'Rolled back landmark_ml.' })
                      await refreshAll()
                    } catch (err) {
                      setFeedback({
                        kind: 'err',
                        text: err instanceof ApiError ? err.message : 'Rollback unavailable.',
                      })
                    }
                  }}
                  className="btn-quiet !text-xs disabled:opacity-40"
                >
                  Rollback ML
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {manifest?.models.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-inset p-3 text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-ivory">{m.id}</div>
                      <div className="mt-0.5 text-[11px] text-ivory-muted">
                        {m.engineType} ·{' '}
                        <span className={m.usable ? 'text-status-ok' : 'text-status-danger'}>
                          {m.usable ? 'Usable' : 'Unusable / Blocked'}
                        </span>{' '}
                        · {m.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {m.status !== 'active' && m.usable && m.validated && captureEnabled && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.promoteModel(m.id, {
                              operatorToken: operatorToken || undefined,
                            })
                            await refreshAll()
                          }}
                          className="btn-primary !px-3 !py-1 !text-[11px]"
                        >
                          Promote
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        <section className="rounded-xl2 border border-line bg-surface p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="eyebrow text-accent">Operator Privacy Governance</span>
              <h2 className="mt-1 font-display text-xl text-ivory">
                4. Consent Withdrawal, Retention & Audit Chain
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!captureEnabled || privacyBusy}
                onClick={handleInspectConsent}
                className="btn-quiet !text-xs disabled:opacity-40"
              >
                Inspect consent
              </button>
              <button
                type="button"
                disabled={!captureEnabled || privacyBusy}
                onClick={() => setPendingAction('withdraw')}
                className="btn-quiet !border-status-danger/40 !text-xs !text-status-danger disabled:opacity-40"
              >
                Withdraw & delete subject
              </button>
              <button
                type="button"
                disabled={!captureEnabled || privacyBusy}
                onClick={() => void handleRetentionPurge(true)}
                className="btn-quiet !text-xs disabled:opacity-40"
              >
                Dry-run retention check
              </button>
              <button
                type="button"
                disabled={!captureEnabled || privacyBusy}
                onClick={() => setPendingAction('purge_live')}
                className="btn-quiet !border-status-warn/40 !text-xs !text-status-warn disabled:opacity-40"
              >
                Purge expired (live)
              </button>
              <button
                type="button"
                disabled={!captureEnabled || privacyBusy}
                onClick={handleLoadAudit}
                className="btn-quiet !text-xs disabled:opacity-40"
              >
                Verify & inspect audit log
              </button>
            </div>
          </div>

          {pendingAction === 'withdraw' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-danger/50 bg-status-danger-soft px-4 py-3 text-xs text-status-danger">
              <span>
                Confirm irreversible withdrawal and deletion of all raw PNGs and manifest rows for
                subject <code>{subjectId}</code> in <code>{datasetId || '*'}</code>? Previously
                trained models still require retraining.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={privacyBusy}
                  onClick={handleWithdrawAndDelete}
                  className="btn-primary !bg-status-danger !px-3 !py-1.5 !text-xs"
                >
                  Confirm withdrawal & delete
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="btn-quiet !px-3 !py-1.5 !text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {pendingAction === 'purge_live' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-warn/50 bg-status-warn-soft px-4 py-3 text-xs text-status-warn">
              <span>
                Confirm permanent deletion of all samples exceeding the configured retention window in{' '}
                <code>{datasetId || 'all datasets'}</code>?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={privacyBusy}
                  onClick={() => void handleRetentionPurge(false)}
                  className="btn-primary !px-3 !py-1.5 !text-xs"
                >
                  Confirm live purge
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="btn-quiet !px-3 !py-1.5 !text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-inset p-4 text-xs">
              <div className="label-mono">Subject Consent State ({subjectId})</div>
              {consentStatus ? (
                <dl className="mt-2 space-y-1 font-mono text-[11px] text-ivory-soft">
                  <div>
                    Status:{' '}
                    <span className={consentStatus.withdrawn ? 'text-status-danger' : 'text-status-ok'}>
                      {consentStatus.status}
                    </span>
                  </div>
                  <div>Active purposes: {consentStatus.active_purposes.join(', ') || 'none'}</div>
                  <div>
                    Withdrawn purposes: {consentStatus.withdrawn_purposes.join(', ') || 'none'}
                  </div>
                  <div>Events recorded: {consentStatus.event_count}</div>
                </dl>
              ) : (
                <p className="mt-2 text-ivory-muted">Select Inspect consent to verify ledger state.</p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface-inset p-4 text-xs">
              <div className="label-mono">Retention Window Report</div>
              {retentionReport ? (
                <dl className="mt-2 space-y-1 font-mono text-[11px] text-ivory-soft">
                  <div>
                    Mode: {retentionReport.dry_run ? 'dry_run' : 'live_purge'} (
                    {retentionReport.retention_days}d)
                  </div>
                  <div>Expired matched: {retentionReport.expired_samples}</div>
                  <div>Deleted samples: {retentionReport.deleted_samples}</div>
                  <div>
                    Malformed timestamps:{' '}
                    <span
                      className={
                        retentionReport.malformed_timestamp_count > 0
                          ? 'text-status-warn'
                          : 'text-ivory-soft'
                      }
                    >
                      {retentionReport.malformed_timestamp_count}
                    </span>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-ivory-muted">
                  Run dry-run retention check to inspect expired or malformed timestamps.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface-inset p-4 text-xs">
              <div className="label-mono">Audit Chain Verification</div>
              {auditReport ? (
                <dl className="mt-2 space-y-1 font-mono text-[11px] text-ivory-soft">
                  <div>
                    Hash chain:{' '}
                    <span className={auditReport.chainIntact ? 'text-status-ok' : 'text-status-danger'}>
                      {auditReport.chainIntact ? 'Intact' : 'Corrupt / Tampered'}
                    </span>
                  </div>
                  <div>
                    HMAC auth ({auditReport.hmacMode}):{' '}
                    {auditReport.hmacVerified === null
                      ? 'unkeyed'
                      : auditReport.hmacVerified
                        ? 'verified'
                        : 'FAILED'}
                  </div>
                  <div>Total verified events: {auditReport.totalEvents}</div>
                  {auditReport.integrityError && (
                    <div className="text-status-danger">Error: {auditReport.integrityError}</div>
                  )}
                </dl>
              ) : (
                <p className="mt-2 text-ivory-muted">
                  Select Verify &amp; inspect audit log to verify hash/HMAC integrity.
                </p>
              )}
            </div>
          </div>

          {currentDataset && currentDataset.recent_samples.length > 0 && (
            <div className="mt-4 rounded-xl border border-line bg-surface-inset p-4">
              <div className="label-mono mb-2">Recent Samples in {currentDataset.dataset_id}</div>
              <div className="space-y-1.5">
                {currentDataset.recent_samples.map((s) => (
                  <div
                    key={s.sample_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/60 bg-canvas px-3 py-2 font-mono text-[11px]"
                  >
                    <span className="text-ivory-soft">
                      {s.sample_id} · {s.label} · {s.subject_id}
                    </span>
                    {pendingDeleteSampleId === s.sample_id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={privacyBusy}
                          onClick={() => void handleDeleteSample(s.sample_id)}
                          className="text-status-danger underline"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSampleId(null)}
                          className="text-ivory-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!captureEnabled || privacyBusy}
                        onClick={() => setPendingDeleteSampleId(s.sample_id)}
                        className="text-ivory-muted hover:text-status-danger disabled:opacity-40"
                      >
                        Delete sample
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
