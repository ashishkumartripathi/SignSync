# Repository and branch governance audit

Audit date: 2026-12-05. Repository: <https://github.com/ashishkumartripathi/SignSync>.
Audited HEAD: `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9`
(`feature/accio-integration`, local = remote).

**This was an audit.** No branch, tag, pull request, commit or history was created,
deleted, merged, closed or rewritten. The only write in this mission is this document.

Evidence labels used throughout:

* **[local]** — output of a git command run in this workspace.
* **[github]** — read from a GitHub page fetched over HTTPS.
* **[inference]** — my reasoning over the above.
* **[unverified]** — could not be established; not guessed.

---

## 1. Executive summary

The repository has **7 remote branches, 1 local branch, 0 tags, 0 releases, and 2
pull requests** (1 open, 1 merged). The default branch is **`feature/accio-integration`**
[github], which is unusual and is the single most important governance finding: the
Accio line is not a feature branch relative to anything — it *is* the trunk, and the
canonical Antigravity line (`feature/sign-main-integration`) is 13 commits ahead of the
same fork point with no path back into the default branch.

Two independent product lines fork at **`9fb1004`** and never rejoin:

```
                                      ┌── 5 commits ── feature/accio-integration (default) 8a63b05
9fb1004 (shared base) ────────────────┤
                                      └── 3 commits (identity) ── 10 more ── sign-main-integration 6f86a96
                                                 └───────────────┬── product-rebrand c6372d7
                                                                 ├── bench-ui 3e48c08
                                                                 ├── bench-ui-qa 44407b1
                                                                 └── independent-frontend ba04494
```

Three findings matter more than branch count:

1. **PR #3 was squashed.** The merged commit `e00d679` has a tree **byte-identical** to
   the source branch head `c6372d7` (`git diff --stat c6372d7 e00d679` produced no
   output [local]), yet `c6372d7` is not an ancestor of `sign-main-integration`. Eight
   commits became one. Content survived; individual commit history did not.
2. **PR #1 is stale and would regress documentation if merged now.** Its source branch
   was 3 ahead / 0 behind when opened [github]; it is now **5 behind** [local]. Its
   `docs/REPOSITORY_IDENTITY.md` still asserts "Product codename in the current
   codebase: **Signary**", which is contradicted by the current tree.
3. **`product/` exists on exactly one branch** — 43 files, this branch only [local].
   That is the unique Accio implementation and the reason this branch cannot be
   disposable.

No branch is recommended for deletion *without* an annotated tag first. Two branches
(`product-rebrand`, `bench-ui`) are content-superseded and are the only deletion
candidates.

---

## 2. Verified identity and default branch

| Property | Value | Source |
|---|---|---|
| Repository | `https://github.com/ashishkumartripathi/SignSync.git` | [local] `git remote -v` |
| Remotes configured | `origin` only (fetch and push) | [local] |
| Local branch | `feature/accio-integration` | [local] |
| HEAD | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | [local] |
| Remote HEAD of that branch | identical SHA | [local] `git rev-parse origin/…` |
| Working tree / index | clean — `git status --porcelain=v1 -b` printed only the branch line | [local] |
| Stashes | none | [local] |
| Tags | 0 | [local] + [github] "0 Tags" |
| Releases | none | [github] "No releases published" |
| Visibility | public (page readable without auth) | [github] |
| Default branch | `feature/accio-integration` | [github] branches page, section "Default" |
| Default branch (local corroboration) | `refs/remotes/origin/HEAD` → `8a63b05` | [local] |
| Branch protection | **UNVERIFIED** — no shield marker on the branches page; API returned 403 rate-limit | [github]/[unverified] |

Command output quoted for the load-bearing facts:

```
$ git rev-parse HEAD
8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9
$ git status --porcelain=v1 -b
## feature/accio-integration...origin/feature/accio-integration
$ git stash list          (no output)
$ git tag -l | Measure-Object -> Count : 0
```

The repository landing page [github] renders "**7** Branches **0** Tags", lists
`feature/accio-integration` as the checked-out default, and shows "8 Commits" on that
branch.

---

## 3. Complete branch inventory

Seven remote branches, one local branch (the local one is the audited branch).

