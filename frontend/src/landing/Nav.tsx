import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

const LINKS = [
  { href: '#how-it-works', label: 'Methodology' },
  { href: '#reference', label: 'Reference' },
  { href: '#technology', label: 'Engine' },
  { href: '#features', label: 'Features' },
  { href: '#lab', label: 'Lab' },
]

export default function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ease-out ${
        scrolled ? 'border-b border-line bg-canvas/90 backdrop-blur-md' : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav className="container-page flex h-[68px] items-center justify-between gap-6" aria-label="Main">
        <Link to="/" className="shrink-0" aria-label="SignSync home">
          <Logo />
        </Link>

        <ul className="hidden items-center gap-7 lg:flex">
          {LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-ivory-muted transition-colors hover:text-ivory"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Link to="/dataset" className="btn-quiet hidden font-mono !text-[11px] uppercase tracking-[0.12em] md:inline-flex">
            Dataset Lab
          </Link>
          <Link to="/app" className="btn-primary hidden !px-5 !py-2.5 text-[0.8125rem] sm:inline-flex">
            Open the workspace
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="btn-quiet lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              {open ? (
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              ) : (
                <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <div id="mobile-nav" className="border-t border-line bg-surface/95 backdrop-blur-md lg:hidden">
          <ul className="container-page grid gap-1 py-4">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-2 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ivory-soft hover:bg-surface-inset"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                to="/dataset"
                onClick={() => setOpen(false)}
                className="block rounded-lg px-2 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ivory-soft hover:bg-surface-inset"
              >
                Dataset Lab
              </Link>
            </li>
            <li className="pt-2">
              <Link to="/app" className="btn-primary w-full" onClick={() => setOpen(false)}>
                Open the workspace
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  )
}
