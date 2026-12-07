# P7: the takes queue (the master's)

The sounds and pieces the tracks have asked for, in the order the master generates them on the owner's ElevenLabs account, on the flow "City Qoti: P7" (`1QriqeVfjgqvkEpxXRzc`, M1's anchor on it as node `gzLpEWn57iGmQUvYWWk9`). **Nothing is generated until the owner has listened to M1 in the game** (the round brief); a "no" to the band's sound changes the anchor first. The prompts are in each track's report on its branch, at the commit named; a change the master made is noted here.

| Order | Track | What | Kind | Prompts | Credits, about |
|---|---|---|---|---|---|
| 1 | P7B | `title-theme` (90 s) and six stingers (`stinger-charter`, `-pattern`, `-master`, `-season`, `-project`, `-rosette`, 51 s in all) | theme, stinger | `docs/build/p7b-report.md` on `cycle/p7b-big-moments` (direction check, 2026-12-07). Change: `stinger-charter` drops "and a bell ringing" (the hall's real bell plays with it). | 2,100 |
| 2 | P7A | 29 world sounds: 15 one-offs (animals, the doorstep doings, wildlife, a door latch) and 14 loops (children's games, footsteps on five surfaces, a cart, hens, a chat, a broom) | spot | `docs/build/p7a-report.md` on `cycle/p7a-world-sounds` (direction check, The list) | 1,000 to 2,000 |
| 3 | P7E | `stork-clatter`, `swallows`, `geese`; `rooks` if P7E builds them | spot | `docs/build/p7e-report.md` on `cycle/p7e-sky-seasons` | 150 |
| 4 | P7J | `show-cheer`, `show-scribble` | spot | `docs/build/p7j-report.md` on `cycle/p7j-county-show` | 30 |
| later | P7C, P7D | the musicians' tunes and the carolers' hum; the hour's strike, the four moment pieces, the watchman's lines | loop, moment, spot | their direction checks (not in yet at 01:45) | per the round brief's plan |

Each take is gated with `npm run audio:tracks -- <downloads> --check` before it is committed to the integration branch; a take that fails its gates is taken again by the master. The tracks are told by message when their files are in.
