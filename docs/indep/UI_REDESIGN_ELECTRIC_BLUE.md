# Electric Blue — visual identity and UI redesign

Date: 2026-12-05. Scope: the independent Accio build under `product/`. No backend
behaviour, API contract, recognition threshold or route was changed.

## 1. Baseline before the redesign

Recorded before touching a file:

| Check | Result |
|---|---|
| Backend suite | `141 passed, 0 failed, 0 skipped` |
| Frontend suite | `# pass 9`, `# fail 0` |
| Routes | `#/read`, `#/shapes`, `#/sessions`, `#/method` |
| Styling | one 621-line `styles.css`, dark "instruments" theme |
| Frontend source | 10 files, 39 KB, no framework, esbuild build |
| Known defects at baseline | none open; the previous mission's two cosmetic defects (idle placeholder bar, focus ring on `<main>`) were fixed by this redesign's rewrite |

## 2. Design system

Tokens live in one place — `src/styles.css` `:root` — and no view hard-codes a
colour except the landmark overlay, which needs canvas-safe values.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F5F7FA` | page background |
| `--surface` | `#FFFFFF` | panels, cards, inputs |
| `--surface-2` | `#FAFBFD` | inputs, transcript |
| `--surface-sunken` | `#F0F3F8` | camera idle plate, meter track |
| `--blue` | `#356AE6` | primary buttons, active nav, focus |
| `--blue-deep` | `#2858C7` | hover, links, recognition token |
| `--blue-soft` | `#83A9FF` | meter gradient start, hover borders |
| `--blue-pale` | `#EAF0FF` | active nav pill, chips, callouts |
| `--ink` | `#182238` | primary type |
| `--slate` | `#5C6A7E` | secondary type |
| `--slate-strong` | `#414E60` | prose, labels |
| `--line` / `--line-strong` | `#E2E7F0` / `#CCD5E4` | 1px borders |
| `--success` / `--success-ink` | `#287A68` / `#1C5F52` | positive states |
| `--warn` / `--warn-ink` | `#D99527` / `#7F5205` | caution states |
| `--error` / `--error-ink` | `#D94D58` / `#A12B35` | failure states |

Two deliberate additions to the supplied palette: darker *text* variants of slate and
of the semantic colours. The supplied `#68758B` measures **4.34:1** on `#F5F7FA`,
below the 4.5:1 AA floor for body text; the semantic hues (`#D99527`, `#D94D58`) are
2.4:1 and 3.4:1 on white. They remain as icon and border tints, while text uses the
`-ink` variants. Measured values are in §7.

Electric Blue is used for: primary action, active navigation, focus rings, the
camera edge, landmark bones, selected gesture state, recognition token and links.
It is never a page background and never a large fill.

**Type.** Manrope (display, 500–800), Inter (body, 400–700), JetBrains Mono
(technical labels and numbers). All three are self-hosted as latin-subset `woff2`
(47.1 / 24.0 / 30.7 KiB) under `src/fonts/`, so the page makes no third-party
request and the CSP stays `'self'`.

**Shape.** Radii 8 / 12 / 16 / pill; 1px borders; two shadow levels
(`0 1px 3px` resting, `0 10px 30px` lifted). No gradients except the 6px meter fill
and one very low-opacity page wash inside the camera plate.

## 3. Application structure

Unchanged routes and navigation model, restyled:

| Route | Purpose | Change |
|---|---|---|
| `#/read` | workspace | rebuilt markup: state chips, camera frame, reading card, transcript, limit note |
| `#/shapes` | gesture reference | renamed "Gestures"; schematic hand diagrams; search; `aria-pressed` selection |
| `#/sessions` | saved readings | rows with Open / Export / Delete; clearer empty state |
| `#/method` | capability contract | served contract rendered as sections, including what is *not* measured |

Shell: sticky translucent app bar with wordmark, primary nav (active = blue pill +
underline), API status pill. Mobile: nav becomes a horizontally scrollable row under
the wordmark; nothing is hidden behind a hamburger.

## 4. Recognition states

