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
