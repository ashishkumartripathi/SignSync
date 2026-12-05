# Mission 02 — Independent release verification

Verified revision: **`d3bddd93e53982888c1779b051794d95e1574734`**
(`feature/accio-integration`, local HEAD = remote HEAD)
Date: 2026-12-05. No product feature was added, no threshold changed, nothing deployed.

## Gate summary

| # | Gate | Status | Basis |
|---|---|---|---|
| G1 | Git integrity | **PASS** | HEAD = remote = `d3bddd9`; tree clean; 3 commits; 51 files; no sibling imports |
| G2 | Clean-room reproducibility | **PASS** | fresh clone + new venv + `npm ci`; every step exit 0 |
| G3 | Browser verification | **PASS** | 6 scenarios, 0 console errors, 0 failed requests, layout measured |
| G4 | Physical camera acceptance | **PARTIAL / BLOCKED** | real camera opens and closes (PASS); hand-driven sub-gates **BLOCKED** — no operator, no hand |
| G5 | Recognition evaluation boundary | **PASS** | boundaries preserved; no accuracy derived from 3 photographs |
| G6 | Deliverables | **PASS** | this report, screenshots, logs, protocol below |

---

## G1 — Git integrity

Commands and their output, quoted:

```
$ git rev-parse HEAD
d3bddd93e53982888c1779b051794d95e1574734
$ git rev-parse origin/feature/accio-integration     # after git fetch
d3bddd93e53982888c1779b051794d95e1574734
$ git status --porcelain=v1 | Measure-Object   ->  Count : 0
$ git stash list | Measure-Object              ->  Count : 0
$ git remote -v
origin  https://github.com/ashishkumartripathi/SignSync.git (fetch)
origin  https://github.com/ashishkumartripathi/SignSync.git (push)
$ git branch --format="%(refname:short) %(objectname:short)"
feature/accio-integration d3bddd9
```

Commits since `9e1a04d`:

```
d3bddd9 fix(frontend): fit the reading stage inside a 1440x900 fold
af58fca docs(eval): regenerate evaluation against 2630ef4
2630ef4 feat(product): independent SignSync implementation (Accio build)
```

Changed-file inventory: `51 files changed, 7811 insertions(+)` — additions only, no
deletion of previously committed work. The full list is `git diff --name-status
9e1a04d..HEAD`.

Other branches: this workspace is a single-branch clone, so `main` and
`feature/sign-main-integration` do not exist locally and cannot have been modified
from here. Remote heads observed with `git ls-remote --heads origin`:

```
6f86a969044713a470bd517c79b4466611e91249  refs/heads/feature/sign-main-integration
3e48c08611b9119018d4fb9255740f7af81d052f  refs/heads/feature/signsync-bench-ui
44407b17f4fcf7678b15138bb22d338bb8f3a2da  refs/heads/feature/signsync-bench-ui-qa
ba04494ecaa7c06f1622059a4eb8a3799b22d518  refs/heads/feature/signsync-independent-frontend
c6372d7f95afdc122d40c03bfd8f92c745fa5822  refs/heads/feature/signsync-product-rebrand
```

**Observation, not a failure:** `feature/sign-main-integration` is at `6f86a96`,
whereas this session recorded `e00d679` earlier. That branch moved by an actor
outside this workspace. My only remote writes are the three commits above.
`refs/heads/main` and `refs/heads/develop` are absent from the remote.

Cross-branch dependency check: `product/backend/tests/test_independence.py` parses
every module with `ast` and fails on imports rooted at `app`, `backend`, `legacy`
or `training`; it also rejects `SIGNARY_` reads and requires default paths inside
`product/`. It passes in both the working tree and the clean room.

## G2 — Clean-room reproducibility

Fresh clone into `%TEMP%\accsyn-clean-20261205-201654`, new virtual environment,
`npm ci` from the committed lockfile. Log:

```
[20:16:54] PWSH 7.6.6     NODE v22.23.2     NPM 10.9.8     PYTHON Python 3.12.2
[20:16:59] CLONE EXIT 0        HEAD d3bddd93e53982888c1779b051794d95e1574734
[20:17:02] STATUS 0 modified
[20:17:14] VENV EXIT 0
[20:17:28] PIP UPGRADE EXIT 0
[20:18:40] PIP INSTALL EXIT 0        PIP FREEZE COUNT 46
[20:18:43] NPM CI EXIT 0
[20:18:44] BUILD EXIT 0
[20:18:44] FRONTEND TEST EXIT 0
[20:18:55] PYTEST EXIT 0       TESTCOUNTS tests=141 failures=0 errors=0 skipped=0
[20:19:06] PROBE EXIT 0
[20:19:06] HEALTH {"status":"ok","version":"0.1.0","api":"/api/v2","engine":"accsyn-geometry-v1","schemaVersion":3,"uptimeSeconds":2.4}
```

