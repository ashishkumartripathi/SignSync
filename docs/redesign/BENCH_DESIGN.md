# SignSync — "Bench" product design

Branch: `feature/signsync-bench-ui` (from `c6372d7`)
Prior Accio direction: `feature/signsync-independent-frontend` @ `ba04494`

## 0. Starting-state note

The brief names `feature/accio-integration` @ `9e1a04d` as the start. That tree has
33 backend files and **no `dataset_routes.py`, no `landmark_classifier.py`** — the
dataset API and the deterministic landmark engine do not exist there. Building the
required Dataset Studio and handshape reference against it would mean shipping a UI
wired to endpoints that 404.

So this work starts from `c6372d7`, the canonical application state with the
SignSync rename applied, and creates a separate branch from it. The canonical
frontend branch itself is untouched, as is `main`. This is the only deviation from
the stated starting point, and it is deliberate.

## 1. Review of earlier work (`ba04494`)

`ba04494` implements a direction called "Register": dark ground, serif display,
hairline rules, vermilion accent, top navigation, plate grid. Its engineering is
sound — hooks are wired correctly, the overlay maths is letterbox-correct, and it
carries five UI tests. Two things disqualify it as the answer here:

1. **Its visual system is now a known quantity.** Repeating it would be a second
   coat of the same paint, not independent thinking.
2. **Its hand diagrams fail at their only job.** Parametric strokes produce a box
   with antennae for I-LOVE-YOU; the thumb is visually recessive and there is no
   wrist. A handshape reference whose hands do not read as hands is not usable.

The plumbing decisions are reusable; the surface is not. Nothing in `ba04494` is
deleted or rewritten by this branch.

## 2. What the product is

Verified against the running API, not against copy:

- 12 static handshape classes, single hand, deterministic geometry over 21
  MediaPipe landmarks. `trained: false`, `calibrated: false`.
- Two independent rejection gates: confidence ≥ 0.62 and margin ≥ 0.14.
- One frame in, one reading out. `max_hands=2` is configured but only the
  best-scoring hand is kept.
- Latency measured on 26 real photographs: p50 175 ms, p95 217 ms.
- The inherited CNN is unusable: 3.85% top-1 (1 of 26), 0 of 5 on real images.
- Human validation: **zero participants, zero samples.**

## 3. Three concepts

### A — "Terminal"
A single-column, monospace-first console that behaves like a REPL: you type
nothing, you sign, and lines append. **Strength:** the tape metaphor is honest and
the whole product is one screen. **Weakness:** a terminal aesthetic signals
developer tooling, and the reference material has to live behind a command. First-
time comprehension suffers badly.

### B — "Bench" (selected)
A light, instrument-panel workspace. Pale ground, 1px frames, sans headings with
mono data, one electric blue accent. A fixed left rail holds navigation and live
status; the workspace is a three-pane bench — controls, calibrated viewfinder,
receipt-style tape. The landing page is a **spec sheet** of numbered rows rather
than a hero.

**Why it wins:** the product's defining property is that it reports measurements,
including its own uncertainty. A bench is where measurements are taken. The
composition also solves the reference problem — a datasheet laid out as a table
scales to 12 entries without becoming a card wall.

### C — "Wall"
Full-bleed camera with the reading in oversized type, everything else behind a
drawer. **Strength:** memorable, excellent on a phone in landscape. **Weakness:**
it hides the rejection reasons and the model identity, which are precisely what
this product must not hide.

## 4. Design system

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F3F3EF` | page ground |
| `--panel` | `#FFFFFF` | instrument surfaces |
| `--ink` | `#111318` | primary text |
| `--ink-2` | `#4B5058` | secondary |
| `--ink-3` | `#7B818B` | labels, meta |
| `--line` | `#D7D8D2` | 1px frames |
| `--line-2` | `#B5B7AF` | emphasis rules |
| `--blue` | `#1B4DFF` | primary action, active state |
| `--amber` | `#9A5B00` | caution / rejection |
| `--green` | `#1F7A4D` | healthy |

Type: `system-ui` for headings (600, tight tracking), `ui-monospace` for labels,
data, timestamps and the tape. **No serif anywhere** — deliberately the inverse of
the previous direction. Radius 3px on controls, 0 on panels. No shadows, no
gradients, no glass. Motion: 120ms, opacity and 2px translate only.

Grid: 12 columns, 1180px max content, 40px gutters; the rail is 216px fixed above
1024px, a horizontal bar below it.

## 5. Information architecture

| Route | Purpose |
|---|---|
| `/` | Spec sheet: what it reads, what it refuses, what is unmeasured |
| `/workspace` | Camera or image, live reading, tape, readout |
| `/reference` | The 12 classes as a table with drawing, token, description, limit |
| `/guide` | Pipeline, evidence table, out-of-scope, source documents |
| `/engine` | Live health, model identity, thresholds, blocked artefact |
| `/lab` | Consent-gated capture, datasets, training |

`/app` → `/workspace`, `/dataset` → `/lab` redirects preserve old links.

## 6. Per-area decisions

**Landing.** Opens with a one-sentence claim and three live figures pulled from the
API (classes, threshold, detector). Rows are numbered `01…05` and separated by
rules, so scanning is vertical and fast.

**Workspace.** Three panes. Left: source switch, engine facts, thresholds. Centre:
viewfinder with corner ticks and a letterbox-correct overlay. Right: the tape —
each committed token gets a line with its confidence and timestamp, monospaced, so
the transcript reads as a printout rather than a chat. Rejection appears in the
tape as an amber line, not a toast.

**Reference.** A table. Drawing, token, handshape, what it is not, and the stated
limitation. Filter by kind. Selecting a row is a real toggle that expands the
limitation text.

**Guide.** The pipeline as five numbered steps with the actual cost of the slowest
stage, then the evidence table with measured/not-measured split.

**Engine.** Health checks, model identity, `trained`/`calibrated` flags, both
thresholds, and the blocked CNN with its measured score.

**Lab.** A left form, right report layout. Consent is a checkbox that gates the
capture button — the server enforces it too. When the server reports capture
disabled, the UI says so in place of the form rather than offering a dead button.

## 7. Honesty constraints encoded in the UI

- Every number shown is fetched from the API or quoted from a measured document.
- No screen claims accuracy, training, calibration, or human validation.
- The tape never invents a token: it prints only what `status: recognized` returned.
- "Not yet measured" is a first-class category on the landing page.

## 8. Known weaknesses of this direction

- Light instrument panels are visually quieter than a dark console; the product may
  read as more conservative than it is.
- The tape's monospace density is poor at 200% zoom on narrow phones; the layout
  collapses to two panes below 720px and the readout moves under the viewfinder.
- Hand drawings remain schematic — improved over `ba04494` (wrist, thumb, pinch)
  but still diagrams, not photographs.
