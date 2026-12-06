# P6B reports (the land around the village)

## 1. Direction check (2026-12-06)

**What it is**: an old field system laid over the open land, look only, from a seeded patchwork (`render/patchwork.ts`): holdings with wandering boundaries, most cut again by one straight line or two parallel ones, so the lines meet in T junctions and close into loops (nothing ends in the middle of a meadow; only the forest, the water and the village interrupt). On the lines stand P5B's hedgerow (a little taller, the odd hawthorn standing up out of it) and, in stone districts, a new dry-stone wall; each line has one gateway (a field gate or a gap). The long grass now stands in hay fields (three fields in ten) where it stood in noise blobs, and each field is a shade lighter or darker (brightness only: the soil's richness keeps the hue). A band stays open round every building (6 tiles), road (3) and the start (6).

**Shots** (`docs/build/screenshots/`, summer, 11:00, Medium; befores from the integration branch; the `p6b-check-*` files were replaced by the `p6b-after-*` set of report 2):

- Opening camera: `p6b-before-summer-open-11.jpg`, `p6b-check-summer-open-11.jpg`
- The valley from 120 tiles: `p6b-before-summer-wide-11.jpg`, `p6b-check-summer-wide-11.jpg`
- The land from 40 tiles, a hedge and a wall close: `p6b-check-summer-land-11.jpg`, `-hedge-11.jpg`, `-wall-11.jpg`
- A fresh hamlet: `p6b-before-hamlet-open-11.jpg`, `p6b-check-hamlet-open-11.jpg`, `p6b-check-hamlet-wide-11.jpg`

**Numbers so far** (opening camera, grown village, 1366 x 768): Low 85 draws and 0.428 M triangles before, 88 and 0.448 M after (+4.7%). Medium 205 draws before, 222 after; triangles to be measured like for like at the end.

**Cut already**: a first patchwork of plain cells read as a honeycomb; walls on the bare rock of the rim (they enclosed nothing); per-field hues (they would have lied about the soil).

**Next, unless told otherwise**: tests (placement, the same on both seats, gives way), winter and golden hour shots, the like for like numbers, docs. I do not plan tracks (a painted track reads as a road the players did not build) or haystacks (P5C's stooks already carry late summer); say so if you want either.

## 2. Done (2026-12-06)

**Branch** `cycle/p6b-countryside`, pushed. **Sheet**: `docs/build/screenshots/p6b-sheet.jpg` (ten before and after pairs, the same cameras; singles as `p6b-before-*` and `p6b-after-*`).

**Your notes, taken**:

1. Far walls: one pale prism with a light top, no shadow (the shadow was the black line). Near, the dark lower lift seats the wall.
2. Hedges: lighter greens, the height wanders along a run (0.95 to 1.7 of the garden hedge), the odd gap, a hawthorn in one piece in fourteen and a big old thorn in one in twenty-two.
3. Junctions: T junctions from the straight cuts, three lines at most at the old corners (the stars by the forest were the first patchwork).
4. Field tones: shades up to 10% each way, hay fields warm and long through the paint, one pasture in six mown in faint stripes. Hue left to the soil.
5. Fewer lines: a quarter of the holdings uncut, two parallel cuts rarer.

**Not taken, with reasons**: small closes near the village and larger fields farther out (the patchwork is a pure function of the tile so both seats and every chunk agree, and the village moves; the open band does the job near houses); an oak or ash in the hedge (a look-only tree no forester can fell; the old thorn stands in). Say if you want either anyway.

**Numbers** (opening camera, grown village, summer, 1366 x 768): Low 85 draws and 0.428 M triangles before, 84 to 88 and 0.449 M after (+4.9%; the layer is 22.8 k). Medium 205 draws and 1.521 M before, 219 and 1.648 M after (the after frame was caught while sampling, so not like for like; the layer is 44.3 k, 2.9%). Static layer: views settle to `still` and `idle` as before. The Low and layer figures were measured before the last tweaks (old thorns added, fewer cuts); the Medium layer figure is from the final shots.

**Checks**: typecheck, lint, the art and render unit tests (119 files) and the build pass. The full unit suite last ran before the final tweaks with one failure (the wall was 162 triangles against the nature kits' 160; now 156, and that test passes). **Not run**: the end-to-end suite and the bench (lean on tokens; no sim or UI change here).

**Edits outside my paths**: one registry line each in `render/layers/index.ts` and `packages/art/src/kits/index.ts`; `render/ground.ts` (`meadowAmount` reads the hay fields, a field's shade in `tile()`). `meadow.ts` untouched.

**Honest notes**: a hedge still ends short of a river bank or the open band (it is not allowed there), which reads as a hedge stopping at the water meadow; in winter the hedges are P5B's bare stems, a sketchy brown line; the mown stripes are faint enough that I could not pick them out in these shots.

## 3. Round three (2026-12-06)

Same cameras, the `p6b-after-*` singles and `p6b-sheet.jpg` reshot.

1. **No four-way crossings**: the X by the forest was four old holdings meeting at almost one point. One of the four boundaries now stops a gateway short of such a meeting (`-land-11`, `-hedge-11`), and a straight cut is not made at all where its end would land on an old corner or meet a neighbor's cut head on.
2. **Far walls**: walls and gates fade out by 105 tiles on Medium (none in `-wide-11` now); close up they are unchanged. Also, for hedges and walls alike, a run cut at both ends by the open band or by anything built no longer stands. **Not fully solved**: in `-hamlet-open-11` three pale wall strokes still show near the frame's edges. They pass the rule (one end reaches a meeting), but the rest of their enclosure is off frame or inside the start's open band. Removing them needs a real connectivity test of the network, which I did not build.
3. **Winter hedges**: a field hedge never thins below a quarter, so it keeps a dark evergreen body with snow on top (`p6b-after-winter-hedge-11.jpg`, `-winter-land-11`); the old thorns still go bare above it.

**Numbers** (opening camera, grown village): Low 88 draws, 0.446 M triangles (+4.3% on the base; the layer 18.7 k). Medium 214 to 220 draws against 205; the layer 33.1 k triangles (2.2%).

**Checks**: typecheck, lint, the art and render unit tests and the build pass. Not run: the end-to-end suite, the bench, and the full unit suite since the kit budget fix.

**New cost to know**: because a run can lose its anchor a whole line away, a building, road or tree change now marks countryside chunks up to 40 tiles round it for rebuild (four chunks a frame, nearest first). It is a static layer, so this is a few frames of rebuild after a build, not a steady cost; I did not measure it on a slow machine.

## 4. Merged with the integration branch (2026-12-06)

`origin/claude/quirky-ramanujan-j4u3ow` (at `4b69c958`) is merged into this branch with no conflicts; nothing under audio touched. Typecheck and my four test files pass on the merge; lint, the build and the wider suites were not rerun on it. I looked at the hedge again with the Lambert crown material, summer and winter, at the hedge camera (the closer camera of P6C now sits lower): it holds, matte like the trees, and the winter hedge keeps its snowy body. The committed `p6b-after-*` shots and the sheet are from before the merge (the Standard crown material, the old camera); I did not reshoot the set.
