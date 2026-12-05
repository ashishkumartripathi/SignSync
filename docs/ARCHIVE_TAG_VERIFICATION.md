# Archive tag creation and verification

Date: 2026-12-05. Repository: `https://github.com/ashishkumartripathi/SignSync.git`.
Branch at time of execution: `feature/accio-integration` @ `1bbb328600bec0f082070dd9335b9e125971c9e8`.
Scope authorised by the owner: **tag creation and remote verification only.**

Result: **6 of 6 tags created, pushed and verified. No failures.** No branch, PR or
existing tag was created, deleted, moved or modified.

---

## 1. Preconditions

### 1.1 Working state

```
$ git rev-parse --abbrev-ref HEAD
feature/accio-integration
$ git rev-parse HEAD
1bbb328600bec0f082070dd9335b9e125971c9e8
$ git status --porcelain=v1 | Measure-Object   ->  Count : 0
```

### 1.2 Every target commit exists

`git cat-file -e <sha>^{commit}` for each target, then the subject read back:

```
EXISTS archive/2026-12-05-canonical 6f86a969044713a470bd517c79b4466611e91249 Track 4.1: Dataset integrity, kappa agreement, split stress & metric edge-case assurance
EXISTS archive/2026-12-05-accio-product 8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9 docs(verify): Mission 02 release verification at d3bddd9
EXISTS archive/2026-12-05-bench-qa 44407b17f4fcf7678b15138bb22d338bb8f3a2da docs(ui): cite the latency probe file beside the latency figures
EXISTS archive/2026-12-05-independent-frontend ba04494ecaa7c06f1622059a4eb8a3799b22d518 docs(ui): add rendered screenshots of the reconstructed interface
EXISTS archive/2026-12-05-rebrand-squashed c6372d7f95afdc122d40c03bfd8f92c745fa5822 feat: rename the product from Signary to SignSync
EXISTS archive/2026-12-05-identity d7bbfe65bb34de2f6616702f6416592a84ef435e docs: clarify SignSync repository and Signary product identity
```

### 1.3 Tag names were free

Checked locally (`git tag -l <name>`) and remotely (`git ls-remote --tags origin
refs/tags/<name>`) before creation. All six returned empty in both places:

```
tag=archive/2026-12-05-canonical local='' remote=''
tag=archive/2026-12-05-accio-product local='' remote=''
tag=archive/2026-12-05-bench-qa local='' remote=''
tag=archive/2026-12-05-independent-frontend local='' remote=''
tag=archive/2026-12-05-rebrand-squashed local='' remote=''
tag=archive/2026-12-05-identity local='' remote=''
```

Nothing was overwritten; `git tag -a` would have refused anyway, but the check ran first.

### 1.4 Topology of the rebrand merge — verified, not inferred

The tag message for `archive/2026-12-05-rebrand-squashed` asserts that the rebrand
history was squashed into `e00d679`. That assertion was checked topologically **before**
the tag was written, because identical trees alone do not prove a squash — a true merge
commit also produces an identical tree at its tip.

```
$ git rev-list --parents -n 1 e00d679
e00d67994c5f04e0c8dc334dbb64ca1f7f0994e0 e5b8d56191ee94582b64a22cfbd2e055162f051c

$ (parents counted)  -> PARENT COUNT: 1

$ git merge-base --is-ancestor c6372d7 e00d679
$ echo $LASTEXITCODE
1
```

Reading: `e00d679` has exactly **one parent** (`e5b8d56`), so it is an ordinary commit,
not a merge commit; and the source branch head `c6372d7` is **not** an ancestor of it.

`git diff --stat c6372d7 e00d679` printing nothing is retained only as **corroboration**
that the trees match. The classification rests on the two topology results above.

**Correction to the previous document:** `docs/REPOSITORY_BRANCH_AUDIT.md` §5.1 stated the
squash as a finding supported by tree equality, labelled `[inference]`. That labelling
was too weak for a claim of this weight. The conclusion is unchanged and is now
established by parent count and ancestry, not by content. The audit document itself has
not been edited in this mission (scope: this report only); the correction is recorded
here so the record is not left wrong in either direction.

---

## 2. Tags created

All six annotated (`git cat-file -t` reports `tag`, not `commit`).

