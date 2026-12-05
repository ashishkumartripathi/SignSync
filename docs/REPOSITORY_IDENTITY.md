# Repository identity and ownership

**Canonical repository:** https://github.com/ashishkumartripathi/SignSync  
**Repository name:** SignSync  
**Working agent:** Accio  
**Active integration branch:** feature/accio-integration  
**Reconciliation branch:** accio/identity-and-provenance-reconciliation  
**Product codename in the current codebase:** Signary (not approved as the final public brand)

## Repository boundary

This repository is the exclusive working repository for Accio. Accio must not read, write, branch from, merge, cherry-pick, or otherwise operate on ashishkumartripathi/SIGN. The SIGN repository is reserved for Antigravity. The repositories remain independent even where historical commit objects happen to have identical hashes.

Do not use a report, branch name, commit, test result, or implementation from SIGN as evidence of the current state of SignSync unless it has been independently reproduced and verified against a SignSync commit.

## Product identity

The current source tree and documentation use Signary as a working codename. The final public product name has not been approved. Do not silently rename the product, repository, package identifiers, environment variables, or assets. Any final rebrand must be an explicit owner decision followed by a complete reference audit.

The GitHub repository remains SignSync regardless of the eventual product brand unless the owner explicitly authorizes a repository rename.

## Current product scope on this branch

The SignSync README describes a local-first, static ASL fingerspelling recognizer for a closed alphabet vocabulary. It explicitly excludes full sign-language translation, grammar, motion, two-handed signs, and non-manual markers.

The backend uses the CNN/model-registry pipeline. The files backend/app/vision/landmark_classifier.py and backend/app/vision/landmark_features.py are absent on this branch. Consequently, the Mission 04 landmark_core evaluation from the other repository is not evidence for this codebase and must not be copied into SignSync's canonical model card or test report as if it had been run here.

## Agent operating rules

1. Inspect the current SignSync branch and commit before every task.
2. Keep all Accio commits and branches inside this repository.
3. Never access or modify the Antigravity repository.
4. Do not transplant external reports or code without checking their base commit, file paths, implementation identity, licence, and reproducibility.
5. Preserve existing history. No force-push, reset, destructive rewrite, or unreviewed default-branch change.
6. Distinguish code-verified, test-verified, measured, inferred, and proposed statements in all reports.