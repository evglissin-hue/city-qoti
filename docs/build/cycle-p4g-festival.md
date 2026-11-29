# P4G: The festival, sound and show

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4g-festival` (its own session, started from `claude/quirky-ramanujan-j4u3ow`; push to `cycle/p4g-festival`).
**Runs alongside**: P4A to P4F.

## Goal

The owner, 2026-11-29: "During the festival, the music that plays, specifically during the festival, is really strange, and I think there might be some overlays with other sounds. It's quite strange and underwhelming. Also, I think the festival could be cooler in a way it's implemented. Love it conceptually though." When this track is done, a festival sounds like a village fair (a band playing a bright folk dance, a crowd murmuring under it, nothing else on top) and looks like one: the site strung with bunting and lanterns that light at dusk, a little band playing, folk dancing in a ring in time with the music while others clap, and fireworks with their own soft pops to close.

## What the master's trace found (2026-11-29)

- **Timing.** The festival runs 18:00 to 22:00 (`packages/sim/src/constants.ts:62`, `systems/festivals/index.ts:172-180`); evenings 17:00 to 21:00 run at half speed (`packages/sim/src/speed.ts:41-60`), so a festival lasts about 140 real seconds at 1x, 70 s at 2x, 47 s at 3x. Music and ambience read `festival.live` (`apps/client/src/audio/engine.ts:294, 326`).
- **The overlay is the crowd.** The festival "murmur" (`audio/synth/ambience.ts:485-523`) is ten buzzy synthesized tones at fixed random pitches between 95 and 245 Hz, each wobbling about a semitone at the same 3.6 Hz, on a 12 s loop, forced to full volume (1.0) and centered wherever the camera is (`audio/ambience.ts:146-147`); the preview tool tested it at 0.35 (`tools/audio/preview.ts:107`), so it plays about 9 dB louder than anyone heard it: an out-of-key, warbling, kazoo-like drone in the band's range. The cheer is built the same way, also out of key (`audio/synth/cues.ts:183-215`).
- **The tune.** The festival style is a minor-key "light funk" at 100 to 108 bpm (`audio/director.ts:251-289`, chosen at `:467`; `audio/composer.ts:583-590, 681-694, 766-776`): a vibes, flute or clarinet tune, off-beat guitar stabs, a funk bass, kick, rim and a 16th shaker. A hamlet gets only the tune and off-beat stabs (nothing on the beat, `composer.ts:826-836, 471`). Plucked notes ring at least 0.48 s (`audio/music.ts:138`), so the stabs become overlapping strums and the fast bass blurs; a bass passing note a whole step below the root is wrong on major 7th chords (`composer.ts:690`); the chords are Dorian but the melody (`:260`) and the valley tune (`:297`) natural minor, a semitone clash on the 6th. A piece is 83 to 90 s (36 bars and an ending, `composer.ts:884-891, 1121`), with a random key per piece (`director.ts:476, 480`) and 5 to 15 s gaps.
- **Transitions are cuts.** Once a piece starts fading no more of its notes are scheduled (`music.ts:201-202, 236, 282`): at 18:00 the evening jazz stops mid-phrase; at 22:00 the festival tune is chopped off; a quiet gap pending at 18:00 is not shortened (`director.ts:522-526`), so the band may be silent for much of the festival. A piece still loading at the hour can start and be cut 100 ms later (`music.ts:199, 228-236`).
- **Cues.** Chimes are written in C major and only shifted to the music's root (`engine.ts:52-55, 216`), so they clash with minor music. Fireworks (38 s, 16 rockets, `render/layers/festivalFx.ts:20-21`) and the bonfire make no sound; the 21:00 cheer plays only with both players connected (`audio/cues/index.ts:37`).
- **Samples.** Recorded (VSCO-2 CE, `audio/sampler.zones.ts`): piano, plucked double bass, strings, flute, clarinet, marimba, harp. Everything else is synthesized (`audio/synth/instruments.ts`).
- **The show today**: `render/layers/festival.ts` (191 lines), `render/layers/festivalFx.ts` (fireworks, 300 lines), `packages/art/src/kits/festival.ts` (585 lines); the site is a place (`packages/sim/src/systems/places/build.ts:288-306`); `window.__qoti.fireworks(x, z)` and `__qoti.seasonsShowcase()` show the pieces.

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: Audio (the C5G As built, the combined pass), Seasons and weather visuals
- `docs/spec/14-challenge.md` or wherever festivals are specified (search `festival` in `docs/spec`), only the festival evening
- `docs/build/cycle-05g-audio.md` (As built), `docs/build/cycle-05b-festivals-renown.md` (the festival evening)
- The files named above

## You own

- `apps/client/src/audio/**` (the festival style, the director's festival handling, transitions, the crowd, cues), `tools/audio/**` previews
- `apps/client/src/render/layers/{festival,festivalFx}.ts`, `packages/art/src/kits/festival.ts`, `apps/client/src/render/festivalDance.ts` (a stub on the master's branch: fill it in), their tests
- a few lines in `apps/client/src/render/layers/agents.ts` where a resident at a live festival takes the pose `festivalPose` gives (P4F rebuilds that file's figures and motions in parallel: keep your edit to one call site and its motion switch, clearly marked; the master merges)
- shots `docs/build/screenshots/p4g-*`, audio renders as files in your scratchpad (not committed)

Outside these paths: only small, necessary edits, listed in your report. No sim change: the festival's timing, attendance and scoring stay.

## Direction (the master's)

**Sound.**
1. **Nothing over the band.** The everyday music fades out properly (keep scheduling a fading piece's notes until its fade ends), any pending quiet gap ends when the festival begins, and the festival band starts within two seconds of 18:00 with a short count-in or pickup.
2. **A village dance.** A new festival style replaces the funk: bright and major (Ionian or Mixolydian), alternating a 6/8 jig (about 110 to 120 dotted quarters a minute) and a 2/4 reel or polka (about 110 to 120); a classic AABB tune (8-bar parts, each twice), played through two or three times with small variations, then a written ending (a tag, a held chord, a drum roll) rather than a cut. One key for the whole set, tied to the valley's tune where it fits. Instruments: the lead on the recorded flute (as a whistle) or clarinet, and the strings as a fiddle where they can sound like one (short bows; otherwise a synthesized bowed fiddle that sounds acceptable in the preview, or leave it out); a synthesized accordion or concertina (two detuned reeds, a bellows swell) for chords and a counter-line; a guitar boom-chick with notes that stop when written; the recorded plucked bass on the downbeats; a frame drum (a low thump with a falling pitch and a skin noise) and a tambourine on the off-beats; hand claps in the B parts. A hamlet's band is smaller (a whistle, a guitar, a drum) but always has the beat.
3. **The band's end.** At 22:00 the band finishes the part it is in and plays its ending; then the evening's own music returns after a breath.
4. **The crowd under it.** Replace the pitched drone with an unpitched murmur (band-passed noise in two or three bands with syllable-like amplitude bursts from many voices, no fixed pitch, no shared wobble), an occasional laugh or small cheer, claps on the beat while the dance is on; about 0.3 at the site, fading with the camera's distance from the festival site (to silence beyond about 40 tiles), ducked a few dB while the band plays. The cheer at the start the same way, never pitched.
5. **Fireworks** with sound: a soft launch whistle, a muffled thump and a crackle a beat later, quiet and spaced, from where each rocket bursts (panned and attenuated by distance), never louder than the band; the 21:00 cheer for a solo player too.
6. **Chimes in the music's mode**: the building, achievement and rank-up chimes take the scale of what is playing.
7. **The small fixes found on the way** (the 0.48 s minimum for plucked notes when a note is written short, the bass passing note from the scale, a piece cut 100 ms after it starts) where they touch every style, with tests.

**Show.**
1. **The site dressed.** Bunting strung between poles round the site, fluttering when moving; strings of lanterns that light at dusk (through the light map, as other lamps do); a little stage or cart for the band; per season, a maypole with ribbons (spring), garlands and flowers (summer), sheaves and pumpkins (autumn), a bonfire (winter); reuse and improve what `kits/festival.ts` has.
2. **The dance.** `festivalPose(id, x, z, nowSec, festival)` (in `render/festivalDance.ts`) puts some of the folk at the live site into one or two rings around its middle that step round in time with the band's beat (`festivalBeat()`, set from the audio side; a steady 116 if the sound is off), turning and skipping, with a few couples swinging; children hop; others stand at the edge clapping (`clap`); three folk are the band (`play`, with an instrument prop each). Deterministic from the resident's id and the clock, so both seats see the same dance; it never moves a resident in the sim.
3. **The finale.** At 21:00 the fireworks (`festivalFx.ts`) over the site, with their sound; folk look up.
4. **No forced camera.** The festival's start may offer a "Go to the festival" button in its post or feed line (P4B owns those; coordinate through the master), never moving the camera by itself.

## Tasks

1. **Before**: render the festival audio offline (the composer and synth run in Node: `tools/audio/preview.ts`) to WAV files for a hamlet and a village at 18:00 (evening music to festival), the middle, and 22:00 (the end); measure loudness per layer (music, crowd, cues) with `tools/audio/stats.ts`; shots of a festival evening in the grown village (`?debug&fixture=grown`, advance to a festival day 18:30, or `__qoti.seasonsShowcase()` and `__qoti.fireworks()`), `p4g-before-*`.
2. The sound, step by step, rendering previews after each and checking with the stats that the crowd sits under the band and nothing clashes in key.
3. The show: the site pieces, the dance module, the band, the finale; shots.
4. **After**: the same renders and stats, shots (`p4g-after-*`), and a short note of what each layer does at what level.
5. Tests: the festival style's tune is in one key and mode per set with every melody note in its scale; staccato notes end when written; the fade keeps scheduling; the crowd has no fixed pitch (its spectrum has no peak more than a few dB over its neighbors) and its gain follows distance; chimes take the mode; `festivalPose` is deterministic, keeps dancers inside the site's radius and gives each a ring slot.

## Acceptance criteria

- [ ] At no moment of a festival do two musical pieces or a pitched drone sound together (the render's stats and a test of the director's schedule).
- [ ] The festival tune is a bright folk dance with the beat present at every rank; it ends with a written ending, not a cut.
- [ ] The crowd is unpitched, under the band, and fades with distance from the site.
- [ ] Fireworks have sound; chimes match the mode.
- [ ] The site is dressed, a band plays, folk dance in rings in time with the music, shots show it by day and at dusk.
- [ ] Typecheck, lint, unit tests pass; the audio e2e spec (`apps/client/e2e/audio.spec.ts`) passes.

## Notes

- The writing rules hold for any new line.
- Software rendering is slow: one scene a run, `quality=medium`.
- Ports for this checkout: client 5267, relay 8877.
- Report to the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) with `send_message` at two points: after the first festival tune renders (say what it sounds like and attach its stats), and when done (the branch pushed, shots, stats).
