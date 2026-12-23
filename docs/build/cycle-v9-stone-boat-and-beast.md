# V9: Stone, boat and beast

**Iteration**: the look, the round after V8. **Wave**: three parallel tracks on the V8 hub once it holds V8A to V8C. **Depends on**: V8; the gameplay wave E1 (for the pieces its features want).

The owner, 2026-12-23: "even more visual improvements wrt 3d models, nature, trees, water/river etc, like another buf round or even two." V8 is the first; this is the second.

## Goal

Everything that is neither a house (V7) nor the land itself (V8): what people build out in the open, what floats, what flies, grazes and swims, and what the weather does to all of it.

## Tracks

| Track | Goal | Owns |
|---|---|---|
| V9A Stone and timber | Walls, fences, gates, stiles, steps, bridges' approaches, wells, posts, signs, benches, market stalls, carts and the River Dock with its boats: joined like joinery, laid like masonry, worn where hands and wheels go, several kinds of each. The street seen from a child's height is worth walking (the evening walk goes there) | `packages/art/src/kits/{props,details,countryside? (walls only),defenses,vehicles,decorFar,tradeDecor,townDecor}.ts` as the hub has them; `render/layers/{carts,street,decor}.ts` |
| V9B Beasts and birds | The wild ones and the farm's: deer (they winter at the wood's edge now), foxes, hares, badgers at dusk, otters, herons, ducks and swans with their young, rooks, swallows, owls; sheep, cows, horses, pigs, geese, cats and dogs. Shape, gait, a habit each worth watching, and the right hour and season for it. Fish rising. Butterflies and bees where the flowers are | `packages/art/src/{quadGait,dogMotion}.ts`, `kits/{animals,wildlife,wildMotion,cats,dogs,birds?}.ts`; `render/layers/{animals,pets,wildlife,critters,birds}.ts` |
| V9C Weather and hour | Dawn mist in the valley bottom, sun after rain with the wet still shining, puddles that hold the sky, snow that lies in the right places and slides off roofs, leaf fall, wind you can see coming, thunder light, stars and a moon with weight, the first light on the hills; the festival night. And one look over the whole picture at every hour with V8's land in it: the light retuned where the new greens want it | `render/{lighting,air,haze,frost,wind,look}.ts`, `render/layers/{sky,weather,lights,effects,horizon}.ts` |

Each writes its own brief from this one before it starts (goal, list, budgets, acceptance), as the first commit of its branch.

## Budgets and acceptance

As V8's (`cycle-v8-leaf-and-water.md`): the same frame, in pairs, and pictures anybody would rather live in.
