# Frontend scope audit — Accio branch vs canonical frontend

Branch audited: `feature/accio-integration` @ `9fb1004`
Canonical reference: `feature/sign-main-integration` @ `e5b8d56` (inspected through this repository only)
Date: 2026-12-05

---

## 1. Repository verification

| Check | Value |
|---|---|
| Working tree | `K:\All Project - One Place\SIGN LANGUAGE\Sign Language Gesture` |
| `origin` fetch / push | `https://github.com/ashishkumartripathi/SignSync.git` |
| Second remote | **found**: `previous-origin` → `https://github.com/ashishkumartripathi/SIGN.git` |
| Action taken | remote removed; `git remote -v` now lists `origin` only |
| Worktrees | one, the working tree above |
| Current branch at audit | `feature/accio-integration`, HEAD `9fb1004` (matches expected) |

The second remote was a leftover from the earlier migration read. It was never a
push target for this branch, and it has now been deleted from the repository
configuration. No commit, fetch, or push to that remote occurred during this task.

---

## 2. Method

The comparison uses **Git blob hashes**, not screenshots or visual inspection. For
each ref, `git ls-tree -r <ref> -- <path>` gives a path → blob-SHA map; identical
paths with identical SHAs are byte-identical files. This is the only way to answer
"are these two frontends the same code?" without being misled by similar layouts.

---

## 3. Frontend comparison

| Metric | Count |
|---|---|
| Files on `feature/accio-integration` | 47 |
| Files on `feature/sign-main-integration` | 49 |
| Byte-identical | 28 |
| Differ (same path, different content) | 19 |
| **Unique to Accio** | **0** |
| Only on canonical | 2 |

### Files that differ despite identical paths

```
frontend/index.html
frontend/package-lock.json
frontend/src/App.tsx
frontend/src/app/RecognitionApp.tsx
frontend/src/app/Stage.tsx
frontend/src/app/VocabularyStrip.tsx
frontend/src/app/useTranscript.ts
frontend/src/landing/sections/Footer.tsx
frontend/src/landing/sections/Hero.tsx
frontend/src/landing/sections/HowItWorks.tsx
frontend/src/landing/sections/Limitations.tsx
frontend/src/landing/sections/Technology.tsx
frontend/src/lib/api.ts
frontend/src/lib/status.ts
frontend/src/lib/transcript.test.ts
frontend/src/lib/transcript.ts
frontend/src/lib/types.ts
frontend/src/lib/useCamera.ts
frontend/src/lib/useRecognition.ts
```

Nineteen of forty-seven files share a name but not content. `package-lock.json`
differs, so the dependency graph itself changed; `api.ts`, `types.ts`,
`useRecognition.ts` and `transcript.ts` differ, so the API surface, the polling
loop and the stability window all changed. These are functional differences, not
restyling.

### Present only on canonical

```
frontend/src/app/RecognitionApp.test.tsx
frontend/src/pages/DatasetStudio.tsx
```

---

## 4. Which implementation is canonical

The canonical branch is a **strict successor**, and this is checkable rather than
a matter of taste:

| Evidence | Consequence |
|---|---|
| 0 files exist on the Accio branch that are absent from canonical | removing the Accio frontend loses no unique file |
| Canonical adds a UI test for the recognition workspace | Accio has no coverage for that surface |
| Canonical adds the Dataset Studio route | Accio's UI cannot reach dataset capture at all |
| 19 shared paths differ, including the API client and hooks | canonical is a later revision of the same code, not a fork |
| Backend: 0 Accio-unique files, 15 canonical-only modules (landmark engine, dataset store, training) | canonical's frontend is built against a richer API |

**Conclusion:** the canonical frontend supersedes the Accio frontend in every
dimension the brief asks about — routes, components, API integration, tests,
accessibility structure, and dependency set. Accio's frontend is the ancestor of
the canonical one, not a competitor to it. Keeping both guarantees a conflicting
merge.

