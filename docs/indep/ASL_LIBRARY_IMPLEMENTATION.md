# ASL library — implementation record

Date: 2026-12-05. Branch `feature/accio-integration`. Baseline commit `27a5d15`
(verified: clean tree, HEAD = remote, 6 archive tags).

Companion document: [ASL_GESTURE_RESEARCH.md](ASL_GESTURE_RESEARCH.md) — the source
record for all 19 entries.

## 1. What was delivered, by stage

| Stage | Delivered | Status |
|---|---|---|
| 1. Research and classification | 19 entries, each with cited source, parameters, verification status; 2 flagged `partially_verified` | complete |
| 2. 3D foundation | Articulated two-hand rig, orbit/zoom/reset, front/back, lighting | complete |
| 3. Catalogue and static poses | Data-driven catalogue, 15 named poses, ILY as the only static-recognition entry | complete |
| 4. Dynamic and two-handed | 18 keyframe sequences, both hands driven by one clock | complete |
| 5. Interface integration | `#/shapes` rebuilt: filters, search, detail panel, viewer, sources, status | complete |
| 6. Verification | 14 browser checks, 21 unit tests, 141 backend tests, build, 5 widths | complete |

Nothing was reported complete that is not in the tree.

## 2. Data separation

```
src/asl/catalogue.js    19 entries: language, gloss, category, parameters, sources,
                        verification status, recognition status, pose + animation refs
src/asl/poses.js        pose DSL (curl / spread / thumb opposition / wrist / position)
                        and 15 named configurations
src/asl/animations.js   18 keyframe sequences, per hand, with loop semantics
src/asl/hand.js         articulated geometry and pose application
src/asl/viewer.js       scene, camera, controls, playback clock
src/asl.css             library layout and viewer chrome
src/views/shapes.js     list + detail UI, no catalogue data inline
```

The catalogue is the only place a sign is described. The view reads it; it does not
contain a single hand-coded gesture. Adding ISL later means adding a second catalogue
module with `language: 'ISL'` and a language switch — no ASL data would be reused.

## 3. The 3D model

### Joint hierarchy

```
wrist → MCP → PIP → DIP → tip        (index, middle, ring, pinky)
palm  → CMC → MCP → IP  → tip        (thumb, with opposition rotation)
```

Each joint is a `THREE.Group`; each bone is a capsule parented to the joint group, with
a knuckle sphere of matching radius at the joint so segments meet without visible gaps.
The thumb base carries its own Z/X/Y rotation for opposition, which is what makes a C
hand or an O hand possible rather than a curl on a straight finger.

### Geometry, and two rejected attempts

1. **Ellipsoid palm + capsule fingers** — rejected. The sphere read as a balloon and its
   curved top left visible gaps where fingers began.
2. **Rounded-box palm** — rejected. Correct top edge, but it read as a soap bar; a hand
   is narrower at the wrist and wider across the knuckles.
3. **Extruded hand silhouette** (shipped) — a 12-segment quadratic outline with a 0.06
   bevel, 0.17 deep. Fingers are rooted at y ≈ 0.40, inside the palm's 0.46–0.49 top
   edge, so the joint is hidden and the hand reads as one form.

