import { useEffect, useState } from 'react'
import Reveal from '../../components/Reveal'
import { Section, SectionHead } from '../../components/Section'
import { api } from '../../lib/api'
import type { GestureEntry } from '../../lib/types'

interface ReferenceItem {
  id: string
  token: string
  handConfiguration: string
  limitations: string
}

const FALLBACK_REFERENCE_12: ReferenceItem[] = [
  { id: 'open_palm', token: 'HELLO', handConfiguration: 'All five digits extended and separated, palm facing camera.', limitations: 'Pressed fingers lower spread score.' },
  { id: 'closed_fist', token: 'STOP', handConfiguration: 'Index, middle, ring, and pinky curled into palm; thumb tucked.', limitations: 'Extreme side angles reduce landmark stability.' },
  { id: 'thumbs_up', token: 'YES', handConfiguration: 'Thumb extended upward above wrist; four fingers curled.', limitations: 'Orientation-dependent (+Y upward polarity).' },
  { id: 'thumbs_down', token: 'NO', handConfiguration: 'Thumb extended downward below wrist; four fingers curled.', limitations: 'Orientation-dependent (-Y downward polarity).' },
  { id: 'ok_sign', token: 'OK', handConfiguration: 'Thumb and index tips pinched; middle, ring, and pinky extended.', limitations: 'Requires visible thumb-index pinch loop.' },
  { id: 'peace_sign', token: 'PEACE', handConfiguration: 'Index and middle extended in a V; thumb, ring, pinky curled.', limitations: 'Closed V lowers finger separation score.' },
  { id: 'pointing_index', token: 'ATTENTION', handConfiguration: 'Index extended; thumb, middle, ring, and pinky curled.', limitations: 'Pointing straight into lens foreshortens index.' },
  { id: 'three_fingers', token: 'THREE', handConfiguration: 'Index, middle, and ring extended; thumb and pinky curled.', limitations: 'Thumb must stay tucked away from OK sign.' },
  { id: 'four_fingers', token: 'FOUR', handConfiguration: 'Index, middle, ring, and pinky extended; thumb tucked across palm.', limitations: 'Extended thumb triggers open_palm instead.' },
  { id: 'i_love_you', token: 'I LOVE YOU', handConfiguration: 'Thumb, index, and pinky extended; middle and ring curled.', limitations: 'Middle and ring must remain clearly curled.' },
  { id: 'call_me', token: 'CALL', handConfiguration: 'Thumb and pinky extended; index, middle, and ring curled.', limitations: 'Half-curled pinky may overlap closed_fist.' },
  { id: 'l_sign', token: 'SPACE (control)', handConfiguration: 'Thumb and index extended perpendicular; middle, ring, pinky curled.', limitations: 'Inserts a whitespace separator in transcript.' },
]

function normalizeApiItem(entry: GestureEntry): ReferenceItem {
  return {
    id: entry.id,
    token: entry.display.trim() === '' ? 'SPACE (control)' : entry.display,
    handConfiguration: entry.handConfiguration,
    limitations: entry.limitations,
  }
}

export default function ReferenceVocabulary() {
  const [items, setItems] = useState<ReferenceItem[]>(FALLBACK_REFERENCE_12)
  const [fromApi, setFromApi] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .vocabulary({ engine: 'landmark_core', timeoutMs: 4000 })
      .then((res) => {
        if (!cancelled && Array.isArray(res.gestures) && res.gestures.length > 0) {
          setItems(res.gestures.map(normalizeApiItem))
          setFromApi(true)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Section id="reference">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <SectionHead
          eyebrow="Reference vocabulary"
          index="03"
          title={
            <>
              Twelve static classes,
              <br />
              explicitly <span className="italic text-accent">mapped</span>.
            </>
          }
          intro="These twelve handshape classes and text mappings define what landmark_core can match today. They are deterministic engine rules—not twelve linguistically validated ASL or ISL signs."
        />
        <span className="h-fit shrink-0 rounded-full border border-line bg-surface px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ivory-muted">
          {fromApi ? 'Synced from /api/v1/gestures?engine=landmark_core' : 'Static specification · landmark_core'}
        </span>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, idx) => (
          <Reveal key={item.id} delay={(idx % 3) * 0.03} className="rounded-xl border border-line bg-surface p-5 transition-colors hover:border-line-strong">
            <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
              <code className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent">{item.id}</code>
              <span className="font-display text-[1.45rem] leading-none text-ivory">{item.token}</span>
            </div>
            <p className="mt-3 text-[0.86rem] leading-relaxed text-ivory-soft">{item.handConfiguration}</p>
            <p className="mt-2 font-mono text-[10.5px] leading-relaxed text-ivory-faint">{item.limitations}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}
