import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const LAYERS = [
  {
    layer: 'Interface',
    items: ['React 18', 'TypeScript 5', 'Vite 5', 'Tailwind CSS', 'three.js + R3F', 'Framer Motion'],
    note: 'React Router splits /, /app, and /dataset into separate chunks; 3D landmark rendering loads lazily on capable devices.',
  },
  {
    layer: 'API',
    items: ['FastAPI', 'Pydantic v2', 'Uvicorn', 'OpenAPI 3.1'],
    note: 'Strict typed schemas, bounded image uploads, explicit error envelopes, and zero inference frame storage.',
  },
  {
    layer: 'Vision',
    items: ['MediaPipe HandLandmarker', 'OpenCV', 'Pillow', 'NumPy'],
    note: 'Stateless IMAGE-mode detection extracts 21 3D hand landmarks; frames without a detected hand return explicit no_hand states.',
  },
  {
    layer: 'Engines',
    items: ['landmark_core (default active)', 'landmark_ml (operator-trained)', 'signary-cnn-v1 (blocked 3.85%)'],
    note: 'Active baseline runs deterministic geometric rules over 21 landmarks. Not a trained ML model; legacy CNN is marked unusable and blocked.',
  },
]

const FLOW = [
  { label: 'Browser', detail: 'canvas → JPEG (RAM)' },
  { label: 'API', detail: 'validate · route' },
  { label: 'MediaPipe', detail: '21 landmarks' },
  { label: 'landmark_core', detail: '12 geometric rules' },
  { label: 'Gates', detail: 'conf 0.62 · margin 0.14' },
]

export default function Technology() {
  return (
    <Section id="technology">
      <SectionHead
        eyebrow="Engine & architecture"
        index="06"
        title={
          <>
            Deterministic geometry,
            <br />
            <span className="italic text-accent">honest</span> engineering.
          </>
        }
        intro="Four explicit layers connecting the browser workspace to MediaPipe detection and deterministic landmark rules."
      />

      <Reveal delay={0.05} className="mt-12">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-stretch">
            {FLOW.map((node, i) => (
              <div key={node.label} className="relative flex flex-1 flex-col justify-center gap-1 border-b border-line px-4 py-4 md:border-b-0 md:border-r last:border-r-0 sm:min-w-[150px]">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ivory-faint">
                  0{i + 1}
                </span>
                <span className="text-[0.92rem] font-medium text-ivory">{node.label}</span>
                <span className="font-mono text-[10px] text-ivory-muted">{node.detail}</span>
                {i < FLOW.length - 1 && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                    className="absolute -right-[6px] top-1/2 hidden -translate-y-1/2 text-accent md:block"
                  >
                    <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {LAYERS.map((layer, i) => (
          <Reveal key={layer.layer} delay={(i % 2) * 0.05} className="border-t border-line pt-5">
            <h3 className="text-[1.08rem] text-ivory">{layer.layer}</h3>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {layer.items.map((item) => (
                <li
                  key={item}
                  className="rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[10.5px] text-ivory-soft"
                >
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 max-w-[48ch] text-[0.88rem] leading-relaxed text-ivory-muted text-pretty">{layer.note}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}
