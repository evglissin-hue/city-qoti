# P4E: Trees, a moonshot

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4e-trees` (its own session, started from `claude/quirky-ramanujan-j4u3ow`; push to `cycle/p4e-trees`).
**Runs alongside**: P4A to P4D, P4F, P4G.

## Goal

The owner, 2026-11-29: "I really don't like the way how trees look. I know it's been quite a challenge, but I would love for you to aim for a bit of a moonshot here and try to really improve how the trees look." The buildings are the bar ("the buildings right now look just brilliant"). When this track is done, a tree reads as a soft, living mass of foliage lit by the sun, the way a painted miniature or a storybook illustration shows one: a lumpy, characterful silhouette per species, smooth light across the whole crown (bright warm top, cool shaded underside, a glow where the sun comes through the edge), leafy broken edges up close, branches you can see in a thin crown and in winter, and a forest that looks as good from the opening camera as a single tree does up close, all inside today's budgets.

## What the master's trace found (2026-11-29)

- The forest has oak, birch and pine (`packages/content/src/trees.ts`), stages scaled 0.32, 0.52, 0.76, 1 (`packages/art/src/kits/trees.ts:25`), three mature shapes each: 18 fixed geometries in all (`render/layers/trees.ts:62`). Decor fruit trees (apple, cherry, pear: `packages/art/src/kits/decor.ts:20, 200`) and orchard trees inside building kits (`kits/village.ts:125`) are built separately.
- A crown is octahedron blobs (`geometry.ts:688-775`, 8 triangles each, 32 when subdivided, only the first clump subdivided), shrunk and darkened, then 132 to 240 single opaque triangles ("dabs") laid over it with their own tints (`dabs.ts:152-331`). Normals are smooth ellipsoids biased upward (`trees.ts:246-260`); trunks and pine cones are flat-faceted. Vertex colors only. This is the "crumpled paper" look in the owner's shots.
- Near about 200 to 385 triangles a tree, far 16 (a 3-sided stick and a 10-triangle dome painted with the dabs' mean color, `trees.ts:128-153`). The swap is at 72 x decorDistance/80 (36, 72, 126, 180 tiles Low to Ultra), and on Low and Medium a forest tree (no building within 6 tiles) swaps at 0.4 times that (`layers/trees.ts:35-39, 266`, `scatter.ts:137, 320-328`). The opening camera is 60 tiles out (`renderer.ts:349`): **on Medium the whole forest at the opening camera is 16-triangle domes.**
- Shading: `createFoliageMaterial` in `render/scatter.ts:386-577` (a `MeshStandardMaterial`, roughness 0.92, patched by `onBeforeCompile`), shared with the meadow's grass (surface 10) and leaves (surface 13). Wind bends the tree with height squared (`:444-450`); its clock stops when the camera rests (`renderer.ts:641`), on purpose (the still frame is cached at rest, V4). Seasons in the shader: tint, autumn gold to red per tree, blossom strokes on 42% of deciduous trees, bare winter shrinking the crown 18% and cutting holes (`:499-532`), snow on upward faces, lamplight from below at night (`:548-571`). Dabs thin by season (`render/thin.ts:16-26`). There is no branch geometry: a winter tree is a brown ball with holes. No translucency, no bark pattern. Shadows use no custom depth material.
- Budgets: `packages/art/src/trees.test.ts:26-46` (near under 900, far under 60, far under a quarter of near, far inside near's outline; three distinct mature shapes), `kits.test.ts:95-106` (decor under 400; fruit trees are at 357), `docs/spec/22-quality.md` (trees and meadow within 0.5 M triangles in the village scene; Medium 300 draws and 3 M triangles; the owner's M4 holds Medium's moving budget, 5.7 to 7.6 ms GPU by day).
- To look: the gallery (`npm run dev -w @qoti/gallery`, port 5174: `?scene=seasons&rows=oak,birch&day=5` uses the real foliage shader; `?set=trees` shows the counts), and the game with `?debug` (`__qoti.look(x, z, dist, turn, tilt)`, `__qoti.setHour(h)`, `?debug&season=autumn&day=3`, `__qoti.layerTriangles()`; `?fixture=grown` for the village; `apps/client/e2e/v2-shots.mjs v2b` for tree shots).

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: Visual direction (B, Painted Miniature), Visual direction second pass (2. A painted green world), Seasons and weather visuals, Quality presets
- `docs/spec/22-quality.md`: the budgets table and Painted green
- `docs/build/cycle-v2b-green.md` (As built: the dab kit) and `cycle-v1c-ground-nature.md` (As built)
- The files named above

## You own

- `packages/art/src/kits/{trees,nature,greens}.ts`, `packages/art/src/dabs.ts`, the tree helpers you add to `packages/art/src/geometry.ts`, `fruitTree` in `kits/decor.ts` and `orchardTree` in `kits/village.ts`, `packages/art/src/{trees,dabs,fruitThin,orchardGreens,v2bDetails}.test.ts`
- `apps/client/src/render/{scatter.ts (the foliage material and the tree level rules),thin.ts,lod.ts}`, `render/layers/{trees,nature}.ts`, the trees' part of `render/seasons.ts`, a new `render/treeMaterial.ts` if the crowns get their own material, their tests
- the gallery's tree and season scenes (`apps/gallery`)
- shots `docs/build/screenshots/p4e-*`

Outside these paths: only small, necessary edits, listed in your report. Keep the meadow's grass looking and swaying exactly as it does (it shares the foliage material: split the material rather than risk the grass). P4F owns the residents; P4G the festival pieces.

## Direction (the master's)

Aim at the soft, clumpy, sunlit trees of a hand-painted diorama: every crown a few big lumps of foliage that shade as one rounded mass. The techniques, in the order to build them:

1. **Crowns as clumps with one light.** Build each crown from 5 to 12 overlapping clumps (subdivided icospheres or smooth ellipsoids, 40 to 80 triangles each, gently noise-displaced so no two are round), placed by species rules (below). Give every crown vertex the normal `normalize(mix(clumpNormal, normalize(p - crownCenter), k))` with k about 0.65 to 0.8: the crown then takes the light as one soft ball while its outline stays lumpy. Bake in vertex color a gradient that darkens and cools toward the crown's underside and inside (a cheap ambient occlusion from height in the crown and distance from its center) and warms toward the top.
2. **Shading for leaves.** A crown material of its own (keep the grass on the old one): wrap lighting (diffuse as `(dot(n, l) + w) / (1 + w)`, w about 0.5) so the shadow side is soft, not black; a translucency term where the sun is behind the leaves (`pow(max(dot(view, -light), 0), 4)` times a leaf green brightened toward yellow, masked to the crown's edge by `1 - dot(n, view)`); a gentle rim from the sky; per-tree hue and value variation from the instance (a few percent, never patchy); a fine leaf-clump speckle from object-space noise in the shader (value only, small) so a crown is not plastic close up. Keep every reader the renderer already has: the light map and lamplight from below at night, the season uniforms, snow, fog and haze, the still frame.
3. **Leafy edges up close.** On the near level, give the outermost clumps a broken edge: an alpha-tested cutout from the same object-space noise near the silhouette (`1 - dot(n, view)` high), with a matching depth material so the sun's shadow map sees the same holes (a custom `customDepthMaterial` on the instanced mesh). If the cost or the still frame's refinement fights it, keep the clumps opaque and say why.
4. **Trunks and branches.** A tapered, slightly bent trunk with a root flare and two to four branches that reach into the crown (smooth normals, a bark tone per species: oak gray-brown, birch white with dark marks drawn in vertex color, pine red-brown), visible between clumps. In autumn the crown thins (clumps shrink and gap by the existing thinning), and in winter a deciduous tree is its branches: a twig silhouette with no crown at all, snow resting on the upper sides, instead of a brown ball with holes.
5. **Species, each its own silhouette.** Oak: a broad, low dome of 8 to 12 clumps over a short, thick trunk that forks. Birch: tall and narrow, an airy column of small separate clumps up a slender, slightly leaning white trunk, the light coming through. Pine: a stack of drooping, tiered skirts (not smooth cones), dark blue-green, irregular, snow on each tier in winter. Fruit trees (decor and orchards): small round crowns on a short trunk, fruit as small colored beads in season, the cherry a cloud of blossom in spring; they now have a bare winter look too.
6. **Distance.** The opening camera (60 tiles) must show trees, not domes: build a far level that keeps the silhouette and the clump light (three to five clumps, 40 to 80 triangles, the same material), and move the swap so the opening camera's forest on Medium draws near or mid trees where the budget allows (measure; keep the forest a forest: the 0.5 M triangles for trees and meadow in the village scene and Medium's 300 draws and 3 M hold). A middle level is allowed if it pays for itself.
7. **Ground contact.** The ground under a crown darkens softly (the ground AO already darkens under buildings: `render/groundAo.ts`; add trees, or a soft decal) so trees sit in the grass rather than on it.

Wind at rest stays off (the still frame); moving, keep today's sway, the crown swaying as one mass and the outer clumps a little more.

## Tasks

1. **Before**: shots at 1366 x 768 of a single oak, birch and pine up close, a forest edge, the grown village at the default camera and closer, by day, golden hour and night, and in each season (`p4e-before-*`), on Medium and High; `__qoti.layerTriangles()` and draws for the village and forest scenes.
2. Build the crown technique on the oak first and show it up close, mid and far (shots), then the other species, the far level, trunks and branches, winter, fruit trees, ground contact. Shoot each step and compare with the befores: if a step looks worse, fix it before moving on.
3. Keep or update the art tests (budgets above, raised only where the frame still fits, with the numbers in your report); add tests for the new shapes (three distinct silhouettes per species, a far level inside the near outline, a winter look with branches and no crown, normals spherized: the crown's normals point away from its center).
4. **After**: the same shots (`p4e-after-*`), a before and after sheet, and the triangles and draws for the village and forest scenes on Medium and High.

## Acceptance criteria

- [ ] Side by side with the befores, every species reads at a glance by its silhouette, crowns shade as soft masses with no faceted or crumpled look up close, and the forest at the opening camera on Medium draws real trees, not domes.
- [ ] Winter deciduous trees are branches, not brown balls; autumn crowns thin to show branches; fruit trees have a winter look.
- [ ] Trees and meadow stay within 0.5 M triangles in the village scene; Medium within 300 draws and 3 M triangles in the grown village and forest scenes; the grass looks and sways as before.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## Notes

- Render and art only: no sim change, no content change (species, stages and tiles stay).
- Software rendering (SwiftShader) is slow: shoot with `quality=medium` (and a few High shots), one scene a run; use the gallery for quick looks at single trees.
- Ports for this checkout: client 5265, relay 8875, gallery 5175.
- Report to the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) with `send_message` at two points: after the oak up close, mid and far (the direction check), and when done (the branch pushed, shots, numbers).
