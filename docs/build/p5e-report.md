# P5E reports to the master

## Direction check (2026-12-05)

Branch `cycle/p5e-village-life`. Shots are 1366 x 768 on Medium from a preview build of the branch on the grown fixture, the doings' hour pinned with `__qoti.setHour` (the debug hook now steers the doings too) and the sim paused so the slots hold:

- `p5e-after-sweep-close.jpg`: a fox steps out of its door at dusk and sweeps the step (a broom on the right arm, work kind 3); its household's dog sits beside it.
- `p5e-after-chat-close.jpg`: two neighbors met halfway between their doors for a chat (talk and listen by turns); same camera as `p5e-before-1800-close.jpg`.
- `p5e-after-laundry-close.jpg`: a hedgehog pegging out a sheet on a short line (a shirt and socks already up) on a fine morning.
- `p5e-after-pipe-close.jpg`: the same fox with a pipe on the step after dark, the dog curled by the door.
- `p5e-after-games.jpg`: the doings showcase (real children of the valley stood idle in this Mirror only, each game forced in turn): tag (two run and swap, one cheers), a skipping rope turned by two, a ball passed round, a solo skip, hopscotch on a chalked grid.
- `p5e-after-mid.jpg`: the sweep at 20 tiles.
- `p5e-after-rain-umbrellas.jpg`: rain: about 60% under umbrellas (six colors, right hand up), the rest in hoods.

Before set (all at the sim's own hours, base build): `p5e-before-{rain,0800,1300,1800,2100}-{mid,close}`, `play-*`, `bench-close`, `winter-*`.

What is in: the provider (`render/doingPoses.ts`, priority 20, seeded by household, slot and tick; extras walk out of their own door and back in), doorstep sweep, laundry, tending pots, pipe, neighbors' chats; children's games (tag, ball, rope, solo skip, hopscotch; snowballs and a snowman in winter, the snowman standing till the day is out); bench readers and pipe smokers; umbrellas and hoods; dogs (four breeds, two coats, about a third of households) in a pets layer following `positionOf`. Unit tests for the provider, the dogs and the motions and props pass.

Next: after shots from the before cameras (the full `p5e-shots.mjs` run), a dog out walking, winter, the agents layer's cost and Low and Medium numbers, the props' look up close (the broom and pipe are small at 6 tiles).

Edits outside my paths: `render/poses.ts` (an optional `prop` on `StagedPose`, additive), `render/poseProviders.ts` and `layers/index.ts` (one line each), `render/renderer.ts` (one line: the pets layer gets the agents layer), `app/debug.ts` (`setHour` also pins the doings' hour; `doings`, `doingsShowcase`, `p5eSpots`), `CHANGELOG.md`, `docs/spec/17-presentation.md`.

## Done (2026-12-05)

Branch `cycle/p5e-village-life`, pushed. Everything from the direction check, plus:

- After shots from the before cameras (`p5e-after-{rain,0800,1300,1800,2100}-{mid,close}`, `play-*`, `bench-close`, `winter-*`, the sim's own hours, preview build of the branch) and the sheet `p5e-sheet.jpg`. At 18:00 close the same street now has three folk at their doors (a fox at the pots, one on the center step, a rabbit by the right house) where the before had one walker. The `play-*` and `bench-close` cameras are weak in both sets (the sim had no children out at that spot, the bench is behind a roof); the games are shown by `p5e-after-games.jpg` instead.
- Dogs drawn out to 30 tiles only, so the opening camera is unchanged.

Numbers (headless SwiftShader in the session container, grown fixture, base = `claude/quirky-ramanujan-j4u3ow` at 15f45726 built the same way):

| | Base | Branch |
|---|---|---|
| Low, opening camera | 119 draws, 700,135 tris | 119 draws, 697,261 to 700,135 tris |
| Medium, opening camera | 206 draws, 1.34 M tris | 206 draws, 1.34 M tris |
| Medium, high street at 20 tiles, 18:15 | 165 draws, 1.08 M tris | 172 draws, 1.01 M tris (agents 1,963, pets 556) |
| Agents layer `layerCpu`, Low / Medium, no doings running (23:00) | 0.134 / 0.217 ms | 0.158 / 0.241 ms (+18% / +11%) |
| Agents layer with 15 doorstep figures out (18:15) | n/a | 0.33 / 0.54 ms |
| Pets layer | n/a | 0.05 to 0.09 ms |

Checks: typecheck, lint, unit tests (4,571 passed, 3 skipped; `v1contracts.test.ts` now lists `pets` among the moving layers) and the build pass. I did not run the end-to-end suite or `v4-perf.mjs` (the numbers above are from `__qoti.stats()` and `layerCpu` with the camera parked); please run them at merge.

Known and left: the broom and the pipe are small at 6 tiles and hard to pick out in the shots; snowmen left after a game are local memory (a seat that loads later does not see one built before it came); `play-*` and `bench-close` cameras.

Edits outside my paths (unchanged from the direction check, plus one): `render/poses.ts` (optional `prop` on `StagedPose`), `render/poseProviders.ts`, `layers/index.ts`, `render/renderer.ts` (one line each), `app/debug.ts` (`setHour` pins the doings' hour; `doings`, `doingsShowcase`, `p5eSpots`), `render/v1contracts.test.ts` (one line), `CHANGELOG.md`, `docs/spec/17-presentation.md`.
