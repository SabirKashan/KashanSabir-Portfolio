# Brand

Single source of truth for the channel's name, handles, and the decisions behind them.
Decided items are final unless noted; open items are waiting on you.

## Editorial rules

- **No em dashes** in any title, caption, description, or tag written for publishing (titles,
  captions, video descriptions). Use a period, comma, or colon instead.

## Name: Muraqqa

مرقع — decided.

A *muraqqa* is the Persian and Mughal album in which paintings and calligraphy were cut out
and pasted onto decorated pages, often with borders added around each piece, then bound. It
comes from the Arabic root for "patch" — the same word was first used for the dervish's
patchwork cloak. The compiler's art was the selection and arrangement: fragments from
different times and places, made to sit together on one page.

That is the literal definition of paper collage, four centuries before video. In ordinary
Urdu usage the word has also come to mean "a vivid portrait of an age" — *یہ کتاب اُس دور کا
مرقع ہے*, "this book is a muraqqa of that era." Two real reference points an educated Urdu
speaker may already know: *Muraqqa-e-Chughtai* (1928, Abdur Rahman Chughtai's illustrated
Ghalib) and *Muraqqa-e-Dehli* (c. 1739, Dargah Quli Khan's portrait of Delhi just before
Nadir Shah's sack) — close to a description of this channel's format.

Pronounced *moo-RUQ-qa*. Plural مرقعات.

Runner-up, if a second property or series name is ever needed: **Kaghaz** (کاغذ, "paper") —
names the medium rather than the form, simpler, more available as a handle.

## Handles

Primary, same string everywhere:
```
@muraqqa
```
Fallbacks if taken: `@muraqqa.films` (Instagram/TikTok), `@muraqqafilms` (YouTube, no dots) —
matches the email below, rather than introducing a different word ("studio") the brand
doesn't use anywhere else.

**Checked 2026-12-15 via web search:** no existing public profile turned up for `muraqqa` on
Instagram, TikTok or YouTube — a reasonable signal it's free, but search not finding a page
isn't a guaranteed confirmation (private/inactive accounts don't surface either). Do a direct
check (`instagram.com/muraqqa`, `tiktok.com/@muraqqa`, `youtube.com/@muraqqa` — a 404 means
free) before registering. If any is taken, drop to the fallback on *all three* rather than
mismatch the name across platforms.

## Email

New Gmail, separate from personal — decided, confirmed available:
```
muraqqa.films@gmail.com
```
Fallbacks if ever needed: `hello.muraqqa@gmail.com`, `muraqqa.history@gmail.com`.
Set the personal address as recovery, not as the account itself.

## Accounts

- YouTube: **Brand Account**, not personal — transferable, multiple managers.
- One account for English + Urdu together, at least for the first six months. A single
  account builds a bigger audience faster; splitting later is easy, merging two established
  accounts is not.
- Domain, if pursued: `muraqqa.co` or similar, ~$12/year. Not urgent.

## Visual identity

Logo, banner and palette are generated from the real render engine (`brand/build.mjs`, using
`collage/stage/engine.js` the videos themselves run on), not a separate design tool — so the
channel identity is pixel-consistent with every video: same paper texture, same fonts, same
torn-paper/ransom-note vocabulary. Regenerate with:
```
COLLAGE_CHROME=/opt/pw-browsers/chromium node brand/build.mjs
```
Output: `brand/out/icon.png` (1600×1600, profile picture) and `brand/out/banner.png`
(2560×1440, YouTube banner — keep edits inside the centred ~1546×423 safe area, since banks,
TVs and phones crop the rest differently).

**Palette** (`collage/style.tokens.json` — these are the exact values every video uses, not a
separate brand palette):

