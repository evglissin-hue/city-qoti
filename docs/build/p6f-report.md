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
