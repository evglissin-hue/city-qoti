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

## As built

What it looks like is in `docs/spec/17-presentation.md`, "Doors, windows and faces". No rule, footprint, anchor or color a player picks changed, and nothing in the sim, the content table, the contracts or the save. What follows is where things are and what the brief did not foresee.

- **Glass is a code, not a color** (`packages/art/src/panes.ts`). A pane's vertex color carries where on its window each corner lies, how large the window is, its dress and a seed (`paneCode`, `readPane`), and the kit material draws the rest on the pane's own pixels (`qPane`): the frame's shadow, the sky, the leads, the curtain, what stands on the sill inside, the room, and after dark whoever goes past the cloth. Anything that reads vertex colors asks `isPaneCode` first (the bakes of weather and light, the average color of the block at a distance, the facade and eaves measurers). It moves by the static clock, so it rests when the view does.
- **A household's taste is one function of its seed** (`paneLook` in `kits/parts.ts`): the near and the far levels ask the same one, and a window's place breaks the rule here and there. `paneQuad`, `paneHead` and `paneBetween` lay glass anywhere; every kit that has a window uses them now.
- **A door is drawn both ways** (`doorLeaf` in `kits/parts.ts`), shut and ajar with the lit hall behind, by the codes that shutters already had (`homeCodes.ts` 10 and 11), and only a door whose phase is under `DOORS_AJAR` has the second. `ajarShare` in `render/homes.ts` says how many by the hour, the season and the weather.
- **A shop's window is a case with goods in it** (`kits/shopWindow.ts`): `waresOf` and `displayOf` by trade, `letterOn` for letters in strokes, `stepBoard` for the pavement. The painted names are `render/signBoard.ts`, one sign painter for the whole town.
- **The close level** is `KitBuildOptions.close` and `ShapeBuilder.close`; `buildingLevelFor` in `render/layers/buildings.ts` picks who gets it (`CLOSE_DISTANCE`, `CLOSE_MOST`), and none does where the preset has no near detail. It is the near level with things added, never another house: `doorstep.test.ts` holds that.
- **A near figure is tailored in paint** (`packages/art/src/tailor.ts`), by where each pixel lies on the figure at rest. An eye's dark rides the round of the eye (`GROW.look`), and a flush lies over whatever skin there is (`Channel.over`, `RigBuilder.washAt` in `rig.ts`).
- **Two pages of the gallery stay**: `?scene=fronts` is a row of house fronts from the lane (`&kits=&seeds=&level=close|high|low&dist=&eye=&ajar=1&night`; `apps/gallery/src/fronts.ts` lists the rest), and `?scene=people&level=near` has the faces.

**What the rounds taught.** Glass in front of its frame is a sticker. A curtain at its full color by day is a flag. An eye whose dark only slides sideways sinks into the head: it has to follow the round. A room worked out from whole tiles flickers in stripes where a wall stands on the line between two. The hall behind an open door wants to be dim by day, or it is a lamp. A dark edge round every fitted stone makes a gallery of small pictures. A shop dark at seven looks shut, so its lamp is not one of the homes'. One looks up at most of a house: a bay's lead roof was two sheets with the wall showing between them, and wants a molding under its eave. What is in a shop window matters more than how finely: past eight tiles two shades and the outline are enough, and the goods had cost more than the house.

**Not built, or not as the brief had it.** The doorstep's shine in the rain is the wet ground's now (`wet.ts`), and washing is as it was. The brow, the freckles and the lines go with the hair a figure already had; nobody has a new age or a new face shape. A door stands ajar by the hour and not because somebody went in. `modules`, `rows`, `weathering`, `people`, `handProps` and `poses` needed nothing.

**Edited outside the paths this brief owns**: `packages/art/src/{geometry,homeCodes,index,dressing}.ts` (coded colors, a door that swings, garlands that find the wall behind a bay), `kits/types.ts` (`close`), `kits/{details,grown,workplaces,trades,townServices,village,workshops}.ts` (their windows, doors and shop fronts), in the client `render/{homes,kitGeometry,lod,material,standTint}.ts` and `render/layers/{buildings,roads,signs}.ts`, and the gallery's `main.ts`.

**Numbers.** Triangles, the mean of 24 of each kind, the hub this joins (154f864) and this branch:

| | Near before | Near after | Far, both | At the doorstep |
|---|---|---|---|---|
| Cottage | 2,133 | 2,168 | 136 | 3,020 |
| House | 3,148 | 3,169 | 206 | 4,854 |
| Townhouse | 3,493 | 3,532 | 242 | 4,872 |
| Merchants' house | 3,898 | 3,991 | 219 | 5,130 |
| Shop | 4,110 | 5,681 | 211 | 7,426 |
| All homes | 3,269 | 3,529 | 194 | 4,590 |

The heaviest things at the doorstep are the market square and the town hall, about 11,000 each (the cap is 14,000). A near home takes about a twentieth longer to build (4.4 ms of processor against 4.1, one after the other). No draw was added. What a frame costs was not measured here: the round is measured once it is joined.

**Budgets that rose in the tests**, all for shop windows with goods in them and doors made of boards: the shop 5,400 to 6,000, the bakery 3,050 to 4,150 and the cheesemaker 4,400 to 4,500 (`kits.test.ts`); a shop as a home 6,600, where it shared the homes' 5,400, and the other homes are back at 5,300 (`levels.test.ts`); a workshop at its third level 6,400 to 6,600 and a shop with a trade 5,300 to 6,500 (`workshopTrades.test.ts`); the three-storey shop (`storeysTown.test.ts`); the inn 6,700 to 6,900 and the other evening places 5,000 to 5,300; the clinic's three 6,600 to 6,800; the steam works 5,400 to 5,500. `greenDabs.test.ts` has a new checksum of the far level, whose doors stand clear of the plinth.

**What should cost most, and what to turn down first**: the paint on near figures in a crowd (its fade, 0.0015 to 0.0042, in `tailor.ts`, or the preset's `figureNear`); then the close level, built as one walks past a house (`CLOSE_DISTANCE`, `CLOSE_MOST`); then the glass, on the pixels of windows only.

**Still crude beside it**: the pots the house dressing sets by a shop's door (`yard-pots`, `layers/dressing.ts`) hold flowers of eight faces each, in the middle of the lane one looks at longest.

**Not looked at**: snow, frost and rain on the new glass; the Age of Steam's terraces in the running game (in the gallery, yes); Low, High and Ultra; the evening walk's own camera; an eye, a blink and a passing shadow in motion; a real graphics card.

**What I would do next**: a door that opens for whoever comes home, and shuts behind them; a hand that draws the curtain at dusk; two or three shapes of face, so that a crowd is not all one family.
