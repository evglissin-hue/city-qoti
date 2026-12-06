# P6: Quality, third round

**Iteration**: P6 (after P5, before I4). **Shape**: the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) and seven track sessions. **Integration branch**: `claude/quirky-ramanujan-j4u3ow`; each track pushes its own `cycle/p6x-*` branch, started from it (with P5 in).

## The owner's words (2026-12-05)

Asked for more quality while P5 was being merged ("I still have a bunch of tokens I need to spend ... if you feel that there are any weak links, let's do it. Also feel free to think about the new things. Again just talking about the quality. If we need to increase the triangle budget a little bit, it's fine"), the owner picked from the master's list: calmer world icons ("agreed"), the land around the village ("yes, go for it"), a closer camera ("yes!"), "yes to water as well, wildlife too".

On 2026-12-06, with the closer camera under way: "when view is closer, we can increase volume of plants, grass on the ground, etc... feel free to generalise that. can add some details too. have tokens. pls make it nice and tasteful though, that;s most important", and "use fable for that" (P6F).

Later that day: "pls start another track, which is increasing quality/polygons of animals/villagers/etc... feel free to use fable, make it niceeee" (P6G).

## The tracks

| Track | What | Model | Branch | Brief | Session |
|---|---|---|---|---|---|
| P6A | Calmer world icons: the few that matter, the rest on hover or closer | Opus | `cycle/p6a-icons` | `cycle-p6a-icons.md` | `session_01PQ4wXbh3FSpRwWBuTjC9AX` |
| P6B | The land around the village: hedgerows, walls, wildflowers, tracks | Fable | `cycle/p6b-countryside` | `cycle-p6b-countryside.md` | `session_01PQ4wXbppom11bN9B5a5mnD` |
| P6C | A closer camera, down to street level | Opus | `cycle/p6c-camera` | `cycle-p6c-camera.md` | `session_01PQ4wXbvk1GgsVTGD8i2orf` |
| P6D | Water, second look: reflections, flow, foam | Fable | `cycle/p6d-water` | `cycle-p6d-water.md` | `session_01PQ4wXbW2TcDDCVMPaaz8iT` |
| P6E | Wildlife: deer, rabbits, a fox, a heron, starlings | Opus | `cycle/p6e-wildlife` | `cycle-p6e-wildlife.md` | `session_01PQ4wXexnNDc3GJDHudE8kF` |
| P6F | Near detail: grass, plants and small details grow richer as the camera comes in | Fable | `cycle/p6f-near-detail` | `cycle-p6f-near-detail.md` | `session_01PQ4wXeQEYR4FLyCrfqijVp` |
| P6G | Figures up close: the villagers, farm animals and the dog in finer make | Fable | `cycle/p6g-figures` | `cycle-p6g-figures.md` | `session_01PQ4wXehy93r1gPKSJJrw53` |

## Common rules

P5's Common rules hold (`docs/build/cycle-p5-richness.md`: start from the integration branch, no music or sound, looks shared through seeded hashes from the Mirror, the budgets and the still frame, shots before and after from the same cameras, the checks, the docs, the writing rules), with these changes:

- **Reports by file, never `send_message`**: in this environment each message from a track session to the master waits for the owner's click. Append each report (the direction check, then done; newest last) to `docs/build/p6x-report.md` on your branch, commit and push it, and carry on. The master reads the branches every 30 to 60 minutes and answers by message.
- **Lean on tokens**: the account has a 5-hour usage limit that eight parallel sessions used up in two hours. Render only the shots the report needs, prototype before going broad, and stop when the brief is done.
- **Budgets**: the owner allows a little more triangle budget where it pays for itself: on Medium up to 15% more than today at the same camera, inside 300 draws and 3 M triangles; **Low stays within 10% of today's** at the opening camera (CI runs the end-to-end suite on Low in a software renderer); at rest the still frame holds.
- **Measure against P5**: the integration branch now carries P5 (leaf-card trees, crops, doings, sky). Take your befores from it, not from `main`.

## Who owns what

