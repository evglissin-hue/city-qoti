# P6B: The land around the village

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Fable. **Branch**: `cycle/p6b-countryside` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A, P6C to P6E.

## Goal

Beyond the houses the opening camera shows a large, flat, even green. The owner said "yes, go for it" (2026-12-05) to making it read as countryside: field boundaries of hedgerows and dry-stone walls, wildflower patches, a rock outcrop or a lone tree in a hedge, worn tracks between farms and the village. It is about visual taste first: apply yours, and keep the restraint P5C kept (the owner: "just don't overdo it").

When this track is done the land around a village reads as a lived-in English-ish valley seen from a hill: a patchwork with edges, texture and a few landmarks, quieter than the village and never cluttered.

## What exists

- The painted ground (`render/ground.ts`), the meadow carpet (`render/layers/meadow.ts`; P5D owns its sway, P5C added verges), nature scatter (`render/layers/nature.ts`: tufts, flowers, bushes, ferns, rocks, reeds; P5B's leaf-card bushes and hedgerows), crops and fields (P5C), the horizon and far hills (`render/layers/horizon.ts`), the forest (P5B).
- The sim owns the terrain, the trees and what is built; everything here is look only, from the Mirror through seeded hashes, and must give way wherever the player builds a road, a field or a building (the nature layer already rebuilds its chunks when the map changes).
- The opening camera on Low is what CI draws in software: keep Low within 10% of today's there.

## Direction (the master's)

Study the countryside around a model village and aerial photographs of old field systems; choose what earns its place:

1. **Field edges**: hedgerows with the odd hedge tree and dry-stone walls with a stile or a gate, drawn along a seeded patchwork that follows the terrain and keeps clear of the village (a band round it stays open, so building is never blocked by look-only clutter, and a wall gives way where a road or a building comes).
2. **Texture inside the fields**: some mown, some long grass with seed heads, a wildflower meadow or two, a few haystacks or hay rows in summer, the odd rock outcrop on stony ground.
3. **Tracks**: a few worn tracks from the village's edge out to farms and the forest, as P4's worn paths are drawn.
4. **Distance**: at the opening camera the patchwork reads as color and line, not objects; close up the pieces hold.

## You own

- A new countryside layer (for example `render/layers/countryside.ts`, one registry line) and its kit (`packages/art/src/kits/countryside.ts`, one export line), the ground paint it needs for tracks and field tones, their tests
- shots `docs/build/screenshots/p6b-*`

Not yours: the meadow's sway (P5D), the trees and the hedgerow's art (P5B's; you may place them), crops (P5C), water (P6D), wildlife (P6E), the sim.

## Tasks

1. **Before**: the opening camera over the grown village and a fresh hamlet, a field edge at 20 tiles and close, by day and golden hour, in summer and winter; Low and Medium numbers.
2. Prototype the field edges at the opening camera and at 20 tiles; **direction check** in `docs/build/p6b-report.md` with the shots. Then the rest, kept or cut by what the shots say.
3. Tests: placement (never on roads, plots, fields, water or the band round the village; gives way when the map changes; the same on both seats), budgets.
4. **After**: the same shots, a sheet, the numbers.

## Acceptance criteria

- [ ] The land around a village reads as countryside at the opening camera and holds up close; nothing blocks or clutters building.
- [ ] Medium within budget (up to 15% more triangles where it pays); Low at the opening camera within 10% of today's; at rest the still frame holds.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

**The rule I worked to**: from the opening camera the land should read as lines and tones, never as objects, and every line should be explained (a boundary parts two fields and goes somewhere). What did not meet that was cut.

**Kept**

- **The old field system** (`render/patchwork.ts`): a pure function of the tile, so both seats see the same land and no chunk needs its neighbors. Holdings are the cells of a jittered grid of sites (pitch 23 tiles); three in four are cut again by one straight line or, fewer, two parallel ones along the holding's nearest boundary (never closer than 4 tiles to it). So the lines meet in T junctions, the fields come as blocks and strips, and every line closes: nothing ends in the middle of a meadow (only the forest, the water and the village interrupt).
- **Hedges and walls** (`render/layers/countryside.ts`, `packages/art/src/kits/countryside.ts`): a piece every 0.96 tiles along each line, its ends on the ground and tilted to the slope. P5B's hedgerow, each hedge its own shade of green and its height wandering along the run (tall stretches and laid ones, so the line is uneven from a hill), with a hawthorn (a large bush) standing up out of about one piece in fourteen and a big old thorn, the hedge's tree, out of one in twenty-two; in stone districts (a broad noise, about a quarter of the valley) a dry-stone wall instead: a battered body in six runs of pale stone, darker in the lower lift, under a cope of upright stones; far off it is one pale prism with a light top and casts no shadow, so it reads as a thin light line and never as a dark scratch. Each line has one gateway (a five-bar gate, or a gap) and the odd gap.
- **Giving way**: pieces stand only on grass and meadow, off water and its bank, trees, roads, buildings, decor, tended fields (P5C's own hedges stand there) and steps in the ground, and outside a band of 6 tiles round any building, 3 round any road and 6 round the start. The layer rebuilds the chunks round any change to those layers, so a line recedes as the village grows.
- **Hay fields and shades** (`render/ground.ts`): on plain grass the long grass (the paint, the meadow carpet and the tufts all read `meadowAmount`) stands in three fields in ten, with a headland, where it stood in noise blobs; each field's grass is up to 10% lighter or darker (about one pasture in six is freshly mown instead, in faint stripes a tile wide), easing to none at the boundary so no step shows where a hedge has given way. Brightness only: the soil's richness owns the grass's hue, and the fields must not lie about it.

**Tried and cut**

- **Plain cells** (the first patchwork): every junction a Y, every field the same size. It read as a honeycomb from the opening camera. Joining cells in twos and fours helped the sizes and kept the Ys; the cuts gave T junctions and strips.
- **Walls on the rim's bare rock**: they enclosed nothing and scribbled on the hillside.
- **Per-field hues** (a lush field, a dry one): the same greens the soil's richness uses.
- **Cuts at any angle**: they left slivers beside the old boundaries.

**Not built, on purpose**

- **Tracks**: a worn track across open land reads as a road the players did not build, in a game where roads are the players' main mark. The gateways already say where one would go.
- **Haystacks and hay rows**: P5C's stubble and stooks carry late summer on the tended fields; more would be props on a lawn.
- **Outcrops, stiles, hedge trees as trees**: the nature layer already scatters rocks; a stile is smaller than a pixel at the opening camera; a look-only tree that no forester can fell would be a small lie, so the hedge's accent is a hawthorn bush.

**Numbers** (the grown village, summer, the opening camera, 1366 x 768; before is the integration branch at `efc6e307`)

| Preset | Draws before, after | Triangles before, after | The layer's own triangles |
|---|---|---|---|
| Low | 85, 84 to 88 | 0.428 M, 0.449 M (+4.9%) | 22.8 k |
| Medium | 205, 219 | 1.521 M, 1.648 M (the after frame was caught while sampling; the layer itself adds 2.9%) | 44.3 k |

A near wall piece is up to 156 triangles and a far one 10; a far gate 26. The layer is static: the view settles to `still` and `idle` as before, and the hedges thin once a day with the season like the garden ones.

**Tests**: `render/patchwork.test.ts` (the same pieces every time, each on its own tile, runs a piece apart with nothing doubled, a line parts two fields, hay in about three fields in ten with a headland, shades ease at a boundary), `render/layers/countryside.test.ts` (open grass only, the bands round the start, a building and a road, the same on both seats, gives way to a new building and to decor), `packages/art/src/countryside.test.ts` (one tile long, on the ground, budgets, seeded).

**Edits outside my paths**: one registry line each in `render/layers/index.ts` and `packages/art/src/kits/index.ts`; `render/ground.ts` (`meadowAmount` reads the hay fields; a field's shade in `tile()`).

**After the master's direction notes**: far walls pale and shadowless (they read as black scratches), hedges lighter with a wandering height and the old thorns (they read as even cracks), stronger field shades and the mown stripes, fewer cuts so the wide view is not a net. Not taken: small closes near the village and larger fields farther out, because the patchwork is a pure function of the tile and the village moves and grows (the open band already keeps the village's own ground clear); and an oak or ash as the hedge's tree, for the reason above (the old thorn does that job at about a tree's lower height). `meadow.ts` is untouched (P6F's now): the hay fields reach the carpet through `meadowAmount` in the ground paint only.

**Shots**: `docs/build/screenshots/p6b-sheet.jpg` (ten pairs: the opening camera in summer, at golden hour and in winter; the valley from 120 tiles; the land from 40 tiles in the same three lights; a hedge and a wall close; a fresh hamlet), from `apps/client/e2e/p6b-shots.mjs`.

**Round three (the master's last notes)**: a cut whose end would land on an old corner, or on a neighbor's cut arriving from the other side, is not made; where four holdings meet at almost one point one boundary stops a gateway short, so every meeting is a T or a three-way corner. Walls and gates fade out by 105 tiles (Medium), since they cannot read as walls from farther. A run cut at both ends by the open band or anything built does not stand at all (`anchored`), so no stroke is left alone in the grass; a change therefore rebuilds chunks up to 40 tiles round it. A field hedge never thins below a quarter, so in winter it keeps a snowy evergreen body (holly and ivy) where the garden hedge goes to bare stems. Low at the opening camera after this round: 88 draws, 0.446 M triangles (+4.3%), the layer 18.7 k; Medium 214 to 220 draws, the layer 33.1 k (2.2%).
