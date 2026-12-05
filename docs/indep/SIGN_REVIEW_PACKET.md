# Reviewer packet — ASL gesture library

A working document for an ASL instructor or a Deaf ASL signer. It assembles,
for each of the nineteen expressions, what the cited source says, what the
3D model currently renders, and where the fidelity audit believes the two
diverge. It contains **no review, no rating and no validation**.

Every entry carries `reviewStatus: NOT_REVIEWED`. Nothing in the library is
community-validated, and nothing may be described as such until a completed
record exists in `docs/indep/reviews/`.

## How to use this packet

1. Read the source line for the parameter under discussion before looking at the
   render, so the description does not get reinterpreted by the image.
2. Open the same sign in the application (`#/shapes`) to play it. The four frames
   below are stills: start, end, back and side. Playback, scrubbing and free
   rotation are in the app.
3. Record findings in `docs/indep/reviews/` using the shape in
   `REVIEWER_VALIDATION_PROTOCOL.md`. One file per reviewer per session.
4. If a sign is wrong, say which of the four parameters is wrong — handshape,
   location, movement or orientation — because those are what can be changed.

## The nine questions worth asking of every sign

| # | Question |
| --- | --- |
| 1 | Is the handshape the one you would produce? |
| 2 | Is the palm facing the right way at the start and at the end? |
| 3 | Is the hand in the right place relative to the body? |
| 4 | Does it move in the right direction, and far enough? |
| 5 | Does it touch what it is supposed to touch? |
| 6 | Is it repeated the right number of times? |
| 7 | Do the two hands have the right roles, and the right timing? |
| 8 | Does the movement read as the sign without the face? |
| 9 | Would a Deaf signer accept this as a demonstration of the sign? |

## Index

| # | Sign | Hands | Fidelity | Issues to look at |
| --- | --- | --- | --- | --- |
| 01 | Hello | 1 | APPROX | Starting position, Repetition, Non-manual features |
| 02 | My Name Is | 2 | MISSING | Movement path, Contact, Repetition, Non-manual features |
| 03 | Thank You | 1 | APPROX | Starting position, Contact, Non-manual features |
| 04 | Yes | 1 | APPROX | Starting position, Repetition |
| 05 | No | 1 | MISSING | Movement path, Contact, Repetition, Non-manual features |
| 06 | Help | 2 | MISSING | Handshape, Orientation, Contact, Non-manual features |
| 07 | I Love You | 1 | MATCH | — |
| 08 | Please | 1 | APPROX | Starting position, Contact, Non-manual features |
| 09 | Sorry | 1 | APPROX | Starting position, Movement path, Contact, Repetition, Non-manual features |
| 10 | Stop | 2 | MISSING | Movement path, Contact |
| 11 | Pain | 2 | MISSING | Contact, Non-manual features |
| 12 | Eat | 1 | APPROX | Starting position, Contact, Non-manual features |
| 13 | Drink | 1 | APPROX | Starting position, Contact |
| 14 | More | 2 | MISSING | Orientation, Contact |
| 15 | Bathroom | 1 | APPROX | Starting position, Movement path, Non-manual features |
| 16 | How | 2 | MISSING | Orientation, Starting position, Contact, Repetition, Non-manual features |
| 17 | What | 2 | APPROX | Contact, Non-manual features |
| 18 | Where | 1 | MATCH | Non-manual features |
| 19 | When | 2 | MISSING | Handshape, Starting position, Movement path, Contact |

---

## 01 · Hello

