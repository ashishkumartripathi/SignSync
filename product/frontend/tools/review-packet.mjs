/**
 * Builds the reviewer packet from the catalogue, the fidelity audit and the
 * captured frames. No browser, no network, no opinions: it only assembles what
 * already exists into something a signer can work through.
 *
 *   node tools/model-capture.mjs --packet     (captures the frames)
 *   node tools/review-packet.mjs              (assembles this document)
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { EXPRESSIONS } from '../src/asl/catalogue.js'
import { ASSESSMENTS, FEATURES, REVIEW_STATUS, VERDICTS } from '../src/asl/fidelity.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..', '..', '..')
const docs = path.join(repo, 'docs', 'indep')
const shots = path.join(docs, 'shots', 'asl', 'v2')

const SHORT = {
  SOURCE_SUPPORTED: 'SUPPORTED',
  SOURCE_AMBIGUOUS: 'AMBIG',
  IMPLEMENTATION_MATCHES_DESCRIPTION: 'MATCH',
  IMPLEMENTATION_APPROXIMATE: 'APPROX',
  IMPLEMENTATION_MISSING_FEATURE: 'MISSING',
  REQUIRES_SIGNER_REVIEW: 'REVIEW',
}
const short = (code) => SHORT[VERDICTS[code] || code] || code

const slugify = (label) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const cell = (value) => String(value || '—').replace(/\|/g, '\\|').replace(/\n/g, ' ')

async function main() {
  const available = new Set(
    (await readdir(shots).catch(() => [])).filter((file) => file.startsWith('review-') && file.endsWith('.png')),
  )

  const lines = []
  lines.push('# Reviewer packet — ASL gesture library')
  lines.push('')
  lines.push('A working document for an ASL instructor or a Deaf ASL signer. It assembles,')
  lines.push('for each of the nineteen expressions, what the cited source says, what the')
  lines.push('3D model currently renders, and where the fidelity audit believes the two')
  lines.push('diverge. It contains **no review, no rating and no validation**.')
  lines.push('')
  lines.push(`Every entry carries \`reviewStatus: ${REVIEW_STATUS}\`. Nothing in the library is`)
  lines.push('community-validated, and nothing may be described as such until a completed')
  lines.push('record exists in `docs/indep/reviews/`.')
  lines.push('')
  lines.push('## How to use this packet')
  lines.push('')
  lines.push('1. Read the source line for the parameter under discussion before looking at the')
  lines.push('   render, so the description does not get reinterpreted by the image.')
  lines.push('2. Open the same sign in the application (`#/shapes`) to play it. The four frames')
  lines.push('   below are stills: start, end, back and side. Playback, scrubbing and free')
  lines.push('   rotation are in the app.')
  lines.push('3. Record findings in `docs/indep/reviews/` using the shape in')
  lines.push('   `REVIEWER_VALIDATION_PROTOCOL.md`. One file per reviewer per session.')
  lines.push('4. If a sign is wrong, say which of the four parameters is wrong — handshape,')
  lines.push('   location, movement or orientation — because those are what can be changed.')
  lines.push('')
  lines.push('## The nine questions worth asking of every sign')
  lines.push('')
  lines.push('| # | Question |')
  lines.push('| --- | --- |')
  lines.push('| 1 | Is the handshape the one you would produce? |')
  lines.push('| 2 | Is the palm facing the right way at the start and at the end? |')
  lines.push('| 3 | Is the hand in the right place relative to the body? |')
  lines.push('| 4 | Does it move in the right direction, and far enough? |')
  lines.push('| 5 | Does it touch what it is supposed to touch? |')
  lines.push('| 6 | Is it repeated the right number of times? |')
  lines.push('| 7 | Do the two hands have the right roles, and the right timing? |')
  lines.push('| 8 | Does the movement read as the sign without the face? |')
  lines.push('| 9 | Would a Deaf signer accept this as a demonstration of the sign? |')
  lines.push('')

  lines.push('## Index')
  lines.push('')
  lines.push('| # | Sign | Hands | Fidelity | Issues to look at |')
  lines.push('| --- | --- | --- | --- | --- |')
  EXPRESSIONS.forEach((entry, index) => {
    const record = ASSESSMENTS[entry.id]
    const issues = FEATURES
      .filter(([key]) => ['MISSING', 'APPROX'].includes(short(record[key][0])))
      .map(([, label]) => label)
      .join(', ')
    lines.push(`| ${String(index + 1).padStart(2, '0')} | ${entry.label} | ${entry.hand_count} | ${short(record.overall)} | ${issues || '—'} |`)
  })
  lines.push('')

  EXPRESSIONS.forEach((entry, index) => {
    const record = ASSESSMENTS[entry.id]
    const slug = `${String(index + 1).padStart(2, '0')}-${slugify(entry.label)}`
    const image = (kind) => {
      const name = `review-${slug}-${kind}.png`
      return available.has(name) ? `![${kind}](shots/asl/v2/${name})` : '_not captured_'
    }

    lines.push(`---`)
    lines.push('')
    lines.push(`## ${String(index + 1).padStart(2, '0')} · ${entry.label}`)
    lines.push('')
    lines.push(`\`${entry.id}\` · ${entry.hand_count} hand${entry.hand_count > 1 ? 's' : ''} · ${entry.category} · ${entry.sign_type.replace('_', ' ')} · catalogue verification \`${entry.verification}\` · fidelity **${short(record.overall)}**`)
    lines.push('')
    lines.push('**Source description**')
    lines.push('')
    lines.push('| Parameter | What the cited source says |')
    lines.push('| --- | --- |')
    lines.push(`| Handshape | ${cell(entry.hand_configuration)} |`)
    lines.push(`| Palm orientation | ${cell(entry.palm_orientation)} |`)
    lines.push(`| Starting position | ${cell(entry.starting_pose)} |`)
    lines.push(`| Movement | ${cell(entry.movement)} |`)
    lines.push(`| Contact | ${cell(entry.contact_points)} |`)
    lines.push(`| Repetition | ${cell(entry.repetition)} |`)
    lines.push(`| Non-manual | ${cell(entry.non_manual)} |`)
    lines.push(`| Meaning | ${cell(entry.meaning)} |`)
    lines.push('')
    if (entry.notes) {
      lines.push(`> ${entry.notes}`)
      lines.push('')
    }
    lines.push('**Current rendering** — start, end, back, side')
    lines.push('')
    lines.push(`| Start | End |`)
    lines.push('| --- | --- |')
    lines.push(`| ${image('start')} | ${image('end')} |`)
    lines.push('')
    lines.push(`| Back | Side |`)
    lines.push('| --- | --- |')
    lines.push(`| ${image('back')} | ${image('side')} |`)
    lines.push('')
    lines.push('**Audit findings for this sign**')
    lines.push('')
    lines.push('| Parameter | Verdict | Basis |')
    lines.push('| --- | --- | --- |')
    for (const [key, label] of FEATURES) {
      const [verdict, note] = record[key]
      lines.push(`| ${label} | ${short(verdict)} | ${cell(note)} |`)
    }
    lines.push('')
    if (record.concerns && record.concerns.length) {
      lines.push('Questions for the reviewer:')
      lines.push('')
      for (const concern of record.concerns) lines.push(`- ${concern}`)
      lines.push('')
    }
    lines.push('**Review record** — fill in only if you are reviewing this sign')
    lines.push('')
    lines.push('| Field | Entry |')
    lines.push('| --- | --- |')
    lines.push('| Reviewer | |')
    lines.push('| Date | |')
    lines.push('| Handshape | ☐ correct ☐ minor ☐ wrong — |')
    lines.push('| Orientation | ☐ correct ☐ minor ☐ wrong — |')
    lines.push('| Location | ☐ correct ☐ minor ☐ wrong — |')
    lines.push('| Movement | ☐ correct ☐ minor ☐ wrong — |')
    lines.push('| Contact | ☐ correct ☐ minor ☐ wrong — |')
    lines.push('| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |')
    lines.push('| Notes | |')
    lines.push('')
    lines.push('Sources:')
    lines.push('')
    for (const source of entry.sources) lines.push(`- [${source.title}](${source.url}) — ${source.kind}`)
    lines.push('')
  })

  lines.push('---')
  lines.push('')
  lines.push('## What this packet is not')
  lines.push('')
  lines.push('It is not a validation, an endorsement or an ASL reference. The 3D model is a')
  lines.push('visualisation of written descriptions, not a recording of a signer. A completed')
  lines.push('review records one qualified person\'s judgement of this build on one date; it is')
  lines.push('not a claim that the library is correct in general, and it does not extend to')
  lines.push('the recognition engine.')

  await mkdir(docs, { recursive: true })
  await writeFile(path.join(docs, 'SIGN_REVIEW_PACKET.md'), `${lines.join('\n')}\n`)

  await mkdir(path.join(docs, 'reviews'), { recursive: true })
  await writeFile(
    path.join(docs, 'reviews', 'README.md'),
    `${[
      '# Review records',
      '',
      'One JSON file per reviewer session, named `<reviewer-id>-<YYYY-MM-DD>.json`.',
      'Nothing else belongs in this directory.',
      '',
      'A record is only created from an actual session with an actual reviewer. Do not',
      'create placeholder records, do not fill in a review on someone\'s behalf, and do not',
      'describe an entry as community-validated on the strength of anything but a completed',
      'record here.',
      '',
      'Schema:',
      '',
      '```json',
      JSON.stringify({
        reviewer: { name: 'string', role: 'Deaf ASL signer | ASL instructor | other', consent: 'string — how consent to be named was given' },
        date: 'YYYY-MM-DD',
        build: 'git commit sha of the build that was reviewed',
        method: 'in-person | remote, screen shared',
        signs: [
          {
            id: 'hello',
            handshape: 'correct | minor | wrong',
            orientation: 'correct | minor | wrong',
            location: 'correct | minor | wrong',
            movement: 'correct | minor | wrong',
            contact: 'correct | minor | wrong',
            overall: 'acceptable | needs-correction | do-not-show',
            notes: 'free text, in the reviewer\'s own words',
          },
        ],
        summary: 'free text',
      }, null, 2),
      '```',
      '',
      '`docs/indep/reviews/log.json` is the machine-readable index. It is an empty array',
      'until a session has happened, and it must stay empty if none has.',
      '',
    ].join('\n')}`,
  )

  let log = '[]'
  try {
    log = await readFile(path.join(docs, 'reviews', 'log.json'), 'utf8')
  } catch {
    await writeFile(path.join(docs, 'reviews', 'log.json'), '[]\n')
  }

  const records = JSON.parse(log)
  console.log(`packet written · ${available.size} frames · ${records.length} review record(s) on file`)
  if (records.length === 0) console.log('  no human review has been recorded; nothing may be described as validated')
}

main()
