import { Link } from 'react-router-dom'
import Reveal from '../../components/Reveal'

export default function FinalCTA() {
  return (
    <section className="relative overflow-hidden border-t border-line bg-canvas py-20 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 22% 28%, rgba(217,93,43,0.35) 0.9px, transparent 1px), radial-gradient(circle at 74% 62%, rgba(243,239,230,0.3) 0.9px, transparent 1px)',
          backgroundSize: '42px 42px, 66px 66px',
        }}
      />
      <div className="container-page relative">
        <div className="flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-end">
          <Reveal className="max-w-[38rem]">
            <span className="eyebrow text-accent">Ready to inspect</span>
            <h2 className="mt-4 text-display-lg text-ivory text-balance">
              Open the camera.
              <br />
              <span className="italic text-ivory-soft">Inspect every score.</span>
            </h2>
            <p className="mt-5 max-w-[48ch] text-[0.98rem] leading-relaxed text-ivory-muted text-pretty">
              Test all twelve deterministic handshapes live via webcam or still image upload. Live
              inference stays in memory on your machine.
            </p>
          </Reveal>

          <Reveal delay={0.08} className="flex flex-col items-start gap-3">
            <Link to="/app" className="btn-primary group">
              Open the workspace
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-0.5">
                <path d="M2.5 7.5h9M8 3.5l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link
              to="/dataset"
              className="font-mono text-[11px] uppercase tracking-[0.12em] text-ivory-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ivory"
            >
              or open Dataset Studio (/dataset)
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
