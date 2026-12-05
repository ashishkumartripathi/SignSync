# BRAND — SignSync

**Product:** SignSync
**Repository:** SignSync (`github.com/ashishkumartripathi/SignSync`)
**Category:** local-first static handshape recognition
**Status:** pre-release

## 1. The name

**SignSync** pairs the domain (sign) with the mechanism (sync): a stream of handshapes is synchronised, gesture by gesture, into editable text. It matches the canonical repository name, so the product, the code, and the deployment share one label.

The previous codename was *Signary* — "a finite inventory of signs". It described the closed vocabulary accurately but implied a dictionary of signs, which overstated the 12 static handshape classes the engine actually recognises. It is retired as a product name.

SignSync is deliberately **not** described as a translator. The name promises a synchronisation of handshape to text, not language understanding.

## 2. Positioning

**One line:** Static handshape recognition, with honest confidence.

**Elevator:** SignSync watches a single hand through your camera, recognises one of a closed set of static handshapes, and appends the configured word or letter to a transcript only when it is confident. When it is not confident, it says so and refuses to guess.

**What it is not:** a sign-language translator, a two-handed system, a motion-recognition system, an assistive or medical device.

## 3. Voice

- **Plain and specific.** "12 static handshapes", not "advanced AI gesture understanding".
- **Honest about limits before being asked.** Every claim of capability is paired with its boundary.
- **No hype vocabulary.** No "revolutionary", "seamless", "empowers", "unlocks".
- **Second person, present tense.** "You hold a handshape"; not "users will be enabled to".
- **No false reassurance.** Never imply accuracy that has not been measured on people.

### Words to use

handshape · gesture · landmark · transcript · confidence · rejected · static · closed vocabulary

### Words to avoid

translate · understand language · fluent · accurate (unqualified) · AI-powered · real-time AI · certified

## 4. Visual identity

| Token | Value | Use |
|---|---|---|
| Warm Paper | `#FAF7F2` | page background |
| Paper Card | `#FFFDF9` | cards, panels |
| Deep Forest | `#1F3D2B` | primary text, primary actions |
| Forest 600 | `#2F6B45` | interactive accent, focus |
| Signal Orange | `#D9622B` | single fingertip highlight, active state |
| Ink Muted | `#5C5A55` | supporting text |

**Typography**

- Display: `Instrument Serif` — headlines, section titles, the wordmark.
- Body: `Inter` — paragraphs, controls, tables.
- Mono: `JetBrains Mono` — labels, IDs, metrics, code.

**Mark:** a palm with four fingers, one fingertip in Signal Orange. The orange tip is the recognition event — the moment a handshape becomes a token. The mark carries no letterform, so it survives the rename unchanged.

## 5. Naming rules across the system

| Surface | Value |
|---|---|
| Product name in UI, docs, API titles | **SignSync** |
| Python package | `app` (unchanged) |
| npm package | `signary-frontend` (retained; see below) |
| Model ids | `signary-landmark-core-v1`, `signary-cnn-v1`, `signary-landmark-ml-*` (retained) |
| Environment variables | `SIGNARY_*` (retained) |
| API title / OpenAPI | `SignSync API` |

**Why identifiers keep the old name.** Model ids are referenced by `backend/models/registry.json` together with SHA-256 digests, and by the frontend API client. Environment variables are documented in every deployment note and set in operators' shells. Renaming either is a compatibility change, not a branding change, and must ship with its own migration. The product name and these identifiers are allowed to differ until that migration exists.

## 6. Trademark and clearance

"SignSync" has **not** been cleared for trademark use. A search remains an open pre-commercial task; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) §7. Do not present the name as registered or cleared.
