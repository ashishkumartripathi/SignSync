import type { ReactNode } from 'react'
import Reveal from './Reveal'

export function Section({
  id,
  children,
  className = '',
  tone = 'canvas',
}: {
  id?: string
  children: ReactNode
  className?: string
  tone?: 'canvas' | 'card' | 'raised' | 'accent'
}) {
  const bg =
    tone === 'card'
      ? 'bg-surface'
      : tone === 'raised'
        ? 'bg-canvas-raised'
        : tone === 'accent'
          ? 'bg-surface border-t border-line'
          : 'bg-canvas'
  return (
    <section id={id} className={`relative scroll-mt-[68px] py-20 sm:py-24 lg:py-28 ${bg} ${className}`}>
      <div className="container-page">{children}</div>
    </section>
  )
}

export function SectionHead({
  eyebrow,
  title,
  intro,
  align = 'left',
  index,
}: {
  eyebrow: string
  title: ReactNode
  intro?: ReactNode
  align?: 'left' | 'center'
  invert?: boolean
  index?: string
}) {
  return (
    <Reveal className={align === 'center' ? 'mx-auto max-w-[46rem] text-center' : 'max-w-[46rem]'}>
      <div className={`flex items-center gap-3 ${align === 'center' ? 'justify-center' : ''}`}>
        <span className="h-px w-8 bg-line-strong" />
        <span className="eyebrow">{eyebrow}</span>
        {index && (
          <span className="font-mono text-[10px] tracking-[0.14em] text-ivory-faint">{index}</span>
        )}
      </div>
      <h2 className="mt-4 text-display-md text-ivory text-balance">{title}</h2>
      {intro && (
        <p
          className={`mt-4 max-w-[54ch] text-[1.0125rem] leading-relaxed text-ivory-soft text-pretty ${
            align === 'center' ? 'mx-auto' : ''
          }`}
        >
          {intro}
        </p>
      )}
    </Reveal>
  )
}
