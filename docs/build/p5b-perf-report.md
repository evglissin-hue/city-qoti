# P5B performance round (2026-12-06)

On `cycle/p5b-trees`, fast-forwarded to the integrated head `1ca49ee8` and continued there. The master asked for a new branch `cycle/p5b-perf`; this session may push only `cycle/p5b-trees`, so the work is here, as commits on top of that head.

## What I found

The baked mask was not the cost. With the atlas in (one fetch, no loop) the trees layer went from 449 to 418 ms at the village view. Collapsing cards that face away from the eye and drawing each crown top-down (for the depth test) changed nothing either. What the software renderer pays for is every card's whole quad, cut or not, times the fragment's own cost: a far oak's cards covered about five times its crown's area on screen, a near one's about eleven. So the round became: fewer and tighter quads where they do not show, and a cheaper fragment.

## What changed

1. **The mask is baked** (`packages/art/src/leafCard.ts`): `leafSpray` is the old GLSL in JS, `leafMaskData` fills a 1024 x 256 RGBA atlas (16 sprays a kind across, the three kinds down; R the outline distance, G the stand-clear value), `leafMaskAtlas` is the one mipmapped texture every material shares. `qLeafMask` is one fetch; a card picks a spray by its id and may mirror it (32 looks a kind). The far lump is an off-center round from the id with no trig, and a card of a few pixels still skips the fetch. Used by the crown material, the crown depth material and the kit card fragment.
2. **Crowns are Lambert**, not standard. Leaves were all but matte (roughness 0.92), there is no environment map, and the wrap light and rim glow patch the Lambert light the same way. The biggest single gain.
3. **Fewer far cards**: oak 5 then 4 a clump (was 7) at 0.6 of the clump (was 0.66), birch 4 (was 6) at 0.72 (was 0.8), with the cores grown to carry the mass and no cards under a far pad (the camera looks down on it). Far oak 76 to 62 triangles.
4. **Near crowns shed cards with distance**, in the vertex shader: each card has a rank (its hash); from 15 to 42 tiles the share kept falls to 0.36, cards shrinking away over a short band and the rest growing by up to 0.19; far crowns do the same from 42 to 90 tiles (to a half). No new geometry level, no pop. The kit cards (fruit and orchard trees) follow the same rule.
5. **Quads cut close to the spray**: 0.92 of the card near, 0.8 far (the corners were always empty).
6. Kept although they measured as nothing here, since they cost nothing and should help a GPU with an early depth test: away-facing cards keep no area; a crown's cards are drawn top-down, its cores last.
7. **Fruit trees** (the master's two additions): 11 cards a mean lobe (was 14), slightly larger, none low under the lobes; no white blossom beads (the cards carry the blossom); fruit is five rounder beads (was eight gems), a touch smaller and tucked into the leaves.

## Numbers

`layer-cost.mjs`, Medium, 1440 x 900, software renderer (ratios only), ms median. "Main" is the master's figure; "P5" and "now" are measured in this container (my P5 baseline matched the master's: trees 449, decor 104).

| Scene | Layer | Main | P5 | Now | Now / main |
|---|---|---|---|---|---|
| village (70) | trees | 123 | 449 | 171 to 177 | 1.4 |
| village | decor | 45 | 104 | 62 to 86 | 1.4 to 1.9 |
| village | nature | 15 | 40 | 30 to 41 | 2 to 2.7 |
| village | whole frame | 1143 | 1710 | 1223 to 1366 | 1.07 to 1.2 |
| street (12) | decor | 57 | 134 | 109 | 1.9 |
| street | trees | 18 | 31 | 25 | 1.4 |
| street | nature | 7 | 10 | 12 | |
| street | whole frame | 1455 | 1587 | 1500 to 1547 | 1.03 to 1.06 |

Runs vary by about 10% (the ranges are what I saw over three to five runs). Triangles: trees 424 k to 386 k at the village view (main 391 k).

`v4-perf.mjs` (`QOTI_PRESETS=low,medium QOTI_HOLD=1 QOTI_FIXEDRES=1`, 6 s parts), now:

| Scene | Preset | Moving frame ms (avg / p95) | Moving draws, triangles | Still frame ms |
|---|---|---|---|---|
| village | low | 577 / 667 | 116, 0.41 M | n/a |
| village | medium | 1454 / 1833 | 190, 0.97 M | 1533 |
| far120 | low | 731 / 883 | 80, 0.50 M | n/a |
| far120 | medium | 1425 / 1667 | 148, 0.93 M | 1567 |

I did not run `v4-perf.mjs` on main or on the P5 head here, so I cannot state the percentage against main: compare with your own table.

## Against the targets, plainly

- Trees at the village view: 1.4 times main's, not the 1.3 asked for. Down from 3.65.
- Decor: about 1.4 times main at the village view on the better runs; **1.9 times at the street**, where the fruit trees stand right at the camera and no distance rule can help. Still the part to watch.
- Nature: about twice main's, but its triangles are 73 k against main's 40 k and only part of that is mine (bushes and hedgerows); the rest is other tracks' ground cover. I did not separate the two.
- Whole frame: within about 7 to 20% of main at the village view, 3 to 6% at the street.

What would close the rest, in the order I would try it: take the sun's shadow for a card once in the vertex shader (a card already takes it whole, so the five filtered taps per fragment are wasted on cards); a simpler crown for the decor fruit trees right at the street (fewer, larger cards); six-sided cards.

## The look

Same cameras, before (the P5 head) and after: `docs/build/screenshots/p5b-perf-sheet-day.jpg` (opening, village, edge, canopy by day) and `p5b-perf-sheet-light-seasons.jpg` (golden hour, night, autumn, winter bare), from `p5b-perf-before-*` and `p5b-perf-after-*`; `p5b-perf-after-gallery-fruit-close.jpg` for the fruit and blossom. I see no difference at the opening and village cameras, and a slightly sparser, slightly brighter crown at the edge. Two caveats: the `canopy` after shots were retaken alone after the fruit change, and that camera's turn and zoom carry over from the shot before it, so those three do not frame the same view as their befores (compare canopy by content, not by pixel); and the master's 5-tile cherry shot needs P6C's lower camera, which this head does not have (the rig clamps near 11), so the fruit close-up is the gallery's.

## Checks

See the end of this file.

## Outside my paths

`packages/art/src/leafCard.ts` and its test (mine from round two), `packages/art/src/materials.ts` (one uniform line in `patchKitShader`), `packages/art/src/index.ts` (the export line), `packages/art/src/kits/decor.ts` (the bead loop in `fruitTree`).
