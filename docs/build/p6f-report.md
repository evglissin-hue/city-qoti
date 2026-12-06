# P6F report: near detail

Newest last. Branch `cycle/p6f-near-detail`.

## Direction check (2026-12-06)

**The rule** (`apps/client/src/render/nearDetail.ts`, pure, unit tested): detail is earned by the distance from the eye to the thing itself, on the inverse of that distance (its size on screen): whole within 6 tiles of the eye, nothing from 18 out on Medium (20.5 High, 22.8 Ultra, none on Low; nothing at all from a camera more than that far up, so the opening camera is untouched). The detail in play lives in one disc of ground ahead of the camera's feet (at most about 250 tiles on Medium), so coming in buys finer detail over less ground and the total stays bounded. Things are ranked: low ranks come first and each grows in over a short stretch, so the ground thickens a blade at a time and nothing switches. A new preset field `nearDetail` (0, 1, 1.3, 1.6) carries the level.

**The thicker grass** (`render/layers/meadow.ts`, one more draw, `meadow-near`): a second patch of fine things over the same tiles and the same ground colors (no seam), 240 a tile by rank (Medium shows 72% of them at the eye's feet): curved three-part blades in soft clumps with thin places between; over a meadow, seed heads on hair stalks that ripen to straw as the eye comes close; flowers as small five-petal discs with a warm eye riding the grass top where the ground's own drifts bloom; in a lawn, short even blades, a clover mat here and there and a daisy or two. The carpet's own broad blades slim down as the fine ones come up (short grass most: its blades were teeth from close to).

**Shots** (Medium, summer, 11:00, photo mode's free camera at 12, 8 and 5 tiles, pitch 30 to 22 degrees as P6C's curve will have it):

| Scene | Before | After |
|---|---|---|
| Lawn by a cottage | `screenshots/p6f-before-summer-lawn-{12,8,5}-11.jpg` | `screenshots/p6f-dir-summer-lawn-{12,8,5}-11.jpg` |
| Meadow | `screenshots/p6f-before-summer-meadow-{12,8,5}-11.jpg` | `screenshots/p6f-dir-summer-meadow-{12,8,5}-11.jpg` |
| A path's verge | `screenshots/p6f-before-summer-verge-{12,8,5}-11.jpg` | `screenshots/p6f-dir-summer-verge-{12,8,5}-11.jpg` |

The ones to look at first: `p6f-dir-summer-meadow-5-11.jpg` and `-8-` (a hay meadow with seed heads), `p6f-dir-summer-verge-5-11.jpg` against its before (the teeth are gone), `p6f-dir-summer-lawn-5-11.jpg` (short grass, clover on the rough side, two daisies).

**Numbers so far** (software renderer, ratios only): the meadow layer alone at 12 tiles and 45 degrees (`layer-cost.mjs street`) 20 ms, 70,650 triangles, 1 draw before; 27 ms, 105,423 triangles, 2 draws after. At 5 tiles the layer holds about 230,000 to 260,000 triangles (88,000 before), the frame 1.1 to 1.45 M; draws unchanged but for the one. The still frame holds (`mode` settles to `still`).

**Next**: the plants' near level (tufts, ferns, reeds, the verge), then the small details by habitat (pebbles and leaves on a path's edge, needles and a mushroom under trees, moss and a dandelion at a wall's foot), each kept or cut by its shots; tests; the afters and the sheet.

Edits outside my paths so far: `render/quality.ts`, `render/env.ts`, `render/renderer.ts` (the additive `nearDetail` field, one line each plus its doc).

## Done (2026-12-06)

**What a player sees coming in from 12 to 5 tiles**: the lawn thickens into short level grass with a clover mat here and there and a daisy or two; rough grass stands in tufts (the carpet's broad blades, which were teeth from close to, slim as the fine ones come up); the meadow rises into a combed hay field with seed heads that ripen to straw as you approach and small five-petal flowers riding the grass top in the ground's own drifts; a path's edge carries grit in stony stretches and the odd dandelion; in autumn the heads turn buff and leaves lie out from under the broadleaves; cones by the pines, moss at a wall's foot and in the wood, a run of molehills in a quiet corner. Nothing switches: each thing grows in by its rank as the eye nears.

**Since the direction check**: the near disc now starts behind the camera's feet (the first one faded exactly where the eye was closest: the bottom of every close frame was thin; a test holds it); fine blades stand in tufts in short grass (an even scatter read as stubble at 3.5 tiles) while long meadow keeps its flow; seed heads are green at the disc's fringe and ripen with the near amount (they showed as a band of straw flecks at 12 tiles); the near-ground layer and its five kits; grit in stretches, not an even sprinkle (P5C's dotted-line lesson).

**Shots** (Medium, the same cameras): `screenshots/p6f-sheet.jpg` (ten before and after pairs), `p6f-before-*` and `p6f-after-*` (summer at 11:00 for lawn, meadow, verge, wood and wall at 12, 8 and 5 tiles; golden hour for lawn and meadow at 5; autumn for meadow, wood and verge at 5). The `p6f-dir-*` shots are the direction check's and are older than the tufts and the disc fix.

**Numbers** (software renderer, 1366 x 768, Medium, at rest; before to after):

| Camera | Draws | Triangles | Meadow layer | Near ground |
|---|---|---|---|---|
| Opening | 208 | 1.49 M | 8,400 (unchanged) | 0 |
| 35 tiles, 45 degrees | 191 | 1.30 M | 154,850 (unchanged) | 0 |
| Lawn, 12 tiles | 176 to 184 | 1.21 M to 1.34 M | 70,000 to 188,000 | 446 |
| Lawn, 5 tiles | 174 to 181 | 1.32 M to 1.46 M | 71,000 to 247,000 | 418 |
| Meadow, 5 tiles | 154 to 158 | 1.03 M to 1.17 M | 54,500 to 191,000 | 532 |
| Verge, 5 tiles | 156 to 164 | 0.94 M to 1.11 M | 88,600 to 260,000 | 1,512 |
| Wall, 12 tiles | 174 to 181 | 1.46 M to 1.61 M | 122,000 to 295,000 | 390 |

So close range costs 6 to 8 draws and 100,000 to 175,000 triangles, about a tenth of the 1.5 M of headroom under 3 M (the carpet's counts include the moving margin when a shot caught it before the trim at rest). `layer-cost.mjs street` (12 tiles, 45 degrees, each layer alone): meadow 20 ms, 70,650 triangles, 1 draw before; 27 ms, 103,347 triangles, 2 draws after; near ground under 2 ms; the whole frame 1493 ms before and 1453 ms after (noise: the terrain's 500 ms dominates). Low: no meadow and no near ground at any distance (0 triangles, nothing built, measured at the opening camera and at 35, 12, 8 and 5 tiles). At rest `mode` settles to `still` at 12, 8 and 5 tiles on Medium (the shots that logged `sample` were caught mid development). I did not run `v4-perf.mjs`: the per-camera counts above and the layer cost stand in for it.

**Checks**: typecheck, lint, unit tests (507 files, 4,691 passed) and the build pass. End to end on free ports: `v1-quality.spec.ts` passes; `v4a-refine.spec.ts` passes three of four. The fourth ("folds lamps lighting at rest into the developed picture without ever restarting it") fails here, and fails the same way on this branch's starting commit `6fc8b317` without any of my work, so it is not from this track; I left it alone.

**Not done, said plainly**: the nearest grass swaying at rest (the still frame holds instead); a fuller near level for the nature scatter's ferns and reeds and for the forest floor's own terrain (no carpet stands there, so the wood's floor is as flat up close as before); mushrooms (the nature layer has them); between flags. A cottage's wall foot on its plot gets nothing from me (plots are P5F's): moss and dandelions stand only where a wall meets open ground, so the wall shots show the lawn's change, not moss. I did not get a clean close shot of moss, a dandelion or the reshaped molehill (the molehill's first shape read as a stone and was rebuilt as a low cone of earth; that version is unit tested but not looked at in a shot).

**Edits outside my paths**: `render/quality.ts`, `render/env.ts`, `render/renderer.ts` (the additive `nearDetail` preset field); `render/layers/index.ts`, `packages/art/src/kits/index.ts` (registry lines); `docs/spec/17-presentation.md` (an As built paragraph, one preset row); `CHANGELOG.md`.

## Second round, after the master's notes (2026-12-06)

Merged the integration branch (`4b69c958`, P6C's camera and P6B's countryside in; one conflict in `17-presentation.md`, both paragraphs kept). **All befores and afters were reshot with the play camera** (45 degrees, P6C's curve) from the same spots: the befores from `4b69c958` itself, the afters from this branch. The photo-mode shots of the first round are gone; the `p6f-dir-*` shots remain as the direction check's record.

**The master's notes**
1. *The lawn read as felt*: the fine lawn blades stand a little taller, their feet darker and their tips about a fifth lighter, in soft patches of tone (a low noise, no stripes). See `p6f-after-summer-lawn-5-11.jpg`.
2. *The summer meadow washed yellow*: seed heads are half as many in summer (7.5% of fine things over meadow, rising to 16% by autumn) and greener until autumn; the pale bents in rough grass are cut (from ground level they stood out as shards). See `p6f-after-summer-meadow-5-11.jpg`: green leads.
3. *`nearDetail.ts` stable for P6G*: its exports are `nearAmount`, `nearGrow`, `nearDisc`, `nearShare`, `nearEnd`, `nearDensity`, `nearDiscMaxTiles`, `NEAR_GLSL` and the constants; I will not rename them. `nearUniforms.ts` binds them to a view for any layer.
4. *Moving and idle numbers*: below.

**The village's own plants** (the added scope)
- *Flowers in pots, beds, window boxes and every other kit that set a bloom as a small plain blob on the flowers' surface*: `ShapeBuilder.blob` now draws such a blob (near level only, radius up to 0.036, no wobble stream) as a bloom: five petals falling from a raised middle, every other one paler, round a gold eye (brown in a yellow flower), turned and tipped by its own place. Eight triangles, exactly the octahedron's count, so no kit's budget moved; it draws nothing from any random stream, so nothing else in a kit changed; the low level keeps the blob. One edit in `packages/art/src/geometry.ts` covers all thirty-odd sites.
- *Ivy*: `ivyNear` (`kits/details.ts`) lays two or three leaves a spot where V2B laid brush dabs: a pointed shield folded along its midrib, tip down and tipped out from the wall, shingled from the bottom up, lighter toward the top. The kit's own stream is drawn exactly as before (the leaves use a stream of their own), the far level is unchanged (its recorded checksum still passes), and the count is about the dabs' (the near budget of 4,000 held only after I cut the leaves from four or five a spot). `v2bDetails.test.ts` looked for ivy by its dab size; that line now checks the hedge's dabs and that no ivy dabs are laid.
- **Not seen**: the fixture has no aged home in the frames I shot, so I have not looked at the new ivy in the game. It is tested for budget, stream and far level only. The blooms are seen in `p6f-after-summer-street-5-11.jpg` (the beds at the right) and `p6f-after-summer-ground-level-3-11.jpg` (photo mode, 3 tiles, level with the grass); from 5 tiles they read as small petal stars, not gems, though they are still few pixels across.

**Numbers** (Medium, 1366 x 768, the lawn's camera, software renderer; the clock stopped):

| Camera | Moving: draws, triangles | At rest: draws, triangles | Meadow layer moving, at rest | Near ground |
|---|---|---|---|---|
| Opening | | 224, 1.50 M | 8,400 (as before) | 0 |
| 12 tiles | 123, 0.79 M | 187, 1.11 M | 277,000, 213,000 | 498, 150 |
| 8 tiles | 144, 0.82 M | 211, 1.14 M | 274,000, 213,000 | 511, 256 |
| 5 tiles | 142, 0.70 M | 207, 0.93 M | 258,000, 203,000 | 418, 236 |

Before and after at rest from the shot logs, the same cameras: lawn at 5 tiles 207 draws and 0.89 M to 214 and 1.05 M; meadow at 5 tiles 180 and 0.68 M to 188 and 0.83 M; verge at 5 tiles 174 and 0.69 M to 182 and 0.88 M; the high street at 5 tiles 206 and 0.93 M to 212 and 1.09 M. So 6 to 8 draws and 150,000 to 190,000 triangles at street level, where the frame now sits near 1 M of the 3 M (P6C's street detail trims the rest). Low: no meadow and no near ground at the opening camera or at 12, 8 and 5 tiles, moving or at rest. At rest the frame reads `sample` then `still` (the picture developing, nothing moving).

**Checks**: typecheck and lint pass and the art tests pass (726); the full unit run and the build were cut off by the account limit and are rerun in round three below.

**Still not done**: the nearest grass swaying at rest; near levels for ferns, reeds and the forest floor; a look at the ivy, moss, dandelion and the reshaped molehill in a clean close shot.

**Edits outside my paths, added this round**: `packages/art/src/geometry.ts` (the bloom, and the three lines in `blob` that call it), `packages/art/src/kits/details.ts` (`ivyNear`), `packages/art/src/v2bDetails.test.ts` (the ivy detection).

## Round three (2026-12-06, after the account limit's stop)

Nothing was lost in the stop: round two was uncommitted on disk and is now pushed. Merged the integration branch again (`85b13fba`; the same one-paragraph conflict in `17-presentation.md`, the newer paragraph of each side kept).

**The flowers, through one shared helper** (`packages/art/src/kits/parts.ts`)
- `bloomHead` is the one bloom: five petals falling from a raised middle round an eye (`ShapeBuilder.bloom`). Every kit that sets a small plain blob on the flowers' surface gets it at its near level with no edit and no change to its random stream or triangle count (the planter and flower bed, the border, the window boxes, P5F's flower pot, and the garden, greens, cozy and fine decor kits).
- Left alone, as asked: the festival's garlands and stalls and the moments' arch keep their plain beads (`PLAIN_BLOB`, four sites); the residents' posies use another builder and were never touched; the fruit trees' beads are P5B's.
- `leafSpray`: folded leaves arching out over a mound's rim, near level only, placed by the mound's own position. On the planter (seven leaves), P5F's flower pot and the homes' doorstep pots (three each). The smooth dome stays underneath as the plant's body, so no kit's random stream moved.
- Near only, not every distance: the shop's near level sits at its 4,000 triangle budget, and three leaves a pot is what fitted (five put it at 4,004).
- An earlier commit of this round (`P6F round three: a shared bloom head...`) went out with one art test failing by two triangles (the shop's near budget); the next commit fixes it. The art tests pass now (726).

**More presence at the feet** (the master's note on the lawn and verge at 5 tiles): a mown lawn's fine blades are a little taller with lighter tips and darker feet in soft patches of tone; short rough grass stands a fifth taller close to with darker roots; more daisies in the lawn's patches; the verge's grit is half again as large. Note that the sheet the master judged was round one's: round two had already given the lawn its pile.

**Shots** (Medium, the play camera, 5 tiles; before is the integration branch `85b13fba`, which already carries round one's grass):
- The master's `home` spot at 11:00 and 18:30: `screenshots/p6f-r3-before-home-5-11.jpg`, `p6f-r3-after-home-5-11.jpg`, `p6f-r3-before-home-5-18.5.jpg`, `p6f-r3-after-home-5-18.5.jpg`. In the after, the pots down the lane are leafy with petal heads.
- The lawn and the verge: `p6f-r3-before-lawn-5-11.jpg`, `p6f-r3-after-lawn-5-11.jpg`, `p6f-r3-before-verge-5-11.jpg`, `p6f-r3-after-verge-5-11.jpg`. I looked at the home pair only; the lawn and verge afters of this round are not checked by eye.

**Numbers** (software renderer, 1366 x 768)
- Medium at 5 tiles, at rest, before to after: home 192 draws and 786,892 triangles to 192 and 786,882; lawn 217 and 883,989 to 217 and 890,891; verge 195 and 860,974 to 195 and 864,610. So round three is free at this distance.
- Medium at the opening camera: 224 draws, 1.50 M triangles, the meadow layer 8,400 and the near ground 0, as before P6F (measured in round two; round three changed no layer's far behavior).
- Low at the opening camera: 85 draws, 408,190 triangles, no meadow, no near ground (round two's measure; Low builds neither).

**Checks**: typecheck and lint pass; the art tests pass (726). The full unit run and the build were started after the last change; their result is in the line below.

**Round three, the fix after the master's merge**: `leafSpray` took the doorstep pots' near bounds past their old footprint (a tip reached 1.65 radii), so the dressing layer, which fits a piece by its near bounds, placed no `home-pots` on a squeezed plot. Fixed in the art: `leafSpray` has a `reach` parameter, and the homes' doorstep pots and P5F's flower pot pass 1, which keeps every leaf inside the mound's own radius; the player's planter (an obstacle by its footprint, not fitted by bounds) keeps the wider spray. `npx vitest run apps/client packages/art`: 233 files, 2,434 tests pass (the dressing test among them); the build passes; typecheck and lint passed before this change and the changed files are formatted. The home spot's shots predate this fix: the lane's pots in them are P5F's and now carry slightly shorter leaves.
