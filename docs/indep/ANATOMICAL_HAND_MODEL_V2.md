# Anatomical hand model V2

Mission 06 replaced the schematic 3D hand with a lofted, articulated model. This
document records what was there before, what replaced it, the measurements that
back the change, and what the model still cannot do.

Nothing in this mission touches the recognition engine, the backend, the
database, the pose DSL's public contract or the ASL catalogue and its sources.

---

## 1. What V1 actually was

Before any edit, `product/frontend/src/asl/hand.js` (169 lines) built the hand
from two primitives:

| Part | Construction |
| --- | --- |
| Palm | `ExtrudeGeometry` of a 10-segment `THREE.Shape` silhouette, `depth: 0.17`, bevel 0.06 / 0.055 |
| Phalanx | `CapsuleGeometry(radius, length, 8, 14)` — constant radius for the whole segment |
| Joint | `SphereGeometry(radius * 1.04, 16, 12)` — a sphere 4 % larger than the capsule beside it |
| Thumb | The same capsule chain from one base group with three Euler angles |

Hierarchy: one `Group` per finger (`mcp`), a child per joint (`pip`, `dip`), one
capsule per segment parented to the joint group above it. Poses were applied by
writing Euler angles onto those groups:

```
mcp.rotation.x = 0.06 + curl * 1.15
mcp.rotation.z = (spread * 2.4 + fan * 0.03) * sign
pip.rotation.x = curl * 1.5
dip.rotation.x = curl * 0.9
thumbBase.rotation = three Euler angles from thumbOpp / thumbSpread
group.rotation     = pose.wrist
group.position     = pose.pos
```

Measured proportions: palm 1.06 units tall, middle finger 0.55 — a
finger-to-palm ratio of **0.52** where an adult hand measures about 0.80. The
palm had one depth everywhere, a flat wrist cut 0.66 units below the joint
origin, and no thenar or hypothenar mass.

### Why it could not meet the brief

The brief asks for tapering fingers, distinct thenar and hypothenar regions,
finger-to-palm transitions "without visible gaps", and surfaces "rather than
visibly separate mechanical capsules". Each requirement fails for a structural
reason, not a shading reason:

1. **A capsule has no taper.** Radius is constant along the segment and does not
   vary between the base and tip of a phalanx, so nothing narrows towards a
   fingertip.
2. **A sphere larger than the capsule reads as a bead.** Because the joint
   sphere was 4 % wider than the capsule it joined, every joint raised a ring
   around the finger — the "beads on a string" silhouette.
3. **An extrusion has one depth.** No thickness profile means no thenar cushion,
   no hypothenar edge and no palmar hollow; the palm can only ever be a slab with
   a rounded outline.
4. **A flat cut at the wrist** terminates the arm in a plane, which no anatomical
   reference does.

A cosmetic pass cannot fix any of those, which is why the approach was replaced
rather than retuned.

V1 also carried four defects that V2 fixes rather than inherits:

| Defect | Effect |
| --- | --- |
| `pose.roll` was interpolated and never applied | a dead rig parameter |
| `ease()` existed in `poses.js` but the sampler lerped | playback started and stopped at full speed |
| `dispose()` freed geometries but never the shared skin/joint materials, and never released the GL context | 0 of 6 contexts released over five mount/unmount cycles (measured, see §7) |
| `base()` in `animations.js` spread a fresh `pose(over)` over the named handshape | **every animated sign played with a flat hand**, whatever handshape it named — only the static ILY entry displayed its real handshape |

---

## 2. V2 architecture

`src/asl/hand.js` was rewritten around one idea: **build surfaces, not
primitives**. Every part of the hand is a lofted parametric surface emitted into
a single indexed `BufferGeometry` per bone.

### 2.1 Palm

The palm is swept from 22 horizontal cross-sections between the wrist and the
knuckle line, plus a rounded forearm stub below and a rounded distal ridge
above. Each section supplies a half-width, a half-depth and a lateral centre
offset; the outline of each section is a superellipse (`n = 2.45`) rather than an
ellipse, which gives the slab its slightly squared, flattened cross-section.

