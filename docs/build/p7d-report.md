# P7D report: the valley's tune, the town hall's bell, the watchman, music for the moments

## 1. Direction check (2026-12-07)

### Before: the listening log

`apps/client/e2e/p7d-listen.mjs` on the grown Village (`?debug&fixture=grown&audio&quality=low`), the camera 18 tiles over the town hall (130, 93), speed 3, `__qoti.audio.playing()` read every game hour and every few seconds through 08:00, 17:00 and 21:00. The fixture loads at day 2, 23:00, in spring rain whatever `season=` and `day=` say, so the day is day 3 and the moments were forced with `__qoti.moment` at 23:20 (night). `*` is a recorded bed.

| Clock | Soundtrack | Live | Ducks | Ambience | Spots |
|---|---|---|---|---|---|
| 07:00 | `old-spring-morning` | - | - | rain*, wind* | - |
| 08:00 to 08:2x | quiet gap, then `old-morning-gentle` from about 08:25 | - | - | rain*, wind*, hammer* | - |
| 09:00 to 12:00 | `old-morning-gentle`, then `old-morning-bright` | - | - | + murmur* | - |
| 13:00 | quiet gap | - | - | rain*, murmur*, hammer*, wind* | - |
| 14:00 to 15:00 | `old-spring-afternoon` | - | - | same | - |
| 16:00 | quiet gap | - | - | same | - |
| 17:00 to 17:20 | `old-afternoon-bright` | - | - | same | - |
| 17:27 to 18:00 | quiet gap | - | - | hammer stops at 18:00 | - |
| 20:00 | quiet gap | - | - | rain*, wind* | - |
| 21:08 | `old-evening-gentle` ends, a gap from 21:12 | - | - | rain*, wind* | - |
| wedding (forced, hall door 128.7, 94) | `old-night-bright` from 23:25 | - | - | night-air*, wind*, crickets* | - |
| supper (forced, tables 131, 124) | `old-night-bright` | - | - | same | - |
| first snow (forced, 121.5, 104.5) | `old-night-bright` | - | - | same | - |
| new baby (forced, 119.3, 66.5) | `old-night-bright` | - | - | + river*, frogs* | - |

What it says: the three chime hours pass unmarked (08:00 and 17:00 happen to fall in quiet gaps, 21:00 at a piece's end: good places for a bell); no spot is published anywhere yet; every moment plays under whatever piece is on (here a night piece under a wedding). The valley's own motif is never heard (only the composer would play it, and a Village plays recordings).

### The design

**The chime** (`audio/bells.ts`, pure, and `audio/bellSynth.ts`, the render):

- A spot provider (`bells`) publishes one music spot at the town hall when the game clock crosses 08:00, 17:00 or 21:00 (inside the first half hour, so a player who arrives at 08:20 still hears it). It latches on the audio clock (`q.now`) and stays published for the chime's whole length in real seconds, whatever the game speed, so the mixer never drops it halfway. `play: 'once'`, `music: true`, key `bells:chime:<day>:<hour>`.
- Heard valley-wide but soft at a distance: the spot sits at the hall within 30 tiles; beyond that it is placed 30 tiles from the camera on the line to the hall (true side, true pan), so it plays at that distance's level anywhere in the valley. Near the hall it is the live tune and the soundtrack gives way for its 10 to 15 s.
- It is not published while the festival is live (the band), during a raid, or on a storm day (thunder can roll at any moment, so the whole day is out). Also not in a hamlet without a town hall (no hall, no spot).
- The sound is one synthesized buffer per (variant, key, mode): the motif's opening (its notes up to beat 8, its first two bars: 4 to 8 notes) at 84 bpm on tuned church-bell partials (hum, prime, minor third, fifth, nominal, each a pair a hair apart, as the warning bell in `cues.ts`), an octave above the warning bell, degrees mapped into the music's key and mode (`SynthMusic`), rendered with an `OfflineAudioContext` (oscillators and decaying gains, so the main thread does no sample loops). Then, 1.5 s after the last note, the hour struck on the recorded `bell-strike` (fetched and decoded once; the synthesized warning bell a fifth lower and softer stands in until it exists or if it fails).
- Strikes: the hour on a twelve-hour clock (8, 5, 9) at 1.1 s apart, each stroke over the last one's ring. The brief says "capped at a few": I propose the full count (it is what a clock does, and the counts differ: 8, 5 and 9) with `STRIKE_CAP` as one constant; **master, say 4 if you want it capped** (then all three hours strike 4, which is why I lean to the full count).
- Once the clockmaker's story is finished (read from the Mirror's story views, `clockmaker` with its last step done), the chime plays the whole motif (16 beats) instead of its opening. Tested with a finished `clockmaker` view made in the test.
- `chimeNow(kind?)` exported for P7B's proclamation (and the debug hook): it latches a chime now, the opening or the whole motif, without waiting for the hour.

