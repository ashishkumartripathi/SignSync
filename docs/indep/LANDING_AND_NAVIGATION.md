# Landing page and navigation refinement

Date: 2026-12-05. Builds on the Electric Blue redesign; no visual identity change,
no backend change, no recognition change.

## 1. What existed before

The shell registered four hash routes in `src/main.js` and defaulted to `#/read`:

```js
{ path: '#/read',    label: 'Read',     view: ReadView }
{ path: '#/shapes',  label: 'Gestures', view: ShapesView }
{ path: '#/sessions',label: 'Sessions', view: SessionsView }
{ path: '#/method',  label: 'Method',   view: MethodView }
```

The app bar carried a live status pill reading `API ready · v0.1.0`, driven by a
15-second `pollHealth()`.

## 2. Routes after

`#/` is the front door and the default. `#/read` still opens the working workspace.

| Route | Label | Mode | View |
|---|---|---|---|
| `#/` | Home | landing | `LandingView` (new) |
| `#/read` | Read | app | `ReadView` |
| `#/shapes` | Gestures | app | `ShapesView` |
| `#/sessions` | Sessions | app | `SessionsView` |
| `#/method` | Method | app | `MethodView` |

The smallest safe change: one entry prepended to `ROUTES`, a `mode` field, and a
`normalise()` helper so `""`, `"#"` and `"#/"` all resolve to the front door. No
existing view was touched. `document.body.dataset.mode` and `.appbar--landing`
carry the presentation difference: on the landing page the bar is transparent and
borderless so the hero reads as one surface; in the application it is the solid
sticky bar it was.

Logo and `Home` both target `#/`. Footer now carries Read / Gestures / Sessions /
Method plus the limitation sentence.

## 3. Landing page composition

Six sections, in the order a first-time visitor needs them:

1. **Hero** — “Every gesture deserves to be understood.”, the supplied supporting
   copy, `Try SignSync →` (→ `#/read`) and `Explore gestures` (→ `#/shapes`).
   The figure is not stock art: it is the engine's own 21-landmark topology with
   the same bone list the overlay uses, plus capture brackets and one dashed
   measurement arc labelled *palm span*. The illustration therefore cannot drift
   from the data model.
2. **Problem and vision** — who is affected, what computer vision can attempt, and
   an amber callout stating that sign language is not a collection of static poses.
3. **How it works** — 01 Capture, 02 Analyse, 03 Read, each with a rule that
   matches what the code actually does (locate 21 landmarks, evaluate supported
   handshape rules, present a shape *or* explain the refusal).
4. **Capabilities** — the eight shipped capabilities, followed by a bordered limits
   block: “A reading is a measurement, not a translation.”, motion/two-handed/
   grammar out of scope, and an explicit statement that no accuracy figure is claimed.
5. **Product preview** — a mock built from the real class names (`.stage__frame`,
   `.chip`, `.panel__title`), captioned *Illustrative preview*, showing the
   workspace **as it opens**: camera idle, no reading, empty transcript. It shows a
   recognition *panel* without inventing a recognition result.
6. **Closing CTA** — “Start with a gesture. Explore what is possible.”

No stock imagery, no gradient hero, no decorative icon sets. The only new graphic is
the landmark figure.

## 4. Removing the status indicator

Removed: the `#conn` block in `index.html` and its DOM wiring, including the visible
`API ready · v0.1.0` text.

Preserved:

* `pollHealth()` still runs on load and every 15 s, and still calls `GET /api/v2/health`.
* Its result is written to `<html data-api="ok|degraded|offline">` and
  `<html data-api-version="…">` — invisible to users, readable by diagnostics and tests.
* All API error handling is untouched: `ApiError` codes still drive the messages in
  the workspace, the camera failure states are unchanged, and the transcript/session
  toasts are unchanged.

No replacement badge was added. Verified in the browser: the rendered body contains
neither `API ready` nor `v0.1.0`, while `data-api` reads `ok` and `data-api-version`
reads `0.1.0`.

## 5. Verification

All checks below were run against the built bundle served by the real API.

| # | Check | Result |
|---|---|---|
| 1 | `#/` renders the landing page | PASS — h1 `Every gesture deserves to be understood.` |
| 2 | `#/read` renders the workspace | PASS — stage present, hash `#/read` |
| 3 | `#/shapes`, `#/sessions`, `#/method` | PASS — correct `aria-current` on each |
| 4 | CTAs and nav | PASS — Try → `#/read`, Explore → `#/shapes`, logo → `#/`, footer Method → `#/method` |
| 5 | No API badge | PASS — body has no `API ready`, no version string |
| 6 | Health still polled | PASS — `data-api=ok`, `data-api-version=0.1.0` |
| 7 | Backend tests | PASS — `tests=141 failures=0 errors=0 skipped=0` |
| 8 | Frontend tests | PASS — `# pass 9`, `# fail 0` |
| 9 | Production build | PASS — `main.js 35.8 KiB`, `main.css 25.0 KiB`, 6 files, 165.2 KiB total |
| 10 | Layout 1440 / 768 / 390 | PASS — `overflow=false` at each width |
| 11 | Console / network | PASS — 0 console errors, 0 failed requests, 0 4xx/5xx |

`checks=17 failed=0` from `docs/indep/shots/ui/landing-verification.json`.

Keyboard order on the landing page starts at the skip link and continues through
brand → Home → Read → Gestures → Sessions, each with a 2 px visible outline.

## 6. Screenshots

`docs/indep/shots/ui/landing-1440x900.png` (full page, 1440×3333),
`landing-390x844.png` (full page, 390×4984), `landing-768x1024.png`.

## 7. Known limitations

* **The preview is static.** It reuses the real class names, but it is markup, not a
  mounted `ReadView`. It is captioned as illustrative and shows no reading.
* **The hero figure is a diagram**, drawn from hard-coded landmark coordinates that
  match the topology — not a photograph and not live detection.
* **Landing page has no camera path.** Every CTA leads into the application; nothing
  on the landing page requests camera permission.
* **Health remains user-invisible even when the API is down.** A visitor with the API
  offline sees a working page and gets the failure in the workspace when they try to
  read something, which is where it is actionable. `data-api="offline"` records it.
* Fonts remain latin-subset; `dist/` remains uncommitted.

## 8. Files changed

```
product/frontend/src/views/landing.js   new — six sections + landmark figure
product/frontend/src/landing.css        new — hero, bands, steps, capabilities, preview, closing, footer nav
product/frontend/src/main.js            landing route, normalise(), mode, health to data attributes
product/frontend/index.html             removed #conn; footer nav; brand → #/
product/frontend/src/styles.css         imports landing.css
product/frontend/src/icons.js           arrow-right, scan
docs/indep/shots/ui/landing-*           screenshots + landing-verification.json
```

No backend file, API contract, route destination or recognition threshold changed.
