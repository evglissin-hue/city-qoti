# V9D: What people plant

**Iteration**: the look, the round after V8 (`cycle-v9-stone-boat-and-beast.md`). **Track**: V9D, beside V9A to V9C. **Depends on**: V8's woods, river, meadow and hill, all in this branch's base.

V8 grew the woods and the meadow. What people plant beside their doors is now the poorer thing, and the evening walk goes past it at two tiles.

## What is wrong now (pictures of 2026-12-24)

Gallery `?scene=seasons&rows=apple-tree,cherry-tree,pear-tree` and `?scene=lineup`, the evening walk, the memory page's close view.

1. **A cherry is pink cardboard**: a dozen flat cards, each its own color, round gems that show as dark balls between them, on a post. The apple and the pear are the same tree with other beads. All three are one shape, whatever their place.
2. **Its year is four costumes.** Blossom comes with nothing before it, the pear and the apple have none at all, the fruit is five beads from the first leaf to the last, and winter is five sticks.
3. **A hedge is a heap of green triangles** with a flower stuck on it. Two in a row are two heaps, a corner is a hole, and in snow it is a white heap.
4. **The verge is ten cones and fourteen sticks**; the wildflowers a player sows are eight stalks with a disc on each, beside V8's meadow where every flower has a name.
5. **Pots, planters, baskets, the planter wall, the herb box** hold green pyramids with a colored pyramid on top. A pot is a drum.
6. **Vegetables are balls and cones.** Nothing in a kitchen garden can be named from the lane.
7. **Every back garden is the same garden** with its parts shuffled.

## How planted things are drawn (the choice this brief asks for)

Trees, hedges and climbers draw in the woods' own material and flowers from the meadow's own sheet, and **a kit says what is planted in it instead of drawing it**. `ShapeBuilder.plant()` puts down a plant (which one, where, how big, its seed); `build()` hands the list on with the geometry (`plantsIn(g)`). What is made (the pot, the stakes, the stones, the soil) stays in the kit's geometry.

- In the valley one layer (`render/layers/planted.ts`) stands the woody plants of every decor piece and every building in two pools (`plants.ts`, `shapePool.ts`): one draw near and one far for the trees, the same for hedges and shrubs, however many kinds and shapes are in view. Each kit's variants are rows of a texture, so variety costs no draw. The apple, the cherry, the pear and the hedge had a draw each a level and one per variant would have been needed; they give those back.
- Flowers, herbs and leafy vegetables are cards of the meadow's sheet (`herbs.ts`) in the meadow's one draw (`layers/flora.ts`), which takes a chunk's garden plants beside its wild ones. A mass of leaf and petal stays in the kit under them, as a lobe stands behind its sprays, so a bed keeps its color at any distance, in a ghost and on the picker's card.
- A ghost draws the plants as plain lumps in its own material, as a tree's ghost does. A portrait on a picker's card draws them with the crown material and the sheet. The gallery does the same.
- Not chosen: teaching the kit material the crown's paint. It covers most of the screen, has no attribute to spare for a lobe, and every wall would have carried the tree's shader.

## The list, in the order it is built

1. **Ground work**: my kits move to `kits/planted.ts`; a gallery page, `?scene=gardens`, with the game's own renderer over a made-up green where every planted piece stands in rows and in runs; `plant()` and the layer.
2. **The trees**: apple (low and spreading, one limb propped), cherry (a cloud on a clean stem), pear (upright), plum, and crab; five shapes each by seed; the orchard's on a short bole; an espalier and a fan against a warm wall; a pleached row. The whole year: bare twigs, blossom before leaf, green, fruit that swells, colors, hangs and falls, autumn, snow on the boughs. The clipped ones (ball, cone, spiral, hare) as box is: a skin of small leaves, one shoot out of place.
3. **Hedges**: clipped box, a flowering hedge, hawthorn, by the neighborhood; they join along a run, turn a corner, end in a clipped end, leave a tidy gap for a gate, and carry snow on top.
4. **Flowers and herbs**: garden flowers one can name (rose, hollyhock, delphinium, lupin, lavender, geranium, marigold, sweet pea, tulip, daffodil, snowdrop, aster, dahlia and more) on the sheet, each in its months; the bed, the pot, the tub, the herb box, the basket, the planter wall, the trellis, the arches, the arbor, the verge and the wildflowers.
5. **Homes**: window boxes, the border at the foot of a front, the rose round a door.
6. **The kitchen garden and the farm's rows**: cabbages, leeks, beans on poles, peas, carrots, onions, rhubarb under its pot, pumpkins in October, a compost heap, a cold frame with its lid propped, a scarecrow in somebody's old coat.
7. **Whose garden it is**: back gardens and front gardens by a person, from the seed: the tidy one, the wild one, the one with a small stone person, the one that is all beans, the orchardist's, the rose grower's, the one with washing and children, the one nobody has time for.

