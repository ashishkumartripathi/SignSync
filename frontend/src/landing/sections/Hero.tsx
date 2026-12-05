import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import ApiStatus from '../../components/ApiStatus'
import HandField from '../HandField'

const ACTIVE_CLASS_PREVIEW = [
  { id: 'open_palm', token: 'HELLO' },
  { id: 'closed_fist', token: 'STOP' },
  { id: 'thumbs_up', token: 'YES' },
  { id: 'ok_sign', token: 'OK' },
  { id: 'peace_sign', token: 'PEACE' },
  { id: 'i_love_you', token: 'I LOVE YOU' },
]

export default function Hero() {
  const reduce = useReducedMotion()
  const { scrollY } = useScroll()
  const opacity = useTransform(scrollY, [0, 420], [1, 0.35])
  const scrollRef = useRef(0)
  useMotionValueEvent(scrollY, 'change', (value) => {
    scrollRef.current = Math.max(0, Math.min(1, value / 700))
  })

  return (
    <section className="relative overflow-hidden pt-[68px]" aria-labelledby="hero-heading">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.45]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(243,239,230,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(243,239,230,0.04) 1px, transparent 1px)',
          backgroundSize: '88px 88px',
          maskImage: 'radial-gradient(ellipse 78% 62% at 50% 34%, black 28%, transparent 76%)',
          WebkitMaskImage: 'radial-gradient(ellipse 78% 62% at 50% 34%, black 28%, transparent 76%)',
        }}
      />

      <div className="container-page relative grid items-center gap-y-12 pb-16 pt-12 lg:grid-cols-[1.04fr_0.96fr] lg:gap-x-12 lg:pb-24 lg:pt-16">
        <div className="max-w-[36rem]">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3"
          >
            <span className="h-px w-8 bg-accent" />
            <span className="eyebrow">Static handshape recognition · Pre-release</span>
          </motion.div>

          <motion.h1
            id="hero-heading"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 text-display-xl text-ivory text-balance"
          >
            Twelve handshapes,{' '}
            <span className="italic text-accent">read honestly.</span>
          </motion.h1>

          <motion.p
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-[46ch] text-[1.0625rem] leading-relaxed text-ivory-soft text-pretty"
          >
            SignSync reads one hand through the camera, compares it against a closed set of twelve
            static handshapes, and appends text only when sufficiently confident.
          </motion.p>

          <motion.div
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link to="/app" className="btn-primary group">
              Open the workspace
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-0.5">
                <path d="M2.5 7.5h9M8 3.5l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <a href="#how-it-works" className="btn-ghost">
              How it decides
            </a>
          </motion.div>

          <motion.div
            className="mt-9 rounded-xl border border-line bg-surface px-4 py-3.5"
            style={reduce ? undefined : { opacity }}
          >
            <span className="label-mono text-accent">Technical disclosure</span>
            <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ivory-soft">
              Deterministic geometry over 21 landmarks. Not a trained model. No human accuracy has
              been measured.
            </p>
          </motion.div>
        </div>

        <div className="relative">
          <figure className="card overflow-hidden p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <span className="label-mono">Schematic reference · 21 landmarks</span>
              <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-accent">
                Schematic only — not a live camera capture
              </span>
            </div>

            <div className="relative mx-auto aspect-[1/1] w-full max-w-[430px] py-2">
              <HandField className="h-full w-full" scrollRef={scrollRef} />
            </div>

            <div className="border-t border-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="label-mono">Active closed set (landmark_core · 12 classes)</span>
                <a href="#reference" className="font-mono text-[10px] uppercase tracking-[0.12em] text-accent hover:text-accent-hover">
                  View all 12 →
                </a>
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Sample classes from the twelve handshapes">
                {ACTIVE_CLASS_PREVIEW.map((item) => (
                  <li
                    key={item.id}
                    className="rounded border border-line bg-surface-inset px-2 py-1 font-mono text-[10px] text-ivory-soft"
                  >
                    <span className="text-ivory-faint">{item.id}</span> → {item.token}
                  </li>
                ))}
              </ul>
            </div>

            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ivory-faint">
                Not a sign-language translator
              </span>
              <ApiStatus />
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  )
}
