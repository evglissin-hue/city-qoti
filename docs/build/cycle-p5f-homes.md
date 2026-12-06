# P5F: Homes that look lived in

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5f-homes` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A to P5E, P5G, P5H.

## Goal

The owner asked for more richness (2026-12-04) and picked this idea: "Laundry lines, shutters open by day and closed at night, doorsteps dressed by season (pumpkins, a wreath, pots in bloom), older buildings weathering and gathering ivy." (The trodden path to each door already exists: V3A's worn paths and the door walks; P5C owns the ground.)

When this track is done a home tells you who lives there and what time of year and day it is: the washing out on a fine morning, shutters closing at dusk, a wreath at midwinter, toys in a yard with children, an old cottage softened by ivy and weather beside a new one still crisp.

## What exists

- Building kits (`packages/art/src/kits/buildings.ts` and friends): window boxes and shutters as accent pieces from `opts.params`, roofs, chimneys, signs; levels and growing buildings (R3H, `kits/levelPieces.ts`), modules fitted to homes (`kits/modules.ts`), details and props (`kits/{details,props,yard,garden,gardens}.ts`).
- The dressing (V3): look data `packages/content/src/dressingRules.ts` (who gets a piece, at which plot anchor, how many, how they vary; rule ids append-only) resolved by `packages/art/src/dressing.ts` and drawn by `apps/client/src/render/layers/dressing.ts`, reading only the shared Mirror. The sim's own dressing ladder `packages/content/src/dressing.ts` (window boxes, a porch, ivy: sim content, not yours to change).
- The Mirror: buildings (def, level, built tick, rotation, households), households (members, children, species, savings), the tick (hour, day, season), the weather, places and decor.
- Lamplight and rooms behind windows at night (V2A), smoke from chimneys.

## Direction (the master's)

1. **Laundry lines** on fine mornings (dry, no rain, not winter's coldest), between the house and a post or a tree in the yard, the washing a household would have (small clothes where there are children), stirring with the one wind (`render/wind.ts`, `qGust`); taken in by evening and in rain. P5E's villagers may hang it out (they will look for your line).
2. **Shutters by the hour**: open in the day, closing through dusk, closed at night where a home has shutters (lit windows show around them, the light map keeps its rooms), and closed for a storm.
3. **Doorsteps by season**: pots in bloom in spring and summer, pumpkins and a sheaf in autumn, a wreath and a lantern at midwinter, boots by the door in the wet; varied by household and seeded.
4. **Weathering with age**: an older building gathers ivy on a wall, moss on the roof's north side and a softer, darker plaster at its foot, by its age in the shared Mirror (built tick) and a seeded share of homes; never on a fresh one.
5. **Who lives here**: a few signs of the household in the yard (toys and a swing where there are children, a bench and a pipe stand for elders, a bicycle wheel or a cart for a busy family), within the dressing's anchors.

## You own

- Rules in `packages/content/src/dressingRules.ts` (append-only ids, one line each), `packages/art/src/dressing.ts`, `apps/client/src/render/layers/dressing.ts`, the pieces you add in `packages/art/src/kits/{yard,details,props,garden}.ts` or a new kit, the shutters' and weathering's parts of the building kits and the building material where they live, their tests
- shots `docs/build/screenshots/p5f-*`

Not yours: the ground and the foot of walls (P5C), villagers (P5E), the sim's dressing ladder (`content/dressing.ts`), audio (never).

## Tasks

1. **Before**: a residential street close (6 tiles) and mid (20) at 8:00, 13:00, dusk and night; spring, summer, autumn, winter; an old home beside a new one; Medium; triangles and draws.
2. Laundry and shutters first, close and mid; **direction check** to the master with the shots. Then doorsteps by season, weathering, the household's signs.
3. Tests: the rules (who gets what, seeded and the same for the same Mirror; nothing outside a plot, nothing in a doorway or on a road), shutters by hour, laundry by weather, weathering by age.
4. **After**: the same shots (`p5f-after-*`), a before and after sheet, triangles and draws (dressing within its V3 budget in `22-quality.md`).

## Acceptance criteria

- [ ] Beside the befores, homes show the hour, the season and the household; laundry, shutters, doorsteps and weathering read at mid distance without clutter.
- [ ] Both seats see the same (seeded from the shared Mirror; tests show it); at rest the still frame holds (the hour's changes fold in like the light).
- [ ] Medium within budget; Low at the opening camera within 10% of today's.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built (P5F)

- **Shutters by the hour** and **laundry** live in the world material, not in geometry: kits draw a shuttered window open, shut (two leaves with a diamond cut) and a seam round the shut leaves, and a washing line's cloth, each with a glow code (`packages/art/src/homeCodes.ts`: 6 open, 7 shut, 8 washing, 9 seam). `apps/client/src/render/homes.ts` folds away whichever a vertex should not show by the share of windows shut and of lines out, which the dressing layer sets once a frame from the hour, the weather look and the season shown (`setHomeShares`, stepping in sixtieths, so the still frame holds). Shutters stay open through the lamplit evening, close as households go to bed (22:00 to midnight, 85% at most), open 5:30 to 8:00, all shut in a storm and a third against a hot afternoon; the seam burns warm at night, times the share of rooms still lit. Washing goes out 7:30 to 9:30 and in 15:30 to 18:00, none in rain, snow or a storm, fewer under cloud or fog, few in winter and none on snow; lines take turns by the day and by where they stand, and the cloth lifts with `qGust`. It covers the dressing's lines and the lines baked into grown gardens (`details.ts` `washingLine`). Lines are five or six bright pieces (a sheet, a striped shirt, a red dress, trousers; small shirts and socks with children).
- **Doorsteps by season, the wet, and the household** are dressing rules (`content/src/dressingRules.ts`, ids `home-pots` to `home-washing-small`, seeds 601 to 611) with new pieces in `packages/art/src/kits/homes.ts`. Rules gained `who.atLeast`, `who.below` (stat bounds) and `who.weather` ('wet' or 'dry'), and the stats `age`, `children` and `elders`. The wreath hangs on the door itself (marched back from the door anchor to the leaf). Yard pieces keep off the players' decor. The dressing follows the season the picture shows (a photo or debug pin included).
- **Weathering**: `render/homes.ts` `homeAges` reads the age from the shared Mirror as the buildings raised after a home (ids only grow; the Mirror has no built tick): 12 settled, 30 old, a seeded three quarters of homes. The buildings layer hands it to `kitGeometry` (`setAgeReader`); `params.aged` turns ivy on when old (`districtLook`, `homeLook`) and `weatherGeometry` greens the slope facing world north and darkens the wall foot in the vertex colors.
- Edits outside the owned paths: `apps/client/src/render/material.ts` (the homes patch; a pennant's `vCloth` now only glow 5), `apps/client/src/render/layers/buildings.ts` (the age reader, one line and the map), `apps/client/src/render/kitGeometry.ts` (the age param and weathering), `packages/art/src/geometry.ts` (`glowNow`; the AO bake skips only lit glow below 5.5), `packages/art/src/kits/{parts,district,grown,details,yard}.ts`, the registry lines in `packages/art/src/kits/index.ts` and `packages/art/src/index.ts`, and `apps/gallery/src/main.ts` (codes above 5 never glow; the shut leaves hide).
- Shots: `docs/build/screenshots/p5f-before-*`, `p5f-after-*`, `p5f-direction-sheet.jpg`, `p5f-sheet.jpg`. Numbers in `docs/build/p5f-report.md`.
