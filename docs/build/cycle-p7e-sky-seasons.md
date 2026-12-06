# P7E: Sky and seasons: birds, wind toys, winter up close, the night sky

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Fable. **Branch**: `cycle/p7e-sky-seasons` from the integration branch after P7.0. **Wave**: one, alongside P7A to P7D and P7F.

## Goal

P5 and P6 gave the valley a living ground: crops and grass that bend in the one wind, deer at the wood's edge, starlings at dusk. The roofs and the high air are still empty. The windmill turns at the same speed in a gale or a calm, the moon is a fixed disc that never changes, and winter has snow but no icicles. When this track is done:

- a stork pair comes back every spring to the same chimney;
- swallows skim the meadows on summer evenings, and geese cross high in a V in autumn;
- on windy days children fly kites over the green, the town hall's weathervane swings round, and the mill's sails turn with the wind;
- hard frost hangs icicles from the eaves and frosts the window panes;
- the moon goes through its phases, rises low and amber for the harvest, and now and then a shooting star crosses the sky for both players at once.

## What exists

- **The sky** (`render/layers/sky.ts`): stars as a hash grid twinkling on `uTime`; the moon a fixed disc and halo along `uSunDir`, the direction the lighting uses for it at night (`render/lighting.ts`), with no phase and no path of its own.
- **The one wind** (`render/wind.ts`): `windAt(weather, day, hour)` is pure and shared, and the renderer eases `env.windDir` and `env.windGust` toward it. Grass, crops, tree crowns, washing, chimney smoke, rain and snow, and cloud shadows follow it. The windmill's sails turn at a fixed `spinSpeed` of 0.6, and the festival bunting has its own sines.
- **Winter**: `uSnow` on upward faces (`packages/art/src/materials.ts`), snow on the ground and horizon, a frozen river with skate marks (`render/layers/water.ts`), breath near faces up close (`render/layers/agents.ts`). There are no icicles and no frost.
- **Birds**: songbirds, ducks and swans as critters (`render/layers/critters.ts`); the heron and the starling murmuration as wildlife (`render/layers/wildlife.ts`, a seeded `planWildlife`, none on Low). Nothing sits on roofs, and nothing flies high but the starlings.
- **The town hall** (every hamlet): its kit's clock face, hands that do not move and a static weathervane (`packages/art/src/kits/buildings.ts`). P5E's children's games (`render/doingPoses.ts`).
- **P7.0**: sound spots, for the birds' calls.

## Direction (the master's)

1. **Birds of the season**, each a shared plan from the Mirror (season, day, hour, the valley's seed), rare enough to delight, in the critters' and wildlife's family of art:
   - a stork pair on one chimney, the same house year after year while it stands, nesting from spring into summer, with bill clatter at dawn;
   - swallows in summer, low fast arcs over meadows and the river at dusk and after rain;
   - geese in autumn, a V high over the valley at morning or dusk, calling;
   - optionally a few rooks in bare trees in winter.

   Their calls are spots (prompts in your report).
2. **Things the wind plays with.**
   - Kites over the green on windy fair days in spring and autumn: a new children's game, a kite on a long line downwind of the child, bobbing with the gusts.
   - The town hall's weathervane, and any others you add on barns or the mill, swing to `env.windDir` with a little lag.
   - The mill's sails turn with the wind's strength, slow in a calm, never still while the mill works.
3. **Winter up close.** In hard frost, icicles hang along the eaves, more as winter goes on, dripping and thinning on thaw days. Window panes frost at the near make, more on cold homes. Both are seeded per building and cheap; at the far make, nothing.
4. **The night sky.**
   - The moon moves on its own path and goes through its phases on a cycle you propose (for example 12 days, two a year, with the full moon falling in autumn for a harvest moon that rises low and amber).
   - The night light follows the phase, gently.
   - A shooting star is seeded from the Mirror's day and hour, so both seats see the same one, on about one night in four.
5. **The town hall's clock** keeps the game's time with its hands (P7D's bell chimes beneath it).

## You own

- A birds layer (`render/layers/birds.ts`, one registry line) and its kit, the stork's nest; their spot lines; `render/layers/sky.ts` (moon, phases, shooting stars) and the moonlight's line in `render/lighting.ts`
- Kites (a new game: one line in `render/doingPoses.ts`'s game table plus your own module, since P7A adds sound lines to that file), the weathervanes, the clock hands and the mill's sails (the town hall and windmill parts of `packages/art/src/kits/buildings.ts`, and the line that spins the sails)
- Icicles and frost (kit materials or `render/nearDetail.ts`, with P6F's distance rule), tests, shots

Not yours: the chime's sound (P7D), wildlife and critters' existing animals, the wind's model (`render/wind.ts` stays as it is), the moments.

## Tasks

1. **Before**: a spring roofscape, a summer meadow at dusk, an autumn sky, a windy green, a frosty street at the near make, night skies through a cycle (Low and Medium numbers).
2. The stork and the moon first: the **direction check** with shots.
3. Swallows, geese, kites, vanes, sails, icicles, frost, shooting stars; the birds' call prompts.
4. Tests: plans pure and alike on both seats; the stork's house stable across years; phases follow the day count; a shooting star the same on both seats; kites only on windy fair days; nothing on Low that costs more than 10%; the still frame holds at rest.
5. **After**: shots by season, day, dusk and night; the sheet; the numbers.

## Acceptance criteria

- [ ] Storks, swallows and geese in their seasons, rare and alike on both seats, with their calls.
- [ ] Kites, weathervanes and sails answer the wind; the town hall's clock keeps time.
- [ ] Icicles and frosted panes in hard frost up close, nothing far.
- [ ] The moon's phases and path, a harvest moon, a shared shooting star.
- [ ] Medium within 15% and Low within 10% at the same cameras, the still frame holds; typecheck, lint and unit tests pass.
