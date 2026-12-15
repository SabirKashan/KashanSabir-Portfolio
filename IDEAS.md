# Ideas

Backlog of topics for Muraqqa. Status markers: `candidate` → `scripted` → `assets` →
`rendered`. Add a line whenever a topic comes up; nothing here commits to making it.

## In progress

- **Khyber Pass** — `scripted`, assets weak. Commons is thin on this specific site; good
  material exists but is catalogued in Dutch/German ("Gezicht op de Khyberpas"), which
  English search terms miss. Script and fact-check are done and approved
  (`runs/khyber-pass/01-script.md`). Next: try Dutch/German terms, or add Openverse as a
  second image source first — see Known issues below.

## Rendered, ready to post

- **Faisal Mosque, Islamabad** — `rendered`, made elsewhere (see Made elsewhere below), all
  four cuts delivered 2026-12-15: EN 9x16, EN 16x9, UR 9x16, UR 16x9, all 49.57s. Same visual
  style as this pipeline (torn-paper, on-screen "Photo: X / CC BY-SA Y.0" credits) — the
  architect risk flagged below played out exactly as expected, and the name was cut rather
  than illustrated. 12 photographers credited on screen across the video (Hamza440, Obaid747,
  Rahilrou, Ibnazhar, Mhtoori, Ali Mujtaba, Usman.pg, Sa'ad Mohamed, Shehroz Kaleem, Umair,
  ZeeK2332, all CC BY-SA; one Public Domain portrait of King Faisal, unknown author). No
  separate end-credits card in these cuts — attribution is per-photo, in-frame only.

## Written, not started

- **Androon Lahore (Walled City of Lahore)** — prompt written in chat. Coverage is uneven
  across the thirteen gates; Wazir Khan Mosque and the Shahi Hammam are well documented
  thanks to the Aga Khan restoration, several gates are not. Rule in the prompt: cut a gate
  from the script rather than illustrate it generically.

## Proposed, not written

- **Mohenjo-daro** — strongest story on the table: 4,500-year-old sanitation, forgotten so
  completely a Buddhist stupa was built on top of it, undeciphered script as the closing
  line. Imagery plentiful and varied (ruins, seals, bronze) — unlike the road/mosque videos,
  this isn't fighting thin source material. Watch for: the 2016 Bollywood film dominating
  search results (needs an exclude list), and the Dancing Girl statue being in New Delhi,
  not Karachi, if that fact comes up.

## Made elsewhere

- **ElevenLabs videos** — made in a separate chat/session, with ElevenLabs-generated audio,
  using (or closely matching) this same render pipeline. Faisal Mosque (see above) is the
  first of these actually delivered. Files aren't committed to this repo (delivered straight
  to the user as uploads) — if more of these exist, bring them over the same way so they can
  be logged here.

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