Four Gaussian masses displace the surface radially:

| Mass | Angle | Height | Extent |
| --- | --- | --- | --- |
| Thenar eminence | 2.24 rad (radial-palmar) | +0.082 | u ≈ 0.32 |
| Hypothenar | 0.80 rad (ulnar-palmar) | +0.044 | u ≈ 0.24 |
| Palmar hollow | π/2 (palmar centre) | −0.028 | u ≈ 0.44 |
| Dorsal arch | 3π/2 (dorsal centre) | +0.012 | u ≈ 0.52 |

A palmar bias of 0.085 makes the palm fuller on the palmar side than on the back
of the hand, so the two faces are not mirror images.

The wrist continues into a 0.18-unit forearm stub that flares by 5 % and then
closes on a rounded dome. There is no flat cut anywhere on the model.

Four knuckle bosses (ellipsoids at each MCP) and three interdigital webs (flatter
ellipsoids between adjacent MCPs) are merged into the palm. The webs turn the
distal palm edge into a row of arches instead of a straight wall, and they fill
the notch that would otherwise appear when a finger abducts.

### 2.2 Phalanges

Each bone is swept along +Y from a radius profile of five control points:

```
bone 0:  [0, J0]  [0.16, J0×0.93]  [0.55, J1×0.945]  [0.85, J1×0.975]  [1, J1]
bone 1:  [0, J1]  [0.16, J1×0.93]  [0.55, J2×0.945]  [0.85, J2×0.975]  [1, J2]
bone 2:  [0, J2]  [0.15, J2×0.93]  [0.55, 0.735r]    [0.82, 0.665r]    [1, 0.715r]
```

`J0 = 1.10r`, `J1 = 0.955r`, `J2 = 0.875r`. The radius therefore **rises at each
joint and falls through the middle of each phalanx** — the waist that makes a
finger read as a bone between two knuckles rather than a tube. The distal bone
necks in after the DIP and widens again into the tuft, and closes on a dome.

Cross-sections are superellipses (`n = 2.1`) with a depth ratio near 0.86, so a
finger is wider than it is deep, as a real one is.

### 2.3 Joints

Each joint is an ellipsoid `(r, 0.92r, 0.88r)` baked into the **parent** bone at
the pivot. A child's base ring is `(r, 0.88r)` at that same pivot, so for every
rotation — flexion or abduction — the ring stays inside the ellipsoid. The
surface is watertight when the hand bends, and because the ellipsoid never
exceeds the silhouette of the segments it joins, no bead appears.

### 2.4 Thumb

The thumb is a three-bone column (metacarpal 0.285, proximal 0.200, distal
0.165) rooted at a CMC joint low and palmar inside the thenar mass, at
`(-0.252, 0.300, 0.098)`. The rest orientation is `z = 0.52`, `x = 0.30`,
`y = 0.30` rad — about 30° from the fingers, tilted forward, with medial rotation
so the pad faces the fingers.

Opposition is not a single hinge. `thumbOpp` drives three rotations at the CMC
simultaneously:

```
cmc.rotation.z = (0.52 − opp × 1.05 + spread × 0.32) × sign   // adduct across the palm
cmc.rotation.x =  0.30 + opp × 0.55                            // flex towards the palm
cmc.rotation.y = (0.30 + opp × 0.72) × sign                    // medial rotation
```

Measured effect on the right hand's thumb tip: `opp = 0` puts it at
`(-0.540, 0.790, 0.408)`; `opp = 1` puts it at `(0.125, 0.604, 0.372)`. The pad
travels 0.67 units across the palm and closes on the folded middle fingertip.

### 2.5 Conventions

Unchanged from V1 so `poses.js` keeps its meaning:

- hand units; palm 0.99 long, whole hand 2.03 from the forearm stump to the
  middle fingertip;
- wrist crease at `y = 0`, fingers along `+Y`, palm facing `+Z`;
- thumb towards `−X` for the right hand;
- hand local axes are mirrored for the left hand **at build time** — vertex X is
  negated and triangle winding reversed — rather than by a negative scale, which
  would invert the surface normals.

