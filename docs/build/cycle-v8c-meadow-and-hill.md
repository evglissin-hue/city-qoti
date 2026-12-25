# V8C: Meadow and hill

**Iteration**: V8. **Wave**: after V8A and V8B have landed on the hub. **Branch**: `cycle/v8c-meadow-and-hill` from `cycle/v8-leaf-and-water`.

## Goal

The open country is where the eye rests, and it is most of the picture. It should be a hay meadow in June: tall and short, sown in drifts, mown where people mow, cropped where sheep crop, with rock coming up through it where the hill begins.

## Read first

- `docs/build/cycle-v8-leaf-and-water.md` (the wave's direction and budgets), the "Leaf and water" section V8A and V8B wrote in `docs/spec/17-presentation.md`, and "Visual direction, third pass".
- `apps/client/src/render/{washes,drifts,ground,groundRead,groundPaths,scatter,nearDetail,wind}.ts`, `render/layers/{meadow,terrain,nature,nearGround,fields,horizon,countryside}.ts`, `packages/art/src/kits/{nature,fields,nearGround}.ts`, and their tests.

## You own

The hub brief's row for V8C. V8A's wood edge and V8B's banks meet your meadow: match them, do not remake them.

## What to build

1. **Grass with a shape to it.** Heights and lies that change by drift and by use: tall seeding grass that leans and shows its undersides in a gust, short turf with daisies near paths and doors, rushes in the wet, wiry tussock on the hill. The seam between the tall yellow and the short green goes: one grows into the other over two or three tiles, with clumps standing out ahead. Seed heads catch the low sun. From the default view the meadow reads as laid paint with a grain, up close as a place to lie down in.
2. **Flowers you can name.** Drifts of one kind with a silhouette of its own, told apart at ten tiles: ox-eye daisy, poppy, cornflower, foxglove spires, cow parsley umbels, buttercup, meadowsweet in the wet, clover low in the turf, thistles with a goldfinch's worth of down, harebells and heather on the hill, primroses and cowslips in spring, scabious and yarrow late. Each blooms in its weeks. No more confetti.
3. **Rock that belongs.** Bedded outcrops with turf on their backs and ferns in their cracks, boulders sunk to their shoulders with lichen on the sunny side, scree below a steep step, a cut face with strata where the terrain drops more than a level; a hill that turns from meadow to heath to rock over a dozen tiles instead of at a line. The gray sheet cliffs go.
4. **The use of the land**: mown swathes round the town and the festival green, haycocks in summer and stubble after, sheep-cropped turf by a shepherd, trodden gateways, anthills, molehills, a stone wall's nettles, field margins with poppies, plow lines that follow the ground, corn that ripens from the edges in.
5. **The small and the far**: near the eye, clover leaves, plantain, a snail; far off, the hills' own drifts and hedges in `horizon.ts` painted with the same hand as V8A's hedgerows. The thin dark line the pen draws along a crest in the meadow goes.
6. **The seasons**: spring's cowslips and lambs' green; June's height; August straw with green aftermath where it was mown; October's rust and mist; winter's flat grass with seed heads standing through snow, drifts against walls and rocks, tracks.
7. **Its cost**: the ground is every pixel. Try a small tiling texture for the ground's noise in place of the sums (V7's note says it is the first thing to try), keep the blades' overdraw in hand, and leave the frame no dearer than you found it.

## Acceptance

- The hub's budgets, with numbers in pairs. `meadow.test.ts`, `nature.test.ts`, `ground*.test.ts` hold; new kits tested.
- Pairs in `/home/claude/shots/meadow/`: a meadow at 8, 16 and 38 tiles, the hill at 38, a field near, the default view and 135; June noon, golden hour, October, January, a windy day.
- Your part of "Leaf and water [V8]" in `docs/spec/17-presentation.md`.

## As built

What it looks like is in `docs/spec/17-presentation.md`, "Leaf and water [V8]", The meadow and the hill. The map did not change, nor did a rule: everything is drawn from the map's layers, its heights and a hash of the tile. What follows is where things are and what the brief did not foresee.

