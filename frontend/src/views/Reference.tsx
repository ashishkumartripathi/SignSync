import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { HandGlyph } from '../ui'

interface Entry {
  id: string
  label?: string
  display?: string
  kind?: string
  handConfiguration?: string
  limitations?: string
}

export default function Reference() {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'word' | 'control'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setError(null)
    api
      .vocabulary()
      .then((data) => {
        if (!alive) return
        const list = (data as unknown as { coreGestures?: Entry[] }).coreGestures ?? []
        setEntries(list)
      })
      .catch(() => {
        if (alive) {
          setEntries(null)
          setError('The vocabulary could not be loaded from the API.')
        }
      })
    return () => {
      alive = false
    }
  }, [attempt])

  const shown = useMemo(() => {
    if (!entries) return []
    if (filter === 'all') return entries
    return entries.filter((entry) => (entry.kind ?? 'word') === filter)
  }, [entries, filter])

  return (
    <main id="main" className="page">
      <div className="rowline" style={{ marginBottom: 16 }}>
        <div>
          <p className="kicker">02 · Reference</p>
          <h1 style={{ fontSize: 26, marginTop: 6 }}>Twelve classes, one hand each.</h1>
        </div>
        <div className="field" style={{ minWidth: 150 }}>
          <label htmlFor="filter">Filter</label>
          <select id="filter" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            <option value="all">All</option>
            <option value="word">Word tokens</option>
            <option value="control">Control</option>
          </select>
        </div>
      </div>

      <p className="lede" style={{ marginBottom: 18 }}>
        Each row is a geometric rule, not a trained class. “Displays” is the token the product prints; it is
        a naming convention, not a translation of the sign.
      </p>

      {error && (
        <div className="notice notice--err" role="alert" style={{ marginBottom: 14 }}>
          <div>{error}</div>
          <button className="btn btn--sm actions-end" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}

      {!entries && !error && <div className="notice">Loading the vocabulary…</div>}

      {entries && entries.length === 0 && <div className="notice">The API returned no classes.</div>}

      {entries && entries.length > 0 && (
        <table className="table">
          <caption className="skip">Supported handshapes</caption>
          <thead>
            <tr>
              <th scope="col">Drawing</th>
              <th scope="col">Token</th>
              <th scope="col">Class</th>
              <th scope="col">Hand configuration</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr key={entry.id} onClick={() => setOpen(open === entry.id ? null : entry.id)}>
                <td className="glyphcell"><HandGlyph shape={entry.id} label={entry.display ?? entry.id} /></td>
                <td className="tok">{(entry.display ?? '').trim() || '—'}</td>
                <td>
                  <div className="who">{entry.id}</div>
                  <div className="who" style={{ marginTop: 2 }}>{entry.kind ?? 'word'}</div>
                </td>
                <td>
                  <div>{entry.handConfiguration ?? '—'}</div>
                  {entry.limitations && (
                    <>
                      <button
                        className="btn btn--quiet btn--sm"
                        style={{ paddingLeft: 0, marginTop: 4 }}
                        aria-expanded={open === entry.id}
                        aria-controls={`lim-${entry.id}`}
                      >
                        {open === entry.id ? 'Hide limitation' : 'Limitation'}
                      </button>
                      {open === entry.id && (
                        <p id={`lim-${entry.id}`} className="small" style={{ marginTop: 4 }}>
                          {entry.limitations}
                        </p>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="small" style={{ marginTop: 14 }}>
        Drawings show finger states only — wrist and thumb included. They are diagrams, not photographs of
        signing hands.
      </p>
    </main>
  )
}