| Swatch | Name | Hex | Use |
|---|---|---|---|
| 🟥 | red | `#D3321F` | primary accent, stamps, title scraps |
| 🟥 | redDeep | `#B2241A` | red shadow/pressed state |
| 🟧 | orange | `#E8762C` | secondary accent |
| 🟧 | orangeDeep | `#C85A18` | orange shadow |
| 🟦 | blue | `#2B5F8C` | cool accent, halftone |
| 🟦 | blueLight | `#4E86B4` | blue tint |
| ⬛ | ink | `#1C1A17` | primary text |
| ⬛ | inkSoft | `#3A3630` | secondary text |
| 🟨 | sticky | `#F2D04B` | sticky-note yellow |
| 🟨 | stickyDeep | `#E3B81F` | sticky-note shadow |
| ⬜ | paperWarm | `#E8E2D4` | background paper (warm) |
| ⬜ | paperGrey | `#D9D3C5` | background paper (grey) |
| ⬜ | paperDeep | `#CFC7B6` | background paper (deep) |
| ⬜ | sticker | `#FAF7F0` | white sticker/border |
| ⬜ | tape | `#E8E0C8` | tape strips |

**Fonts** (all bundled OFL, `collage/assets/fonts/`): ransom-note title mix — Anton, Archivo
Black, Alfa Slab One, Abril Fatface, Bungee, Staatliches, Ultra, Rubik Mono One; stamps —
Oswald, Bebas Neue; typewriter notes — Special Elite, Courier Prime; handwriting — Caveat;
captions — Archivo; Urdu — Noto Nastaliq Urdu.

**Logo mark:** مرقع (Muraqqa) set in Noto Nastaliq Urdu, white-on-red in a torn-ink-ring
circle — used for the profile picture across platforms, where a single Urdu glyph cluster
reads at any size. The banner instead uses the same Latin ransom-note "MURAQQA" lockup every
video's title card uses, with a red stamp tagline underneath: **"Paper-cut history."** (open to
a better tagline — this is a first pass).

## Profiles

Ready-to-paste setup for all three accounts. Handle is `@muraqqa` everywhere; if taken on a
given platform, use `@muraqqa.films` / `@muraqqafilms` there (see Handles above) — don't mix
`muraqqa` on one platform and a fallback on another.

**Instagram**
- Username: `muraqqa` (fallback `muraqqa.films`)
- Name field: `Muraqqa | Paper-cut history`
- Category: Video Creator
- Bio:
  ```
  Paper-cut history ✂️📜
  مرقع — stories cut from paper, EN + UR
  New video every week
  ```
- Profile photo: `brand/out/icon.png`
- Link: YouTube channel URL for now
- Contact email: muraqqa.films@gmail.com

**TikTok**
- Username: `@muraqqa` (fallback `@muraqqa.films` / `@muraqqafilms`)
- Name: Muraqqa
- Bio (80-char limit): `Paper-cut history ✂️📜 | مرقع | EN + UR | new video weekly`
- Profile photo: `brand/out/icon.png`
- Category: Education / History
- Link: YouTube channel

**YouTube**
- Channel name: Muraqqa
- Handle: `@muraqqa` (fallback `@muraqqafilms`)
- Profile picture: `brand/out/icon.png`
- Banner: `brand/out/banner.png`
- Account type: Brand Account (see Accounts above)
- Description (About tab):
  ```
  Muraqqa (مرقع) — an album of cut-and-pasted paintings and calligraphy, bound with
  decorated borders. Four centuries before video, that was already paper collage.

  Short explainers on places, passes and people along the historic Silk Road and South
  Asia — told in stop-motion paper-collage animation, researched from primary sources,
  with every photo's licence credited on screen. In English and Urdu.

  New video every week.

  Business: muraqqa.films@gmail.com
  ```
- Channel keywords (settings, not public): history, South Asia, Pakistan, Silk Road, paper
  collage animation, stop motion, explainer, documentary shorts, Urdu history
- Default video category: Education

## Open decisions

- **Afghanistan flag.** Commons' `Flag of Afghanistan.svg` is the Islamic Emirate (Taliban)
  white flag with the shahada — not the 2004–2021 black-red-green tricolour many viewers may
  expect. Used as-is in the Grand Trunk Road video. **Still unanswered** across multiple
  videos now; worth deciding once, here, rather than re-raising it per video.