### 2.6 Rig

```
group            pose.pos
└ wrist          pose.wrist + pose.roll, pivoting at the wrist crease
  ├ palm         (with thenar mass, knuckle bosses and interdigital webs)
  ├ landmark×5   Electric Blue reference studs on the knuckle line
  ├ thumb.cmc ── bone 0 ── mcp ── bone 1 ── ip ── bone 2
  └ finger.mcp ── bone 0 ── pip ── bone 1 ── dip ── bone 2      (×4)
```

The wrist pivot is at the wrist crease, not at the palm's centre as in V1, so
`pose.wrist` now rotates the hand about the joint it names. `pose.roll` is
applied as pronation about the forearm axis — the parameter that was dead in V1.

Articulation mapping (`ANATOMY.articulation`):

| Joint | Rest | At `curl = 1` | Anatomical limit |
| --- | --- | --- | --- |
| MCP flexion | 0.05 | 1.57 (90°) | 0 – 1.6 |
| PIP flexion | 0.03 | 1.73 (99°) | 0 – 1.75 |
| DIP flexion | 0.02 | 1.04 (60°) | 0 – 1.2 |
| MCP abduction | — | `spread × 2.4 ± fan × 0.03` | ±0.35 |
| Thumb MCP | 0.12 | 1.17 | −0.2 – 1.4 |
| Thumb IP | 0.10 | 0.90 | −0.1 – 1.1 |
| Wrist | — | `pose.wrist` | ±1.6 |

90 / 99 / 60 degrees is the combination that closes the fingertip into the
distal palmar crease. The previous 77 / 90 / 56 left the fingertip about 2 cm in
front of the palm — a hollow ring rather than a fist.

### 2.7 Animation

`sample()` now eases each keyframe segment with the `ease()` that already
existed in `poses.js`, and delegates to `mix()` so every field — including
`roll` — interpolates. Easing is exact at 0 and 1, so keyframes are reproduced
unchanged and the existing endpoint assertions still hold.

`base()` in `animations.js` now uses `merge()`:

```js
// before — every keyframe's handshape was overwritten with a neutral pose
const base = (name, over = {}) => ({ ...POSES[name], ...pose(over) })
// after
const base = (name, over = {}) => merge(POSES[name], over || {})
```

This is a behaviour fix, not a visual one: the animation data always named a
handshape (`fist_s` for YES, `c_hand` for DRINK); the merge discarded it. Any
sign whose movement is verified now actually moves in the handshape the
catalogue describes.

### 2.8 Contact-aware positioning

`src/asl/contact.js` models each hand as one palm-sized box and separates the two
hands on whichever axis is least penetrated, after allowing 15 % overlap so a
contact sign still reads as contact. It is a coarse resolver, not a collision
solver, and it is documented as such — finger-level collisions are out of scope
(see §9).

---

## 3. Materials, lighting, shadows

| Item | Setting |
| --- | --- |
| Skin | `MeshPhysicalMaterial`, colour `0xf4f7fd`, roughness 0.58, metalness 0, clearcoat 0.16 @ 0.82, sheen 0.35 |
| Landmarks | `MeshStandardMaterial` `0x3f6fe0`, six studs on the knuckle line and thumb base |
| Key | directional, intensity 3.0, from (2.8, 2.6, 2.9), casts the shadow map |
| Fill | directional `0xe4eeff`, 0.55, front-left |
| Kicker | directional, 0.45, from below the ulnar side |
| Rim | directional `0x4a76e8`, 0.6, behind — the Electric Blue separation |
| Ambient | hemisphere 0.42, sky white / ground `0xbbcbeb` |
| Shadows | `PCFSoftShadowMap`, 1024², `normalBias 0.022`, `bias −0.0012` |

The key, fill, kicker and rim are parented to a light rig that rotates with the
camera's azimuth. Fixed world lights look correct while the visitor stays in
front of the hand and leave it as a flat blue silhouette the moment they orbit
round the back — which the brief's "recognisable from front, back, side and
three-quarter views" does not allow.

