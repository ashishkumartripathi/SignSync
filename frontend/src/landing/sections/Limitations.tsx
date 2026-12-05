import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const ITEMS = [
  {
    tag: 'Engine',
    title: 'Active baseline is not a trained ML model',
    body: 'landmark_core uses deterministic geometric rules over 21 normalized MediaPipe landmarks across 12 handshape classes. It is not trained or calibrated on a human corpus.',
  },
  {
    tag: 'Evaluation',
    title: 'No human accuracy has been measured',
    body: 'SignSync does not publish human webcam accuracy or confusion numbers for landmark_core until controlled, consented human signer evaluation is conducted.',
  },
  {
    tag: 'Legacy CNN',
    title: 'Inherited ASL CNN failed evaluation (3.85% top-1)',
    body: 'signary-cnn-v1 scored chance-level 1/26 (3.85%) across evaluation tests. It is marked unusable in the model registry, disabled by default, and blocked from promotion.',
  },
  {
    tag: 'Scope',
    title: 'Not a sign-language translator',
    body: 'Single-frame static handshape matching ignores motion trajectories, grammar, facial expression, and spatial grammar. Twelve classes are engine mappings—not validated ASL or ISL signs.',
  },
  {
    tag: 'Input',
    title: 'Single dominant hand only',
    body: 'While detection searches up to two hands, active static classification evaluates only one hand per frame. Two-handed signs are outside the current baseline.',
  },
  {
    tag: 'Responsibility',
    title: 'Not a certified assistive or medical device',
    body: 'Pre-release experimental prototype. Unsupported, blurred, or ambiguous inputs trigger explicit uncertain or unknown rejections instead of guessed text.',
  },
]

const TAG_TONE: Record<string, string> = {
  Engine: 'border-accent/40 bg-accent-soft text-accent',
  Evaluation: 'border-status-warn/40 bg-status-warn-soft text-status-warn',
  'Legacy CNN': 'border-status-danger/40 bg-status-danger-soft text-status-danger',
  Scope: 'border-line-strong bg-surface-inset text-ivory-soft',
  Input: 'border-line-strong bg-surface-inset text-ivory-soft',
  Responsibility: 'border-status-danger/40 bg-status-danger-soft text-status-danger',
}

export default function Limitations() {
  return (
    <Section id="limitations" tone="raised" className="border-t border-line">
      <SectionHead
        eyebrow="Technical limitations & disclosures"
        index="07"
        title={
          <>
            What this pre-release
            <br />
            build <span className="italic text-accent">cannot</span> do.
          </>
        }
        intro="Capabilities are bounded upfront so neither operators nor testers mistake geometric handshape matching for full sign-language recognition."
      />

      <div className="mt-12 grid gap-6 sm:grid-cols-2">
        {ITEMS.map((item, i) => (
          <Reveal key={item.title} delay={(i % 2) * 0.04} className="flex gap-4 rounded-xl border border-line bg-surface p-5">
            <span
              className={`mt-0.5 h-fit shrink-0 rounded border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] ${TAG_TONE[item.tag]}`}
            >
              {item.tag}
            </span>
            <div>
              <h3 className="text-[1rem] font-medium leading-snug text-ivory">{item.title}</h3>
              <p className="mt-1.5 max-w-[48ch] text-[0.88rem] leading-relaxed text-ivory-muted text-pretty">{item.body}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal delay={0.1} className="mt-10">
        <div className="flex flex-col gap-3 rounded-xl2 border border-line-strong bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[64ch] text-[0.88rem] leading-relaxed text-ivory-soft">
            Read the full model card for provenance details, SHA-256 verification behavior, and the
            exact evaluation record of the blocked legacy CNN.
          </p>
          <a href="/docs/AI_MODEL_CARD.md" className="link-underline shrink-0 text-[0.85rem] font-medium">
            Read the model card
          </a>
        </div>
      </Reveal>
    </Section>
  )
}
