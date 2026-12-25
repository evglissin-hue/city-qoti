# P14: Ten small things

**Iteration**: after V9 and E1. **Wave**: serial (one master). **Branch**: `cycle/p14-audit-fixes`.
**Depends on**: [#106](https://github.com/evglissin-hue/city-qoti/pull/106). **Runs alongside**: nothing.

## Goal

An audit of everything that landed with #106 (V7, V8, V9 and E1) found the round healthy and ten flaws in it. The owner, 2026-12-25: "go ahead and fix everything." When this is merged none of the ten is there, and where one stood for a class of mistakes a test looks for the class.

## You own

Everything the ten touch. No contract, no saved state, no content row but one number (`OAK.reach`).

## The ten

| | What was wrong | What it does now | Held by |
|---|---|---|---|
| 1 | T turned the card and tipped the camera about five degrees a press, adding up: the camera listens to the window on its own | T is the card's; F and G tilt; the camera answers only to its own keys (`CAMERA_KEYS`) | `app/keys.test.ts`: every key has one use, across the camera, the valley and the books |
| 2 | "18 gaps this evening" opened a tooltip 922 px tall over the town's name and purse | The row tells three and counts the rest (`gapsInBrief`); any tip prints five lines and a count (`tipLines`) and at most 60 percent of the window | `tips.test.ts`, `alerts.fold.test.ts` |
| 3 | A fog day hid streets, yards and lots from the default camera all day long, with a zoning tool out as well | `fogAt`: thick from dusk to eight, a veil from half past ten; `setWorking`: three tenths of it while a tool is out | `air.test.ts` |
| 4 | Each workplace's yard was an octagon with ruled edges, and in snow a pale slab on blue drifts | `groundPatch` is a low crown that runs out into the turf in a wandering, scuffed rim; under snow it sinks (`KIT_SINK_VERTEX`) | `surface.test.ts`, the kits' budgets |
| 5 | The oak wants a clear square of five tiles within 24 of the hall. The project's own Town of 406 has none, so its oak never came and nobody was told why | `OAK.reach` 44: the nearest there is | `duets/oak.test.ts` |
| 6 | The title loaded 1,233 KB of script (758 before #106): Settings brought the renderer through "Measure this laptop", the menu brought the sim through the solo room and the debug fixture, and the packages did not say that a build may leave out what nobody uses | 232 KB. Those three load when asked for, and the four packages say `sideEffects: false`. The one import for its effect alone (`supplies/gapChecks.ts`) is a call by name now, since a build would have dropped it without a word | `firstLoad.test.ts` |
| 7 | The hill's turn and the meeting's seal were about 20 dB under the other sounds through a laptop's speakers, which give nothing under 180 Hz | The grit and the brass carry them: 14 and 13 dB up there, and a hand and a stamp 3.5 | by measure only (below) |
| 8 | The note on what is new showed three days at most, so whoever had been away since V7 never read that Settings can soften the ink | The newest day is written out and up to six before it are folded under their dates | `whatsNew.test.ts` |
| 9 | The card's lines ended in dots in windows about 1,180 to 1,265 px wide | A narrow card takes a third line | |
| 10 | The small map was summer green under snow | It is painted in the season's colors, with ice on a frozen river | `village.test.ts` |

And two found on the way: "The hall opens at two in two days", and a stamp that lay over the first line of Tobias's letter.

## As built (2026-12-25)

- **The slimmer build is the same game.** `sideEffects: false` lets a build drop files, so the sim worker of the production build replayed the grown village and the Town for three quarters of a day each to the same hash as Node (`__qoti.runSnapshot`), besides the browser tests, which run on the unbundled client.
- **Loudness** was read as the loudest 400 ms after a high pass at 180 Hz (a small laptop's speakers), with each cue's own gain: the hill's turn from -45.9 to -31.6 LUFS, the seal from -44.7 to -32, where the middle of all cues is -23.6. Nobody has listened to them yet.
- **Not here**: the evening walk's variety and the card's wording (what to do first, the wit second), which the audit put after an evening's play by two people; the preview builds that fail on Cloudflare for every pull request (the reason shows only in its dashboard); the site going live before the checks are done.
