# SignSync — Independent Product Design

Branch: `feature/signsync-independent-frontend`
Baseline for comparison: `feature/signsync-product-rebrand` (`c6372d7`)

This document is the design contract for the reconstruction. It records what the
product actually is, three directions that were considered, the one that was
chosen and why, and the system the interface is built from.

---

## Stage A — What the product actually is

### Verified capability (from the running API, not from marketing copy)

| Surface | Endpoint | What it returns |
|---|---|---|
| Liveness | `GET /api/v1/health` | registry / classifier / detector status, loaded model id, engine count |
| Vocabulary | `GET /api/v1/gestures` | 12 `coreGestures`, scope flags, counts |
| Decision policy | `GET /api/v1/model/info` | active engine, thresholds, trained/calibrated flags |
| Frame | `POST /api/v1/predict/frame` | base64 JPEG → prediction |
| Upload | `POST /api/v1/predict/image` | multipart image → prediction |
| Datasets | `GET/POST /api/v1/dataset*` | operator-gated, consent-gated capture and training |
| Models | `POST /api/v1/models/{id}/promote`, `/models/rollback` | operator-gated promotion |

A prediction carries `status`, `confidence`, `margin`, optional `gesture`,
`alternatives`, `hand`, `timing`, `model`. Five statuses exist and only
`recognized` may insert text: `recognized`, `uncertain`, `unknown`, `rest`,
`no_hand`. This five-state contract is the most important thing the interface has
to show, because it is the product's honesty mechanism.

### The truth the interface must carry

- 12 **static handshapes**, not signs. `open_palm` maps to the word `HELLO`, but an
  open palm is not the sign for hello.
- `landmark_core` is deterministic geometry over 21 MediaPipe landmarks.
  `trained: false`, `calibrated: false`. It is not a learned model.
- The inherited CNN scored **3.85% top-1** (1 of 26, chance) and is blocked.
- **Zero human participants.** No human accuracy figure exists.
- One hand, one frame. No motion, no second hand, no face or body, no grammar.
- 17 of the 19 signs in the Mission 04 target list are structurally unreachable.

### Users and jobs

1. **Curious visitor** — "what does this actually do?" Needs a five-second answer and
   a reason to trust it.
2. **Operator / researcher** — wants to capture samples, train, and see which model
   is live. Needs density and explicit gates, not marketing.
3. **Reviewer / sceptic** — wants the failure numbers. Needs them reachable in one
   click, not buried.

### Constraints

- React 18 + Vite, FastAPI serves the built SPA on one origin.
- API contracts are frozen; the redesign is presentation and interaction only.
- Dataset routes stay operator-gated and consent-gated. The interface must not
  make them easier to bypass.
- No new runtime dependencies: no animation library, no component kit.

---

## Stage B — Three directions

### Direction 1 — "Kiosk"

Large touch-first surface, one giant camera tile, oversized status word, minimal
chrome. Aimed at a museum or lobby demo.

- **Strengths:** instantly legible; the five states read at three metres.
- **Weaknesses:** hides the uncertainty machinery behind a slogan; no room for the
  reference catalogue or the operator surface; fails the sceptic; poor on desktop
  where a 16:9 tile wastes most of the viewport.
- **Verdict:** wrong product. SignSync is an instrument to inspect, not a kiosk to
  walk past.

### Direction 2 — "Console"

Dark, dense, three-pane engineering console: stream list, camera, log. Everything
visible at once.

- **Strengths:** honest, powerful for the operator, no decoration.
- **Weaknesses:** a first-time visitor sees a monitoring tool and cannot find the
  product; every pane competes for attention; mobile collapses into unusable
  density; encourages fake "telemetry" theatre.
- **Verdict:** right audience, wrong first impression.

### Direction 3 — "Register" (chosen)

An editorial instrument: the interface is laid out like a technical register — a
ruled page with plates, columns, and annotations. Recognition is presented as a
**specimen sheet**: the camera is the specimen, the transcript is the record, the
state is the reading.

- **Why it wins:** the metaphor does real work. A register is *exactly* what this
  product is — a numbered, closed inventory of handshapes, each with a plate, a
  token, and a stated limitation. It gives the sceptic a place to stand (the
  method page), gives the operator a control surface (the lab), and gives the
  visitor one sentence and one image in five seconds. It also rules out the visual
  clichés: a ruled register has no gradients, no floating cards, no glass.
- **Risk accepted:** dark ground can feel austere. Mitigated with generous type
  scale, warm off-white text, and a single vermilion accent used only for state.

---

## Information architecture

| Route | Purpose | Primary action |
|---|---|---|
| `/` | What SignSync is, in one screen | Open the workspace |
| `/recognise` | The recognition workspace | Start camera or drop an image |
| `/reference` | The 12 plates | Read a handshape's limits |
| `/method` | How it works and what is unmeasured | Read the evidence |
| `/engine` | Live model + engine registry | Verify what is running |
| `/lab` | Dataset Studio, consent and training | Capture a sample |

Legacy paths `/app` and `/dataset` redirect to `/recognise` and `/lab` so existing
links and documentation do not break.

