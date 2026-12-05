# M1: The Old Age soundtrack

**Iteration**: between P4 and I4, the first of the era music tracks (the Age of Steam set comes with I4, the Bright Age set with I5). **Wave**: serial (master and a wave of executors). **Branch**: `claude/eager-noether-8y4fvs` (this session's branch, standing in for `cycle/m1-old-age-music`).
**Depends on**: P4 (merged). **Runs alongside**: nothing; I4.0 waits on the owner.

Status: signed off by the owner on 2026-12-04 (listening: the anchor and the final in-game listen only; evenings as written).

## Goal

A hamlet or a village sounds like a storybook folk village played by real-sounding musicians. Produced tracks cover every time of day, a proper folk band plays the festival, and musicians can be heard around the town itself (a fiddler in the tavern, a busker in the market) while the soundtrack rests. Today's music logic stays: it follows the hour, the season, the weather and the rank, chimes stay in the song's key, dancers stay on the band's beat, and both players hear the same pieces. Town and later ranks keep today's composed music until the Age of Steam set lands with I4.

## The owner's direction (2026-12-04)

- Music ages with the eras: storybook folk in the Old Age, parlour piano and a brass band in the Age of Steam ("brass band Sundays", `18-eras.md`), jazz and swing in the Bright Age ("radio evenings", "jazz on the bandstand").
- Tracks are produced with the owner's ElevenLabs account (Starter plan) through the ElevenLabs connector. This month: the lean everyday set, the festival set and the town musicians, one take per track, with re-rolls only for the tracks the owner flags. With the credits left over (2026-12-05), the owner added the seasons' own pieces and recorded versions of the 24 untuned sounds (the 14 ambience beds and the 10 cues that do not follow the key), the sounds last in the cycle. The big moments (a title theme, rank-up and era fanfares) follow after the credits reset on 29 Dec; the Steam set comes with I4.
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
2. **Two per time of day, never twice running.** Each era and time of day has a brighter and a softer piece. The pick is seeded like today's (both seats pick alike) and skips the last two played. Rain, fog, snow and storms favor the softer piece and clear days the brighter one, by weight, so both still play. A piece written for the season counts twice an everyday piece in the draw (`SEASON_WEIGHT`), so it comes up about twice as often as each everyday piece in its season and never outside it.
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

### The seasons' own pieces (added 2026-12-05)

Each season gets two pieces, at the times of day it changes most. Seven use the anchor as their audio reference; the winter night goes without it, like the everyday night pieces. A piece with a season joins the draw for its time of day in that season only (Direction 2).

| Id | Season, time of day, energy | Band | Tempo and key (asked) | Length | Credits |
|---|---|---|---|---|---|
| `old-spring-morning` | Spring morning, brighter | tin whistle, fiddle, strummed cittern, frame drum | 2/4, 104 bpm, A major | 70 s | 1,050 |
| `old-spring-afternoon` | Spring afternoon, softer | hammered dulcimer, harp, nylon guitar | 80 bpm, C major | 70 s | 1,050 |
| `old-summer-afternoon` | Summer afternoon, brighter | mandolin, wooden flute, strummed guitar, plucked bass, tambourine | 108 bpm, E major | 70 s | 1,050 |
| `old-summer-evening` | Summer evening, softer | fiddle, fingerpicked guitar, harp, cello | 72 bpm, G major | 70 s | 1,050 |
| `old-autumn-afternoon` | Autumn afternoon, softer | nylon guitar, low wooden flute, cello | 70 bpm, D minor | 70 s | 1,050 |
| `old-autumn-evening` | Autumn evening, brighter | fiddle, hammered dulcimer, lute, plucked bass, frame drum | 88 bpm, C major | 70 s | 1,050 |
| `old-winter-morning` | Winter morning, brighter | hammered dulcimer, tin whistle, guitar, harp, frame drum | 92 bpm, D major | 70 s | 1,050 |
| `old-winter-night` | Winter night, softer | muted fiddle, harp, cello drone | 60 bpm, B minor | 60 s | 900 |
| **Total** | | | | about 10 min | **8,250** |

### The recorded sounds (added 2026-12-05, task E5)

Some synthesized sounds do not convince (the crickets above all), so the 24 that do not follow the music's key get recorded versions from Sound Effects v3: the 14 ambience beds and the 10 untuned cues. The 9 tuned cues (`TUNED_CUES`: the chimes for placing, building, letters and the like) stay synthesized, since they play in the music's key and mode. A recording stands in for its synth sound at the synth's loudness, and the synth stays as the fallback. The master writes the prompts the way the fields loop taught: the source first and close ("someone doing X", "something making Y"), the setting as a light touch, and no wind or distance words except in the wind bed.

| Id | Stands in for | Kind | Length | Credits (estimate) |
|---|---|---|---|---|
| `old-bed-anvil`, `old-bed-birds`, `old-bed-crickets`, `old-bed-crowd`, `old-bed-frogs`, `old-bed-hammer`, `old-bed-hearth`, `old-bed-murmur`, `old-bed-night-air`, `old-bed-owl`, `old-bed-rain`, `old-bed-river`, `old-bed-saw`, `old-bed-wind` | the ambience loop of the same name (`AMBIENCE_IDS`) | bed: a loop, loop on | 30 s each | 1,400 |
| `old-shot-bell`, `old-shot-howl`, `old-shot-festival-cheer`, `old-shot-firework-launch`, `old-shot-firework-thump`, `old-shot-firework-crackle`, `old-shot-raid-horn`, `old-shot-skates`, `old-shot-thunder`, `old-shot-coins` | the cue of the same name (`SoundCueId`) | shot: one-off, loop off | 1 to 7 s | about 100 |
| **Total** | | | | **about 1,500** |

### Gates

1. **The anchor** (1,200 credits, charged): `old-afternoon-bright` sets the band's sound. The owner listens; a no gets one re-roll with the owner's notes.
2. **The everyday set** (7,575): the other seven pieces. Morning, afternoon and evening use the anchor as their audio reference (its node wired to their `audio` port), so the set sounds like one band; the two night pieces go without it. The master compares the first referenced piece with the anchor before the rest and drops the reference if they come out too alike.
3. **The festival and the town** (5,490): both sets, the six loops, and the ending clips only if a set's own closing bars do not splice (Direction 6).

After the anchor the owner does not listen until the game is ready. The master checks every take by numbers (`npm run audio:tracks -- <downloads> --check`) and re-rolls a take that fails. Every take: the asked-for tempo within 6%, a clear key and mode, the length within 10% of the request (or of its reference's: a referenced take comes back at the reference's length, whatever is asked), loudness and true peak within what one gain can fix, no clipping, no silence longer than 2 s inside the piece, an ending that settles (no cut-off), and no vocals (every node renders instrumental). A festival set also keeps a steady grid: drift under 30 ms, 100 to 130 bpm, phrase cuts and an outro. A clear key: the final chord's root is the tonic, the bass holds it (or sits on its fifth, a pedal on the dominant), and the winning mode leads the next by 0.02, or a near tie goes to the asked mode when that mode wins. A town musician's loop sits at -18 LUFS within 3 LU after its gain, with its peaks judged at the musicians' level (`BASE_GAIN`), no gap over 2 s, and a tune: at least 10% of its 250 to 3000 Hz power in narrow spectral peaks (`tonalShare`), so a loop of breeze with no player fails.

The recorded sounds (E5) are measured as the browser plays them, the mono AAC decoded at the synth's 32 kHz, against the synth sound each stands in for (task 5 has the gates). Seven of them changed when the first takes came in (2026-12-05):

1. The spectral centroid against the synth's failed 15 of the 24 good recordings, because the synth sounds are dark. The same-kind gate became the median frequency within a band the master asks for: a field cricket's chirp sits at 2.5 to 7 kHz, so the crickets' first take, a 10 kHz trill, would now fail.
2. The hammer and the anvil peaked over -1 dBTP at the synth's loudness. A bed never plays above unity and the engine runs in float, so a bed's ceiling is 0 dBTP, with its gain capped there.
3. With the cap, rain's drops hold it 1.2 LU short of the synth. A capped bed may sit up to 2 LU under its target (never over), as a town loop held back by its peaks may.
4. A sparse bed's pauses set its integrated level: the anvil came out 2.9 LU short while its strikes hit as loud as the synth's, and the owl's hoots landed 6 LU over the synth's. The anvil, hammer, owl and saw are matched by their loudest 400 ms, like a shot.
5. The night air, a quiet take brought up 18.5 dB, read 7 s of silence in the file and none as it plays. A bed's gaps are judged after its gain.
6. AAC ends a file in a few milliseconds of padding, and the fall was read there, so the first bell, cut off 31 dB down, passed with 62.7 dB. The fall is now read where the sound itself ends, with a test for padded and encoder-faded endings.
7. One anvil sample decodes at -1.0028 between -0.58 and -0.72, the codec's overshoot of a strike rather than a clip. Clipping counts flat tops of two samples or more.

The master's trim also moved the gain but not the loudness gate's target, so any trim over 1 dB would have failed. The target now moves with it.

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
- 2026-12-05, the seasons' own pieces, one take each, 8,250 credits, no re-rolls. The referenced takes came back at the anchor's length (80.0 s) and the winter night at its 60 s. All eight pass the gates, four with the master's key override:

  | Track | Credits | Tempo (asked), grid | Key (asked) | Loudness, gain |
  |---|---|---|---|---|
  | `old-spring-morning` | 1,050 | 103.4 (104), 2/4, within 12 ms | D major, override (A major) | -12.4 LUFS, -5.6 dB |
  | `old-spring-afternoon` | 1,050 | 80.0 (80), within 3 ms | G major (C major) | -19.6, +1.8 dB |
  | `old-summer-afternoon` | 1,050 | 108.0 (108), within 7 ms | F major (E major) | -12.8, -5.0 dB |
  | `old-summer-evening` | 1,050 | 72.0 (72), within 6 ms | G major, override (G major) | -14.7, -3.0 dB |
  | `old-autumn-afternoon` | 1,050 | 70.0 (70), within 19 ms | D major, override (D minor) | -15.1, -2.7 dB |
  | `old-autumn-evening` | 1,050 | 88.0 (88), within 19 ms | D major, a near tie settled by the asked mode (C major) | -15.2, -2.5 dB |
  | `old-winter-morning` | 1,050 | 92.0 (92), within 15 ms | D major, a near tie settled by the asked mode (D major) | -13.8, -4.2 dB |
  | `old-winter-night` | 900 | 60.0 (60), within 1 ms | B minor, override (B minor) | -12.7, -7.2 dB |

  Each override is a shape the key gate misreads, checked against the bass by bar and the chroma, with the reason in the manifest: a walking bass that rests on the tonic in only 24% of bars (spring morning), an open fifth whose low root sits 23 dB under its fifth, so the final chord reads as D (summer evening), a tune that never plays a seventh, so major and mixolydian tie (autumn afternoon), and a drone whose lowest note is the fifth (winter night). With the festival hamlet's, the set has five overrides. The model held the asked key in three of the eight takes, and autumn afternoon kept its tonic but came back major, so keys still come from the analysis. Every node holds one generation, yet the account read 28,255 credits used of 40,000 afterwards, 1,050 more than the takes add up to. Music downloads stand at about 26 of Starter's 30 min a month, room for two more 80 s re-rolls. The seasonal set adds 10 MB at 128 kbps, so the Old Age music comes to 25 MB and its budget rises from 20 to 28 MB (`22-quality.md`). The files are fetched only as they play, so the load costs nothing; encoding the pieces at 96 kbps would fit 20 MB at some cost to the fiddle and the flute.
- 2026-12-05, the recorded sounds, Sound Effects v3, 1,501 credits for the 24 (100 a bed, 101 for the ten shots), then four re-rolls (240 credits):
  - The howl and the bell were cut off at -19 and -33 dB, so they were asked again longer (5 s and 7 s), with an ending into silence.
  - The crickets' first take was a 10 kHz trill at 10.6 pulses a second, the owner's complaint in a new key. The second asks for the classic cri-cri and gets 4.5 kHz at about two chirps a second.
  - The market murmur's first take held one loud moment, a laugh or a cart 7 LU over the synth's loudest, which a 29 s bed would bring round every half minute. The second, asked for an even murmur, peaks 2.6 LU over it.

  All 24 pass. The account reads 29,996 of 40,000 credits used: the seasons' 28,255 plus these 1,741, with nothing charged twice, so 10,004 are left until 29 Dec.

  | Sound | Matched by | Recording, synth (LUFS) | Gain | Median (band asked) |
  |---|---|---|---|---|
  | `old-bed-anvil` | loudest 400 ms | -16.0, -18.4 | -2.4 dB | 2,406 Hz |
  | `old-bed-birds` | integrated | -31.6, -26.4 | +5.2 dB | 2,297 Hz (1,500 to 8,000) |
  | `old-bed-crickets` | integrated | -32.6, -27.8 | +4.8 dB | 4,484 Hz (2,500 to 7,000) |
  | `old-bed-crowd` | integrated | -35.7, -23.1 | +11.6 dB, capped (1.1 LU under) | 781 Hz |
  | `old-bed-frogs` | integrated | -36.6, -29.9 | +6.7 dB | 2,172 Hz |
  | `old-bed-hammer` | loudest 400 ms | -21.9, -21.9 | -1.4 dB, capped (1.4 LU under) | 875 Hz |
  | `old-bed-hearth` | integrated | -34.7, -36.1 | -1.8 dB, capped (0.4 LU under) | 156 Hz |
  | `old-bed-murmur` | integrated | -38.6, -25.2 | +13.4 dB | 484 Hz |
  | `old-bed-night-air` | integrated | -55.1, -36.6 | +18.5 dB | 109 Hz (40 to 2,000) |
  | `old-bed-owl` | loudest 400 ms | -25.4, -18.5 | +6.9 dB | 859 Hz (200 to 1,500) |
  | `old-bed-rain` | integrated | -44.3, -23.5 | +19.7 dB, capped (1.2 LU under) | 1,250 Hz (500 to 8,000) |
  | `old-bed-river` | integrated | -39.6, -30.5 | +9.1 dB | 938 Hz |
  | `old-bed-saw` | loudest 400 ms | -16.4, -21.5 | -5.1 dB | 797 Hz |
  | `old-bed-wind` | integrated | -38.6, -30.5 | +8.1 dB | 406 Hz (40 to 1,500) |
  | `old-shot-bell` | loudest 400 ms | -10.4, -14.1 | -3.7 dB | 734 Hz |
  | `old-shot-howl` | loudest 400 ms | -17.8, -6.1 | +11.7 dB | 469 Hz (250 to 1,500) |
  | `old-shot-festival-cheer` | loudest 400 ms | -26.5, -13.3 | +13.1 dB | 844 Hz |
  | `old-shot-firework-launch` | loudest 400 ms | -15.2, -9.8 | +5.4 dB | 5,047 Hz (1,000 to 10,000) |
  | `old-shot-firework-thump` | loudest 400 ms | -32.5, -15.2 | +17.3 dB | 313 Hz (30 to 800) |
  | `old-shot-firework-crackle` | loudest 400 ms | -30.0, -24.0 | +6.0 dB | 1,984 Hz |
  | `old-shot-raid-horn` | loudest 400 ms | -9.3, -10.2 | -0.9 dB | 297 Hz (80 to 1,000) |
  | `old-shot-skates` | loudest 400 ms | -20.1, -11.8 | +8.4 dB | 1,172 Hz |
  | `old-shot-thunder` | loudest 400 ms | -15.7, -22.9 | -7.2 dB | 297 Hz (30 to 800) |
  | `old-shot-coins` | loudest 400 ms | -31.7, -15.6 | +16.0 dB | 10,844 Hz (2,500 to 14,000) |

  Two beds to listen for in the player's chair: the hearth's biggest pop sits 10 LU over the synth's steady crackle and comes round every 29 s, and the owl's hoots now match the synth's hoots with more quiet between.

## Tasks

The master writes the shared types first (`apps/client/src/audio/tracks.ts`: `Track`, `TrackKind`, the manifest's fields, reusing `Era` from content), so the executors can work in parallel worktrees.

1. **E1, the library tool** (`tools/audio/tracks.ts`, `npm run audio:tracks -- <downloads>`): checks hashes, measures loudness and true peak (ffmpeg's `ebur128`), finds tempo, beat grid and steadiness (onset envelope and autocorrelation, festival sets held to 100 to 130 bpm), key and mode (chroma against major, minor and mixolydian profiles), festival cuts and loop points, copies the files, writes the manifest's analysis, `tracks.data.ts` and `CREDITS.md`. Tests on synthetic audio (clicks at a known tempo, chords in a known key). A manifest test: every entry complete, every file present, sizes within budget, the license field allowed, every Old Age time of day holding a brighter and a softer piece, every festival set holding cuts and an ending. `npm run audio:preview` gains an Old Age day (a day at 1x with its pieces, gaps and a camera walk past the tavern and the market) and a festival with its ending, for the owner's listen.
2. **E2, recorded music in the engine** (`music.ts`, a new `recorded.ts`, `engine.ts` routing): loading and decoding (Direction 8), playback from the trims with the manifest's gain, fades and crossfades as today, routing past the EQ and the reverb (4), `key`, `mode` and `band()` from the manifest (5), the festival splice and the claps (6), the fallbacks (7), and `__qoti.audio.playing()` naming the track and whether it is recorded. Tests with an `OfflineAudioContext` or fakes; the e2e audio test expects a recorded track's request in a hamlet.
3. **E3, the era-aware director** (`director.ts`): Direction 1 to 3 and the festival tiers in 6, pure and tested across times of day, seasons, ranks and weather: the expected source, never the same piece twice running, both seats with one seed picking the same sequence, and Town and later ranks unchanged.
4. **E4, the town musicians** (`ambience.ts`, `scene.ts`, the engine's ambience voices): Direction 9 to 11, with tests for the places and hours, the quiet-gap rule, indoor muffling and the loop seam.
5. **E5, the recorded sounds** (the last wave; `tools/audio/` for the two kinds, `apps/client/src/audio/tracks.ts`, a new `sounds.ts`, `engine.ts`, `musicians.ts`'s `LoopVoice`, `22-quality.md` and `17-presentation.md` for what it changes):
   - **Contract** (additive): `TrackKind` gains `bed` and `shot`, and `Track` gains `sound` (the `AmbienceId` or `SoundCueId` it stands in for). Sounds live under `/audio/sound/` (`SOUND_BASE`), so `trackUrl` picks the base by kind; the file name stays `<era>/<id>.m4a`.
   - **The tool**: the manifest takes both kinds (license `ElevenLabs Sound Effects, Starter`). A bed is analyzed like a town loop (mono, loop points, no tonal gate); a shot gets a lead trim to its first onset and a tail trim where it has fallen 60 dB under its peak. The level is matched to the synth sound it replaces, which the tool renders (`renderAmbience`, `renderCue`, both pure) and measures the same way as the recording: integrated loudness for a steady bed, the loudest 400 ms (the momentary maximum) for a shot or a sparse bed. The gain puts the recording at the synth's loudness; `overrides.trim` (dB) adjusts it from the player's chair, and the analysis records what was matched. Gates: a bed within 10% of its requested length, a shot 0.3 to 8 s after its trims; loudness within 1 LU of the synth's after the gain and any trim (a bed whose peaks cap its gain may sit up to 2 LU under); a shot's true peak under -1 dBTP after the gain and the engine's own gain for it (0.8 for the bell, the raid horn and thunder, `FIREWORK_GAIN` for the fireworks, 0.4 for the rest), a bed's under 0 dBTP after its gain, which is capped there (a bed never plays above unity); no clipping in the download (flat tops, two or more samples in a row at the rail); no gap over 2 s inside a bed as it plays, after its gain (6 s for the sparse ones: anvil, hammer, owl, saw); a shot that falls away rather than stopping (at least 40 dB down at its tail trim, read where the sound ends, before the codec's padding); and the same kind of sound: its median frequency within a band the master writes in the entry (`source.asked.band`, Hz), so a wind take for the crickets fails, the class of miss the fields loop found (no band, no gate). A real recording that fails it for a good reason gets a master's override with a note (`overrides.sameKind`), like a key. Sounds are encoded mono like the town loops, into `apps/client/public/audio/sound/old/`, with their own generated `CREDITS.md` there; the music credits' wording changes to "on the owner's own account".
   - **Loading** (`sounds.ts`): a `SoundLoader` fetches and decodes a sound once at `RENDER_RATE` (32 kHz mono, the synth's rate) through an `OfflineAudioContext`, scales it by the manifest's gain once (so the play paths keep their levels), keeps the shots for the session (10 of them, about 3 MB) and at most `MAX_BEDS` (8, the voice cap) beds, least recently used first and never one in play. A file that fails is marked failed for the session. `soundFor(id, era)` returns the recording for a synth sound, the valley's era first and then any era's, or none. Only Old Age recordings exist, so they serve every era until an era brings its own.
   - **Shots**: the engine asks for all ten once the context runs. `cue()` and `cueAt()` play the recording when it is decoded and the synth otherwise, with the gains, limiter and ducking as today.
   - **Beds**: in `mix()`, a level whose bed has a recording plays it through a `LoopVoice` (two alternating sources, the seam crossfade, a random start) at the level's gain and pan, into the ambience bus. A recording not decoded yet is asked for and nothing plays until it arrives or `BED_WAIT` (3 s) passes; then the synth loop plays. A failed file gets the synth loop. A synth voice still playing when its recording arrives hands over: it fades out the usual way while the recording fades in. `LoopVoice` gains a playback rate, fixed for the voice (the crickets chirp slower on cool nights), with its stretches timed by it; a new rate starts a fresh voice and fades the old one. A bed voice counts as its id's ambience voice, so `MAX_VOICES` is unchanged.
   - **Inspection**: `playing()` marks each ambience level a recording plays (`recorded: true`) and lists the recorded shots ready.
   - **Tests**: the tool on synthetic audio (a noise bed's gain matched to a target, a shot's trims, the median gate failing a low rumble against a high chirp); the manifest test (every bed and shot names a real `AmbienceId` or untuned `SoundCueId`, one per era at most, files present, sizes in budget, licenses allowed); the loader and engine with fakes (a shot plays its recording once decoded and the synth before, the gain applied once; a bed plays its recording once decoded, the synth after `BED_WAIT`, the synth for a failed file, the handover, the rate); and the e2e audio test run once with `/audio/sound/` blocked (ambience and cues still play, no errors).
   - **Budgets** (`22-quality.md`): the recorded sounds under 5 MB; at most 8 beds decoded at once (about 31 MB at 32 kHz for 30 s loops).
6. **The master**: the generation and gates, the pre-screen, running E1's tool on the picks, integration, the spec, the board and the changelog, then the loop's checks.

## Acceptance criteria

- [x] A hamlet and a village play produced Old Age pieces at every time of day in every season; Town and later ranks play today's music (unit and e2e).
- [x] Each time of day has a brighter and a softer piece, never the same twice running; wet weather favors the softer one (unit).
- [x] A piece plays to its end when the hour turns, except when the festival begins (unit).
- [x] Chimes play in each track's key and mode (unit, against the manifest).
- [x] Festival dancers step on the recorded band's beat; at 22:00 the band finishes its phrase and plays its ending, at 1x, 2x and 3x (unit timing tests and a debug check).
- [x] Town musicians play only in the soundtrack's quiet gaps, from their places and hours, muffled indoors; loops have no audible seam (unit).
- [x] Every track is within 1 LU of its loudness target with true peaks under -1 dBTP after gain (the tool's check); a recorded piece lands within 2 LU of the composed music around it (preview stats).
- [x] A track that has not loaded in 8 s gives way to a composed piece, and a failed file never stops the music (unit, and an e2e run with the files blocked).
- [x] Budgets, added to `22-quality.md`: the Old Age music files under 28 MB (20 MB before the seasons' own pieces); at most three tracks decoded at once; audio main-thread cost under 1.5 ms an update (the existing e2e check).
- [x] A season's own piece comes up about twice as often as each everyday piece in its season, and never outside it (unit).
- [x] Each of the 24 untuned sounds plays its recording once loaded, at its synth sound's loudness within 1 LU (a bed whose peaks cap its gain up to 2 LU under), with the synth as the fallback for a file that is slow or fails; beds loop without a seam (the tool's check, unit, and an e2e run with the sound files blocked).
- [x] Every file listed with its ElevenLabs provenance, `CREDITS.md` generated, and the sources rule amended in `17-presentation.md`.
- [x] Typecheck, lint, unit tests, build, e2e and bench pass. (All here but the whole e2e suite, of which the audio spec passes; the whole suite passes on CI with [evglissin-hue/city-qoti#81](https://github.com/evglissin-hue/city-qoti/pull/81) before the merge.)
- [ ] The owner has heard the preview and played a day and a festival.

## The loop's checks

- **Dead-end hunt** (static and simulated): every era and time of day either has its two pieces or falls back cleanly; the manifest is complete; a simulated day at 1x, 2x and 3x never has two music sources at once; the festival's ending starts within one phrase of 22:00 at every speed; a blocked file still leaves music playing.
- **Player's chair**: a hamlet's first hour and a village's day at 1x and 3x, a festival at each rank, a rainy day, the camera parked by the tavern and the market through a gap, the music slider and mute, a letter's duck. Listen through the preview render, read `__qoti.audio.playing()`, and leave the final call to the owner's ears.
- **Rounds**: one or two rounds of review and fixes before the PR; the PR lists what each found.

## Out of scope

- A title theme, rank-up and era fanfares (after the 29 Dec reset).
- The Steam set (with I4) and the Bright Age set (with I5).
- Generating music while people play, and produced versions of each valley's own tune (the tune stays with the composer).
- Recorded versions of the tuned cues: they follow the music's key and mode, which the synth does and a recording cannot.

## Notes

- Prompts describe the sound. Prompts that name artists get refused.
- Starter rights cover an Indie Game made by an individual. If City Qoti ever becomes a company's game or passes the Indie Game revenue line, the music needs a plan that allows Studio Games within 60 days.
- The flow "City Qoti music jam (price checks)" on the owner's canvas holds two unrun price-check nodes from the jam; the tracks go on a new flow, "City Qoti: Old Age music".

## As built (2026-12-05)

The wave ran as four executors in worktrees (E1 to E4) and a fifth for the recorded sounds (E5), each reviewed and merged by the master, who generated every take, ran the tool on it, integrated and ran the loop's checks, then a sixth executor for the review round's fixes. The library is 48 files from ElevenLabs on the owner's Starter plan: sixteen pieces (the everyday eight and the seasons' own eight), two festival sets, six town loops, fourteen beds and ten shots. The music comes to 25.0 MB at 128 kbps (budget 28 MB; 96 kbps would make it about 18.6 MB) and the sounds to 3.8 MB. The account reads 29,996 of 40,000 credits used this month, 10,004 left until 29 Dec.

**The dead-end hunt.** Static: every Old Age time of day holds a brighter and a softer piece, every festival set its cuts and outro, every bed and shot a real sound to stand in for (the manifest tests); the Steam and Bright eras play the composed music (the director's tests). Simulated (`apps/client/src/audio/day.test.ts`): whole days of the real library through the real player at 1x, 2x and 3x, every season, a hamlet and a village, ordinary and festival days, files a second to load or never loading, fed as the engine is fed (the clock on the hour, the festival a tick behind it, the night hurried and the dusk lingering). No piece ever leaves without ending or fading, so two never play at full level together; music plays at least 40% of the day even with no file loading; on a festival day the band is on the moment the festival begins and its ending starts within a phrase (and the player's 0.65 s lookahead) of the festival's end. Three bugs planted in the player (a piece dropped without a fade, a piece cut 10 s early, an ending a phrase late) each fail it. It was first written with the festival on the hour and files loading at once, and passed; the player's chair then found the case it missed (below), and the test now feeds the player as the engine does and fails on `main`'s behavior (the band 27.6 s, 5.1 s and 47.7 s late).

**The player's chair.** A script plays a new hamlet (the first days guide's letter read and closed, as a player would) and the village fixture live in Chromium against the dev servers, logging each change of music and beds against the game clock (`__qoti.audio.playing()`), at 1x and then 3x, with a festival evening laid over the mirror from 16:00 (the sim's festival needs a planned site). In the hamlet the beds start on the synth and hand over to their recordings within 3 s, all ten shots load, and every piece is a recording that plays to its end: the spring morning, a 35 s gap, the afternoon anchor, the bright evening, then the festival set and the bright night. In the village the hammer and the murmur come and go with the hours, the spring afternoon plays, and the band is on at 18:00 at once. At the end of the festival the band gave way 12.1 s (hamlet, 1x) and 17.5 s (village, 3x) later, its phrase and ending played. No console errors, no failed requests, 0.11 ms of main thread an audio update (budget 1.5). One bug: in the hamlet the band came on 50 s after the festival began. The mirror's clock moves on the hour and the sim starts the festival a tick after the clock reads 18:00, so the update between closed the "soon" window and dropped the set readied at 16:00, and with nothing playing at that moment the band waited out the evening's gap (up to 90 s; a festival at 3x lasts about 47 s). It has been on `main` since P4G. Fixed: the window runs to the festival's end on a planned festival's day (`festivalFlags`), and the festival's start ends any quiet gap, as P4G meant. The software renderer here takes all four cores at the full window, so the chair ran in a 480 by 320 view at Low, where the game ran at about 60% of its real pace. The preview render (`npm run audio:old`): every recorded piece at its time of day's loudness (morning -18.0, afternoon -17.8, evening -17.7, night -19.9 LUFS, each 0.0 LU from its target), 0.1 to 1.8 LU from the composed pieces they replace, the town loops 2 to 5 dB under the music in the gaps.

**Review.** One round by a reviewer reading the runtime audio code against Direction 1 to 11 and task 5. It found the crowd clapping on over the village set's ring-out after its final chord, a loop stretch scheduled in the past that throws and leaves a bed silent for about 28 s after a main-thread stall, the festival set fetched and decoded again between sets, a ninth bed thrown away as it arrives, two endless loops on bad manifest data, and two hardening points (gain on every channel of a decoded sound, a second `stop()` that older WebKit threw on). All were real; an executor fixed each with a test that fails on the old code. The claps end on the final downbeat, and at an ending past the last cut they stay in time order. A stretch due after a stall starts just past now at its place in the loop, and one already over is skipped. The festival set stays loaded while the festival is on. The bed that just arrived is never the one evicted (the cap holds again at the next trim). The clap grid and the loop voice refuse a beat or a span that never advances. Every channel is scaled, and the second stops are guarded. On merging, the master folded the festival-start fix's flag into the executor's (one field), and started a due stretch 50 ms past now rather than at it, so the audio clock cannot pass its fade curves while it is scheduled.

**Checks.** Typecheck and lint pass. The unit suite passes: 497 files and 4,706 tests (3 skipped), the audio code's 14 files and 190 tests among them. The build passes. The bench passes every budget when run alone (the R1B growth night 1.24 ms, the lots' whole plan 4.1 ms, the R1 growth night 1.67 ms); its first run, beside the review round's tests, missed those three, none of which this cycle touches. The end-to-end audio spec passes on the merged code.

**End to end.** The audio spec passes 4 of 4 (the first piece recorded in a hamlet, the sliders, the blocked music and the blocked sounds). The full suite on one worker here ran 11 of 88 in 16 minutes (10 passed; photo mode failed under the load and passes alone in 1.1 minutes) and was stopped rather than left to its 50-minute limit; CI runs the whole suite in three shards on the pull request.

**Left for the owner.** The in-game listen: a day and a festival. The owner chose to hear it on the live site after the merge (2026-12-05), with anything they dislike fixed or taken again in a follow-up. Two beds to listen for: the hearth's biggest pop (10 LU over the synth's crackle, once every 29 s) and the owl. The music's size: 25 MB at 128 kbps, over the 20 MB first planned (96 kbps would have made it about 18.6 MB); the owner kept 128 kbps, so the budget is 28 MB.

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
- The seasons' own pieces (each with the anchor as its audio reference except the winter night, which goes without, like the everyday night pieces):
  - `old-spring-morning`: "Bright storybook folk for a spring morning in the village: a tin whistle and a fiddle playing a bouncy tune in 2/4 over strummed cittern and a light frame drum, 104 bpm, in A major. Fresh and sunny, like the first warm day after winter, with a playful lift in the middle."
  - `old-spring-afternoon`: "Gentle storybook folk for a spring afternoon among the blossoms: hammered dulcimer and harp sharing a sweet, songlike melody over soft nylon guitar, 80 bpm, in C major. Light and tender, unhurried from start to finish."
  - `old-summer-afternoon`: "Sunny storybook folk for a long summer afternoon: mandolin and wooden flute playing a bright, rolling tune over strummed guitar, plucked double bass and a light tambourine, 108 bpm, in E major. Warm and carefree, like a picnic by the river, with a call and response in the middle."
  - `old-summer-evening`: "A warm, slow folk air for a summer evening as the light lingers: a fiddle playing a sweet, singing melody over fingerpicked guitar and harp, with a soft cello underneath, 72 bpm, in G major. Golden and content, never sleepy."
  - `old-autumn-afternoon`: "Mellow storybook folk for an autumn afternoon as the leaves turn: fingerpicked nylon guitar and a low wooden flute in a wistful, gently swaying tune, with a soft cello, 70 bpm, in D minor. Warm and a little nostalgic, never sad."
  - `old-autumn-evening`: "A hearty harvest-supper folk tune for an autumn evening: fiddle and hammered dulcimer playing a sturdy, foot-tapping melody over strummed lute, plucked double bass and a frame drum, 88 bpm, in C major. Cozy and sociable, like a full table by the fire."
  - `old-winter-morning`: "Crisp storybook folk for a frosty winter morning: hammered dulcimer and tin whistle playing a sparkling tune over fingerpicked guitar and harp, with a light frame drum, 92 bpm, in D major. Cheerful and cozy, like breath in cold air and smoke rising from chimneys."
  - `old-winter-night`: "A hushed winter-night lullaby: a muted fiddle playing a slow, tender melody over soft harp and a faint cello drone, 60 bpm, in B minor. Still and peaceful, like snow settling on a sleeping village."
- The recorded sounds (Sound Effects v3, prompt influence 0.5). Beds, 30 s, loop on:
  - `old-bed-anvil`: "A blacksmith striking hot iron on an anvil in a village forge: ringing hammer blows in short bursts with pauses between, and the low crackle of the forge fire."
  - `old-bed-birds`: "Songbirds singing in garden trees on a fine morning: a blackbird, a robin and a few finches calling back and forth, close and clear."
  - `old-bed-crickets`: "A chorus of field crickets chirping in long grass on a warm summer night: a steady, gentle chirping, close and clear, nothing else."
  - `old-bed-crowd`: "A happy crowd at a village fair: many people chatting and laughing, children calling, footsteps on grass, a lively hubbub with no music."
  - `old-bed-frogs`: "Frogs croaking around a village pond on a spring night: a gentle, rhythmic chorus of croaks and peeps, close and clear."
  - `old-bed-hammer`: "A carpenter hammering nails into timber on a building site: steady knocks in short bursts with pauses, and the odd plank set down."
  - `old-bed-hearth`: "A wood fire crackling and popping in a stone hearth, close up, with the soft hiss and settle of burning logs."
  - `old-bed-murmur`: "Villagers chatting at a small market by day: a gentle murmur of voices, the odd laugh, footsteps and a cart rolling by, no music."
  - `old-bed-night-air`: "A very quiet night outdoors: a soft, slow rustle of leaves and grass in the dark, calm and hushed."
  - `old-bed-owl`: "An owl hooting in a tree at night: soft hoo-hoo calls with quiet pauses between, on a still, calm night."
  - `old-bed-rain`: "Steady rain falling on a village: raindrops pattering on roof tiles, leaves and puddles, a soft, even shower."
  - `old-bed-river`: "A small river flowing over stones: a gentle, steady babble and trickle of clear water, close up."
  - `old-bed-saw`: "A carpenter sawing timber with a hand saw: steady back-and-forth strokes in short bursts with pauses between."
  - `old-bed-wind`: "Wind blowing over open hills: soft gusts rising and falling, a gentle, airy whoosh with no rain."
- Shots, loop off, with the length asked:
  - `old-shot-bell` (5 s): "A big bronze town bell struck twice in warning, ringing out deep and resonant."
  - `old-shot-howl` (4 s): "A lone wolf howling at night: one long, mournful howl that rises and falls away."
  - `old-shot-festival-cheer` (3 s): "A village crowd cheering and clapping together: a short, joyful burst of cheers and whoops that settles quickly."
  - `old-shot-firework-launch` (2 s): "A small firework rocket launching: a quick hiss and a rising whistle as it climbs."
  - `old-shot-firework-thump` (2 s): "A firework shell bursting overhead: a single soft, deep boom."
  - `old-shot-firework-crackle` (2 s): "Firework sparks crackling and fizzling after a burst: a short sparkle of tiny pops."
  - `old-shot-raid-horn` (3 s): "A watchman sounding one long warning blast on a deep animal horn."
  - `old-shot-skates` (2 s): "Ice skates gliding on a frozen pond: two long strides with a crisp scrape of the blades."
  - `old-shot-thunder` (6 s): "A clap of thunder close by: a sharp crack that rolls away into a long, low rumble."
  - `old-shot-coins` (1 s): "A few coins dropped into a leather purse: a bright little jingle."