The hand casts **onto itself**; fingers shade the palm and the thumb shades its
own column. A shadow catcher behind the hands was tried and removed: at this
camera and light angle it projected a displaced grey hand silhouette that read
as a second model, which is worse than no cast shadow.

The porcelain reading comes from a bright albedo, low metalness and a broad
terminator. There is no environment map and no gloss highlight, so the material
does not read as injection-moulded plastic.

---

## 4. Performance

Measured on the production build, both versions built from their own
`build.mjs` with the same esbuild version.

| | V1 | V2 |
| --- | --- | --- |
| Initial JS on every page | **602.7 KiB** | **63.2 KiB** |
| Deferred JS (Gestures only) | — | 521.5 KiB |
| CSS | 30.7 KiB | 30.9 KiB |
| Loaded before the Gestures page | 633.4 KiB | 94.1 KiB |
| Meshes per hand | 31 | 21 |
| Triangles per hand | ~3.6 k | 19.0 k |
| Hand build time (Node) | — | 11–27 ms |
| Draw calls per frame (one hand) | 31 | 37 |
| Frames per second | 5.3 | 5.3 |

Mechanisms:

- **Lazy loading.** `shapes.js` no longer imports the viewer statically. It calls
  `import('../asl/viewer.js')` when the page opens; esbuild `splitting: true`
  moves `three`, `OrbitControls`, the hand model and the animation data into a
  521.5 KiB chunk that other routes never fetch. Initial JS fell by 539.5 KiB
  (−89.5 %).
- **No duplicate geometry or materials.** One geometry per bone per hand, with
  the joint ellipsoid and knuckle bosses merged into the parent, so each hand is
  21 drawables instead of 31. Materials are created once per viewer, not per
  hand, and not at module scope.
- **Resource ownership.** `dispose()` releases geometries, disposes the
  materials it created, removes the resize listener, cancels the pending frame,
  clears the animation loop, disposes the controls, calls `renderer.dispose()`
  and then `renderer.forceContextLoss()`.
- **No animation after unmount.** Measured over five mount/unmount cycles: draw
  calls frozen at 23 747 → 23 747 across 700 ms after the last unmount.
- **Mobile.** Device pixel ratio is capped at 1.5 below 640 px instead of 2,
  which is 44 % fewer fragments on a phone. The stage keeps its 320 px and 270 px
  breakpoints and the capture run confirms no horizontal overflow at 390 px and
  430 px.

The frame rate is identical to V1 despite about five times the triangles and an
extra shadow pass. Both figures come from headless Chromium on **SwiftShader**
(software rasterisation), where the cost is dominated by fragment shading; 5.3
fps is a floor for a machine with no GPU, not a GPU measurement. The
hardware-independent number to watch is draw calls per frame: 37 against V1's 31.

---

## 5. Validation

### 5.1 Unit suite — `product/frontend/tests/hand.test.mjs`

Twenty tests over the real geometry and the real joint hierarchy in Node, with no
browser and no GPU:

| Requirement | Test |
| --- | --- |
| Closed, correctly oriented surfaces | signed volume positive for the palm and every bone, on both hands |
| Palm proportions | width at the wrist < mid-palm < knuckles; widest point above y = 0.45 |
| Thenar / hypothenar | palmar depth on the radial third exceeds the ulnar third by > 0.025 |
| Finger proportions | index/middle 0.95, pinky/middle 0.75, palm:middle 1.1–1.35, phalanges descending |
| Joint hierarchy | MCP under the wrist, PIP under the MCP, DIP under the PIP, offsets exact |
| Finger articulation | full curl lands the fingertip at z < 0.26 and 0.45 < y < 0.85 |
| Finger independence | curling the index does not move the middle fingertip |
| Thumb opposition | tip crosses the palm and closes on the folded middle fingertip |
| Joint range constraints | every pose and 21 samples of every animation inside `JOINT_LIMITS` |
| Pose reproducibility | two builds given the same pose give identical tips; sampling twice is deep-equal |
| Animation continuity | 121 samples per track, no step > 0.06 units |
| Two-hand synchronisation | every two-handed entry has a left track spanning 0 → 1 |
| Palm deformation | the palm mesh is not mutated by posing |
| View quality | height/width and width/depth in the range an open hand occupies |
| Renderer independence | no catalogue id or animation name appears in `viewer.js`, `hand.js`, `contact.js` |
| Material ownership | injected materials are used and can be disposed twice |
| Contact resolution | overlapping hands separate, touching hands do not move |

