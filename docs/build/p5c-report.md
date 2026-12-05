# P5C report (volume on flat ground)

Reports to the master, newest last.

## 1. Direction check (2026-12-04)

Sent by message; the master approved it. Wheat as blades and ears and garden beds that grow by season: `docs/build/screenshots/p5c-proto-*`.

## 2. Done (2026-12-05)

Branch `cycle/p5c-ground`, pushed. The working tree survived the usage stop; nothing was rebuilt. The full account is the As built section of `docs/build/cycle-p5c-ground.md`.

**The rule I worked to**: an addition must read as the ground itself, in the ground's own colors, never as props set on it.

**Kept**

- Wheat as blades and nodding ears on the painted ridges, bent by the one wind; the ground paint closes over a ripe field's furrows; stubble and the odd stook from autumn to the plough. After the master's tone note the ripe crop is warmed from lemon to straw gold, with a value spread among the ears (most pale, some deeper), so it sits beside the thatch.
- Garden beds grow by the season: beans on pole wigwams, cabbages, squash, pumpkins in autumn, bare poles in the snow.
- A farmstead's market rows are runs of leafy mounds (the red and green slabs read as paint; a first try with small faceted heads read as argyle and was redone).
- The verge: the meadow carpet now runs to a path's or lane's trodden edge, shorter beside it. Paths lay in a bald strip a tile and a half wide. No new geometry or draw.
- The river's edge: shingle in stretches on earth banks, reeds in clumps at the waterline on about a third of a reach; the rest stays bare.
- No ferns on mown lawns.

**Tried and cut**: tufts along paths (a dotted line of bright stars) and a skirt of tufts at the foot of walls (props, not ground).

**Left alone on purpose**: autumn leaves and winter snow, which P3C and C5E already gather in the sheltered places as paint. Winter gains its body from what now stands through the snow.

**Numbers** (grown village, summer, a full moving frame, before is `15f45726`)

| Preset | Camera | Draws before, after | Triangles before, after |
|---|---|---|---|
| Low | opening | 80, 80 | 0.382 M, 0.375 M |
| Low | village | 75, 75 | 0.425 M, 0.418 M |
| Medium | opening | 130, 130 | 0.762 M, 0.782 M |
| Medium | village | 127, 127 | 0.775 M, 0.794 M |
| Medium | street | 98, 101 | 0.459 M, 0.473 M |
| High | village | 125, 128 | 1.951 M, 1.989 M |

At rest over the field the view settles to `idle` and the fields layer adds no static change after its first build.

**Checks**: typecheck, lint and the build pass; unit tests 494 files, 4566 passed (run before the last color and sway tweak; the fields, art and render tests were rerun after it). End to end, run alone on their own ports: `c5e-seasons`, `c5f-seasons`, `determinism`, `hamlet` pass, `c5x-year` skips itself. `v4a-refine` passes two of three: "folds lamps lighting at rest into the developed picture without ever restarting it" fails with a `view` change, and **it fails the same way on the base commit `15f45726`** in a clean checkout, so it is not from this track. Worth the master's look.

**The wind**: after P5D's note the wheat leans by `qGust * 0.1` with no offset, so it stands straight in a lull and on a still day. I have not seen P5D's new body run against it; check the sway at merge.

**Shots**: `p5c-before-*`, `p5c-after-*` (garden, field, path, wall, bank, village; close and mid; summer, autumn, winter; 11:00 and 18:00, 22:00 in summer; a few High and Low, after only) and the sheet `p5c-before-after.jpg`. The summer field afters show the final straw gold; the autumn, winter, High and Low field shots were taken before that last color change (the ripe band there is a shade more lemon than the code now draws).

**Edits outside my paths**: `packages/art/src/kits/workplaces.ts` (the vegetable plot's crops); `apps/client/src/render/kitGeometry.ts` (the bed's growth by season, `vegetable-plot` seasonal); `apps/client/src/render/layers/buildings.ts` (one line: the draw season follows `env.shown`); `apps/client/src/render/layers/meadow.ts` and its test (P5D's file: `keepsTile`, the verge constants and `vergeAmount`, one block in `qBlade` after the `blocked` test, and `* verge` on the edge fade line; none of the sway lines); `packages/art/src/kits/index.ts`, `packages/art/src/index.ts` (registry and export); `apps/client/e2e/p5c-shots.mjs`.

**A trap for other render tracks**: a shader that fails to compile only logs to the console, and the layer vanishes with its triangles still counted. I named a GLSL variable `half` (reserved) and the whole meadow disappeared without an error in my shots. `p5c-shots.mjs` now prints console errors; the other shot scripts do not.
