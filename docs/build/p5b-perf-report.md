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

**Checks at `37e76c73`** (the head the master merged): full lint clean; unit tests 4681 pass (3 skipped); build passes; `c5e-seasons` and `c5f-seasons` end to end 6 pass. **Typecheck failed there**: `leafCard.test.ts` used `Buffer`, and the art package has no node types (two TS2591 errors). Fixed in the next commit (`P5B: the atlas test without Buffer`); take that commit with the merge.

## Short round after the merge (2026-12-06)

1. **Golden hour's depth is back.** The cause was not the wrap: the standard material gives a share of the sky's light to its specular term and Lambert hands all of it to the leaves, which lifted every shade side. The crown material now scales its sky light by 0.84 (`QOTI_CROWN_SKY`) and the wrap is eased from 0.32 to 0.26. The same crop of the edge shot (crowns, lower left), luminance at the 10th / 50th / 90th percentile:

   | Hour | P5 head | After the perf round | Now |
   |---|---|---|---|
   | Day | 20 / 56 / 117 | 22 / 61 / 120 | 21 / 58 / 117 |
   | Golden | 21 / 46 / 82 | 23 / 50 / 92 | 20 / 45 / 85 |
   | Night | 5 / 22 / 48 | 6 / 24 / 48 | 6 / 24 / 48 |

   Sheet: `docs/build/screenshots/p5b-perf2-sheet.jpg` (three columns: the P5 head, after the perf round, now; edge by day, golden hour and night, and the village at golden hour), from `p5b-perf2-after-summer-{day,golden,night}-{open,village,edge}.jpg`. I ruled out the away-facing cull first (switching it off changed nothing in the picture).
2. **The shadow per card in the vertex shader: tried, not kept.** First an upper bound: with shadow receiving switched off for the whole trees layer (cards, cores and trunks) the layer went from 172 to 145 ms, so 16% is the most any shadow trick could save. Then the real thing (the same five filtered taps, turned by the card's id, read once per corner after `shadowmap_vertex`, and an early return for cards in the fragment's filter): 179 ms against 172 to 185 without it. No saving: six corners a card times five taps cost what the fragment taps had. Removed; a comment in `treeMaterial.ts` records it.
3. Decor fruit trees at the street: left as they are, as asked.

**Numbers now** (`layer-cost.mjs village`, three runs): trees 175 to 185 ms, decor 64 to 65, nature 30 to 41, whole frame 1225 to 1264 (main 1143). One run while the machine was busy read trees 243 and decor 100; I repeated it twice and it did not recur.

**Checks for this round**: typecheck clean, full lint clean, the art and client render unit tests pass (1318). Not rerun: the build, the season end-to-end specs, `v4-perf.mjs`.

## After merging the integration branch at `4b69c958` (2026-12-06)

The master's 01:27 note asked again for the short round; it is the section above (pushed as `d46a7e7d` before that note arrived): golden hour's depth restored, the vertex shadow tried and dropped. On top of it the integration branch is merged in (P6B's countryside; the atlas test as the integration branch has it), and I shot the merged head at the same cameras: `docs/build/screenshots/p5b-perf3-sheet.jpg` (the opening camera and the edge by day, golden hour and night; from `p5b-perf3-after-*`). The countryside's hedges and thorns draw with the crown material and take the same sky share and wrap; in the opening shots they sit in the same family as the wood's edge by day, hold their shade at golden hour and are quiet at night. The edge camera is lower on this head (another track's change), so those frames do not line up with the earlier sheets; the crowns' depth at golden hour holds there too. I did not take a dedicated close-up of a field hedge.

**Checks on the merged head**: root `npm run typecheck` clean, full lint clean, the art and client render unit tests pass. Not rerun: the build, the season end-to-end specs, the layer costs (the merge adds the countryside layer, so the earlier figures are for the head before it).

## Blossom up close (2026-12-06, after P6C's street camera merged)

3. **No beads on a tree in blossom.** The cherry's cards were already blossom colored, so its beads are simply gone. The orchard's apple trees had green cards with pink and white beads as the blossom: now 40% of their cards are blossom (pink or white, lighter toward the light; `SoftCrown.blossom`), and the beads are gone there too (their rolls are still drawn, so the rest of an orchard lot's rolls stay where they were). Apples and pears are as they were after the last round (five round fruit).
4. **The cores are shade, not pads.** A kit crown's cores took the crown's own ramp, so a blossom crown's were lilac and smooth between the cards. They now take the ramp's dark end mixed 45% toward the dark of boughs and leaf shadow (`CardCrown.coreRamp`), are twice as lumpy (`coreAmp` 0.24, was 0.12) and smaller (0.7 of the lobe, was 0.78). Near and far alike: the far level of these trees is one blob with no cores, so there was nothing cheaper to do near only. The forest's cores are unchanged (they were dark green already).

Shots at 5 tiles from the `home` spot, before and after, spring 9:00 and summer 18:30: `docs/build/screenshots/p5b-street-sheet.jpg`, from `p5b-street-{before,after}-{spring-morning,summer-golden}-{street,street2}.jpg` (`street`: the rig's own tilt; `street2`: tilted down 0.6). What I see: the lilac balloons are gone and a blossom crown has a dark inside under pale clusters; in summer the fruit trees' shade is a little deeper under the lit tops. The shade-side blossom cards read grey-mauve, which is their baked shade; say if you want it warmer.

**Numbers**: last-frame triangles at these cameras are level (spring `street` 563 k before, 559 k after: the beads are gone). I did not rerun the layer costs for this round; nothing here adds cards.

**Checks**: root `npm run typecheck` clean, full lint clean, the art and client render unit tests pass (1359; `orchardGreens.test.ts` now counts card surfaces as the crown's leaves). Not rerun: the build, the season end-to-end specs.

## The blossom's shade, warmed (2026-12-06)

The shade side of a blossom crown is a deeper rose now, not grey-mauve: the cherry's deep color is its base taken 75% toward a saturated rose (`0xb0466e`; it was 35% toward a brown-mauve), and the orchard's blossom cards go the same way below the middle of the light (up to 70%), lighter toward white above it. The lit side is as it was. The cores stay dark whatever the crown's color (78% toward the bough-and-leaf dark, was 45%; the first try let the rose into them and they read crimson). Sheet at the spring 9:00 street cameras, the last round beside this one: `docs/build/screenshots/p5b-street-rose-sheet.jpg` (from `p5b-street-rose-spring-morning-{street,street2}.jpg`). Some pale outer cards still read grey where they stand in another crown's shadow: that is the light, not their color.

**Checks**: root `npm run typecheck` clean, full lint clean, the art and client render unit tests pass. Not rerun: the build, the season end-to-end specs, the layer costs (colors only).