Everything is procedural: no third-party mesh, no scanned asset, nothing that needs a
licence beyond the Three.js MIT licence. Joints and knuckles are Electric Blue; the skin
is a cool porcelain (#EEF2FA) so the blue stays an accent.

### Interaction

Orbit (drag), zoom (wheel/pinch), `Front`, `Back`, `Reset`. Playback: `Play`/`Pause`,
`Replay`, `Start pose`, `End pose`, and a scrubbable timeline. Selecting a sign loads its
starting pose **paused** — animation only ever runs when asked for.

## 4. Animation system

A sequence is `{ duration, loop, right: [{t, pose}], left: [{t, pose}] }`, with `t`
normalised 0–1 and poses interpolated per parameter (curl, spread, thumb opposition,
wrist, position). Both hands sample the same clock, so two-handed signs stay
synchronised by construction rather than by duplicated timers.

`loop: true` is set only where the source describes repetition for its own sake — the
HELLO wave, the PLEASE/SORRY chest circles, the MORE double tap, the BATHROOM shake, the
WHERE pivot, the PAIN double jab. Single-movement signs (THANK-YOU, STOP, EAT, DRINK,
WHEN, NAME, HOW, WHAT) play once and stop.

One-handed signs render **one** hand, centred. Showing an idle second hand made every
sign look two-handed at a glance; the research record is where the "one hand" fact lives.

## 5. Recognition separation

The engine is untouched: no threshold, endpoint, schema or model changed. The library
displays two machine-readable statuses per entry — always
`VISUALISATION_AVAILABLE`, plus exactly one of:

| Status | Entries |
|---|---|
| `STATIC_RECOGNITION_SUPPORTED` | I Love You (ILY is one of the twelve static shapes) |
| `DYNAMIC_RECOGNITION_NOT_IMPLEMENTED` | Hello, Thank You, Yes, No, Please, Sorry, Eat, Drink, Bathroom, Where |
| `TWO_HAND_RECOGNITION_NOT_IMPLEMENTED` | Help, Stop, Pain, More, How, What, When |
| `PHRASE_RECOGNITION_NOT_IMPLEMENTED` | My Name Is |
| `RESEARCH_PENDING` | none — no entry was left unverified |

The viewer carries a permanent badge, *"Model · not live detection"*, and each entry
states that the 3D model is a visualisation, not evidence of recognition.

## 6. Verification

| Check | Result |
|---|---|
| Catalogue: 19 entries, unique ids, language, category, sources | PASS — unit test |
| Verification status explicit; partial entries still partial | PASS — 17 verified, 2 partial, 0 pending |
| Only ILY is static-recognised | PASS — asserted by id |
| Every pose and animation reference resolves | PASS |
| Two-handed entries animate both hands | PASS — 8/8 |
| Keyframe tracks ordered 0→1, sampling clamps | PASS |
| Pose ranges and interpolation endpoints | PASS |
| 3D: canvas, WebGL context, frames rendered | PASS — 796×398, 109 frames |
| Playback advances, pause holds | PASS — timeline 0 → 489, then constant |
| Static entry disables playback, shows STATIC status | PASS |
| Filters (two-handed = 8) and search | PASS |
| Horizontal overflow at 1440 / 1024 / 768 / 430 / 390 | PASS — none |
| Console errors / failed requests | 0 / 0 |
| Frontend unit tests | 21 pass, 0 fail |
| Backend tests | 141 pass, 0 fail, 0 skipped |
| Production build | 602.7 KiB JS, 30.7 KiB CSS, 7 files |

Screenshots: `docs/indep/shots/asl/` — library at 1440, a one-handed sign playing, STOP
with both hands, mobile 390, plus `asl-verification.json`.

## 7. Defects found during verification and fixed

1. **Blank shapes page.** `ResizeObserver.observe(canvas.parentElement)` ran before the
   canvas was inserted; `parentElement` was `null` and the exception killed the view.
   Replaced with a next-frame resize plus a window listener.
2. **Auto-play on selection.** Every sign started moving the moment it was opened, which
   is not "controlled playback" and made the button read *Pause* before the visitor had
   asked for anything. Selection now loads a paused starting pose.
3. **Literal "null" in the detail panel.** `replaceChildren(... : null)` stringifies
   `null`; the conditional is now a spread.
4. **Balloon palm / detached fingers / cropped framing.** Two geometry rewrites and a
   camera change, described in §3.
5. **Palm-up contact hand unreadable.** A fully horizontal hand foreshortened into a
   lump at the default camera; the STOP track now tilts it toward the viewer.

## 8. Known limitations

- **The model is a good schematic, not an anatomical simulation.** No skinning, no
  musculature, no fingernail detail. Fingers are capsule chains with knuckle spheres.
- **Thumb opposition is a rotation of the thumb base**, not a true CMC saddle joint; C
  and O hands are approximated rather than solved.
- **Poses are authored from description, not captured from a signer.** They are an
  interpretation of cited text and have not been checked by a Deaf ASL consultant.
- **No video recordings were made.** Screenshots only; a recorded clip would need a
  capture pipeline this mission did not build.
- **Handshape fidelity varies.** T, H and A hands are close enough to be confused in the
  viewer at some angles; the catalogue text is the authority, not the render.
- **Bundle grew from 35.8 KiB to 602.7 KiB** because Three.js is bundled. Justified by
  the viewer being the centrepiece, but it is a real cost on slow connections; a lazy
  import of the viewer module is the obvious next optimisation.
- **`partially_verified` entries** (Hello, No) are still shown; the badge and the notes
  say so rather than hiding them.

## 9. Attribution and privacy

- Educational sources are linked, never mirrored: Lifeprint / ASL University and
  Handspeak. No page text is redistributed beyond short quoted parameters.
- No video or image from any source is redistributed.
- Three.js 0.180.0, MIT.
- The viewer never touches the camera; the library is entirely independent of user
  recordings and of the recognition engine.
