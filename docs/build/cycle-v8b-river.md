# V8B: The river

**Iteration**: V8. **Wave**: parallel with V8A. **Branch**: `cycle/v8b-river` from `cycle/v8-leaf-and-water`.

## Goal

The river is the valley's best thing: clear over its stones in the shallows, deep and green under the far bank, broken white where it runs over a riffle, holding the sky and the trees in it. People will want to build beside it for no other reason.

## Read first

- `docs/build/cycle-v8-leaf-and-water.md` (the wave's direction and budgets), `docs/spec/17-presentation.md` from "Visual direction, third pass" to the end of "Models with a hand in them".
- `apps/client/src/render/layers/water.ts` and its test, `render/{banks,surface,standMap,ground}.ts`, the reeds and stones in `render/layers/nature.ts`, bridges in `render/layers/roads.ts`, `packages/art/src/materials.ts` (how a material joins the look), `render/lighting.ts` for the water's lights.

## You own

See the hub brief's table. Trees that lean over the water are V8A's; the meadow behind the bank is V8C's.

## The facts you draw from

The sim's river is a run of water tiles three wide at height 0 (`map.water`: 1 river, 2 deep, 3 pond), with the floodplain flagged beside it. That is the truth for building, walking and fishing, and it stays. But nobody said the drawing has to be a ruler's: inside those tiles and the bank tiles beside them the shoreline may wander, widen and narrow by most of a tile each way, as long as nothing that stands on a bank tile ends up in the water, a bridge still meets its road, and a click on a water tile still picks water.

## What to build

1. **A bed and banks with a shape.** The channel has a cross-section that changes along its length: a deep run under the outside of every bend (and invent gentle bends inside the tiles where the map runs straight), a gravel shoal on the inside that shelves up out of the water, a riffle every ten or fifteen tiles where the bed comes up and stones break the surface, a pool below it. The bed is painted: pebbles in the shallows, weed combed downstream, sand, dark in the pools. You can see it.
2. **Water that is water.** Color from depth (tea-gold over gravel, jade, then deep blue-green), the sky and the far bank's trees and houses held in it (cheaply: a painted reflection from the standing map, a mirrored color of what stands behind the bank, or a low planar pass on High and Ultra only; try, measure, choose), a current you can read (long slow lines in the pools, quick broken ones on the riffles, a V behind each stone and bridge pier, a slack edge that turns back), glints that belong to the sun's direction, and never the same smeared streaks everywhere. It must be calm at rest and beautiful in a still picture.
3. **An edge with four strips**: the wet stones and shallows; what stands in the water (reed and reedmace in real beds, yellow flag, water crowfoot in flower on the riffles, lily pads with flowers in the slack and on ponds); what hangs over it (meadowsweet, purple loosestrife, willowherb, forget-me-not, ferns under trees); the turf's lip with a little undercut and roots showing where the bank is steep. Families and drifts, not one of each everywhere. The steep cut banks that are gray concrete now become earth and stone with roots, ferns and martin holes.
4. **Things that lie in a river**: boulders with moss on their dry side, a stranded log, stepping stones of the river's own making, a gravel island in a wide place, a half-sunk mooring post, a heron's favorite stone (the wildlife layer picks its spots: read how, and keep it working).
5. **Bridges** (in `roads.ts`): the timber and stone spans look like they were built for this river: abutments in the bank, cutwaters on the piers with foam at them, arches with a dark under-curve and its reflection, planks and a handrail with a hand in it, moss at the waterline. Every kind of road's bridge.
6. **Ponds** are still water: duckweed at one end, lilies, a clear reflection, a rim that is not a tile edge.
7. **Hours, seasons and weather**: mist lying on it at dawn; copper and rose at golden hour; a moon path and the town's lamps in it by night (the light map is there); leaves going down it in autumn; rain rings; in winter ice from the banks inward with a dark crack where the current is, snow on the stones (`frost.ts` and the skating ice exist: keep the rule about where folk skate); in a flood it is brown, fast and up in the meadow (`water.flood*` exists: keep its meaning).

## Acceptance

- The hub's budgets. The water's shader runs on every water pixel of every moving frame: report its cost before and after.
- `water.test.ts`, `surface.test.ts`, `banks.test.ts`, `rows.test.ts` and the picking tests hold; new tests for the shoreline rule (nothing on a bank tile stands in water; the course is a pure function of the map).
- Pairs in `/home/claude/shots/water/`: near (17 tiles), middle (38), the default view and 135, at summer noon, golden hour, night, October, January, rain and flood; a bridge near; a pond near.
- `docs/spec/17-presentation.md`: the river's part of a section "Leaf and water [V8]".

## Out of scope

The sim's water, floods' rules, fishing, boats and the dock's own model (round two), worldgen.

## As built (2026-12-23)

The map did not change, nor did a rule: all of it is drawn from the map's water tiles by integer hashes and splines, so both laptops draw one river. What it looks like is in `docs/spec/17-presentation.md`, "Leaf and water [V8]"; what follows is where things are and what the brief did not foresee.

**Where things are**

- `render/river.ts`: the course and everything along it. `riverPoint` answers at a point (how far downstream, how far off the middle, how broken, how slack), `bankAt` at a row of a bank. `riverPaint.ts`: the two small painted sheets and what depth does to a color.
- `render/surface.ts`, `layers/terrain.ts`, `ground.ts`: the bed and banks cut into the ground, on a finer grid at the water, and painted by the ground's own shader.
- `layers/water.ts`: the moving sheet. `layers/flood.ts`: the flood.
- `render/waterside.ts` (where each piece goes), `layers/waterside.ts` (one batch, one draw), `watersideMaterial.ts`, `packages/art/src/kits/waterside.ts` (seventeen kits). About 5,450 pieces in a valley. See them at `?scene=waterside&kits=reed-stand,flag-iris` in the gallery.
- `render/bridges.ts` and `bridgeGeometry.ts`, hung in `layers/roads.ts`: a path's two logs, a lane's trestle, a street's arches.

**What the brief did not foresee**

- *The bed is the water's color.* With the depth painted on the bed once a still frame, the moving sheet has little left to do, and the river's idle frame costs less than the old one's.
- *A stroke is a distance, not a color.* The current's lines read as smears while the sheet held paint. It holds how far a point is from a stroke's edge now, so the edge is cut where the shader wants it: crisp close by, broader from far off.
- *Bridges in the reflection.* The standing map painted every bridge as a solid wall, and a footbridge laid a brown stain on the water. Only stone ones stand in it.
- *The meadow stopped a tile short* of the water, because the old bank was bare. It runs to the river's own tiles, and the bank carries turf of its own from there.
- *Who stood on the old shoreline.* The heron waded in what is now midstream, and ducks would have swum over gravel. The heron picks a stone or the shallows (`wadingSpot`), ducks the open water (`swimRoom`).
- *Roads, buildings and decor set on a bank* hold the river off, or a bench by the water would have had wet feet (`bankDecor.ts`).

**Numbers** (software renderer, Medium, 1280 by 800, old and new in turns, summer noon)

NUMBERS

**What I would do next**

- If the river view has to be cheaper, bring the pieces' near level in first (`NEAR` in `layers/waterside.ts`, 34 tiles from the eye), then the cut bank's face, whose noise could come from the bed's sheet.
- The dock and the fisher's stage are the old models on a new bank (round two).
- A weir and a race for the mill: the riffle's white and the pool under it are there to be used.