| Tag | Tag object SHA | Peeled commit | Expected | Match |
|---|---|---|---|---|
| `archive/2026-12-05-canonical` | `a2f9b98bb77b92180d5eb9fb483710417add7a6e` | `6f86a969044713a470bd517c79b4466611e91249` | `6f86a96…` | **yes** |
| `archive/2026-12-05-accio-product` | `fca7f2f26b59eeb311afdbf53da194d9b1739884` | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | `8a63b05…` | **yes** |
| `archive/2026-12-05-bench-qa` | `cf816f23b48afe6e212183f7d077c0ce192425a7` | `44407b17f4fcf7678b15138bb22d338bb8f3a2da` | `44407b1…` | **yes** |
| `archive/2026-12-05-independent-frontend` | `c317588620cbcc7f704edca2d08afc80ecaa2a8e` | `ba04494ecaa7c06f1622059a4eb8a3799b22d518` | `ba04494…` | **yes** |
| `archive/2026-12-05-rebrand-squashed` | `562eb301a7eea4f2e7c73aaf1be44ccf04e401af` | `c6372d7f95afdc122d40c03bfd8f92c745fa5822` | `c6372d7…` | **yes** |
| `archive/2026-12-05-identity` | `e88ca4af9f87c75aac0768c577b23a09efaa7cc3` | `d7bbfe65bb34de2f6616702f6416592a84ef435e` | `d7bbfe6…` | **yes** |

### Message content

Each message names the target commit, its subject, the audit date, why the ref is worth
preserving, and the risks of assuming it is redundant. The rebrand tag additionally
states the squash mechanism and its evidence. Abbreviated:

* **canonical** — 13 commits absent from the default branch; Track 3/4 work; the only
  other trunk.
* **accio-product** — default-branch HEAD at audit; the only branch carrying `product/`
  (43 files); keeps the release-verified state identifiable if the branch later moves.
* **bench-qa** — strict descendant of `bench-ui`, plus `58c7d35` and `44407b1`;
  preferred Bench record.
* **independent-frontend** — two commits that exist nowhere else (`9f3880c`,
  `ba04494`); a distinct composition, not a revision of Bench.
* **rebrand-squashed** — eight commits that exist only here and on its descendants;
  `e00d679` is single-parent and does not contain `c6372d7`.
* **identity** — PR #1 head; the only written Accio/SIGN boundary statement; its three
  commits reach five branches but not the default one; the codename paragraph is stale.

---

## 3. Push

Pushed by explicit ref, never `--tags`, so no other ref could be included:

```
$ git push origin refs/tags/archive/2026-12-05-canonical refs/tags/archive/2026-12-05-accio-product \
    refs/tags/archive/2026-12-05-bench-qa refs/tags/archive/2026-12-05-independent-frontend \
    refs/tags/archive/2026-12-05-rebrand-squashed refs/tags/archive/2026-12-05-identity

 * [new tag]         archive/2026-12-05-canonical -> archive/2026-12-05-canonical
 * [new tag]         archive/2026-12-05-accio-product -> archive/2026-12-05-accio-product
 * [new tag]         archive/2026-12-05-bench-qa -> archive/2026-12-05-bench-qa
 * [new tag]         archive/2026-12-05-independent-frontend -> archive/2026-12-05-independent-frontend
 * [new tag]         archive/2026-12-05-rebrand-squashed -> archive/2026-12-05-rebrand-squashed
 * [new tag]         archive/2026-12-05-identity -> archive/2026-12-05-identity
PUSH EXIT 0
```

---

## 4. Remote verification

`git ls-remote --tags origin`, quoted in full — each tag appears twice: the tag object,
and the peeled commit marked `^{}`:

```
fca7f2f26b59eeb311afdbf53da194d9b1739884	refs/tags/archive/2026-12-05-accio-product
8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9	refs/tags/archive/2026-12-05-accio-product^{}
cf816f23b48afe6e212183f7d077c0ce192425a7	refs/tags/archive/2026-12-05-bench-qa
44407b17f4fcf7678b15138bb22d338bb8f3a2da	refs/tags/archive/2026-12-05-bench-qa^{}
a2f9b98bb77b92180d5eb9fb483710417add7a6e	refs/tags/archive/2026-12-05-canonical
6f86a969044713a470bd517c79b4466611e91249	refs/tags/archive/2026-12-05-canonical^{}
e88ca4af9f87c75aac0768c577b23a09efaa7cc3	refs/tags/archive/2026-12-05-identity
d7bbfe65bb34de2f6616702f6416592a84ef435e	refs/tags/archive/2026-12-05-identity^{}
c317588620cbcc7f704edca2d08afc80ecaa2a8e	refs/tags/archive/2026-12-05-independent-frontend
ba04494ecaa7c06f1622059a4eb8a3799b22d518	refs/tags/archive/2026-12-05-independent-frontend^{}
562eb301a7eea4f2e7c73aaf1be44ccf04e401af	refs/tags/archive/2026-12-05-rebrand-squashed
c6372d7f95afdc122d40c03bfd8f92c745fa5822	refs/tags/archive/2026-12-05-rebrand-squashed^{}
```