Live probe output from that clone:

```
health      ok  schema=3  engine=accsyn-geometry-v1
shapes      12
blank frame no_hand  detectMs=97.34
page        1868 bytes
probe ok
```

No step reused the working workspace's `.venv` or `node_modules`.

## G3 — Browser verification

Playwright 1.56.1 / Chromium, against a server started from the verified revision on
port 8132. Raw results: `docs/indep/shots/browser-verification.json`.

| Scenario | Badge | Stage | Viewport box | Controls visible | H-overflow |
|---|---|---|---|---|---|
| idle 1440×900 | `idle` | 782×594 | 780×487 | true | false |
| idle 390×844 | `idle` | 358×376 | 356×222 | true | false |
| synthetic camera | `live` | 782×594 | 780×487 | true | false |
| permission denied | `denied` | 782×594 | 780×487 | true | false |
| camera unavailable | `unavailable` | 782×594 | 780×487 | true | false |
| physical camera | `live` | 782×594 | 780×487 | true | false |

`consoleErrors = 0`, `failedRequests = 0` across all six.

State machine, synthetic source:

```
transitions = { afterPause: "paused", afterResume: "live", afterStop: "idle" }
recognizePosts = 7          # frames actually sent during ~2.5 s live
videoSize = 1280x720
```

The synthetic scenario uses Chromium's fake capture device
(`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`). It proves
the state machine, the frame loop, the multipart POST path and the overlay render.
**It contains no hand and is not evidence about recognition.** The synthetic frames
arrive as `no_hand`, which is the correct answer for a test pattern.

Refusal copy, quoted from the page:

* denied → "Camera permission was denied. Allow it in the browser, or read an image."
* unavailable → "This browser exposes no camera. Reading an image works the same way."

Screenshots (1440×900 unless noted), in `docs/indep/shots/`:
`read-idle-1440x900.png`, `read-idle-390x844.png`, `shapes-1440x900.png`,
`sessions-1440x900.png`, `method-1440x900.png`,
`read-camera-live-synthetic-1440x900.png`, `read-camera-denied-1440x900.png`,
`read-camera-unavailable-1440x900.png`.

The physical-camera capture was produced and used to confirm the live state, then
**excluded from the repository**: it shows a real room through a real lens, and
committing a photograph of someone's surroundings to a public repository is not a
measurement. It is retained locally outside the working tree. No screenshot in this
document shows a person or a home interior.

Harness note: the run wrote every screenshot and the JSON, then the shell hung in
teardown and was killed after 7 minutes. `recognizePosts` and all state transitions
were already recorded, so the results are complete; the hang is a harness defect, not
a product one. Not yet fixed.

## G4 — Physical camera acceptance

Hardware check:

```
Get-PnpDevice -Class Camera,Image -Status OK
Class   FriendlyName        Status
Camera  Integrated Camera   OK
```

Real-device run (no fake device, permission auto-granted):

```
physical-camera   badge=live   video=1280x720   afterStop=idle
```

So: **startup and shutdown on real hardware PASS**, and a 1280×720 stream is
demonstrably flowing (non-zero `videoWidth`/`videoHeight` from the live element).

**BLOCKED** — every sub-gate that needs a human in front of the lens:

| Sub-gate | Status | Why |
|---|---|---|
| Permission granted (real prompt, not auto-grant) | BLOCKED | requires a person to click Allow |
| Permission denied (real prompt) | BLOCKED | user-level choice; the denied *code path* is verified (G3) with a simulated refusal |
| Camera unavailable on this hardware | NOT APPLICABLE | hardware exists; the code path is verified by simulation only |
| Hand entering / leaving frame | BLOCKED | needs a physical hand |
| Recognition stability across frames | BLOCKED | needs a physical hand |
| Lighting sensitivity | BLOCKED | needs controlled illumination and a hand |
| Distance sensitivity | BLOCKED | needs a hand at measured distances |

No simulated result is substituted for any row above.

## G5 — Recognition evaluation boundary