Ten states are distinguished, and each carries a word and an icon as well as a tint:

| State | Chip text | Tone | Where |
|---|---|---|---|
| Ready | `No reading yet` / `Camera idle` | neutral | reading card + stage badge |
| Permission required | `Permission required` | amber | stage badge, with instructions in the plate |
| Camera starting | `Camera starting` | blue | stage badge |
| Camera active | `Camera active` | teal | stage badge |
| Hand detected | `Hand detected` | amber | result chip when a hand is present but rejected |
| Success | `Recognised` | teal | result chip + token + label |
| No hand | `No hand` | neutral | result chip + guidance |
| Unknown gesture | `Unknown gesture` | amber | result chip + explanation |
| Ambiguous | `Ambiguous` | amber | result chip + corrective guidance |
| Camera error | `No camera found` | red | stage badge + fallback instructions |

Confidence is not presented as a percentage of correctness: the card shows the
**rule score** (0–1 fit of the winning rule), the **margin** over the runner-up, both
gates, and measured latency. Alternatives are listed with their scores. Nothing is
shown before a response arrives.

## 5. Preserved functionality

Verified by reading the code and by the browser run, not by assertion:

* Camera: start, pause/resume, stop, permission-denied and no-device handling.
* Frame loop at 420 ms, single in-flight request, skipped while the tab is hidden.
* Upload path: object URL preview, natural-size overlay mapping, same engine call.
* Landmark overlay: cover mapping for video (mirrored), contain mapping for stills.
* Transcript: three-frame hold before commit, undo/space/clear/copy, localStorage.
* Sessions: start, end, save each committed token, export `.txt`, list/open/delete.
* API: `/health`, `/capabilities`, `/shapes`, `/recognize`, `/sessions`, `/export`
  — same client module, same endpoints, same payloads.
* No backend file was modified, no threshold changed, no route removed.

## 6. Responsive results

Measured in Chromium at each width, full-page, no horizontal overflow anywhere:

| Width | Stage | Controls on first screen | Overflow |
|---|---|---|---|
| 1440×900 | 718×449 | yes | no |
| 1024×768 | 966×369 | yes | no |
| 768×1024 | 730×512 | yes | no |
| 430×932 | 400×300 | yes | no |
| 390×844 | 360×270 | yes | no |

At ≤1080 the workspace becomes one column and the stage is a 16:9 frame capped at
48vh — a plain 16:10 frame at 1024×768 pushed the camera controls below the fold,
which the first verification run caught. At ≤780 the frame returns to 4:3, capped at
50vh.

## 7. Accessibility

**Contrast**, computed with the WCAG relative-luminance formula (sRGB linearised):

| Pair | Ratio | Result |
|---|---|---|
| ink on bg | 14.77 | AA |
| ink on surface | 15.85 | AA |
| slate `#5C6A7E` on bg | 5.13 | AA |
| slate on surface | 5.50 | AA |
| slate on sunken | 4.95 | AA |
| slate-strong on surface | 7.88 | AA |
| blue text on white | 4.82 | AA |
| blue-deep on pale | 5.56 | AA |
| white on blue | 4.82 | AA (button label) |
| success-ink on tint | 6.65 | AA |
| warn-ink on tint | 6.14 | AA |
| error-ink on tint | 6.41 | AA |

The first pass failed: `#68758B` measured 4.34:1 on the page background and 4.19:1 on
the sunken surface. Both were replaced before shipping.

**Keyboard.** Tab order from the workspace: `Start camera → file input → transcript →
Undo word → Space → Clear → Copy`, each with a computed `outline: solid 2px
rgb(53, 106, 230)` (verified in the browser, not assumed). A skip link precedes the
app bar; `main` is focusable and receives focus on route change.

**Not colour alone.** Every chip, badge and limit line pairs a tint with a word and a
glyph. The gesture cards use border, background and `aria-pressed` together.

**Reduced motion.** `prefers-reduced-motion: reduce` collapses all transitions and
animations to 0.001 ms.

