# Review records

One JSON file per reviewer session, named `<reviewer-id>-<YYYY-MM-DD>.json`.
Nothing else belongs in this directory.

A record is only created from an actual session with an actual reviewer. Do not
create placeholder records, do not fill in a review on someone's behalf, and do not
describe an entry as community-validated on the strength of anything but a completed
record here.

Schema:

```json
{
  "reviewer": {
    "name": "string",
    "role": "Deaf ASL signer | ASL instructor | other",
    "consent": "string — how consent to be named was given"
  },
  "date": "YYYY-MM-DD",
  "build": "git commit sha of the build that was reviewed",
  "method": "in-person | remote, screen shared",
  "signs": [
    {
      "id": "hello",
      "handshape": "correct | minor | wrong",
      "orientation": "correct | minor | wrong",
      "location": "correct | minor | wrong",
      "movement": "correct | minor | wrong",
      "contact": "correct | minor | wrong",
      "overall": "acceptable | needs-correction | do-not-show",
      "notes": "free text, in the reviewer's own words"
    }
  ],
  "summary": "free text"
}
```

`docs/indep/reviews/log.json` is the machine-readable index. It is an empty array
until a session has happened, and it must stay empty if none has.
