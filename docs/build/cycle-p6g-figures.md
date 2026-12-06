# P6G: Figures up close, the villagers and animals in finer make

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Fable. **Branch**: `cycle/p6g-figures` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A to P6F.

## The owner's words (2026-12-06)

> pls start another track, which is increasing quality/polygons of animals/villagers/etc... feel free to use fable, make it niceeee

Earlier, on the trees and the ground: "pls ask fable to apply visual taste as much as poss", and on P6F's near detail: "pls make it nice and tasteful though, that's most important".

## Goal

The folk and their animals were made for a camera that stopped 12 tiles out, where a resident stands about 40 px tall: today's full figure is about 770 triangles (7 head rows, painted eyes with a catchlight, brows, a nose and a mouth line, mitten paws), a sheep 344 (blobs for body, head and four legs), a cow 664, the dog 420. P6C is bringing the camera down to 4.5 tiles, where a resident stands 100 to 120 px tall and a cow fills a corner of the screen; there the facets, the blob joins and the missing small things show.

When this track is done a player who rolls the wheel in to street level sees storybook figures that hold up to a close look: a badger in a vest with a collar, buttons and a pocket square, round cheeks and a wet nose that catches the sun, ears with a pink inside, a fox's white bib and a squirrel's tail with a soft brush to it; sheep in curly fleece with dark faces, a cow with a real muzzle, ears and a tail switch, a pony with a mane and forelock, a pony in the cart's shafts with a mane and forelock, the dog with its breed's ears; and the move from the full figure to the near one is never seen. It should feel like the same miniatures, made by a finer hand.

## What exists

