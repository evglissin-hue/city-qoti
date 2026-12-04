# P5C: Volume on flat ground, restrained

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Fable. **Branch**: `cycle/p5c-ground` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A, P5B, P5D to P5H.

## Goal

The owner, 2026-12-04: "grass/meadows look very nice, actual grass adds volume to flat planes. we can do more of similar stuff, just don't overdo it :)", and on this track: "pls ask fable to apply visual taste as much as poss ... that applies to volume on flat ground in general."

When this track is done the flat planes that still read as paint (garden beds, fields between harvests, the edges of paths, where walls meet the ground, the river's banks, the ground under autumn leaves and winter snow) read as real surfaces with a little body, the way the meadow does, without clutter: a viewer should feel the ground is richer and not be able to say what was added.

## What exists

- The meadow carpet (`render/layers/meadow.ts`, V2B): one triangle a blade, 50 a tile, built in the vertex shader from the painted ground's textures, near the view only (none on Low). This is the bar the owner likes. P5D owns `meadow.ts` for the wind; do not change its look.
- The painted ground (`render/ground.ts`: color and data textures, one texel a tile; roads, doorsteps, field furrows, crops, desire paths), worn paths, cobble aprons and puddle memory (`render/groundPaths.ts`, V3A), roads and door walks painted by the ground shader (`render/layers/roads.ts`), ground AO (`render/groundAo.ts`).
- Nature scatter (`render/layers/nature.ts`, C3D-1): grass tufts and wildflowers on open ground, bushes and ferns at the forest's edge, mushrooms and logs in the woods, reeds at the water line, rocks on stony ground, all from seeded hashes.
- Fields (`render/layers/fields.ts`: wheat by growth stage, one instanced mesh a stage), garden beds and farms (`packages/content/src/buildings.ts` `garden-bed`; kits `packages/art/src/kits/{fields,garden,gardens,farms}.ts`), water (`render/layers/water.ts`: shallows, foam, ripples).

## Taste first

Restraint is the brief. Each addition must earn its place at the default camera and close up; prefer one convincing touch over three noisy ones; if a change reads as added detail rather than as the ground itself, pull it back. The Painted Miniature (`17-presentation.md`) is the look: soft, harmonious, a model village under a warm lamp. Shoot, compare with the befores, and cut what does not help.

Candidates (choose, shape and drop with your own judgment):

1. **Crops with body**: garden beds and kitchen gardens with cabbage heads in rows, bean poles with vines, pumpkins lying out in autumn; fields with ears that have weight, stubble and stooks or bales after harvest, bare furrows in winter with a little frost.
2. **Verges**: where a path meets grass, tufts leaning over the edge and a line of slightly longer grass and flowers, so paths sit in the ground instead of on it.
3. **The foot of walls**: a skirt of small tufts, a few stones and a little moss where a wall meets the ground (outside the building, at its footprint's edge).
4. **The river's edge**: pebbles and a few stones on shallow banks, lily pads in slow water, the reeds' clumps given a little more variety.
5. **Seasonal ground**: autumn leaves gathering in corners and against walls and fences (more under trees); snow with body against walls and fences in winter, the paths trodden through it.

## You own

- `apps/client/src/render/layers/{nature,fields}.ts`, a new ground detail layer or two (for example `render/layers/groundDetail.ts`, one registry line each), the ground's wear and paint where your additions need it (`render/ground.ts`, `render/groundPaths.ts`, the roads layer's verges), the non-tree parts of `packages/art/src/kits/nature.ts`, `kits/{fields,garden,gardens,farms}.ts` (crop parts), their tests
- shots `docs/build/screenshots/p5c-*`

Shared: sway uses the one wind (`render/wind.ts`: `windUniforms(env)`, `WIND_GLSL`, `qGust(xz, uTime)`); P5D owns the meadow and the wind's feel. P5B owns trees, bushes, hedges and the forest floor under the canopy. P5F owns what stands on a building or its plot (laundry, doorsteps, shutters, ivy on walls).

## Tasks

1. **Before**: a kitchen garden and a field close and mid; a path through grass close; a wall's foot close; the river's bank close; the village mid; in summer, autumn and winter; day and golden hour; Medium and a few High; Low at the opening camera; triangles and draws.
2. Prototype the strongest candidate close and mid; **direction check** to the master with the shots. Then the rest you keep, each shot and compared before moving on.
3. Tests: placement rules (nothing on roads, under buildings or in water unless it belongs there; seeded, the same on both seats), budgets.
4. **After**: the same shots (`p5c-after-*`), a before and after sheet, triangles and draws on Low, Medium and High.

## Acceptance criteria

- [ ] Beside the befores, the ground reads richer and more real in the places above, with no clutter; the owner's meadow untouched.
- [ ] Medium within 300 draws and 3 M triangles in the grown village; Low at the opening camera within 10% of today's (most additions are near-only and absent on Low); at rest the still frame holds.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.
