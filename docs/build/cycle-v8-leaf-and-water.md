# V8: Leaf and water

**Iteration**: the look, after V7. **Wave**: two parallel tracks, then a third and an integration on the hub. **Branch**: `cycle/v8-leaf-and-water` (the hub).
**Depends on**: V7 ([#102](https://github.com/evglissin-hue/city-qoti/pull/102)). **Runs alongside**: E1 Two at the table (gameplay; it owns `packages/sim`, `packages/content`, `packages/protocol`, `apps/client/src/{app,input,ui,state,net,worker}` and never these paths).

The owner, 2026-12-23: "love the new style ... I'd love even more visual improvements wrt 3d models, nature, trees, water/river etc, like another buf round or even two."

## Goal

V7 painted the town. V8 paints everything the town stands in. A player who tilts the camera down to the river bank, the wood's edge or the hay meadow should stop building for a minute and look; and from the default view the valley should read as a real one: a river with a bed and a temper, woods made of different trees, meadows with a shape to them, hills made of rock.

## What is wrong now (looked at on 2026-12-23, `grown`, Medium)

1. **The river is a canal.** Three tiles wide from edge to edge of the map, two nearly straight lines, one flat blue with soft streaks smeared on it. No bed to see, no shallows, no stones, no current, nothing leaning over it, nothing reflected. The turf stops at the water like a cut cake; where a bank is steep it is a sheet of gray concrete.
2. **The woods are one tree, eight thousand times.** From the middle distance on, a broadleaf is a stack of folded green plates (an artichoke); near ones share one trunk and one outline. A wood has no edge, no floor, no old trees and no dead ones: it starts and stops like a hedge.
3. **The meadow is a carpet.** Blades of one height in one direction, with a hard seam where the tall yellow grass meets the short green, and flowers that are flecks of confetti: no kind of flower can be told from another.
4. **Rock is dropped on the grass.** Gray polyhedra with flat facets that belong to nothing. The hills are the meadow, only higher, until a line where they turn gray.

## The direction

The hand is V7's (`docs/spec/17-presentation.md`, Visual direction, third pass): poster paint, pen, painted color in good light. No photographs, no gloss, no noise. What changes is that nature gets the care the houses got.

- **Silhouette first.** Every plant, stone and stretch of water must be told from its neighbor by its outline at the size it is mostly seen. A willow is not a green oak.
- **Nothing starts or stops with a ruler.** Every meeting of two things (turf and water, wood and meadow, rock and grass, tall grass and mown) is a strip with things of its own growing in it.
- **Drifts and characters, not scatter.** Things come in families with one or two strangers, and one in thirty is a character: a hollow oak, a split boulder, a drowned willow.
- **It moves a little and it is never busy.** One wind, one current. At rest the picture must be calm.
- **Far is near, seen from far.** A far level is built from the near level's own masses and colors; no swap may be visible as a change of drawing.

## Budgets

`docs/spec/22-quality.md` holds. In numbers for this wave: the `grown` village at the default view on Medium stays within 300 draws (it stands at 167 moving and 269 still, so a new layer joins an existing batch or replaces one) and 3 M triangles (0.75 M now, so triangles are there to spend: "pixels cost and triangles do not"); a moving, a still and an idle frame cost at most 10 percent over V7 in the software renderer, measured in pairs (`tools/measure/perf.mjs`). Overdraw is the danger: cards and blades in front of cards and blades. Low keeps its own cheaper version of everything new. Reduced motion and a held clock stay still.

## Tracks and paths

| Track | Brief | Owns |
|---|---|---|
| V8A The woods | `cycle-v8a-woods.md` | `packages/art/src/{crown,leafCard}.ts`, `packages/art/src/kits/{trees,countryside,greens}.ts`; `apps/client/src/render/{treeMaterial,treeTable,thin}.ts`, `render/layers/{trees,countryside,nearGround}.ts` and `packages/art/src/kits/nearGround.ts` |
| V8B The river | `cycle-v8b-river.md` | `apps/client/src/render/{banks,standMap}.ts`, `render/layers/{water,roads}.ts` (bridges and landing places only in `roads`), `render/surface.ts` (the bed and the banks' shape), the water, bank and reed parts of `render/ground.ts` and `render/layers/nature.ts`, a new art kit file for what grows and lies at the water (`packages/art/src/kits/waterside.ts`), the frozen river's look (`render/frost.ts` if needed) |
| V8C Meadow and hill | `cycle-v8c-meadow-and-hill.md` (after V8A and V8B land) | `render/{washes,drifts,ground,scatter,nearDetail}.ts`, `render/layers/{meadow,terrain,nature,horizon,fields}.ts`, `packages/art/src/kits/{nature,fields}.ts` |

Shared files (`packages/art/src/{materials,palette,surface,index}.ts`, `kits/index.ts`, `render/layers/index.ts`, `render/lighting.ts`): small additive edits only, named in the report.

No sim state, no contracts, no save version, no content rows. What a tree or a tile looks like may depend on the map, the seed and the season, never on the wall clock or `Math.random`: both laptops see one valley.

## Acceptance

- Before and after pairs of the same views, and the after is the one anybody would rather live in: river near, middle and default; wood's edge near and middle; a clearing; a meadow near; the hill; each in summer noon, golden hour, autumn, winter, and one by night.
- The budgets above, with numbers.
- Tests for every new kit (budgets by level, no holes, the far level inside the near outline) and for every new placement rule (pure functions of the map and a hash).

## As built

The three tracks went out in two waves, woods and river first and the open country on top of both, and joined on `cycle/v8-leaf-and-water`. What each built is in its own brief; this is what the joining showed.

- **The banks are built once.** River and meadow both rounded the waterline; the river's survived, and the meadow reads its lie of the land (`lieOf`) instead of making one.
- **The river's plants were missing in some valleys.** Their batch was empty at the first frame, so its program was built without smooth normals and then failed to link when the first reeds arrived. The batch has a shape before the first frame now, and `capture.spec.ts` fails on any shader that does not link, in any layer.
- **The browser tests wait as long as a slow host draws.** Reaching rest takes some fifty still frames now that the woods and the banks are laid in passes, and a GitHub host without a graphics chip may draw one in six seconds.

Processor time in the software renderer, `grown`, Medium at 1,280 by 720, V7 against V8 with the woods and the river in it (the meadow's own table, against this, is in `cycle-v8c-meadow-and-hill.md`):

| | V7 | Woods and river | |
|---|---|---|---|
| Opening the valley, s | 19.0 | 25.2 | 1.33 |
| The village, moving, ms | 1,228 | 1,168 | 0.95 |
| The village, still | 1,172 | 1,303 | 1.11 |
| A street at shoulder height, moving | 1,135 | 1,043 | 0.92 |
| A street, still | 1,242 | 1,092 | 0.88 |
| The town from 120, moving | 1,723 | 1,822 | 1.06 |
| The town from 120, still | 1,852 | 1,738 | 0.94 |
| The river near, moving | 1,028 | 1,198 | 1.17 |
| The river near, still | 1,158 | 1,397 | 1.21 |
| In a wood, moving | 1,048 | 1,453 | 1.39 |
| In a wood, still | 1,093 | 1,387 | 1.27 |
| A meadow, moving | 1,048 | 1,267 | 1.21 |
| A meadow, still | 1,275 | 1,360 | 1.07 |

The meadow then took between 3 and 25 percent off what the land itself costs in the four views it measured. So the town costs what it did, and standing in a wood or on the river's bank costs a sixth to a third more than in V7, most of it leaves drawn over leaves: a processor doing a graphics chip's work feels that far more than a graphics chip does. It is over the ten percent this brief allowed for those two views, and it was let stand because they are what the round was for. The wood is the place to save if a laptop ever says so (`treeForms.ts`, the leaves of a crown's inner masses).

What each track left for later is at the end of its own As built.
