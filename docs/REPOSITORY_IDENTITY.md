# Repository identity and ownership

**Canonical repository:** https://github.com/ashishkumartripathi/SignSync
**Repository name:** SignSync
**Working agent:** Accio
**Default branch:** `feature/accio-integration`
**Migration branch:** `feature/sign-main-integration`
**Product name:** SignSync (approved by the owner on 2026-12-05; previous working codename was Signary)

## Repository boundary

SignSync is the only repository Accio writes to. All Accio commits, branches, pull requests, and artefacts stay inside it.

`ashishkumartripathi/SIGN` is a **read-only migration source**. On 2026-12-05 the owner filed SignSync issue #2, which explicitly authorises one-way migration of the Signary implementation (`SIGN main` @ `e085823`) and the Mission 04 study (`SIGN mission-04/human-validation` @ `ffd39aa`) into SignSync. That authorisation is narrow:

- Read and fetch from SIGN: allowed for this migration.
- Commit, push, branch, merge, cherry-pick, tag, or edit in SIGN: **never**. The SIGN repository remains owned and operated separately.

The earlier blanket prohibition on reading SIGN is superseded by that explicit owner decision. It is not a general licence to keep pulling from SIGN: any further import needs a new owner instruction, and the migration manifest in [MIGRATION_MANIFEST_ISSUE_2.md](MIGRATION_MANIFEST_ISSUE_2.md) records exactly what was taken and why.

Do not use a report, branch name, commit, test result, or implementation from SIGN as evidence of the current state of SignSync unless it has been independently reproduced and verified against a SignSync commit.

## Product identity

The product name is **SignSync**, matching the repository, approved by the owner on 2026-12-05. The previous codename was Signary; it survives only where it is a historical fact, an internal identifier, or a retained compatibility name.

**Retained compatibility identifiers (deliberately not renamed):** the model ids `signary-landmark-core-v1` / `signary-cnn-v1` / `signary-landmark-ml-*`, the `SIGNARY_*` environment variables, the `signary-frontend` package name, and the `backend/models/` artefact directory names. Renaming them would invalidate the registry digests and break existing deployments. Any future rename needs a migration that updates `registry.json`, the frontend API client, and the deployment documentation together.

The GitHub repository remains SignSync regardless of the eventual product brand unless the owner explicitly authorises a repository rename.

## Current product scope on this branch

The active recognition engine is `signary-landmark-core-v1`: deterministic anatomical geometry over 21 MediaPipe landmarks, covering **12 static handshape classes** (`open_palm`, `closed_fist`, `thumbs_up`, `thumbs_down`, `ok_sign`, `peace_sign`, `pointing_index`, `three_fingers`, `four_fingers`, `i_love_you`, `call_me`, `l_sign`). Each class carries a display word, but the classes are handshape aliases, not a vocabulary of signs — an open palm is not "HELLO" in any sign language, it is an open palm that the product labels `HELLO`.

`backend/app/vision/landmark_classifier.py` and `backend/app/vision/landmark_features.py` are now present; the earlier note that they were absent described the pre-issue-#2 branch and no longer applies.

The inherited CNN (`signary-cnn-v1`) remains in the tree, marked `usable: false` after scoring 3.85% top-1 (chance) on a 26-image external corpus. It is not the default engine and must not be promoted.

Out of scope, and stated as such in the UI: full sign-language translation, grammar, continuous motion, two-handed signs, and non-manual markers. The 19-sign feasibility study imported from SIGN ([MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md](MISSION_04_VOCABULARY_FEASIBILITY_MATRIX.md)) finds that 17 of 19 target signs need temporal, two-hand, or body context that this architecture cannot represent.

No human evaluation exists. Zero participants, zero consented samples, in either repository. Any accuracy figure in the documentation is either a synthetic-landmark benchmark or the CNN's failed external evaluation; neither is human validation.

## Agent operating rules

1. Inspect the current SignSync branch and commit before every task.
2. Keep all Accio commits and branches inside this repository; never write to SIGN.
3. Do not transplant external reports or code without recording their base commit, file paths, implementation identity, licence, and reproducibility.
4. Preserve existing history. No force-push, reset, destructive rewrite, or unreviewed default-branch change.
5. Distinguish code-verified, test-verified, measured, inferred, and proposed statements in all reports.