| # | Branch | HEAD SHA | Last commit date | Last commit subject | Class |
|---|---|---|---|---|---|
| 1 | `feature/accio-integration` | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | 2026-12-05 20:26 +05:30 | docs(verify): Mission 02 release verification at d3bddd9 | **active, default, must keep** |
| 2 | `feature/sign-main-integration` | `6f86a969044713a470bd517c79b4466611e91249` | 2026-12-05 20:16 +05:30 | Track 4.1: Dataset integrity, kappa agreement, split stress & metric edge-case assurance | **active, unique, must keep** |
| 3 | `feature/signsync-bench-ui-qa` | `44407b17f4fcf7678b15138bb22d338bb8f3a2da` | 2026-12-05 18:46 +05:30 | docs(ui): cite the latency probe file beside the latency figures | **historical, complete record, keep** |
| 4 | `feature/signsync-bench-ui` | `3e48c08611b9119018d4fb9255740f7af81d052f` | 2026-12-05 18:22 +05:30 | fix(ui): viewfinder reports the real camera state, not a fixed label | historical, contained in #3 |
| 5 | `feature/signsync-independent-frontend` | `ba04494ecaa7c06f1622059a4eb8a3799b22d518` | 2026-12-05 17:07 +05:30 | docs(ui): add rendered screenshots of the reconstructed interface | historical, **unique evidence** |
| 6 | `feature/signsync-product-rebrand` | `c6372d7f95afdc122d40c03bfd8f92c745fa5822` | 2026-12-05 16:37 +05:30 | feat: rename the product from Signary to SignSync | historical, merged by squash (#3) |
| 7 | `accio/identity-and-provenance-reconciliation` | `d7bbfe65bb34de2f6616702f6416592a84ef435e` | 2026-12-05 15:34 +05:30 | docs: clarify SignSync repository and Signary product identity | open PR #1, stale |

GitHub's "Active branches" list shows five branches plus the default; the identity
branch is **not** in that list and only appears under "view more" [github] — independent
corroboration that it is stale.

### Changed-file inventory, per branch

Measured against each branch's merge base with the audited branch (`9fb1004`, the same
for all seven):

| Branch | Added | Modified | Deleted | Files changed vs HEAD |
|---|---|---|---|---|
| `accio/identity-and-provenance-reconciliation` | 1 | 2 | 0 | 116 |
| `feature/signsync-product-rebrand` | 29 | 54 | 0 | 172 |
| `feature/signsync-bench-ui` | 39 | 44 | 24 | 158 |
| `feature/signsync-independent-frontend` | 38 | 44 | 24 | 157 |
| `feature/signsync-bench-ui-qa` | 52 | 45 | 24 | 171 |
| `feature/sign-main-integration` | 60 | 70 | 0 | 203 |
| `feature/accio-integration` (vs base) | — | — | — | 51 (5 commits) |

Top-level spread, from `git diff --name-only <merge-base> <branch>` grouped by first
path segment [local]:

* `identity` — `docs`:2, `README.md`:1
* `product-rebrand` — `backend`:29, `docs`:26, `frontend`:24, plus `.gitignore`, `LICENSE`, `README.md`, `scripts`
* `bench-ui` — `frontend`:44, `docs`:30, `backend`:29, plus the same four root files
* `independent-frontend` — `frontend`:45, `backend`:29, `docs`:28, plus root files
* `bench-ui-qa` — `frontend`:48, `docs`:40, `backend`:29, plus root files
* `sign-main-integration` — `frontend`:44, `backend`:42, `docs`:40, plus root files
* `accio-integration` — `product`:43, `docs`:8, `.gitignore`, plus the inherited `backend/`, `legacy/`, `scripts/`

"Files changed vs HEAD" is large for every branch because the audited branch carries a
`product/` tree none of the others have; it is not a measure of divergence in intent.

---

## 4. Ancestry and divergence

Merge base with `origin/feature/accio-integration` is **`9fb10040124d260e7b211a6d171454091dee781f`**
for every other branch [local]. Divergence, from
`git rev-list --left-right --count origin/feature/accio-integration...<branch>`:

| Branch | Behind | Ahead | Is ancestor of audited branch? |
|---|---|---|---|
| `feature/sign-main-integration` | 5 | 13 | no |
| `feature/signsync-bench-ui-qa` | 5 | 12 | no |
| `feature/signsync-bench-ui` | 5 | 10 | no |
| `feature/signsync-independent-frontend` | 5 | 10 | no |
| `feature/signsync-product-rebrand` | 5 | 8 | no |
| `accio/identity-and-provenance-reconciliation` | 5 | 3 | no |

Ancestry matrix (`git merge-base --is-ancestor A B`, 1 = A is an ancestor of B), rows
are ancestors:

```
row \ col                     identity  accio-int  sign-main  bench-ui  bench-qa  indep-front  rebrand
identity                         self        0          1         1         1          1          1
accio-integration                  0      self          0         0         0          0          0
sign-main-integration              0        0       self         0         0          0          0
bench-ui                           0        0          0      self         1          0          0
bench-qa                           0        0          0         0      self          0          0
independent-frontend               0        0          0         0         0       self          0
product-rebrand                    0        0          0         1         1          1       self
```

Read off that matrix:

* **identity ⊂ {sign-main, bench-ui, bench-qa, indep-frontend, rebrand}** — its three
  commits are reachable from five branches. Nothing in it is unique except its own ref.
* **rebrand ⊂ {bench-ui, bench-qa, indep-frontend}**; rebrand is the root of the three
  UI experiments.
* **bench-ui ⊂ bench-qa**; the QA branch is a strict superset.
* **sign-main and accio-integration are unrelated** — neither contains the other. Two
  trunks, one fork point.
* No branch is an ancestor of `accio-integration`. It has no ancestors other than
  `9fb1004`.

---

## 5. Commit preservation analysis

### 5.1 Was the rebrand incorporated into `sign-main-integration`?

**Content: yes, byte-for-byte. Commit history: no.**

* PR #3 is recorded as merged, with merge commit `e00d679` into
  `feature/sign-main-integration` [github].
* `git diff --stat c6372d7 e00d679` printed **nothing** [local] — the two trees are
  identical.
* `git merge-base --is-ancestor c6372d7 origin/feature/sign-main-integration` returned
  **exit 1** (not an ancestor) [local].
* The branch carried 8 commits (`c6372d7` plus identity's 3, plus `e5b8d56`,
  `97ffcbc`, `e4860a3`, `3de48d2`); `sign-main` has one commit with that tree,
  `e00d679`, titled "Rebrand product as SignSync".

**[inference]** This is a squash or single-commit replay, not a merge. It is the
clearest illustration in this repository of the mission's warning: identical file
contents do not prove preserved history. Recovery of the 8 individual commits requires
the branch or a tag; the tree alone cannot reconstruct them.

### 5.2 Does `independent-frontend` contain unique work?

**Yes.** Two commits exist only there:

```
9f3880c354638282ad2f9a05aaa818039f7579b2  feat(ui): rebuild the SignSync frontend on an independent design system
ba04494ecaa7c06f1622059a4eb8a3799b22d518  docs(ui): add rendered screenshots of the reconstructed interface
```

The other 8 commits on it are shared with the identity/rebrand lineage. Its `frontend/`
tree (45 files) is a distinct design direction from Bench (44 files) — different
composition, not a later revision of it. Not preserved elsewhere.

### 5.3 Do Bench and Bench QA contain unique evidence?

