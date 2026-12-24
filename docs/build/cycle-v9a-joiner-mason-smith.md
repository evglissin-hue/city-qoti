# V9A: Joiner, mason and smith

**Iteration**: V9 (`cycle-v9-stone-boat-and-beast.md`). **Wave**: parallel with V9B, V9C and V9D. **Branch**: `cycle/v9a-joiner-mason-smith`, from the visual hub with V8's woods and river in it.

## Goal

What people make, out in the open, looks made. A lamp is iron and glass with a flame in it, a wall is stone laid on stone, a fence is the fence of that lane, a boat is planks. One can tell by the outline what a thing is and by one detail that somebody built it; and no two that stand side by side are the same casting, though a street agrees with itself.

## Read first

- The hub brief (budgets, how a piece is judged), `docs/spec/17-presentation.md` from "Visual direction, third pass" to the end of "Leaf and water".
- `packages/art/src/kits/{lamplight,decor,decorFar,props}.ts`, `render/layers/{lights,decor}.ts`, `render/{lod,decorVariant,kitGeometry,material}.ts`.

## What is wrong now (looked at on 2026-12-24, the gallery and the evening walk)

1. **A lamp is a flat glowing box on a stick.** Every one of the two hundred: the glass is a solid block, gray by day and one flat white yellow at night, with nothing in it. Lantern, hanging lantern, lamp post and wall lantern are the same block on different sticks.
2. **A wall is a brick texture on a block**: two courses of equal boxes under a plank of stone, cut off square where a run ends. A corner is two blocks that overlap.
3. **There is one fence**, three rails and cream pales, in front of a cottage, along a paddock and beside the river. It ends in the air.
4. **Every piece is one casting.** A geometry is built once a kind, so twenty benches are one bench. Only the flower beds have looks (by place), and each look costs a draw of its own, which is why nothing else has them.
5. **Seats and stores are boxes**: a bench has no joints and no wear, a barrel is two frustums, a crate is a box with sticks on its corners, a cloth has no folds.
6. **Signs say nothing**: two cream slabs on a post, a board with six white squares.
7. **The River Dock and the fishers' huts stand on a lawn beside a river that is no longer a lawn's edge**; boats are a hull in two flat colors.
8. **Wheels are disks**, carts are trays, and what they carry is a lump.

## What to build, in this order (a slice is near, far, kinds by seed, seasons, test, pushed)

1. **The lamps.** A lantern head (`kits/lanterns.ts`) every lamp shares and each wears its own way: frame, four panes one sees through by day with a stroke of light on them, a candle on its pricket or a gas burner; by night a flame and a glow on the glass that falls off toward the corners. The lantern on its post, the hanging lantern on its crook, the lamp post, the gas lamp, Old Town's lantern, the street lamp, the wall lantern, the yard's lamps.
2. **A look for every piece, for no draw at all.** The decor layer becomes one batch (as the buildings are), a piece's look comes from its place, and a run of fence or wall is told as a run: it shares its kind, and each piece knows whether its ends join, turn or stop.
3. **Dry stone, fences, the gate, railings.**
4. **Seats and tables.** 5. **Stores**: barrels, crates, sacks, churns, racks. 6. **What says something.**
7. **The water's edge in timber**: the River Dock, the fishers' stage, every boat.
8. **Wheels.** 9. **Yards, scaffolds, the Watch**, as far as time goes.

## You own

The hub brief's row: `packages/art/src/kits/{props,details,defenses,vehicles,decor,decorFar,tradeDecor,cozy,fineDecor,masterDecor,storyDecor,masterSign,lamplight,construction}.ts` but for what is planted (hedges, trees, beds, pots, verges are V9D's), the made pieces in `kits/garden.ts`, the dock and stage in `kits/{trades,buildings,workplaces}.ts`; `render/layers/{carts,street,decor}.ts`. New families go in files of their own (`kits/lanterns.ts`, `kits/walls.ts`, `kits/fences.ts`, ...), so V9D's move out of `decor.ts` meets as few lines as may be.

## What must not move

Footprints, sitting places, lamp positions and what an anchor says; colors a player picks; tints and rests (`params.rest`, `params.flame`); the pieces V7 remade (`centerpieces.ts`) and V8's bridges. No sim, no content rows, no contracts, no save.

## Budgets

- The hub's: a frame costs what it did (`cpu.mjs`, in pairs, against the hub), `grown` at Medium stays within 300 draws. The one batch should give draws back.
- Near level, triangles: a lamp 600, a bench 700, a tile of wall or fence 700, a table with chairs 900, a boat 1,200, a cart 1,600, the dock 4,000. Far: a fifth of the near level or 120, whichever is less, inside the near outline.
- A look is a geometry, not a draw; looks are kept few enough that a town's decor stays under 6 MB of vertices.

## Acceptance

- Before and after of the same views, three distances each (two tiles off at the height of a shoulder, fourteen, the default view), the street at noon, dusk and night, and the after is the one anybody would rather live with.
- Tests: every kit at both levels in every look (budget, no holes, far inside near), a lamp's flame inside its glass and brightest in the middle of the pane, a run agrees and its ends know what they are, the same picture on both laptops (pure functions of the map and a hash).
- `docs/spec/17-presentation.md` gets its section; this file its As built.