- Residents (`packages/art/src/kits/residents.ts`): seven woodland species from one parametric body (`RigBuilder` in `packages/art/src/rig.ts`: lathes and ellipsoids with `paint` channels for fur, cloth and the rest, tinted per instance, and `rig` weights the vertex shader poses), three levels `full`, `simple` and `dot`, clothes as separate meshes worn on top (`extraGeometry`: hats, aprons, scarves, P5G's head pieces and scarves with `wearTint`), story outfits, children and babies by scale, P5E's props in the hand (`PropKind`: a pipe, a basket, a watering can and more).
- The agents layer (`apps/client/src/render/layers/agents.ts`): one instanced pool per species and level and per extra, the level chosen per figure by distance to the camera (`residentDetail` per preset: Low 30, Medium 60, High 140 tiles for the full level, simple out to 2.5 times, dots beyond), blob shadows, breath in the cold, P5E's poses and doings (`render/poses.ts`, `render/doingPoses.ts`), P5G's moments and wear. A moving layer: drawn every frame, at rest too.
- Farm animals (`packages/art/src/kits/animals.ts`, `render/layers/animals.ts`): sheep in the pastures and cows in the dairies' and farmsteads' paddocks (pens from the building kits' `anchors.animals`), ponies pulling the carts (`render/layers/carts.ts`, `kits/vehicles.ts`), from `ShapeBuilder` blobs: a body, a head about the neck and a leg four times, posed per frame; one level, culled past 1.5 times the detail distance. `hen` is an `AnimalKind` with no art of its own (`animalArt` falls back to the sheep) and no pen places it. P5E's dog (`dogArt` in the same kit, `render/layers/pets.ts`): breeds and coats seeded per household, a tail that wags.
- Critters (`render/layers/critters.ts`, C5E): songbirds, ducks, butterflies, bees, dragonflies, fireflies. P6E's wildlife (`packages/art/src/kits/wildlife.ts`, `render/layers/wildlife.ts`) is in progress on its own branch.
- P6F's near-detail rule (`render/nearDetail.ts`, on `cycle/p6f-near-detail`): an amount from the camera's distance, for layers to opt in. The camera: `__qoti.look(x, z, dist, turn, tilt)` with a distance of 4 to 12 and a low tilt shows the close view before P6C lands; photo mode's free camera too.

## Direction (the master's)

Study the references first: storybook animal folk in the Painted Miniature's soft palette (Beatrix Potter's and Jill Barklem's figures, felted and needle-felt animals, painted wooden toys and stop-motion puppets: soft forms, few and well-chosen details, nothing busy). Then:

1. **A near level** for residents (`ResidentDetail` gains `near`, additive): the full figure's exact silhouette and proportions at a finer make (smoother head, body and limbs, about two to three times the rows and slices where curvature shows), so moving between full and near is invisible; the small details only the near view earns come on top and grow in with distance (scale or fade by the figure's distance, never a switch). Chosen per figure by distance to the camera, out to about 10 tiles on Medium (a preset field beside `residentDetail`, wider on High and Ultra; on Low keep it off unless it is nearly free).
2. **Faces that hold up close**: eyes with depth (a dark iris, a catchlight, a soft lid line), a nose that catches the light, a mouth and muzzle per species, cheek fur, the inner ear's pink, whisker dots or a few fine whiskers where they read; a blink and an ear flick now and then if the rig can carry them cheaply. The moods' brows stay.
3. **Hands, feet and clothes**: mittens with a thumb, shoes or bare paws with toes; clothes with what a tailor would put there: a collar, a hem, cuffs, buttons, a pocket, a seam, a knit's rib, an apron's tie at the back; hats with a band and a brim's thickness; P5G's head pieces and P5E's props at the same care. Each species' character: the fox's bib and dark socks, the hedgehog's spines in soft tufts, the otter's sleek coat, the squirrel's brush and ear tufts, the mouse's big round ears, the rabbit's long ones, the badger's stripes.
4. **The animals at the same hand**: sheep in curly fleece (lumps and curls, dark faces and legs), cows with a muzzle, nostrils, ears, horns and a switch on the tail, ponies with a mane, forelock and full tail (in the carts' shafts too), the dog breeds' ears, muzzles and coats; hens of their own shape (a comb, wattles, tail feathers) and a few at a farmstead if they earn their place; a near level each (one level today, so the near one can be the only change near and the far one stays as is). Then ducks and songbirds near the focus if it pays. Last, P6E's deer, rabbits, fox and heron in the same family's near make (P6E has merged and is done, so `kits/wildlife.ts` and `render/layers/wildlife.ts` are yours for that step).
5. **Shading, lightly**: if the near figures want it, a soft fur sheen or a cloth weave in the residents' material, near only and cheap; the Painted Miniature's soft lighting, never photoreal fur.

Taste comes first: soft forms, few and well-chosen details, nothing busy, fiddly or uncanny; the figures keep their storybook proportions and their readable silhouettes. When in doubt, fewer and better.

## You own

- The figures' art in `packages/art`: `kits/residents.ts` (the near level, its clothes, hats and props), `rig.ts` (additive), `kits/animals.ts` (the farm animals' and the dog's near level), their gallery entries (`apps/gallery`, a near level beside today's for review), their tests
- The figures' near level in the client: the level choice, pools and near extras in `render/layers/agents.ts`, the near level in `render/layers/animals.ts`, `render/layers/pets.ts` and the carts' ponies (`render/layers/carts.ts`), the ducks' and songbirds' near look in `render/layers/critters.ts` if it pays, the wildlife's near make as the last step (`kits/wildlife.ts`, `render/layers/wildlife.ts`), the residents' material for near shading, a near distance field per preset in `render/quality.ts` (one line each)
- shots `docs/build/screenshots/p6g-*`

Not yours: the camera and its curve, the other levels' distances, haze and depth of field (P6C); poses, doings and moments (P5E's and P5G's, merged: keep them working at the near level, add nothing to their logic); the ground and its near detail (P6F); the trees and the leaf-card code (P5B); audio (never).

## Tasks

1. **Before**: at 12, 8 and 5 tiles with a low tilt (debug look), by day and golden hour: a street with folk of several species walking and chatting, a doorstep with a child and a parent, a pasture with sheep, a paddock with cows, a cart and its pony, a dog at heel; plus a gallery sheet of the seven species and the animals today. Numbers on Medium at the 5 tile street (draws, triangles, `layer-cost.mjs street` and a rest probe's idle frame).
2. Residents first (one species through to the end, then the rest); **direction check** in `docs/build/p6g-report.md` with a gallery sheet and shots at 12, 8 and 5 tiles. Then the clothes and props, then the animals, kept or cut by what the shots say.
3. Tests: the near level carries the same rig and paint as the full one (every vertex weighted and painted, the pose of a waving or sitting figure the same at both levels within a small tolerance), the silhouette matches the full level's (bounds within a few percent), triangle counts per level within the budgets you set, the level choice by distance (Low unchanged, near only inside its distance), animals' near parts posed like the far ones.
4. **After**: the same shots, a sheet, the numbers (the agents, animals and pets layers moving and at rest at 12, 8 and 5 tiles; the opening camera unchanged).

## Acceptance criteria

- [ ] At street level the villagers, farm animals and the dog look finely made and full of character, in the storybook family; coming in from 12 to 5 tiles no figure pops.
- [ ] Medium at street level within 300 draws and 3 M triangles together with P6C's and P6F's near work (the figures aim for at most 30 more draws and 0.3 M more triangles there); the moving layers' cost at rest stays small; Low unchanged at the opening camera; the still frame holds.
- [ ] Typecheck, lint, unit tests pass; the poses, doings, moments and wear look right at the near level; shots and numbers in the report.

## As built

- **Residents**: `ResidentDetail` gains `near` (additive). `RigBuilder.fine` makes every lathe, ellipsoid and tube twice as fine on a smooth curve through the coarse points (`refine`), so the near figure is the full one's silhouette, regions and rig; `grow` details (a vertex attribute read by the near material, `Q_RESIDENT_NEAR`) slide out of the figure with nearness and a `lid` rig group blinks. Clothes, hats and props take the near make too. About 4,300 triangles a figure.
- **Animals, dogs and wildlife**: rebuilt as smooth skins (`RigBuilder.loft`) at two makes from the same forms, `far` at about the old weight at every distance and `near` inside the near distance. The far make changed too, so that nothing pops at the switch.
- **The level choice**: `figureNear` per preset (Low 0, Medium 10, High 14, Ultra 16), `Renderer.setFigureNear` to every layer with a `setNear`.
- **The master's notes** (after the direction check): the near shoulder keeps the full level's line (`refine` clamps between the coarse points, `LatheOptions.plainCaps` keeps the sleeves' caps); the hedgehog's spines as fewer, flatter tufts over the back only, the face clear; a few broad lumps in the sheep's fleece; a smaller, paler muzzle on the cows; the deer's ears short leaves set a little outward, as a doe's.
- **Cut for taste**: cheek swells, a fox's cheek ruff, whiskers. **Not built**: hens (no pen places them), ducks and songbirds, the wolf, fur sheen and cloth weave.
- Gallery: `?scene=residents&level=near` (`&bare=1`, `&job=`, `&grow=0`) and `?scene=animals&level=near|far`. Scripts: `e2e/p6g-shots.mjs`, `p6g-perf.mjs`, `p6g-gallery-shot.mjs`. Tests: `packages/art/src/figuresNear.test.ts`, `apps/client/src/render/figureNear.test.ts`.
- Reports and numbers: `docs/build/p6g-report.md`.
