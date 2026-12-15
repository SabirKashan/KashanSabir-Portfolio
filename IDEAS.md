# Ideas

Backlog of topics for Muraqqa. Status markers: `candidate` → `scripted` → `assets` →
`rendered`. Add a line whenever a topic comes up; nothing here commits to making it.

## In progress

- **Khyber Pass** — `scripted`, assets weak. Commons is thin on this specific site; good
  material exists but is catalogued in Dutch/German ("Gezicht op de Khyberpas"), which
  English search terms miss. Script and fact-check are done and approved
  (`runs/khyber-pass/01-script.md`). Next: try Dutch/German terms, or add Openverse as a
  second image source first — see Known issues below.

## Written, not started

- **Faisal Mosque, Islamabad** — prompt written in chat. Should be the best-looking video
  yet: single site, well photographed, genuine variety of angle available (exterior,
  interior, courtyard, aerial, night). Risk: Vedat Dalokay (the architect) likely has no
  free-licensed portrait — cut the name if so, per the script's own rule.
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

- **ElevenLabs videos** — made in a separate chat with ElevenLabs-generated audio. Not in
  this repo or container. **To do:** bring the files or details over (topic, what's in them,
  whether they fit the Muraqqa style) so they can be logged here and, if appropriate, folded
  into the renders/ history.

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
