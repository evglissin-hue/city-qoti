# 10. World and building

## Units and coordinates

| Unit | Value |
|---|---|
| Map | 192 x 192 tiles, index `i = z * 192 + x`, x east, z south |
| Tile | 4 m, 1 world unit in the renderer |
| Height level | integer 0 to 15; 1 level = 0.5 world units (2 m) |
| Water level | level 0 |
| Sub-tile fixed point | 1 tile = 256 units (decor and agent positions) |
| Building rotation | 0 to 3 (quarter turns; 0 = entrance faces south, +z) |
| Decor rotation | 0 to 63 (5.625 degree steps) |
| Chunk | 16 x 16 tiles (12 x 12 chunks), used for dirty tracking and rendering |

## Map layers

Typed arrays of length 192 x 192 in `WorldState.map`:

| Layer | Type | Values |
|---|---|---|
| `height` | Uint8 | 0 to 15 |
| `terrain` | Uint8 | 0 grass, 1 meadow, 2 forestFloor, 3 sand, 4 rock, 5 mountain, 6 water, 7 field [I1] |
| `water` | Uint8 | 0 none, 1 river, 2 riverDeep, 3 pond [I3], 4 canal [I4] |
| `fertility` | Uint8 | 0 to 100 |
| `deposit` | Uint8 | 0 none, 1 stone, 2 clay, 3 sand [I4], 4 coal [I4] |
| `road` | Uint8 | 0 none, 1 path, 2 lane, 3 street [I2], 4 avenue [I5] |
| `tree` | Uint8 | 0 none, else `species * 8 + stage` (species 1 oak, 2 birch, 3 pine, 4 willow, 5 maple, 6 poplar, 7 rowan, from `content.trees`; stage 0 sapling to 3 mature) |
| `occupant` | Int32 | building id occupying the tile, 0 if none |
| `zone` | Uint8 | [I2] 0 none, see `13-ledger.md` |
| `parcel` | Uint8 | parcel index 0 to 15 |
| `flags` | Uint8 | bit 0 floodplain [I3], bit 1 valleyGate, bit 2 startArea, bit 3 stairs, bit 4 evening street, bit 5 ford (the way over this water is stepping stones the river left, not a bridge) |

## Valley generation

Deterministic from `seed` (string) using the `worldgen` RNG stream. Must finish in under 300 ms in Node. Valley types: river valley (I0), coast, highlands, lakes [I5].

