# V7: Poster paint, pen and enamel

**Iteration**: the look, third pass (after V1 to V5B). **Wave**: serial, one master, with executors for the parts that split. **Branch**: `cycle/v7-poster-paint`.
**Depends on**: I4 wave one ([#101](https://github.com/evglissin-hue/city-qoti/pull/101)). **Runs alongside**: nothing.

The owner, 2026-12-22: "I would love to have serious and fundamental visual improvements in the overall style, which includes the core game and also the UI ... full creative and artistic freedom." And on the 23rd: "remaking some of the 3D models to make things look better. You are also free to add variety."

## Goal

The game looks like the plates of a picture book somebody loved: a valley painted in poster color in good light, drawn over with a pen, its town sign-written in enamel and its books printed on good paper. A player who opens the build after months away should think the game was redrawn, find every control where it was, and lose nothing in frame rate.

## What was wrong

Looked at fresh, at noon, from the default camera (the before set: `npm run shots -- title first grown books --tag before` on `main`):

1. **Noon was dusk.** The sun was five times the shade, and the tone curve (Khronos PBR Neutral) takes the smallest channel off every dark color. A shaded slate went navy, a shaded plum violet, a shaded lawn bottle green. P13 grayed the roofs to fight it; the cause was the curve and the light.
2. **The grass was one green.** Half the picture, every hour of the day, one flat tone with specks of noise on it.
3. **Nothing had an edge.** Roof against roof, tree against wood, wall against lane: at 1080p from 60 tiles a town of good models read as a heap.
4. **The land stopped.** Beyond the valley stood blurred green polygons and a gray band like a road.
5. **The interface was the brightest thing on the screen**, a frame of cream card with a brown outline round a dark picture, every book the same beige, every icon the same thin line.

## The direction

Three materials, one hand:

- **The valley is painted.** Poster color: shade is a color and never a darkness, the sun is cream to gold, the sky's fill is blue and strong, the ground throws warm light back up. A bouquet palette a whole town can wear at once.
- **The painting is inked.** A pen line where one thing stands before another, a fainter one where a surface folds.
- **The town's signs are enamel, its books are paper.** What the town owns (the bars, the tools, the clock) is bottle green enamel with cream lettering and painted roundels, dark at the edges of the screen so the valley is the bright thing in the middle. What folk write (books, letters, cards) is printed on warm white paper in cloth covers, a color to a book.

## You own

- `packages/art/src` (palette, materials, crown, kits), `apps/client/src/render`, `apps/client/src/ui`, `apps/client/src/app/{Title.tsx,title/}`, `apps/gallery/src` (its light), the shots tool.

No sim state, no contracts, no save version: `packages/sim`, `packages/content`, `packages/protocol` and `apps/server` are untouched.

## The world

1. **Tone and grade** (`render/look.ts`): a new tone curve (soft toe, long shoulder), pigments that mix a little, a split tone that lays violet blue into the darks and cream into the lights, vibrance for the quiet colors and a hand on the shoulder of the loud ones, a vignette that deepens toward violet. The same curve fills three's custom slot and `capture`'s CPU path.
2. **Light** (`render/lighting.ts`): the day's table repainted, with a morning key; sun to shade about two to one at noon. Dusk is rose on slate blue (never a violet wash: the V3 playtest). Air is blue before it is white.
3. **The pen** (`render/pen.ts`): lines from depth alone (its second difference is zero on any plane). At rest, once a still frame into a one-channel sheet the restore pass lays under the moving layers; moving, in the final pass from the frame's own depth. `renderer.setPen(0..1)`.
4. **The ground** (`render/washes.ts`, `ground.ts`, `layers/meadow.ts`): washes, strokes along the lie of the land, wildflowers in drifts of one kind. The blades and the ground read one function.
5. **The country beyond** (`layers/horizon.ts`, `layers/sky.ts`, `surface.ts`): hedged fields, woods with crowns, blue ridges, cumulus on the horizon; the rim's foot wanders.
6. **The palette** (`packages/art/src/palette.ts` and the kits' own colors).
7. **Models** (after the interface's direction is set): homes, roofs, trees, gardens and street pieces remade where the pen and the light show them up, with more variants of each.

## The interface

**Materials and tokens** (`ui/theme.css`; `stylesheets.test.ts` still holds: every color and size is a token).

- *Enamel*: bottle green `#1f4a41` with a lighter upper edge, a thin cream keyline set in from the rim, ink outline, small radii, a crisp short shadow. Cream lettering `#fff3d6`, quiet lettering `#bfd3c2`. For everything always on screen: the top bar's groups (split into separate signs, so the valley shows between them), the toolbar, the clock, the view corner, the minimap's frame.
- *Lanes*: Hearth is the fire's coral, Ledger the ink's blue. The lens switch, the active tool and a lane's marks take them.
- *Roundels*: a tool is a cream disc with a painted, inked pictogram on it (two or three flat colors and an ink outline), its name lettered under it. The active one fills with its lane's color.
- *Paper*: warm white, a shade less yellow than before, ink a dark aubergine at full strength for text (never a brown at two thirds). Each book has a cloth: the panel's header is its cover, in its own color, with the title sign-written on it.
- *Buttons*: letterpress blocks: flat color, ink outline, a hard two pixel shadow that the press closes.

**Type**: Sansita for signs (names, titles, buttons, figures in the bar), Alegreya Sans for notes and tables, Alegreya for what is printed or written (letters, the Chronicle, the Pattern Book).

**The title**: the wordmark painted straight onto the living valley, and a country fingerpost whose arms are the menu.

**Kept**: every test id, every key, every word, every place a control is found; reduced motion; the UI scale; lamplight (enamel deepens, paper goes to lamp paper).

## Acceptance criteria

- [x] Before and after of the title, a first frame, the grown village at several distances and hours, the seasons and the books, on the pull request.
- [x] Text contrast at least 4.5 to 1 on enamel and paper, by day and by lamplight.
- [ ] A moving, a still and an idle frame cost no more than ten percent over `main` in the software renderer (`tools/measure/perf.mjs`), and the pen's own cost is reported. *Not met, and left to the laptops*: moving 5 to 24 percent, still 4 to 30, idle 14 (`docs/spec/22-quality.md`, As built (V7), with what to try first).
- [x] Typecheck, lint, both unit tiers, build and end to end pass; the bench is untouched (no sim change).
- [ ] Definition of done in `docs/spec/22-quality.md`.

## Out of scope

- Gameplay. Ideas for it go to the owner as suggestions, not code.
- The owner's and Kat's laptops: the GPU numbers are theirs to take (Settings, Measure this laptop).

## As built (2026-12-23)

One master, with the interface and the landmarks built beside it on branches of their own (`cycle/v7-interface`, `cycle/v7-landmarks`) and merged into this one. No sim state, content, message or save changed.

**What the brief did not foresee**

- *The pen needed no normals.* Lines read from depth alone (its second difference) turned out steadier than from depth and normals together: no plane ever draws one, however steep, and a lawn never shimmers. What walks over the still frame draws its own edge in its own material (`patchFigureEdge`), or lines would come and go on people as the camera moved and stopped.
- *The far level had to change with the near one.* Under the pen a stand-in of three blobs and a real crown are two different drawings. Trees, homes and landmarks now build their far level out of the near one's own masses.
- *Half of the default view is the far level*, and it was the V1B stand-in: no verge boards, no posts, no frames beside shutters, slits of grass under the roof and round the plinth. It keeps every edge now for about eighty triangles a house (`roofs.ts`, `parts.ts`, `levels.test.ts` for the budgets).
- *Folk were the darkest thing on the street.* The dyes are lighter and a figure takes a little more light than the lane.
- *Dawn was gray.* The new curve and the old dawn key met in a flat half hour. Dawn is now the day's strongest, lowest sun over a blue fill.
- *The town's banks* were a course of ruled stones that the pen turned into a zigzag; they are pitched with river stones.
- *Color sums were a third of a home's build.* `packages/art/src/colorMath.ts` does them on plain numbers, exactly as before (tested against three's own), so homes with half as many triangles again build in about 3.2 ms near, against 1.6 on `main` and 5 without it.

**Found by the end to end suite and fixed**: the decor tray had grown to cover the middle of a 1280 by 800 screen, where a piece is about to go down (it keeps to the lower half on a laptop's screen now); the sun's glow dipped under its dial at the horizon.

**For whoever looks next**

- The laptops' own numbers (Settings, Measure this laptop, Medium on Kat's) are the ones that decide; the container has no GPU. If a frame is dear there, the ground's noise from a texture is the first thing to try, the pen's line sheet at half size the second (`docs/spec/22-quality.md`).
- The books are dressed, not redesigned. There are nineteen of them.
