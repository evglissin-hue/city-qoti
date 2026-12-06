# P6F: Near detail, the ground comes alive up close

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Fable. **Branch**: `cycle/p6f-near-detail` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A to P6E.

## The owner's words (2026-12-06)

> when view is closer, we can increase volume of plants, grass on the ground, etc... feel free to generalise that. can add some details too. have tokens. pls make it nice and tasteful though, that's most important

Earlier, on P5C's ground volume: "grass/meadows look very nice, actual grass adds volume to flat planes. we can do more of similar stuff, just don't overdo it :)", and on the trees and the flat ground: "pls ask fable to apply visual taste as much as poss".

## Goal

Today the ground holds the same density at every zoom: the meadow carpet is 50 blades a tile out to the preset's reach, and the nature scatter (tufts, flowers, ferns, pebbles, reeds) only shrinks away with distance. As the camera comes in (P6C is bringing it down to street level), the ground should grow richer: more and fuller grass, plants with more volume, and small details that only a close look earns. As the view comes in, the ground in sight shrinks, so the same budget buys much more detail per tile.

When this track is done a player who rolls the wheel in sees the lawn thicken into real grass with clover and a daisy or two, the meadow rise into seed heads and wildflowers that move in the gust, a scatter of pebbles and a few fallen leaves along a path's edge, moss and a dandelion at a wall's foot, needles and a mushroom under the pines; and none of it pops, clutters or repeats. It should feel like the miniature was always this finely made and the camera has finally come close enough to see it.

## What exists

- The meadow carpet (`render/layers/meadow.ts`, V2B; P5D owns its sway, P5C its verge lines): one instanced draw, a shared patch of 50 blades a tile, instances per open tile in chunks round the focus within `env.meadowCarpet` (Medium 30 tiles, High 60, none on Low), blades colored from the painted ground's textures (lawn and meadow amounts, flags) so carpet and ground read as one, faded with distance, hidden past a camera distance of 150. Its fill rule refills only while the view moves and trims at rest (the still frame holds).
- Nature scatter (`render/layers/nature.ts`, C3D-1; P5B's bushes and hedgerows, P5C's pebbles and verges): props from the map with seeded hashes, each with a camera distance where it shrinks away and a low level; never on roads, under buildings or round decor.
- The forest floor (`render/layers/forestFloor.ts`, P5B), crops and fields (`render/layers/fields.ts`, P5C), the painted ground (`render/ground.ts`: lawn, meadow, mown, worn paths, sand, mud).
- The camera: today's play camera stops at 12 tiles; P6C is taking it to about 4 to 5 tiles with the view tilting toward the horizon. To look close before P6C lands, use `__qoti.look(x, z, dist, turn, tilt)` with a distance of 5 to 12 and a negative tilt, or photo mode's free camera.
- The one wind (`render/wind.ts`, `qGust`): everything that bends, bends together.

## Direction (the master's)

Study macro photographs of an English lawn, a hay meadow, a lane's verge and a woodland floor, and close-up dioramas (model railway static grass, flock and tufts; tilt-shift miniatures). Then:

1. **A near-detail rule, general and shared**: a pure module (for example `render/nearDetail.ts`, unit tested) that turns the camera's distance into an amount (0 at the opening camera and out to about 35 tiles, rising smoothly to 1 at street level) and a ring round the focus (wider when farther, tighter when close), so the total stays bounded as the camera comes in. Layers opt in through it. Low stays as it is; Medium gets the ring; High and Ultra a wider, denser one.
2. **Grass with volume**: inside the ring the carpet thickens (up to about three or four times the blades), with varied heights, clumps and gaps from a soft noise, mown lawns short and even, meadows long with seed heads, worn ground near paths sparse; the same colors as the carpet beyond, so there is no seam.
3. **Plants with more volume**: the tufts, wildflowers, ferns, reeds and verges gain a fuller near level and a few more of them inside the ring (flowers in drifts, not dots).
4. **Small details, earned and in place**: pebbles and a stone or two on a path's edge, fallen leaves in autumn under deciduous trees, needles and cones under pines, a mushroom in damp shade, moss and a dandelion at a wall's foot or between flags, clover in lawns, a molehill in a field corner. Each by its habitat (the ground's paint, trees, walls, water), always sparse, never on a road's running surface, a plot, a field's crop, water or under decor.
5. **No pops**: detail grows in with distance (scale or dither), never switches; the ring follows the focus while the camera moves and holds at rest.
6. **The wind**: near grass and flowers bend with `qGust` like the carpet. If the nearest grass swaying at rest fits the idle budget (a small moving set right round the focus at street level), try it; otherwise the still frame holds as today.

Taste comes first: restraint, natural clumping and variety, the Painted Miniature's soft palette, nothing that reads as noise, a carpet, or a pattern. When in doubt, fewer and better.

## You own

- The near-detail rule (a new pure module), the meadow carpet's near density and near look (`render/layers/meadow.ts`; keep P5D's sway and P5C's verge lines), a near-ground layer for the small details if you add one (one registry line), the near ring of `render/layers/nature.ts` and `render/layers/forestFloor.ts` (more, fuller props near; the far behavior unchanged), the near look of crops if it pays, their kits in `packages/art` (one export line each), their tests
- shots `docs/build/screenshots/p6f-*`

Not yours: the camera and its levels for residents, buildings and trees, haze and depth of field (P6C); the countryside's hedgerows, walls, field tones and tracks (P6B: its ground paint drives your carpet, which is the point); the water and its wet edge (P6D); wildlife (P6E); the trees and the leaf-card mask (P5B, in a performance round now); audio (never).

## Tasks

1. **Before**: from the integration branch, a lawn by a cottage, a meadow, a lane's verge, a woodland edge and a wall's foot, at 12, 8 and 5 tiles (debug look with a low tilt), by day and golden hour, in summer and autumn; numbers at each distance on Medium (draws, triangles, `layer-cost.mjs street`).
2. The rule and the thicker grass first; **direction check** in `docs/build/p6f-report.md` with shots at 12, 8 and 5 tiles. Then the plants, then the small details, kept or cut by what the shots say.
3. Tests: the rule (monotone in distance, bounded instances, Low unchanged), placement (never on roads, plots, crops, water or under decor; the same on both seats from the Mirror and seeded hashes), no change at the opening camera, the still frame holds at rest.
4. **After**: the same shots, a sheet, the numbers (moving and idle at 12, 8 and 5 tiles; the opening camera unchanged).

## Acceptance criteria

- [ ] Coming in from 12 to 5 tiles, grass, plants and small details grow richer smoothly, tastefully and in place; at the opening camera nothing changes.
- [ ] Medium at street level within 300 draws and 3 M triangles together with P6C's near levels (aim for half of the headroom); Low unchanged; at rest the still frame holds.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

- **The rule** (`apps/client/src/render/nearDetail.ts`, pure; `nearUniforms.ts` binds it to a view): the near amount of a thing is 1 within 6 tiles of the eye and 0 from the preset's end out (18 tiles Medium, 20.5 High, 22.8 Ultra, none on Low; the new preset field `nearDetail` 0, 1, 1.3, 1.6), on the inverse of the distance. The detail in play lives in a disc from the camera's feet forward, half the reach across (about 250 tiles on Medium at the most), fading at its rim. Ranked things grow in one after another; Medium shows 72% of a set. A camera higher than the end draws and fills nothing.
- **Grass** (`layers/meadow.ts`, the `meadow-near` draw): 240 fine things a tile by rank over the carpet's own tiles and colors: curved blades in tufts, seed heads over meadow that ripen as the eye comes in, five-petal flowers on the grass top in the ground's drifts, clover mats and daisies in short grass; the carpet's broad blades slim as they come up. P5D's sway and P5C's verge lines are kept (the fine blades use both).
- **Small things** (`layers/nearGround.ts`, `packages/art/src/kits/nearGround.ts`): grit in stony stretches of a path's edge, dandelions, moss, autumn leaves near broadleaves, cones by pines, molehills. Eight small instanced draws, only inside the disc.
- **Cut or not done**: the nearest grass swaying at rest (the still frame holds instead); a fuller near level for the nature scatter's ferns and reeds and for the forest floor (the flowers in drifts came through the carpet's near patch instead, which costs one draw for everything); mushrooms (the nature layer already has them in the woods); anything on a plot (P5F's), so a cottage's wall foot gets moss only where it meets open ground.
- **Found on the way**: the first disc sat ahead of the camera and faded exactly where the eye was closest; it now starts behind the camera's feet (a test holds it there). An even scatter of fine upright blades in short grass read as stubble; tufts fixed it. Seed heads appearing at the disc's fringe read as a band of straw flecks at 12 tiles; they now ripen with the near amount.
- **Edits outside my paths**: `render/quality.ts`, `render/env.ts`, `render/renderer.ts` (the additive `nearDetail` field); `render/layers/index.ts` and `packages/art/src/kits/index.ts` (registry lines); `docs/spec/17-presentation.md` (an As built paragraph and one preset row); `CHANGELOG.md`.
- **Second round** (the master's notes and added scope): a visible pile on mown lawns; fewer, greener seed heads in summer; blooms with petals wherever a kit set a small flower blob (`ShapeBuilder.bloom`, the same eight triangles, near level only); ivy as folded leaves (`ivyNear`). Details and numbers in `p6f-report.md`.
- **Third round** (the master's notes): one shared bloom head and leaf spray (`kits/parts.ts`: `bloomHead`, `leafSpray`, near level only) for every potted plant, garlands kept plain; the pots within the near budget, their leaves kept inside the pot's footprint (`leafSpray`'s `reach`, so a doorstep pot still fits a squeezed plot); a little more presence at the feet: taller rough grass, darker roots, daisies and grit.