1. **River.** Pick a flow axis (north to south or west to east) from the seed. Walk the centerline across the map: velocity `v += uniform(-0.15, 0.15)`, clamp `|v| <= 0.6`, position `+= v`, keep within tiles 40 to 152, then smooth with a 9-tile moving average. Width 2 tiles, 3 where a noise channel exceeds 0.6. Mark `water`; the middle tile of 3-wide stretches is `riverDeep`.
2. **Distance field.** Chamfer distance `d` from every tile to the nearest water tile.
3. **Height.** `h = clamp(floor(base(d) + n), 0, 12)` where `base(d) = 0` for water, `1` for `d <= 2`, then `1 + (d - 2) / 6` capped at 10, and `n` is 3-octave value noise (scales 32, 16, 8 tiles; amplitudes 3, 1.5, 0.75; centered on 0). A 6-tile border ring becomes `mountain` at heights 13 to 15.
4. **Terrain.** `sand` on bank tiles (`d = 1`) where a noise channel exceeds 0.5; `rock` where the local slope (max height difference to a 4-neighbor) is at least 3 or `h >= 11`; `meadow` where `h <= 3` and a moisture channel exceeds 0.55; `forestFloor` under the forest mask; otherwise `grass`.
5. **Forest.** Mask: noise at 24-tile scale above 0.55, `d >= 6`, `h <= 11`. Density has soft edges: about 35% at the rim of the mask rising to 85% at its heart, with a sparse fringe (14%) on grass just outside it and 2.5% lone trees elsewhere. Clearings (a 10-tile noise channel above 0.74 inside the mask) become meadow glades. Species by height: `h <= 3` oak 60% / birch 40%; `4..8` oak 50% / pine 50%; `>= 9` pine. Then (P9G) a tile hash on its own salt, no further draw, puts each tree's habitat species in: willows on oak and birch tiles within 9 tiles of water (three in four on the grassy fringe, two in four inside the wood), maples among oaks and birches at heights 3 to 8 (one in seven), rowans among pines at height 6 and up (one in seven). Every other layer, and the presence and stage of every tree, are as before. Poplars are planted, never wild. Wild trees start mature; only planted saplings grow.
6. **Deposits.** Stone clusters on and around rock (cluster noise), clay clusters on bank and sand tiles. Guarantee at least 2 stone clusters of 12+ tiles and 1 clay cluster within 40 tiles of the start area; if missing, stamp one deterministically.
7. **Fertility.** Playtest round six: broad loam patches about 40 tiles across over the whole valley (`22 + 66p`, `p` the fertility noise read at 0.4 scale and stretched), a finer grain (plus or minus 9), a little river silt within 5 tiles of the water (+3 a tile closer), +10 on meadow, -12 on forest floor, -60 on rock, clamped 0 to 100. The start area's soil is at least 45 (up to 75 by noise), and its clearing is grass rather than bare forest floor. The ground shows the soil: rich soil deep green with a few more flowers, thin soil paler and drier; vegetable plots draw dark beds and fuller crops on rich soil, pale sandy beds on thin.
8. **Start area.** Search, in deterministic order, for a 24 x 24 window 6 to 14 tiles from the river in the middle third of the map with height spread at most 2 and no rock. Clear trees in its central 16 x 16. Set `flags.startArea`.
9. **Valley road.** A* from the map edge (on the start area's side of the river, perpendicular to the flow) to the start area, cost favoring flat, treeless tiles. Paint it as `lane`. The edge tile gets `flags.valleyGate`: arrivals and trade enter here.
10. **Parcels.** Voronoi cells around 16 jittered points on a 4 x 4 grid. The cell containing the start area center is parcel 0 (unlocked). I0 unlocks all parcels.
11. **Validation.** The river must span the map, the start area must exist, and deposits must be present; otherwise regenerate with `seed + ":r" + n`.

Output: map layers, metadata (`startArea` rect, `valleyGate` tile, flow axis), and nothing else. Generation is pure: same seed, same valley, on every machine.

C2A implements all steps behind `generateValley(seed, settings)`, with a softer storybook shape: the river centerline is two low octaves of value noise (64 and 28 tiles) around a seeded middle, smoothed over 9 tiles and limited to 0.7 tiles of drift per step, always 3 wide with a deep middle; banks are sand at `d = 1` and patchily at `d = 2`; height uses octaves at 48, 24 and 12 tiles (amplitudes 5, 2, 0.6), terraces `base(d) = 1` to `d <= 3` then `1 + (d - 3) / 10` capped at 8, plus a rise of up to 3.5 levels within 34 tiles of the border, so slopes inside the valley are almost always 1 or less. Noise is damped near the river so banks stay buildable, and the start area is levelled to its median height plus or minus 1. Validation retries up to 5 times with `seed + ":r" + n` when no start window free of rock and water exists; the last attempt keeps a fallback window. `valleyNameFor(seed)` names the valley from the content word lists (`valleyNamePrefixes`, `valleyNameSuffixes`).

## Terrain rules

- Walking and roads connect 4-neighbor tiles whose height differs by at most 1. A difference of 2 or more is a cliff. Stairs (a Hearth decor piece) bridge a 2-level cliff for paths only [I2].
- Terraforming [I2]: raise, lower and level tools (Ledger). Cost per level per tile *(tune: 3 coins)*. Not on water, roads or buildings.
  - *As built (P1, the owner's playtest: "land cannot be flattened")*: the sim had the commands since C4B, but no tool sent them. Earthworks (Ledger toolbar) has Level (default: to the height where the drag starts), Raise and Lower over a box of up to 12 a side; the client plans the whole gesture pass by pass with the sim's own rules (no new cliffs, not under roads, buildings, water or decor) and sends it only when every command would be accepted, otherwise the ghost turns red and the cursor says why. 2 coins a tile a level, shown as you drag; Ctrl+Z undoes a gesture as one step (not refunded). When a building's ground is too steep, its cursor says what Earthworks would charge to level it. The playability audit now checks that every player command has a tool or button.
- *As built (C4B)*: `terrain.raise` and `terrain.lower` move up to 64 tiles one level for 2 coins a tile, booked as terraforming. Not on water, roads, buildings or decor, nor in locked parcels, and never so a tile ends up two or more levels from a neighbor unless it already was (a cliff may be softened, never made), so the land stays walkable: a hill is built up ring by ring. Trees on the tiles are uprooted, field tiles are turned over (crop back to bare, still the farm's), worn ground starts fresh. Stairs follow: a path tile beside a road one level up, or beside a lane or street one level down, carries `Flags.stairs` (recomputed after every road change and terraform), so the renderer draws steps where a path climbs; walking is unchanged (a one-level step was always walkable).
- Ponds [I3]: Hearth can dig a pond (lower to 0 and fill) on fertile low tiles.
- *As built (C5C)*: `terrain.pond` takes grass or meadow at height 1 or less with fertility 20 or more, never on roads (paths stay where they are), buildings, fields or decor, never across the last way to somebody's door (`CUT_OFF`, as a hedge there would be), never while the water is frozen (`FROZEN`), and no pond may grow past 24 tiles counting the pond its new tiles join (`TOO_MANY`). Each tile goes to level 0, `water` 3 and terrain water, trees and wear go, and standard valleys pay 3 coins a tile booked as terraforming. Walkers route round it (`networkVersion`), charm counts it as water in view and the habitats as wetland; ponds freeze with the river (`isFrozen`).
- *As built (P8H)*: the pond tool shows the price of its box (3 coins a tile) and, when the sim would refuse, one plain line of why; its pre-check in the client reads the same rules in the same order (`pondOk`, with a test against `pondBlocked`). `terrain.fill` takes pond tiles back to grass (`POND_FILL_COST` 1 coin a tile, booked as terraforming, at most 64 tiles): only still pond water (`NOT_ALLOWED` for river, deep river and canal), nothing on or over the tile (`OCCUPIED`), not frozen (`FROZEN`). Each tile becomes grass at the lowest height among its land neighbors, at most 1 (0 with none), in row order, keeping its fertility. The Erase tool offers it on bare pond tiles and says "Fill in the pond: N coins"; Ctrl+Z after a dig sends the fill. A fill itself has no undo (the dig would cost again).
- Canals [I4]: Ledger digs canal tiles connected to the river.

*The map can change by itself*, once a year. At midwinter the river, the wood and the hill each may make one move of at most twelve tiles (`23-two-at-the-table.md`, 7), always foretold in autumn on the very tiles. `changeGround` (`systems/wilds/change.ts`) is the one way it is done: it writes the layers, lays by the pieces that stood there, moves anybody standing in it to dry ground, and tells everything that keeps a reading of the map (the walk grid, charm, habitats, fields, places, skating spots, the drawn river). The rules above hold afterward: water at height 0, no step of two levels that was not there, no building, lot, lane, street or bridge touched.

## Roads

| Kind | From | Who uses it | Cost per tile *(tune)* | Notes |
|---|---|---|---|---|
| Path | I0 | walkers | 1 coin [I1] | charm +1 radius 0; cheapest connection |
| Lane | I0 | walkers, porters, carts | 2 coins [I1] | the valley road is a lane |
| Street | I2 | walkers, carts (faster) | 4 coins + 1 stone | noise; needs Cobbles innovation |
| Avenue | I5 | trams, carts | later | |

- **Painting.** Drag from A to B; the client proposes a straight or L-shaped route (`road.paint` carries the tile list, max 256 tiles). *As built (P16, `input/route.ts`)*: a building at either end stands for its door; where the L cannot be laid it is bent the other way, else the way round what is in the way is proposed (within 8 tiles to the side, over dry ground, at most about twice as far), and only then is it red; from the first F of a drag it stays as it is bent. The sim validates each tile and paints valid ones; if any tile is invalid, the whole command is rejected with the first failing tile. Neighboring tiles in a run may differ by at most one level (`TOO_STEEP`). Sandbox clears forest trees under new roads.
- **Bridges.** A road over water is a bridge: up to 6 consecutive water tiles, both ends on land, height of ends 0 or 1. Cost x3 [I1].
- **Removal.** Free; refunds 50% of coin cost [I1].
- **Connections** are computed, not stored: the renderer draws joins from neighbor road tiles.
- *As built (P8E, the owner's playtest, 2026-12-08: "roads feel less professional than the rest ... some turns in the road are very sharp")*: a road tile that joins exactly two roads at a right angle is drawn as a quarter circle of half a tile's radius about its inner corner, meeting its neighbors' straight halves at a tangent, so a one-tile jog reads as one soft S (`roadShape` in `render/layers/roads.ts` bakes the bend's corner and a junction bit into spare bits of the ground's data texture). No bend on water (bridges stay straight), in a 2 x 2 block of road, or beside a flight of steps. Tees and crossings get a wider fillet in their inside corners; a lane bending into a path blends its width along the arc; a street's setts are laid along the curve. Paths and lanes have a verge of trodden grass outside the dirt, an edge that wanders, a paler crown between the ruts and pebbles gathered at the edges, all in world space; the meadow's blades keep off a bend's arc and grow in its outer corner. The data model is unchanged: roads are still tiles on the grid.
- **Desire paths** [I2]: grass tiles walked often get worn; the overlay suggests paths.
- *As built (C4B)*: streets paint like lanes once Cobbles is in (`LOCKED` before) and take their content goods (a stone a tile) from the storehouses on top of the coins, also when a lane or path is cobbled over (`CANNOT_AFFORD` without them). Desire paths: each step a resident takes onto grass, meadow, sand or forest floor adds 4 to the `wear` layer (to 255); the grass takes 24 back each night (02:30), never under roads. From 64 a tile looks trodden, from 128 it is a desire path (`desirePathTiles` lists them for the overlay and for paving with `road.paint`). Wear under a road stays, so paths laid over desire lines can be counted: the `desireLines` code predicate (`tiles`, default 12) is the Desire Lines achievement's condition.

## Buildings

Defined in `packages/content` (fields in `20-architecture.md`). Placement rules, all reported with a reason code:

| Rule | Reason code |
|---|---|
| Footprint inside the map and in unlocked parcels | `OUT_OF_BOUNDS`, `LOCKED_PARCEL` |
| No water under the footprint unless the def allows `waterEdge` | `WATER` |
| No road, building or decor in the footprint (decor keeps its 32-unit margin, and every decor piece is handmade, so a building never swallows one) | `OCCUPIED` |
| Footprint height spread at most 1 (adds a foundation), else invalid | `TOO_STEEP` |
| Def-specific rule (deposit, water edge, fertility, height) | `NEEDS_DEPOSIT`, `NEEDS_WATER_EDGE`, `NEEDS_FERTILITY` |
| Affordable [I1] | `CANNOT_AFFORD` |

- **Trees in the footprint**: sandbox removes them. Standard [I1]: the construction site includes clearing work (+1 builder-hour per tree, yields 4 logs each to the nearest storehouse).
- **Entrance**: each def has an entrance tile offset (front middle by default). The tile in front of it must be a road for the building to function [I1]; placement without it is allowed with a warning, and the building shows a "no road" marker until connected.
- **Foundations**: a footprint with spread 1 is drawn as one terrace at its door's level (cut into the hill or banked up, the ground easing back to the slope around it) and costs +10% stone [I1].
- **Construction** [I1]: placed buildings start as construction sites (see `13-ledger.md`). Sandbox: instant.
- **Removal**: sandbox instant. Standard [I1]: refunds 50% of materials to the nearest storehouse; residents and workers are released.

## Decor

Off-grid pieces (benches, lanterns, flower beds, planters, fences, low walls, hedges, signposts, barrels, crates, ornamental trees, statues, fountains...).

- Position `fx, fz` in fixed point, rotation 0 to 63, collision radius `r` from the def (fixed point).
- May not overlap building footprints (with a 32-unit margin) or water (unless `def.onWater`). Two decor items may not have centers closer than `0.8 * (r1 + r2)`.
- Allowed on grass, meadow, sand, roads (paths and lanes only, and only defs with `onRoad`), field edges. Elsewhere the reason is `NOT_ALLOWED`; a forest tree on the tile gives `OCCUPIED`.
- **Linear decor** (fence, low wall, hedge, bunting [I3]): drag places a run of segments along a line, each a separate decor item aligned to the line. Segments are 1 tile long (the client snaps runs to tile centers). The sim picks each segment's rotation from a 64-entry integer direction table, since it may not call trigonometry.
- **Ornamental trees** (apple, cherry, willow, lime...) are decor. Forest trees are the `tree` layer (harvested by woodcutters). Ornamental trees are never harvested.
- Cap: 6,000 decor items per valley. The UI warns at 5,500.
- Every decor item is handmade (guardrails in `16-coop.md`).

## Trees (tile layer)

- Stages: sapling (0) → young (1) → grown (2) → mature (3). Each stage takes 2 days [I1]. Only mature trees yield logs (4) and count fully for charm and wildlife.
- `tree.plant` places a sapling on grass, meadow or forest floor with no road, building, tree or decor on the tile. `tree.remove` clears it (sandbox instant; standard [I1] queues a clearing job that yields logs).
- Foresters replant automatically within their radius [I1].
- Winter [I3]: deciduous trees bare, no growth.

## Parcels [I4]

16 parcels. Each has an unlock rule in content: rank reached, coin purchase, a bridge built to it, or clearing a feature (bandit camp, wolf den) with the Watch. Locked parcels render desaturated with a soft fog edge. See `15-progression.md`.

## Customization

Hearth actions that mark the target as handmade.

- **Phase 1 [I1]: paint and details.** Per building: wall swatch, roof material and swatch, accent swatch (doors, shutters), window boxes, shutters, chimney, shop sign text (24 chars). Command `build.customize`. Swatches come from the palette in `17-presentation.md`. *As built (C3B)*: the allowed swatch ids are content (`packages/content/src/swatches.ts`, `content.swatches`, grouped `wall`, `roof`, `roofMaterial`, `accent`, each naming its `packages/art` palette token), because the sim may not import art. Each field is optional; `null` clears it back to the kit default and `false` turns a detail off. Sign text is trimmed, 1 to 24 printable characters. Any accepted change marks the building handmade and emits `building.updated`; window boxes count as a little flower piece for charm.
- *As built (P9H, house dressing and the bandstand's program)*: two more optional fields on `BuildingCustom`, both free and neither marking the building handmade (they choose a look, not a hand on the building, so the P1 ladder and charm are untouched). `dressing` (homes only; elsewhere `INVALID`, as is a `tune` off the bandstand): absent or `null` leaves the seasonal dressing to the household's whim as before, `plain` wears nothing seasonal, `door` always wears the doorstep set, `front` the doorstep set and the eaves and windows too (`17-presentation.md`, The dressing layer). `tune` (the bandstand only): `airs` (also when absent), `reels`, `waltzes`, or `rest`, which sends the band home (`17-presentation.md`, Audio). Customize shows a Seasonal dressing row on a home (Their whim, Plain, Doorstep, Door and eaves, with a small picture of this season's set) and a **Dress the whole street** button: the homes whose doors open on the same straight run of road (named when the street has a name), or off the roads the homes in a row facing the same way with gaps of three tiles or less, at most 40; one undo takes the whole street back. A bandstand shows a Program row (Afternoon airs, Dance tunes, Evening waltzes, Rest the band).
- **Phase 2 [I3]: modules.** Special homes and landmarks offer module slots: porch, dormer, bay window, extra floor, balcony, tower, arcade. Modules cost materials.
- *As built (C5C)*: slots by def (`moduleSlots`, one module a slot): townhouse front, roof, side, top and wall; the Herbalist's Cottage front, roof and wall; the town hall front, top and wall; the tavern front, side and wall; stone walls wall. Modules by slot: front porch or arcade, roof dormer, side bay window or balcony, top extra floor or tower, wall ivy or flower boxes. `build.setModule` (from Village rank) pays the module's coins at once (construction) and asks porters for its goods into `rt.moduleWork`, waiting module in `rt.moduleNext`, as a home upgrade does; when the last are in the module is fitted (`rt.modules`), its charm counts (`ModuleDef.charm`) and ivy and flower boxes add to garden nook habitat. A module with no goods (ivy) goes on at once. One module under way at a time, and not while a home upgrade waits (`NOT_READY`). Taking a fitted module off is free; calling off one still waiting refunds its coins and sends the goods already delivered to a storehouse. Every change marks the building handmade. The extra floor is cosmetic in I3 (it houses nobody more), so housing stays as tuned.
- **Phase 3 [I4]: block builder.** Landmarks are built by stacking 1-tile blocks on their plot (walls, arches, roofs, stairs, towers). Pieces adapt to neighbors and slopes: roofs join, stairs appear where levels differ, arches form over passages (P21).
- **District styles** [I4] set defaults for grown buildings (see `12-hearth.md`).

## Placement feedback (for the client)

The sim exports pure validators that run on any `MapReader` (sim state or client mirror), so ghost previews are synchronous and match the sim exactly:

- `canPlaceBuilding(reader, def, x, z, rot) -> { ok, reason?, tiles, foundation, warnings[] }`
- `canPaintRoad(reader, kind, tiles) -> { ok, reason?, firstBadTile? }`
- `canPlaceDecor(reader, def, fx, fz, rot) -> { ok, reason? }`
- `canPlantTree(reader, x, z) -> { ok, reason? }`

## Deposits near the start (C3X)

Besides two stone clusters of 12+ tiles and a clay cluster within 40 tiles of the start area, worldgen guarantees a stone cluster of 9+ tiles within 8 tiles of it, stamped as close to the start center as it fits, so the first quarry lies inside the starting storehouse's porter range.

## From the redesign [R1 to R3]

Small additions here; the designs are in `13-ledger.md` and `19-evenings.md`.

- **Site rules** [R1]: specialized buildings add reason codes to the placement rules above: `NEEDS_WOODS` (Forester's Lodge: 12+ mature trees within 8 tiles), `NEEDS_RIVER` (Sawmill and River Dock: the door on the river's edge), `NEEDS_OPEN_GROUND` (Windmill: no building within 2 tiles), beside `NEEDS_DEPOSIT` (Quarry, Brickworks) and `NEEDS_WATER_EDGE` (Fishery). The ghost shows the building's reach as a ring on the roads it follows, with a count of the businesses and homes inside it.
- **Zoned from the first street** [R1]: Homes, Workshops and Farmland zones are open at founding; lots are cut as built. A building placed by hand may stand on zoned land and takes its lot. The `zone` layer in the table above, tagged [I2], is therefore painted from the first day. Trees cleared from a footprint give timber where the rules above say logs.
- **Door steps** [R1X]: in a standard valley a building is placed only where the town can walk to the step in front of its door (`CUT_OFF`), and a step reached only across the building's own footprint does not count (`doorReached`): a garden bed whose step lay inside the storehouse beside it was "reached" across the tile it then stood on, and its site waited forever. A grown building never stands on a neighbor's door step. Decor that blocks walking counts [P7]: the town's reach never enters a tile holding such a piece, so `build.place`, `project.start`, `decor.place`, `decor.placeRun` and `decor.move` answer `CUT_OFF` when the building's every way onto its door (or, for decor, a door the town reaches now) would be shut in (`decorClosed`, `decorShutsDoor`, `placedReaches`); sandbox valleys are unchanged.
- **Moving** [R1]: `decor.move` and `build.move` (`12-hearth.md`, Decorating that composes itself) run the same validators as placing, at the new spot, with the piece itself left out of the collision test. Only buildings placed by hand move: a grown building (it belongs to its lot), a standard valley's town hall (`HALL_STAYS`), wall pieces and gates (painted in runs, and the enclosure rule reads the run) and bridges and other landmarks (the story chose the spot) stay. In a standard valley the town must still reach the new door (`CUT_OFF`). A moved building keeps its id, builder, customizing, trade, keeper, workers and stores; its household keeps its home and its workers keep their jobs while it is raised again (it counts as a site, so it does not work or house new arrivals until it stands). A site still going up moves as it is. `readerWithout` (rules) leaves the piece out for the sim and the client's Move ghost alike.
- **Deposits**: worldgen keeps its guarantees (stone and clay near the start). The clay cluster now serves the Brickworks.
- **Roads** [R2]: a road tile may carry the `evening` flag (`road.setEvening`), stored as the `evening` bit of the `flags` layer beside `stairs` (R2.0: the road layer's value is read as a road kind everywhere, so its spare bits stay clear; removing the road clears the bit). Street names are generated from what stands on them ("Mill Lane", "Underbank Row") for the endpaper map, and either seat may rename one (`road.rename`).
- **Decor** [R2, R3]: `DecorDef.seats` (room for sitters, `19-evenings.md`, Places) and `DecorDef.supply` (what a piece draws on, and how it rests).

