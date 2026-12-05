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