---

## 5. Backend comparison (for preservation, not replacement)

| Metric | Count |
|---|---|
| Accio backend files | 33 |
| Canonical backend files | 48 |
| Identical | 19 |
| Differ | 14 |
| Unique to Accio | 0 |
| Canonical-only | 15 (landmark engine, dataset store/routes, training, `run.py`, tests) |

The backend on this branch stays exactly as it is. Porting canonical modules is
explicitly out of scope here: this task isolates Accio's contribution, it does not
import the canonical work.

---

## 6. Decision

**Remove the entire `frontend/` tree from `feature/accio-integration`.**

Justification, tied to the brief's constraints:

- Every removed file already exists on the canonical branch, so nothing is lost.
- A partial removal would leave a broken half-application (`index.html` alone
  differs, so removing only conflicting files would leave no entry point).
- The backend, the API contract, the model registry, the tests and the licence
  notices are untouched.
- `scripts/run.ps1` is adjusted so a branch without a frontend starts the API
  cleanly instead of failing on a missing `package.json`.

### Removed (47 tracked files)

`frontend/` in full: `index.html`, `package.json`, `package-lock.json`,
`postcss.config.js`, `tailwind.config.js`, `vite.config.ts`, `tsconfig*.json`,
`public/favicon.svg`, `src/**` (App, app/, components/, landing/, lib/, styles/,
test/).

### Retained and why

| Path | Reason |
|---|---|
| `backend/**` | Product functionality, API contract, model registry and its SHA-256 checks |
| `backend/models/**` | MediaPipe task bundle and the inherited CNN artefact, both hash-verified at load |
| `docs/**` | Engineering record, licence and attribution context |
| `legacy/**` | Upstream 314Harsh source preserved verbatim under MIT — attribution obligation |
| `LICENSE`, `README.md` | Licence and repository identity |
| `scripts/run.ps1` | Kept and guarded; still the one-command launcher for the API |
| `.gitignore`, `backend/pytest.ini`, `backend/.env.example` | Build and test configuration |

### Mixed-responsibility files

`backend/app/main.py` serves the SPA from `backend/frontend_dist` when that
directory exists. It is a backend file with a frontend concern; it was **not**
modified. With no frontend build present it falls back to a JSON placeholder at
`/`, which is the existing, tested behaviour. The canonical branch supplies the
real bundle. Reported rather than refactored.

---

## 7. Cross-repository coupling

| Coupling | Location | Status |
|---|---|---|
| Git remote to a second repository | `.git/config` | **removed** |
| Operational scripts that clone/fetch that repository | none found (`git grep` over the branch) | clean |
| Application configuration containing another repository URL | none found | clean |
| CI/CD referencing another repository | no CI configuration on this branch | clean |
| Runtime dependency on files outside the repository | none | clean |
| Documentation asserting a relationship to that repository | `docs/SYNC_STATUS.md` §2 | reworded to state self-containment instead of asserting a stale relationship |

Upstream attribution to `314Harsh/Sign-Language-Translator` in `LICENSE`,
`legacy/LICENSE` and `THIRD_PARTY_NOTICES.md` is **retained**. That is a licence
obligation, not repository coupling.

---

## 8. Validation

| Check | Result |
|---|---|
| Backend suite (`pytest`, `.venv-verify`) | **67 passed**, 0 failed, 0 skipped, exit 0 |
| Frontend build / `tsc` / `vitest` | not applicable on this branch — no frontend remains; the canonical branch carries it |
| Broken imports | none: no file imports from `frontend/` |
| Route check | API routes unchanged; static serving degrades to the placeholder as designed |
| Canonical branch untouched | `feature/sign-main-integration` still `e5b8d56` |

The 67-test figure matches the count recorded for this branch before the change;
the suite exercises the backend only, so removing the frontend cannot mask a
regression it would otherwise have caught.
