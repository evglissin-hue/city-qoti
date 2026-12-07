# P7D: The valley's tune, the town hall's bell, the watchman and music for the moments

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7d-valley-tune` from the integration branch after P7.0. **Wave**: one, alongside P7A to P7C, P7E and P7F.

## Goal

Every valley has its own short tune (`valleyMotif`), but only the composer plays it, in one composed piece in three. Since M1 a hamlet or village plays recordings, so it almost never hears its tune. The town hall has a belfry and a bell that never ring for the time of day, and P5G's wedding, harvest supper, first snow and new baby play under whatever piece is on. When this track is done:

- the town hall's bell chimes the valley's own tune at 08:00, 17:00 and 21:00 and then strikes the hour;
- in a Village a watchman with a lantern walks the night streets and calls that all is well;
- each of P5G's moments has music of its own, played from where it happens.

## What exists

- **The tune** (`audio/motif.ts`: `valleyMotif(seed)`, `adaptMotif`), used only by `audio/composer.ts`. The synth instruments (`audio/synth/instruments.ts`) and cue rendering (`audio/synth/cues.ts`, tuned to the music's key and mode through `keyShift`).
- **The town hall** (`town-hall`, in every standard start): its kit has a belfry with a bell, a clock face lit at night and a weathervane (`packages/art/src/kits/buildings.ts`); P7E makes the hands keep the game's time. The `bell` shot (M1) is a warning bell, struck twice. The `bell-tower` (Village) rings for raids.
- **P5G's moments** (`render/moments.ts`, `render/momentPoses.ts`, `render/layers/moments.ts`; client-side, seeded from the Mirror, `__qoti.moment` to force one). The wedding is a Chronicle `wedding` entry, with a walk and an arch for a day. A new baby is a resident's `bornDay`, with bunting for 3 days and neighbors calling. The harvest supper is autumn day 5, tables up from 16:30 to 24:00, seated from 18:00 to 23:00. The first snow is winter day 2 and after, with the children out from 07:30 to 11:30 on day 2.
- **P7.0**: live music (a positioned source makes the soundtrack give way), sound spots, the `moment` track kind, the duck stack.

## Direction (the master's)

1. **The town hall's chime.** At 08:00 (work), 17:00 (the evening round) and 21:00 (bedtime) the bell chimes the valley's motif (its first four to eight notes, synthesized bells in the music's key and mode, from `adaptMotif`), then strikes the hour (a recorded strike, round and softer than the warning bell; one stroke per hour, capped at a few). It is positioned at the town hall and heard valley-wide but soft at a distance, as live music: the soundtrack gives way for its few seconds. It never sounds during the festival band, a raid or a storm's thunder. A valley's tune now greets you three times a day. Once the clockmaker's story is finished (P7H; read it from the mirror's story views, and test it with a finished `clockmaker` view made in the test, since the arc's row appears only with P7H's content), the chime plays the whole motif instead of its opening.
2. **The watchman** (Village rank). From 22:00 to 04:00 a watchman with a lantern walks a seeded round of the main streets (both seats alike) and now and then calls the hour: "Ten o'clock, and all's well", with a few warm variants ("...and all's mostly well" on a rainy night). He is heard only near the camera and is quiet in storms. His voice is a recorded spoken line; the master picks Text to Speech with a designed voice (an older villager, unhurried, outdoors) or Sound Effects.
3. **Music for the moments**, four pieces of 30 to 40 s by the M1 band (the anchor as reference), played as live music from the moment's place when the camera is within hearing:
   - the wedding air, from the walk's start at the arch;
   - the harvest supper's table song, once per approach while folk are seated, at most once a minute;
   - a lullaby at a new baby's house on its first evening (19:00 to 21:00), muffled indoors;
   - the first snow's piece, a light harp miniature, played as the soundtrack's first piece on that morning (a dated piece; ask the master for the director's line).
4. **The moments' sounds**, as spots: a cheer and a hand bell as the wedding couple walks out, the supper's cutlery, laughter and a toast, a knock and a murmur when neighbors call on a new baby, snowball thuds and laughter on the first snow morning.

## You own

- A new `audio/bells.ts` (the chime and strike, its schedule and tests)
- The watchman: a small layer and pose (`render/layers/watchman.ts`, registry lines), his route plan (pure) and his calls
- The moments' spots and music in `render/moments.ts` and `render/layers/moments.ts`
- The prompts and lines (in the report), the listening log

Not yours: the clock hands and weathervane (P7E), the live-music plumbing and the director (the master's), P7A's doings and children's games, the proclamation (P7B calls your bell through a function you export).

## Tasks

1. **Before**: a listening log of a village day from 07:00 to 22:00, a wedding, a supper and the first snow.
2. The chime from the motif (no credits, synthesized) and the strike's prompt; the four pieces' prompts and the watchman's lines: the **direction check**.
3. The bell schedule; the moments' music and sounds; the watchman's walk and calls.
4. Tests: the chime plays the valley's own motif in the music's key (two seeds, two tunes); it never sounds during the band, a raid or thunder; the watchman is out only in a Village at night, never in a storm, and the same on both seats; each moment's music plays once per approach and gives way properly; no two tunes at once over a simulated day.
5. **After**: the log, and a short clip list (times in the log) for the owner's ears.

## Acceptance criteria

- [ ] The town hall chimes the valley's own tune three times a day and strikes the hour; two valleys sound different.
- [ ] A Village's watchman walks and calls at night, alike on both seats.
- [ ] Each of the four moments plays its own music from where it happens; the soundtrack gives way and comes back.
- [ ] Audio under 1.5 ms; typecheck, lint, unit tests and the audio e2e spec pass.

## As built (2026-12-07)

- **The chime**: `audio/bells.ts` (the schedule, the notes, the spot; pure and tested) and `audio/bellSynth.ts` (the render, one `import` line in `audio/engine.ts`). The motif's opening (to beat 8) or, after the clockmaker's story, all of it, on tuned church bells two octaves above the music's tonic at 84 bpm, then the hour struck in full (8, 5, 9; `STRIKE_CAP` is one constant if the master wants it capped) on the recorded `bell-strike`, a synthesized big bell until it lands. Live music from the hall, heard valley-wide (from 30 tiles off beyond that), never during the festival, a raid or a storm day. `ringChime(full)` for P7B; `__qoti.audio.chime(full)` to hear it.
- **The watchman**: `render/watchman.ts` (who, when, his round over the roads, his calls) and `render/layers/watchman.ts` (his figure, lantern light, and the `bells` and `watchman` spot providers). Village and up, 22:00 to 04:00, not in a storm; placed by the game tick, so alike on both seats.
- **The moments**: `momentSpots` in `render/moments.ts`, published by `render/layers/moments.ts` as the `moments` provider. The first snow's piece is a dated soundtrack piece (`Track.day`, `MusicContext.day`, `chooseRecordedPiece` picks it first on winter day 2's morning).
- **Waiting on the master**: the takes (the report lists them; `moment-first-snow` as a winter day 2 morning `piece`). The synth seed is fixed on the integration branch. Until the takes land the moments, the watchman's calls and their sounds are silent (the mixer skips a sound it cannot load) and the strike is synthesized.
- Tests: `audio/bells.test.ts`, `render/watchman.test.ts`, `render/momentSounds.test.ts` (once per approach, the soundtrack given back, no two tunes over a simulated day with the bell at 1x and 3x).
