# P7C: Musicians and carolers you can see

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Fable. **Branch**: `cycle/p7c-musicians` from the integration branch after P7.0. **Wave**: one, alongside P7A, P7B and P7D to P7F.

## Goal

M1's town musicians are heard and never seen, and each place has one 30 s tune that repeats every gap. When this track is done, the lute player stands at the market stalls, a recorder player sits on the green, a shepherd pipes in the fields and the miller whistles at the mill door. Each plays where and when their tune is heard, and walking up to one brings their music forward. Each place has three tunes. On winter evenings a small band of carolers goes door to door with lanterns, humming, and households come to the door to listen.

## What exists

- **The musicians' audio** (`audio/musicians.ts`): six places (market 9 to 16, green 10 to 17, fields 6 to 11, windmill 8 to 17 while it works, tavern 17 to 23 indoor, cottage 18 to 22 in autumn and winter, indoor), found through `MUSIC_PLACES` (`audio/scene.ts`: market square, stalls and trading post; the well and the `village-green` pattern site; the farmstead; the tavern; the windmill; any home). They play only in the soundtrack's quiet gaps, the strongest place wins, and one loop plays at a time through `LoopVoice`, 4 dB down and low-passed indoors. There is one loop a place (`tracks.data.ts`), Old Age only.
- **Figures**: P6G's residents at a near make inside 10 tiles (`packages/art/src/kits/residents.ts`, `rig.ts`); instrument hand poses (fiddle, accordion, drum: `packages/art/src/materials.ts`, `MOTION.play`), used only by the festival band (`render/festivalDance.ts`, `render/festivalPoses.ts`); pose providers by priority (`render/poseProviders.ts`); lanterns and lamplight (R3F).
- **P7.0**: live music (a positioned music source near the camera makes the soundtrack give way, one at a time), sound spots, the voice budget.

## Direction (the master's)

1. **Who plays, shared.** A pure plan (`planMusicians`) of the Mirror, the hour, the day and the season says, for each outdoor place, whether its musician is out today, who it is (a resident of a fitting household, or a seeded visiting player), where they stand and which of the place's tunes they play. Both seats see the same musician in the same spot.
2. **Seen and heard.** Outdoor musicians are visible: the market's lute player, the green's recorder, the fields' pipe, the miller whistling (no instrument, hands in pockets). Within about 10 tiles their tune is live music (P7.0): the soundtrack gives way and comes back as you leave. In the soundtrack's quiet gaps the strongest musician carries from farther, as today. The tavern and the cottage stay indoor: heard through the walls, a warm window and, if cheap, a silhouette.
3. **Three tunes a place.** Two more loops for each of the six places (twelve takes), each the same instrument and setting as M1's with a different tune and feel; the plan picks one per day.
4. **The carolers.** On winter evenings (18:00 to 21:00, not in storms), four or five villagers with lanterns walk a seeded route of six to ten homes, stopping at each for about half an in-game hour; the household comes to its door. Their hum (two takes: "a small group of villagers humming a gentle carol together, no words") is live music that follows them. The first human voices in the game: warm and unshowy.
5. **Instruments.** A lute, a recorder and a shepherd's pipe in the residents' family, with hand poses; at the far make the silhouette only.

## You own

- `audio/musicians.ts` and its tests
- A musicians layer (`render/layers/musicians.ts`, one registry line) with `planMusicians` (pure) and the carolers' route, their poses (a provider, one registry line)
- Instrument art (`packages/art/src/kits/instruments.ts` or beside the residents, one export line)
- The prompts for twelve loops and the carolers (in the report), shots and the listening log

Not yours: the live-music plumbing (the master's), the soundtrack, the festival band's poses (reuse, don't change), P7D's watchman and moments.

## Tasks

1. **Before**: the market, the green, the fields and a winter street at 10 and 25 tiles, by day and evening; a listening log near each place.
2. The plan, the musicians at the market and on the green, their poses; the twelve prompts: the **direction check** (shots and the plan's test). The master generates the loops.
3. The fields' piper and the miller, the indoor windows, the carolers and their hum; the three tunes by day.
4. Tests: the plan is pure and the same on both seats; musicians only in their hours and places; one tune at a time; the soundtrack gives way near a musician and returns; carolers only on winter evenings and never in a storm; nobody inside a wall or on water.
5. **After**: shots, the listening log (walking up to the busker, a carol passing a door), the numbers.

## Acceptance criteria

- [ ] Four outdoor musicians seen where and when their tunes play, both seats alike; their music comes forward as you approach, never two tunes at once.
- [ ] Three tunes at each of the six places.
- [ ] Carolers on winter evenings, door to door, with their hum.
- [ ] Medium and Low budgets and the still frame hold; audio under 1.5 ms; typecheck, lint, unit tests and the audio e2e spec pass.

## As built (P7C, 2026-12-07)

The spec's paragraph is `docs/spec/17-presentation.md`, As built (P7C); the reports, prompts, logs and numbers are in `docs/build/p7c-report.md`.

- **The plan** (`render/musicians.ts`, pure): one player a place a day at the market, the green, the fields and the windmill for the hours of M1's loops, at the most open of the place's buildings in turn, on open ground beside it; a grown resident by a hash of their id (a farm hand for the pipe, the mill's worker for the whistle, Juniper Reed on the green when she lives here); in on festival days and in wet weather, and off the green and the fields in winter. No visiting player.
- **Seen**: a pose provider (`render/musicianPoses.ts`, priority 15), the rig's play kinds 3 to 5, and a held lute, recorder, shepherd's pipe and pole lantern (`packages/art/src/kits/instruments.ts`, `PropKind`).
- **Heard**: the musicians layer publishes each player as a live music spot (12 tiles); M1's gap musicians read the same plan (`audio/tunes.ts`), so a place is heard from where its player stands and only while they are out; one tune a place a day, by turn.
- **The carolers**: winter, 18:00 to 21:00, four or five villagers on a round of up to ten doors (seven on the grown fixture), lanterns that glow and one pool of light by night, the household on its step; the hum is a live music spot that follows them.
- **Owed by the master's takes**: `old-loop-<place>-2` and `-3` for the six places and `carol-hum-1` and `-2`. Nothing in the code changes when they land: the picker finds them by id.
- **Not done**: a silhouette in the tavern's and the cottage's windows (the windows are lit by the evening's own rules); a seated recorder player (the rig's seat is a bench's height); a listening log on a real morning (the grown fixture wakes to rain).
