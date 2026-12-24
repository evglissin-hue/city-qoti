# V9: Stone, boat and beast

**Iteration**: the look, the round after V8. **Wave**: five parallel tracks on the V8 hub once it holds V8A to V8C. **Depends on**: V8; the gameplay wave E1, whose evening walk and work for two put the eye at the height of a shoulder.

The owner, 2026-12-23: "even more visual improvements wrt 3d models, nature, trees, water/river etc, like another buf round or even two." V8 is the first; this is the second.

## Goal

Everything that is neither a house (V7) nor the land itself (V8): what people make and plant out in the open, what floats, what flies, grazes and swims, the doors and faces one meets in a lane, and what the weather does to all of it.

## What is wrong now (looked at on 2026-12-23, from the gallery and from the evening walk)

1. **The pieces people place are the oldest things in the valley.** A street lamp is a glowing box on a stick. A low wall is a brick texture on a block. A fence is three rails between two dark posts, the same three everywhere. They were drawn to be read from forty tiles off, and the evening walk goes past them at two.
2. **What people plant looks poorer than what grows wild.** A cherry in a front garden is flat cards over a dark lump beside V8's woods. A hedge is a pile of green triangles. The wildflower verge is six cones and six sticks.
3. **The beasts are balloons.** A sheep has no fleece, a cow's patches are smudges, a horse has no mane to speak of.
4. **From the lane a house front is flat**: a window is a gray shape with a cross on it, a door is a red rectangle, and a face is two dots.
5. **The weather happens in front of the valley, not to it.** Rain falls and nothing is wet afterward. Snow lies on everything alike.

## Tracks

| Track | Goal | Owns |
|---|---|---|
| V9A Joiner, mason and smith | What people make: lamps, walls, fences, gates, stiles, benches, barrels and crates, signs and boards, stalls, the River Dock, the fishers' stage and every boat, carts and wagons, scaffolds, the town's defenses. Joined like joinery, laid like masonry, worn where hands and wheels go, several kinds of each. The street lamp first: it is in every picture | `packages/art/src/kits/{props,details,defenses,vehicles,decor,decorFar,tradeDecor,cozy,fineDecor,masterDecor,storyDecor,masterSign,lamplight,construction}.ts` but for what is planted; `render/layers/{carts,street,decor}.ts` |
| V9B Beasts and birds | The wild ones and the farm's: shape, coat, gait, a habit each worth watching, the right hour and season for it, their young in spring. Fish rising. Butterflies and bees where the flowers are | `packages/art/src/{quadGait,dogMotion}.ts`, `kits/{animals,wildlife,wildMotion,cats,dogs,birds,limbs}.ts`; `render/layers/{animals,pets,wildlife,critters,birds,wolves}.ts`, `render/birdsPlan.ts` |
| V9C Weather and hour | Dawn mist in the valley bottom, sun after rain with the wet still shining, puddles that hold the sky, snow that lies where snow lies, leaf fall, wind you can see coming, thunder light, stars and a moon with weight, the first light on the hills; the festival night. And one look over the whole picture at every hour with V8's land in it, the light retuned where the new greens want it | `render/{lighting,air,frost,wind,look,moon}.ts`, `render/layers/{sky,weather,lights,effects,horizon}.ts` |
| V9D What people plant | Fruit trees and the ornamental one grown as V8's woods are, through the whole year; hedges, clipped and flowering; beds, borders, pots, baskets, arches and trellises with V8's flowers in them; vegetables one can name; orchards, yards and the gardens of homes | a new `kits/planted.ts` (fruit trees, hedges, verges move there from `decor.ts`), `kits/{greens,blooms,garden,gardens,grown,yard,farms}.ts` where they plant, `packages/art/src/dressing.ts` |
| V9E Doors, windows and faces | The street at arm's length: a window with depth, glass and a room behind it, a door with panels, a knocker and a worn step, a shop front with its goods in it, a sign lettered by hand; and the folk one passes: a face with eyes that look, a mouth, hair with a shape, hands, cloth that folds | `packages/art/src/{facade,rooms,weathering}.ts`, `kits/{parts,modules,rows}.ts`; `packages/art/src/rig.ts`, `kits/{residents,people,handProps}.ts`, `render/poses.ts` |

V9A, V9B, V9C and V9D run together; V9E after V9A (it needs the machine more than it needs them). Each writes its own brief from this one before it starts (what is wrong now, with pictures; list; budgets; acceptance), as the first commit of its branch.

## Budgets and acceptance

As V8's (`cycle-v8-leaf-and-water.md`): the same frame, in pairs, and pictures anybody would rather live in. A piece's near level may take three times the triangles it has now where a lane passes it (a lamp 600, a bench 700, a planted tree 1,300, a beast 1,600, a resident 2,200): triangles are cheap and pixels are not. Every piece is judged three times: from two tiles at the height of a shoulder (`?walk`'s camera), from fourteen, and from the default view, where it must still be told from its neighbor by its outline.

## As built

The five tracks ran side by side on V8 and joined on `cycle/v9-stone-boat-and-beast`, which has E1 under it. V9E did not wait for V9A in the end; it merged the hub three times instead. What each built, its budgets and what it left are in its own brief; this is what the joining showed.

- **A mark past the table.** V9B gave beasts a surface id of their own (`WARM_SURFACE`, 31) so that snow melts on a warm back; the rule that no kit writes past the surface table knows it by name now.
- **Two hares were one hare with two heads.** A pair that boxes began and ended its chase on one spot. They keep across from each other now, and hop round to the next bout.
- **The last of the old green.** V9D's climbers grew beside the ivy they should have replaced: an old house's ivy was still a dozen loose shards on the wall. Ivy is a climber of its own (`kits/climbers.ts`), green all year, and the pots a home sets on its step have named flowers in them, posted by the dressing layer on the planting board like any other bed. A bramble lost its three bare canes, which were the legs of a spider.
- **A net on the lawns.** The ground joined every worn tile to every worn neighbor, so a lawn everybody crosses had a lattice drawn on it, plainest in a Town. A line is drawn now only where one way is plainly more used than the ground beside it (`render/trails.ts`); the rest is thin grass with bare patches.
- **The evening and the night were a shade too dark to play in.** V9C's low sun leaves most of a street in the shade by six, and its night was a quarter darker than V7's; the sky's share of the light is up a sixth from five to seven and a fifth by night.
- **The title's two pictures** are of this valley again (`npm run shots -- stills`).

@@TABLE@@