`hello` · 1 hand · greetings · single sign · catalogue verification `partially_verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Open hand — the source describes only "a natural wave of the hand"; Handspeak describes a flat hand. |
| Palm orientation | Not stated in source (Handspeak: facing outward). |
| Starting position | Not stated in source; the hand is raised to about head height. |
| Movement | Side-to-side sweep of the hand. |
| Contact | None. |
| Repetition | Described as a sweep; no count given. |
| Non-manual | Not stated in source (Handspeak: pleasant expression matching tone). |
| Meaning | A greeting. Lifeprint treats it as the same kind of wave used in the hearing world rather than a fixed lexical handshape. |

> Lifeprint: "there is no one specific type of 'wave'". Handspeak describes a different, salute-like production, so HELLO varies by region and source. Do not claim one canonical form.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-01-hello-start.png) | ![end](shots/asl/v2/review-01-hello-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-01-hello-back.png) | ![side](shots/asl/v2/review-01-hello-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `flat_open`. Lifeprint describes "a natural wave", Handspeak a flat hand; a flat hand is the one shape both allow. |
| Orientation | AMBIG | Neither source states palm orientation. The sequence sweeps `wrist.y` −0.35 → 0.28, which reads as a wave either way. |
| Starting position | APPROX | Raised by `pos.y = 0.52` with no head in the scene, so "about head height" is fractional, not measured. |
| Movement path | MATCH | Side-to-side sweep of 0.28 units returning to its start, as described. |
| Contact | MATCH | None described, none present. |
| Repetition | APPROX | No source gives a count; `loop: true` invents an indefinite repeat. |
| Two-hand roles | MATCH | One-handed. The non-dominant hand is hidden, not idled beside it. |
| Non-manual features | MISSING | "Pleasant expression matching tone" — there is no face in the scene. |

Questions for the reviewer:

- Wave amplitude and hand height are presentation choices.
- Looping is not sourced.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "hello"](https://www.lifeprint.com/asl101/pages-signs/h/hello.htm) — educational
- [Handspeak — hello](https://www.handspeak.com/word/1015/) — dictionary

---

## 02 · My Name Is

`my-name-is` · 2 hands · introductions · phrase · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | H handshape on both hands (source states this explicitly). |
| Palm orientation | Not stated in source. |
| Starting position | Two H hands, one above the other, dominant above non-dominant. |
| Movement | Double contact of the two H hands for the noun NAME (a single contact makes it the verb "named"); then the name is fingerspelled or pointed. |
| Contact | Dominant hand contacts the non-dominant hand — double contact for the noun. |
| Repetition | Double contact for the noun; single for the verb form. |
| Non-manual | Neutral expression; for NAME YOU? the brows furrow and the head tilts forward. |
| Meaning | An introduction. Not a single lexical sign: NAME followed by a fingerspelled name, or NAME plus a point at the person. |

> Fingerspelling is part of the phrase, not a substitute for it.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-02-my-name-is-start.png) | ![end](shots/asl/v2/review-02-my-name-is-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-02-my-name-is-back.png) | ![side](shots/asl/v2/review-02-my-name-is-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `h_both` on both hands, as the source states explicitly. |
| Orientation | AMBIG | Sources do not state palm orientation for either hand. |
| Starting position | MATCH | Dominant hand starts 0.17 stage units above the non-dominant one, matching "one above the other". |
| Movement path | APPROX | Two downward excursions, then a move away where fingerspelling would begin. The excursions are 0.13 units; the source gives no amplitude. |
| Contact | MISSING | The double contact is the noun. Measured closest approach between the hands is 0.57 units — over half a palm — so no contact occurs. |
| Repetition | APPROX | Two dips for the noun and none for the verb, but with no contact the distinction the source draws is not visible. |
| Two-hand roles | MATCH | Both hands use the H handshape and the dominant acts on the non-dominant, as described. |
| Non-manual features | MISSING | Neutral expression for NAME; furrowed brows and a forward head tilt for NAME YOU? Neither is representable. |

Questions for the reviewer:

- No contact between the H hands.
- The fingerspelled half of the phrase is absent by design.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "name"](https://www.lifeprint.com/asl101/pages-signs/n/name.htm) — educational

---

## 03 · Thank You

`thank-you` · 1 hand · courtesy · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Flat hand. |
| Palm orientation | Not stated in source. |
| Starting position | Fingertips of the dominant hand near the lips. |
| Movement | Forward and a bit down, toward the person being thanked. |
| Contact | Fingertips start near the lips — proximity, not stated as contact. |
| Repetition | Single movement. |
| Non-manual | A smile, "so they'll know you mean it". |
| Meaning | Gratitude. The two-handed version intensifies it to "very" grateful. |

> Similar to one-handed GOOD but directed at the addressee rather than angled down.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-03-thank-you-start.png) | ![end](shots/asl/v2/review-03-thank-you-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-03-thank-you-back.png) | ![side](shots/asl/v2/review-03-thank-you-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `flat_open`, flat hand as stated. |
| Orientation | AMBIG | Palm orientation is not stated in the source. |
| Starting position | APPROX | Starts at `pos.z = 0.06`; "near the lips" cannot be measured without a head. |
| Movement path | MATCH | Forward and down: +0.36 in z and −0.18 in y, matching "forward and a bit down". |
| Contact | APPROX | The source calls it proximity, not contact. The hand starts near the implicit mouth and leaves; nothing is touched. |
| Repetition | MATCH | Single movement, single sequence. |
| Two-hand roles | MATCH | One-handed; the two-handed intensifier is not modelled, which the source presents as a variant. |
| Non-manual features | MISSING | A smile is described as part of the sign. There is no face. |

Questions for the reviewer:

- Start position relative to the face is not verifiable in-scene.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "thank you"](https://www.lifeprint.com/asl101/pages-signs/t/thankyou.htm) — educational

---

## 04 · Yes

`yes` · 1 hand · responses · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | S hand (fist). |
| Palm orientation | Not stated in source. |
| Starting position | Not stated in source. |
| Movement | Raise and lower the fist, bending at the wrist. |
| Contact | None stated. |
| Repetition | Not stated in source. |
| Non-manual | The wrist nod stands in for the head nod. |
| Meaning | Affirmation. The wrist movement iconically mirrors a head nodding. |

> Source gives handshape and the nod metaphor only.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-04-yes-start.png) | ![end](shots/asl/v2/review-04-yes-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-04-yes-back.png) | ![side](shots/asl/v2/review-04-yes-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `fist_s`, S hand as stated. |
| Orientation | AMBIG | Palm orientation is not stated in the source. |
| Starting position | APPROX | Held at `pos.y = 0.30` in front of the body; the source does not give a location. |
| Movement path | MATCH | The wrist bends −0.22 → 0.28 → −0.22. That is the described nod, and nothing else moves. |
| Contact | MATCH | None described, none present. |
| Repetition | APPROX | The source does not say whether YES repeats. `loop: true` makes it repeat indefinitely. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MATCH | The catalogue records the wrist nod as standing in for the head nod, i.e. no separate facial marker is described. |

Questions for the reviewer:

- Looping is not sourced.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "yes"](https://www.lifeprint.com/asl101/pages-signs/y/yes.htm) — educational

---

## 05 · No

`no` · 1 hand · responses · single sign · catalogue verification `partially_verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Not stated on the Lifeprint page; Handspeak: index and middle fingers together, tapping the thumb. |
| Palm orientation | Not stated in source (Handspeak: facing outward). |
| Starting position | Not stated in source. |
| Movement | Fingertips tap the thumb, or the hand moves side to side. |
| Contact | Index/middle fingertips contact the thumb (Handspeak). |
| Repetition | Double motion normal; single forceful; three small motions for "no, no, no". |
| Non-manual | Negative headshake accompanies the double motion. |
| Meaning | Negation. A lexicalised fingerspelled loan sign that has become its own sign. |

