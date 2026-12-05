import { Link } from 'react-router-dom'
import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const GUARANTEES = [
  {
    label: 'Capture lock',
    detail: 'Disabled by default (SIGNARY_ENABLE_DATA_CAPTURE=false). Dataset write endpoints return 403 unless explicitly enabled by an operator.',
  },
  {
    label: 'Explicit consent',
    detail: 'Sample storage requires affirmative participant consent and rejects duplicate or edge-clipped hand captures.',
  },
  {
    label: 'Subject-grouped splits',
    detail: 'Local training splits evaluate generalization cleanly by participant/session group rather than mixing near-identical frames.',
  },
]

export default function DatasetLab() {
  return (
    <Section id="lab" tone="card" className="border-t border-line">
      <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
        <div>
          <SectionHead
            eyebrow="Dataset & lab"
            index="08"
            title={
              <>
                Operator-gated curation,
                <br />
                <span className="italic text-accent">privacy-locked</span> by default.
              </>
            }
            intro="Inspect the model registry, verify SHA-256 artifacts, and—only when explicitly enabled on a trusted host—curate consented samples to train local landmark ML classifiers."
          />
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/dataset" className="btn-primary">
              Open Dataset Studio
            </Link>
            <a href="/docs/SECURITY_AND_PRIVACY.md" className="btn-ghost">
              Privacy controls
            </a>
          </div>
        </div>

        <Reveal delay={0.08} className="grid gap-4">
          {GUARANTEES.map((item) => (
            <div key={item.label} className="rounded-xl border border-line bg-canvas p-5">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                {item.label}
              </span>
              <p className="mt-2 text-[0.88rem] leading-relaxed text-ivory-muted">{item.detail}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </Section>
  )
}
