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

## As built

**The rule I worked to**: an addition must read as the ground itself, in the ground's own colors and forms, never as props set on it. Two candidates failed that and were cut; two were already done by earlier cycles and left alone.

**Kept**

- **Wheat with body** (`packages/art/src/kits/fields.ts`, `render/layers/fields.ts`): a tile is blades and ears built from the meadow's own blade primitive (`grassBlade`), not four-sided spikes: sprouts, green blades, a turning stand with small ears, a ripe gold one whose ears nod. Tiles turn a quarter where the field runs north to south so the stalks stand on the ridges the ground paints (`fieldRowsAlongX` in `ground.ts`, the one rule for both). A material of its own (`createCropMaterial`) bends the crop with the one wind (`qGust`) on `env.staticTime`, so a gust rolls over the wheat as over the meadow and a resting view draws no wheat frames. The ground paint closes over the furrows from about half grown (`qFieldColor`), with the rows left as a soft shade, so a ripe field reads as one mass on every preset. A bare tile (crop 0) from autumn until the spring plough is stubble, and about one in six carries a stook (`STOOK_EVERY`). The Low preset draws a cheap tile.
- **Garden beds that grow** (`kits/workplaces.ts` `vegetablePlot`, `render/kitGeometry.ts`): the bed makes nothing (R1), so its progress never moved and it drew bare soil with pin-prick sprouts all year. Its growth now follows the season on screen (`BED_GROWTH`: sown, half grown, ripe, bare), and the crops have body: beans on three pole wigwams at the back (the poles stand all year), cabbages with a pale heart, squash leaves with pumpkins lying out when ripe.
- **Market rows** (`kits/farms.ts` `marketGarden`): a row is a run of overlapping leafy mounds in its own hue; it was one flat slab of color.
- **The verge** (`render/layers/meadow.ts`): paths and lanes are painted narrower than their tile, and the carpet stopped at the tile's edge and faded toward it, so a path lay in a bald strip a tile and a half wide. A path's or lane's tile now keeps the carpet; the vertex shader clears the blades off the trodden band and shortens them beside it (`vergeAmount` is the same sum on the CPU, for the test). No new geometry kind, no new draw: the same grass in more places, so the owner's meadow is untouched in look.
- **The river's edge** (`render/layers/nature.ts`, a `pebbles` kit in `kits/nature.ts`): on earth banks only (the town's bank is dressed stone), small shingle in the sand's own warm grays lies just above the water, in stretches; on about a third of a reach reeds stand in clumps at the waterline itself (`waterline` finds it), a shade deeper than before so a clump sits in the bank. Most of the bank stays bare.
- **No ferns on mown lawns**: a lone bright fern beside an orchard tree read as litter.

**Tried and cut**

- **Tufts along paths** (the first verge): grass and meadow tufts lined the path as a dotted row of bright stars. They read as props, the exact clutter the brief warns of. The carpet's own blades replaced them.
- **A skirt of tufts at the foot of walls**: four tufts against a plinth were neither harmful nor convincing, and the village is already busy. A wall's foot is left as it was (the ground AO already seats it).

**Left alone on purpose**

- **Autumn leaves and winter snow**: P3C already gathers leaves in the sheltered places and C5E drifts snow against walls and treads the paths through it, as paint. More would be scatter on top of what works. Winter gets its body from what now stands through the snow: stubble, green wheat, the bean poles.
- **Lily pads**: there since V1C.

**Numbers** (the grown village, summer, 1440 x 900, a full moving frame; before is the integration branch at `15f45726`)

| Preset | Camera | Draws before, after | Triangles before, after |
|---|---|---|---|
| Low | opening (60 tiles) | 80, 80 | 0.382 M, 0.375 M |
| Low | village (70) | 75, 75 | 0.425 M, 0.418 M |
| Low | street (12) | 104, 104 | 0.351 M, 0.345 M |
| Medium | opening | 130, 130 | 0.762 M, 0.782 M |
| Medium | village | 127, 127 | 0.775 M, 0.794 M |
| Medium | street | 98, 101 | 0.459 M, 0.473 M |
| High | village | 125, 128 | 1.951 M, 1.989 M |
| High | street | 84, 88 | 0.589 M, 0.607 M |

Low is a little cheaper than before: the cheap wheat tile is 120 to 160 triangles by stage, where the spikes were 192 to 384. A near tile is 320 (sprouts), 360, 576 and 792 (ripe); stubble 186, a stook 132. The fixture's 55 tended tiles went from 12.5 k to about 21 k triangles on Medium. At rest over the field the view settles to `idle` and the fields layer adds no static change after its first build.

**Tests**: `packages/art/src/fields.test.ts` (stages grow, stay on the tile and the ridges, budgets, the same tile every time), `render/layers/fields.test.ts` (stages, row direction, nothing on a road, a building or water, stubble by season, stooks seeded), `render/layers/nature.test.ts` (the waterline, shingle on dry sand and reeds at the water and never midstream, none on a town bank, seeded, ferns off lawns), `render/layers/meadow.test.ts` (the carpet keeps path and lane tiles and drops streets; the verge's band).

**Shots**: `docs/build/screenshots/p5c-before-*` and `p5c-after-*` (garden, field, path, wall, bank, village; close and mid; summer, autumn, winter; 11:00 and 18:00, and 22:00 in summer; a few on High and Low, after only), the sheet `p5c-before-after.jpg`, and the direction check's `p5c-proto-*`. `apps/client/e2e/p5c-shots.mjs` takes them (it paints four growth stages across the field in the client's Mirror, and prints console errors: a shader that fails to compile only logs, and the carpet vanished unseen once while I worked).

**Edits outside my paths**: `packages/art/src/kits/workplaces.ts` (the vegetable plot's crops: the garden bed's kit lives there); `apps/client/src/render/kitGeometry.ts` (`vegetable-plot` joins the seasonal kits; a bed with no methods grows by season); `apps/client/src/render/layers/buildings.ts` (one line: the draw season follows `env.shown`, so a pinned season shows on orchards and beds too); `apps/client/src/render/layers/meadow.ts` and its test (P5D's file: `keepsTile`, the verge constants and `vergeAmount`, and one block in `qBlade` after the `blocked` test; nothing in the sway lines P5D is changing); `packages/art/src/kits/index.ts` and `packages/art/src/index.ts` (registry and export lines); `apps/client/e2e/p5c-shots.mjs`.

**For a later pass**: the stage of a field changes in whole tiles (a growth band edge is a straight line); the reeds' kit itself (leaf dabs like small stars close up) could take P5B's eye when the bushes are redone.

