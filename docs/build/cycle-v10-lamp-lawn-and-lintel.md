# V10: Lamp, lawn and lintel

**Iteration**: the look, the round after V9. **Depends on**: P14 (its yards and its fog); stacked on that branch. No rule of the simulation, the content, the protocol or the server changes, and every valley opens as it was.

The owner, 2026-12-25: "I meant more improvements in terms of visual quality and how things could look more detailed, elaborate, and nice without necessarily requiring a super strong machine ... I would be open to any attempts at moonshots."

## Goal

More to look at in the same frame. V7 to V9 made everything there is; what was left plain was what lies between the things: the grass, the faces of walls and roofs, and the dark. Each piece of this round had to pass one test before it was built: it is paid once and kept, or it is read off something the frame reads already.

## What was wrong (looked at on 2026-12-25, main at `2882b0cc4`, High)

1. **The town's own green is the emptiest thing in the picture.** The wild meadow has twenty-five flowers in it and the lawn in front of the shop has none: a smooth green slope takes up half of a street view.
2. **A wall is a color with lines on it.** Brick, tile, slate and stone were drawn with one light painted in, from the upper left, whatever the sun did; a big roof was a flat sheet at noon and the same sheet at six.
3. **Nothing has been anywhere for long.** A plaster front was clean to its foot. Age showed on homes alone, corner to corner.
4. **Lamplight went through houses.** A pool was a disc: it lit the back of the wall it stood against and the yard behind, so the light had no shape, and at night a street was ovals on slate. Nobody had a shadow after sunset.
5. **The ink was the only line.** A picture book has a stroke of white too.
6. **The backs and sides of the shops were blank**: two tiles of brick with nothing on it, facing the green.
7. **Low had no picture at rest.** The machines with the least to spare drew the whole town again every frame, at three quarters of a pixel, and every course of a roof broke up into dashes.

## What was built

| | What | Where | What it costs |
|---|---|---|---|
| 1 | **Relief.** The pattern sheet's two free channels hold how a surface leans at each place (each brick a hair askew, each tile's foot proud, a roof that sags, ashlar rounded at its arrises); the kit shader leans its normal by it before the lights are summed | `packages/art/src/patterns.ts` (`RELIEF`), `materials.ts` (`qLean`) | No texture read: it comes with the one that was there. 40 ms more at load |
| 2 | **The years.** Damp and green at a wall's foot, streaks down it, paint bleached in patches, plaster that has let go of its bricks, lichen on roofs. A third of it on what is new, all of it on what is old (`weatherGeometry` writes the age over the surface id) | `materials.ts` (`qPatina`), `weathering.ts`, `surface.ts` (`AGE_STEP`) | One read of the noise, in the place of one that was there before, and the bricks' own where plaster is off. Nothing where a pixel is wider than a twelfth of a tile, and nothing on Low |
| 3 | **The ground plan.** Where anything stands and how tall, eight texels a tile, cut from the pieces' own models a hand above the ground: walls and not eaves, trunks and not crowns, and where floors are laid | `render/groundPlan.ts`; posted by `layers/buildings.ts` and `layers/decor.ts` as they build | 2.4 MB, drawn again only where something is built, planted or felled |
| 4 | **Lamps that know the town.** Each light is walked over the plan when the light map is drawn: it stops at a wall, comes round a corner, has the shadow of a trunk, a hedge or a bench in it. With nothing leaking, lamps reach as far as light does (four tiles, was two and a half). A window's light lies before it in the window's shape | `render/lightMap.ts`, `layers/lights.ts` | Nothing a frame: only a redraw, when a lamp is lit or a wall built |
| 5 | **Shadows by lamplight.** Whoever walks at night throws a long soft shadow from each lamp they pass, longer the farther off it is, two between two lamps, none where a wall keeps the lamp off. Beasts, carts and the two on their evening walk too | `layers/lampShades.ts` | One draw of a few dozen quads, by night only |
| 6 | **Short grass has plants in it.** Tufts, daisies, clover, dandelions and buttercups, in companies. Past twelve tiles they are stickers: the plant sheet's own cards laid on the ground by the ground's shader, turned to the eye and drawn out along the ground by as much as the view shortens it. Nearer they stand up as the meadow's plants do | `render/stickers.ts`, `flora.ts`, `packages/art/src/herbs.ts` | Three layers, at most one read each, on short grass only; no triangle, no list; none on Low |
| 7 | **What no scythe gets at.** Long grass and small weeds at the foot of every wall, along fences, round posts and trunks, and a dark line where a thing meets the ground. Lawns grow up to the walls inside a lot, round its yard | `flora.ts` (`uncutAt`), `turf.ts` (`qUncut`), `ground.ts`, `layers/meadow.ts` | One read of the plan, for the fringe and the dark line both |
| 8 | **A stroke of white** just inside the ink, on the light's side of a thing | `render/pen.ts` (`qPenWhite`), `cache.ts` | Only in the sheet of lines a picture at rest is given once |
| 9 | **Painted walls.** Eighteen old advertisements on the blank sides of shops, taverns, inns and the odd townhouse, each a quad on the wall's own material, so bricks, damp, snow and lamplight come through the paint | `render/blankWalls.ts` (finds the largest empty rectangle on each side of a model), `render/wallSigns.ts` | One draw of a few dozen triangles; a 960 texel sheet; 4 ms a building that lends a wall, once |
| 10 | **Low keeps its picture at rest**: drawn once, up to 1.25 of a pixel, four samples where there is time for them | `render/quality.ts` | Saves: an idle frame costs half |
| 11 | A gust on the grass is quieter by night (it lay there like dropped laths), in the live game too | `layers/weather.ts` | Nothing |