**The watchman** (`render/layers/watchman.ts`, `render/watchman.ts` for the pure route plan):

- A Village only (rank `village` and above), 22:00 to 04:00 game time, never on a storm day. His route is a seeded loop (hash of the valley seed and the day) through the main streets: the road tiles near the town hall and the high street, as a closed path of road tiles from the hall's door. His place is a function of the game tick (not the local clock), so both seats see him at the same spot; the lantern and the walk cycle are the only local-clock motion.
- A small figure with a long coat, a hat, a staff and a lantern (a warm light disc on the light map at night, as the lamps). Built from the figure kit P6G made, one instanced draw.
- Calls on the hour (22, 23, 0, 1, 2, 3) as a `once` spot at his place, range 16 (heard only near the camera), not music. On rain or snow nights the "mostly well" variants; in a storm he is not out at all.

**Music for the moments** (`render/moments.ts` and `render/layers/moments.ts` publish `moments` spots):

- Wedding air: a music `once` spot at the arch from the walk's start until the couple is through (about the piece's length; re-arms only on a new approach after 60 s).
- Harvest supper: the table song while folk are seated (18:00 to 23:00), `once`, `every: [60, 60]`: once per approach, at most once a minute.
- Lullaby: at the new baby's house on its first evening, 19:00 to 21:00, `indoor: true`, `once`.
- First snow: the director's first piece on winter day 2's morning (the dated piece: **master's director line**, see the asks). As a backup when the camera is at the snowmen after the soundtrack's piece has passed, nothing extra plays (one tune is enough).
- Each piece is `music: true`, so the mixer makes it the one live source and the soundtrack gives way and comes back; range 22, no floor (only near the camera).

**The moments' sounds** (spots, not music):

- Wedding: a cheer (`once`) and the hand bell (`every [6, 12]` while they walk out) at the couple's place.
- Supper: cutlery and murmur as a loop at the tables while seated, a laugh (`every [15, 40]`) and a toast (`every [60, 120]`).
- New baby: a knock and a murmur at the door each time a neighbor arrives (from the plan's `calls`), `once` per caller.
- First snow: snowball thuds (`every [3, 8]`) and children's laughter (`every [8, 20]`) round the snowmen while the children are out (07:30 to 11:30).

### Asks of the master (engine lines)

1. **The synth sound's seed**: `SpotPlayer.want` renders with `{ ...this.music, seed: this.seed }`, and `this.seed` is the player's own `Math.random()` seed (engine.ts line 251), not the valley's, so the chime would play a random valley's tune. Please let the music's seed through (`{ seed: this.seed, ...this.music }`, or construct the player with the valley seed on attach).
2. **One import** so the chime's synth sound registers in the engine's chunk: `import './bellSynth';` in `audio/engine.ts` (I add it on my branch as one line; move it where you like).
3. **The first snow's dated piece**: a director line that makes `moment-first-snow` the soundtrack's first piece on winter day 2's morning (the brief: "ask the master for the director's line").
4. The new baby's lullaby is a `moment` track played `indoor`; the moment loader keeps 3 decoded, which is enough for these four (only one plays at a time).

### What I need generated (please generate after this check)

Music, `eleven_music_v2_5`, M1's anchor (`old-afternoon-bright`) as the reference, kind `moment`:

| id | stands for | length | loop | prompt |
|---|---|---|---|---|
| `moment-wedding` | the wedding air as the couple walk out from the arch | 35 s | no | Instrumental folk wedding air for a small village band: a fiddle carries a bright, tender melody over fingerpicked acoustic guitar, upright bass and a light frame drum, a gentle walking tempo around 100 bpm, major key, joyful but unhurried; ends on a clean final chord that rings out, no fade-out. |
| `moment-supper` | the harvest supper's table song | 35 s | no | Instrumental harvest table song for a small village band: accordion and fiddle in unison over strummed guitar and a hand-tapped rhythm on a wooden table, a swaying 3/4 lilt around 110 bpm, warm, homely and a little merry; ends on a clean final chord that rings out, no fade-out. |
| `moment-lullaby` | a lullaby at a new baby's house on its first evening | 30 s | no | Instrumental lullaby: a soft solo nylon-string guitar with a quiet celesta doubling the melody, slow and tender around 66 bpm in 3/4, simple and hushed, gentle rubato; ends on a clean final chord that rings out, no fade-out. |
| `moment-first-snow` | the first snow's morning, a light harp miniature | 35 s | no | Instrumental miniature for solo concert harp with a few glockenspiel touches: light, sparkling arpeggios and a simple, wondering melody, around 84 bpm, major key, quiet and bright like a still winter morning; ends on a clean final chord that rings out, no fade-out. |

Sound Effects v3, kind `spot`:

| id | stands for | length | loop | band (median) | prompt |
|---|---|---|---|---|---|
| `bell-strike` | the town hall's hour stroke (round, softer than the warning bell) | 4 s | no | 150 to 600 Hz | A single stroke of a large bronze tower bell, struck once with a soft padded clapper: a round, warm hum and a long, smooth ring-out, close and clean, nothing else. |
| `wedding-cheer` | the guests' cheer as the couple come out | 4 s | no | 400 to 3,000 Hz | A small crowd of village wedding guests cheering and clapping warmly for a few seconds, then settling, close, outdoors, no music. |
| `wedding-handbell` | a hand bell rung as they walk | 3 s | no | 1,500 to 6,000 Hz | A small brass hand bell rung briskly a few times by hand, bright and clear, close, then a short ring-out. |
| `supper-table` | cutlery and murmur at the long tables | 20 s | loop | 800 to 4,000 Hz | Cutlery on plates, earthenware mugs set down and a soft, indistinct murmur of many people eating together at long wooden tables outdoors, steady, no single voice stands out, seamless loop. |
| `supper-laugh` | a table laughing | 3 s | no | 400 to 3,000 Hz | A table of grown-ups bursting into warm, easy laughter for a moment, then settling, close. |
| `supper-toast` | a toast | 3 s | no | 1,000 to 5,000 Hz | Several earthenware mugs and glasses clinking together in a toast, with a short, happy murmur, close. |
| `baby-knock` | a neighbor knocks at the new baby's door | 2 s | no | 200 to 2,000 Hz | Three gentle knocks on a wooden cottage door, close, nothing else. |
| `baby-murmur` | neighbors cooing over the baby | 4 s | no | 300 to 2,500 Hz | Two or three adults murmuring softly and cooing over a newborn, warm and indistinct, no clear words, close. |
| `snow-thud` | a snowball landing | 1 s | no | 100 to 1,000 Hz | A packed snowball hitting a wool coat with a soft, muffled thud and a little powdery scatter, close. |
| `snow-laugh` | children playing in the first snow | 4 s | no | 600 to 4,000 Hz | A few children laughing and squealing happily while playing in snow, close, short. |

The watchman's calls: Text to Speech with a designed voice (**an older villager, a man in his sixties, unhurried and warm, outdoors at night, calling out to the street without shouting**), kind `spot`, one-off, 2 to 4 s each, band 200 to 2,500 Hz. Twelve lines (six clear, six for a rainy or snowy night):

| id | line |
|---|---|
| `watch-22` | Ten o'clock, and all's well. |
| `watch-23` | Eleven o'clock, and all's well. |
| `watch-00` | Midnight, and all's well. |
| `watch-01` | One o'clock, and all's well. |
| `watch-02` | Two o'clock, and all's well. |
| `watch-03` | Three o'clock, and all's well. |
| `watch-22-wet` | Ten o'clock, and all's mostly well. |
| `watch-23-wet` | Eleven o'clock, and all's well. Damp, but well. |
| `watch-00-wet` | Midnight, and all's well, more or less. |
| `watch-01-wet` | One o'clock, and all's mostly well. |
| `watch-02-wet` | Two o'clock. All's well. Mind the puddles. |
| `watch-03-wet` | Three o'clock, and all's well enough. |

Credits (estimate): four pieces, 135 s at 15 a second, about 2,000; ten sounds about 150 and the loop 100; the twelve lines a few hundred characters. Music downloads about 2.3 min.

### Plan and order

1. The chime first (`bells.ts`, `bellSynth.ts`, tests: two seeds two tunes, in the music's key and mode, never during the band, a raid or a storm, the whole motif after the clockmaker), as it needs no takes.
2. The moments' spots and music (tests: once per approach, gives way, no two tunes over a simulated day).
3. The watchman (plan, layer, calls; tests: Village only, night only, not in a storm, same on both seats).
4. After: the listening log again, and a clip list for the owner.

## 2. Done (2026-12-07)

Everything in the brief is built and pushed on `cycle/p7d-valley-tune`. The As built notes are at the end of the brief and in `docs/spec/17-presentation.md` (Audio), with a `CHANGELOG.md` line.

### After: the listening log

Same script, valley, camera and speed as the Before log (`p7d-listen.mjs day`), day 3:

| Clock | Soundtrack | Live | Ducks | Spots |
|---|---|---|---|---|
| 07:00 | `old-spring-morning` | - | - | - |
| 08:04 to 08:20 | quiet gap | `bells:chime:50:8` | live | `bells:chime:open:8` |
| 08:21 on | `old-morning-gentle` (the piece waited for the bell) | - | - | - |
| 11:02, 14:05, 16:04 | `old-morning-bright`, `old-spring-afternoon`, `old-afternoon-bright` | - | - | - |
| 17:00 to 17:08 | `old-afternoon-bright` ducks out under the bell, then a gap | `bells:chime:50:17` | live | `bells:chime:open:5` |
| 17:42 on | `old-evening-gentle`, `old-evening-bright` | - | - | - |
| 21:06 to 21:29 | quiet gap | `bells:chime:50:21` | live | `bells:chime:open:9` |
| 21:57 | `old-night-gentle` | - | - | - |

The bell rings three times; the soundtrack gives way and comes back each time (at 17:00 it ducked a playing piece, at 08:00 and 21:00 it filled a gap). The moments and the watchman's calls publish their spots (seen in the 23:00 check: `watchman:call:49:23`), and will be heard once their takes land.

### Clips for the owner's ears

On the grown village (`?debug&fixture=grown&audio`), camera over the town hall (130, 93), game speed 3:

1. **08:00**: the chime (the motif's opening and eight strokes), then the morning piece starts at about 08:21.
2. **17:00**: the afternoon piece fades under the bell (five strokes) and the evening piece follows at 17:42.
3. **21:00**: the bedtime chime (nine strokes) in a quiet gap.
4. Any time: `__qoti.audio.chime()` (the opening) and `__qoti.audio.chime(true)` (the whole motif, as after the clockmaker's story).
5. **23:00**, near the watchman (he is out as the fixture loads, about (139, 87.5)): his round and lantern now; his call once `watch-23` lands.
6. After the takes: `__qoti.moment('wedding')`, `('supper')`, `('baby')` and `('snow')` with the camera at `__qoti.moments()[i].at`.

### Checks

Typecheck, lint, the build, client unit tests (200 files, 1,790 tests) and the audio e2e spec (4 of 4) pass. The providers are cheap: the bell's runs a few comparisons a mix, and the moments' reuses the plans the layer has cached. The watchman's round is planned once a night.

### Still with the master

1. The synth sound's seed in `SpotPlayer.want` (the chime plays a random valley's tune until it gets the music's seed).
2. The takes listed in the direction check, and the first snow's dated piece in the director.
3. `import './bellSynth';` in `audio/engine.ts` (added on my branch; move it if you like).
4. Strokes: the full hour now (8, 5, 9); `STRIKE_CAP = 4` if you prefer the brief's "a few".

## 3. After the master's answers (2026-12-07)

- Merged the integration branch (the synth seed fix, `52f15239`, and `p7-takes.md`). Strokes stay the full hour; `import './bellSynth'` stays in `engine.ts`.
- **The first snow's dated piece**, one line or block each in the master's files:
  - `audio/tracks.ts`: `Track.day?: number`, the day of its season (1 to 6) a dated piece plays on.
  - `audio/director.ts`: `MusicContext.day?: number`; in `chooseRecordedPiece` a piece with a `day` is a candidate only on that day, and a dated candidate not in `recentTracks` is chosen outright, so it is the phase's first piece that day.
  - `audio/engine.ts`: the music context carries `day: clock.day`.
  - Test: `audio/director.dated.test.ts` (winter day 2's first morning piece is it, then the others; no other day, season or phase plays it).
  - **For the library entry** (the master's tool): `moment-first-snow` lands as `kind: 'piece'`, `era: 'old'`, `season: 3`, `phase: 'morning'`, `day: 2`, not as a `moment`.
- Checks: typecheck, lint, the audio unit tests (19 files, 243 tests) and the moments' tests pass.