`node --test` in `product/frontend`: **38 tests, 38 pass, 0 fail** (12 catalogue,
6 transcript, 20 hand).

### 5.2 Browser evidence — `product/frontend/tools/model-capture.mjs`

A dependency-free harness: it serves `dist/`, drives a real Chromium over the
DevTools protocol, and writes screenshots plus `model-validation.json`. Both
versions were captured with the same harness at the same viewports.

| Check | V1 | V2 |
| --- | --- | --- |
| Viewer reaches ready state | pass | pass |
| Scene renders frames | pass | pass |
| 19 catalogue entries listed | pass | pass |
| Every entry loads its pose | 19/19 | 19/19 |
| Selection starts paused | pass | pass |
| Playback advances the timeline | pass | pass |
| Pause holds position | pass | pass |
| Scrubbing visits every position | pass | pass |
| Replay restarts | pass | pass |
| Mobile 390 px, no overflow | pass | pass |
| Mobile 430 px, no overflow | pass | pass |
| No render loop after unmount | pass | pass |
| No canvas left in the DOM | pass | pass |
| **Every WebGL context released** | **fail — 0 of 6** | **pass — 6 of 6** |
| No WebGL buffer growth across remounts | pass | pass |
| No console errors | 0 | 0 |
| Canvas has a real drawing buffer | 796 × 398 | 796 × 398 |

The V1 failure is the leak the mission asked about: `dispose()` freed buffers and
programs but never released the GL context, so five navigation cycles left five
live contexts behind for the garbage collector. V2 releases every one.

### 5.3 Backend

Unchanged: `pytest` reports **141 tests, 0 failures, 0 errors**. No backend file
was modified.

---

## 6. The eight poses

Rendered from the production build, inspected at 1440 × 900, and stored as
`docs/indep/shots/asl/v2/*.png` with the V1 equivalents in
`docs/indep/shots/asl/v1/`.

| # | Pose | Entry used | Reference | What the render shows |
| --- | --- | --- | --- | --- |
| 1 | Open palm | HELLO (`flat_open`) | `open-palm-1440.png` | four extended fingers of decreasing length, thumb alongside the index, thenar mass visible on the radial edge |
| 2 | Closed fist | YES (`fist_s`) | `closed-fist-1440.png`, side view | fingers closed onto the palm, thumb across the middle phalanges, knuckle row along the dorsal edge |
| 3 | C hand | DRINK (`c_hand`) | `c-hand-1440.png` | fingers curved roughly 40°, thumb curved away from them, open "C" profile |
| 4 | O hand | MORE (`o_flat`) | `o-hand-1440.png` | fingertips and thumb approximating a closed ring |
| 5 | I Love You | ILY (static) | `ily-1440.png` | index and little finger extended and spread, middle and ring folded, thumb abducted |
| 6 | H hand | NAME (`h_both`) | `h-hand-1440.png` | index and middle together, ring and little finger folded |
| 7 | Two-handed STOP | STOP at t = 0.5 | `stop-1440.png` | flat dominant hand above the upturned non-dominant palm, both hands on one clock |
| 8 | Two-handed HELP | HELP at t = 0.5 | `help-1440.png` | closed dominant hand lifted by the non-dominant palm |

Also captured: front, three-quarter, side and back views of the open palm
(`open-palm-front-1440.png`, `-threequarter-`, `-side-`, `-back-`), and the
library at 390 px and 430 px.

### What this is and is not

