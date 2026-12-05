import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const STEPS = [
  {
    n: '01',
    title: 'Capture frame',
    body: 'When live camera mode is enabled, your browser captures a frame at up to 4 fps (max 640 px) and sends a local JPEG to FastAPI without saving it to disk.',
    spec: '4 fps · ≤640 px · RAM only',
  },
  {
    n: '02',
    title: 'Extract 21 landmarks',
    body: 'MediaPipe HandLandmarker detects 21 3D hand coordinates in stateless IMAGE mode. If no hand clears detection confidence, classification stops immediately.',
    spec: '21 landmarks · stateless detection',
  },
  {
    n: '03',
    title: 'Normalize geometry',
    body: 'Coordinates are translated to the wrist and scaled by palm span so hand size and frame placement do not skew angle or distance ratios.',
    spec: 'wrist-centered · scale-invariant',
  },
  {
    n: '04',
    title: 'Score 12 rule profiles',
    body: 'The active landmark_core engine compares finger extensions, pinch distances, spread, and vertical thumb polarity against twelve deterministic anatomical rules.',
    spec: 'landmark_core · 12 static classes',
  },
  {
    n: '05',
    title: 'Apply two decision gates',
    body: 'A match is accepted only when top rule confidence clears 0.62 and leads the runner-up by at least 0.14. Ambiguous poses return uncertain.',
    spec: 'confidence ≥ 0.62 · margin ≥ 0.14',
  },
  {
    n: '06',
    title: 'Stabilize & insert',
    body: 'The workspace requires three matching consecutive frames before committing a gesture token, followed by a repeat cooldown so held hands do not spam text.',
    spec: '3 stable frames · 1.1 s cooldown',
  },
]

export default function HowItWorks() {
  return (
    <Section id="how-it-works" tone="raised" className="border-t border-line">
      <SectionHead
        eyebrow="Methodology"
        index="04"
        title={
          <>
            Six deterministic stages,
            <br />
            <span className="italic text-accent">step by step</span>.
          </>
        }
        intro="How SignSync transforms a raw frame into either a confirmed token or an explicit rejection."
      />

      <ol className="mt-14 grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((step, i) => (
          <Reveal as="li" key={step.n} delay={(i % 3) * 0.05} className="relative border-t border-line pt-6">
            <span className="absolute -top-[5px] left-0 h-[9px] w-[9px] rounded-full border border-accent bg-canvas-raised" aria-hidden="true" />
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[1.18rem] text-ivory">{step.title}</h3>
              <span className="font-mono text-[10px] tracking-[0.14em] text-ivory-faint">{step.n}</span>
            </div>
            <p className="mt-2.5 text-[0.9rem] leading-relaxed text-ivory-muted text-pretty">{step.body}</p>
            <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.1em] text-accent">{step.spec}</p>
          </Reveal>
        ))}
      </ol>
    </Section>
  )
}
