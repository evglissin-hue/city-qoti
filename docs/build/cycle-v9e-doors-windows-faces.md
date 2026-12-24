# V9E: Doors, windows and faces

**Iteration**: V9. **Wave**: parallel with V9A to V9D. **Branch**: `cycle/v9e-doors-windows-faces` from the V8 hub.

## Goal

The street at arm's length. The evening walk puts the eye at the height of a shoulder two tiles from a house front, between five and seven in the evening; "things that take two" shows the faces of everybody watching from three. A window there is something one looks into, a door something one could knock at, a shop front something one stops for, and a neighbor somebody who looks back.

## What is wrong now (from the gallery's `?scene=fronts` and the grown valley)

1. **A window is a label for a window.** The pane lies *in front* of its frame (`windowNear`: frame to 0.024, glass at 0.026), so there is no reveal and nothing throws a shadow. The bars are flat strips. By day every pane in the valley is one gray blue with a little sky mixed in; the painted rooms (`rooms.ts`) show only at night, and no window has a curtain.
2. **A door is a colored board.** Two dark lines for planks, six pale rectangles for panels, a yellow bead for a handle. No hinge, no latch, no knocker, no letter slot, no number; the step is a clean gray brick and the lane begins at its edge.
3. **A shop is a house with a stripe.** Its window is a house's window; what it sells stands outside or nowhere. The awning is a flat board. The name is lettered only from level two.
4. **A face is two dots** and a line. Nobody looks at anything. Skin goes gray at night, hair is a cap, and a skirt is a bell.
5. **The lane is a floor**: no gutter, no drain, no wet doorstep.

## The list, in the order it is built

1. **Glass** (every window in the valley, at every distance). The pane carries where it is on its window and how large that window is (coded in the vertex color a pane has no use for); the kit's shader draws, by depth: the shadow its own frame throws on it as the sun stands, sky on the glass that slides as one walks past, curtains a hand behind it (drapes, a half curtain on a rod, a net, a blind, none), and the painted room behind that, dim by day and lit by night. After dark a curtain is lit from behind, and now and then somebody goes past it.
2. **Windows with depth**: a frame that stands round its glass and a pane set back in it; bars with thickness; a sill with weight; by style leaded, casement, sash and shop.
3. **Doors**: planks with gaps and nails, or panels with moldings; strap hinges, a latch or a knob, a knocker, a letter slot, a number, a fanlight with its rays; a worn step, a scraper, a mat; ajar on a warm evening, with the light of the hall on the step.
4. **A level for the doorstep** (`close`): within about eight tiles of the eye a building is drawn once more, finer. A handful at a time.
5. **Faces**: eyes with a white, an iris and a lid, that look at somebody and blink; brows, a mouth that can smile, a nose in profile, ages, freckles; hair with locks; skin that stays warm at night; then hands and clothes.
6. **Shop fronts**: a bay of its own with goods in it by trade, a painted fascia, an awning that sags and is scalloped, a board on the pavement.
7. **The lane**: gutter and drain, the doorstep's shine, washing.

## I own

`packages/art/src/{facade,rooms,weathering}.ts`, `kits/{parts,modules,rows}.ts`; `packages/art/src/rig.ts`, `kits/{residents,people,handProps}.ts`, `apps/client/src/render/poses.ts`; the glass in `packages/art/src/materials.ts`; `apps/gallery/src/fronts.ts`. Elsewhere: small named edits, listed in As built.

## Budgets

- No new draw: windows, doors and shop fronts are vertices of the buildings' one batch. The glass costs a few more sums on a window's own pixels and nothing anywhere else.
- A home's near level stays within its 5,300 triangles and its far one within 290 (`kits.test.ts`); the close level may take 14,000 and exists for at most a dozen buildings at once.
- A figure's near level may take 6,400 triangles as now (`people.test.ts`), the full and simple levels what they take today.
- The same frame as the branch it started from, by `cpu.mjs`.

## Acceptance

- Pairs, before and after, from two tiles at shoulder height, from fourteen and from the default view at Medium, noon and six in the evening, and at night.
- A street of six houses in which no two windows of neighbors are dressed alike, and a terrace whose sashes agree.
- The same window at the near and the far level is lit, dressed and colored alike (`rooms.test.ts` and the kits' level tests hold).
- Nothing in the sim, the content table, the contracts or the save.

## As built (kept as the work goes, so that whoever picks it up knows where it stands)

**Where things are**

- `packages/art/src/panes.ts`: window glass. What a pane carries in its vertex color (`paneCode`, `readPane`), how a window may be dressed (`DRESS`, `GLAZE`), and the shader that draws it by day and by night (`qPane`). `materials.ts` wires it into the kit material; the day comes from `KitSurfaceUniforms.uPaneNight`.
- `packages/art/src/kits/parts.ts`: `paneLook` (a household's taste in curtains, from its seed), `paneQuad`, `paneHead`, `paneBetween` (draw glass anywhere); `frameRing`, `frameArch`, `glazingBar` (windows with a reveal); `doorNear` (case, boards, straps, panels, worn step) and `doorClose` (knocker, number, nails, mat, scraper, what the morning left).
- `packages/art/src/kits/shopWindow.ts`: goods by trade on two shelves (`displayOf`), a sign painter's capitals (`letterOn`), what a board says (`SHOP_WORDS`), a pavement board (`stepBoard`, not placed yet).
- The close level: `KitBuildOptions.close`, `ShapeBuilder.close`, and `buildingLevelFor` in `render/layers/buildings.ts` (8 tiles, a dozen at most, none on Low). `houseNumber` in `render/kitGeometry.ts`.
- Faces: `faceNear` in `kits/residents.ts`; `GROW.look` (an eye's dark moves) in `materials.ts`; `Channel.over` and `RigBuilder.washAt` (a wash over a tint: cheeks, nose, lips) in `rig.ts`.
- See it at `?scene=fronts` in the gallery (`apps/gallery/src/fronts.ts` has the parameters) and `?scene=people&level=near`.
