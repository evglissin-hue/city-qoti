# P6G reports to the master

Newest last. Branch `cycle/p6g-figures`.

## Direction check (2026-12-06)

The integration branch is merged in (`85b13fba`: P6C's camera, P6F's near grass, the wildlife, the soundtrack). The work went further than one species before this check because the builder change does every species at once; the animals followed while the game shots ran. Say if any of it should come back out.

**What is built**

- **Residents, a near level** (`residentGeometry(species, 'near')`): the full figure through the same builders at twice the rows and slices, on a smooth curve through the full level's own points (`RigBuilder.fine`), so the silhouette, the painted regions and the rig weights are the full level's. About 4,300 triangles to the full level's 770. Clothes, hats and held props go through the same make.
- **Small things that grow in, never switch**: each is a `grow` detail (a vertex attribute: where it grows from) that the near material slides out of the figure between the near distance and two thirds of it. Bead eyes with a catchlight, a soft lid line and a blink; a soft light on the nose; a short line from the nose to a curved smile; the inside of the ears; a thumb on each mitten; a rolled cuff; lapels that draw the vest's neck to a V; three bone buttons; a breast pocket with a square in it; a hedgehog's spines as rows of soft tufts.
- **Tried and cut for taste**: cheek swells (read as mumps), a fox's cheek ruff (read as tusks), whiskers (under a pixel at 5 tiles), a first set of spines as pale studs (read as a mace).
- **The badger's stripes** are wider at every level, so they show round the eyes. This changes the full level's look too.
- **Animals** (`kits/animals.ts`): sheep, cows, ponies and the four dog breeds are rebuilt as smooth skins (`RigBuilder.loft`) at two makes from the same forms. I replaced the far make as well as adding the near one, where the brief allowed keeping the old blobs far off: a blob turning into a smooth animal at 10 tiles would pop. The far make is about the old weight (sheep 350 against 344, cow 507 against 664, pony 594, dogs 386 to 424 against 420); the near one 2,100 to 2,900 with bead eyes, nostrils and the inside of an ear.
- **The level choice**: `figureNear` per preset (Low 0, off; Medium 10 tiles; High 14; Ultra 16), one `Renderer.setFigureNear` for the agents, animals, pets and carts layers.

**Shots** (`docs/build/screenshots/`)

- Gallery, the seven species, full beside near: `p6g-sheet-residents-full.jpg`, `p6g-sheet-residents-near.jpg`; faces close: `p6g-sheet-faces.jpg`; dressed, with children: `p6g-sheet-residents-dressed.jpg`. Before: `p6g-before-sheet-residents.jpg`.
- Gallery, the animals: `p6g-sheet-animals-near.jpg`, `p6g-sheet-animals-far.jpg`. Before (the old blobs): `p6g-before-sheet-folk.jpg`.
- Game, sheep and cows at 5 tiles, old against new: `p6g-sheet-animals-before-after.jpg`; each of `p6g-before-{sheep,cows,dog}-{12,8,5}-{11,186}.jpg` and `p6g-after-...`. These were shot before the merge with photo mode's free camera at 30 degrees, because the pens sit behind roofs and trees at a street tilt.
- Game, the street at 12, 8 and 5 tiles with the play camera, day and golden hour, near off then on: `p6g-before-street-*.jpg`, `p6g-after-street-*.jpg`.

**Numbers** (`apps/client/e2e/p6g-perf.mjs`, the grown village at 13:00, headless, draws and triangles only)

| view | draws | triangles | agents layer | animals | pets | near/full figures |
|---|---|---|---|---|---|---|
| Medium, street at 12, near off | 225 | 1,725,319 | 9,003 | 3,271 | 790 | 0/9 |
| Medium, street at 12, near on | 225 | 1,746,561 | 9,003 | 3,271 | 790 | 0/9 |
| Medium, street at 8, near off | 225 | 1,644,950 | 7,043 | 3,271 | 790 | 0/7 |
| Medium, street at 8, near on | 230 | 1,679,226 | 15,297 | 3,271 | 790 | 2/5 |
| Medium, street at 5, near off | 201 | 1,548,555 | 7,043 | 3,271 | 790 | 0/7 |
| Medium, street at 5, near on | 207 | 1,536,374 | 24,534 | 3,271 | 790 | 4/3 |

At the 5 tile street the near level adds 6 draws and about 17,500 triangles in the agents layer (four figures near). The scene totals move by more than that between two reads of a live village, so read the layer columns. The view settled each time (`still` or `sample`); a resting frame read 57 draws and 32,275 triangles with two figures near.

Low at the opening camera: 85 draws and 404,077 triangles on this branch, against 80 and 426,356 on the branch before my work and before the merge; the agents layer is 2,392 in both, the animals layer 1,991 against 2,176. The draw difference comes with the merged tracks, not the figures.

**Not as the brief asked, or not done yet**

- The street has few folk at 13:00 in the grown fixture, and the play camera keeps above the roofs, so the game shots show figures smaller than the brief's 100 px. The gallery sheets are the honest close look. A doorstep with a child and a parent and a cart with its pony are not shot: no one stood at the picked door at that hour and no cart was on the road.
- `layer-cost.mjs street` and a timed rest probe are not run; the table above is draws and triangles only.
- No pen places hens, so none are built. Ducks, songbirds and the wolf are as they were. No fur sheen or cloth weave.
- P6E's deer, rabbits, fox and heron: next, as the last step.
- End to end specs are not run yet. Typecheck passes after the merge; the art tests (745) and the client's unit tests passed before it.

