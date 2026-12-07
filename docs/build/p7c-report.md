# P7C report: musicians and carolers you can see

Branch `cycle/p7c-musicians`. Newest last.

## 1. Direction check (2026-12-07)

### Before

- Shots, grown fixture, 1366 x 768, Medium: `docs/build/screenshots/p7c-before-{market,green,fields,street}-{day,evening}-{10,25}.jpg` (16; the street is winter). `apps/client/e2e/p7c-shots.mjs` takes the same cameras for the after set and, with `QOTI_LISTEN=1`, the listening log.
- Listening log, before (`?audio`, the fixture's own clock, 7 s at each camera): at every one of the 16 cameras `live: null`, `spots: []`, ambience `crickets wind night-air`, the soundtrack `old-night-bright` or in a gap; cost 0.2 to 1.2 ms. The grown fixture sits at 23:00 of day 2, and the pinned hour (`__qoti.setHour`) moves the light only, so no musician's hours are open there: the after log pins the musicians' hour too and also runs the clock into a real morning.
- Found while reading in: `playing()` does not list M1's gap musicians (the `loopVoices`), so a log cannot show the busker carrying in a quiet gap. **Ask 1** below.

### What is built

1. **The plan** (`render/musicians.ts`, pure, 12 tests in `render/musicians.test.ts`). `planMusicians(reads, tick, revision)` from the Mirror's buildings, residents, patterns, weather, festival and the tick:
   - one player a place a day at the market (lute), the green (recorder), the fields (shepherd's pipe) and the windmill (whistling, hands in pockets), out for the hours of M1's loops (a test holds the plan's hours equal to the track table's);
   - **where**: of the place's buildings the three with the most open ground take the days in turn (the green's lawn pattern first, a well when the town has none); the spot is open ground off the roads, fields, trees and decor, never the door's front tile, the most open first; the market's player faces the stalls, the others stand with their backs to their place;
   - **who**: a grown resident by a hash of their id, so the town's lute player is the same person day after day; the piper is a farm hand when there is one; the miller is the mill's own worker (no worker, no whistling); the green is **Juniper Reed's** when the story's musician lives here (she plays the recorder with her lute on her back, which is how the first close shot found her). No visiting player: a town with a market has grown residents, so I left the stranger out; say if you want one.
   - **out today**: not on a festival day (the band has it), not in rain, snow or a storm (the miller keeps his door in anything but a storm), and nobody on the green or in the fields in winter;
   - **the tune**: each place has a turn that steps by one a day (`audio/tunes.ts`, `turnOf`), so three tunes play three days running and the places are out of step. Works with one tune a place today and with three when the takes land, with no code change.
2. **Seen**: a pose provider (`render/musicianPoses.ts`, priority 15: under a wedding, over a doing) stages the resident through P5's registry, indoors or out. Three new play kinds in the rig shader (3 lute, 4 pipe, 5 whistling) and four props in the residents' family (`packages/art/src/kits/instruments.ts`: lute, recorder, shepherd's pipe, a caroler's lantern on a pole).
3. **Heard**: the musicians layer (`render/layers/musicians.ts`) publishes each player out now as a P7.0 live music spot (loop, range 12 tiles), and hands the same plan to M1's gap musicians (`audio/musicians.ts`, `candidates`): one tune a place (never two of the same place), an outdoor place is heard only while its player is out and from where they stand, the tavern and the cottage as before on the day's turn. 4 new tests there (42 pass).
4. **The carolers** (ahead of task 3, since the plan carries them): winter, 18:00 to 21:00, not in a storm, not on a festival night; four or five grown villagers (a different band each evening) walk a nearest-door round of up to ten homes with someone in, found with the moments' path finder; doors are dropped until each is sung at for at least 0.3 h (seven stops on the grown fixture). Singers stand in an arc before the door with lanterns up, the household (up to three) comes to its step and claps at the end. The hum is one live music spot that follows the group (range 14); by night the lanterns glow and throw one pool of light. Silent until the takes exist.

Shots (`docs/build/screenshots/p7c-check-*`): `market-day-10` (the lute player by the stalls), `market-close`, `green-day-10`, `green-close` (Juniper on the green). Checks: typecheck, lint, and the audio, art and plan tests pass (63 files, 999 tests); the full suite, the e2e spec and the numbers come with the done report.

### The takes I need (all Sound Effects v3, 30 s, loops, as M1's six)

Ids continue M1's (`old-loop-<place>` is tune 1), so the picker finds them by place with nothing to wire. Same `place`, `hours`, `seasons` and `indoor` as the place's first loop. Band: the median frequency each should sit in, from the instrument.

| Id | Stands for | Prompt | Band |
|---|---|---|---|
| `old-loop-market-2` | the lute player, a livelier day | A lone lute player busking in a sunny medieval market square, a brisk, dancing plucked jig, with soft footsteps and distant voices of passers-by. | 250 to 2,500 Hz |
| `old-loop-market-3` | the lute player, a slow air | A lone lute player busking in a sunny medieval market square, a slow, sweet plucked air in a minor key, with soft footsteps and distant voices of passers-by. | 250 to 2,500 Hz |
| `old-loop-green-2` | the recorder, a skipping tune | Someone playing a quick, skipping dance tune on a wooden recorder on a village green, with birdsong around. | 600 to 3,500 Hz |
| `old-loop-green-3` | the recorder, a lullaby | Someone playing a slow, gentle lullaby on a wooden recorder on a village green, with birdsong around. | 600 to 3,500 Hz |
| `old-loop-fields-2` | the shepherd's pipe, a morning call | Someone playing a bright, simple shepherd's tune on a small reed pipe out in the fields at morning, with birdsong around. | 600 to 3,500 Hz |
| `old-loop-fields-3` | the shepherd's pipe, a wandering air | Someone playing a slow, wandering pastoral air on a wooden flute out in the fields, with birdsong around. | 500 to 3,000 Hz |
| `old-loop-windmill-2` | the miller, a jaunty march | A miller whistling a jaunty marching tune while working, over the slow creak and rumble of a wooden windmill. | 800 to 3,500 Hz |
| `old-loop-windmill-3` | the miller, an idle waltz | A miller whistling a slow, idle waltz to himself while working, over the slow creak and rumble of a wooden windmill. | 800 to 3,500 Hz |
| `old-loop-tavern-2` | the tavern's pair, a reel | Inside a cozy, busy village tavern: a fiddle and a lute play a fast, stamping reel over warm chatter, laughter and clinking mugs. | 300 to 3,000 Hz |
| `old-loop-tavern-3` | the tavern's pair, a drinking song | Inside a cozy, busy village tavern: a fiddle and a lute play a swaying, good-humored waltz over warm chatter, laughter and clinking mugs. | 300 to 3,000 Hz |
| `old-loop-cottage-2` | the fireside fiddle, a lullaby | Inside a cottage on a cold evening: a fiddle played softly by the fireside, a hushed lullaby, with the crackle of the hearth. | 300 to 2,500 Hz |
| `old-loop-cottage-3` | the fireside fiddle, an old dance remembered | Inside a cottage on a cold evening: a fiddle played softly by the fireside, an old dance tune played slowly and fondly, with the crackle of the hearth. | 300 to 2,500 Hz |
| `carol-hum-1` | the carolers at a door | A small group of villagers humming a gentle carol together, close and warm, men and women, no words, unaccompanied. | 150 to 900 Hz |
| `carol-hum-2` | the carolers, a second carol | A small group of villagers humming a slow, tender winter carol together in soft harmony, close and warm, no words, unaccompanied. | 150 to 900 Hz |

The fields' first loop was asked for as "a wooden flute" and the figure holds a shepherd's pipe: if take 2's reed pipe sits badly beside it, ask for the flute again and I will leave the art as it is (it reads as either at this size).

### Asks of the master

1. **`playing()`**: one more field, the gap musicians' voices (track id and gain of each `loopVoices` entry), so the listening log can show the busker carrying from afar and the handover to live. One line in `engine.ts`; the log reads `a.musicians` when it is there.
2. **The hum's kind**. The layer plays any track whose id starts with `carol-hum` as a looping live music spot. A `loop` with no `place` suits it (M1's loops carry their own gain to level, and `candidates` ignores a loop without a place); a looping `spot` at -26 LUFS may be too quiet for music that takes the soundtrack's slot. Your call; nothing on my side depends on the kind.
3. **Small edits outside my paths**, for you to wave through or move: `packages/art/src/materials.ts` (the rig's play kinds 3 to 5, additive, in the `play` branch); `packages/art/src/kits/residents.ts` (four `PropKind` members and their dispatch lines, an import); `packages/art/src/index.ts` (one export line); `render/layers/agents.ts` (one line: a staged `lantern` prop raises the arm as an umbrella does, `HOLD_UP`); `render/poseProviders.ts` and `render/layers/index.ts` (a registry line each); `app/debug.ts` (`__qoti.musicians()` and the pinned hour reaching the plan).
4. **A new light file, `audio/tunes.ts`** (no audio, no track data): the day's turn, the picker, and where the plan's players stand, shared by the render plan and `audio/musicians.ts`. The engine's chunk sets the track table into it on load, so the render side never imports `tracks.data.ts`. `candidates` gained an optional fifth argument (the plan); the engine's call is untouched.

### Calls I made that you may want otherwise

- **One player a place kind in the whole valley**, at one building a day, not one at every market and well (the grown fixture has twelve wells). M1 heard a place from every such building; now its tune comes from where the player stands, and a market without the busker today is silent. Both seats agree, and nothing plays with nothing to see.
- **The debug season plans the music** (`?debug&season=winter`), as it dresses the valley, so winter shots have carolers on the fixture's summer clock.
- **Indoor places**: no new art yet. The windows are lit by the existing evening rules; a silhouette is not cheap in the kit material, so unless you want it I will leave the tavern and the cottage heard and not seen.

### Next

The miller on a valley with a mill (the fixture has none: a showcase line), the carolers by full night (glow, pool, the household's step) and their walk up close, the after shots and both listening logs (pinned, and a real morning at 3x), the still frame and the Medium and Low numbers, the audio e2e spec, the docs.

## 2. Done (2026-12-07)

Everything in the brief that does not wait on a take is built. The twelve loops and the two hums are still owed (the table in section 1 stands as it is); nothing in the code changes when they land.

### Since the direction check

- **The spot** is now right beside the place, on its door side, away from other buildings' walls and clear of decor, and of a place's buildings the three with the most open ground take the days in turn. (The first rule stood the lute player in a bush and then behind a roof.) The market's player faces the stalls.
- **The miller** is shot on the showcase's mill (`p7c-after-miller-close.jpg`); the grown fixture has none.
- **The carolers by night**: lanterns on poles with a glow each (one instanced draw, 400 triangles) and one pool on the light map that follows the group in quarter-tile steps (`p7c-after-carolers-close.jpg`, `p7c-after-street-evening-10.jpg`).
- **The round is planned only from 17:00** on a winter day, so a winter's day of building does not find paths on every command.
- `__qoti.musiciansHour(h)` plans the music as at an hour under the same light (for the numbers).

### After

Shots, same cameras as before: `docs/build/screenshots/p7c-after-{market,green,fields,street}-{day,evening}-{10,25}.jpg`, and close crops `p7c-after-{market,green,fields,miller,carolers}-close.jpg`. The players at 10 tiles are small and now and then behind a tree from one side, as any resident is; the close crops show the instruments.

**Listening log, pinned hours** (`QOTI_LISTEN=1 node apps/client/e2e/p7c-shots.mjs`, the camera on the player, 9 s each; the fixture's clock reads day 2 23:00 throughout):

| Camera | Live | Ducks | Spots | Soundtrack |
|---|---|---|---|---|
| market, day, 10 and 25 | `musicians:market` | `live` | `old-loop-market` at 0.97 | `old-night-bright`, held under |
| market, evening | none | none | none | plays |
| green, day, 10 | not yet (the file was still decoding) | none | `old-loop-green` at 0.97 | gap |
| green, day, 25 | `musicians:green` | `live` | `old-loop-green` at 0.97 | held under |
| fields, day, 10 then 25 | none, then `musicians:fields` | then `live` | `old-loop-fields` at 0.97 | gap |
| green and fields, evening | none | none | none | plays or gap |
| street (winter), day and evening | none | none | none (no hum take yet) | plays |

**Walking up to the busker** (the market, pinned 10:30, camera distance 14, 3.8 s a step, the focus this many tiles east of the player):

| Tiles away | Live | Ducks | The tune's level |
|---|---|---|---|
| 30 | none | none | not heard |
| 14 | none | none | not heard |
| 10 | `musicians:market` | `live` | 0.06 |
| 5 | `musicians:market` | `live` | 0.34 |
| 0 | `musicians:market` | `live` | 0.97 |
| 10 (leaving) | `musicians:market` | `live` | 0.06 |
| 14 | none | none | not heard |
| 30 | none | none | not heard |

One tune at a time throughout: the soundtrack (`old-night-bright`) is the playing track under the `live` duck and comes back when the duck lifts. **A carol passing a door** cannot be logged until a hum take exists (the spot is published only for a track the table has; the unit test covers its key, range and that it follows the group). **A real morning** is not logged: the grown fixture starts at 23:00 and wakes to rain on day 3, which keeps every player in (the first approach log caught exactly that, the busker gone at midnight); the gap musician carrying from afar needs Ask 1 to be visible in a log at all.

**Numbers** (`node apps/client/e2e/p7c-perf.mjs`: the most over twenty looks in ten seconds, since the stats swing with the kind of frame last drawn; "none" plans the music as at 03:00 under the same light and doings):

| Preset, camera | Draws with / none | Triangles with / none |
|---|---|---|
| Medium, opening | 225 / 222 | 1,583,350 / 1,581,280 |
| Medium, market at 10 | 209 / 202 | 1,024,980 / 1,089,136 |
| Medium, carolers at 10 | 240 / 239 | 925,152 / 918,947 |
| Low, opening | 134 / 130 | 677,990 / 677,016 |
| Low, market at 10 | 193 / 184 | 694,587 / 692,299 |
| Low, carolers at 10 | 207 / 201 | 413,825 / 409,317 |

A player adds a figure's draws when the sim had them indoors, plus one for the instrument; the carolers add their lanterns, one draw of glows and the households' figures. Medium stays inside 300 draws and 3 M triangles and within 4% of none; Low within 5% in draws and 1% in triangles at the opening camera (the triangle differences either way are residents walking in and out of frame). The still frame: the layer asks for a frame only when a lantern moved or the pool stepped; with a player in view the frame is as moving as any resident makes it. Audio cost read 0.7 to 1.7 ms across the log against 0.2 to 1.2 ms before, on a machine rendering in software at the same time; the two cameras over 1.5 ms were the fields and the winter street by day, the second with nothing of mine playing, so I read it as the machine. The provider itself is a cached plan and a filter.

### Checks

In the container, 2026-12-07:

- `npm run typecheck`, `npm run lint`, `npm run build`: pass.
- `npm test`: 535 files, 5,063 tests; one failure on the first full run, `render/v1contracts.test.ts` (the list of moving layers did not know `musicians`), fixed by adding the line, and that file, the plan's and the audio's rerun green (67 tests). The other 534 files passed (5,059 tests, 3 skipped).
- `audio.spec.ts` end to end, alone on ports 5291 and 8891 with Chromium 1243: 4 of 4 pass.
- New tests: `render/musicians.test.ts` (12: the plan is pure and the same whatever was planned before; one player a place, each a different grown resident, on open ground by their place and never in a wall, on water, a road or a field; only in their hours; in for rain, snow, storms and the festival; the story's musician on the green; a different tune each day and the staged pose; the carolers only on winter evenings and never in a storm, four or five on six to ten doors, nobody in a wall or on water all evening, every household at its own door; the hum silent until its takes exist) and four in `audio/musicians.test.ts` (never two tunes of a place; the turn's tune and a failed file's stand-in; an outdoor place heard only while its player is out, from where they stand; the indoor places on their hours).
- Not run: the bench and the playability audit (no sim change).

### Acceptance

- [x] Four outdoor musicians seen where and when their tunes play, both seats alike; their music comes forward as you approach, never two tunes at once. (The miller only where a mill has a worker.)
- [ ] Three tunes at each of the six places: the picker and the turns are in and tested with three; the twelve takes are the master's.
- [x] Carolers on winter evenings, door to door. Their hum waits on its two takes.
- [x] Medium and Low budgets and the still frame hold; typecheck, lint, unit tests and the audio e2e spec pass. Audio cost: see the note under Numbers.

### Still open, for the master

1. The fourteen takes (section 1's table), and the hum's kind (Ask 2).
2. `playing()` listing the gap musicians (Ask 1), then a log of the busker carrying from afar and of a carol passing a door once the hum exists: `QOTI_LISTEN=1 node apps/client/e2e/p7c-shots.mjs street`.
3. The small edits outside my paths (Ask 3), with two more since: `render/v1contracts.test.ts` (the moving layers' list) and `__qoti.musiciansHour` in `app/debug.ts`.
4. Your call on the three choices in section 1 (one player a place kind in the valley, the debug season planning the music, no indoor silhouette), and on a seated recorder player, which needs a ground-height seat in the rig.

## 3. After the master's answers (2026-12-07)

- **`playing()` lists the gap musicians** (the master's answer 1): one field in `audio/engine.ts`, `musicians: { track, gain }[]`, one entry a `loopVoices` voice, with the level last asked of it (`LoopVoice.level` in `audio/musicians.ts`). One more edit outside my paths, in the master's engine, for the merge. Typecheck, lint on both files and the audio unit tests pass.
- **The far-busker log did not catch one.** Two runs on the grown fixture with the market's player out (pinned 10:30), the focus 16 tiles east, 3 s a step:
  - from load: a gap for the first 6 s (`track: null`, `musicians: []`), then `old-night-bright` for the rest of the run;
  - from the player's feet (live, `old-loop-market` at 0.97, the tune decoded) out to 16 tiles: live ends, a gap of about 6 s (`musicians: []`), then `old-night-bright`.
  Both gaps were shorter than the 8 s a gap musician needs to start (`MIN_QUIET`; after a live tune the engine keeps the gap only 4 s ahead), and the fixture's day turns to rain about 50 s after load, so there was no waiting for the piece to end. What the log does show: nothing plays from afar while a piece plays, and nothing overlaps the live tune's handover. That a player carries in a long enough gap, from where they stand, is held by the unit tests (`audio/musicians.test.ts`, "hears an outdoor musician only while the plan has them out"), not by a log. A log needs a valley on a fine morning at the real clock: yours at the player's chair, or tell me a fixture to use.
- **Waiting on the takes** (`docs/build/p7-takes.md`): the hum as a `loop` with no `place` needs nothing from me. When they land I merge the integration branch and run `QOTI_LISTEN=1 node apps/client/e2e/p7c-shots.mjs street` for the carol log.