- **The ground had to roll first.** Terraces with a bank a tile wide between them and a pen line along each showed through every paint laid on them, so `lie.ts` draws the levels as the hill they measure, and `surface.ts` answers for it to everything that stands on the ground. Because gentle ground is then one quad a tile, a chunk has fewer triangles than before, not more.
- **The noise sums went for two sheets** (`meadowPaint.ts`), as V7's note proposed. The ground, the blades, the plants and the rocks are Lambert materials now (they were Standard); nothing on them shone. Two of the ground's samplers were freed by putting its maps in one array texture (`turf.ts`, `groundMaps`), whose layers are heath, stone, wet and how the ground lies; and the flowers of the day.
- **What the rounds taught.** Clumps spread evenly read as pepper from 38 tiles whatever they are, so two thirds of a meadow is calm. A drift as a filled disc reads as spilled paint, so it is dabs that are half grass, in streaks along the furrows. A bed of rock with an outline all round it is a loaf on the grass, so a ledge shows its face and nothing else, and several make one step. A wood of domes with dark joints is cobblestones; lit tops against the cool foot of the crown behind need no line. White ground with no shape is paper.
- **`drifts.ts` and the kits `rock`, `boulder` and `wildflowers`** (the scattered ones; the players' wildflowers are another kit) are gone with their tests: `flora.ts`, `herbs.ts` and `kits/land.ts` do their work and have tests of their own.
- **Shared code touched**: `shapePool.ts` can hold plain solid shapes (`SOLID`); layers that set things on the ground rebuild within `GROUND_FELT` tiles of a change of height or water; the old pine of the hilltops kept no needles from afar in winter (`kits/trees.ts`); the crown material has an option for bushes that are all twigs (`airy`, `treeMaterial.ts`), which only the nature layer compiles in.
- **A quick way to look.** The real renderer over a saved copy of the grown valley's map, with only the land's layers, opens in under a minute where the game takes three to five on a shared machine, and is the same picture without the town. Every round after the sixth was judged there first. It is thirty lines and could be a gallery scene.

**Not built**: sheep-cropped turf (nothing tells the renderer where a flock grazes), trodden gateways and tracks in the snow, molehills, plow lines that follow the ground and corn that ripens from the edges in (the crops keep V7's look), plantain and a snail by the camera's feet, a dressed cut face where the ground drops two levels (those faces keep their old paint), more hedges in the country beyond than were there. The meadow by night is even and flat; that is the light's, for the track that has the hours.

**Numbers.** Processor milliseconds a frame in the software renderer, the hub against the hub with this branch merged, both open side by side and measured in turns (June, eleven in the morning, 1280 x 800, Medium). Only the land's layers were drawn, without the town, so these ratios are the land's own and the whole game's are nearer to one.

| | Before | After | |
|---|---|---|---|
| A meadow at 30 tiles, moving | 1,783 | 1,390 | 0.78 |
| The same, still | 2,482 | 1,857 | 0.75 |
| The village's ground at 62, moving | 893 | 850 | 0.95 |
| The same, still | 1,800 | 1,587 | 0.88 |
| The valley at 120, moving | 1,563 | 1,263 | 0.81 |
| The same, still | 2,777 | 2,540 | 0.91 |
| In a wood at 40, moving | 1,573 | 1,403 | 0.89 |
| The same, still | 3,040 | 2,942 | 0.97 |

Draws go from 65 to 47, 63 to 46, 46 to 39 and 67 to 52 in the four views, triangles from 504 to 430 thousand, 512 to 404, 623 to 506 and 844 to 815. Opening shows no difference that holds from one run to the next; the country beyond is built in 0.1 to 0.2 seconds of processor time, its ground along the valley's edge worked out a side at a time. The two brush sheets take about 137 ms to paint and the plants' sheet about 146, the latter spread over the first frames. The copy measured is from before the last work on the bushes, which June hardly sees. Not measured: the whole game with its town, a frame under snow (which reads four more texels a pixel), and the laptops.