Each piece whole before the next: near, far, kinds by seed, seasons, a test, pictures at two tiles, at fourteen and from the default view, before and after.

## Owns

`packages/art/src/kits/planted.ts` (new) and what is planted in `kits/{decor,garden,greens,gardens,grown,farms,blooms,callings,fineDecor,centerpieces,cozy,village}.ts`; `packages/art/src/herbs.ts` (garden plants added); `render/layers/planted.ts` and `render/planting.ts` (new), `render/layers/flora.ts`; `apps/gallery/src/gardens.ts` (new). Additive elsewhere: `geometry.ts` (`plant`), `treeMaterial.ts` and `seasons.ts` (fruit's year, the garden's kinds), `layers/{decor,buildings,ghosts}.ts`, `thumbnails.ts`. V9A keeps every made thing, in the same files or not.

Nothing in the sim, the content table, the contracts or the save. Colors a player picks, footprints, anchors, seats and lamps stay where they are.

## Budgets

| Piece | Near, triangles | Far |
|---|---|---|
| A planted tree | 1,300 | 170 |
| A tile of hedge | 420 | 60 |
| A clipped tree | 700 | 90 |
| A bed, a pot, a basket (kit part) | what it has today | 80 |
| A home | what it has today, plants out of it | as today |
| Flower cards in view | 3,000 more than the meadow's in the grown village at 18 tiles | none past 60 tiles |

The frame: processor seconds in pairs against the visual hub (`cpu.mjs`), no worse by more than three in a hundred on any view, and no more draws than before.

## Acceptance

- Every piece judged from two tiles at the height of a shoulder, from fourteen, and in the grown village at the default view at Medium, before and after side by side.
- An apple, a cherry and a pear told apart by outline alone, near and far, in all four seasons.
- No line of the pen's inside a crown or a bed; a line round each.
- Unit tests for every kit's levels, seasons, variants, bounds and triangles; the layer's chunks; the ghosts and portraits.

## As built

What it looks like is in `docs/spec/17-presentation.md`, "Leaf and water [V8]", What people plant. No rule, footprint, anchor or color a player picks changed. What follows is where things are and what the brief did not foresee.

- **A kit says what grows in it.** `ShapeBuilder.plant` and `sow` put plants down, `plantingOf` reads them off the geometry, `PlantingBoard` keeps them by chunk with the matrix of the piece or the lot, and two layers draw them: `layers/planted.ts` the woody ones from two pools, `layers/flora.ts` the sown ones in the meadow's own draw. The layers that place kits (`decor`, `buildings`) post what grows in them and nothing else changed there.
- **Who planted a piece costs no draw.** The made part of a bed or a pot is the same whoever planted it, so the client asks the kit for one of its plantings by the place (`decorPlanting`) and keeps only the list. Three batches of beds became one, four of wildflowers became none, and there are twelve gardeners where there were three. Pots took the room that left: three kinds, a batch each.
- **A flower in a border leans back to show its face, and is as far off as if it stood up.** The meadow's cards lie back into the grass; before a wall they went into it, and into the wall's shadow. A sown card takes its depth and its shade from where it would stand upright, a hand's breadth out (`DEPTH` in `layers/flora.ts`).
- **They are drawn to twice the meadow's distance** (68 tiles at Medium, the small ones to 42), because nothing painted stands in for them and they are the color of a street. The brief's mass of petals in the kit under them went: it was the wrong color for ten months of the year. What stays in the kit is a low cushion of leaves and the earth.
- **A color becomes a flower in one place** (`kits/sorts.ts`), so every kit that planned a bed in colors (window boxes, front borders, the landmarks' and the centerpieces' beds) has named flowers without a line changed in it but the stroke counts it no longer needs.
- **The garden's year is a table** (`render/gardenYear.ts`), written out for the shader and read by the tests through a twin in plain code. Fruit's three seasons in the decor layer (`fruitThin`) and its test are gone: a tree's fruit is its own now.
- **The kit material lost its leaf cards.** Only fruit trees used them. With them went a varying, a sampler and a branch on every wall.
- **Hedges join by looking at what stands beside each piece** (`render/hedges.ts`): lengths, ends, corner posts, a pier by a gate. Which of the three it is goes by the neighborhood, so a street agrees.
- **Two pages of the gallery stay**: `?scene=gardens&debug` is the game's own renderer over a made-up green with every planted piece in rows, hedges in runs, a lane of homes with their gardens and the farms (`window.__valley` drives it); `?scene=portraits` shows the picker's cards as the game draws them.
- **What the rounds taught.** Petals that never quite fell are white specks in a green tree in June. A cushion with eight faces is a green pyramid the moment nothing stands on it, which is the whole winter. A trailing plant with a straight edge is a tea towel. Beans want a path between them. A climber of one thickness is a rope. A hare in a coat of ordinary leaves is a bush. From the default view a flower that is all petal is a scrap of paper, and one with its leaves under it is a flower.

