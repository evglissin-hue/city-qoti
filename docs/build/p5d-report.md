# P5D report: sky and light, and the one wind

Reports to the master, newest last (the master reads the branch; no messages).

## 1. Direction check

Sheet: `screenshots/p5d-check-sheet.jpg`.

- **One wind.** The meadow sways on `qGust` now. A gust is a soft pale band about ten tiles deep, rolling downwind at 5 tiles a second and patchy across the wind. On the crest the blades press downwind and show their paler, faintly silver side. `qGust` is 0 in a lull and on a still day, and rises to `uWindGust` on a crest. The weather sets `env.windGust` (`windAt` in `render/wind.ts`): still on a clear dawn and in fog, a breeze by day, brisk under rain, a gale in a storm. `env.windDir` turns by the day, and the rain and snow blow with it. Shots: `p5d-gust-clear-meadow-12-f0..3` (`?debug&wind=0.6`, the sway clock stepped 1.5 s a frame).
- **Cloud shadows.** A patch of the lights chunk (`lighting.ts`, beside the moon's) takes a share of the sun's direct light only, under soft patches from one tiling cloud field (one texture read a fragment). They fall on everything lit: ground, grass, roofs and crowns. They show only under a broken sky ('cloudy' is the peak), none under a clear sky or a full overcast. They drift on the clock that stops at rest, and their strength steps on the light revision, which folds into the still frame.

## 2. Round two (after the master's review)

- **Bolder cloud shadows** (the master's note): larger patches (one field every 140 tiles), a clearer step from sun to shade, the shade a touch cool and the sunlit gaps a touch warm; up to 0.68 of the sun taken. `p5d-after-cloudy-open-12.jpg` against `p5d-before-cloudy-open-12.jpg`.

## 3. Done (round two complete)

Branch `cycle/p5d-sky`. All shots are 1366 x 768 at Medium unless named, before (the base, `6a3b05d2`) and after from the same cameras (`apps/client/e2e/p5d-shots.mjs`: each camera pins the pitch at its lowest, turns, raises and undoes its turn, so pairs match).

**Sheets** (before left, after right):

- `screenshots/p5d-sheet-open.jpg`: the opening camera at dawn (river mist in wisps against V3C's far haze), noon (no change on a clear day), a cloudy noon (the bolder cloud shadows) and Low.
- `screenshots/p5d-sheet-hours.jpg`: mid camera at dawn, the golden hour, a clear night (a cooler, stronger moon key on roofs and crowns) and an autumn evening at 21:00 (a thin mist).
- `screenshots/p5d-sheet-shafts.jpg`: the golden hour at four quarter turns; facing the sun (turn 1) the haze carries warm painted shafts.
- `screenshots/p5d-sheet-rainbow.jpg`: a rain day at 16:48 with the shower ended at 16:30 (`?debug&shower=16.5`): broken cloud and sun back, mist on the river, and the bow over the valley at turns 2 and 3. Before is the plain rain.
- The gust: `screenshots/p5d-gust-clear-meadow-12-f0..3.jpg` and `p5d-check-sheet.jpg`.

**Numbers** (`v4-perf.mjs village`, `QOTI_PRESETS=low,medium`, software renderer, so only draws and triangles mean much):

| Run | Preset | Moving draws, tris | Still frame draws | Settled idle frame ms | Rest frames moving / still / idle / sample |
|---|---|---|---|---|---|
| before | low | 100, 0.36 M | n/a | 750 | 9 / 0 / 0 / 0 |
| after | low | 96, 0.39 M | n/a | 34 | 192 / 0 / 0 / 0 |
| before | medium | 140, 0.74 M | 186 | 1438 | 0 / 4 / 0 / 0 |
| after | medium | 146, 0.79 M | 182 | 110 | 0 / 27 / 9 / 16 |

A first pair of runs (with tests and a build hogging the CPU) had before Medium reaching idle and after not; on the clean rerun above it is the other way round. Both settle; the window is software-rendering noise. The draws and triangles are within noise of the base. At the opening camera the shot runs read the same draws and triangles before and after: Low 78 draws, 350,628 triangles (moving); Medium 200 draws, 1,288,766 (still). Nothing new draws at rest: the cloud shadows and the wind move only on the clock that stops at rest, and the air's terms step with the light (folded, never restarted; `air.test.ts`).

**Checks**: typecheck, lint (ESLint and Prettier), unit tests (492 files, 4,560 passed) and the build pass. End to end, run alone with the dev servers stopped (`c5e-seasons`, `c5f-seasons`, `v4a-refine`, `v4c-tea-break`): 23 passed, 1 failed, the `v4a-refine` lamps fold test (`stillChanges` contains `view`). The same test fails the same way on the base worktree (`6a3b05d2`) in this container, as the brief expects; CI judges it. `v4c-tea-break` passed here.

**Tests added**: `wind.test.ts` (the gust's range, still day, crests and lulls, speed downwind, the weather's wind: still dawn, breeze, rain, storm, fog, the day's way), `air.test.ts` (the shower, the rainbow's conditions and rarity, cloud shadows only under a broken sky, mist and shafts by the hour, quantized steps, the light step folds and never restarts, the cloud field is the same on every laptop).

**Edits outside my paths**: `layers/sky.test.ts` (one expectation, the river's dawn mist moved to the air's mist); `env.ts` gains `rainfall` (additive); `ground.ts` untouched, but its albedo `qCloudShade` multiplies by 0 now (`env.clouds` = 0): dead code to drop at merge. P5C's verge lines in `meadow.ts` are untouched: my edits there are the sway, the gust's sheen on the blade colors, and removing the meadow's own albedo cloud shade. Docs: a `CHANGELOG.md` line, an As built bullet in `docs/spec/17-presentation.md` (Lighting and time of day) and an As built section in my brief. No layer or registry lines (everything rides the existing chunks and the sky dome). Nothing in audio.

**Notes for the master**: the pitch clamp (30 to 65 degrees down) keeps the sky out of most views, so the moon and the stars show mainly at far zooms; the rainbow is drawn in the air over the land for that reason. Debug pins: `?debug&wind=0.9`, `&shower=15`, and `window.__qotiEnv` under `?debug`.