Peeled-commit comparison against the mission's exact targets:

| Tag | Remote `^{}` | Required | Verdict |
|---|---|---|---|
| canonical | `6f86a969044713a470bd517c79b4466611e91249` | `6f86a969044713a470bd517c79b4466611e91249` | **PASS** |
| accio-product | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | `8a63b0590cd95c12a5003ee8a24a1ed05c30c3a9` | **PASS** |
| bench-qa | `44407b17f4fcf7678b15138bb22d338bb8f3a2da` | `44407b17f4fcf7678b15138bb22d338bb8f3a2da` | **PASS** |
| independent-frontend | `ba04494ecaa7c06f1622059a4eb8a3799b22d518` | `ba04494ecaa7c06f1622059a4eb8a3799b22d518` | **PASS** |
| rebrand-squashed | `c6372d7f95afdc122d40c03bfd8f92c745fa5822` | `c6372d7f95afdc122d40c03bfd8f92c745fa5822` | **PASS** |
| identity | `d7bbfe65bb34de2f6616702f6416592a84ef435e` | `d7bbfe65bb34de2f6616702f6416592a84ef435e` | **PASS** |

Tag object SHAs match the local values in §2 exactly, which confirms the annotated
objects (not lightweight refs) were transferred.

---

## 5. Non-modification evidence

Remote branch refs before and after the tag push — identical, including the audited
branch, which had already reached `1bbb328` in the previous mission and did not move here:

```
d7bbfe65bb34de2f6616702f6416592a84ef435e	refs/heads/accio/identity-and-provenance-reconciliation
1bbb328600bec0f082070dd9335b9e125971c9e8	refs/heads/feature/accio-integration
6f86a969044713a470bd517c79b4466611e91249	refs/heads/feature/sign-main-integration
3e48c08611b9119018d4fb9255740f7af81d052f	refs/heads/feature/signsync-bench-ui
44407b17f4fcf7678b15138bb22d338bb8f3a2da	refs/heads/feature/signsync-bench-ui-qa
ba04494ecaa7c06f1622059a4eb8a3799b22d518	refs/heads/feature/signsync-independent-frontend
c6372d7f95afdc122d40c03bfd8f92c745fa5822	refs/heads/feature/signsync-product-rebrand
```

* No branch was created, deleted or moved.
* No pull request was opened, commented on, merged or closed. PR #1 remains open, PR #3
  remains merged, exactly as found.
* No tag was deleted or overwritten; the six new names were confirmed absent first.
* No rebase, cherry-pick, reset or force push was used. The tag push was an ordinary
  fast-forward-free ref creation, and the report commit is a normal commit on top of
  `1bbb328`.
* The separate `SIGN` repository was not accessed.

---

## 6. Commands, in order

```powershell
git rev-parse --abbrev-ref HEAD ; git rev-parse HEAD ; git status --porcelain=v1
git cat-file -e <sha>^{commit} ; git log -1 --format='%s' <sha>        # per target
git tag -l <name> ; git ls-remote --tags origin refs/tags/<name>       # per name
git rev-list --parents -n 1 e00d679
git merge-base --is-ancestor c6372d7 e00d679
git tag -a <name> <sha> -m … (repeated -m paragraphs)
git push origin refs/tags/<six explicit refs>
git ls-remote --tags origin
git ls-remote --heads origin
```

## 7. Outcome

| Requirement | Status |
|---|---|
| 1. Targets exist before tagging | PASS — six `EXISTS` lines |
| 2. No name collision; no overwrite | PASS — local and remote both empty |
| 3. Annotated messages with context, squash noted | PASS — `type=tag`; message includes the single-parent evidence |
| 4. Push only six tags | PASS — six `[new tag]` lines, exit 0 |
| 5. `ls-remote --tags` verification | PASS — 12 lines, object + `^{}` per tag |
| 6. Peeled SHA equals required target | PASS — 6/6 |
| 7. Report committed and pushed | PASS — this document |
| 8. No branch/PR/history change | PASS — refs quoted in §5 |

Branches remain untagged-in-name but now fully anchored: any future deletion of
`product-rebrand`, `bench-ui` or `identity` leaves every commit reachable from these six
tags. No deletion has been performed, and none should be until the owner approves the
cleanup sequence.
