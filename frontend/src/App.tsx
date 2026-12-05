import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Shell } from './ui'

const Landing = lazy(() => import('./views/Landing'))
const Workspace = lazy(() => import('./views/Workspace'))
const Reference = lazy(() => import('./views/Reference'))
const Guide = lazy(() => import('./views/Guide'))
const Engine = lazy(() => import('./views/Engine'))
const Lab = lazy(() => import('./views/Lab'))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function NotFound() {
  return (
    <main id="main" className="page">
      <p className="kicker">404</p>
      <h1 style={{ fontSize: 28, margin: '8px 0 10px' }}>No such page.</h1>
      <p className="lede">The route does not exist. The workspace is where the product lives.</p>
      <div className="actions" style={{ marginTop: 18 }}>
        <Link className="btn btn--primary" to="/workspace">Workspace</Link>
        <Link className="btn" to="/">Overview</Link>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <Shell>
      <ScrollTop />
      <Suspense fallback={<main id="main" className="page"><p className="small">Loading…</p></main>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/workspace" element={<Workspace />} />
          <Route path="/reference" element={<Reference />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="/engine" element={<Engine />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/app" element={<Navigate to="/workspace" replace />} />
          <Route path="/dataset" element={<Navigate to="/lab" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Shell>
  )
}
