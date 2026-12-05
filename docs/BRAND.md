# BRAND — SignSync

**Product:** SignSync
**Repository:** SignSync (`github.com/ashishkumartripathi/SignSync`)
**Category:** local-first static handshape recognition
**Status:** pre-release

## 1. The name

**SignSync** pairs the domain (sign) with the mechanism (sync): confirmed static handshapes are synchronised into editable text tokens. It matches the canonical repository name, so the product, the code, and the deployment share one label.

The previous codename was *Signary*. It is retired as a product name while compatibility identifiers (`signary-*` model IDs and `SIGNARY_*` environment variables) remain documented until their own migration.

SignSync is deliberately **not** described as a sign-language translator.

## 2. Positioning

**One line:** Static handshape recognition, with honest confidence.

**Elevator:** SignSync reads one hand through your camera, compares it against a closed set of twelve static handshape classes (`landmark_core` deterministic geometry over 21 MediaPipe landmarks), and appends text only when sufficiently confident and stable. When it is not confident, it refuses to guess.

**What it is not:** a sign-language translator, a trained human-validated model (baseline), a two-handed system, a motion-recognition system, or an assistive or medical device.

## 3. Voice

- **Plain and specific.** "Twelve static handshapes over 21 landmarks", not "advanced AI sign translation".
- **Honest about limits before being asked.** Disclose deterministic geometry, lack of human accuracy measurement, and `signary-cnn-v1` evaluation failure upfront.
- **No hype vocabulary.** No "revolutionary", "seamless", "empowers", "unlocks", or "verified signs".
- **Second person, present tense.** "You hold a handshape"; not "users will be enabled to".
- **No false reassurance.** Never imply human accuracy that has not been measured.

### Words to use

handshape · landmark · geometric rule · transcript · confidence · margin · rejected · static · closed vocabulary · pre-release

### Words to avoid

translate · understand language · fluent · calibrated human accuracy · AI-powered · certified · fingerspelling (when describing the 12-handshape baseline)

## 4. Visual identity — Dark Editorial System

| Token | Value | Role |
|---|---|---|
| Canvas (`canvas.DEFAULT`) | `#0C0D10` | Primary page background |
| Canvas Raised (`canvas.raised`) | `#111318` | Alternating full-bleed band background |
| Surface (`surface.DEFAULT`) | `#15171C` | Elevated cards, panels, header overlay |
| Surface Inset (`surface.inset`) | `#1B1E25` | Input wells, recessed tiles, tabs |
| Border Hairline (`line.DEFAULT`) | `#262932` | Subtle structural borders and dividers |
| Border Strong (`line.strong`) | `#353946` | Hover borders, schematic grid hairlines |
| Primary Text (`ivory.DEFAULT`) | `#F3EFE6` | Headlines, primary text, active labels |
| Soft Text (`ivory.soft`) | `#D6D1C6` | Supporting body paragraphs |
| Secondary Muted (`ivory.muted`) | `#9C978E` | Secondary descriptions and metadata |
| Faint Label (`ivory.faint`) | `#7F7B73` | Monospace technical micro-labels |
| Burnt-Orange Accent (`accent.DEFAULT`) | `#D95D2B` | Primary CTAs, focus rings, fingertip signal |
| Accent Hover (`accent.hover`) | `#E46E3D` | Interactive hover emphasis |
| Accent Soft (`accent.soft`) | `rgba(217, 93, 43, 0.14)` | Subtle active / technical tag tint |

**Status indicators (restrained)**

- Confirmed / Online (`status.ok`): `#58A67D` on `rgba(88, 166, 125, 0.14)`
- Hold / Caution (`status.warn`): `#D49B35` on `rgba(212, 155, 53, 0.14)`
- Rejected / Error (`status.danger`): `#DF6459` on `rgba(223, 100, 89, 0.14)`

**Typography, Spacing & Radii**

- Display: `Instrument Serif` — editorial headlines, wordmark, hero gesture display
- Body: `Inter` — UI copy, controls, disclosures
- Mono: `JetBrains Mono` — uppercase navigation labels, step indices, confidence/margin metrics
- Layout container: `max-w-[1180px]`, horizontal padding `px-5 sm:px-8 lg:px-10`, vertical band rhythm `py-20 sm:py-24 lg:py-28`
- Radii: crisp editorial `rounded-lg` (`8px`), `rounded-xl` (`12px`), `rounded-2xl` (`16px` cards), `rounded-full` pill buttons/chips

**Mark:** A geometric palm with four fingers and one fingertip highlighted in Burnt Orange (`#D95D2B`), rendered on a dark surface (`#16181F`).

## 5. Naming rules across the system

| Surface | Value |
|---|---|
| Product name in UI, docs, API titles | **SignSync** |
| Python package | `app` (unchanged) |
| npm package | `signary-frontend` (retained for build/workspace stability) |
| Model ids | `signary-landmark-core-v1`, `signary-cnn-v1`, `signary-landmark-ml-*` (retained) |
| Environment variables | `SIGNARY_*` (retained) |
| API title / OpenAPI | `SignSync API` |

**Why compatibility identifiers retain the legacy prefix.** Model IDs are referenced by `backend/models/registry.json` with SHA-256 digests, and `SIGNARY_*` environment variables are referenced in deployment scripts and backend configuration tests. Renaming them requires a dedicated breaking migration.

## 6. Trademark and clearance

"SignSync" has **not** been cleared for trademark use. A search remains an open pre-commercial task; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) §7.