- P6A: the signs over buildings (`render/signs.ts`, the signs' part of `render/layers/overlays.ts`, `render/icons.ts`) and the evening gap pins (`ui/GapTags.tsx`, `ui/gaps.ts`).
- P6B: a new countryside layer and its kit; it may place hedgerow and wall pieces and P5B's hedgerow kind, never the sim's own trees.
- P6C: the camera (`input/camera.ts` and its input), near detail and haze where the closer view needs them, depth of field at close range.
- P6D: the water (`render/layers/water.ts` and friends), ponds' surfaces in their kits, the wet edge of banks.
- P6E: the wildlife (a new layer or the critters' extension, `render/layers/critters.ts`), its kits in `packages/art`.
- P6F: the near-detail rule (a new pure module), the meadow carpet's near density and near look, the near ring of the nature scatter and the forest floor, a near-ground layer for small details, their kits. P6C keeps the camera, the residents', buildings' and trees' levels, haze and depth of field; P6B's ground paint drives the carpet.
- P6G: the figures' art (`kits/residents.ts`, `rig.ts`, `kits/animals.ts`) and their near level in the agents, animals, pets and carts layers, a near distance per preset. P6C keeps the camera and the other levels; P5E's and P5G's poses, doings and moments stay as they are; P6E's wildlife files pass to P6G for its last step (their near make), P6E having merged.
- Shared files (registries, `CHANGELOG.md`, `docs/spec/17-presentation.md`): one line or paragraph each; the master resolves at merge. The board is the master's.

## As built (the master, 2026-12-06)

All seven tracks are merged into the integration branch and done; each brief's As built and its `p6x-report.md` hold the detail and the shots. `main`'s M1 soundtrack (evglissin-hue/city-qoti#81) is merged in and checked with the new scene (the audio unit tests and `audio.spec.ts`).

- **P6A calmer world icons**: signs and gap pins on a budget by camera distance, ranked, grouped with a count, steady while the view drifts.
- **P6B the land around the village**: an old field system of hedges and dry-stone walls on a seeded patchwork, hay fields and field shades.
- **P6C a closer camera**: down to 4.5 tiles along a curve that tilts toward the horizon, clear of roofs and trees, haze, lens and detail distances tuned for the street.
- **P6D water, second look**: reflections painted from a standing map, flow along the course, still ponds a deeper green-blue.
- **P6E wildlife**: deer, rabbits, a fox, a heron and starlings, seeded from the Mirror, rare and cheap.
- **P6F near detail**: one rule for detail by distance from the eye inside a disc at the camera's feet: tufted grass, a combed meadow with flowers, small things by habitat, blooms and leaves on the near level.
- **P6G figures up close**: residents, farm animals, dogs and the wildlife at a near make inside 10 tiles on Medium, with small things that grow in; the far make keeps the near one's silhouette.

**The master's part**: the P5 merges' fixes carried on (the countryside's crowns on P5B's Lambert crown material, P6F's pot leaves kept inside their footprint after a dressing test caught them at merge); the guide spec founds a known valley (`seeds.ts`, `GUIDE_SEED`); P6G's merge had committed `CHANGELOG.md` with its conflict markers, so `npm run lint` now fails on them (`scripts/conflict-markers.mjs`); and the rest fix below.

**The rest fix** (`render/scatter.ts`): the scatter field asked for a refill, so a new still frame, whenever a chunk in the view frustum was rebuilt, even when nothing it draws from the camera had changed. P6C's view toward the horizon has most of the map in the frustum, so the chunks that stream back after a quality change (the meadow carpet's reach moves) drew the still frame again on every frame of a rest: the perf script's Medium street rest was six still frames at 1.3 s and no idle one. Now a rebuilt chunk refills only when a kind within its reach there changed, and a first build far off only when one of its kinds is near enough to draw. The building swaps after a quality change (V1D's queue, 4 ms a frame) still draw a few still frames at a close rest; they were the same on `main`.

**Numbers** (`e2e/v4-perf.mjs`, headless software renderer, 1440 x 900, fixed resolution, the sim held at 11:00; `main` at `8dbba01c`, P6 at `8d64159a`):

| Scene | Preset | Moving draws, triangles: `main` / P6 | Still frame draws at the scene's camera: `main` / P6 | Rest frames moving / still / idle / sample: `main` / P6 | Idle frame ms: `main` / P6 |
|---|---|---|---|---|---|
| street (12 tiles) | Low | 84, 0.37 M / 82, 0.29 M | n/a | 143 / 0 / 0 / 0 and 139 / 0 / 0 / 0 | 59.8 / 61.3 |
| street (12 tiles) | Medium | 90, 0.43 M / 124, 0.74 M | 154 / 129 | 0 / 19 / 40 / 8 and 0 / 0 / 70 / 1 | 79.2 / 61.5 |
| village (70) | Low | 99, 0.37 M / 114, 0.36 M | n/a | 151 / 0 / 0 / 0 and 142 / 0 / 0 / 0 | 56.2 / 59.9 |
| village (70) | Medium | 152, 0.79 M / 157, 0.79 M | 196 / 211 | 0 / 22 / 42 / 8 and 0 / 0 / 72 / 0 | 75.6 / 59.4 |
| far120 | Low | 94, 0.48 M / 104, 0.46 M | n/a | 145 / 0 / 0 / 0 and 136 / 0 / 0 / 0 | 58.6 / 62.6 |
| far120 | Medium | 121, 0.76 M / 152, 0.93 M | 135 / 147 | 0 / 24 / 41 / 8 and 0 / 0 / 71 / 1 | 75.0 / 60.7 |

- Low at the opening camera (the CI budget, the master's chair script at rest): 88 draws and 404,497 triangles against `main`'s 81 and 416,754 (draws +8.6%, inside the 10%).
- Medium at each scene's own camera (the still frame's draws): street 16% fewer (detail distances shrink at street level), village 8% and far120 9% more, inside the 15%.
- The moving means follow the scripted path, which now comes down to street level with the horizon in view, so they are not one camera; every row is far inside 300 draws and 3 M triangles.
- In the software renderer a frame takes about a second, so where the path ends (and so the rest's cost) moves from run to run; the still and idle counts are the ones to read: every Medium rest now holds its still frame.

**Checks** on `8d64159a`: typecheck, lint (with the new check), `npm test` (523 files, 4,939 tests, 3 skipped) and the build pass; the playability audit passes (no dead-end flags, no stuck commands, no Hearth site stalled).

- **End to end** in this container: 85 passed, 2 skipped and 2 failed, the two that fail on `main` here too (the co-op latency spec, as a software frame takes about a second, and the V4A lamps' "view" restart); the guide spec passes on its known valley.
- **`npm run bench`** cannot judge here: run back to back on the same machine, `main` and this branch each went over six sim budgets, and not the same six (the R1 growth night 2.41 ms on `main` and 3.02 here, the R1B growth night 2.55 and 1.67, the city's place pass 4.27 and 3.08), and this branch's own R1 growth night read 2.01 ms at another hour with the same sim code. The sim differs from `main` by one line (P5H's feat rewards). `main`'s CI runners have room on each budget but one: the R1B growth night is 1.98 of 2 ms there, so a slow runner can tip it on either branch.

**The CI fix** (after the PR opened). CI's end-to-end shard 1 failed the co-op and guardrail specs on both tries: the partner's seat was not live inside the specs' 120 s. CI's Playwright runs Chromium 156 (the headless shell, revision 1248) in software (SwiftShader), and there the two pages of a two-seat spec share one GPU process: each WebGL call that waits for an answer (a shader's log, a link status, a pixel readback, a new context) also waits out the other page's queued frame, 1.5 to 2.6 s on Low. This container's shell is Chrome 158, which does not wait so, and the specs passed here. A seat is live only after its renderer's first frame, and three.js's own shader check (`checkShaderErrors`) made that frame wait four times per program where the uniforms need one wait: on two cores, the join alone took 203 s with the check and 103 s without. Then the decor picker read each portrait back on its own (61 now, 42 on `main`), and the partner's click on it waited nearly two minutes. With both fixed, the co-op spec failed a step later on a bug of its own: the cottage the first seat placed never reached the room.

- `render/shaderChecks.ts`: three's check runs only with `?debug&shaders`. Otherwise each program's link status is read after the frame that first used it, when the browser already holds it, and a program that failed to link is logged with its link's and its shaders' logs.
- `render/thumbSheet.ts`: the portraits are drawn a few a frame, as before, into the cells of one 512 by 512 sheet that is read back once per sixteen (the decor picker: four waits, not 61). They look as they did: the build picker's shot differs from `main`'s on 0.17% of its pixels, at edges. Their own WebGL context is still slow to make beside a partner's page (22 s in one profile of the first seat: the context, its extensions, its first size), and the page is frozen meanwhile.
- `net/silence.ts`: the client's watchdog replaces a socket that sent nothing for 5 s, looking once a second. After a freeze longer than that (the portraits' context above), its first look ran before the frames queued behind the freeze, so it closed a live socket, and a command sent while the socket is not open is dropped: the cottage placed next was lost. The spec's trace shows the seat opening a second socket 0.4 s after the cottage click. Now a gap between two looks counts for two seconds at most, so a freeze cannot add up to a dead socket. A socket that is really gone is still replaced: a few seconds after a sleep, and a little later on a page that is slow all along (a look every 2.6 s replaces it at 7.8 s).
- With CI's browser in this container on four cores (CI's runners for a public repository have four, and ran `main`'s co-op spec in 4.4 min against 7 here), from the specs' own traces, one run each:

| Spec | `main` | Shader checks off | Plus the portrait sheet | Plus the watchdog |
|---|---|---|---|---|
| guardrail: partner live, decor picker, whole spec | 72 s, 38 s, 176 s | 51 s, 43 s, 154 s | 39 s, 20 s, 122 s | 43 s, 25 s, 132 s |
| co-op: partner live, whole spec (480 s allowed) | 84 s, 420 s | n/a | 44 s, failed at 132 s (the cottage) | 40 s, 240 s |

- The last column ran the watchdog's first version, under which a look that came over a second late passed no judgment. The version here counts such a gap as two seconds instead, so that a page slow all along (a look every 2.6 s, which the first version never judged) still replaces a dead socket. The watchdog takes no part in the times above.
- The street camera spec (`p6c-camera.spec.ts`) then failed CI's shard 2 on both tries, at its rest check after the full turn. In a software renderer a Low frame takes about a second, the camera eases a tenth of a second a frame at most, and the spec's twelve turns come faster than the frames, so the camera glides round after them for many seconds; the spec read it twice half a second apart and passed whenever no frame fell between them. With three's shader check on again it passed once in this container, its camera mid-glide (y 5.27 at a tilt of 22 degrees, at rest 3.89 at 7); with it off it failed once, mid-glide too. Now the spec looks every half second until the camera has held still for four seconds (x, z, height and distance), within two minutes, and every look must be clear of the roofs: the glide round the turn is checked too.
- The `check` job's bench then failed its one re-run: the daily threat pass and roster read 1.094 ms against its 1 ms budget, where the same code read 0.440 ms on the commit before and `main` 0.471. The bench (`raids.bench.ts`) warmed the pass with a single day and averaged the next twenty, but V8 settles on its fast code only after twenty to thirty days: in a fresh process here those twenty ran at up to eight times the warm cost (1.16 ms falling to 0.15), so the reading was mostly the compiler's, and it swung with the runner (that one was a tenth to a fifth slower across the bench, and the carrier's worst day there was 1.96 ms against its 0.29 median). The pass is now timed a day at a time, forty days after forty of warm-up, and the median is held to the budget, as the other benches' are, with the worst reported. The pressure is set back each day: left to rise, it tops out within thirty days and the threat view stops going out, a lighter day than the worst case the bench means. It reads 0.106 ms median and 0.366 worst in this container, where the old method read 0.31 to 0.51.
- Left for later: a command sent while the socket reconnects is still dropped without a word (after a real drop too; it could wait for the room's welcome); the portraits could be drawn in a worker (an `OffscreenCanvas`), so that making their context never freezes the page; a Low frame costs more in software than `main`'s (two of three runs at the opening camera, the page alone, were a third to a half dearer, the third even), which the draw and triangle budgets do not show and which a partner waits out; the resolution governor counts no frame over a second (`GAP_MS`, taken for a pause), so a renderer slower than a frame a second never steps down; a new renderer still waits on a few dozen answers (an extension each, the context, the canvas sized twice); and `main`'s own co-op spec uses 420 of its 480 s on four cores here.
