# P7: A voice for the valley, and a fuller Village

**Iteration**: P7 (after P5 and P6, before I4). **Shape**: the master (session `session_01PQ4wXdQrDyNHvpAsAXASP2`, which holds the ElevenLabs connector) runs P7.0, then ten track sessions in two waves. **Integration branch**: `claude/determined-wozniak-rqd08o` (standing in for `cycle/p7-voice-and-village`), started from P5 and P6's branch (`claude/quirky-ramanujan-j4u3ow` at `e646ec88`); each track pushes its own `cycle/p7x-*` branch, started from it after P7.0. P5 and P6 ([evglissin-hue/city-qoti#82](https://github.com/evglissin-hue/city-qoti/pull/82)) merge into `main` before P7's pull request does.

## The owner's words (2026-12-06)

After the M1 soundtrack merged: "check out music work via elevenlabs that was recently done, summarise current state and next steps. i now have more elevenlabs tokens". Then: "we can also plan thigs music work alongside next round of work. i still want to keep focusing on quality & richness of overall game, aesthetics & gameplay. pls list ideas and also ask a fable subagent for ideas".

From the master's and Fable's merged list of 27, the owner took:

- **Sound and music**: sounds for everything P5 and P6 added (1), street-level sound (2), a title theme (4), short fanfares (5), music for the moments (6), each valley's own tune back (7), more tunes for the town musicians (8), bells for the day and a watchman (9), winter carolers (10).
- **Looks**: the rank-up happens in the town (11), musicians you can see (12), birds of the season (13), things the wind plays with (14), winter up close (15), a night sky worth staying up for (16).
- **Gameplay**: more wishes, "y, let's rotate them as well pls" (18), two more story arcs that need both players (19), Village projects (20), the County Show (21), following a villager through the evening (23).

"Not yet": each festival its own music (3). Declined: smoothness on the laptops (17), sketch what you see (22), good night valley (24), ribbon cuttings (25), postcards (26), visitors and anniversaries (27).

## Where the music stands