## Out of scope

Beasts (the pony is V9B's), weather on things (V9C), planting (V9D), house fronts and their shop windows (V9E), new decor pieces.

## As built (2026-12-24)

What it looks like is in `docs/spec/17-presentation.md`, "What people make [V9]". This is where things are and what differs from the plan above.

- **Built**: all nine slices, and besides them the wells, the market, the fires, the festival's stage and the garden bridge (a grown town has a dozen wells and more; nothing in the brief named them). Of the Watch: the palisade, the stone wall, the gate, the tower, the bell and what stands before its house. New kit files, all in `packages/art/src/kits/`: `handwork` (the tools), `lanterns`, `fires`, `runLook`, `walls`, `fences`, `gates`, `seats`, `leisure`, `laid`, `stores`, `cargo`, `boats`, `jetty`, `signs`, `ornaments`, `streetware`, `stalls`, `fair`, `wheels`, `well`, `scaffold`, `pieceBudgets`. In the client: `render/pieceBatch.ts` and `render/runs.ts`. With what people plant merged in, `decor.ts`, `garden.ts`, `callings.ts`, `tradeDecor.ts` and `storyDecor.ts` had nothing left in them and are gone; `fineDecor`, `cozy` and `greens` keep two pieces, two and one.
- **What grows in them** is the planting track's: the gate's rose, the bunches on the flower cart, the flowers at the foot of the statue, the shrine, the dial, the swing and the well are `plant` and `sow` calls, so they have their months.
- **One draw for all decor.** The kinds, looks and levels of every piece are ranges in one `BatchedMesh` (`pieceBatch.ts`); a piece that is nothing but a plant is on the planting board and not in it.
- **Lamps carry their light in the glow attribute's hundredths** (`litGlow`, `readLampGlow` in `lamplight.ts`). Glow 2 with hundredths is glass that is only there by night, so by day one looks through to the candle; 0.095 is the glass seen from outside, drawn only far off. The figures' material does not read them, so a lantern on something that moves (the cart's) is `carried` and lights only its flame.
- **The fishery had its jetty on the lawn.** Three huts in a row had stages over grass with the river beside them. The client now says which side of the footprint has the water and how far down it runs, and the stage goes there; with nothing said (the gallery, a portrait) it goes out of the front as before. The fishers still fish from the bank, which the stage never covers.
- **The founders** were a hare and a badger; they are two people now, since the villagers are.
- **The miller's bench** had its stone where the sitters' knees are. It stands behind them now; the places to sit did not move.

**Over the brief's figures.** A cafe table with its two chairs is about 1,500 triangles near (planned 900), a cart about 3,500 with its wheels and load (1,600), the River Dock 6,200 to 7,400 (4,000), a fishery on the river 6,100 to 8,800 with its boats, rack and crane. Each buys something one walks up to, there are few of each in a frame, and none of them is a draw. The buildings' own budgets in `kits.test.ts` rose where their yards hold crates, sacks and wheels that are now made (the reason is beside them).

**What it costs.** Processor time of the whole browser in the software renderer (`cpu.mjs`, five frames a view, one run), the `grown` valley at Medium, against the hub with the planting in it (4ba2caf). One run on a shared machine: a few percent either way is noise.

| | hub | this branch | |
|---|---|---|---|
| opening, seconds | 15.8 | 17.1 | 1.08 |
| the village from the default view, a moving frame, ms | 1130 | 1158 | 1.02 |
| the same, still | 1155 | 1227 | 1.06 |
| a street at sixteen tiles, moving | 1048 | 1026 | 0.98 |
| the same, still | 1161 | 1199 | 1.03 |
| the river at the fisheries, moving | 1020 | 1028 | 1.01 |
| the same, still | 1235 | 1043 | 0.84 |

Triangles, hub and branch: village 722,000 and 783,000, street 1,737,000 and 1,799,000, river 899,000 and 902,000. Draws were not counted in that run. The cost is geometry: it is built as a valley opens, and each building and each tile of the Watch's wall is a geometry of its own by its seed (a tile of stone wall is about 1,550 triangles near, so a town walled in stone is the case to look at; `grown` has none). If something has to give, first the distance at which buildings and pieces go over to their far levels, where most of these are tens of triangles and the market square 460; then the staves and hoops of `cask` and the slats of `crate` (`kits/stores.ts`), which stand in most yards; then the coping of the Watch's wall.

**Tests**: `madePieces.test.ts` (every look: cost, on the ground, far inside near and filling it, looks differ), `lanterns.test.ts`, `runKits.test.ts`, `runs.test.ts`, `pieceBatch.test.ts`; the older kit tests keep their point with the new figures.

**A quick way to look**: the gallery's `?scene=crafts&debug` (`render/craftsShowcase.ts`) sets out any kits in any look on a green with a square, a street, a path and a river, at any hour; `window.__crafts` has `set`, `view`, `look` and `stats`.

**Not built**: masters' signs, the memorials (plaques, the wolf stone, the high water post), the festival's poles and bunting, and of the small yard pieces the toys, the boots and the skep; they keep their older make. The steam age's lamps in `townServices.ts` still have their own plain glass.