> Handshape and orientation are only partly covered by the preferred source, hence the status.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-05-no-start.png) | ![end](shots/asl/v2/review-05-no-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-05-no-back.png) | ![side](shots/asl/v2/review-05-no-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | AMBIG | Only the secondary source (Handspeak) describes the shape. Lifeprint does not, and the catalogue records that. |
| Orientation | AMBIG | Palm orientation comes from the secondary source alone. |
| Starting position | AMBIG | No source gives a starting position. |
| Movement path | APPROX | The index and middle fingers flex 0.32 → 0.55 twice against a thumb that does not move, which suggests the tap without performing it. |
| Contact | MISSING | The tap of the fingertips on the thumb is the sign. No contact is computed between them and none occurs. |
| Repetition | APPROX | Two taps match "double motion normal"; the single-forceful and triple variants are absent. |
| Two-hand roles | MATCH | One-handed, as described. |
| Non-manual features | MISSING | A negative headshake accompanies the double motion. There is no head. |

Questions for the reviewer:

- The tap is implied by finger flexion rather than contact.
- Handshape rests on one secondary source.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "no"](https://www.lifeprint.com/asl101/pages-signs/n/no.htm) — educational
- [Handspeak — no](https://www.handspeak.com/word/1496/) — dictionary

---

## 06 · Help

`help` · 2 hands · assistance · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Loose-thumb-A hand (an S-hand variant is also used). |
| Palm orientation | Not stated in source. |
| Starting position | Dominant fist resting on the non-dominant palm. |
| Movement | The non-dominant hand lifts the dominant hand upward. |
| Contact | Dominant hand is supported and lifted by the non-dominant hand. |
| Repetition | Single. |
| Non-manual | Raised brows for the yes/no question "Do you want me to help you?" |
| Meaning | Assistance. Directional: the movement encodes who helps whom. |

> Sources disagree on which hand forms the A; Lifeprint notes the S variant.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-06-help-start.png) | ![end](shots/asl/v2/review-06-help-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-06-help-back.png) | ![side](shots/asl/v2/review-06-help-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | APPROX | Dominant `a_loose` (loose A) and non-dominant `flat_open`. The source notes an S variant; the loose A is a third reading of "A hand". |
| Orientation | APPROX | The non-dominant palm is turned up by a 1.35 rad wrist rotation; the source does not state orientation, so this is a presentation decision. |
| Starting position | MATCH | Dominant hand sits above the non-dominant one and both rise; measured closest approach 0.67 units. |
| Movement path | MATCH | Both hands rise, the dominant 0.24 units and the non-dominant 0.24 — same direction, as "the non-dominant lifts the dominant" requires. |
| Contact | MISSING | The dominant hand is supported by the non-dominant palm. Measured closest approach is 0.67 units, so the support is not shown. |
| Repetition | MATCH | Single movement. |
| Two-hand roles | MATCH | Roles are distinct: fist above, open palm below, both animated. |
| Non-manual features | MISSING | Raised brows for the question form are not representable. |

Questions for the reviewer:

- The support contact is absent, so the sign reads as two hands rising in parallel.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "help"](https://www.lifeprint.com/asl101/pages-signs/h/help.htm) — educational

---

## 07 · I Love You

`i-love-you` · 1 hand · emotions · single sign · catalogue verification `verified` · fidelity **MATCH**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Thumb, index and pinky extended; middle and ring folded — I + L + Y. |
| Palm orientation | Not stated in source. |
| Starting position | Held up, static. |
| Movement | None — the handshape is held. |
| Contact | None. |
| Repetition | None. |
| Non-manual | Not stated in source. |
| Meaning | The ILY sign: an acronym of the fingerspelled letters I, L and Y. Distinct from the lexical sign LOVE, which is two-handed across the chest. |

> The only entry in this library that the existing engine can read: ILY is one of the twelve static handshapes.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-07-i-love-you-start.png) | ![end](shots/asl/v2/review-07-i-love-you-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-07-i-love-you-back.png) | ![side](shots/asl/v2/review-07-i-love-you-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `ily`: thumb, index and pinky extended, middle and ring folded — exactly I + L + Y. |
| Orientation | AMBIG | Palm orientation is not stated in the source. |
| Starting position | MATCH | Static, held up; no location is claimed beyond that. |
| Movement path | MATCH | None. The entry has no animation rather than a decorative one. |
| Contact | MATCH | None described, none present. |
| Repetition | MATCH | None described, and the entry has no motion to repeat. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | AMBIG | The source gives no non-manual marker. |

Questions for the reviewer:

- The only entry whose every documented parameter is either matched or genuinely absent from the source.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "ILY"](https://www.lifeprint.com/asl101/pages-signs/i/ily.htm) — educational
- [Lifeprint — ASL: "love"](https://www.lifeprint.com/asl101/pages-signs/l/love.htm) — educational

---

## 08 · Please

`please` · 1 hand · courtesy · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Flat hand. |
| Palm orientation | Palm toward the chest. |
| Starting position | Flat dominant hand over the centre of the chest. |
| Movement | Clockwise circular motion on the chest, repeated a few times. |
| Contact | Hand on the centre of the chest. |
| Repetition | A few circles. |
| Non-manual | Pleading variants: head lowered, lip pouted, movement prolonged. |
| Meaning | A polite request. Some signers prefer YOU MIND? with a pleading face instead. |

> Documented register variation: some signers consider PLEASE non-ASL for requests.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-08-please-start.png) | ![end](shots/asl/v2/review-08-please-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-08-please-back.png) | ![side](shots/asl/v2/review-08-please-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `flat_open`, flat hand as stated. |
| Orientation | MATCH | Palm toward the chest, produced by a 0.95 rad wrist flex. |
| Starting position | APPROX | Placed at `pos.z = 0.24` in front of an implied chest; there is no torso in the scene. |
| Movement path | MATCH | A closed circular path in the plane of the chest: (0, 0.05) → (0.10, 0.02) → (0, −0.08) → (−0.10, 0.02), returning to start. |
| Contact | APPROX | "Hand on the centre of the chest": the hand is held in the chest region, but no torso exists to touch, so the contact itself cannot be evaluated. |
| Repetition | MATCH | Loops, so "a few circles" is produced. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MISSING | Pleading variants (head lowered, lip pouted) are not representable. |

Questions for the reviewer:

- Contact with the chest cannot occur; the circle is performed in mid-air.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "please"](https://www.lifeprint.com/asl101/pages-signs/p/please.htm) — educational

---

## 09 · Sorry

`sorry` · 1 hand · courtesy · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | A hand. |
| Palm orientation | Not stated in source. |
| Starting position | Fist on the chest. |
| Movement | Clockwise rotation on the chest, a couple of times. |
| Contact | Hand on the chest. |
| Repetition | A couple of rotations. |
| Non-manual | A "sorry" facial expression. |
| Meaning | Apology, regret. |

> May be made slightly in front of the chest rather than on it.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-09-sorry-start.png) | ![end](shots/asl/v2/review-09-sorry-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-09-sorry-back.png) | ![side](shots/asl/v2/review-09-sorry-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `fist_a`, A hand as stated. |
| Orientation | AMBIG | Palm orientation is not stated in the source. |
| Starting position | APPROX | Held at `pos.z = 0.22`; "on the chest" cannot be measured without a torso. |
| Movement path | APPROX | The wrist pronates 0 → 1.4 rad in place. The source describes a clockwise rotation on the chest; a twist about the forearm axis is a stand-in for that path, not the path. |
| Contact | APPROX | The hand is held in the chest region; there is no torso to touch, so the contact cannot be evaluated. |
| Repetition | APPROX | One rotation over 1.4 s where the source asks for a couple, and the sequence does not loop. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MISSING | A "sorry" facial expression is part of the sign. There is no face. |

Questions for the reviewer:

- Rotation direction and plane are not the described circle on the chest.
- Only one rotation, where the source says a couple.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "sorry"](https://www.lifeprint.com/asl101/pages-signs/s/sorry.htm) — educational

---

## 10 · Stop

`stop` · 2 hands · commands · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Open hand (dominant); open hand palm up (non-dominant). |
| Palm orientation | Non-dominant palm up; dominant not stated. |
| Starting position | Dominant hand above and beside the upturned non-dominant palm. |
| Movement | Sharp downward chop onto the non-dominant palm at a right angle. |
| Contact | Dominant hand strikes the non-dominant palm. |
| Repetition | Single sharp motion. |
| Non-manual | Not stated in source. |
| Meaning | A command to stop. For "Stop it!" Lifeprint directs to the one-handed FINISH sign instead. |

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-10-stop-start.png) | ![end](shots/asl/v2/review-10-stop-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-10-stop-back.png) | ![side](shots/asl/v2/review-10-stop-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | Dominant `flat_open`, non-dominant `flat_open` turned palm up. |
| Orientation | MATCH | The dominant hand stays vertical so its ulnar edge leads the chop, which is the right angle the source describes; the non-dominant palm faces up. |
| Starting position | MATCH | Dominant hand starts 0.42 units above the non-dominant palm. |
| Movement path | APPROX | The dominant hand descends 0.42 units and pitches back 0.75 rad. The source says "sharp"; the easing makes the descent accelerate and settle rather than stop hard. |
| Contact | MISSING | The chop lands on the palm. Measured closest approach is 0.47 units, so the hands never meet. |
| Repetition | MATCH | Single sharp motion. |
| Two-hand roles | MATCH | Distinct roles: the dominant chops, the non-dominant is a static upturned palm. |
| Non-manual features | AMBIG | The source gives no non-manual marker for STOP. |

Questions for the reviewer:

- The chop stops in mid-air half a palm above the target.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "stop"](https://www.lifeprint.com/asl101/pages-signs/s/stop.htm) — educational

---

## 11 · Pain

`pain` · 2 hands · health · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Index finger extended on both hands. |
| Palm orientation | Not stated in source. |
| Starting position | Index tips facing each other in front of the body. |
| Movement | Index tips jab toward each other, twice. |
| Contact | Index fingertips approach or touch. |
| Repetition | Twice; a single strong twist for severe pain. |
| Non-manual | Pain expression — "the more it hurts, the more facial contortions". |
| Meaning | Pain or injury. Lifeprint treats PAIN as the same sign as HURT — there is no separate PAIN entry. |

> The H-hand version is Signed English, not standard ASL.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-11-pain-start.png) | ![end](shots/asl/v2/review-11-pain-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-11-pain-back.png) | ![side](shots/asl/v2/review-11-pain-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `index_both`, index extended on both hands. |
| Orientation | AMBIG | The source does not state palm orientation. |
| Starting position | MATCH | Index tips face each other at `pos.x = ±0.24`. |
| Movement path | MATCH | Both hands converge 0.14 units and separate again, twice, mirrored. |
| Contact | MISSING | "Tips approach or touch". Measured closest approach is 0.57 units, so they only approach. |
| Repetition | MATCH | Two jabs, as described for the default form. |
| Two-hand roles | MATCH | Symmetric: both hands perform the same movement, mirrored. |
| Non-manual features | MISSING | A pain expression is explicitly part of the sign ("the more it hurts, the more facial contortions"). There is no face. |

Questions for the reviewer:

- Convergence stops well short of contact.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "hurt"](https://www.lifeprint.com/asl101/pages-signs/h/hurt.htm) — educational

---

## 12 · Eat

`eat` · 1 hand · daily · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Squished O hand. |
| Palm orientation | Not stated in source. |
| Starting position | Hand in front of the mouth area. |
| Movement | Moves to the mouth as if stuffing food in. |
| Contact | Hand at the mouth. |
| Repetition | Single (double for FOOD or an ongoing process). |
| Non-manual | Mouth kept closed. |
| Meaning | To eat. EAT and FOOD are used "pretty much interchangeably". |

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-12-eat-start.png) | ![end](shots/asl/v2/review-12-eat-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-12-eat-back.png) | ![side](shots/asl/v2/review-12-eat-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `o_squish`, squished O. |
| Orientation | AMBIG | The source does not state palm orientation. |
| Starting position | APPROX | Starts at `pos.y = 0.02` and rises to 0.36; "in front of the mouth area" is fractional without a head. |
| Movement path | MATCH | Rises 0.34 and closes 0.12 toward the body, matching "moves to the mouth as if stuffing food in". |
| Contact | APPROX | The hand reaches the mouth region, the closest the scene can come without a head. |
| Repetition | MATCH | Single movement, as described. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MISSING | "Mouth kept closed" is part of the sign. There is no face. |

Questions for the reviewer:

- The destination is a point in space, not a mouth.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "eat"](https://www.lifeprint.com/asl101/pages-signs/e/eat.htm) — educational

---

## 13 · Drink

`drink` · 1 hand · daily · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | C hand. |
| Palm orientation | Not stated in source. |
| Starting position | Hand in front of the body. |
| Movement | Short arc to the mouth. |
| Contact | Hand to the mouth. |
| Repetition | Single. |
| Non-manual | Not stated in source. |
| Meaning | To drink. The C hand is the general, non-alcoholic form. |

> Duration and swallowing can modify manner.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-13-drink-start.png) | ![end](shots/asl/v2/review-13-drink-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-13-drink-back.png) | ![side](shots/asl/v2/review-13-drink-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `c_hand`, C hand. |
| Orientation | AMBIG | The source does not state palm orientation. |
| Starting position | APPROX | Starts at `pos.y = 0.0`, rising to 0.34. No head to measure the mouth against. |
| Movement path | MATCH | A short arc: 0.34 up and 0.12 back, matching "short arc to the mouth". |
| Contact | APPROX | The hand reaches the mouth region, the closest the scene can come without a head. |
| Repetition | MATCH | Single arc. |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | AMBIG | The source gives no non-manual marker, though manner can be modified. |

Questions for the reviewer:

- The destination is a point in space, not a mouth.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "drink"](https://www.lifeprint.com/asl101/pages-signs/d/drink.htm) — educational

---

## 14 · More

`more` · 2 hands · daily · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Flat-O hand on both hands. |
| Palm orientation | Palms facing each other. |
| Starting position | Both hands in front, palms facing each other, slightly apart. |
| Movement | Both hands tap together twice at the fingertips. |
| Contact | Fingertips of both hands tap. |
| Repetition | Twice. |
| Non-manual | Not stated in source. |
| Meaning | A request for more of something. |

> Handspeak supplies the full parameter set; Lifeprint describes it more briefly.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-14-more-start.png) | ![end](shots/asl/v2/review-14-more-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-14-more-back.png) | ![side](shots/asl/v2/review-14-more-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `o_flat` on both hands, flat O as described. |
| Orientation | MISSING | "Palms facing each other" is not produced: both hands render with their palms toward the viewer, so they face the camera rather than each other. |
| Starting position | MATCH | Both hands at `±0.14`, slightly apart, at the same height. |
| Movement path | MATCH | Both hands approach 0.09 units and return, twice, mirrored. |
| Contact | MISSING | "Fingertips of both hands tap." Measured closest approach is 0.57 units, so no tap occurs. |
| Repetition | MATCH | Two taps, as the source states. |
| Two-hand roles | MATCH | Symmetric: both hands do the same thing, mirrored. |
| Non-manual features | AMBIG | The source gives no non-manual marker. |

Questions for the reviewer:

- Palms do not face each other.
- No tap: the hands close toward each other and stop short.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Handspeak — more](https://www.handspeak.com/word/1433/) — dictionary
- [Lifeprint — ASL: "more"](https://www.lifeprint.com/asl101/pages-signs/m/more.htm) — educational

---

## 15 · Bathroom

`bathroom` · 1 hand · daily · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | T hand. |
| Palm orientation | Palm facing away from the signer. |
| Starting position | Hand raised in front of the body, palm away. |
| Movement | Shaken side to side a couple of times (twisting is an accepted variant). |
| Contact | None stated. |
| Repetition | A couple of times. |
| Non-manual | Head tilt and raised brows for the question form. |
| Meaning | Toilet, restroom. |

> Lifeprint rejects a B-initialised variant as unrepresentative of Deaf usage.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-15-bathroom-start.png) | ![end](shots/asl/v2/review-15-bathroom-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-15-bathroom-back.png) | ![side](shots/asl/v2/review-15-bathroom-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `t_hand`, T hand. |
| Orientation | MATCH | Palm facing away from the signer is the default hand orientation in this rig. |
| Starting position | APPROX | Raised to `pos.y = 0.30`; the source only says "in front of the body". |
| Movement path | APPROX | The wrist twists ±0.30 rad. The source describes a side-to-side shake, and also accepts a twist as a variant, so this is the variant rather than the primary form. |
| Contact | MATCH | None described, none present. |
| Repetition | MATCH | Two full shakes over 1.2 s, "a couple of times". |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MISSING | Head tilt and raised brows for the question form are not representable. |

Questions for the reviewer:

- Rendered as the twisting variant, not the shaking primary form.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "bathroom"](https://www.lifeprint.com/asl101/pages-signs/b/bathroom.htm) — educational

---

## 16 · How

`how` · 2 hands · questions · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Curved handshape (modified C, thumbs alongside) on both hands. |
| Palm orientation | Palms down or slightly back at the start, ending palms up. |
| Starting position | Hands together, knuckles touching, in front of the body. |
| Movement | Both hands roll forward until the arches are upside down, ending palms up. |
| Contact | Knuckles touching. |
| Repetition | Single or double depending on usage. |
| Non-manual | Furrowed brows for wh-questions; raised brows for "How are you?". |
| Meaning | A wh-question about manner or condition. |

> One-handed versions exist.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-16-how-start.png) | ![end](shots/asl/v2/review-16-how-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-16-how-back.png) | ![side](shots/asl/v2/review-16-how-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `curved_both` on both hands, a modified C with the thumbs alongside. |
| Orientation | APPROX | Both wrists roll 0.15 → −0.9 rad, which ends with the palms upward as described, but the starting "palms down or slightly back" is a judgement call. |
| Starting position | MISSING | "Hands together, knuckles touching" cannot be produced: measured closest approach is 0.32 units, so the hands are apart from the first frame. |
| Movement path | MATCH | Both hands roll forward together by the same amount, mirrored. |
| Contact | MISSING | Knuckles touching at the start is the anchor of this sign. It does not happen. |
| Repetition | APPROX | The source allows single or double; the sequence performs a single roll once. |
| Two-hand roles | MATCH | Symmetric roll. |
| Non-manual features | MISSING | Furrowed brows for the wh-question, or raised brows for "How are you?", drive the meaning. Not representable. |

Questions for the reviewer:

- The hands never meet, so the sign loses its contact anchor.
- Brow marker is what distinguishes the two readings.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "how"](https://www.lifeprint.com/asl101/pages-signs/h/how.htm) — educational

---

## 17 · What

`what` · 2 hands · questions · single sign · catalogue verification `verified` · fidelity **APPROX**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Relaxed 5 hand on both hands. |
| Palm orientation | Not stated in source. |
| Starting position | Hands held in front of the body. |
| Movement | Hands move slightly forward and to the sides. |
| Contact | None. |
| Repetition | Single. |
| Non-manual | Wh-question expression, shoulders hunched, head jutted forward. |
| Meaning | A wh-question asking for information. |

> The palm-drag variant is valid but waning; some instructors call it Signed English.

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-17-what-start.png) | ![end](shots/asl/v2/review-17-what-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-17-what-back.png) | ![side](shots/asl/v2/review-17-what-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `five_relaxed` on both hands, relaxed 5. |
| Orientation | AMBIG | The source does not state palm orientation. |
| Starting position | MATCH | Both hands in front of the body at `±0.14`. |
| Movement path | MATCH | Outward and slightly forward: 0.12 units apart and 0.10 toward the viewer. |
| Contact | APPROX | No contact is described, but the two hands pass within 0.00–0.08 units of each other as they open, so they graze. That is incidental, not authored. |
| Repetition | MATCH | Single movement. |
| Two-hand roles | MATCH | Symmetric: both hands do the same thing, mirrored. |
| Non-manual features | MISSING | Wh-expression, hunched shoulders and a jutting head are part of the sign. None is representable. |

Questions for the reviewer:

- The hands graze each other at the start of the movement, which no source describes.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "what"](https://www.lifeprint.com/asl101/pages-signs/w/what.htm) — educational

---

## 18 · Where

`where` · 1 hand · questions · single sign · catalogue verification `verified` · fidelity **MATCH**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | INDEX ("1") handshape — explicitly not a D handshape. |
| Palm orientation | Not stated in source. |
| Starting position | Hand held in front of the body. |
| Movement | Pivot side to side a couple of times, from the wrist and elbow. |
| Contact | None. |
| Repetition | A couple of pivots. |
| Non-manual | Furrowed eyebrows. |
| Meaning | A wh-question asking for a location. |

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-18-where-start.png) | ![end](shots/asl/v2/review-18-where-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-18-where-back.png) | ![side](shots/asl/v2/review-18-where-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | MATCH | `index_one`, INDEX handshape, explicitly not a D as the catalogue records. |
| Orientation | AMBIG | The source does not state palm orientation. |
| Starting position | MATCH | Held in front of the body at `pos.y = 0.20`. |
| Movement path | MATCH | The wrist pivots ±0.40 rad, as "pivot side to side from the wrist and elbow" describes. |
| Contact | MATCH | None described, none present. |
| Repetition | MATCH | Loops one pivot cycle, matching "a couple of pivots". |
| Two-hand roles | MATCH | One-handed. |
| Non-manual features | MISSING | Furrowed eyebrows carry the wh-question. Not representable. |

Questions for the reviewer:

- Only the brow marker is missing; every manual parameter matches.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "where"](https://www.lifeprint.com/asl101/pages-signs/w/where.htm) — educational

---

## 19 · When

`when` · 2 hands · questions · single sign · catalogue verification `verified` · fidelity **MISSING**

**Source description**

| Parameter | What the cited source says |
| --- | --- |
| Handshape | Index finger on both hands. |
| Palm orientation | Non-dominant palm faces the dominant side; dominant not stated. |
| Starting position | Index tips near each other, non-dominant upright. |
| Movement | The dominant index tip circles clockwise around the non-dominant tip and ends touching it; the motion is in the wrist. |
| Contact | Fingertips touch at the end of the circle. |
| Repetition | Single circle. |
| Non-manual | Not stated in source. |
| Meaning | A wh-question asking for a time. |

**Current rendering** — start, end, back, side

| Start | End |
| --- | --- |
| ![start](shots/asl/v2/review-19-when-start.png) | ![end](shots/asl/v2/review-19-when-end.png) |

| Back | Side |
| --- | --- |
| ![back](shots/asl/v2/review-19-when-back.png) | ![side](shots/asl/v2/review-19-when-side.png) |

**Audit findings for this sign**

| Parameter | Verdict | Basis |
| --- | --- | --- |
| Handshape | APPROX | The animation uses `index_one` while the catalogue lists `index_both` as the entry pose; the two differ only in thumb curl and opposition (0.80/0.60 against 0.85/0.65). |
| Orientation | AMBIG | Only the non-dominant palm orientation is stated; the dominant hand is not described. |
| Starting position | MISSING | "Index tips near each other, non-dominant upright". The dominant hand circles its own position 1.47 units from the non-dominant hand, so the two index tips are never near each other. |
| Movement path | APPROX | A closed loop of 0.08 units radius is drawn, which is the right shape, but around the wrong centre. |
| Contact | MISSING | "Fingertips touch at the end of the circle." Measured closest approach is 0.45 units. |
| Repetition | MATCH | A single circle. |
| Two-hand roles | MATCH | Asymmetric and correctly so: the non-dominant track is static and upright, the dominant one orbits. |
| Non-manual features | AMBIG | The source gives no non-manual marker. |

Questions for the reviewer:

- The orbit is centred on the dominant hand instead of the non-dominant index.
- Catalogue pose and animation handshape disagree.

**Review record** — fill in only if you are reviewing this sign

| Field | Entry |
| --- | --- |
| Reviewer | |
| Date | |
| Handshape | ☐ correct ☐ minor ☐ wrong — |
| Orientation | ☐ correct ☐ minor ☐ wrong — |
| Location | ☐ correct ☐ minor ☐ wrong — |
| Movement | ☐ correct ☐ minor ☐ wrong — |
| Contact | ☐ correct ☐ minor ☐ wrong — |
| Overall | ☐ acceptable demonstration ☐ needs correction ☐ do not show |
| Notes | |

Sources:

- [Lifeprint — ASL: "when"](https://www.lifeprint.com/asl101/pages-signs/w/when.htm) — educational

---

## What this packet is not

It is not a validation, an endorsement or an ASL reference. The 3D model is a
visualisation of written descriptions, not a recording of a signer. A completed
review records one qualified person's judgement of this build on one date; it is
not a claim that the library is correct in general, and it does not extend to
the recognition engine.