The renders are a **visual approximation of a written description**. They are
built from the handshape, orientation and movement fields that the ASL catalogue
records against a cited source — not from a recording of a signer. A model that
matches a description is evidence that the description was implemented; it is
not evidence that the production is correct, and it says nothing about
recognition accuracy.

No Deaf signer, ASL instructor or qualified reviewer has reviewed this model.
Nothing here is Deaf-community validation, and none should be claimed.

---

## 7. Known limitations

1. **No skin deformation.** The palm is rigid. There is no skin stretch at the
   MCPs, no palmar crease that deepens when the hand closes, and no wrist
   deformation — the forearm stump rotates with the hand.
2. **Finger collisions are unresolved.** Fingers can interpenetrate the palm and
   each other at high curl. The tips land on the palm surface at full curl rather
   than being stopped by it, so a fist is approximately, not exactly, closed.
3. **Interdigital webs do not stretch.** A finger abducted far from its neighbour
   opens a gap between the web and the finger root that a real web would bridge.
4. **Folded fingers protrude.** At 90° MCP flexion the proximal phalanx points at
   the camera, so in an ILY or H hand the folded fingers' knuckles stand proud
   beside the extended ones rather than tucking behind them.
5. **No nails, creases or wrinkles.** Deliberate: the brief warns against
   simulating anatomy through decorative detail, and none of it would survive at
   a 400 px stage.
6. **The landmarks are decorative.** The six Electric Blue studs mark the knuckle
   line; they are not rig-driven and they do not indicate tracking.
7. **Wrist rotation carries the forearm.** A real wrist rotates the hand against a
   stationary forearm; here the stub is part of the hand mesh.
8. **The contact resolver is a box model.** It prevents gross overlap between the
   two hands and nothing finer.
9. **The measured frame rate is a software-rendering floor.** No GPU measurement
   was taken on real mobile hardware; draw calls per frame and triangle count are
   the portable figures.
10. **Anatomically informed, not anatomically verified.** Proportions follow
    adult hand anthropometry to roughly a millimetre of model unit per
    millimetre of hand, but no scan data, no dissection reference and no
    photogrammetry was used.

An external anatomical asset was considered and not adopted: every candidate with
a licence that permits commercial use carried attribution or redistribution terms
that conflict with shipping the model inside a single-file bundle, and rigging a
downloaded mesh to the existing pose DSL would have replaced a data-driven rig
with a fixed skeleton. The procedural model keeps the rig, the licence and the
bundle under our control. This is a trade-off, not a finding that the procedural
approach is superior.

---

## 8. Files changed

| File | Change |
| --- | --- |
| `product/frontend/src/asl/hand.js` | rewritten — lofted palm, phalanges and thumb; joint ellipsoids; landmark studs; per-instance materials; measured proportions in `ANATOMY` |
| `product/frontend/src/asl/contact.js` | new — coarse two-hand contact resolver |
| `product/frontend/src/asl/viewer.js` | new lighting rig and shadow map, wrist pivot, contact pass, lazy-friendly lifecycle, full disposal including `forceContextLoss`, pixel-ratio cap |
| `product/frontend/src/asl/animations.js` | eased interpolation through `mix()`; `base()` no longer discards keyframe handshapes |
| `product/frontend/src/asl.css` | loading state for the lazily imported viewer |
| `product/frontend/src/views/shapes.js` | viewer imported on demand; stage and canvas created once and re-attached; queued first command |
| `product/frontend/build.mjs` | `splitting: true`, chunk names, entry detection and initial/deferred size reporting |
| `product/frontend/tests/hand.test.mjs` | new — 20 model, rig and animation tests |
| `product/frontend/tools/model-capture.mjs` | new — headless capture and lifecycle harness |
| `docs/indep/ANATOMICAL_HAND_MODEL_V2.md` | this document |
| `docs/indep/shots/asl/v1/*` | V1 baseline renders and report, captured with the same harness |
| `docs/indep/shots/asl/v2/*` | V2 renders and report |

Not changed: the ASL catalogue and its sources, `poses.js`, the backend, the
database schema, the recognition thresholds and the twelve-shape engine.
