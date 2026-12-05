# P5B: Trees, second round

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Fable. **Branch**: `cycle/p5b-trees` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A, P5C to P5H.

## Goal

The owner, 2026-12-04, after P4E's moonshot: "trees look somewhat good from afar, but pretty strange up close or mid distance. i think we can iterate more here." And when picking this track: "they bother me 🙂 they don't look THAT great even from afar tbh, so we can change that bit too. pls ask fable to apply visual taste as much as poss." Their close-up at night: `docs/build/screenshots/p5-owner-03-night-canopy.jpg` (dark lumpy crowns with light round spots on them).

This track is about taste. When it is done a tree is something you want to zoom in on: a characterful silhouette, foliage that reads as leaves at every distance, light that shapes it, and a forest that reads as a living canopy with depth rather than a carpet of similar blobs, by day, at golden hour and at night, in every season.

## What exists (P4E, as built: `docs/spec/17-presentation.md`, the P4E paragraph under Visual direction)

- A crown is the smooth union of 7 to 9 ellipsoid lobes (`packages/art/src/crown.ts`, `lobedShell`: 320 triangles near, 80 far), normals leaning 0.82 toward the crown's center, one light baked from crown space. Pines are 4 to 6 drooping, scalloped skirts. Trunks fork into boughs; a bare winter tree is its branches with snow. The far level is 3 lobes (66 to 86 triangles; pines 42).
- The crown material (`apps/client/src/render/treeMaterial.ts`): wrap light, rim translucency, a sky rim, per-tree hue, an object-space Worley pattern of "leaf clusters" (the round spots in the owner's night shot), blossom dots, autumn by cell, lamplight from below at night. Leafy edges are geometry (an alpha cutout showed back faces as ghosts and needed a second depth program).
- The layer and levels: `render/layers/trees.ts`, `render/scatter.ts` (the instanced field and the level swap), `render/thin.ts` (seasonal thinning), `render/lod.ts`; the kit `packages/art/src/kits/trees.ts`; bushes and hedgerows `kits/nature.ts`; fruit trees `kits/decor.ts` (`fruitTree`) and orchards `kits/village.ts` (`orchardTree`); tests `packages/art/src/{trees,crown,fruitThin,orchardGreens}.test.ts`.
- Looking: the gallery (`npm run dev -w @qoti/gallery`: `?scene=seasons&rows=oak,birch&day=5`, `?set=trees`), the game (`?debug&fixture=grown&quality=medium&season=spring&day=3&weather=clear&clean`, `__qoti.forestEdge()`, `__qoti.look(x, z, dist, turn, tilt)`, `__qoti.setHour(h)`), and `apps/client/e2e/p4e-game-shots.mjs` (the opening camera, a forest edge 11 tiles out and close at 6).

## Taste first

The game's look is the Painted Miniature (`17-presentation.md`, Visual direction): a model village under a warm lamp, soft palette, detail drawn in the shader, ambient occlusion and warm haze. Apply your own visual judgment above any rule here, and say what you see as you go. Things to study and steal from: model-railway trees built of clump foliage (fine-grained foam clusters on a wire armature: irregular outlines, light through the gaps, darker hollows, a few clusters catching the sun); the painterly trees of cozy diorama games; illustration (big shapes first, value before color, texture only where the eye rests).

What the owner reacts against: the round spots (a pattern reads as a pattern), lobes fusing into balloons and broccoli at mid distance, and sameness across a forest. What they liked: the meadow's grass blades, which give a flat plane real volume.

Principles worth holding:

1. **Silhouette first**, per species and per tree: asymmetry, a lean, gaps where the sky shows through, an outline that is leafy up close and soft at a distance, never smooth and never a perfect lump.
2. **Value structure**: a lit top, a mid body, a cool underside and darker hollows between clusters, readable as a squint test at 60 tiles.
3. **Texture at the right scale**: a fine leafy grain where the eye is close, fading to quiet value variation with distance, never repeating spots or a visible tile.
4. **Variety**: hue, value, size, shape and lean differ between neighbors; a forest edge has depth (shadowed gaps between crowns, a lighter rim of young trees, the odd taller one).
5. **Night**: a moonlit top and a lamplit underside near lamps, quiet dark masses elsewhere; no glowing pattern.

Techniques to weigh (prototype, compare with shots, then choose): alpha-tested leaf-cluster cards on the crown (the classic stylized foliage: quads carrying a procedurally drawn leaf-cluster texture, normals taken from the crown's volume; solve the back-face ghosts P4E saw with a depth material or a cheaper ordering, and keep the shadow map honest), clump-foliage meshes (many small irregular clusters with gaps), or a reworked shell with a painted leaf-cluster texture and silhouette cards only at the rim. Pick by what reads best near, mid and far inside the budget; mixing (cards near, shells far) is fine if the hand-off does not pop.

## You own

- `packages/art/src/{crown.ts,dabs.ts}`, `packages/art/src/kits/trees.ts`, the bush and hedge builders in `kits/nature.ts`, `fruitTree` in `kits/decor.ts`, `orchardTree` in `kits/village.ts`, the tree helpers in `geometry.ts`, their tests
- `apps/client/src/render/{treeMaterial.ts,thin.ts,lod.ts}`, the tree level rules and the instanced field in `render/scatter.ts` (keep the meadow's grass and its material exactly as they are), `render/layers/trees.ts`, the trees' part of `render/seasons.ts`, a new forest floor layer (`render/layers/forestFloor.ts`: roots, leaf litter, shade plants under the canopy, registered with one line), the gallery's tree and season scenes
- shots `docs/build/screenshots/p5b-*`

Shared: sway uses the one wind (`render/wind.ts`: bind `windUniforms(env)`, paste `WIND_GLSL`, bend with `qGust(xz, uTime)`); P5D owns its feel. P5C owns the rest of `kits/nature.ts` and the ground; P5D the sky and the moonlight's uniforms (read the env the renderer already fills).

## Tasks

1. **Before**: single oak, birch and pine close and mid; a forest edge at 6 and 11 tiles; the opening camera; the grown village mid; by day, golden hour and night; spring, summer, autumn, winter; Medium and a few High; Low at the opening camera; triangles and draws (`__qoti.layerTriangles()`, `v4-perf.mjs`).
2. Prototype on the oak near, mid and far; **direction check** to the master with the shots before going broad. Then birch, pine, bushes and hedges, fruit trees, the far level and the forest as a whole, night, the seasons, the forest floor.
3. Tests: budgets (`trees.test.ts`: raise only where the frame fits, numbers in the report), species silhouettes distinct, far inside near's outline, winter bare trees, no repeating pattern artifacts (whatever check fits your technique).
4. **After**: the same shots (`p5b-after-*`), a before and after sheet, triangles and draws on Low, Medium and High.

## Acceptance criteria

- [ ] Beside the befores, trees read as foliage near, mid and far: no round-spot pattern, no balloon lumps, species and individual trees distinct, a forest with depth at the opening camera, and a quiet, moonlit night.
- [ ] Medium within 300 draws and 3 M triangles in the grown village and forest scenes (today's village at 70 tiles is about 1.38 M moving); Low at the opening camera within 10% of today's triangles and draws; at rest the still frame holds.
- [ ] Seasons work (spring blossom, autumn by tree, winter branches with snow, pines keep their needles); the meadow's grass looks and sways exactly as before.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

**The technique: clump foliage of leaf cards.** I tried the brief's first option and kept it, because it was the only one that fixed all three of the owner's complaints at once: the spots (there is no drawn pattern left), the balloons (a crown is separate pads, not a union) and the sameness (every card, clump and tree is its own).

- **A crown** is 4 to 9 clumps on the boughs (`kits/trees.ts`, `clumpCrown`: rings of pads round the crown's ellipsoid, one side heavier, each clump its own size, tint and thinning roll; three shapes a species). Each clump is a small dark core (20 triangles; an octahedron far) under leaf cards (`crown.ts`, `leafCards`, `clumpCoreInto`). Cores are opaque, so nothing shows through a crown but its own shade: no back-face ghosts.
- **A leaf card** is a quad whose six corners sit at its center, with a `card` attribute (corner offset, corner place). The crown material (`render/treeMaterial.ts`) spreads the corners in view space, so the card faces the camera from any side, and cuts it to a hanging spray of twelve small pointed leaves (`qLeafMask`). The first two masks radiated from a center and read as stars and flowers, a pattern again; the spray has no center. Under about ten pixels a card relaxes to an uneven lump (never a disc: a crown of coins is a pattern too).
- **Value first**: each card's color is baked from where it sits (a clump's top, the crown's height, how far it stands proud of the core, its own luck) through an S curve between a cool deep shade, the leaf's color and a warm sunlit green; its normal leans 0.3 from its clump toward the crown; it takes the sun's shadow whole, with the shadow filter turned by the card's id rather than the pixel (three's per-pixel turn stippled whole cards on a shadow's edge).
- **Shadows**: a depth material (`createCrownDepthMaterial`) draws the same cards turned to the sun and cut to the same leaves (mirrored, since the shadow pass draws back faces).
- **Species**: oaks are broad heads of pads; birches keep their white trunk up through small hanging sprays; pines keep P4E's skirts as their shade, with needle boughs hanging from each skirt's edge (the first try, thin needles every way, was a haystack). Winter oaks and birches are P4E's boughs and twigs; the last leaves of autumn hang on with no core behind them.
- **Seasons** stay in the shader, by tree and now by card: autumn gold, amber and rust, blossom as whole clusters on some birches, snow on upward leaves.
- **Wind**: the crown leans downwind with `qGust` and its cards flutter, on `env.staticTime` (still at rest).
- **The far level** is the same tree in 3 or 4 larger clumps, kept inside the near outline (a test caught the first far oak standing 0.2 taller than the near one).
- **Bushes and hedgerows** are leaf cards too (`params.cards`); `ScatterKind` gained an optional `material` and `depthMaterial`, and the nature layer hands those two kinds the crown material.
- **Fruit and orchard trees** draw with the kit material, which has no cards. `softCrownInto` now builds their geometric cousin: a core in each lobe under pointed leaves shingled down it, one triangle each with its own value. It is a different hand from the forest's (facets, not sprays) and sits with the village's faceted kit; the gumdrops are gone.
- **The forest floor** (`render/layers/forestFloor.ts`, art kit `forest-floor`): where a grown tree has four or more tree neighbors, fallen-leaf litter lies flat (cards on the ground) with two or three understory sprays. It is quiet in summer by intent (the first colors read as mud stains on the lawn and were toned to dark olive and kept inside the wood); in autumn it turns with the trees and a wood stands in its own gold; snow covers it. Within 46 tiles at Medium, 23 on Low, no shadows.

**What I cut or did not do**: the Worley leaf cells and blossom dots (the round spots); the alpha-cut rim idea; a thin-needle pine; roots in the forest floor (the trunk's own root spurs already read); any change to the meadow's grass or its material (untouched: `createFoliageMaterial` is as it was, bushes and hedges simply no longer use it).

**Numbers** (1366 x 768, the grown village, summer, same cameras, before to after, draws / triangles of the last frame):

| Camera | Preset | Before | After |
|---|---|---|---|
| Opening (60 tiles) | Medium | 207 / 1.62 M | 210 / 1.62 M |
| Village (30) | Medium | 176 / 1.35 M | 181 / 1.43 M |
| Forest edge (11) | Medium | 166 / 1.33 M | 170 / 1.43 M |
| Opening | Low | 104 / 0.52 M | 104 / 0.55 M (+5%) |
| Forest edge | Low | 115 / 0.52 M | 118 / 0.57 M (+8%), once settled |
| Opening | High | 188 / 3.53 M | 192 / 4.27 M |

`v4-perf.mjs village` (70 tiles, moving): Low 100 draws, 0.43 M triangles; Medium 164 draws, 0.99 M (the brief's figure for today was about 1.38 M). Kit triangles: oak 584 near and 76 far, birch 546 and 82, pine 380 and 66 (P4E: 320 in the crown shell plus the trunk near, 66 to 86 far, pines 190 to 270 and 42). High at the opening camera grows by a fifth (it draws the near level over the whole view); it was already over 3 M before. On Low, after a camera jump the layers take a few seconds longer to settle (shadow passes ran for about 12 to 18 s in software rendering, where they were done by 12 s before); settled, the frame is as above. At rest the frame holds (`still` and `idle` on Medium).

**The camera**: the rig clamps zoom at about 11 tiles, so the brief's "close at 6" is the same picture as the edge at 11; the shots use a canopy close-up from the owner's angle instead (`apps/client/e2e/p5b-shots.mjs`, `canopy`).

**Shots** (`docs/build/screenshots/`): `p5b-before-*` and `p5b-after-*` by season, hour and camera (`<season>-<day|golden|night>-<open|village|edge|canopy>[-high|-low]`), sheets `p5b-sheet-day.jpg`, `p5b-sheet-light.jpg`, `p5b-sheet-seasons.jpg`, gallery `p5b-after-gallery-{seasons,trio-close,far}.jpg` (P4E's own `p4e-after-seasons.jpg` and `p4e-dir-oak-*.jpg` are the single-tree befores), the direction check `p5b-dir-*`.

**Outside my paths**: `render/layers/nature.ts` (the crown material for the bush and hedgerow kinds, about 20 lines), `render/layers/index.ts` and `packages/art/src/kits/index.ts` (one sorted line each), `packages/art/src/geometry.ts` (`ShapeBuilder.points`, additive), `apps/gallery/src/seasons.ts` (card rows).

### Round two (2026-12-05)

The master's review, taken in `docs/build/p5b-report.md` (newest last): value grouped by pad before leaves, leaves at about 0.7 of the first size, a lifted and warmed sunlit side, darker crown skirts so neighbors part, livelier pine boughs, P5D's new `qGust`, a cheap far mask, and leaf cards in the kit material (`packages/art/src/leafCard.ts`: the card's corner and size in the `surface` byte, ids 32 to 95) so fruit and orchard trees wear the forest's foliage. The shingled-leaf crown above remains only as the bush's kit-material fallback. More edits outside my paths: `packages/art/src/materials.ts` (`patchKitShader`: five insertions and one sway term, the kit material only), `packages/art/src/geometry.ts` (`kitCard`, bounds grown by the widest card), `packages/art/src/index.ts` (one export line), `apps/gallery/src/{seasons,main}.ts` (fruit rows drawn with the kit material).