* `bench-ui` unique commits: `0955d87` ("rebuild the interface as Bench, an independent
  product direction") and `3e48c08` ("viewfinder reports the real camera state, not a
  fixed label"). The latter fixed a **false UI label** — a claim that a stream existed
  when it did not. That is evidence, not just code.
* `bench-ui-qa` adds two more on top: `58c7d35` ("restore behavioural coverage, fix
  muted contrast, replace stale screenshots") and `44407b1` ("cite the latency probe
  file beside the latency figures"). It also carries 48 frontend files versus 44 — the
  QA snapshot.

**`bench-ui-qa` is the preferred final record of the Bench line**: it is a strict
descendant of `bench-ui` (matrix row 4, column 5 = 1), so every Bench commit is in it,
plus the QA and provenance work. `bench-ui` itself contains nothing the QA branch lacks.

### 5.4 Should the identity/provenance work join the Accio branch, or go through PR #1?

Its content exists in `sign-main` and four other branches, but **not** in
`accio-integration`:

```
$ git log --oneline HEAD..origin/accio/identity-and-provenance-reconciliation
d7bbfe6 docs: clarify SignSync repository and Signary product identity
42e8796 docs: define Accio repository ownership and product identity
91a2204 docs: correct repository provenance and mission attribution
```

Files: `README.md` (M), `docs/SYNC_STATUS.md` (M), `docs/REPOSITORY_IDENTITY.md` (A).
The audited branch has the first two and **not** the third (`git cat-file -e
HEAD:docs/REPOSITORY_IDENTITY.md` → non-zero [local]).

**[inference]** Do not merge it as-is. The added document states:

> **Product codename in the current codebase:** Signary (not approved as the final
> public brand)

That was true when written and is false now: this branch renamed the product to SignSync
and PR #3 did the same on the canonical line. Merging unmodified would import a
document that contradicts `README.md` and `docs/BRAND.md`. The correct path is to update
the branch against current `HEAD` and correct that paragraph, then review — through
PR #1, not by a side merge.

### 5.5 Commits reachable from only one ref

| Commit | Only on | Content already elsewhere? |
|---|---|---|
| `9f3880c`, `ba04494` | `independent-frontend` | no |
| `0955d87`, `3e48c08` | `bench-ui` (and `bench-ui-qa`) | yes, within QA |
| `58c7d35`, `44407b1` | `bench-ui-qa` | no |
| `c6372d7` … eight rebrand commits | `product-rebrand` (also on the three UI branches, which descend from it) | tree only, via `e00d679` |
| 13 commits of `sign-main` | `sign-main` | no (Track 3/4, UI adoption, its own rebrand `e00d679`) |
| 5 commits of `accio-integration` | `accio-integration` | no |

Nothing is orphaned: every commit is reachable from at least one existing ref, and after
the proposed tags (below) every one would remain reachable even if the deletable
branches were removed.

---

## 6. Pull request audit

Repository has **2 PRs** [github pulls page: "Open 1", "Closed 1", "2 results"].

### PR #1 — "Reconcile Accio repository identity and Mission 04 provenance"

| Field | Value | Source |
|---|---|---|
| URL | <https://github.com/ashishkumartripathi/SignSync/pull/1> | [github] |
| State | **open**, no reviews, no labels, no assignee | [github] |
| Source | `accio/identity-and-provenance-reconciliation` @ `d7bbfe6` | [github] + [local] |
| Target | `feature/accio-integration` | [github] |
| Commits | 3 (`91a2204`, `42e8796`, `d7bbfe6`) | [github] |
| Files | 3 — `README.md` M, `docs/SYNC_STATUS.md` M, `docs/REPOSITORY_IDENTITY.md` A | [local] `git diff --name-status 9fb1004 d7bbfe6` |
| Divergence at audit time | 3 ahead, **5 behind** target | [local] |
| Divergence claimed in PR body | "3 commits ahead, 0 behind" | [github] — true when opened, stale now |

**Usefulness:** the three documents are still absent from the default branch, and one of
them (`REPOSITORY_IDENTITY.md`) is the only written statement of the Accio/SIGN boundary
that has ever existed in this repository. That content is worth having.

**But it cannot be merged unmodified** (see §5.4): it asserts Signary is the current
codename, and its "current product scope" section describes the CNN pipeline that this
branch no longer uses for its own product.

**Recommended action:** **update, then merge** — bring the branch up to date against
`feature/accio-integration`, correct the codename and scope paragraphs, re-run the
documentation link check, and merge. Not "keep open as-is", and not "close".

**Relationship to the latest Accio implementation:** none structurally. The branch
predates `product/` entirely (0 files under `product/` at `d7bbfe6` [local]); it is
documentation-only and its target merely happens to be the branch that now carries the
independent implementation.

### PR #3 — "Rebrand product from Signary to SignSync"

| Field | Value | Source |
|---|---|---|
| URL | <https://github.com/ashishkumartripathi/SignSync/pull/3> | [github] |
| State | **merged**, 3 hours before the audit | [github] |
| Source | `feature/signsync-product-rebrand` @ `c6372d7` | [github] |
| Target | `feature/sign-main-integration` | [github] |
| Merge commit | `e00d67994c5f04e0c8dc334dbb64ca1f7f0994e0` | [github] |
| Merge kind | **squash/replay** — merged SHA ≠ branch head; tree identical; head not an ancestor | [inference from local + github] |
| Files | 83 vs base (29 A, 54 M) | [local] |
| Still useful? | as a PR, no — its content is in `sign-main`; as a **branch**, only for its 8 individual commits | [inference] |

**Recommended action:** **close/keep as merged** (already merged); the source branch is a
tag-then-delete candidate, not a PR action.

### PRs and branches

Only #3 is associated on the branches page (shown next to `product-rebrand`) [github].
No PR exists for `bench-ui`, `bench-ui-qa`, `independent-frontend` or
`sign-main-integration`; those branches have never been reviewed through a PR.

---

## 7. Unique work and evidence inventory

| Branch | Unique implementation | Unique documentation | Unique tests / evidence | Verdict |
|---|---|---|---|---|
| `accio-integration` | `product/` — 43 files: independent FastAPI package, rule engine, SQLite schema, framework-free frontend, esbuild build | `docs/INDEPENDENT_ARCHITECTURE.md`, `docs/indep/*` (API, data/privacy, evaluation, deployment, Mission 02 verification) | 141 backend tests, 9 frontend tests, `tools/evaluate.py`, browser harness results, 8 screenshots, clean-room log | **irreplaceable** |
| `sign-main-integration` | Track 3 privacy ledger/HMAC audit, Track 4 dataset lifecycle and evaluation pipeline | 40 doc files including Mission 04 study import | adversarial privacy verification, dataset integrity/kappa tests | **irreplaceable** |
| `bench-ui-qa` | Bench UI + QA fixes | QA report, latency provenance citations | restored behavioural coverage, corrected contrast, replaced stale screenshots | **preferred record of Bench** |
| `bench-ui` | Bench UI origin | Bench design notes | the "STREAMING" false-label fix (found by reading a screenshot) | superseded by QA, keep until tagged |
| `independent-frontend` | independent design system (45 frontend files) | rendered screenshots commit | — | **irreplaceable design evidence** |
| `product-rebrand` | — (content in `e00d679`) | BRAND.md rewrite, ADR-002 | rebrand verification numbers | content-preserved, history-unique |
| `identity` | — | `REPOSITORY_IDENTITY.md` (only boundary statement) | — | content in 5 branches, not in default |

`product/` file-count check [local], decisive for "unique implementation":

```
origin/feature/accio-integration                    productFiles=43
origin/feature/sign-main-integration                productFiles=0
origin/feature/signsync-bench-ui-qa                 productFiles=0
origin/feature/signsync-independent-frontend        productFiles=0
origin/feature/signsync-product-rebrand             productFiles=0
origin/accio/identity-and-provenance-reconciliation productFiles=0
```

---

## 8. Recommended archival strategy

Tags are the right tool here: they are immutable, they survive branch deletion, and they
record *why* a SHA mattered. Proposed **annotated** tags (none created in this mission):

| Tag name | Target SHA | Why |
|---|---|---|
| `archive/2026-12-05-canonical` | `6f86a969044713a470bd517c79b4466611e91249` | canonical line at audit time; Track 3/4 work |
| `archive/2026-12-05-accio-product` | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | independent implementation, default branch at audit |
| `archive/2026-12-05-bench-qa` | `44407b17f4fcf7678b15138bb22d338bb8f3a2da` | final Bench record |
| `archive/2026-12-05-independent-frontend` | `ba04494ecaa7c06f1622059a4eb8a3799b22d518` | independent design direction |
| `archive/2026-12-05-rebrand-squashed` | `c6372d7f95afdc122d40c03bfd8f92c745fa5822` | the 8 pre-squash commits of PR #3 |
| `archive/2026-12-05-identity` | `d7bbfe65bb34de2f6616702f6416592a84ef435e` | PR #1 head; boundary document |

Tag messages should state: what the ref is, the auditing commit, and the fact that
`e00d679` is a squash of `c6372d7` (so a future reader does not assume the branch is
redundant *and* the history is preserved — one of those is false).

Recoverability after each proposed deletion, checked by ancestry rather than assumption:

| If deleted | Remaining reachability | Verdict |
|---|---|---|
| `product-rebrand` | commits reachable from `bench-ui`, `bench-qa`, `independent-frontend`, and tag `archive/…-rebrand-squashed` | recoverable |
| `bench-ui` | every commit reachable from `bench-qa` + tag | recoverable |
| `identity` | reachable from `sign-main`, `bench-ui`, `bench-qa`, `indep-frontend`, `rebrand` + tag | recoverable |
| `bench-ui-qa` | **unique** commits `58c7d35`, `44407b1` exist nowhere else | **must not delete** without tag |
| `independent-frontend` | **unique** `9f3880c`, `ba04494` | **must not delete** without tag |
| `sign-main-integration` | 13 unique commits | **must not delete** |
| `accio-integration` | default branch, 43 unique files | **must never delete** |

---

## 9. Proposed cleanup sequence (NOT executed)

Ordered so that every step is reversible before the next one begins. All steps require
explicit owner approval.

1. **Create the six annotated tags** from §8, pushing them with
   `git push origin <tag>`. Verify with `git ls-remote --tags origin`. *No branch touched.*
2. **Decide PR #1.** Update `accio/identity-and-provenance-reconciliation` against
   `feature/accio-integration`, fix the "Signary codename" paragraph, then merge or close.
   Until this is decided, keep the branch.
3. **Delete `feature/signsync-bench-ui`** (ancestor of `bench-ui-qa`; tag exists).
   `git push origin --delete feature/signsync-bench-ui`.
4. **Delete `feature/signsync-product-rebrand`** (content in `e00d679`; 8 commits tagged).
5. **Keep `bench-ui-qa` and `independent-frontend`** as historical branches, or convert
   them to tags only — but only *after* their tags are verified on the remote.
6. **After PR #1 is resolved**, delete `accio/identity-and-provenance-reconciliation`.
7. **Never delete** `feature/accio-integration` or `feature/sign-main-integration`.

Do not compress steps 3–6 into one operation. Each deletion should be followed by a
`git ls-remote` check that the tag still resolves.

---

## 10. Risks and recovery

| Action | Risk | Level | Recovery |
|---|---|---|---|
| Tag creation | none — additive | none | `git push origin --delete <tag>` |
| Delete `product-rebrand` | the 8 pre-squash commits become reachable only via tag and three UI branches | low | `git branch restore c6372d7 && git push origin restore` |
| Delete `bench-ui` | Bench origin history only via QA + tag | low | `git push origin 3e48c08:refs/heads/feature/signsync-bench-ui` |
| Delete `identity` while PR #1 is open | PR #1 closes automatically as "branch deleted"; the boundary document's history is tag-only | **medium** | reopen from `d7bbfe6`; the PR itself cannot be restored |
| Delete `bench-ui-qa` | loses `58c7d35` (QA coverage + contrast fix + screenshots) | **high** | tag-only recovery; do not do this |
| Delete `independent-frontend` | loses the only independent design direction | **high** | tag-only recovery |
| Any force-push | rewrites published history | **critical** | none — prohibited |
| Merging PR #1 unmodified | documents "codename Signary" on a SignSync tree | **medium** | revert commit; PR history then misleading |

Recovery of a deleted branch is always possible while the commit exists in *some* ref:
`git push origin <sha>:refs/heads/<name>`. After GitHub garbage-collects an unreachable
commit, it is not recoverable — which is why the tags come first.

---

## 11. Final recommended repository structure

```
default branch      feature/accio-integration        independent Accio product (product/)
                    ├── tags: archive/2026-12-05-accio-product
canonical line      feature/sign-main-integration    Antigravity product (backend/ + frontend/)
                    ├── tags: archive/2026-12-05-canonical
historical          feature/signsync-bench-ui-qa     final Bench record
                    feature/signsync-independent-frontend
                    ├── tags: archive/2026-12-05-bench-qa, …-independent-frontend
retired (tagged)    feature/signsync-product-rebrand
                    feature/signsync-bench-ui
                    accio/identity-and-provenance-reconciliation
```

Open governance question this audit cannot answer: **which of the two trunks is the
product?** A repository whose default branch is `feature/accio-integration` while a
parallel `feature/sign-main-integration` carries a different implementation will keep
producing branches like these six. That is an owner decision, not a cleanup task.

---

## 12. Commands used

```powershell
git remote -v
git rev-parse HEAD; git rev-parse --abbrev-ref HEAD
git fetch origin --prune
git for-each-ref --sort=-committerdate --format="%(refname)|%(objectname)|%(committerdate:iso8601)|%(subject)" refs/heads refs/remotes refs/tags
git status --porcelain=v1 -b ; git stash list ; git tag -l
git merge-base origin/feature/accio-integration <branch>
git rev-list --left-right --count origin/feature/accio-integration...<branch>
git merge-base --is-ancestor <a> <b>
git log --format="%H|%ad|%s" --date=iso-strict origin/feature/accio-integration..<branch>
git diff --name-status <merge-base> <branch>
git diff --stat c6372d7 e00d679
git ls-tree -r --name-only <ref> -- product
git log --oneline 9fb1004..HEAD ; git log --oneline HEAD..origin/accio/identity-and-provenance-reconciliation
```

GitHub reads: the repository page, `/branches`, `/pulls?q=is%3Apr`, `/pull/1`, `/pull/3`.
The REST API (`api.github.com`) returned **403 rate limit exceeded** for both the repo
object and the PR list, which is why branch protection and exact PR `mergeable` state are
**[unverified]** rather than reported.

## 13. Confirmation of non-modification

No branch, tag, pull request, commit, remote or piece of history was created, deleted,
merged, closed, rebased, cherry-picked or force-pushed during this audit. `git fetch`
updates only local remote-tracking refs. The single write is this file, committed to
`feature/accio-integration` and pushed to that branch alone.
