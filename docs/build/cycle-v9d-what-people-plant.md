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