## Budgets and acceptance

The same frame, in pairs with `main` (`tools/measure/side-by-side.mjs`), and pictures anybody would rather live in, looked at from the default view, the street, a doorstep and the evening walk, at noon, in the last of the sun, by night and under snow. The ground's shader may bind sixteen textures and no more, which every graphics chip has.

## As built

Measured on two processor cores with no graphics chip, the software renderer, Medium, 25 December 2026. That host swings by a tenth from one minute to the next, so the two builds were run by turns and the least of the runs is given. **No real graphics chip has seen it yet**: the owner's laptops come later.

| View, a frame while the camera moves | This branch against `main` |
|---|---|
| The village from the default view | 1.05 to 1.08 |
| A street | 1.04 to 1.11 |
| Far out | 0.91 to 1.10 |
| Meadow | 1.00 to 1.12 |

| Low, at rest | `main` | This branch |
|---|---|---|
| An idle frame | 461 ms | 239 ms |
| Draws | 134 | 66 |
| Triangles | 693,000 | 35,000 |
| Frames in 12 s with the clock running, 1x | 25 | 66 |

Opening the grown village: 12.1 s on both. Texture units bound: ground 16 (the limit, unchanged), painted walls 8.

Three things went another way than first written:

- **The walls' plants and the ground's plan had led back to one another**, each module importing the next round to the first. The bundle forgave it and the development server did not (`Cannot access 'MAX_GROUND_LIGHTS' before initialization`), so every browser test failed at once. The plan's shader side is a leaf module now (`render/planRead.ts`), and `app/firstLoad.test.ts` walks the imports of the ground's modules and fails on a ring.
- **The first cut of the noise sheet cost a fifth of a frame**: four reads where one would do. Its four channels are packed for one read (low noise, runs, lichen rounds, cracks), and the broad one is made only where the fine one has faded.
- **Low got the still picture instead of a cheaper moving one.** Nothing that was tried on the moving frame saved as much as not drawing it.

Left as they are, and in the live game too: a pale lens on the ground at one bend of the evening walk; a yard with a straight edge seen from the street.
