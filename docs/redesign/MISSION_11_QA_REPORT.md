# Mission 11 — Bench QA Report

Branch: `feature/signsync-bench-ui-qa`
Source (candidate) commit: `3e48c08611b9119018d4fb9255740f7af81d052f`
Canonical branch observed at: `feature/sign-main-integration` @ `d7209d0` (untouched)
Environment: Windows 11, Node 22.23.2, Python 3.12.2 (`.venv-verify`), Edge via Playwright 1.65.2 (headless)

---

## 1. What was corrected

| Finding | Action |
|---|---|
| Committed `bench-workspace.png` showed **STREAMING** while idle | The source fix existed in `3e48c08`, but the committed image did not reflect it. All three legacy screenshots were deleted and replaced with a freshly captured set from the running candidate. |
| Muted text `--ink-3: #7b818b` was **3.53:1** on paper | Changed to `#656b73` → **4.84:1**, above the 4.5:1 AA threshold. |
| No teardown of the media stream on route change | `Workspace` now calls `stop()` on unmount through a ref; the hook's own cleanup remains, and `stop()` is idempotent. |
| New tests did not cover the behaviour the old suite covered | `bench.qa.test.tsx` adds 13 tests across camera presentation, image mode, transcript and lab. |

No other production behaviour was changed. No backend file was touched.

---

## 2. Evidence

### Screenshots (all from the running candidate, port 8100)

| File | Viewport |
|---|---|
| `docs/redesign/shots/qa/desktop-overview.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-workspace-idle.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-workspace-live-synthetic-device.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-reference.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-guide.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-engine.png` | 1440 × 900 |
| `docs/redesign/shots/qa/desktop-lab.png` | 1440 × 900 |
| `docs/redesign/shots/qa/mobile-overview.png` | 390 × 844 @ DPR 2 |
| `docs/redesign/shots/qa/mobile-workspace.png` | 390 × 844 @ DPR 2 |
| `docs/redesign/shots/qa/mobile-reference.png` | 390 × 844 @ DPR 2 |
| `docs/redesign/shots/qa/tablet-workspace.png` | 768 × 1024 |
| `docs/redesign/shots/qa/zoom-200-overview.png` | 720 × 450 @ DPR 2 (≈200% zoom) |

The "live" workspace image uses **Chromium's synthetic test device**, not a physical camera, and is named accordingly so it cannot be mistaken for a human test.

### Test and build results (this pass, not reused)

| Command | Result |
|---|---|
| `npx tsc -b` | 0 errors, exit 0 |
| `npx vitest run` | **4 files, 51 tests passed**, exit 0 |
| `npm run build` | success, exit 0 (chunked per route) |
| `node scripts/qa-evidence.mjs` | 9 route captures, 0 console errors |

`npm ci` was **not** re-run in this pass; the tree already had an installed `node_modules`, and `axe-core` was added with `npm install --save-dev`. `playwright-core` was installed with `--no-save` so the committed dependency set stays minimal — the evidence script documents that requirement in its header.

Test composition: 15 transcript (unchanged), 6 views, 13 bench QA, 17 accessibility/contrast assertions.

---

## 3. Accessibility

### Contrast (WCAG 2.1, computed, asserted in `a11y.qa.test.tsx`)

| Pair | Ratio | AA normal text |
|---|---|---|
| ink on paper | 16.70:1 | pass |
| ink-2 on paper | 7.30:1 | pass |
| **ink-3 on paper (corrected)** | **4.84:1** | pass |
| ink-3 on paper (previous `#7b818b`) | 3.53:1 | **fail** |
| ink-3 on panel | 5.38:1 | pass |
| white on blue | 5.91:1 | pass |
| amber on amber-soft | 4.86:1 | pass |
| green on panel | 5.32:1 | pass |
| red on red-soft | 5.88:1 | pass |
| viewfinder text on viewfinder | 6.20:1 | pass |

### axe-core

`axe.run` with `wcag2a` + `wcag2aa` over six routes (overview, workspace, reference, guide, engine, lab): **no serious or critical violations**. `color-contrast` was disabled inside axe because jsdom cannot compute rendered colour; contrast is covered numerically above instead of being claimed from the audit.

Not covered: screen-reader output (no NVDA/VoiceOver run), true browser zoom (emulated as a half-width viewport at DPR 2), and dynamic announcements beyond `aria-live` presence.

---

## 4. Browser findings

- **Console:** zero `console.error` and zero uncaught page errors across all routes.
- **Network:** two `predict/frame` requests ended `net::ERR_ABORTED`. Both coincide with pause/stop, where the client aborts in-flight frames by design; no 4xx/5xx responses were observed.
- **Redirects:** `/app` → `/workspace`, `/dataset` → `/lab`, both confirmed by URL after navigation.
- **Overflow:** none at 1440 × 900, 768 × 1024, 390 × 844, or 720 × 450 @ DPR 2.

---

## 5. Camera verification

Verified against the synthetic device: `IDLE → LIVE → PAUSED → LIVE → IDLE`, with the viewfinder header reporting each state. Denied and unavailable states are covered by tests against the camera contract, not by a real permission prompt.

**A physical webcam was not exercised.** No live hand inference was performed, so the overlay geometry and real-world landmark alignment remain unverified against a human hand.

---

## 6. Dataset security and consent

- With the server gate disabled, the page reports "Capture is disabled on this server" and renders **no** capture form — verified by test and by the running server's own gate.
- With the gate open, the capture button is disabled until the consent checkbox is ticked, and no `saveDatasetSample` call is made before consent (asserted by mocking the API and asserting call count zero).
- Capture stays disabled without an active camera even when consent is given.
- Training is issued with `min_test_f1: 0.7` and `auto_promote: false`, asserted on the exact payload.
- No sample was captured and no human data was stored during this mission.

---

## 7. Measurement provenance

Latency figures shown in the product (p50 175.1 ms, p95 216.8 ms, n = 26) originate from
`docs/mission04_raw/latency_probe.json`, measured on the source baseline. They are not accuracy
figures: the same study reports **0 participants, 0 consented samples**, so no recognition accuracy
exists to quote. The overview and guide keep latency and accuracy in separate sections for this reason.

---

## 8. Remaining limitations

1. **No physical camera test** — overlay alignment on a real hand is unverified.
2. **No screen-reader pass** — semantics are asserted, announcement quality is not.
3. **Zoom is emulated**, not a real browser zoom setting.
4. **Lab capture is not exercised end-to-end** — only its gates and payload construction are tested; no sample was written.
5. **axe cannot check colour** in jsdom; the numeric table is the actual evidence.
6. **`npm ci` not run** in this pass, so a fully clean install remains unproven for this branch.

## 9. Readiness

Suitable for a comparative user evaluation of **layout, comprehension and trust framing**. Not yet suitable as evidence of recognition quality: that requires a consented human session, which has not happened. The candidate is functionally coherent, keyboard-operable, contrast-compliant, and free of console errors, with two honest gaps — a real camera and a screen reader.
