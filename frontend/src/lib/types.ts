/** Wire types mirroring `docs/API_DOCUMENTATION.md`. */

export type RecognitionStatus = 'recognized' | 'uncertain' | 'unknown' | 'rest' | 'no_hand'

export type RecognitionEngineName = 'landmark_core' | 'landmark_ml' | 'asl_cnn'

export type GestureKind = 'letter' | 'word' | 'control' | 'rest'

export interface GestureRef {
  id: string
  label: string
  display: string
  kind: GestureKind
  meaning: string
  limitations?: string
}

export interface Alternative extends GestureRef {
  confidence: number
}

export interface HandBox {
  x: number
  y: number
  w: number
  h: number
}

export interface HandInfo {
  detected: boolean
  count: number
  handedness: string | null
  score: number
  bbox: HandBox | null
  tooSmall: boolean
  /** 21 normalised (x, y) pairs in source-frame coordinates. */
  landmarks?: number[][]
}

export interface Prediction {
  status: RecognitionStatus
  gesture: GestureRef | null
  confidence: number
  margin: number
  rejection: { reason: string | null; confidenceAccepted: boolean }
  alternatives: Alternative[]
  hand: HandInfo
  frame: { width: number; height: number }
  timing: { detect: number; classify: number; total: number }
  source: 'image' | 'frame'
  model: {
    id: string
    version: string
    engine?: RecognitionEngineName
    engineType?: string
    usable?: boolean
    trained?: boolean
    calibrated?: boolean
    status?: string
  }
  modelWarning?: string
  debugPreview?: string
}

export interface GestureEntry {
  id: string
  label: string
  display: string
  kind: GestureKind
  meaning: string
  handConfiguration: string
  limitations: string
  modelSupport: {
    supported: boolean
    rawClasses: string[]
    trainSamples: number | null
    trainSamplesKnown: boolean
  }
  tags: string[]
}

export interface VocabularyResponse {
  schemaVersion: number
  scope: {
    summary: string
    isFullLanguageTranslation: boolean
    supportsMotion: boolean
    supportsGrammar: boolean
    supportsFacialExpression: boolean
    notes: string
  }
  counts: { letters?: number; words?: number; controls: number; total: number }
  coreCount?: number
  activeEngine?: RecognitionEngineName
  engine?: RecognitionEngineName
  engineType?: string
  motionLetters?: string[]
  gestures: GestureEntry[]
  coreGestures?: GestureEntry[]
}

export interface ModelInfoResponse {
  defaultEngine?: RecognitionEngineName
  engines?: Record<string, Record<string, unknown>>
  model: {
    id: string
    version: string
    displayName: string
    architecture: string
    inputSize: number
    status: string
    usable?: boolean
    trained?: boolean
    calibrated?: boolean
    engineType?: string
    createdAt: string
    classCount: number
    rawClasses: string[]
    sha256: Record<string, string>
    provenance: Record<string, string>
    metrics: ModelMetrics
    decisionPolicy: Record<string, unknown>
    notes: string
  }
  decisionPolicy: {
    confidenceThreshold: number
    marginThreshold: number
    handDetectionConfidence: number
    cropPadding: number
    minHandFraction: number
  }
  runtime: {
    engines: number
    registry: string
    classifier: string
    detector: string
    startupError: string | null
  }
}

export interface ModelMetrics {
  /** Present only once a real evaluation has been run; never fabricated. */
  evaluatedAt?: string
  dataset?: string
  sampleCount?: number
  top1Accuracy?: number
  macroF1?: number
  macroPrecision?: number
  macroRecall?: number
  perClass?: Record<string, { precision: number; recall: number; f1: number; support: number }>
  confusionMatrix?: { labels: string[]; matrix: number[][] }
  rejection?: {
    falseAcceptRateOnUnsupported?: number
    unsupportedSampleCount?: number
    rejectedShareOfUnsupported?: number
  }
  latencyMs?: { p50: number; p95: number; mean: number; samples: number }
  variants?: Record<string, { top1Accuracy: number; sampleCount: number; note?: string }>
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'starting'
  version: string
  uptimeSeconds: number
  checks: Record<string, string>
  model: { id: string; version: string; loaded: boolean; usable?: boolean; engineType?: string } | null
  defaultEngine?: RecognitionEngineName
  engines: number
}

export interface DatasetSummary {
  dataset_id: string
  path_exists: boolean
  total_samples: number
  class_counts: Record<string, number>
  subject_count: number
  recent_samples: {
    sample_id: string
    label: string
    subject_id: string
    handedness: string | null
    created_at: string
  }[]
}

export interface ModelRegistryEntry {
  id: string
  version: string
  modelFamily: string
  engineType: string
  displayName: string
  status: string
  usable: boolean
  validated: boolean
  trained: boolean
  calibrated: boolean
  sha256: Record<string, string>
  metrics: Record<string, unknown>
  notes: string
}

export interface ModelRegistryManifest {
  schemaVersion: number
  active: string
  activeByEngine: Record<string, string | null>
  models: ModelRegistryEntry[]
}

export type ConsentPurpose = 'landmark_training' | 'gesture_evaluation' | 'temporal_training'

export interface ConsentStatusResponse {
  subject_id: string
  status: 'active' | 'withdrawn' | 'unrecorded' | string
  withdrawn: boolean
  global_withdrawn: boolean
  withdrawn_purposes: string[]
  withdrawn_at: string | null
  withdrawal_reason: string | null
  active_purposes: string[]
  last_consent_id: string | null
  event_count: number
}

export interface DeletionLifecycle {
  status: string
  local_raw_and_manifest: string
  previously_trained_models: string
  external_backups: string
}

export interface ConsentWithdrawResponse {
  withdrawal: Record<string, unknown>
  deletion: {
    subject_id: string
    deleted_samples: number
    deleted_images: number
    datasets_updated: string[]
    deletion_lifecycle?: DeletionLifecycle
  } | null
}

export interface RetentionPurgeResponse {
  retention_days: number
  cutoff_iso: string
  dry_run: boolean
  expired_samples: number
  deleted_samples: number
  deleted_images: number
  datasets_affected: string[]
  malformed_timestamp_count: number
  malformed_samples: { dataset_id: string; sample_id: string | null; raw_created_at: string }[]
}

export interface AuditEventEntry {
  event_id: string
  ts: string | null
  event_type: string
  outcome: string
  actor: string
  details?: Record<string, unknown>
}

export interface AuditEventsResponse {
  chainIntact: boolean
  hmacVerified: boolean | null
  hmacMode: string
  activeKeyId?: string | null
  keyIdsSeen?: string[]
  totalEvents: number
  integrityError: string | null
  events: AuditEventEntry[]
}
