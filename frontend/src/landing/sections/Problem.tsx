import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const POINTS = [
  {
    n: '01',
    title: 'Closed static rules are not sign language translation',
    body: 'Signed languages rely on continuous movement, grammar, spatial indexing, two-handed coordination, and facial expression. A single-frame handshape rule engine observes geometry at one instant only and never claims full translation.',
  },
  {
    n: '02',
    title: 'Most gesture demos invent fluency instead of exposing errors',
    body: 'Many interfaces display scripted outputs over live video without publishing rejection logic. SignSync sends actual frames to your local FastAPI backend and surfaces every confidence score, margin, and rejection reason verbatim.',
  },
  {
    n: '03',
    title: 'Refusing to guess matters more than forcing an output',
    body: 'Without confidence and margin gates, a classifier labels rest poses, motion blur, or empty backgrounds as valid signs. SignSync explicitly treats uncertain and no-hand states as first-class outcomes.',
  },
]

export default function Problem() {
  return (
    <Section id="recognition" tone="raised" className="border-t border-line">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHead
            eyebrow="Recognition scope"
            index="01"
            title={
              <>
                Honest boundaries
                <br />
                at the <span className="italic text-accent">handshape</span>.
              </>
            }
            intro="Before reading a single gesture, the boundary has to be unmistakable: SignSync classifies twelve static single-hand shapes—not full signed sentences."
          />
        </div>

        <ul className="grid gap-0">
          {POINTS.map((point, i) => (
            <Reveal as="li" key={point.n} delay={i * 0.06} className="group border-t border-line py-7 first:border-t-0 first:pt-0 lg:first:pt-2">
              <div className="flex gap-5">
                <span className="mt-1 font-mono text-[11px] tracking-[0.14em] text-accent">{point.n}</span>
                <div>
                  <h3 className="max-w-[36ch] text-[1.28rem] leading-snug text-ivory">{point.title}</h3>
                  <p className="mt-2.5 max-w-[54ch] text-[0.95rem] leading-relaxed text-ivory-muted text-pretty">{point.body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </Section>
  )
}
