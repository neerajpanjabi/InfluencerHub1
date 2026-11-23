# COLLABO brand guide

**COLLABO** · Arabic: **كولابو** (Ko-la-bo)
**Better brands. Bigger collaborations.** · **علامات تجارية أفضل. تعاونات أكبر.**

COLLABO is the UAE marketplace where businesses find, check and book creators. The name is short for *collaboration*: the product exists to make brand–creator partnerships clearer, fairer and bigger.

## The mark

Two overlapping rings on a deep-navy tile.

| Part | Meaning | Colour |
|---|---|---|
| Smaller ring (left) | The brand | Ivory `#FAF8F4` |
| Larger ring (right) | The creator and their audience: the reach a brand gains (*bigger collaborations*) | Champagne gold `#C8A96A` |
| Overlap | The collaboration, where both sides create value | Light gold `#E9D7AE` |

Files (in `apps/web/public/`): `favicon.svg` (master vector), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (Android, with safe-zone padding), `apple-touch-icon.png`, `favicon-32.png`, `og-image.png` (1200×630 link preview). In code: `CollaboMark` and `Logo` in `apps/web/src/components/layout/logo.tsx`.

Geometry (64-unit grid): brand ring centre (24, 32) r 13; creator ring centre (38, 32) r 15; stroke 4; tile corner radius 14. On dark backgrounds the tile is dropped and the rings sit directly on navy.

**Do:** keep clear space of at least one ring stroke width × 3 around the tile; use the tile on light backgrounds; use it from 16 px upward.
**Don't:** recolour the rings, swap their sizes, separate them, add effects or outline the wordmark.

## Wordmark

`COLLABO` in Playfair Display, uppercase, letter-spacing 0.16 em, set beside the mark. The Latin wordmark is the logo in both languages. In Arabic copy the name is written **كولابو** (never transliterated another way), and in mixed text the Latin wordmark stays left-to-right.

## Colour

| Token | Hex | Use |
|---|---|---|
| Navy 900 | `#0B1B33` | Primary text, tiles, primary buttons |
| Navy 700 | `#1D3761` | Links, secondary emphasis |
| Gold 500 | `#C8A96A` | Brand accent, the creator ring, rules |
| Gold 200 | `#E9D7AE` / `#EEE2C8` | The overlap, soft highlights |
| Ivory | `#FAF8F4` | Page background, ring on dark |
| Stone 500 | `#7C786F` | Secondary text |
| Success | `#2F7D5B` | Paid, verified, positive states |

Gold is an accent: one gold element per view (a rule, a ring, a highlight) keeps it premium.

## Type

| Role | English | Arabic |
|---|---|---|
| Display / wordmark | Playfair Display | IBM Plex Sans Arabic (600) |
| Body and UI | Inter | IBM Plex Sans Arabic |

## Voice

Clear, confident and fair to both sides. Say what something costs and where a number comes from ("API verified", "self-reported", "sample data"). Never promise results; promise transparency. Write Arabic natively, not as a translation.

Examples: "Find creators with real reach." · "Your account is ready." · "Views come from Instagram at the last sync."

## What did not change

Internal identifiers keep the old name so existing installs keep working: package names (`@influencehub/*`), database names, cookie names (`ih_*`) and the demo account email domain (`*.influencehub.local`). They are never shown to users.
