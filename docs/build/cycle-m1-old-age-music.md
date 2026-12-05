# M1: The Old Age soundtrack

**Iteration**: between P4 and I4, the first of the era music tracks (the Age of Steam set comes with I4, the Bright Age set with I5). **Wave**: serial (master and a wave of executors). **Branch**: `claude/eager-noether-8y4fvs` (this session's branch, standing in for `cycle/m1-old-age-music`).
**Depends on**: P4 (merged). **Runs alongside**: nothing; I4.0 waits on the owner.

Status: signed off by the owner on 2026-12-04 (listening: the anchor and the final in-game listen only; evenings as written).

## Goal

A hamlet or a village sounds like a storybook folk village played by real-sounding musicians. Produced tracks cover every time of day, a proper folk band plays the festival, and musicians can be heard around the town itself (a fiddler in the tavern, a busker in the market) while the soundtrack rests. Today's music logic stays: it follows the hour, the season, the weather and the rank, chimes stay in the song's key, dancers stay on the band's beat, and both players hear the same pieces. Town and later ranks keep today's composed music until the Age of Steam set lands with I4.

## The owner's direction (2026-12-04)

- Music ages with the eras: storybook folk in the Old Age, parlour piano and a brass band in the Age of Steam ("brass band Sundays", `18-eras.md`), jazz and swing in the Bright Age ("radio evenings", "jazz on the bandstand").
- Tracks are produced with the owner's ElevenLabs account (Starter plan) through the ElevenLabs connector. This month: the lean everyday set, the festival set and the town musicians, one take per track, with re-rolls only for the tracks he flags. The seasons' own tracks and the big moments (a title theme, rank-up and era fanfares) follow after the credits reset on 29 Dec; the Steam set comes with I4.
- No taste test before sign-off. The owner listens twice: to the anchor before the rest is generated, and in the game before the PR. Everything else passes the master's checks by numbers (Gates).

## What the master's trace found (2026-12-04)

- **Music today is composed live** (`audio/composer.ts`, `director.ts`, `music.ts`): 10 styles by hour and season, pieces of 56 to 120 s (festival sets 167 to 180 s), 20 to 90 s of quiet between them (`GAP_SECONDS`). Piano, double bass, strings, flute, clarinet, harp and marimba are VSCO-2 CE recordings (`sampler.zones.ts`); guitar, electric piano, vibes, celesta, glockenspiel, kalimba, accordion, fiddle and the drums are synthesized (`synth/instruments.ts`).
- **Times of day are short against the pieces.** At 1x an hour takes 20 s (`TICKS_PER_SECOND` 10, `TICKS_PER_HOUR` 200), dusk lingers at half speed from 17:00 to 21:00 and the night runs 3x from 22:00 to 06:00. So a morning lasts about 107 s, an afternoon 120 s, an evening 160 s, a night about 67 s and a day about 7.6 min. A night piece runs about 109 s, and a piece with more than 25 s left fades over 9 s when the style changes (`LET_FINISH`, `STYLE_FADE_SECONDS`).
- **What a recorded track must keep working.** Cues are tuned to `MusicPlayer.key` and `.mode` (`engine.ts` `keyShift`, `TUNED_CUES`; `CueMode` is major, minor or mixolydian). The dance reads `band()` (bpm and downbeat) through `setFestivalBeat`. A festival set stops at a part boundary (`Piece.cuts`) and plays a written ending (`Piece.ending`). The first festival set is written and loaded from 16:00 (`festivalSoon`, `MusicPlayer.ahead`). Music ducks under letters, the rank-up and raids (`engine.duck`).
- **Routing.** The music bus runs through the music EQ and sends 0.55 to a 2.4 s room reverb (`engine.ts` constructor, `mixbus.ts`). A produced track carries its own room, so it should skip both.
- **Rank and era.** Rank reaches the music as `MusicContext.rank` (0 hamlet to 4 city, `RANKS`). The valley's era is reserved (`18-eras.md`, Data; `Era` in content types) and lands with I4; until then hamlet and village are the Old Age.
- **Ambience.** Loops around the camera are mixed by presence, distance and side (`ambience.ts`, `scene.ts`, at most `MAX_VOICES` 8). Taverns, stalls and the trading post count as `market` (`WORK_SOUNDS`) and homes are counted; the market square, village green, well, farm, orchard and windmill exist in content.
- **Sources rule.** "CC0 or public domain recordings only (decided after I2)" (`17-presentation.md`, Audio; `tools/audio/manifest.json`). The owner amends it for this cycle (Direction 14).
- **ElevenLabs** (checked 2026-12-04). The canvas estimates Music v2.5 at 25 credits a second, but the anchor was charged 15 a second (1,200 for 80 s, confirmed on the account), so the table below now uses 15. Music v2.5 takes an audio reference of up to about 30 s as a style guide. Sound Effects v3 was estimated at 10 a second (300 for a 30 s loop) but is charged 100 for a 30 s loop, and can loop. The connector's default is 4 takes. The account has 36,400 of 40,000 credits until 29 Dec. The Starter music terms (9 Oct 2026) allow commercial use except film, TV, radio and Studio Games; an Indie Game (under $500k revenue since its first commercial release) qualifies; individual use only; no attribution; rights follow the plan at the time of generation; downloads are capped at 30 min a month; the connector's files come as 192 kbps MP3 at 48 kHz. The container's network is unrestricted, so the signed download URLs are reachable.

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: Audio (all of it) and the P4G festival As built under Style kit
- `docs/spec/18-eras.md`: The three eras
- `docs/spec/22-quality.md`: budgets
- This brief's Direction and the files named in the trace

## You own

- `apps/client/src/audio/**`, `tools/audio/**`, `apps/client/public/audio/**`, `apps/client/e2e/audio.spec.ts`
- The master: `docs/spec/17-presentation.md` (Audio), `docs/spec/18-eras.md` (music by era), `docs/spec/22-quality.md` (budgets), `CHANGELOG.md`, the board row, this brief's As built

Outside these paths: only small, necessary edits (e.g. a field in the `__qoti.audio` debug object in `app/debug.ts`), listed in the PR. No sim, content, protocol or save change.

## Direction (the master's)

### The soundtrack

1. **Era first.** `eraOf(rank)`: hamlet and village are `old`, town and market town `steam`, city `bright` (the valley's own era replaces it when I4 lands it). The director looks for recorded pieces for the era, the time of day and the season; a piece with no season serves every season. With none it plays today's composed style, so Town and later ranks are unchanged until the Steam set.
2. **Two per time of day, never twice running.** Each era and time of day has a brighter and a softer piece. The pick is seeded like today's (both seats pick alike) and skips the last two played. Rain, fog, snow and storms favor the softer piece and clear days the brighter one, by weight, so both still play.
3. **Let it finish.** A recorded piece plays to its end when the hour turns; only the festival's start fades it (2.5 s, as today). Gaps stay 20 to 90 s for now and get tuned in the player's chair.
4. **Its own sound.** A recorded piece follows the music slider, mute and ducking, but skips the music EQ and the room reverb. Loudness is matched offline (a gain in the manifest), so a recorded piece lands within 2 LU of the composed music it replaces, and night sits about 2.5 dB under day as today.
5. **Key, mode and beat from the manifest.** The player sets `key` and `mode` from the track, so chimes stay in tune, and `band()` from its tempo and first downbeat, so dancers stay on the beat.
6. **The festival band.** In the Old Age a hamlet gets a small band (whistle, guitar, frame drum) and a village the full village band. The set loads from 16:00 like today's first set. At 22:00 the band plays on to the next phrase end (`cuts`: every 8 bars from the first downbeat, from the analysis), and its ending starts on that beat. The ending is the set's own closing bars (`outro`: the downbeat two bars before its final chord, through the ring-out), which share its key and tempo by construction; a separately generated ending clip (with the set as its audio reference) is made only if those do not splice cleanly, since the model does not hold a key it is asked for. The crowd claps on the beat every other phrase, on the crowd bus as today, from the beat grid (the tracks are generated without claps). If the splice sounds wrong in the player's chair, fall back to a 4 s fade from that phrase end.
7. **Fallbacks.** A recorded piece that has not loaded within 8 s gives way to a composed piece (the file keeps loading for next time). A file that fails never stops the music.
8. **Memory.** Recorded music is decoded at 32 kHz stereo through an `OfflineAudioContext` (the synth already renders at `RENDER_RATE`), with at most three decoded at once (playing, fading and the festival set loading ahead): about 23 MB per 90 s.

### Town musicians

9. **Only while the soundtrack rests.** Town loops play in the director's quiet gaps, never under a piece or the festival band. They fade in over 2 s and out over 3 s when the next piece starts. Two tunes never play at once (the owner's P4G note about overlays).
10. **Where and when.** The tavern (fiddle and lute through the walls) 17:00 to 23:00; the market square or stalls (a lute busker) 09:00 to 16:00; the village green or a well (a recorder) 10:00 to 17:00; farms and orchards (a shepherd's pipe) 06:00 to 11:00; a working windmill (a miller whistling) 08:00 to 17:00; homes on autumn and winter evenings (a fiddle by the fire) 18:00 to 22:00. Indoor sources (the tavern, homes) are muffled and a little quieter. Each is an emitter in the ambience mix, with distance, side and the voice cap as today; the tavern's own murmur drops while its musicians play.
11. **Clean loops.** Loops play without a click or a gap whatever a browser does with encoder padding, e.g. two alternating voices with a short equal-power crossfade at the seam.

### Library and provenance

12. **Manifest.** `tools/audio/tracks.json` lists each file: its id, kind (`piece`, `festival`, `ending`, `loop`), era, time of day, season (optional), energy (`bright`, `gentle`), the ranks a festival set serves, a loop's place, hours, seasons and indoor flag, the ElevenLabs provenance (flow, node, generation id, model, prompt, requested length, plan, date, license `ElevenLabs Music, Starter, Indie Game`), its sha256, and the analysis (seconds, lead and tail trims, integrated loudness, gain, true peak, bpm, first downbeat, beats per bar, key, mode, cuts, loop points). The tool writes `apps/client/src/audio/tracks.data.ts` from it, the way `samples.ts` writes `sampler.zones.ts`.
13. **Files.** The downloads are 192 kbps MP3 at 48 kHz (about 1.4 MB a minute), which would put the Old Age set at about 21 MB, over its 20 MB budget. So pieces, festival sets and endings are encoded once to AAC at 128 kbps stereo (m4a, like the samples; about 13 MB for the set), and the analysis runs on the shipped file, so its times match what the browser decodes. Trims and gain stay in the manifest. Loops are made mono, since each plays from one place, and encoded like the samples. All are served from `/audio/music/old/`; the downloads stay out of the repository (their sha256 is in the manifest).
14. **The amended rule.** Sources are CC0 or public domain recordings, or music the owner generated with ElevenLabs on his own account under its music terms, each listed in a manifest with its provenance. `CREDITS.md` is generated from both manifests.

## The tracks

The master generates them through the ElevenLabs connector on one flow, one take each (`generations_count` 1), and never calls a generation twice to retry. Full prompts are in the appendix.

| Id | Time of day, energy | Band | Tempo and key | Length | Credits |
|---|---|---|---|---|---|
| `old-morning-bright` | Morning, brighter: market morning | hammered dulcimer, recorder, cittern, frame drum | 6/8, about 100 bpm, G major | 70 s | 1,050 |
| `old-morning-gentle` | Morning, softer: first light | tin whistle, fingerpicked nylon guitar, harp | 84 bpm, D major | 70 s | 1,050 |
| `old-afternoon-bright` | Afternoon, brighter: the anchor | fiddle, lute, nylon guitar, plucked double bass, brushed frame drum | 96 bpm, A mixolydian (came back in B-flat major) | 80 s | 1,200 (charged) |
| `old-afternoon-gentle` | Afternoon, softer: orchard shade | harp, cello, nylon guitar | 3/4, 84 bpm, F major | 75 s | 1,125 |
| `old-evening-bright` | Evening, brighter: lanterns lit | fiddle and wooden flute, shuffling guitar, walking plucked bass, brushes | gently swung, 84 bpm, B-flat major | 85 s | 1,275 |
| `old-evening-gentle` | Evening, softer: hearthside air | recorder, lute, cello drone | 72 bpm, E minor | 85 s | 1,275 |
| `old-night-bright` | Night, lighter: owl light | harp, soft hammered dulcimer, low drone | 64 bpm, D major | 60 s | 900 |
| `old-night-gentle` | Night, softer: still water | low wooden flute, guitar harmonics, cello drone | 58 bpm, A minor | 60 s | 900 |
| `old-festival-hamlet` | Festival, hamlet | tin whistle, boom-chick guitar, frame drum | jig, 116 bpm, D major | 100 s | 1,500 |
| `old-festival-village` | Festival, village | fiddle, whistle, dulcimer, guitar, plucked bass, bodhran, tambourine | jig into polka, 116 bpm, G major | 130 s | 1,950 |
| `old-festival-hamlet-end`, `old-festival-village-end` | Festival endings | as their sets | as their sets | 8 s each | 240, only if needed (Direction 6) |
| 6 town loops | tavern, market busker, green recorder, field pipe, windmill whistler, cottage fiddle | Sound Effects v3, looping | | 30 s each | 1,800 (estimate) |
| **Total** | | | | about 14 min of music | **14,265** |

The account held 36,400 credits before the anchor, so the plan leaves about 22,100 this month for re-rolls (about nineteen 75 s pieces). Music downloads come to about 14 min plus re-rolls, under Starter's 30 min a month.

### Gates

1. **The anchor** (1,200 credits, charged): `old-afternoon-bright` sets the band's sound. The owner listens; a no gets one re-roll with his notes.
2. **The everyday set** (7,575): the other seven pieces. Morning, afternoon and evening use the anchor as their audio reference (its node wired to their `audio` port), so the set sounds like one band; the two night pieces go without it. The master compares the first referenced piece with the anchor before the rest and drops the reference if they come out too alike.
3. **The festival and the town** (5,490): both sets, the six loops, and the ending clips only if a set's own closing bars do not splice (Direction 6).

After the anchor the owner does not listen until the game is ready. The master checks every take by numbers (`npm run audio:tracks -- <downloads> --check`) and re-rolls a take that fails. Every take: the asked-for tempo within 6%, a clear key and mode, the length within 10% of the request (or of its reference's: a referenced take comes back at the reference's length, whatever is asked), loudness and true peak within what one gain can fix, no clipping, no silence longer than 2 s inside the piece, an ending that settles (no cut-off), and no vocals (every node renders instrumental). A festival set also keeps a steady grid: drift under 30 ms, 100 to 130 bpm, phrase cuts and an outro. A clear key: the final chord's root is the tonic, the bass holds it (or sits on its fifth, a pedal on the dominant), and the winning mode leads the next by 0.02, or a near tie goes to the asked mode when that mode wins. A town musician's loop sits at -18 LUFS within 3 LU after its gain, with its peaks judged at the musicians' level (`BASE_GAIN`), no gap over 2 s, and a tune: at least 10% of its 250 to 3000 Hz power in narrow spectral peaks (`tonalShare`), so a loop of breeze with no player fails.

The drift gate covered every piece until the first eight takes showed what it measured: the morning jig pushes 60 ms into its lift and the night pieces breathe freely, while nothing in the game follows an everyday piece's beat (a piece gives the chimes its key and mode, and its loudness and edges). The festival set's grid carries the dance, the claps and the ending splice, so it keeps the 30 ms gate. The bass on the fifth and the near tie were added for the same reason: Ab major and Eb mixolydian share every note, and the major and mixolydian near ties differ on a seventh the music hardly plays, so the chimes fit either way.

### Generation log

- 2026-12-04, `old-afternoon-bright` (the anchor), one take, 1,200 credits: 80.04 s, 96.0 bpm with the beat grid steady within 22 ms, B-flat major (the final chord is a Bb major chord from Bb1, the bass walks Bb and Eb), -13.8 LUFS, true peak -0.7 dBTP, no clipping, no gap inside, the final chord rings 2.2 s into 1.7 s of silence. All the number gates pass. The model holds the tempo it is asked for but not the key (A mixolydian asked), so keys always come from the analysis (Direction 5).
- 2026-12-04, the everyday set, one take each, 7,575 credits. Three referenced pieces run together failed on ElevenLabs' side ("unexpected error", not charged); run one at a time they all came through. A referenced take comes back at the anchor's length (80.04 s, whatever is asked) and is charged for the length asked. All eight pass the gates above:

  | Track | Credits | Length | Tempo (asked), grid | Key (asked) | Loudness, gain |
  |---|---|---|---|---|---|
  | `old-morning-bright` | 1,050 | 80.0 s (70 asked) | 100.0 (100), a 6/8 jig, pushes 67 ms into its lift | G major (G major) | -15.5 LUFS, -2.5 dB |
  | `old-morning-gentle` | 1,050 | 80.0 s (70 asked) | 84.0 (84), within 8 ms | D major (D major) | -14.0, -4.0 dB |
  | `old-afternoon-gentle` | 1,125 | 80.0 s (75 asked) | 79.4 (84), a loose waltz, 77 ms | F major (F major) | -16.7, -1.1 dB |
  | `old-evening-bright` | 1,275 | 80.0 s (85 asked) | 84.2 (84), 47 ms | Ab major, bass on Eb (Bb major) | -13.7, -4.0 dB |
  | `old-evening-gentle` | 1,275 | 80.0 s (85 asked) | 72.0 (72), within 25 ms | E minor (E minor) | -12.4, -5.3 dB |
  | `old-night-bright` | 900 | 60.0 s | 64.6 (64), free time | D major (D major) | -17.6, -2.3 dB |
  | `old-night-gentle` | 900 | 60.0 s | 56.0 (58), free time | E minor (A minor) | -20.5, +0.6 dB |

  No two takes share a tune: chroma per bar on each take's own grid, compared over every 16-bar window and transposition, scores 0.26 to 0.35 between takes and 0.99 for the anchor slowed to 84 bpm and moved down a tone (the control). Their shapes differ too (loudness contours over the music correlate at 0.47 at most). The referenced pieces share the anchor's band and room: evening-bright sits 3.1 dB from it across the octave bands, morning-bright (dulcimer and recorder, no bass) 14.3 dB. The model held the asked key in five of the eight takes.
- 2026-12-04, the festival sets. `old-festival-hamlet`, one take, 1,500 credits: 97.0 s, 116.0 bpm with the grid steady within 6 ms, ten cuts and the outro at 87.9 s, -12.7 LUFS (gain -5.0 dB). The final chord is D major and the tune sits in D mixolydian, but the band has no bass instrument, so the bass reading follows the frame drum (B to C) and the key gate fails: the master overrides it as D mixolydian, with the reason in the manifest (`overrides.note`). `old-festival-village`, first take (1,950) rejected: its jig turns into a polka after 22 s, and that stretch sits 50 to 77 ms off the grid. Re-rolled as one polka throughout (1,950): 130.0 s, 116.0 bpm within 20 ms, G major (the bass sits on D, the fifth), fourteen cuts and the outro at 121.8 s (gain -6.3 dB). No ending clips were made: each set ends on its own closing bars (Direction 6), and the splice is judged in the player's chair.
- 2026-12-04 and 05, the town musicians, Sound Effects v3 at 100 credits a 30 s loop (a third of the estimate). The loops arrive 22 dB apart (-41 to -18 LUFS), so they got a target of their own, -18 LUFS within 3 LU, with peaks judged at the musicians' level. A gain above 1 had been clamped away in `musicianGain`; that is fixed, with a test.

  | Loop | Loudness | Gain | Tonal |
  |---|---|---|---|
  | `old-loop-tavern` | -35.7 LUFS | +17.7 dB | 59% |
  | `old-loop-market` | -36.9 | +17.2 dB (peak-limited, -19.7 after) | 27% |
  | `old-loop-green` | -27.6 | +9.6 dB | 75% |
  | `old-loop-fields` | -17.9 | -0.1 dB | 87% |
  | `old-loop-windmill` | -19.2 | +1.2 dB | 56% |
  | `old-loop-cottage` | -41.3 | +23.3 dB | 86% |

  The fields took five takes (500 credits). The first had a 3.65 s gap and peaky sheep bells. The second fixed the gap, but its pipe came and went, an 18 dB swing that holds it at -22.4 LUFS after its peak-limited gain. The third and fourth were breeze with no player (1.1% and 0.3% tonal) and passed every other gate, so the tonal gate was added. Prompts that lead with the distance and the wind get a wind recording; the fifth copies the green loop's shape ("someone playing a tune on" an instrument, the setting as a light touch) and passes at 87%.

## Tasks

The master writes the shared types first (`apps/client/src/audio/tracks.ts`: `Track`, `TrackKind`, the manifest's fields, reusing `Era` from content), so the executors can work in parallel worktrees.

1. **E1, the library tool** (`tools/audio/tracks.ts`, `npm run audio:tracks -- <downloads>`): checks hashes, measures loudness and true peak (ffmpeg's `ebur128`), finds tempo, beat grid and steadiness (onset envelope and autocorrelation, festival sets held to 100 to 130 bpm), key and mode (chroma against major, minor and mixolydian profiles), festival cuts and loop points, copies the files, writes the manifest's analysis, `tracks.data.ts` and `CREDITS.md`. Tests on synthetic audio (clicks at a known tempo, chords in a known key). A manifest test: every entry complete, every file present, sizes within budget, the license field allowed, every Old Age time of day holding a brighter and a softer piece, every festival set holding cuts and an ending. `npm run audio:preview` gains an Old Age day (a day at 1x with its pieces, gaps and a camera walk past the tavern and the market) and a festival with its ending, for the owner's listen.
2. **E2, recorded music in the engine** (`music.ts`, a new `recorded.ts`, `engine.ts` routing): loading and decoding (Direction 8), playback from the trims with the manifest's gain, fades and crossfades as today, routing past the EQ and the reverb (4), `key`, `mode` and `band()` from the manifest (5), the festival splice and the claps (6), the fallbacks (7), and `__qoti.audio.playing()` naming the track and whether it is recorded. Tests with an `OfflineAudioContext` or fakes; the e2e audio test expects a recorded track's request in a hamlet.
3. **E3, the era-aware director** (`director.ts`): Direction 1 to 3 and the festival tiers in 6, pure and tested across times of day, seasons, ranks and weather: the expected source, never the same piece twice running, both seats with one seed picking the same sequence, and Town and later ranks unchanged.
4. **E4, the town musicians** (`ambience.ts`, `scene.ts`, the engine's ambience voices): Direction 9 to 11, with tests for the places and hours, the quiet-gap rule, indoor muffling and the loop seam.
5. **The master**: the generation and gates, the pre-screen, running E1's tool on the picks, integration, the spec, the board and the changelog, then the loop's checks.

## Acceptance criteria

- [ ] A hamlet and a village play produced Old Age pieces at every time of day in every season; Town and later ranks play today's music (unit and e2e).
- [ ] Each time of day has a brighter and a softer piece, never the same twice running; wet weather favors the softer one (unit).
- [ ] A piece plays to its end when the hour turns, except when the festival begins (unit).
- [ ] Chimes play in each track's key and mode (unit, against the manifest).
- [ ] Festival dancers step on the recorded band's beat; at 22:00 the band finishes its phrase and plays its ending, at 1x, 2x and 3x (unit timing tests and a debug check).
- [ ] Town musicians play only in the soundtrack's quiet gaps, from their places and hours, muffled indoors; loops have no audible seam (unit).
- [ ] Every track is within 1 LU of its loudness target with true peaks under -1 dBTP after gain (the tool's check); a recorded piece lands within 2 LU of the composed music around it (preview stats).
- [ ] A track that has not loaded in 8 s gives way to a composed piece, and a failed file never stops the music (unit, and an e2e run with the files blocked).
- [ ] Budgets, added to `22-quality.md`: the Old Age music files under 20 MB; at most three tracks decoded at once; audio main-thread cost under 1.5 ms an update (the existing e2e check).
- [ ] Every file listed with its ElevenLabs provenance, `CREDITS.md` generated, and the sources rule amended in `17-presentation.md`.
- [ ] Typecheck, lint, unit tests, build, e2e and bench pass.
- [ ] The owner has heard the preview and played a day and a festival.

## The loop's checks

- **Dead-end hunt** (static and simulated): every era and time of day either has its two pieces or falls back cleanly; the manifest is complete; a simulated day at 1x, 2x and 3x never has two music sources at once; the festival's ending starts within one phrase of 22:00 at every speed; a blocked file still leaves music playing.
- **Player's chair**: a hamlet's first hour and a village's day at 1x and 3x, a festival at each rank, a rainy day, the camera parked by the tavern and the market through a gap, the music slider and mute, a letter's duck. Listen through the preview render, read `__qoti.audio.playing()`, and leave the final call to the owner's ears.
- **Rounds**: one or two rounds of review and fixes before the PR; the PR lists what each found.

## Out of scope

- The seasons' own tracks, a title theme, rank-up and era fanfares (after the 29 Dec reset).
- The Steam set (with I4) and the Bright Age set (with I5).
- Generating music while people play, and produced versions of each valley's own tune (the tune stays with the composer).
- The ambience beds (night, rain, wind).

## Notes

- Prompts describe the sound. Prompts that name artists get refused.
- Starter rights cover an Indie Game made by an individual. If City Qoti ever becomes a company's game or passes the Indie Game revenue line, the music needs a plan that allows Studio Games within 60 days.
- The flow "City Qoti music jam (price checks)" on the owner's canvas holds two unrun price-check nodes from the jam; the tracks go on a new flow, "City Qoti: Old Age music".

## Appendix: prompts

Every music prompt is instrumental (`lyrics_type` instrumental) and ends with: "Warm, intimate acoustic recording, natural and unpolished, no vocals, no modern drums or synths. Ends on a clean final chord that rings out, no fade-out."

- `old-morning-bright`: "Cheerful storybook folk for a village market morning: hammered dulcimer and wooden recorder trading a lilting tune in 6/8 over a strummed cittern and a light frame drum, about 100 bpm, in G major. Busy and sunny but never rushed, with a lift in the middle."
- `old-morning-gentle`: "Gentle pastoral folk at first light: a soft tin whistle melody over fingerpicked nylon guitar and harp, 84 bpm, in D major. Fresh and hopeful, building only a little."
- `old-afternoon-bright` (the anchor): "Easy-going folk with a light groove for a sunny village afternoon: a warm fiddle melody over lute and nylon guitar playing a gently syncopated rhythm, with plucked double bass and a brushed frame drum, 96 bpm, in A mixolydian, with lightly jazzy added-ninth chords. Relaxed and content, a small band enjoying itself."
- `old-afternoon-gentle`: "A lazy folk waltz in 3/4 for a warm afternoon in the shade: harp and cello in a lilting duet over soft nylon guitar, 84 bpm, in F major. Drowsy and sweet, unhurried from start to finish."
- `old-evening-bright`: "A gently swung folk tune at dusk: fiddle and wooden flute trading phrases over a shuffling acoustic guitar and a walking plucked double bass, light brushes on a frame drum, 84 bpm, in B-flat major, with warm jazz-tinged chords. Sociable and glowing, like lanterns coming on."
- `old-evening-gentle`: "A tender slow folk air for an evening by the hearth: a wooden recorder melody over lute, with a soft cello drone, 72 bpm, in E minor. Wistful and warm, never sad."
- `old-night-bright`: "A delicate night lullaby: solo harp with soft hammered dulcimer touches over a very quiet low drone, 64 bpm, in D major. Sparse, slow and starlit."
- `old-night-gentle`: "Very quiet night music: a low wooden flute playing long, slow phrases over gentle guitar harmonics and a faint cello drone, 58 bpm, in A minor. Hushed, spacious and calm, like a still pond under the moon."
- `old-festival-hamlet`: "A bright village dance played by a small folk band: tin whistle melody, a guitar playing a boom-chick rhythm and a frame drum, a lively jig in 6/8 at 116 dotted-quarter beats a minute, in D major, with clear eight-bar phrases, each part played twice. Starts straight away with one bar of drum, joyful and danceable, no clapping."
- `old-festival-village`: "A joyful village fair dance band: fiddle and tin whistle playing the tune together, hammered dulcimer, strummed guitar, plucked double bass, bodhran and tambourine, a lively polka in 2/4, steady at 116 beats a minute from the first bar to the last, in G major, with clear eight-bar phrases, each part played twice. Starts straight away with one bar of drum, builds as more players join, no clapping." (The first take asked for a jig that turns into a polka; the turn broke the grid.)
- `old-festival-hamlet-end` and `old-festival-village-end` (each with its set's opening 30 s as the audio reference): "A festive folk band's final flourish: a quick run up on whistle and fiddle, a short drum roll and a big held final chord, in the set's key at 116 beats a minute. Bright and conclusive."
- Loops (Sound Effects v3, 30 s, loop on, prompt influence 0.5):
  - `old-loop-tavern`: "Inside a cozy, busy village tavern: a fiddle and a lute play a lively folk tune over warm chatter, laughter and clinking mugs."
  - `old-loop-market`: "A lone lute player busking in a sunny medieval market square, a gentle plucked folk tune, with soft footsteps and distant voices of passers-by."
  - `old-loop-green`: "Someone playing a simple, happy tune on a wooden recorder on a village green, a little distant, with birdsong around."
  - `old-loop-fields`: "Someone playing a lilting folk tune on a wooden flute out in the fields, with birdsong around." (The fifth take; the log says why.)
  - `old-loop-windmill`: "A miller whistling a cheerful folk tune while working, over the slow creak and rumble of a wooden windmill."
  - `old-loop-cottage`: "Inside a cottage on a cold evening: a fiddle played softly by the fireside, a slow, tender folk tune, with the crackle of the hearth."