**Tests that changed their subject**: `fruitThin` is gone; `flowerVariants`, `flowerLooks` and `input/compose/flowers` hold that places differ by who planted them and that this costs no draw, where they held a number of looks; `greenDabs` holds that a garden hedge is planted from end to end, where it held the old hedge's random draws byte for byte; `gardens` holds that a garden is the same all year, where it held that a fruit tree changed its geometry with the season; `farmTrades` and `fineDecor` read crops and window boxes off what is sown.

**Not built**: the pots the house dressing sets by a door (`layers/dressing.ts`, `yard-pots`) kept their old blooms, since that layer did not post on the board (it does since the round was joined, and the ivy on old houses is a climber too); the flower arch and the garlands of a festival are made for the day and are drawn as they were; a hedge does not climb a slope, it steps; a farm's orchard is still built again at the turn of a season, though nothing in it changes.

**Numbers.** Triangles, near and far: a planted tree up to 1,214 and 166; a length of hedge 300 and 46; a climber 320 and 34; a clipped tree 730 and 104; the plant sheet went from 25 plants to 55 and from 768 to 1,632 texels high.

Processor milliseconds a frame in the software renderer, the hub this began from (98f41c4) and this branch at 20:24 on 24 December, one after the other (`cpu.mjs`, grown valley, 1280 x 800, Medium), on a machine with fifteen to twenty-five jobs waiting for its two cores:

| | Before | After | |
|---|---|---|---|
| Opening, processor seconds | 32.9 | 33.4 | 1.02 |
| Village at 62, moving | 1,430 | 1,490 | 1.04 |
| The same, still | 1,632 | 1,952 | 1.20 |
| Street at 16, moving | 1,627 | 1,382 | 0.85 |
| The same, still | 1,730 | 1,403 | 0.81 |
| The valley at 120, moving | 2,087 | 1,938 | 0.93 |
| The same, still | 2,008 | 2,078 | 1.03 |
| The river at 30, moving | 1,403 | 1,533 | 1.09 |
| The same, still | 1,610 | 1,362 | 0.85 |
| In a wood at 40, moving | 1,328 | 1,873 | 1.41 |
| The same, still | 1,738 | 1,632 | 0.94 |
| A meadow at 30, moving | 1,553 | 1,723 | 1.11 |
| The same, still | 1,307 | 1,750 | 1.34 |

**This does not settle the frame's budget.** The wood has the same triangles in both to within twenty and nothing planted in it, and it reads 1.41 one way and 0.94 the other, so the noise is larger than the three in a hundred the brief allows. Measured again on a quiet machine it wants the village and the street first. What can be read off it: the street's triangles go from 865 to 1,624 thousand (every pass counted). Most likely that is the cherries: 83 of them stand within thirty tiles of that view, and a near tree draws its row's whole room in the pool, 1,320 triangles, in each pass. If a laptop minds, the far level can take over nearer than 30 tiles (`FAR_FROM` in `planting.ts`). The village's go from 722 to 713. Draws were not recorded by the script.
