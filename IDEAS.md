# Ideas

Backlog of topics for Muraqqa. Status markers: `candidate` → `scripted` → `assets` →
`rendered`. Add a line whenever a topic comes up; nothing here commits to making it.

## In progress

## Rendered, ready to post

- **Khyber Pass** — `rendered`, made in this pipeline (first topic voiced with ElevenLabs
  instead of Kokoro). Voiceover generated phrase-by-phrase, one take each, no retries: Emma
  (`f1K8uOKtx0TAmtXBiLqx`) for English, Elaaf — Documentary & Narrator (`zrZlxsY1nfEVjan39rYm`)
  for Urdu, model `eleven_multilingual_v2`. Each phrase clip was fed through the existing
  `--vo-dir` exact-timing path (one clip per phrase, same mechanism built for a user-supplied
  recording), so sync is exact with no ASR needed. Four cuts rendered 2026-12-15: EN 9x16/16x9
  at 56.47s, UR 9x16/16x9 at 63.80s. The "assets weak" worry from this topic's `scripted`
  stage didn't bite — the 17 Commons images already fetched covered all 11 phrases fine, so
  Openverse wasn't needed for this one (still worth building — see Known issues). 17
  photographers/sources credited in `runs/khyber-pass/CREDITS.txt`, all PD/CC0/CC BY/CC BY-SA.
  Not yet posted.

- **Faisal Mosque, Islamabad** — `rendered`, made elsewhere (see Made elsewhere below), all
  four cuts delivered 2026-12-15: EN 9x16, EN 16x9, UR 9x16, UR 16x9, all 49.57s. Same visual
  style as this pipeline (torn-paper, on-screen "Photo: X / CC BY-SA Y.0" credits) — the
  architect risk flagged below played out exactly as expected, and the name was cut rather
  than illustrated. 12 photographers credited on screen across the video (Hamza440, Obaid747,
  Rahilrou, Ibnazhar, Mhtoori, Ali Mujtaba, Usman.pg, Sa'ad Mohamed, Shehroz Kaleem, Umair,
  ZeeK2332, all CC BY-SA; one Public Domain portrait of King Faisal, unknown author). No
  separate end-credits card in these cuts — attribution is per-photo, in-frame only.

- **Mohenjo-daro** — `rendered`, made elsewhere (see Made elsewhere below), all four cuts
  delivered 2026-12-15: EN 9x16 (49.63s), EN 16x9 (49.63s), UR 9x16 (50.60s), UR 16x9
  (50.60s). Same visual style and credit convention as Faisal Mosque. Covers straight
  streets/brick houses, the Great Bath, the Priest-King sculpture, the Unicorn Seal, R. D.
  Banerji's 1922 excavation under the later Buddhist stupa, and closes on the Indus script
  still being undeciphered — the story this topic was proposed for (see below) came through
  intact. 9 photographers credited on screen (SpeakingArch, James Glazier, Hardnfast, Saqib
  Qayyum, Zieglar175, Smn121, Mamoon Mengal, PHGCOM, all CC BY-SA) plus 3 CC0/PD sources
  (Cleveland Museum of Art, The Met, a public-domain c.1926 portrait of R. D. Banerji). No
  separate end-credits card, same as Faisal Mosque — attribution is per-photo, in-frame only.
  None of the watch-fors from the proposal (Bollywood-film search noise, Dancing Girl statue
  location) show up in this cut.

## Written, not started

- **Androon Lahore (Walled City of Lahore)** — prompt written in chat. Coverage is uneven
  across the thirteen gates; Wazir Khan Mosque and the Shahi Hammam are well documented
  thanks to the Aga Khan restoration, several gates are not. Rule in the prompt: cut a gate
  from the script rather than illustrate it generically.

## Made elsewhere

- **ElevenLabs videos** — made in a separate chat/session, with ElevenLabs-generated audio,
  using (or closely matching) this same render pipeline. Faisal Mosque and Mohenjo-daro (see
  above) are the two of these delivered so far. Files aren't committed to this repo (delivered
  straight to the user as uploads) — if more of these exist, bring them over the same way so
  they can be logged here.

## Known issues (apply to every topic, not one)

- **Wikimedia Commons alone is too thin for a single-site topic.** The Grand Trunk Road
  video was illustrated almost entirely from India for lack of material elsewhere; Khyber
  Pass has gone through five asset-fetch attempts and still only turned up ~17 usable images
  for 11 phrases. Adding **Openverse** as a second source (Flickr CC, Smithsonian, NYPL,
  museum collections, one API, licence metadata included, different host so a Wikimedia
  throttle isn't fatal) would likely fix both. Not yet built — afternoon-sized task in
  `collage/src/assets.mjs`.
- **A topic's own name can poison its image search.** Country-coverage search generates
  `"<country> <topic noun>"`, and an ambiguous noun ("pass", "gate") returns nonsense (a
  licence plate for "United Kingdom pass"). Fixed in `collage/src/assets.mjs` — ambiguous
  nouns are rejected and country coverage only switches on when the script names several
  countries in one phrase. Worth remembering when picking a topic title: a name that is also
  an everyday English word will need extra exclude terms.
