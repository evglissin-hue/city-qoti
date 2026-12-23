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

(to be written by the cycle)
