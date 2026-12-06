# P5B report (newest last)

## Round one, done (2026-12-04)

See the As built section of `cycle-p5b-trees.md`: clump foliage of leaf cards on oak, birch and pine, near and far; bushes and hedgerows in the same cards; shingled leaves on fruit and orchard trees; the forest floor layer; tests, docs, shots and sheets.

## Round two (2026-12-05), the master's two sets of notes taken together

**What changed**

1. **Fruit and orchard trees have the forest's leaf cards.** The kit material learned cards without a new attribute: a card corner and its half width live in the vertex's `surface` byte (ids 32 to 95, past every real surface; `packages/art/src/leafCard.ts`). I did not add a surface id to the table as suggested: ids index the pattern array and the room layers follow them, so a 25th id would have moved every shader index after it. `patchKitShader` reads a card vertex as a leaf, spreads it in view space and cuts it with the same mask the crown material uses; the patch is five small insertions in the kit shader's assembly and one term in the sway, nothing in the resident material. `ShapeBuilder.kitCard` writes a card; a build's bounds grow by its widest card. `softCrownInto({ cards: true })` gives `fruitTree` and `orchardTree` cores under cards, with their beads of fruit and blossom as before. Proof it is additive: `leafCard.test.ts` (the byte round trips and no real surface decodes as a card; the shader's decode, spread and cut are each gated on the card range or flag; over every kit only fruit trees and orchards carry cards). In the shadow pass cards have no area, so a fruit tree's shadow is its cores' (no depth material needed, no cost).
   Budgets: none raised. The orchard lot's own limit (4000 triangles at level 3) held by trimming the light version to 7 cards a mean lobe.
2. **Big shapes first.** Value is grouped by pad: each pad has a level from its height in the crown (plus a step of its own), its top is clearly lighter and warmer than its sides and belly, and the per-card jitter is a third of what it was. A crown now reads as lit clumps, then leaves.
3. **Leaves** are about 0.7 of the first size, sixteen to a spray, with a softer inner contrast; birch leaves shorter and rounder.
4. **Palette**: the sunlit side is lifted and warmed (the first round's crowns pulled the village toward dark green); golden hour and night are as they were.
5. **Crowns part in dense forest**: a crown's skirt is deeper and cooler low down (by height in the tree, in the crown material; trees only, not bushes, hedges or the floor).
6. **Pines**: boughs on each skirt's edge vary in length (0.65 to 1.45), and about three in ten have sunlit tips.
7. **Wind**: updated to P5D's new `qGust` (0 on a still day, up to `uWindGust` on a crest): the lean is `qGust` alone, the crown's own rocking and the cards' flutter scale with `uWindGust`, and leaves lighten about 10% on a crest, as the meadow's blades do. Checked against the body on `cycle/p5d-sky`; on this branch's older body the lean reads slightly stronger.
8. **Cheaper far cards**: a card of a few pixels (most of what Low and the opening camera draw) now returns the lump outline at once, without the sixteen-leaf loop. I kept the alpha test: opaque far cards would be squares at the crown's edge.
9. **Forest floor**: litter colors moved toward the lawn's dark green, so summer is nearly silent and autumn still turns gold.

**The Low shadow passes after a camera jump**: what I measured is that after a jump from the opening camera to the forest edge, draws sit near 178 (the frame plus a shadow pass) for 12 to 18 s and then settle to 115 to 119; on the base they had settled by 12 s. A jump straight to the edge on a fresh page shows 120 draws from the first sample. What I believe but did not prove: the scatter fields (trees, nature) refill as the view changes, each refill of a caster layer marks the casters changed, and on Low (no still frame) each settled change re-renders the shadow map; the number of refills is the same as before and they take longer in wall time because software frames are slower with alpha-tested cards. The forest floor is `shadowless` and adds none. Worth a look on real hardware in your perf pass.

**Numbers** (1366 x 768, grown village, summer, last frame, draws / triangles; before, then now)

| Camera | Preset | Before | Round two |
|---|---|---|---|
| Opening (60 tiles) | Medium | 207 / 1.62 M | 209 / 1.53 M |
| Village (30) | Medium | 176 / 1.35 M | 181 / 1.41 M |
| Forest edge (11) | Medium | 166 / 1.33 M | 169 / 1.40 M |
| Opening | High | 188 / 3.53 M | 190 / 4.21 M |
| Opening | Low | 104 / 0.52 M | trees layer 323 k (was 306 k, +5.5%); see below |

The last-frame figure is noisy on Low: this run's shots caught a shadow pass in both Low frames (152 / 0.96 M at the opening, 178 / 0.97 M at the edge), where round one's runs with the same tree geometry read 104 / 0.55 M and, settled, 118 / 0.57 M. The trees layer's own count is the steady measure: +5.5% at the Low opening camera. Kit triangles are unchanged from round one for the forest (oak 584 / 76, birch 546 / 82, pine 380 / 66). I did not rerun `v4-perf.mjs` after round two (round one: village at 70 tiles moving, Low 100 draws / 0.43 M, Medium 164 / 0.99 M); round two changes colors, the mask and the fruit trees, not the forest's triangle counts.

**Checks**: see the end of this file.

**Shots**: `p5b-after-*` and the three sheets are regenerated for round two; new `p5b-after-gallery-orchard-hedge-{close,mid}.jpg` (apple, cherry, hedgerow and bush in four seasons). In the game the orchard and a bush are in every `canopy` and `edge` shot (lower right).

**Checks (round two, at the pushed head)**: typecheck clean, full lint clean, unit tests 4558 pass (3 skipped), build passes, `c5e-seasons` and `c5f-seasons` end to end 6 pass (including the resting idle-frame specs). Not run: bench, the playability audit, the full end-to-end suite, `v4-perf.mjs` after round two.

**Still imperfect, in my own eye**: the cherry's summer leaf is a pale sage beside the forest's greens (its own palette in `decor.ts`, lifted for the kit material's flatter light); pines are better but still the plainest of the three; the forest floor is deliberately almost silent in summer. Stopping here as asked.

## The blossom's shade, warmed (2026-12-06, pushed as `e7eab25f`)

Nothing was lost to the usage limit: the work was finished and pushed before this note. The shade side of a blossom crown is a deeper rose instead of grey-mauve (the cherry's deep color taken 75% toward `0xb0466e`; the orchard's blossom cards the same way below the middle of the light), the lit side is unchanged, and the cores stay dark. Before and after at the spring 9:00 street cameras: `docs/build/screenshots/p5b-street-after-spring-morning-street.jpg` and `p5b-street-rose-spring-morning-street.jpg` (sheet: `p5b-street-rose-sheet.jpg`). Checks: root typecheck clean, full lint clean, the art and client render unit tests pass (1359). Details and the earlier rounds of the day are in `p5b-perf-report.md`.

## The blossom's cores, lifted and broken up (2026-12-06)

On the master's note about `e7eab25f` (smooth dark plum balls inside the crowns): a kit crown's cores now go 60% (was 78%) toward a dark that keeps the crown's own hue (the crown's deep color taken 62% toward a warm near-black: a rose-brown under blossom, a green-black under leaves), and their outline is broken (0.6 of the lobe, was 0.7; lumpiness 0.34, was 0.24). The cards are untouched. Before and after at the same street camera, spring 9:00: `docs/build/screenshots/p5b-street-rose-spring-morning-street2.jpg` and `p5b-street-cores-spring-morning-street2.jpg` (side by side in `p5b-street-cores-sheet.jpg`). What I see: the maroon balls are gone; where a gap between sprays is wide a core still shows as a small rose-brown lump, lighter and smaller than before. Checks: root typecheck clean, full lint clean, the art unit tests pass (726).