- M1, the Old Age soundtrack ([evglissin-hue/city-qoti#81](https://github.com/evglissin-hue/city-qoti/pull/81), `cycle-m1-old-age-music.md`), is merged and live: 16 pieces, 2 festival sets, 6 town loops, 14 beds and 10 shots, 25.0 MB of music and 3.8 MB of sounds. The owner's in-game listen (a day and a festival) is its one open item.
- The ElevenLabs connector in this session reads a Starter plan with 0 of 40,000 credits used, resetting on 6 Jan 2027 16:38 UTC. It lists no flows and is refused M1's flow (`fRGpAwbI9aKgyCCPiyya`), so it is not the account M1 used (P5's brief: the owner "is reworking the music separately, from another account"). M1's anchor (`old-afternoon-bright`), the audio reference that keeps the band one band, has to be attached to a new flow from the shipped file (`/audio/music/old/old-afternoon-bright.m4a` on the live site).
- P7.0 (2026-12-07): the flow "City Qoti: P7" (`1QriqeVfjgqvkEpxXRzc`) is made on that account, with M1's anchor on it as a reference node (`gzLpEWn57iGmQUvYWWk9`, asset `3dAKggWNWmcqQNZgkeTv`, the shipped 1,303,176 bytes). No credits spent yet.
- M1's measured rates: music (`eleven_music_v2_5`, 3 to 600 s) 15 credits a second asked; Sound Effects v3 (0.5 to 30 s, can loop) 100 a 30 s loop, about 10 a short shot. Starter's music terms (as M1 recorded them, 9 Oct 2026): an Indie Game made by an individual, no attribution, downloads capped at about 30 min of music a month.

## The tracks

| Track | What | Ideas | Model | Branch | Brief | Wave |
|---|---|---|---|---|---|---|
| P7.0 | The master's contracts: sound spots and live music in the engine, stingers, a duck stack, the new track kinds and their gates; the sim's types and save version 10; the first takes | | Opus (master) | integration branch | this brief | first |
| P7A | Sounds for the world, and the street | 1, 2 | Opus | `cycle/p7a-world-sounds` | `cycle-p7a-world-sounds.md` | one |
| P7B | The big moments: the proclamation in the town, the title theme, the fanfares | 4, 5, 11 | Opus | `cycle/p7b-big-moments` | `cycle-p7b-big-moments.md` | one |
| P7C | Musicians and carolers you can see | 8, 10, 12 | Fable | `cycle/p7c-musicians` | `cycle-p7c-musicians.md` | one |
| P7D | The valley's tune, the town hall's bell, the watchman and music for the moments | 6, 7, 9 | Opus | `cycle/p7d-valley-tune` | `cycle-p7d-valley-tune.md` | one |
| P7E | Sky and seasons: birds, wind toys, winter up close, the night sky | 13 to 16 | Fable | `cycle/p7e-sky-seasons` | `cycle-p7e-sky-seasons.md` | one |
| P7F | Walk with a villager through the evening | 23 | Opus | `cycle/p7f-evening-walk` | `cycle-p7f-evening-walk.md` | one |
| P7G | Wishes, more and rotating | 18 | Fable | `cycle/p7g-wishes` | `cycle-p7g-wishes.md` | two |
| P7H | Two story arcs for both lanes | 19 | Fable | `cycle/p7h-stories` | `cycle-p7h-stories.md` | two |
| P7I | Village projects | 20 | Opus | `cycle/p7i-projects` | `cycle-p7i-projects.md` | two |
| P7J | The County Show | 21 | Opus | `cycle/p7j-county-show` | `cycle-p7j-county-show.md` | two |

Wave one (client only) starts when P7.0's client part is merged; wave two (sim and content) when its sim part is. Eight parallel sessions used up the account's five-hour limit in two hours in P6, so the owner chooses: both waves at once, or wave two when wave one's direction checks are in. **The owner chose both at once** (2026-12-07): all ten start together from the integration branch after P7.0, which carries `main` with P5 and P6 ([evglissin-hue/city-qoti#82](https://github.com/evglissin-hue/city-qoti/pull/82), merged at `03e6e84a`). The sessions: P7A `session_01PQ4wXfLzMUCuz23a8jh2gE`, P7B `session_01PQ4wXb7EWKPwAoJ2tNpfkq`, P7C `session_01PQ4wXc8cskoAsEFshJDit7`, P7D `session_01PQ4wXbSpER7ecJFmNCv9eT`, P7E `session_01PQ4wXffJvYLXx6omeiPYNe`, P7F `session_01PQ4wXfcVWCtybq6EHoKvzH`, P7G `session_01PQ4wXbFboQiJkBAdj47KdE`, P7H `session_01PQ4wXeFK23hXA2AxcmWWSh`, P7I `session_01PQ4wXfUypF7Nwdb4eu6GF8`, P7J `session_01PQ4wXfMA29eXeenmcJid2Z`.

## P7.0: the master's part first

The hard calls stay with the master: contracts, saves, determinism and the engine that several tracks share. Before the waves start, on the integration branch:

**Sound in the engine** (additive to `apps/client/src/audio/api.ts` and `src/render/api.ts`, both contracts):

1. **Sound spots.** A registry (`render/soundSpots.ts`, `registerSoundSpots(id, provider)`) where a layer publishes the sounds of what it draws as `SoundSpot`s (a key, a sound, where it is, how it plays: `loop`, `once` or `every`; and optionally its gain, range, floor, priority, and whether it is live music or indoors), from the same seeded plan both seats share (positions may differ a little where motion runs on the local clock; sound is per seat). The audio side (`audio/spots.ts`) pulls the spots within hearing every mix, plays loops through `LoopVoice` and one-offs positioned (distance, side, the `cueAt` path's levels), by priority inside the voice cap, with a cooldown per key so nothing nags. Ambience, musicians and spots share one voice budget, raised from 8 to 12 if the numbers allow it.
2. **Live music.** A positioned music source (a visible musician, the carolers, a moment's piece, the town hall's chime) near the camera makes the soundtrack give way: the playing piece ducks out over 3 s and comes back over 3 s when the source ends or the camera moves off; in a quiet gap it simply plays, and no new piece starts while it holds. One live source at a time, the loudest heard (it keeps the slot until another is half again as loud); two tunes never play at once (the owner's P4G note). Live sources play on the ambience bus, as M1's musicians do; nothing is live while the festival band plays. M1's town musicians in the quiet gaps keep working as today.
3. **Stingers.** `stinger(id)` plays a recorded fanfare (`charter`, `pattern`, `master`, `season`, `project`, `rosette`) with the music ducked, one at a time (a second waits), and returns the seconds until it ends so a card can open then; the moment's tuned synth cue plays instead when there is no recording, the music is muted or the band is playing.
4. **A duck stack.** Ducking becomes reference counted per reason (letter, rank-up, raid, stinger, live music), replacing the boolean and its `setTimeout` restore (today the rank-up's two ducks can end each other early).
5. **Track kinds.** `TrackKind` gains `spot` (a sound of a visible thing, with its own loudness target, no synth to match), `stinger`, `theme` and `moment`; the library tool (`tools/audio/`) gets their gates: length, loudness to a target per kind, true peak, no clipping, a clean end (music) or seam (loops), the median-frequency band for a spot.
6. **Budgets** (`docs/spec/22-quality.md`): recorded sounds from 5 MB to 12 MB, fetched as they are needed (a spot's file when its kind first comes within hearing), at most 24 shots and 12 beds or spot loops decoded at once; the title theme, stingers and moment pieces under 6 MB, outside an era's 28 MB (raised to 32 MB when the takes landed: the town tunes, the carolers' hums, the barn dance and the first snow's piece add 4.3 MB to the Old Age's 25).

**The sim's contracts for wave two** (additive, one `SAVE_VERSION` bump from 9 to 10 with `migrate10.ts`, a golden fixture and a test):

7. **Wishes** (P7G): `WishTemplate.seasons?` (offered only in those seasons, leaving with the season) and `WishTemplate.rest?` (days a template rests town-wide after it is granted or let go; default one season); the town's wish memory in saved state (per template: last offered, resting until).
8. **Stories** (P7H): no migration. The stories pass gives any content arc without a row its row (step -1, `ensureStoryRows`), so P7H's `clockmaker` and `beekeeper` reach older valleys as soon as their content lands; the arcs' content is P7H's.
9. **Projects** (P7I): `ProjectDef` in content (stages of materials and volunteers, the finished building, unlocks, rank; `content.projects` starts empty, one line each); `state.projects` (the active project, its site, stage, materials in, work days done, and the finished list); commands `project.start`, `project.workDay` and `project.cancel`; events `project.updated` and `project.done`.
10. **The County Show** (P7J): `ShowDef` in content (its season, day and hours, classes with a lane and a `CountWhat` measure, rosette thresholds by rank, the prizes by year; `content.show` is null until P7J sets it); `state.show` (results by year, capped); the event `show.judged`.
11. New `Condition` codes and `CountWhat` members are additive and belong to the track that needs them, each in its own commit.

**The music, first takes**: attach the anchor to a new flow, "City Qoti: P7", on the owner's account; generate the stingers and the title theme first (P7B needs them), then each track's list as its direction check freezes it. Before the band plays anything new, the owner listens to M1 in the game; a "no" to the band's sound changes the anchor first.

### As built (P7.0, 2026-12-07)

On the integration branch, built by three executors in worktrees (the engine, the library tool, the sim) and reviewed by the master:

- **The engine** (`audio/duck.ts`, `spots.ts`, `stingers.ts`; `render/soundSpots.ts`), as items 1 to 4 say, with these calls the briefs did not make:
  - a live tune fades in and out over 1.5 s while the soundtrack goes out over about 3 s, so a handover is a short crossfade, not a gap;
  - under a live tune the soundtrack's quiet gap is kept at least 4 s ahead, so no piece and no town musician starts while it plays or just after;
  - a `once` spot plays on coming within hearing and re-arms only when it leaves and comes back after its gap (`every`, default 60 s): once per approach, as P7D's supper asks;
  - live music plays through a gain of its own that follows every duck reason but `live` (`DuckStack.liveTarget`): a stinger, a letter or a raid lowers a nearby tune as it lowers the soundtrack, so two tunes are never both up;
  - a stinger's recording waits its turn in a queue and holds the `stinger` duck for its length and 0.5 s; `stinger(id)` returns the seconds until it ends, 0 when the cue played instead;
  - the spot player has its own loop loader (up to 12 decoded) and a moment loader (`RecordedLoader`, 3 decoded); the shots stay decoded for the session, as in M1, and spot one-offs are let go beyond 24.
- **The library tool** (`tools/audio/`): the four kinds' lengths, loudness targets (a looping spot -26 LUFS, a one-off spot -16 LUFS over its loudest 400 ms, stingers, the theme and moment pieces -17.7 LUFS as the everyday pieces), a spot's head within 1 s, a one-off's 40 dB fall, a loop's seam within 6 dB, the median-frequency band, and the 12 MB and 6 MB budgets; the manifest carries `stinger` and `loop`.
- **The sim** (`contracts/community.ts`, `state/community.ts`, `state/migrate10.ts`, `view/community.ts`): `SAVE_VERSION` 10, a frozen migration that adds empty `wishMemory`, `projects` and `show`, the golden version 9 save `test/golden/v9-ember-day84.json` (ember, 84 days, a Village), `ensureStoryRows` at the stories pass, the views in the snapshot and the Mirror's `project`, `projectsDone` and `show` signals. `project.*` commands have no handlers yet (P7I's): the registry rejects them as unknown.
- **Checks** (2026-12-07, in the container): typecheck, lint and the build pass; `npm test` 534 files, 5,043 tests passed and 3 skipped, its one failure (the new project commands had no sender) fixed and rerun; the audio and old-valley e2e specs pass (5 of 5); `npm run bench`: all sim and worldgen budgets met (P6's PR found the container noisy on them, so CI's bench still decides at the round's PR). In this container Playwright wants Chromium 1248 and 1243 is installed: run e2e with `QOTI_CHROMIUM=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`.

## Common rules for every track

- **Start** from the integration branch after P7.0, branch `cycle/p7x-*`, push only that branch. Read `CLAUDE.md`, this brief and your track brief first.
- **Sound is allowed this round**, inside your brief's paths. The engine (`audio/engine.ts`, `audio/director.ts`, `audio/music.ts`, `audio/spots.ts`) is the master's; use P7.0's APIs, and ask for a line you need there.
- **The master generates every take** on the owner's ElevenLabs account; never call ElevenLabs yourself. Your report lists each sound or piece you need: an id, what it stands for, the prompt (M1's lessons: the source first and close, the setting as a light touch, no wind or distance words outside a wind sound; music instrumental, ending on a clean final chord that rings out, no fade-out), its length, loop or not, and for a sound the frequency band it should sit in. The master generates, gates (`npm run audio:tracks -- <downloads> --check`), commits the files to the integration branch and tells you; merge it in. A take that fails its gates is taken again by the master.
- **Looks are shared**: what both players see derives from the shared Mirror through seeded hashes (`hash2` in `render/coords.ts`), never `Math.random` or the local clock (the local clock only for smooth motion). No sim change unless your brief says so; determinism, contract and save rules in `CLAUDE.md` hold.
- **Budgets** (P6's): on Medium up to 15% more than today at the same camera, inside 300 draws and 3 M triangles; **Low within 10% of today's** at the opening camera; **at rest the still frame holds** (a moving layer stays small and asks for no frames it does not need). Audio: under 1.5 ms of main thread an update, inside the voice budget and P7.0's file budgets. Sim: the tick, the hourly passes and the growth night inside `22-quality.md`'s budgets (several are close: the growth night, the place pass, gaps and supplies together).
- **Shots and listening**: render tracks take 1366 x 768 JPEG shots, before and after from the same cameras (day, golden hour, night, and the seasons that matter) into `docs/build/screenshots/p7x-*`; sound tracks add a listening log (`__qoti.audio.playing()` over the situations the brief names, with the game clock) to the report. `?debug` tools: `__qoti.look`, `__qoti.setHour`, `__qoti.moment`, `?season=winter&day=3`, `?fixture=grown`, `__qoti.stats()`, `__qoti.layerTriangles()`. Audio runs under automation only with `?audio` in the URL.
- **Reports by file**: append each report (the direction check, then done; newest last) to `docs/build/p7x-report.md` on your branch, commit and push it, and carry on. The master reads the branches every 30 to 60 minutes and answers by message.
- **Lean on tokens**: render only the shots the report needs, prototype before going broad, stop when the brief is done.
- **Checks** before you report done: typecheck, lint, unit tests and the build pass; the end-to-end specs that touch your area pass (run them alone with free `QOTI_CLIENT_PORT` and `QOTI_RELAY_PORT`, dev servers stopped); sim tracks run the playability audit (`npm run audit -w @qoti/bench`) and the bench.
- **Docs**: a `CHANGELOG.md` line, an As built paragraph in the spec your brief names, and an As built section at the end of your brief.
- **Writing**: no em dashes anywhere; US spelling; in-game text warm, dry and witty, never babyish. Letters, wishes and the judge's notes are read in place by the master before merge.

## Who owns what

- **The master**: `audio/engine.ts`, `director.ts`, `music.ts`, `recorded.ts`, `spots.ts`, `audio/api.ts`, `render/api.ts`, `render/soundSpots.ts`, `tools/audio/**`, `apps/client/public/audio/**`, the sim's contracts and `state/**`, `22-quality.md`.
- **P7A**: `audio/scene.ts`, `audio/ambience.ts`, `audio/synth/ambience.ts`, footsteps, and the spot lines in `render/layers/pets.ts`, `animals.ts`, `wildlife.ts`, `critters.ts`, `render/doingPoses.ts` and the carts.
- **P7B**: `ui/panels/RankUp.tsx`, a proclamation pose provider and bunting, the title's music (`app/title/*`, a title path in `audio/install.ts`), the stinger calls across the UI.
- **P7C**: `audio/musicians.ts`, a musicians layer and plan, instrument art, the carolers.
- **P7D**: a new `audio/bells.ts` (the chime), the watchman, the spots in `render/moments.ts` and `render/layers/moments.ts` (both the moments' sounds and their music).
- **P7E**: a birds layer, `render/layers/sky.ts`, kites, the town hall kit's clock hands and weathervane and the windmill's sails, icicles and frost.
- **P7F**: `input/camera.ts` (a walk mode, additive), the follow step in `render/renderer.ts`, `ui/panels/ResidentInspector.tsx`.
- **P7G**: `content/src/wishes.ts`, `systems/hearth/wishes/**`. **P7H**: `content/src/clockmaker.ts` and `beekeeper.ts` (new files; two lines at the end of the `stories` list), the characters. **P7I**: `systems/projects/**`, `commands/projects.ts`, `content/src/projects.ts`, its layer and panel. **P7J**: `systems/show/**`, `content/src/show.ts`, the judge, the results card.
- **Shared files** (registries, `content/src/index.ts`, `CHANGELOG.md`, `docs/spec/*` As built paragraphs, `app/debug.ts`): one line or paragraph each; the master resolves at merge. The board is the master's.

## The music and sound plan (credits)

| Who | What | Model | Credits (estimate) | Music downloads |
|---|---|---|---|---|
| P7A | about 30 sounds: farm animals, dogs, children, doings, wildlife, ducks and swans, footsteps by surface, cart wheels and hooves, a door latch | Sound Effects v3 | 2,500 to 3,000 | none |
| P7B | the title theme (about 90 s) and six stingers (6 to 12 s), the anchor as reference | Music v2.5 | about 2,200 | about 2.5 min |
| P7C | two more loops for each of the six musicians' places, two takes of the carolers' hum | Sound Effects v3 | about 1,400 | none |
| P7D | four moment pieces (30 to 40 s), the bell's hour strike, the watchman's calls | Music v2.5 and Sound Effects v3 | about 2,300 | about 2.3 min |
| P7E | the stork's bill clatter, swallows, geese, rooks | Sound Effects v3 | about 300 | none |
| The master | retakes, and anything the owner flags in M1's listen | both | 3,000 to 5,000 | 2 to 4 min |
| **Total** | | | **about 12,000 to 14,000 of 40,000** | **about 7 to 9 of 30 min** |

That leaves room for "each festival its own music" (about 7,800 credits and 9 min) when the owner says yes, or the Age of Steam's anchor. Whether sound effects count against the music download cap is not known; the master checks the account after the first batch.

## The master's part, after the waves

Review each direction check and each finished track with taste and the owner's notes in mind; merge into the integration branch; run the full checks (typecheck, lint, unit, build, bench, the playability audit, end to end, the perf table against P6); then:

- **The dead-end hunt**: every wish can be met in a reachable town and none sits open past its season; every project can finish from where it starts, and cancelling one gives its materials back; the show judges every year of the audit and a decent village earns at least one rosette; both new arcs can be finished; no sound or piece plays with nothing to see; no two tunes at once in a simulated day at 1x and 3x, festival days included.
- **The player's chair**: the title and a new hamlet's first hour; the Village Charter's day in the town (solo and together); a wedding, the harvest supper and the first snow with their music; a winter evening with the carolers and the watchman; the street at dusk walking with a villager; a work day on a project and its finish; a County Show; the wishes over a year; a rainy day, a storm and a letter's duck. Read every new line of text in place.
- One or two rounds of fixes, then one pull request into `main`, merged on the owner's word.

### Merge notes (kept as the tracks report)

- **Stingers**: P7I's `projectsHook` and P7J's `showHook` play `project` and `rosette` themselves, since each card waits on its own stinger's seconds (as P7B's Charter card waits on `charter`). P7B's `stingersFor` drops those two, both waits go through P7B's `cardWait`, and P7J plays `rosette` only from third place (`ROSETTE_FROM`).
- **Shared files**:
  - `audio/engine.ts`: P7C's `musicians` in `playing()`, P7D's `bellSynth` import and `day` in `MusicContext`.
  - `render/layers/agents.ts`: P7A and P7H.
  - The bench's advisors and their order test: P7G's Hearth, P7H's story advisor, P7I's projects advisor.
  - `tools/bench/src/audit.ts`: P7G and P7H.
  - `conditions/code.ts`: P7G and P7H.
  - The counts in `validate.test.ts`.
  - The additive contracts: P7G's `WishTemplate.gone` and `TownStats.digestGone`; P7H's `StoryStep.parts`, `StoryView.parts` and `story.updated`; P7I's `volunteerIds`, `losing` and `hands`.
  - Record `test/golden/r1-year.json` once, after all of them.
- **Text conflicts** (a dry run between every pair of branches, 11:30):
  - `CHANGELOG.md` on every branch.
  - `docs/spec/17-presentation.md`: P7A, P7C, P7D.
  - `r1-year.json`: P7G to P7J; recorded once.
  - `render/poseProviders.ts`: P7B, P7C, P7I, P7J.
  - `app/session.ts`: P7B, P7I, P7J.
  - `app/debug.ts`: P7B, P7C.
  - `render/layers/index.ts`: P7B, P7I.
  - `render/doingPoses.ts`: P7A, P7E.
  - `kits/residents.ts`: P7C, P7I.
  - `systems/index.ts`: P7I, P7J.
  - `validate.test.ts`: P7H, P7J.
  - `audit.ts`: P7G, P7H.
  - `audio/engine.ts` and `render/layers/agents.ts` merge clean. Merge wave one in order (A to F), then wave two (G to J).
- **On the joined branch**: trace `treats-unsold` in hazel's Village run (P7G saw it at the Market Square, and P7H widened the tavern's explained entry to the year run). Run the bench without the round's other sessions on the machine. Put P7F's lane frames (0 to 23% more draws than following, single samples) in the perf table; if they are over, drop `STREET_DETAIL_CUT` a step while walking. Look for stored version 10 saves without `digestGone`.
- **At the player's chair**: P7C's far-busker log on a fine morning; P7I's great barn and its finish card after a real stinger; P7F's offer at the door after 4 s.

## Out of scope

- Each festival its own music ("not yet"), the Age of Steam set and the era fanfares (I4), the Bright Age (I5).
- Smoothness on the laptops, sketching wildlife into the Field Guide, a shared good night, ribbon cuttings, postcards, visitors and anniversaries (the owner declined them on 2026-12-06).
- New goods for the Ledger to wire (the redesign's rule; I4's goods come by trade or one building each).
