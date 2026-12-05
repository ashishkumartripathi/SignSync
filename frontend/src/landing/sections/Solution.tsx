import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'

const PILLARS = [
  {
    title: 'Identical camera and upload path',
    body: 'Webcam snapshots and still image uploads enter the same MediaPipe Tasks detector, the same wrist-centered normalization, and the same deterministic geometric rule set.',
  },
  {
    title: 'Dual rejection gates',
    body: 'Acceptance requires clearing both the rule confidence threshold and the runner-up margin. Anything ambiguous returns uncertain or unknown without modifying the transcript.',
  },
  {
    title: 'Editable text output',
    body: 'When a handshape holds steady for three consecutive frames, its configured text token appends to an ordinary editable textarea with undo, copy, and clear controls.',
  },
]

const SCHEMATIC_TOKENS = [
  { cls: 'open_palm', token: 'HELLO', active: false },
  { cls: 'thumbs_up', token: 'YES', active: false },
  { cls: 'ok_sign', token: 'OK', active: true },
]

export default function Solution() {
  return (
    <Section id="solution" tone="card" className="border-y border-line">
      <div className="grid gap-14 lg:grid-cols-[1fr_0.85fr] lg:items-center lg:gap-20">
        <div>
          <SectionHead
            eyebrow="Recognition model"
            index="02"
            title={
              <>
                One handshape in,
                <br />
                one <span className="italic text-accent">confirmed token</span> out.
              </>
            }
            intro="SignSync compares 21 normalized hand landmarks against twelve static geometric profiles and appends a configured token only after three consecutive confirmations."
          />

          <dl className="mt-10 grid gap-0">
            {PILLARS.map((pillar, i) => (
              <Reveal key={pillar.title} delay={i * 0.05} className="border-t border-line py-6 first:border-t-0 first:pt-0">
                <dt className="text-[1.05rem] font-medium text-ivory">{pillar.title}</dt>
                <dd className="mt-2 max-w-[54ch] text-[0.95rem] leading-relaxed text-ivory-muted text-pretty">{pillar.body}</dd>
              </Reveal>
            ))}
          </dl>
        </div>

        <Reveal delay={0.1}>
          <figure className="relative">
            <div className="rounded-xl2 border border-line bg-canvas p-6 shadow-card sm:p-7">
              <div className="flex items-center justify-between gap-2">
                <span className="label-mono">Handshape class → token</span>
                <span className="rounded-full border border-line-strong bg-surface px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-ivory-muted">
                  Schematic drawing
                </span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-2.5">
                {SCHEMATIC_TOKENS.map((item) => (
                  <div
                    key={item.cls}
                    className={`flex flex-col justify-between rounded-xl border p-3 ${
                      item.active
                        ? 'border-accent/60 bg-accent-soft text-ivory'
                        : 'border-line bg-surface text-ivory-soft'
                    }`}
                  >
                    <span className="font-mono text-[9.5px] text-ivory-muted">{item.cls}</span>
                    <span className="mt-2 font-display text-[1.45rem] leading-none">{item.token}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-ivory-faint">
                <span>frame 018 · ok_sign · score 0.89</span>
                <span className="text-accent">3 / 3 confirmed</span>
              </div>

              <div className="mt-5 rounded-xl border border-line bg-surface p-4">
                <span className="label-mono">Sample transcript buffer</span>
                <p className="mt-2 min-h-[2.4rem] font-mono text-[0.95rem] tracking-[0.04em] text-ivory">
                  HELLO YES OK
                  <span className="ml-1 inline-block h-[1.05em] w-[2px] translate-y-[2px] animate-breathe bg-accent align-middle" />
                </p>
              </div>

              <p className="mt-4 text-[0.78rem] leading-relaxed text-ivory-faint">
                Static interface schematic illustrating how confirmed handshape classes append text
                tokens—never simulated inference.
              </p>
            </div>
          </figure>
        </Reveal>
      </div>
    </Section>
  )
}