Navigation is a single top rule: wordmark, four destinations, live status dot.
The lab is deliberately last and marks itself as operator-gated.

---

## Design system

### Brand

- **Name:** SignSync. Wordmark set in the display serif, followed by a vermilion
  8px square — the "record mark".
- **Metaphor:** register of specimens, not dashboard.
- **Voice:** declarative, quantified, no adjectives that cannot be measured.

### Colour

| Token | Value | Role |
|---|---|---|
| `--ground` | `#0B0C0E` | page |
| `--panel` | `#121418` | specimen surfaces |
| `--raise` | `#191C21` | controls, inputs |
| `--rule` | `#262A31` | hairlines |
| `--rule-strong` | `#3A404A` | emphasis rules |
| `--text` | `#ECE8E1` | primary |
| `--text-dim` | `#A8A49B` | secondary |
| `--text-faint` | `#6F6C66` | annotations |
| `--signal` | `#E4572E` | state, focus, action |
| `--verify` | `#6FA287` | confirmed reading |
| `--warn` | `#D8A657` | rejection, caution |

One accent. State colour never decorates; it always means something.

### Typography

- Display: `Georgia, 'Times New Roman', serif` — headlines and the wordmark.
- UI: system sans (`Segoe UI`, `-apple-system`, `Helvetica Neue`, `Arial`).
- Data and labels: system mono, uppercase, `0.16em` tracking at 11px.
- Scale: 11 / 12 / 14 / 16 / 18 / 24 / 34 / 52 / 76. Line height 1.45 body, 1.02 display.

### Space, grid, geometry

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Page: max 1180px, 20px gutters under 640px, 40px above.
- 12-column grid, 24px gap; workspace uses 7/5 split.
- **Radius 0.** Corners are square except 2px on inputs.
- **No shadows.** Depth comes from rule weight and panel value only.
- Rules are 1px; a section is separated by a rule, not a card.

### Components

- **Button:** square, 1px rule, mono uppercase label, 13px; primary = signal fill
  with ground text; quiet = transparent with rule. Focus = 2px signal outline offset 2px.
- **Field:** `--raise` background, 1px rule, 2px radius, mono label above.
- **Status pill:** 8px square + mono word, never a rounded chip.
- **Meter:** 1px rule track, 3px signal fill, tabular numerals.
- **Plate:** a numbered specimen — index `01`, glyph, token, one-line limitation.

### Motion

120–160ms, opacity and 4px translate only. No parallax, no loops, no bounce.
Reduced-motion query disables all transitions. Nothing moves that is not a state
change, and state changes are also announced in text.

### Accessibility

Semantic landmarks (`header`, `nav`, `main`, `footer`), one `h1` per route, skip
link, visible focus, `aria-live="polite"` for recognition state, 4.5:1 minimum on
text, 44px minimum hit targets, full keyboard operation, no colour-only meaning.

---

## Per-area experience

### 1. Landing

- **Objective:** understand product and limits in five seconds.
- **Hierarchy:** claim (one line) → scope strip (12 plates, static only) → what it
  does / does not / has not been measured → method link → CTA.
- **States:** static; a live health dot reflects API reachability.
- **Mobile:** plates become a 2-column grid; claim type steps down to 34px.

### 2. Recognition workspace

- **Objective:** read one hand and build a transcript honestly.
- **Primary action:** start camera, or drop/choose an image.
- **Hierarchy:** specimen (camera/upload) → current reading (state, word, confidence,
  margin) → ledger (editable transcript) → readout (engine, model, latency).
- **States:** idle, requesting permission, active, paused, denied, unavailable,
  insecure context, request error, and the five recognition states.
- **Mobile:** specimen stacks above the ledger; controls stay 44px.

### 3. Reference

- **Objective:** know exactly what each handshape is and is not.
- **Primary action:** read a plate; filter by token type.
- **States:** loading, error with retry, empty filter result.

### 4. Method

- **Objective:** make the evidence checkable.
- **Content:** pipeline in five steps, the measured/unmeasured table, document links
  served from `/docs/*.md`, and the three blocked capabilities.

### 5. Engine

- **Objective:** prove what is running now.
- **Content:** health checks, active engine, thresholds, trained/calibrated flags,
  the blocked CNN with its 3.85% figure, uptime.

### 6. Lab (Dataset Studio)

- **Objective:** collect consented samples and train, without weakening the gate.
- **Content:** capture-disabled banner when the server refuses, consent checkbox that
  gates every capture, dataset list with counts, training with explicit F1 floor.
- **States:** disabled, no consent, capturing, error, success.

---

## What changes and what does not

| Layer | Decision |
|---|---|
| Visual composition | fully replaced; old landing, workspace and studio components removed |
| Design system | new (dark register, square geometry, serif display) |
| Routing | new IA with redirects from `/app` and `/dataset` |
| API client, hooks, transcript engine | kept; these are the contract and the tested logic |
| Backend | unchanged |
| Consent and operator gates | unchanged, surfaced more explicitly |
