import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { Plate } from '../ui/kit'

interface Entry {
  id: string
  label?: string
  display?: string
  kind?: string
  meaning?: string
  handConfiguration?: string
  limitations?: string
}

type Filter = 'all' | 'word' | 'control'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All 12' },
  { key: 'word', label: 'Word tokens' },
  { key: 'control', label: 'Control' },
]

export default function Reference() {
  const [items, setItems] = useState<Entry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')

  const load = () => {
    setError(null)
    setItems(null)
    api
      .vocabulary()
      .then((data) => {
        const raw = (data as unknown as { coreGestures?: Entry[] }).coreGestures ?? []
        setItems(raw)
      })
      .catch(() => setError('The vocabulary could not be loaded from the recognition service.'))
  }

  useEffect(load, [])

  const visible = useMemo(() => {
    if (!items) return []
    if (filter === 'all') return items
    return items.filter((item) => (item.kind ?? 'word') === filter)
  }, [items, filter])

  return (
    <main id="main">
      <div className="page band-tight">
        <div className="section-head">
          <div className="stack-2">
            <span className="label">Reference</span>
            <h1 className="display-md">The register of twelve.</h1>
          </div>
          <div className="row" role="group" aria-label="Filter handshapes">
            {FILTERS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={`btn ${filter === option.key ? 'btn-primary' : 'btn-quiet'}`}
                aria-pressed={filter === option.key}
                onClick={() => setFilter(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <p className="lede" style={{ marginBottom: 28 }}>
          Each class is a static handshape scored from 21 landmarks. The token beside it is what the
          class inserts into a transcript — not a translation of the shape.
        </p>

        {error ? (
          <div className="notice" role="alert">
            <div className="stack-3">
              <span>{error}</span>
              <button type="button" className="btn btn-quiet" onClick={load} style={{ justifySelf: 'start' }}>
                Try again
              </button>
            </div>
          </div>
        ) : null}

        {!error && items === null ? (
          <p className="body-sm faint" role="status">
            Loading the register from the recognition service…
          </p>
        ) : null}

        {!error && items && visible.length === 0 ? (
          <p className="body-sm faint">No classes match this filter.</p>
        ) : null}

        {!error && visible.length > 0 ? (
          <div className="plates">
            {visible.map((item, index) => (
              <Plate
                key={item.id}
                index={String(index + 1).padStart(2, '0')}
                shape={item.id}
                token={item.display ?? item.label ?? item.id}
                note={item.limitations}
                caption={`${item.label ?? item.id} handshape`}
              />
            ))}
          </div>
        ) : null}

        {!error && items ? (
          <div className="split" style={{ marginTop: 40 }}>
            <div className="stack-3">
              <h2 className="display-sm">What the plates show</h2>
              <p className="body-sm muted">
                The drawings are parametric schematics derived from each class definition: which
                digits extend, which curl, and where two tips meet. They are a reading aid for the
                rule set, not photographs and not model output.
              </p>
            </div>
            <div className="stack-3">
              <h2 className="display-sm">What they do not show</h2>
              <p className="body-sm muted">
                Orientation, distance, lighting, skin tone, and motion. Those vary per person and are
                exactly what a human evaluation would have to measure — and none has been run.
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  )
}
