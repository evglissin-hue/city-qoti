# V5A: The Steam kit on buildings

**Iteration**: V5 Age of Steam, inside I4 wave one (`31-parallel-development.md`: V5 runs with I4's wave). **Wave**: parallel. **Branch**: `cycle/v5a-steam-buildings`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable. **Ports**: client 5279, relay 8889.
**Depends on**: I4.0. **Runs alongside**: I4A to I4H, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 12, 19, 23, 24, 28, 29, 37, 40).*

## Goal

A Town in the Age of Steam reads as a picture-book canal town of the 1800s (`18-eras.md`): brick and stucco, slate and mansards, sash windows in a regular grid, iron railings and balconies, chimney stacks, terraces of two to four floors, standing beside the Old Age core it grew from. On the V1 material an era is a parameter set, not a rewrite (`i4-visual-planning-notes.md`): the same kits draw both eras, two levels each, and a restyle rebuilds one building through its kit key. The era's new buildings each get a silhouette of their own. The B concept's Steam stills (`docs/build/screenshots/v0-b-steam-*.jpg`, `v0-lean-b-steam-*.jpg`, kept in the tree) are the target; every budget holds.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; the rulings above; File ownership V5A; Panels and the views they read)
- `docs/build/i4-visual-planning-notes.md` (the V3 part, now V5, and "What V4 leaves V5"; its script names are gone: pictures come from `npm run shots`, numbers from `tools/measure/`)
- `docs/spec/18-eras.md` (The three eras, Rules, Data); `docs/spec/17-presentation.md`: Visual direction (both passes), Palette (P13's earthier roofs), Style kit (eras)
- `docs/spec/20-architecture.md`: Rendering, Lean renderer, V1, V3 and V4 contracts, I4 contracts; `docs/spec/22-quality.md`: the budgets by preset, the redesign's budgets

## You own

The V5A paths in the wave notes: in `packages/art/src`, `kits/{parts,roofs,details,style,district,grown,rows,buildings,business,workplaces,workshops,services,specialized,village,modules,construction}.ts`, kits for the new buildings, `surface.ts` and `patterns.ts` (new surfaces), `materials.ts` values, `palette.ts` by append (shared with V5B); in the client, `render/layers/buildings.ts`, `render/kitGeometry.ts`, `render/defs.ts`, `render/lots.ts`, the debug era switch for kits; the gallery's Steam section (`apps/gallery`); a `steam` scene in `tools/shots/shots.mjs`; tests beside the files.

## You can rely on

- I4.0: `params.era` in each building's kit params (absent while it is the Old Age, so today's keys and pictures are unchanged; present as `'steam'` for a building of the era), `BuildingView.era`, `style` and `district`; `DistrictStyleDef.era` and the two Steam styles (`terrace`: Brick Terrace; `crescent`: Stucco Crescent) in content; `KitAnchors.stacks` (empty on every kit; fill it for the steam mill and the Glassworks, V5B draws the plumes from it); the new buildings' defs with stand-in kits: the clinic and the Merchants' house (`townBuildings.ts`), the steam mill, the Glassworks, the Printing Press (`steamBuildings.ts`), the library, the theater, the inn, the post office, the Lighthouse (`eveningBuildings.ts`).
- As built: the kit key (`render/kitGeometry.ts`: every param, so `params.era` rebuilds a building alone when it changes; the effects layer's anchors are keyed the same way); kit selection by def (`render/defs.ts`, `artKitId`); rows, storeys, corners and party walls from the lots (`render/lots.ts`, `rowParams`, `rowEaves` without an era today); two levels from one path (`ShapeBuilder`'s `detail`, `nearOnly`, `essential`, `proxy`); joined facades and party walls; palette 2.0's Steam swatches (`stuccos`, `bricks`, `slates`, `zinc`, `copper`, `flatRoof`, `chimney`, `shopfronts`, `awnings`); the parts already there (iron railings, sash windows in `grown.ts`, balcony, arcade and tower modules, slate and gambrel roofs, no mansard); the district styles' art matcher (`kits/district.ts`'s `districtStyle`, which matches ids by substring); weathering by age; the still frame (`render/cache.ts`: a restyle is a `content` change that folds in, never a restart).

## Tasks

1. **The era as a parameter set** on the shared parts (walls, roofs, windows, doors, chimneys, details): taller floors, sash windows in a regular grid, a mansard or a shallow slate pitch, stone or stucco dressings, iron railings and balconies, chimney stacks, the Steam swatches and surfaces. An Old Age cottage and a Steam townhouse share parts; the era chooses proportions. A revival (an older style chosen on purpose) draws the older era.
2. **The two Steam styles** in `kits/district.ts` and `kits/style.ts` (Brick Terrace: red brick, slate, sash windows, stacks; Stucco Crescent: cream stucco, iron balconies, slate mansards), keyed by era; the four Old Age starters unchanged.
3. **New surfaces** where a Steam look needs one (`stucco`, smoother than plaster with ashlar lines, at least): only surface ids 25 to 31 are free (32 and up are leaf cards), the room layers follow the surfaces in the pattern array (`surface.ts`), and `surface.test.ts` and the gallery's `COLOR` record pin them: move each pinned number with the reason. `wroughtIron` (22) already is dark painted metal, and streets already draw granite setts in the roads shader: reuse them.
4. **The era's buildings**: the steam mill (an engine house with a tall stack; the stack's top in `KitAnchors.stacks`), the Glassworks (a cone or furnace; its stack in `stacks`), the Printing Press, the clinic, the Merchants' house (three storeys), the library, the theater, the post office, the inn (with a sign), the Lighthouse; each with near and far levels, a building site (`kits/construction.ts`, `MASSING`) and its level look where R1E and R3H give one.
5. **Selection and rows** (`render/layers/buildings.ts`, `render/kitGeometry.ts`, `render/lots.ts`): the era from `BuildingView.era` through `params.era`; rows join across eras where V3B's rules allow (a Steam terrace beside an Old Age cottage steps its roofline, never floats); a finished restyle rebuilds that building alone (a `content` still change, the shadow pass only if a caster changed).
6. **The debug switch**: `?debug&era=steam` (V2A's lamp switch) also reaches the kits, drawing every building as Steam on the client, for before and after on one build.
7. **The gallery**: a Steam section with each era's parts side by side, the new buildings, a terrace of 20 at both levels.
8. **Pictures and numbers**: take `npm run shots -- grown --tag before` on the hub before your first change; add a `steam` scene (the grown village drawn as Steam with the debug switch, by day, golden hour and night, default camera and street zoom; I4H's Town fixture too once it lands); `tools/measure/perf.mjs` moving and idle on every preset against the before (`QOTI_QUERY=era=steam`); attach both sets to the pull request beside the B concept's stills.

## Acceptance criteria

- [x] No `I4 stand-in (V5A)` marker is left.
- [ ] A Steam street reads as the B concept's from the default camera and close up, and an Old Age core inside Steam rings reads as one town grown over time (pictures; the owner's and Kat's eyes at the playtest evening).
- [ ] Every budget in `22-quality.md` holds on Medium, moving and idle: draws and triangles from `perf.mjs`; a block of 24 joined homes within `packages/art/src/rowBudget.test.ts`'s 3,000 far and 70,000 near, and `rowCap.long.test.ts`'s 150 a far row kit.
- [ ] Nothing reads the sim; nothing in the sim changes; a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers, build and e2e pass.

## Out of scope

Lamps, smoke plumes, street furniture, the era moment's grade and fireworks, clothing and the era's Hearth pieces (V5B); canals, locks, barges and the rim (wave two); the horse tram (I5).

## Notes

- A restyle never changes a footprint (Ruling 29): a mansard adds no tiles.
- The cozy ceiling: four floors at most outside landmarks (`18-eras.md`).
- A kit change must never pop the still frame: go through `ctx.invalidate()`, and keep a restyle to one building's rebuild. Def-only geometry (ghosts, thumbnails, overlays: `buildingGeometry(defId)`) has no style or era: decide whether the picker's thumbnails of the era's buildings need one.
- The clone may be shallow: `git log -- <file>` lies about who touched a file; read first-parent merge diffs.
- Run it as the build and review loop: one or two rounds of quality check and player's chair (pictures in every scene and hour, not only yours) before the pull request.

## As built

Built on `cycle/v5a-steam-buildings` as the build and review loop: the master built the era set, the two styles, the Merchants' house and the client wiring; three executors each built three of the era's buildings from one brief (the steam works, the town's services, the evening places); the master then reviewed every kit in the gallery near, far and at night, fixed what the checks and the pictures found, and looked at the running game drawn as Steam.

**The era as a parameter set** (`packages/art/src/kits/era.ts`). `kitBuilder(opts)` binds an `EraSet` to the kit's `ShapeBuilder` (a WeakMap, so no part's signature changed); `wallsBody`, `roofPart`, `windowPart`, `doorPart`, the chimneys and the porch read it through `eraWall`, `eraRoof`, `eraWindow` and `eraSet`. No set is bound in the Old Age, so the Old Age draws vertex for vertex as before (`era.test.ts` holds it for every row home in every starter style at both levels, and the art tests that stood before this cycle pass). Looks go through `eraLook` in `kits/district.ts` (`districtLook` and `homeLook`), floors through `eraRise`: `storeyWall`, `storeyLift` and `rowEaves` take the era last, so a kit's walls and what its neighbors are told still come from one sum. `'mansard'` is a roof shape (`kits/roofs.ts`), `steamDormer` and `ironBalcony` are parts (`kits/parts.ts`, `kits/details.ts`).

**The two Steam styles** are `BRICK_TERRACE` and `STUCCO_CRESCENT` in `kits/district.ts`, matched before the four starters. The row homes (`kits/grown.ts`, `kits/buildings.ts`) give them a formal front (the ridge along the street), the crescent a mansard with dormers on the wall head and a balcony across the first floor.

**One new surface**: `stucco` (25). `SURFACE_LAYERS` and `ROOM_LAYER` moved to 26 and the pattern array to 34 layers; `surface.test.ts` and the gallery's `COLOR` record move with it, and `weathering.ts` counts stucco as a wall.

**The era's buildings**: `steam-mill`, `glassworks`, `printing-press` (`kits/steamWorks.ts`), `clinic`, `library`, `post-office` (`kits/townServices.ts`), `theater`, `inn`, `lighthouse` (`kits/eveningPlaces.ts`) and `merchant-house` (`townhouseOf` in `kits/grown.ts`, a row kit), each registered, each with a `MASSING` line for its site, each with tests beside it. The mill's stack and the Glassworks' cone fill `anchors.stacks`; the inn has `anchors.sign`. Content reaches the kits through `art.params.kit`: the steam mill, the Glassworks and the Printing Press already named theirs, and the clinic and the Merchants' house gained the param here. The library, the theater, the inn, the post office and the Lighthouse have their defs on the hub (`packages/content/src/eveningBuildings.ts`), and each already names its kit here.

| Kit | Footprint | Near | Far |
|---|---|---|---|
| steam-mill | 2x3 | 4,498 | 352 |
| glassworks | 3x2 | 2,050 | 294 |
| printing-press | 3x2 | 3,124 | 216 |
| clinic | 3x3 | 3,906 | 390 |
| library | 3x3 | 4,291 | 523 |
| post-office | 2x2 | 2,625 | 197 |
| theater | 4x3 | 3,349 | 453 |
| inn | 3x3 | 3,861 | 398 |
| lighthouse | 2x2 | 3,697 | 460 |
| merchant-house | 2x2 | 3,174 (4,026 at most joined, in stone) | 134 (148 at most in a row) |

(The most over seeds 1 to 6 in both eras.) A block of 24 joined Steam homes is 40,094 near and 2,078 far; the far row cap of 150 holds for every row kit, look, seed, storeys and corner in both eras (`rowCap.long.test.ts`, the most is 148).

**The client.** `buildingParams` writes `style` and, outside the Old Age, `era`; `rowParams` names a neighbor's eaves by the neighbor's era. A finished restyle changes that building's key and its two row neighbors' party heights (they must step to its new eaves, or it would float), so at most three geometries are rebuilt and the layer invalidates once. The debug switch is `parseKitEraPin` in `render/kitGeometry.ts`: `?debug&era=old|steam|bright`, and with a later era `&style=terrace|crescent|steam`.

**Decided.** Portraits and ghosts (`buildingGeometry(defId)`): a def that lists eras and not the Old Age (the steam mill, the Glassworks, the Printing Press) is drawn in its first era, since it can only be built there; a def every era may build keeps its Old Age portrait, since a portrait is drawn once and kept and the building takes its era when it is built. The Bright Age has no set yet and draws as Steam, never as the Old Age.

**Pictures and numbers** are on the pull request: the before set on the hub, the `steam` scene's seven stills, the gallery's Steam scene and the perf table.

**Edits outside the owned paths**, each small: `packages/art/src/weathering.ts` (stucco in the walls list), `apps/gallery/src/surfaces.ts` (the stucco swatch), `packages/content/src/townBuildings.ts` (`params.kit` for the clinic and the Merchants' house), and pinned numbers or lists in tests: `surface.test.ts` (the layer counts), `kits.test.ts` (near budgets for the ten kits), `levels.test.ts`, `rowCap.long.test.ts` and `rowBudget.test.ts` (the Merchants' house and the Steam looks added to what they walk), `roofs.test.ts` (the mansard), `flameFaces.test.ts` (the Lighthouse's lamp as a named exception at 0.065: a volume, and the light the building is for).

**Left for others.** The Town fixture's pictures wait for I4H's fixture; until then the debug switch draws the grown village as Steam. Plumes from `stacks`, lamps and street furniture are V5B's. One thing seen and not changed, because it is the same in the Old Age on the hub: at the far level a thin line of ground shows between a building's footing and its walls from above (`shell` drops the footing's top face far off).
