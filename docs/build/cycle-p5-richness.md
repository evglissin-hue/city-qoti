# P5: Richness, the owner's second quality round

**Iteration**: P5 (after P4, before I4). **Shape**: the master (this session) and eight track sessions in parallel. **Integration branch**: `claude/quirky-ramanujan-j4u3ow` (the master's); each track pushes its own `cycle/p5x-*` branch.

## The owner's words (2026-12-04)

After playing P4 on the live build:

> the UI here could be improved further, there's empty unutilised space in the top panel middle for example etc... cider maker one is a bit TOO heavy on symbols/signs - we don't have to cut every single word (as a general principle). trees look somewhat good from afar, but pretty strange up close or mid distance. i think we can iterate more here. also, grass/meadows look very nice, actual grass adds volume to flat planes. we can do more of similar stuff, just don't overdo it :)
>
> apart from above - i have some tokens to spend, and i'd like to further focus on quality & richness of the game. more richness even.

On the master's seven ideas: "all 7"; the sessions run on Opus, and on Fable for the trees ("they bother me ... they don't look THAT great even from afar tbh, so we can change that bit too. pls ask fable to apply visual taste as much as poss.") and for volume on flat ground ("that applies to volume on flat ground in general"). The owner is reworking the music separately, from another account: **no track touches music or sound**.

Their screenshots: the top bar at 2000 px wide with an empty middle in both rows; the Cider maker card (a chip, people glyphs, a bar, an apple chip, a coin figure, a thread strip, four glyph buttons, all without words); a night canopy close up (dark lumpy crowns with light round spots).

## The tracks

| Track | What | Model | Branch | Brief | Session |
|---|---|---|---|---|---|
| P5A | The interface, second pass: the top bar's middle, words back on the cards | Opus | `cycle/p5a-interface` | `cycle-p5a-interface.md` | `session_01PQ4wXfGMYqEr5DG9cqukCG` |
| P5B | Trees, second round: near, mid and far | Fable | `cycle/p5b-trees` | `cycle-p5b-trees.md` | `session_01PQ4wXbeYSACL4vBERM4VFw` |
| P5C | Volume on flat ground, restrained | Fable | `cycle/p5c-ground` | `cycle-p5c-ground.md` | `session_01PQ4wXdDJSnMrtoxMtzDsH8` |
| P5D | Sky and light, and the one wind | Opus | `cycle/p5d-sky` | `cycle-p5d-sky.md` | `session_01PQ4wXdh4YhxEGNBPYeLpkR` |
| P5E | A living village: doings by the hour, dogs | Opus | `cycle/p5e-village-life` | `cycle-p5e-village-life.md` | `session_01PQ4wXfMbpGx9m9CdkSWKWf` |
| P5F | Homes that look lived in | Opus | `cycle/p5f-homes` | `cycle-p5f-homes.md` | `session_01PQ4wXcvAJkhM9U3g6d5ZXS` |
| P5G | Moments you can see: weddings, babies, harvest supper, first snow | Opus | `cycle/p5g-moments` | `cycle-p5g-moments.md` | `session_01PQ4wXc7BZCbC7K4RXdyZaM` |
| P5H | Decor, more of it and earned | Opus | `cycle/p5h-decor` | `cycle-p5h-decor.md` | `session_01PQ4wXfLvdHAEAvKUAGjQbu` |

The owner's idea 7 (small events and earned decor) runs as two tracks, P5G and P5H.

## Contracts (P5.0, done by the master before the wave)

- **Staged poses** (`apps/client/src/render/poses.ts`, registry `render/poseProviders.ts`): a provider stages residents in a scene the client draws over the sim's own position and motion. `frame(f)` once a frame, `pose(id, x, z, f)` per resident, the first pose by priority wins (festival 0, moments 10, doings by the hour 20), and `extras(f, out)` adds residents the sim has indoors as figures outdoors (the agents layer appends them to the frame; the same provider poses them). The festival's dance is the first provider (`render/festivalPoses.ts`). A new provider is a file of its own and one line in the registry.
- **One wind** (`apps/client/src/render/wind.ts`, `env.windDir`, `env.windGust`): `windUniforms(env)` and `WIND_GLSL` give a shader `qGust(xz, t)`, a gust that travels downwind (0 lull, 1 crest). Grass, crops, bushes and crowns bend with it so a gust is seen rolling across them together. P5D owns its feel; the names and signatures stay.

## Who owns what

Each track brief lists its paths. Where two tracks meet:

- `render/layers/agents.ts`: P5E adds the doings' props and any motion handling there; P5G adds nothing there (its scene is a provider). Both add one line to `render/poseProviders.ts`.
- The ground: P5C owns everything on open ground and at the foot of walls (verges, worn paths and door walks, crops, river edges, leaf and snow drifts); P5B owns the forest floor under the canopy (a new layer of its own) and every tree, bush and hedge; P5F owns what stands on a building or its plot (laundry, doorsteps, shutters, ivy); P5D owns the meadow's grass (for the wind only: its look stays) and the air above it all.
- `kits/nature.ts`: P5B owns the bush and hedge builders, P5C the rest.
- Registries (`render/layers/index.ts`, `packages/art/src/index.ts`, content registries): one sorted line each; the master resolves any overlap at merge.
- `CHANGELOG.md`, `docs/spec/17-presentation.md`: each track adds its own line and paragraph; the master resolves at merge. The board (`docs/build/README.md`) is the master's.

## Common rules for every track

- **Start** from `claude/quirky-ramanujan-j4u3ow` (at `da4c7a49` or later), branch `cycle/p5x-*`, push only that branch. Read `CLAUDE.md`, this brief and your track brief first.
- **No music or sound**: never touch `apps/client/src/audio/**`, `tools/audio/**` or audio content; the owner is reworking the music.
- **Looks are shared**: anything both players see derives from the shared Mirror (ids, tiles, the sim tick) through seeded hashes (`hash2` in `render/coords.ts`), never `Math.random` or the local clock for what is shown (the local clock only for smooth motion). No sim change unless your brief says so; determinism and contract rules in `CLAUDE.md` hold.
- **Budgets** (`docs/spec/22-quality.md`): Medium within 300 draws and 3 M triangles in the grown village and forest scenes; **Low stays as cheap as today** at the opening camera (CI runs the end-to-end suite on Low in a software renderer: measure Low before and after, triangles and draws, and keep within 10% of today's); **at rest the still frame holds** (no new continuous redraw at rest unless it is a moving layer inside the moving budget; `__qoti.stats().mode` settles to `idle`). Measure with `apps/client/e2e/v4-perf.mjs` (`QOTI_PRESETS=low,medium`) against the integration branch's own numbers.
- **Shots**: 1366 x 768 JPEG (quality 82), before and after from the same cameras, by day, golden hour and night (and the seasons where they matter), into `docs/build/screenshots/p5x-*`, with a before and after sheet. The game with `?debug` (`__qoti.look(x, z, dist, turn, tilt)` with a negative tilt to lower the camera, `__qoti.setHour(h)`, `?season=autumn&day=3`, `?fixture=grown`, `__qoti.layerTriangles()`, `__qoti.stats()`); the gallery (`npm run dev -w @qoti/gallery`) for quick looks.
- **Software rendering is slow** in the session container (about a second a frame): shoot with `quality=medium` (a few on High), one scene a run.
- **Checks** before you report done: typecheck, lint, unit tests and the build pass; the end-to-end specs that touch your area pass (run them alone, with `QOTI_CLIENT_PORT` and `QOTI_RELAY_PORT` set to free ports, and stop your dev servers first); render tracks add the perf numbers.
- **Docs**: a `CHANGELOG.md` line, an As built paragraph in `docs/spec/17-presentation.md` (or the spec your brief names), and an As built section at the end of your brief.
- **Report** to the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) with `send_message` twice: at the **direction check** (your first real shots pushed to your branch, three to five lines and the shot paths) and when **done** (the branch pushed, the shots and the sheet, the numbers, every edit outside your paths). Then wait: the master reviews with the owner's eye and may ask for another round.
- **Writing**: no em dashes anywhere; US spelling; in-game text warm, dry and witty, never babyish.

## The master's part

Review each direction check and each finished track with taste and the owner's notes in mind; merge into the integration branch; run the full checks (typecheck, lint, unit, build, bench, the playability audit, end to end, the perf table against `main`); play it from the player's chair (the opening camera, a village by day and night, close and mid views, each season); then one pull request into `main`, merged on the owner's word.

## As built (the master, 2026-12-06)

- **The wave**: all eight tracks merged into the integration branch `claude/quirky-ramanujan-j4u3ow` after a review each (most took a second round on the master's notes); each track's own As built closes its brief. P6 runs on the same branch, and both go to `main` in one pull request, on the owner's word.
- **The trees' performance round** (P5B, after the master's check found the leaf-card crowns cost about 3.6 times `main`'s trees at the village camera): the leaf mask baked once into a small mipmapped atlas (one fetch where sixteen leaves were computed per pixel), Lambert crowns, fewer far cards and none under the pads, near cards thinned by distance in the vertex shader, tighter quads, fruit trees with five beads. On the layer probe (software renderer, so ratios only) the trees went from 449 to about 174 against `main`'s 123; the whole frame came within 7 to 20% of `main`'s at the village camera and 3 to 6% at the street camera. Medium at the village camera: 190 draws, 0.97 M triangles.
- **End to end** on the integrated branch in this container: 82 passed, 2 skipped, 2 failed (the co-op latency spec and the V4A lamps' "view" restart); both fail alone and on `main` in the same container, so they are taken as environmental, and CI's run on the pull request decides.
- **Music**: `main`'s M1 soundtrack (the owner's ElevenLabs pieces, beds and cues) merged into the integration branch; typecheck, the audio unit tests (250) and the audio end-to-end spec (4) pass on the merge, and no P5 or P6 track touches audio.
- **Left for later**: the flowers in pots and planters read as small gems at street level (the closer camera found them; P6F's near detail is the place); a near tree crown can stand between the street camera and its focus (a soft fade of occluding crowns, later); the perf table against `main` is taken once, with P6 in.