| Evidence class | What it is | What it may support | Result at `d3bddd9` |
|---|---|---|---|
| Rule-engine conformance | generated poses from forward kinematics | "the twelve rules do what they say" | 12/12 |
| Geometric invariance | same poses under ±15° rotation, 0.55×/1.8× scale, translation | "the measures are normalised" | 60/60 |
| Rejection behaviour | 20 seeded random clouds + collapsed hand | "garbage is refused, not named" | 20/20 refused |
| Diagnostic photographs | 3 Wikimedia open-palm images used to debug a rule | nothing quantitative | 3/3 recognised, **not accuracy** |
| Held-out participant evaluation | labelled photos from people who did not build the system | accuracy, per-class precision/recall | **not performed** |

No accuracy figure is computed from the three diagnostic photographs. Those images
informed a rule change, so they are a training input in all but name; reporting 3/3 as
accuracy would be circular.

Latency, measured twice on the same commit under different machine load:

| Run | classify p50 | detect p50 |
|---|---|---|
| working workspace | 0.153 ms | 8.5 ms |
| clean room (Chromium install running) | 0.153 ms | 78.66 ms |

The classifier figure is stable; the detector figure is environment-sensitive. Neither
is a performance commitment.

### Proposed protocol for the next mission

1. **Population.** At least 8 participants who did not write the code, 18+, one
   session each, written consent, right to withdraw and to have their images deleted.
2. **Separation.** Split by participant, not by image: all images from a participant
   land in exactly one split. 5 participants fit/train, 3 held out. Never tune on the
   held-out split.
3. **Coverage.** 12 shapes × 3 distances (0.4 m, 0.8 m, 1.2 m) × 2 lighting conditions
   (daylight, indoor lamp) × 3 repetitions, both hands where the shape allows.
4. **Capture.** Store only what consent covers; record device, resolution, distance,
   lighting and timestamp in a manifest with SHA-256 per file.
5. **Metrics.** Top-1 accuracy with Wilson 95 % intervals, per-class precision/recall,
   confusion matrix, and the rejection rate split into `no_hand`, `too_far`,
   `unknown`, `ambiguous`. A model that trades rejections for accuracy must show it.
6. **Gates.** Promotion requires the thresholds already enforced by
   `POST /models/{id}/promote` (`min_samples` 40, `min_accuracy` 0.80) plus a held-out
   result reported with intervals.
7. **Reporting.** Pre-register the metric and the split before looking at results. Any
   post-hoc change is recorded as such.

## G6 — Remaining release blockers

**Blocking a release claim (not the code running):**

1. No participant evaluation, therefore **no accuracy claim** of any kind. This is the
   single largest gap between "it runs" and "it is validated".
2. Physical camera acceptance for hand-present behaviour is BLOCKED (G4).
3. `thumbs_up` / `thumbs_down` degrade when the hand is tilted beyond roughly 15–20°;
   `l_sign` has the smallest margin (0.086 against a 0.06 gate). Both fall to
   `ambiguous` rather than answering wrongly, but they will frustrate real users.

**Defects found during this verification, not fixed (mission scope is verify-only):**

4. A grey horizontal bar appears above "Nothing read yet" in the idle state; it reads
   as a loading skeleton. The initial token cell still contains a dash glyph.
5. A green focus ring is drawn around the whole main region after route render, because
   `main` receives programmatic focus and `:focus-visible` applies to it.
6. Harness teardown can hang after the physical-camera scenario (screenshots and JSON
   were already complete).

**Accepted limitations (documented, not defects):**

7. Single hand, single frame, static shapes only; no motion, grammar or translation.
8. A background hand in a photograph can be read as a shape.
9. SQLite is unencrypted at rest; the default deployment has no authentication and
   binds loopback only.

## Artifacts

| Artifact | Location |
|---|---|
| This report | `docs/indep/MISSION_02_RELEASE_VERIFICATION.md` |
| Browser results (raw) | `docs/indep/shots/browser-verification.json` |
| Screenshots (8) | `docs/indep/shots/*.png` |
| Evaluation report | `docs/indep/EVALUATION.json` |
| Clean-room log (copy) | `docs/indep/shots/cleanroom.log` |
| Clean-room evaluation (copy) | `docs/indep/shots/cleanroom-evaluation.json` |
| Clean-room test XML (copy) | `docs/indep/shots/cleanroom-tests.xml` |
| Physical-camera capture | local only, deliberately not committed |
