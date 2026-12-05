# SYNC STATUS — SignSync after issue #2 migration

This is the repository synchronisation and provenance record. It must be updated when branch ownership, repository identity, or verified implementation state changes. It is not a substitute for fresh test execution.

## 1. Canonical identity

| Field | Verified value |
|---|---|
| Canonical repository | https://github.com/ashishkumartripathi/SignSync |
| Repository name | SignSync |
| Agent owner | Accio |
| Default branch | `feature/accio-integration` (`9fb1004`, unchanged by this work) |
| Migration branch | `feature/sign-main-integration` |
| Remote `main` | Not present in the branch listing |
| Product name | SignSync (owner-approved 2026-12-05; codename at migration time was Signary) |
| Migration source | `ashishkumartripathi/SIGN` — read-only, authorised by issue #2 |

See [REPOSITORY_IDENTITY.md](REPOSITORY_IDENTITY.md) for the ownership and separation rules that apply now.

## 2. What changed on 2026-12-05

SignSync issue #2 (owner) authorised a one-way migration of the Signary implementation and the Mission 04 study from SIGN. That authorisation narrows, rather than widens, the boundary: Accio may read SIGN for this migration and must never write to it.

| Step | Ref | Result |
|---|---|---|
| Source fetched | `SIGN main` | `e085823e78e40ec699ac7a388202c7b1c456668b` (matches issue) |
| Source fetched | `SIGN mission-04/human-validation` | `ffd39aa0114d2153c908092edbf2dfdb8feee46b` (matches issue) |
| Branch cut from | `SignSync accio/identity-and-provenance-reconciliation` | `d7bbfe6` |
| Port commit | `SignSync feature/sign-main-integration` | `3de48d2` |
| Mission 04 docs commit | same branch | `e4860a3` |

Per-path detail — source blob, action, reason — is in [MIGRATION_MANIFEST_ISSUE_2.md](MIGRATION_MANIFEST_ISSUE_2.md). Nothing was pushed to, merged into, or branched in SIGN.

## 3. Corrections to the previous record

The previous version of this file said two things that are now obsolete. Both are corrected here rather than deleted silently.

1. **"Accio must not read, write, or branch from SIGN at all."** Superseded by issue #2, which authorises a read-only migration. The write prohibition stands.
2. **"Do not copy the Mission 04 reports into SignSync."** Superseded by issue #2, which requires importing them with explicit provenance labels. They are now in `docs/` with a banner naming the source repository, branch, base commit, and the fact that zero human samples exist.

## 4. What the migrated code actually is

| Area | State |
|---|---|
| Default engine | `signary-landmark-core-v1` — deterministic anatomical geometry over 21 MediaPipe landmarks |
| Trained ML? | **No.** `trained: false`, `calibrated: false`. Not a learned classifier. |
| Classes | 12 static handshape classes. Each has a display word, but the classes are handshape aliases, not signs. |
| Inherited CNN | `signary-cnn-v1`, `usable: false`, 3.85% top-1 (chance) on a 26-image external corpus, blocked from promotion |
| Human evaluation | **None.** Zero participants, zero consented samples, in either repository |
| 19-sign feasibility | 1 class genuinely static (`i_love_you`), 1 arguable (`stop`), 17 need temporal, two-hand, or body context the one-frame/one-hand API cannot represent |
| Dataset capture | Present but disabled by default (`SIGNARY_ENABLE_DATA_CAPTURE=false`), operator-gated, consent-required |

The 175.1 ms p50 / 216.8 ms p95 figures in the Mission 04 documents were measured against the SIGN baseline. They are plausible for this code because the module contents are byte-identical, but they are labelled as source measurements, not as SignSync measurements.

## 5. Engineering status carried by the migration

| Area | Recorded state |
|---|---|
| Backend tests | 98 passed on the SIGN baseline; see [TESTING_REPORT.md](TESTING_REPORT.md) for the SignSync re-run |
| Frontend tests | 20 passed (2 files) |
| Type-check / build | `tsc -b` clean; Vite production build succeeds |
| Browser end-to-end / real webcam | **Not verified** in either repository |
| Corpus licence | Undeclared in the evaluated corpus; commercial use not cleared |
| Release readiness | Blocked on model quality, human evaluation, and corpus licensing |

## 6. Open issues

| # | Issue | State |
|---|---|---|
| 1 | Inherited CNN unusable (3.85% top-1) | Confirmed; blocked from promotion |
| 2 | No human evaluation exists | Confirmed in both repositories; 0 participants |
| 3 | Evaluation corpus licence undeclared | Unresolved; commercial distribution not cleared |
| 4 | Signer-reviewed definition file for the 19 target signs | Not produced; blocks any capture effort |
| 5 | Two-hand, temporal, and body-anchor support | Architectural gaps, documented in [RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md](RECOGNITION_ARCHITECTURE_GAP_ANALYSIS.md) |
| 6 | Browser and physical-webcam acceptance | Procedure written, never executed |

## 7. Rules for the next session

1. Work on SignSync only; never write to SIGN.
2. Do not merge the migration branch into the default branch without an owner decision.
3. Do not claim human accuracy, trained-ML accuracy, or translation capability that does not exist.
4. Re-run the verification commands rather than quoting this file as evidence.