Edits outside my paths: `render/renderer.ts` (`setFigureNear`, two call sites), `app/debug.ts` (`p6gFolk`, `p6gSpots`, `p6gNear`), `packages/art/src/index.ts` (exports), `docs/spec/17-presentation.md`, `CHANGELOG.md`.

## Wildlife (2026-12-06, after the direction check)

The deer, the rabbit, the fox and the heron are rebuilt in the same family at the same two makes (`wildArt(kind, level)`), and the wildlife layer picks the make by the same near distance; its placement, timing and flight are untouched, and the starlings are as they were. They stand in the gallery's animals scene with the rest: `p6g-sheet-animals-near.jpg` and `p6g-sheet-animals-far.jpg` are reshot with them in. Not shot in the game (they are rare by design). Unit tests cover the pivots and the weights at both makes.

## Done (2026-12-06)

The integration branch is merged in again (P6F's blooms, P5B's blossom, the guide spec fix), with no conflicts.

**The master's notes on the direction check**

1. **Shoulders**: the finer curve no longer overshoots the two coarse points it runs between (`refine` clamps each value), and the sleeves' caps keep the full level's slope instead of rounding out (`LatheOptions.plainCaps`). `p6g-sheet-residents-full.jpg` and `-near.jpg` are reshot from one camera: the shoulder line is the same in both.
2. **The hedgehog**: four rows of fewer, flatter tufts over the back of the head and down the back only, sunk into the dome, a shade paler at the tip. The face, cheeks and ears are clear (`p6g-sheet-faces.jpg`, right).
3. **The fox's cheeks**: the sheet was older than the cut. Reshot: no points.
4. **Sheep**: a few broad lumps in the fleece's outline at both makes. **Cows**: a smaller, paler muzzle.
5. **Wildlife**: the deer, rabbit, fox and heron, as reported above.

**After shots** (`docs/build/screenshots/`): `p6g-sheet-residents-full.jpg`, `-near.jpg`, `-dressed.jpg`, `p6g-sheet-faces.jpg`, `p6g-sheet-animals-near.jpg`, `-far.jpg` (with the wildlife), and the street at 12, 8 and 5 tiles by day and golden hour, near off and on (`p6g-before-street-*`, `p6g-after-street-*`), all reshot on the merged build. The sheep, cow and dog game shots (`p6g-before-*`, `p6g-after-*`, `p6g-sheet-animals-before-after.jpg`) are from before these notes, so they show the earlier fleece and muzzle.

**Numbers** (`p6g-perf.mjs`, the merged build, the grown village at 13:00, draws and triangles only)

| view | draws | triangles | agents | animals | pets | near/full figures | mode |
|---|---|---|---|---|---|---|---|
| Medium, street at 12, near off | 220 | 1,731,412 | 9,003 | 3,271 | 790 | 0/9 | sample |
| Medium, street at 12, near on | 225 | 1,754,124 | 9,003 | 3,271 | 790 | 0/9 | still |
| Medium, street at 8, near off | 225 | 1,656,645 | 7,043 | 3,271 | 790 | 0/7 | still |
| Medium, street at 8, near on | 231 | 1,684,834 | 15,297 | 3,271 | 790 | 2/5 | still |
| Medium, street at 5, near off | 201 | 1,555,455 | 7,043 | 3,271 | 790 | 0/7 | sample |
| Medium, street at 5, near on | 208 | 1,541,405 | 24,123 | 3,271 | 790 | 4/3 | sample |
| Medium, sheep pasture at 5, near off | | | 0 | 3,271 | 226 | 0/0 | still |
| Medium, sheep pasture at 5, near on | | | 0 | 13,356 | 226 | 0/0 | still |
| Medium, dairy at 5, near off | | | 2,034 | 3,271 | 226 | 0/2 | still |
| Medium, dairy at 5, near on | | | 6,455 | 9,976 | 226 | 1/1 | still |
| Low, opening camera | 85 | 403,820 | 2,135 | 1,991 | 0 | 0/0 | moving |

At the 5 tile street the near level adds 7 draws and about 17,000 triangles in the agents layer; at a pasture about 10,000 in the animals layer. Both sit well inside the 30 draws and 0.3 M the brief allows. The pasture and dairy rows leave the scene totals out: the two reads caught different kinds of frame, so only the layer columns compare. Low's "moving" is the read after 20 seconds at the opening camera, not a settled rest; I did not time a rest on Low. Low before my work read 80 draws and 426,356 triangles (agents 2,392, animals 2,176), on the branch before both merges.

**Checks** on the merged branch: typecheck, lint, `npx vitest run apps/client packages/art` (235 files, 2,464 tests) and the build pass. End to end, alone, on Low: `v4c-tea-break.spec.ts` and `p6c-camera.spec.ts` pass, and `village.spec.ts`'s panels test passes (17 of 18). The one failure is `village.spec.ts` "plans round trip between two browsers": it timed out at line 96 waiting for a new online valley to go live, before any figure is drawn. I did not rerun it or find the cause, so treat it as open. There is no `p5g-moments` spec in the repository (only `p5g-shots.mjs` and `p5g-perf.mjs`), so the moments were not run end to end.

**Still not done**: a doorstep with a child and a parent and a cart with its pony in the game shots; `layer-cost.mjs street` and a timed rest probe; hens, ducks, songbirds, the wolf, fur sheen and cloth weave (left out as agreed).

Edits outside my paths since the direction check: none new beyond `render/layers/wildlife.ts` and `kits/wildlife.ts` (handed over), and the gallery's animals scene.

## The deer's ears (after done)

The master's later note: the deer's ears are now short leaves set a little outward, as a doe's, at both makes. `p6g-sheet-animals-near.jpg` and `-far.jpg` are reshot. The near tests pass; the full suite and the end to end specs were not rerun for this one change.