**Semantics.** One `h1` per route, `header`/`nav`/`main`/`footer` landmarks, buttons
are `<button type="button">`, the file picker is a labelled `<label for>`, live
regions announce camera and recognition changes, `aria-current="page"` marks the
active route.

## 8. Verification

| Check | Command | Result |
|---|---|---|
| Backend | `pytest` | `tests=141 failures=0 errors=0 skipped=0` |
| Frontend unit | `node --test` | `# pass 9`, `# fail 0` |
| Production build | `node build.mjs` | `main.js 28.0 KiB`, `main.css 16.8 KiB`, 3 font assets, 7 files total |
| Routes | Playwright, 4 routes × 5 widths | 20 page loads, `overflow=false` each |
| Camera | Playwright | `idle → active (6 recognize posts, 1280×720) → paused → active → idle` |
| Denied | Playwright | `Permission required` + blocked-camera instructions |
| No device | Playwright | `No camera found` + upload fallback instructions |
| Console | Playwright | 0 errors |
| Network | Playwright | 0 failed requests, 0 4xx/5xx |

Screenshots: `docs/indep/shots/ui/` — 4 routes at 1440×900 and 390×844, plus the
four camera states at 1440×900. Raw results: `docs/indep/shots/ui/ui-verification.json`.

## 9. Defects found by verification and fixed

1. **Bundle never loaded.** The rewritten `index.html` lost the `<!--SCRIPT-->`
   marker, so `#main` stayed empty with no console error. Caught by the browser run,
   not by the build (which happily emitted a file nobody referenced).
2. **Dark slab over the empty state.** The `<video>` element painted its background
   before any stream existed, hiding the guidance. Now hidden until `data-live`.
3. **Stage shrank instead of filling.** `aspect-ratio` combined with only a
   `max-height` derived the width (737 px inside a 966 px panel). Fixed with
   `width: 100%`.
4. **Controls below the fold at 1024×768.** Fixed by the capped 16:9 frame.
5. **Contrast failure** in the supplied slate, fixed as described in §7.
6. **Indistinguishable gesture glyphs.** All twelve drew the same four strokes; curl
   now folds back at the knuckle and the thumb angle varies per shape.

## 10. Known limitations

* **The denial state is injected at `navigator.mediaDevices`.** Headless Chromium
  would not refuse `getUserMedia` on its own: with a device present it auto-grants,
  without one it reports `NotFound`. The app's handling is real; the trigger is
  simulated, and the screenshot is labelled as such.
* **The live-state screenshots use a synthetic video source** (`--use-fake-device-for-media-stream`).
  They prove the state machine, the frame loop and the overlay pipeline, not
  recognition on a hand.
* **Hand diagrams are schematic**, not photographs: five strokes encoding which
  fingers are extended. They are labelled by the card text, not by the drawing.
* **Fonts are latin-subset only.** Copy that needs Cyrillic, Greek or CJK will fall
  back to the system stack.
* **No physical-webcam acceptance run in this mission.** The previous mission's
  real-camera run still stands; the redesign changed only presentation, but the
  camera path has not been re-tested on hardware since.
* `dist/` is a build artefact and is not committed; run `npm run build` after clone.

## 11. Files changed

```
product/frontend/index.html          rebuilt shell, light theme, skip link, icon
product/frontend/build.mjs           added the .woff2 file loader
product/frontend/src/styles.css      rewritten: 621 → ~1,300 lines of tokens + layout
product/frontend/src/fonts.css       new: three @font-face declarations
product/frontend/src/fonts/*.woff2   new: self-hosted latin subsets
product/frontend/src/icons.js        new: 18 inline icons + schematic hand
product/frontend/src/ui.js           chip(), icon-bearing toast
product/frontend/src/main.js         shell: nav with aria-current, status pill
product/frontend/src/views/read.js   rebuilt markup and state chips
product/frontend/src/views/shapes.js rebuilt cards, search, selection
product/frontend/src/views/sessions.js rebuilt rows and empty state
product/frontend/src/views/method.js rebuilt contract sections
docs/indep/shots/ui/*                new screenshots and raw results
```

Nothing outside `product/frontend/` and `docs/indep/` was modified.
