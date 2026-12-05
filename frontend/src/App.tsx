import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Footer, Masthead } from './ui/Shell'

const Landing = lazy(() => import('./site/Landing'))
const Recognize = lazy(() => import('./site/Recognize'))
const Reference = lazy(() => import('./site/Reference'))
const Method = lazy(() => import('./site/Method'))
const Engine = lazy(() => import('./site/Engine'))
const Lab = lazy(() => import('./site/Lab'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])
  return null
}

function Pending({ label }: { label: string }) {
  return (
    <div className="page band" role="status">
      <span className="label">{label}</span>
    </div>
  )
}

function Missing() {
  return (
    <main id="main">
      <div className="page band">
        <span className="label">404</span>
        <h1 className="display-md" style={{ marginTop: 12 }}>
          This page is not in the register.
        </h1>
        <p className="body-sm muted" style={{ marginTop: 12, maxWidth: '42ch' }}>
          The address may be mistyped, or the page may have moved.
        </p>
        <Link className="btn btn-primary" to="/" style={{ marginTop: 24 }}>
          Back to SignSync
        </Link>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Masthead />
      <Suspense fallback={<Pending label="Loading" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/recognise" element={<Recognize />} />
          <Route path="/reference" element={<Reference />} />
          <Route path="/method" element={<Method />} />
          <Route path="/engine" element={<Engine />} />
          <Route path="/lab" element={<Lab />} />
          {/* Previous information architecture: keep old links working. */}
          <Route path="/app" element={<Navigate to="/recognise" replace />} />
          <Route path="/dataset" element={<Navigate to="/lab" replace />} />
          <Route path="*" element={<Missing />} />
        </Routes>
      </Suspense>
      <Footer />
    </>
  )
}
