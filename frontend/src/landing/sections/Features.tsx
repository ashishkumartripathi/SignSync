import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const FEATURES = [
  {
    title: 'Real webcam recognition',
    body: 'Live browser frames go to the FastAPI backend at up to 4 fps in memory, returning rule confidence, margin, and hand landmarks.',
    icon: (
      <>
        <rect x="2.5" y="5.5" width="15" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="10" cy="11" r="2.6" stroke="currentColor" strokeWidth="1.3" />
      </>
    ),
  },
  {
    title: 'Still image parity',
    body: 'Uploaded PNG, JPEG, WebP, and BMP images run through the exact same MediaPipe detector and geometric classifier.',
    icon: (
      <>
        <path d="M10 14V4m0 0L6.5 7.5M10 4l3.5 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 13v2.5A1.5 1.5 0 005.5 17h9a1.5 1.5 0 001.5-1.5V13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </>
    ),
  },
  {
    title: 'Transparent confidence & margin',
    body: 'Inspect top match score, lead margin over the runner-up, and candidate breakdown instead of a black-box guess.',
    icon: (
      <>
        <path d="M3 14.5a7 7 0 1114 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M10 14.5l3.2-4.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="10" cy="14.5" r="1.2" fill="currentColor" />
      </>
    ),
  },
  {
    title: '21-landmark overlay',
    body: 'Detected palm joints and fingertip highlights render directly over your preview so tracking quality is immediately visible.',
    icon: (
      <>
        <circle cx="6" cy="6" r="1.6" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="14" cy="9" r="1.6" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="8" cy="14.5" r="1.6" stroke="currentColor" strokeWidth="1.2" />
        <path d="M6 6l8 3M14 9l-6 5.5M8 14.5L6 6" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
      </>
    ),
  },
  {
    title: 'Stability & cooldown gating',
    body: 'Three matching consecutive frames are required before a token commits, with a release/cooldown window to suppress repeats.',
    icon: (
      <path d="M4 10h4l2-4 2.5 8L15 10h1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
  {
    title: 'Editable token buffer',
    body: 'Undo, clear, copy, insert space, or edit directly in the textarea. No gesture commits when the hand leaves or misses the gate.',
    icon: (
      <path d="M4 5.5h12M4 10h12M4 14.5h7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    ),
  },
]

export default function Features() {
  return (
    <Section id="features" tone="card" className="border-y border-line">
      <SectionHead
        eyebrow="Features"
        index="05"
        title={
          <>
            Built into the <span className="italic text-accent">workspace</span>.
          </>
        }
        intro="Every interaction below is implemented and backed by automated frontend and backend tests."
      />

      <div className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature, i) => (
          <Reveal key={feature.title} delay={(i % 3) * 0.04} className="group rounded-xl border border-line bg-canvas p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-accent transition-colors duration-300 group-hover:border-accent/50">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                {feature.icon}
              </svg>
            </div>
            <h3 className="mt-4 text-[1.08rem] text-ivory">{feature.title}</h3>
            <p className="mt-2 max-w-[38ch] text-[0.9rem] leading-relaxed text-ivory-muted text-pretty">{feature.body}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}
