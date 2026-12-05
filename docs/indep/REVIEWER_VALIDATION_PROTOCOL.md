# Reviewer validation protocol

How a Deaf ASL signer or an ASL instructor reviews the 3D gesture library, and
how what they say is recorded without being overstated.

This protocol exists because the software can check its own consistency and
cannot check its own correctness. The fidelity audit measures whether the render
matches a written description. Whether the description, and the render, are what
a signer would produce is a separate question that only a person can answer.

---

## 1. Status

| | |
| --- | --- |
| Reviews completed | **zero** |
| `docs/indep/reviews/log.json` | `[]` |
| SignSync claim of community validation | none |

Until a completed record exists in `docs/indep/reviews/`, no part of this project
— README, landing page, release note, app copy or report — may describe the
library as reviewed, validated, approved or endorsed by Deaf users. That
includes "reviewed by a Deaf signer" as a marketing phrase.

---

## 2. Who can review

A reviewer must be one of:

- a Deaf ASL signer who uses ASL as a primary language;
- a Deaf or hearing ASL instructor who teaches ASL;
- a certified ASL interpreter, for a linguistic read rather than a community one.

Being a hearing learner, a developer, an AI system, or a colleague who has
watched ASL content is not a qualification. If a reviewer is hearing, the record
says so and the claim drawn from it is narrowed accordingly: an instructor's
judgement is evidence about teaching norms, not about Deaf community usage.

Reviewers are named only with explicit consent. Consent is recorded as the form
it took — "agreed by email on 2026-01-14", not a checkbox ticked by someone else.

---

## 3. What the reviewer is given

1. `docs/indep/SIGN_REVIEW_PACKET.md` — one section per sign: the source text for
   every parameter, four rendered frames (start, end, back, side), the audit's
   findings, and a blank record.
2. The running application at `#/shapes` — to play, pause, scrub and rotate. The
   packet's frames are stills; playback is where timing and path are judged.
3. This protocol.
4. The fidelity matrix, if they want the audit's reasoning. It is optional and
   should be read *after* forming an independent view, so the audit does not
   anchor the review.

The reviewer is not given a script of what the answer should be, and is not shown
the matrix before the session for that reason.

---

## 4. Session procedure

45–60 minutes for all nineteen signs; a partial session is valid and is recorded
as partial.

**Before.** Confirm consent and how the reviewer wishes to be named. Confirm the
build: the git commit under review is recorded in the file, because a review of a
different commit is not a review of this one.

**Per sign, in this order.**

1. Read the source line for the parameter under discussion, aloud or silently.
2. Look at the render.
3. Answer the nine questions in the packet for that sign. Do not skip a sign the
   reviewer has no view on — record "no view" explicitly.
4. Play it. Then judge direction, distance and timing, not just the end pose.
5. Rotate to the back and the side. Handshape reads differently from behind;
   folded fingers often only look folded from one angle.
6. Record. The reviewer's own words go in `notes`; the five scales are a summary
   of those words, never a substitute for them.

**Free-form at the end.** "What would you fix first?" is the most useful single
question in the session. Record the answer verbatim.

**Do not.** Do not explain away a finding during the session. Do not ask the
reviewer to confirm the audit's verdict. Do not demo a sign the reviewer has not
been asked about as a way of building confidence in the library.

---

## 5. Recording

One file per session: `docs/indep/reviews/<reviewer-id>-<YYYY-MM-DD>.json`.

```json
{
  "reviewer": {
    "name": "name as the reviewer wishes it recorded",
    "role": "Deaf ASL signer | ASL instructor | certified interpreter",
    "deaf": true,
    "consent": "how consent to be named was given, and when"
  },
  "date": "YYYY-MM-DD",
  "build": "git commit sha under review",
  "method": "in-person | remote, screen shared | async, packet only",
  "signs": [
    {
      "id": "stop",
      "handshape": "correct | minor | wrong",
      "orientation": "correct | minor | wrong",
      "location": "correct | minor | wrong",
      "movement": "correct | minor | wrong",
      "contact": "correct | minor | wrong",
      "overall": "acceptable | needs-correction | do-not-show",
      "notes": "the reviewer's own words"
    }
  ],
  "freeform": "what they would fix first, verbatim",
  "summary": "one paragraph, written by whoever ran the session, attributed"
}
```

Rules:

- `notes` is quoted or closely paraphrased. It is never embellished.
- A sign with no entry in `signs` was not reviewed. That is not the same as
  "passed".
- `overall: acceptable` means "acceptable as a demonstration of this sign", not
  "correct ASL" and not "recognised by the engine".
- If a reviewer withdraws consent, the file is deleted and `log.json` records
  only that a session took place and was withdrawn.

`log.json` is the index, updated by hand after each session:

```json
[{ "reviewerId": "jd-2026-01-14", "date": "2026-01-14", "build": "abc1234", "signsReviewed": 19, "withdrawn": false }]
```

---

## 6. Keeping review separate from automated results

The two are never merged into one verdict.

| | Automated | Human |
| --- | --- | --- |
| Lives in | `sign-fidelity.json`, `SIGN_FIDELITY_MATRIX.md`, test output | `reviews/*.json` |
| Answers | does the render match the cited description, and is it self-consistent | is the sign right |
| Can be re-run | yes, deterministically | no |
| Fails a build | yes | never |
| Changes when | the code changes | a person says so |

A test result never implies a sign is correct, and a review never changes what a
test asserts. If a reviewer says STOP is wrong, the matrix keeps saying the
manual parameters match the description *and* gains a review record saying the
sign is wrong — because both are true, and the conflict is the useful signal.

Where a review contradicts the audit, the audit's *basis* is usually the thing
that was wrong: the description was misread, or the source is weak. That is
recorded by amending the assessment with a note and a pointer to the review, not
by quietly editing the verdict.

---

## 7. What happens to findings

1. Triage into the remediation table in `SIGN_FIDELITY_AUDIT.md` §7.
2. Anything that changes what a sign looks like is implemented, then re-captured,
   then re-reviewed by the same reviewer where possible. A fix nobody has looked
   at is not a fix.
3. `tests/fidelity.test.mjs` is updated only to pin the new behaviour; it is
   never loosened to make a build pass.
4. The matrix is regenerated, never hand-edited.

---

## 8. Limits of the outcome

A completed review is:

- one qualified person's judgement of one build on one date;
- about the visualisation, not about the recognition engine;
- about the signs in this library, not about ASL.

A completed review is not:

- a claim that SignSync is ASL-fluent, accurate in general, or safe to rely on
  for communication;
- a claim that the recognition engine reads these signs — it reads one;
- transferable to a different build without re-review.

The honest summary line for a fully reviewed library is: *"Nineteen handshapes
and movement paths, reviewed by N qualified signers on <date>, at commit
<sha>."* Nothing stronger.

---

## 9. Current state

`docs/indep/reviews/log.json` is `[]`. The packet is ready, the protocol is
ready, no session has been run. Every artefact in this repository that describes
the library must continue to say so.
