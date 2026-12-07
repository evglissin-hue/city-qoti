# P7E report: sky and seasons

## Direction check (2026-12-07)

The stork and the moon are in. Sheet: `docs/build/screenshots/p7e-check-sheet.jpg` (the stork pair by day and clattering at dawn, the harvest moon rising, spring's silver full moon, a waning and a waxing moon); the harvest moon full size in `p7e-check-night-harvest.jpg`. Befores are `p7e-before-*` (same script, `apps/client/e2e/p7e-shots.mjs`).

**One thing I found that shapes the whole night sky.** From the play camera the sky dome is almost never on screen. Even at street level (4.5 tiles, the lowest tilt) the view tops out about 7 degrees over the horizon, and the horizon layer's haze curtain (opaque, the sky's horizon color) stands to about 10 degrees. So what the player sees as "the sky" is the curtain, and the old moon (69 degrees up) and the old stars (from 6 degrees up) were never visible in play. What I did:

- The moon and the stars are one shared piece of GLSL (`SKY_LIGHTS_GLSL` in `layers/sky.ts`) drawn by the dome and by the curtain (`layers/horizon.ts`, a few lines: only where the curtain's haze passes 0.86, so never on the hills). The hills stand in front, so the moon rises and sets behind them.
- The moon's path is a low arc: it tops out at 5.4 degrees (the harvest moon 4.6), which is inside the street view and above most of the hills. The stars are now small round points down to the hills instead of sparse cells high up.
- Wider cameras (from about 8 tiles out) see no sky at all, as today. If you want more sky in play, that is the camera's gaze lift (P6C), not mine; say so and I will leave room.

**The moon** (`render/moon.ts`, pure, from the calendar the Mirror shows):

- A 12 day cycle, two a year: full at midnight after day 3 of spring and autumn, new after day 3 of summer and winter.
- It keeps real hours: a full moon rises as the sun sets and is highest at midnight; a waxing crescent hangs in the west after sunset; a waning moon rises after midnight and stays pale into the morning (a faint day moon shows).
- The phase is drawn on the disc (lit limb toward the sun's side, soft seas, a little earthshine, a halo by the lit share).
- Autumn's full moon, a day either side, is the harvest moon: lower, 1.45 times the size, amber all night. Any moon just over the hills is a little warm.
- The night's light follows it, gently: the key light is 20% down with no moon up and 13% up under a full one (`lightingAt(hour, moon)`), comes from the moon's side of the sky (kept 52 degrees high so shadows stay short), and takes a little honey under the harvest moon. More stars show on a moonless night.

**The storks** (`render/birdsPlan.ts` pure, `render/layers/birds.ts`, kit `packages/art/src/kits/birds.ts`):

- One pair, on one chimney: the oldest home (lowest building id) among those the valley's seed finds suitable (about one in three), so a house built later never takes the nest and it is the same chimney every year while the house stands. The nest stays all year; the pair is there from spring's day 2 to summer's day 5, one sitting low on the eggs from spring's day 4, one or two chicks' heads over the rim in summer.
- By day the mate spends seeded spells of an hour and a half (30 s at 1x) on the nest or soaring in wide circles over the house, leaving and coming back at the spell's ends. At dawn (5:15 to 7:30) the pair clatter in bouts, heads thrown back over their backs; the `stork-clatter` spot is published only while a bout is on, so the sound and the pose go together.
- Motion runs on the Mirror's tick, eased (so both seats see the same circle at the same place); only wingbeats and head turns use the local clock.
- Cost: the nest is one small draw (402 triangles), the pair three to four instanced draws (about 2,400 triangles with both on the nest). The nest and the pair show on Low too (swallows and geese will not).

**Already roughed in, for the done report**: swallows (summer dusk and after rain, low loops over open ground near the focus), geese (autumn, two days in three, one V crossing high over the valley in the morning or at dusk on the valley's own flyway), and the shooting star's plan (one night in four, one seeded tick, both seats).

**Next**: kites, weathervanes, sails and the clock's hands; icicles and frost; the shooting star's streak; tests; the after shots and numbers.

**Questions for the master** (I carry on with my reading of each):

1. The nest sits on a working chimney, so smoke rises through it on cold mornings. I think it reads as charming; the other way is to stop that one chimney's smoke in the effects layer (not my file). I leave it.
2. Weathervanes: I plan one instanced draw for all of them (a `vanes` anchor in `KitAnchors`, additive; the static rooster stays in the far make), rather than one mesh per building. The clock's hands likewise (two instances). The sails stay in the effects layer with one changed line for the wind.

**Sounds I need** (Sound Effects v3, spots; ids as the layer publishes them):

| id | Stands for | Prompt | Length | Loop | Band (median) |
|---|---|---|---|---|---|
| `stork-clatter` | The pair's dawn greeting on the nest | A white stork clattering its bill: a rapid hollow wooden knocking, like two dry sticks rattled together, starting slow, quickening, then slowing to a stop. Close and dry. No birdsong, no background. | 3 s | no | 1.5 to 4 kHz |
| `swallows` | Swallows skimming a meadow | A few barn swallows twittering as they fly: light, quick, liquid chirps and short rattling trills, sparse, with small gaps between. Close and clean. No other birds, no background. | 12 s | yes | 3 to 7 kHz |
| `geese` | A skein crossing the valley | A flock of wild geese calling in flight: a dozen birds, overlapping two-note honks, steady and unhurried. No wingbeats, no water, no background. | 10 s | yes | 0.6 to 2.5 kHz |
| `rooks` | Rooks in a bare tree in winter (optional; I build them last if the budget allows) | Two rooks cawing: hoarse, dry caws, a few each, unhurried. Close. No other birds, no background. | 3 s | no | 1 to 3 kHz |

**Edits outside my paths so far** (small, additive): `render/renderer.ts` (the light step asks the moon and passes it to `lightingAt`; 8 lines), `render/layers/horizon.ts` (the curtain draws the shared moon and stars), `app/debug.ts` (`__qoti.moon()`, `face()`, `birds()`, `birdsShow()`, `birdsSkip()`), one line in `render/layers/index.ts`, one export block in `packages/art/src/index.ts`.
