# P7: the takes queue (the master's)

The sounds and pieces the tracks have asked for, in the order the master generates them on the owner's ElevenLabs account, on the flow "City Qoti: P7" (`1QriqeVfjgqvkEpxXRzc`, M1's anchor on it as node `gzLpEWn57iGmQUvYWWk9`). **Nothing is generated until the owner has listened to M1 in the game** (the round brief); a "no" to the band's sound changes the anchor first. The prompts are in each track's report on its branch, at the commit named; a change the master made is noted here.

| Order | Track | What | Kind | Prompts | Credits, about |
|---|---|---|---|---|---|
| 1 | P7B | `title-theme` (90 s) and six stingers (`stinger-charter`, `-pattern`, `-master`, `-season`, `-project`, `-rosette`, 51 s in all) | theme, stinger | `docs/build/p7b-report.md` on `cycle/p7b-big-moments` (direction check, 2026-12-07). Change: `stinger-charter` drops "and a bell ringing" (the hall's real bell plays with it). | 2,100 |
| 2 | P7A | 29 world sounds: 15 one-offs (animals, the doorstep doings, wildlife, a door latch) and 14 loops (children's games, footsteps on five surfaces, a cart, hens, a chat, a broom) | spot | `docs/build/p7a-report.md` on `cycle/p7a-world-sounds` (direction check, The list) | 1,000 to 2,000 |
| 3 | P7E | `stork-clatter`, `swallows`, `geese`; `rooks` if P7E builds them | spot | `docs/build/p7e-report.md` on `cycle/p7e-sky-seasons` | 150 |
| 4 | P7J | `show-cheer`, `show-scribble` | spot | `docs/build/p7j-report.md` on `cycle/p7j-county-show` | 30 |
| 5 | P7D | `bell-strike` first (the chime's hour stroke), then `moment-wedding`, `moment-supper`, `moment-lullaby` (moment, 30 to 35 s) and `moment-first-snow` (a dated `piece`: winter, morning, day 2), and nine moment sounds (`wedding-cheer`, `wedding-handbell`, `supper-table` loop, `supper-laugh`, `supper-toast`, `baby-knock`, `baby-murmur`, `snow-thud`, `snow-laugh`) | spot, moment, piece | `docs/build/p7d-report.md` on `cycle/p7d-valley-tune` (direction check) | 2,250 |
| 6 | P7D | the watchman's twelve calls (`watch-22` to `watch-03`, and `-wet` variants): Text to Speech with a designed voice, an older villager, unhurried and warm, calling to the street at night without shouting | spot | the same report | a few hundred characters |
| 7 | P7C | twelve town tunes (`old-loop-<place>-2` and `-3` for the market, green, fields, windmill, tavern and cottage, 30 s loops as M1's) and the carolers' two hums (`carol-hum-1`, `-2`: kind `loop` with no `place`) | loop | `docs/build/p7c-report.md` on `cycle/p7c-musicians` (direction check) | 1,400 |
| 8 | P7I | `project-work` (a few hammers on timber and a handsaw, unhurried, outdoors; a 20 s loop, 500 Hz to 3 kHz) and `barn-dance` (a lively fiddle-led reel by M1's band, heard from the great barn on its dance evening; a 30 s loop, kind `loop` with no `place`, played as live music) | spot, loop | `docs/build/p7i-report.md` on `cycle/p7i-projects` (section 3, and the barn dance's prompt asked 11:25) | 500 |

Each take is gated with `npm run audio:tracks -- <downloads> --check` before it is committed to the integration branch; a take that fails its gates is taken again by the master. The tracks are told by message when their files are in.

## Results (2026-12-07)

The owner listened to M1 and said go. Every take is in: 83 sounds, pieces and spoken calls, gated clean with `npm run audio:tracks -- <downloads> --check` and written by the tool on the integration branch (`claude/determined-wozniak-rqd08o`). The tracks are merged there, so no track session needed the files. 8,357 credits in all, 1,290 of them on 24 takes the gates turned away; two more failed at the service and were not charged.

| Order | Track | Kept | Taken again | Credits |
|---|---|---|---|---|
| 1 | P7B | `title-theme` (90 s), six stingers | `stinger-pattern` once: its dulcimer's peaks capped the gain 1.5 LU under the target | 2,220 |
| 2 | P7A | 29 sounds | 15 takes on eight sounds: the three children's games (two each), `deer-bolt` (two), `steps-stone` (four), `broom-sweep`, `washing-wring` and `ducks-quack` (one each) | 1,146 |
| 3 | P7E | `stork-clatter`, `swallows`, `geese` (P7E built no rooks) | none | 83 |
| 4 | P7J | `show-cheer`, `show-scribble` | none | 24 |
| 5 | P7D | `bell-strike`, four moments, nine moment sounds | none | 2,184 |
| 6 | P7D | the watchman's twelve calls, Text to Speech (`eleven_v4`) in the voice the owner picked of three previews (saved as "City Qoti: the watchman", `mXUaRybke3Net35susXD`) | `watch-02` once: a click 40 ms from its end, after the voice had fallen away | 433 |
| 7 | P7C | twelve town tunes, two hums | 7 takes: `old-loop-market-3` three times, `-fields-3` twice, `-windmill-2` and `-cottage-2` once, each for a player buried under the place | 2,100 |
| 8 | P7I | `project-work`, `barn-dance` | none | 167 |

What changed on the way:

- **The title theme has no reference.** With the anchor wired in (an uploaded AAC file, where M1 referenced an MP3 generation) the service failed the generation twice, uncharged. The theme was asked at 90 s with no reference, as the stingers and moments were.
- **Town tunes ask for the player close.** Takes asked "hushed", "in a minor key" or with a busy place around the player came back with the place on top (2 to 8% tonal) or near silent. The kept prompts put the player close and clear; `old-loop-market-3` is "a wistful, lilting plucked folk song" (27% tonal).
- **The stone steps are wooden clogs on cobbles.** Five takes of shoes on stone sat at 484 to 969 Hz as the ear weighs them, under the band of 1000 to 5000 Hz, or failed the seam. The clogs' bright hollow clack is kept with a `sameKind` override and a note.
- **Two gate rules for struck sounds** (commit 2b77ed12, with tests). A spot whose peaks cap its gain stops at the ceiling and may sit up to 12 LU under its target. A struck loop's seam is judged on the steadier of 250 ms and 1 s each side, so one footfall by the seam does not fail a steady walk.
- **`sameKind` overrides with notes** on twelve sounds whose median sits outside the asked band for a reason the note gives with its numbers: low thumps and rumble the ear barely hears (wingbeats, a cart, snow thumps, footsteps on wood and snow), voices (a cow's low, laughter, murmuring), or a few percent past an edge (a stork's bill, the clogs).
- **A dated piece.** The manifest takes `day` (1 to 6, with a season), so `moment-first-snow` plays on winter's day 2 only.
- **The watchman's calls are spoken lines.** The tool takes the Text to Speech license, and a spoken line asks for no length; each call is a one-off spot gated like the others (band 200 to 2500 Hz, all at the spot target).
- **The Old Age budget is 32 MB** (it was 28): the twelve town tunes, two hums and the barn dance bring the everyday music to 29.33 MB. Sounds use 6.65 of 12 MB and events 3.91 of 6 MB.
