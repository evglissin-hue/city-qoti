# 22. Quality

## Performance budgets

Acceptance criteria for every cycle that touches the area. Reference machines: a laptop with integrated graphics (Intel Iris Xe class or Apple M1), 8 GB RAM, latest Chrome, Edge, Firefox or Safari (P50).

| Metric | Budget |
|---|---|
| Frame rate | 60 fps at 1080p on Medium on the weaker laptop with a City-scale scene while the camera moves; 30 fps floor on Low on older machines |
| GPU frame time | 12 ms or less on Medium on the weaker laptop, measured with `EXT_disjoint_timer_query_webgl2` where the browser offers it, else frame time minus main thread time; shown in the `?debug` overlay [V1] |
| Idle frame [V1] | GPU frame time 4 ms or less on Medium on the weaker laptop while the camera rests and residents move (the still-frame cache, `20-architecture.md`, Lean renderer) |
| Main thread frame time | 12 ms or less on average (render, UI, mirror) |
| Draw calls | Low and Medium 300; High and Ultra 450 |
| Triangles on screen | Low 1.5 M; Medium 3 M; High 6 M; Ultra 12 M *(tune: confirm on both laptops with the V0 concept viewer's readout)* |
| Sim tick (worker) | I0: 1 ms; I1 40-resident hamlet: 0.5 ms; with 2,000 residents: 4 ms average, 12 ms worst |
| World generation | 300 ms in Node |
| Chunk rebuild | 4 ms each, at most 2 per frame |
| Catch-up | 300 turns at 3x in 1.5 s |
| Snapshot | 2 MB gzipped at City scale; serialize in 150 ms |
| State hash | 30 ms |
| Memory | Low and Medium 800 MB per tab; High and Ultra 1.5 GB |
| Load | interactive in 5 s cold, 2 s warm; initial JS 1.5 MB gzipped |
| Input | ghost follows the cursor within 1 frame; online command visible within 250 ms |
| Recorded music [M1, P9M, P9M2, P9M3] | an era's music files under 65 MB in all (20 MB before the seasons' own pieces, which add about 10 MB at 128 kbps; P7's town tunes, carolers' hums, barn dance and first snow's piece about 4.3 MB more, each loop fetched only when its musician is within hearing; raised from 32 MB on 2026-12-09, the owner's call in P9, for the second everyday pieces, the four season slots, the festivals' own sets and ten more loops, about 22 MB: the files are fetched only as they play, so the load is not affected; raised again to 64 MB the same day in P9M2, to use the rest of the month's credits, for three more everyday pieces and up to sixteen more loops, about 8 MB, on the same terms; and to 65 MB on 2026-12-10 in P9M3, the last raise, on the owner's same note to use the rest of the credits, for four more place tunes, three of them kept, 64.0 MB in all), fetched only as pieces play; at most three recorded tracks decoded at once (32 kHz stereo, about 23 MB per 90 s); audio main thread under 1.5 ms an update, the sound-spot step with 60 spots included (about 0.1 ms measured) |
| Recorded sounds [M1, P7.0] | the recorded beds, shots and spot sounds under 12 MB in all, fetched as they are needed (a spot's file when its kind first comes within hearing); at most 24 one-offs (shots and spot one-offs) and 12 loops (beds and spot loops) decoded at once (32 kHz mono, about 4 MB for a 30 s loop), the least recently used that is not playing going first (the shots stay for the session); a bed waits at most 3 s for its recording before the synth loop plays; at most 12 loop voices at once (ambience, the town musicians and spot loops share them; the ambience keeps 5) and 4 spot one-offs; the title theme, the stingers and the moment pieces together under 6 MB, outside an era's 65 MB |

**A budget in milliseconds on a test host (2026-12-21)**: the hosts CI hands out differ by a factor of two from run to run (eleven check logs: a meadow chunk reads 1.9 to 2.4 ms on two runs in three and 3.1 to 4.1 ms on the third), so a unit test that holds code to a wall-clock bound times `tools/measure/hostSpeed.ts`'s fixed work first, which shares no code with the game, and holds its reading divided by the host's factor against an ordinary CI host, the factor kept between 1 and 2.5: a slower host gets room in proportion, a faster one gets no stricter bound than the number here, a host past 2.5 fails and says so, and code that slows down fails as before (`hostSpeed.test.ts` seeds a slowdown to show it). The bench holds every enforced time budget the same way, in one place (`tools/bench/src/budget.ts`): it times the calibration before its first reading and prints it as its first line, each line prints its reading as read and as an ordinary host would have read it, both go into `bench-report.json` with the calibration figure, and `budget.test.ts` seeds a slowdown in a scene to show the check fail on it. A budget gets room no other way, and a new bench line goes through that place. A reading gathered over a second or more (the terrain chunks) samples the calibration through its own loop (`hostSpeedThrough`), because on a machine busy with other test files a 50 ms calibration and a long loop can see different moments.

**Why these numbers (V0, 2026-11-01)**: v1's 1.5 M triangles and 300 draws were a guess made before anything was measured, and a village of 130 already draws 0.8 to 1.15 M triangles (`30-roadmap.md`, I2 As built). On integrated graphics fill rate costs more than triangles: post passes, shadow map size, overdraw and the pixel ratio decide the frame long before geometry does. So the frame rate and the GPU frame time on the weaker laptop are the real criteria, triangles are a guide, and detail is spent where the camera is (levels of detail near, impostors far away). Draw calls stay low because each costs main thread time; more detail comes from batching and instancing, never from more calls.

**Moving and idle frames (V1)**: the render budgets above are measured on moving frames (V1.0's perf script pans, orbits and zooms across each scene); a frame with the camera at rest has its own row, because the lean renderer draws only the moving layers then. The V0 concept on its first engine ran at about 20 to 25 fps on High on the owner's laptop, which is what the lean renderer answers.

**As built (V1D, 2026-11-03)**: the lean renderer, measured so far only in a container without a GPU (headless Chromium in SwiftShader, 1440 x 900, Medium, `QOTI_FIXEDRES=1 QOTI_PRESETS=medium node apps/client/e2e/v1-perf.mjs`, both engines on the same build; `QOTI_ENGINE=classic` is the chain before V1D). Every millisecond is the CPU doing the GPU's work, and each 10 s phase holds only a few frames, so read them as ratios. Draws and triangles are real. The laptop rows (every budget above, moving and idle, on both laptops) are still to be taken with `QOTI_HEADED=1` or `await __qoti.perf()`.

| Scene | Engine | Moving GPU ms (avg) | Idle GPU ms (avg) | Draws (moving) | Triangles (moving) | Rest frames: moving / still / idle |
|---|---|---|---|---|---|---|
| hamlet | classic | 2280 | 3927 | 94 | 0.13 M | 2 / 0 / 0 |
| hamlet | lean | 959 | 575 | 68 | 0.10 M | 0 / 3 / 10 |
| hamlet | lean, sim paused | 868 | 325 | 66 | 0.10 M | 0 / 0 / 28 |
| village of 130 | classic | 4457 | 4495 | 225 | 0.88 M | 2 / 0 / 0 |
| village of 130 | lean | 1651 | 4386 | 159 | 0.66 M | 0 / 3 / 0 |
| town | classic | 5780 | 5033 | 176 | 1.26 M | 1 / 0 / 0 |
| town | lean | 1998 | 3075 | 108 | 0.64 M | 0 / 3 / 0 |
| town | lean, sim paused | 402 | 3189 | 91 | 0.43 M | 0 / 1 / 3 |

Moving frames cost the GPU 2.4 to 2.9 times less than the classic chain's on the same build (one scene pass, no full-resolution post passes, and the shadow map drawn only when due); held still (`QOTI_HOLD=1`), the town's moving frames skip the shadow pass altogether. An idle frame (the cache restored, the moving layers, the blur and the final pass) costs a twelfth of a classic frame in the hamlet. In the village and the town the software rest is still mostly still frames: a frame there takes seconds, so the sim moves dozens of turns between frames and something static (a stock pile, the sun's quarter-hour step, a building's level swap after the zoom) changes in nearly every one, which a laptop at 60 fps sees once in a hundred frames or more. Compared with V1.0's before table (which drew every frame at a lower dynamic resolution, so its milliseconds are not comparable), the town's moving triangles on Medium went from 2.66 M to 0.64 M. That run predates the building distance floor (`20-architecture.md`, Lean renderer, As built), so it drew buildings to 60 tiles on Medium; with the floor they go to 75 as before. The final shots (`v1-shots.mjs v1d`, stills `docs/build/screenshots/v1-v1d-*.png`): the town's camera pass went from 1.31 M to 0.58 M triangles in the wide shot, 1.47 M to 0.95 M at night and 1.18 M to 0.63 M in the street, almost all from decor culled per chunk and leveled (800 k to 62 k, 337 k and 256 k); its night frame, still frame and shadow pass included, from 3.46 M (over Medium's budget) to 2.47 M. The hamlet and the village of 130 draw what they drew (their big layers are trees and buildings, V1C's and V1B's). The shots' own draws and triangles columns now show the last frame drawn, which at rest is an idle one (a hamlet at dusk: 13 draws, a few thousand triangles), so compare per layer.

**As built (V1X, 2026-11-03)**: V1A, V1B and V1C merged on V1D, in the same container's software renderer (headless Chromium in SwiftShader, no GPU; milliseconds are the CPU doing the GPU's work, good for ratios only; draws and triangles are real). `QOTI_FIXEDRES=1 node apps/client/e2e/v1-perf.mjs`, every scene and preset, the sim running:

| town | ultra | 2187.4 / 3683.2 | 3166.8 / 3825.5 | 2304.1 / 2833.2 | 2261.4 / 2770.0 | 163 | 1.98 M | 0 / 3 / 1, 3 |
| Scene | Preset | Moving frame ms (avg / p95) | Moving GPU ms (avg / p95) | Idle frame ms (avg / p95) | Idle GPU ms (avg / p95) | Draws | Triangles | Rest: moving / still / idle frames, shadow renders |
| hamlet | low | 418.8 / 866.7 | 396.9 / 445.8 | 395.4 / 416.7 | 381.1 / 403.8 | 53 | 0.04 M | 22 / 0 / 0, 1 |
| hamlet | medium | 943.3 / 1100.0 | 910.2 / 1011.6 | 305.7 / 1083.2 | 288.5 / 1080.8 | 70 | 0.10 M | 0 / 2 / 27, 2 |
| hamlet | high | 791.6 / 1149.9 | 764.1 / 1091.6 | 240.7 / 1083.3 | 223.9 / 1035.1 | 66 | 0.14 M | 0 / 1 / 35, 1 |
| hamlet | ultra | 780.5 / 1066.6 | 840.0 / 2013.4 | 722.2 / 1850.0 | 633.6 / 1788.4 | 67 | 0.17 M | 0 / 3 / 9, 3 |
| village | low | 499.1 / 1216.7 | 497.8 / 619.1 | 1064.5 / 1399.9 | 1032.2 / 1358.9 | 105 | 0.20 M | 8 / 0 / 0, 3 |
| village | medium | 1319.0 / 1416.6 | 1279.8 / 1394.5 | 1603.3 / 2150.0 | 1559.5 / 2091.8 | 160 | 0.31 M | 0 / 3 / 2, 3 |
| village | high | 1713.3 / 1799.9 | 1666.7 / 1801.1 | 2404.1 / 2749.9 | 2376.6 / 2702.6 | 174 | 1.21 M | 0 / 4 / 0, 4 |
| village | ultra | 2074.9 / 6766.4 | 2086.1 / 3393.7 | 2722.1 / 3199.8 | 2704.7 / 3188.2 | 145 | 1.43 M | 0 / 2 / 1, 2 |
| town | low | 650.0 / 1783.3 | 623.5 / 771.9 | 600.0 / 1049.9 | 563.4 / 990.1 | 90 | 0.41 M | 15 / 0 / 0, 1 |
| town | medium | 1147.2 / 1666.6 | 1100.3 / 1615.7 | 1147.9 / 1550.0 | 1271.5 / 1520.0 | 122 | 0.58 M | 0 / 8 / 0, 8 |
| town | high | 2404.1 / 3416.5 | 2347.6 / 3353.8 | 1786.6 / 2249.9 | 1737.6 / 2231.5 | 135 | 1.27 M | 0 / 3 / 2, 3 |
| town | ultra | 2187.4 / 3683.2 | 3166.8 / 3825.5 | 2304.1 / 2833.2 | 2261.4 / 2770.0 | 163 | 1.98 M | 0 / 3 / 1, 3 |

The same on Medium with the sim held (`QOTI_HOLD=1`), which is what a laptop at 60 fps sees between the sun's quarter-hour steps:

| town | medium | 993.3 / 4433.1 | 1093.4 / 1707.3 | 434.8 / 1616.7 | 426.2 / 1598.9 | 116 | 0.37 M | 0 / 1 / 22, 1 |
| Scene | Preset | Moving frame ms (avg / p95) | Moving GPU ms (avg / p95) | Idle frame ms (avg / p95) | Idle GPU ms (avg / p95) | Draws | Triangles | Rest: moving / still / idle frames, shadow renders |
| hamlet | medium | 667.8 / 2199.8 | 660.5 / 944.5 | 183.3 / 966.5 | 177.9 / 914.9 | 62 | 0.09 M | 0 / 0 / 47, 0 |
| village | medium | 831.8 / 2400.0 | 821.7 / 1273.0 | 468.5 / 2183.3 | 459.6 / 2178.4 | 139 | 0.25 M | 0 / 0 / 18, 0 |
| town | medium | 993.3 / 4433.1 | 1093.4 / 1707.3 | 434.8 / 1616.7 | 426.2 / 1598.9 | 116 | 0.37 M | 0 / 1 / 22, 1 |

- **Budgets that can be read here hold**: at most 174 draws (the village on High; budget 450) and 160 on Medium (budget 300); Medium moves at 0.10 M (hamlet), 0.31 M (village) and 0.58 M (town) triangles against a 3 M budget, and Ultra's town at 1.98 M against 12 M. The town on Medium moved at 2.66 M before V1 (V1.0's table): V1D's decor culling, V1B's far levels and V1C's tree levels took it down 4.6 times while the near buildings gained their whole detail kit.
- **Resting**: with the sim held every rest frame is idle in all three scenes (V1C's run had the village at 7 still frames and no idle ones), and an idle frame costs a quarter to a half of a moving one in software (hamlet 178 ms against 660, village 460 against 822, town 426 against 1,093). With the sim running, a software frame spans over a second, so the sun's quarter-hour step (every 5 s of real time at 1x) and real changes (a site rising, a stock pile) still land in most rest frames; on a laptop at 60 fps that is one still frame in about 300. `__qoti.staticChanges()` shows what dropped the cache.
- **Not measured: every GPU millisecond on the laptops.** The acceptance rows (Medium within 12 ms moving and 4 ms idle on the weaker laptop, High at 60 fps moving on the stronger one) need `QOTI_HEADED=1 node apps/client/e2e/v1-perf.mjs` (or `await __qoti.perf()` in a `?debug` valley's console, scene by scene) on Kat's laptop and the owner's, plugged in with the battery frame cap off. That is the first human step left from V1X.

**Shots (V1X)**: `v1-shots.mjs after`, Medium, 1440 x 900, software renderer; stills `docs/build/screenshots/v1-after-*.png` (in history since P13: `docs/build/screenshots/README.md`), sheets with the concept and the before still beside them `v1x-compare-*.jpg`. Draws and triangles are the last frame drawn, which at rest is an idle frame (the moving layers over the still-frame cache), so they are far below V1.0's before table, which drew everything every frame; compare per layer below.

| Scene | Shot | Draws | Triangles (idle frame) | GPU ms (software) |
|---|---|---|---|---|
| hamlet | default | 7 | 0.00 M | 890 |
| hamlet | close | 3 | 0.00 M | 85 |
| hamlet | dusk | 12 | 0.00 M | 105 |
| hamlet | night | 12 | 0.00 M | 138 |
| village of 130 | wide | 148 | 0.34 M | 1454 |
| village of 130 | golden | 75 | 0.07 M | 1075 |
| village of 130 | night | 73 | 0.07 M | 150 |
| village of 130 | street | 67 | 0.06 M | 456 |
| town | wide | 117 | 0.49 M | 1543 |
| town | night | 45 | 0.14 M | 1314 |
| town | street | 29 | 0.08 M | 827 |
| winter | wide | 78 | 0.06 M | 1091 |

Camera pass triangles per layer (`QOTI_LAYERS=1`), against V1.0's before table: village wide 0.48 M to 0.22 M (trees 283 k to 89 k, buildings 77 k to 18 k); village street 0.45 M to 0.25 M (trees 220 k to 37 k); town wide 1.31 M to 0.28 M (decor 800 k to 62 k, buildings 335 k to 79 k); town night 1.47 M to 0.68 M; town street 1.18 M to 0.62 M (buildings 193 k to 162 k at the full near detail kit, decor 800 k to 256 k). The effects layer (smoke, sails) is a steady 32 k in every village and town shot.

`tools/bench` builds synthetic valleys (I0: 1,000 buildings and 6,000 decor; I1: a 40-resident hamlet; later a synthetic 2,000-resident town) and reports ms per tick, memory and snapshot size. CI fails when a sim or worldgen budget is exceeded, each time budget held at an ordinary CI host's speed (Performance budgets, above).

**As built (C5E, 2026-11-03)**: seasons and weather on the V1 renderer, same container and method (`QOTI_HOLD=1 QOTI_FIXEDRES=1 QOTI_PRESETS=medium v1-perf.mjs village village-winter village-crowd raid`, Medium, 1440 x 900): the village of 130 draws 134 calls and 0.22 M triangles clear, 139 and 0.24 M in winter with snow falling, 145 and 0.24 M with 80 more folk about, and the raid fixture 48 and 0.07 M, all within Medium's budgets. In software the snowy village's idle frame costs about twice the clear one's (transparent snow is slow to rasterize on the CPU); the laptop numbers decide it (`cycle-05e-seasons-art.md`, As built).

**As built (C5E part 2, 2026-11-04)**: the I3 pieces drawn (defenses, festival art and fireworks, the new buildings and modules, flood water, telegraph signs), same container and method (`QOTI_HOLD=1 QOTI_FIXEDRES=1 QOTI_PRESETS=medium v1-perf.mjs village i3-pieces raid`): the village of 130 draws 129 calls and 0.20 M triangles, the raid fixture with its defenses 50 and 0.08 M, and the `i3-pieces` scene (every new piece, a festival, the circus, fireworks, a flood and omens) 67 and 0.14 M, all far within Medium's budgets. A resting valley with all of it on show reaches idle frames (`capture.spec.ts`); the laptop timings are still to take (`cycle-05e-seasons-art.md`, As built part 2).

## The redesign: measuring first, then budgets [V2 to V4, R1 to R3]

Added 2026-11-10 with the redesign (`30-roadmap.md`).

**Measuring the laptops** [V2, first]. Every render number above was taken in a software renderer, good for ratios only; the one real number is the owner's laptop on the concept viewer (about 100 fps on Ultra, `v1-wave-notes.md`). Kat's laptop, the one Medium is promised on, has never been measured. So before any V2 art lands:

- Settings gains **Measure this laptop**: it runs the perf script (`__qoti.perf()`: pan, orbit and zoom for 10 s, rest for 10 s, on each preset with the light at 11:00, and on Medium and High again at 22:00, since V2's acceptance is a night one) in the valley on screen and in the village and town showcases, shows the table with each row's hour, and offers Copy.
- The table is saved with the valley for that seat (`/api/valleys/:id/perf`, outside sim state, last three runs a seat), with the browser, the screen and the build, so either player can export it and a build session can be handed it. `docs/playtests/V1.md` takes the first two runs.
- V2X, V3X and V4X each record both laptops' tables here, before and after. A row that fails on Kat's laptop on Medium is cut back before the wave ships: the frame budget is the floor (P50).
- [P13] Between measurements, ordinary play measures itself: every frame's interval goes into a small histogram (buckets at 8, 12, 17, 20, 25, 33, 50, 67 and 100 ms, and slower) for the preset on screen and what the frame drew (moving, still or idle), and every five minutes of play, on a preset change or when the page goes, the histograms go to the valley with the build, the GPU string, the screen and the pixel ratio (`app/frameSampler.ts`, the reports route in `21-networking-and-saves.md`). A frame costs a comparison and two increments; a gap over a second (a hidden tab) is not a frame; fewer than 300 frames are not sent. Settings, **Share frame times**, turns it off; a browser run by a test harness sends none. `npm run notes` (`docs/ops/notes.md`) puts both laptops' samples in a table beside the Measure this laptop runs.
- [V4.0] Each row with a still-frame cache (Medium, High, Ultra) ends with a still part: back at the scene's own view, 3 s in which every frame draws the still frame again (a shadowless static change each frame, so the shadow map stays), the table's last column (`Still frame GPU ms (avg / p95), draws`). It is what each sample of V4's refinement adds to a resting frame, near enough. A whole run takes about eight minutes.

**As built (V2A, 2026-11-12), night with the light map**: the map and the 32-light loop it replaces on the same build (`?debug&lights=loop`), at 22:00 with the sim held, in the build container's software renderer (SwiftShader: ratios only, a handful of frames a phase): `QOTI_CHROMIUM=/opt/pw-browsers/chromium QOTI_FIXEDRES=1 QOTI_HOLD=1 QOTI_HOUR=22 QOTI_PRESETS=medium,high node apps/client/e2e/v2-perf.mjs grown village town`, and again with `QOTI_QUERY=lights=loop`. Moving GPU ms (avg / p95), map against loop: Medium, the village 846 / 1531 against 973 / 1587, the town 1151 / 2168 against 1145 / 2143, the grown village 1057 / 2035 against 1061 / 1978; High, the village 2683 against 2909, the town 3301 against 3312, the grown village 2824 against 2832. So a moving night frame costs no more with the map than with the loop, within the software renderer's noise, and less in the village of 130. Moving frames add no pass (the map is drawn only on a frame a light changed, outside the scene pass); draws stay at 131 to 141 on Medium and 170 to 192 on High (budgets 300 and 450). A redraw of 470 to 570 discs (the grown village and the village of 130) is two draws and took 0.4 to 2.4 ms in software as a rule and up to 9 ms while the shared container was busy, with the GPU's time included (`?debug` waits for it), the first one with its programs' compile 18 to 41 ms; at rest with the sim held, neither night drops the still frame or renders the shadow map. The laptops' 22:00 rows (Measure this laptop, Medium and High) against `docs/playtests/V1.md`'s before tables are V2X's to take.

**As built (V2X, 2026-11-12), the merged wave in software**: V2A, V2C and V2B merged, the readers on one curve, decor with a far level kept in view far off, then the master's round (pools, amber lamplight, calmer crowns, softer smoke), measured from a production build of `a6ee677` (`vite preview`) in the build container's SwiftShader, so every millisecond is the CPU doing the GPU's work (ratios at best, the container shared); draws and triangles are real. Before is V2.0's table above (the wave notes, Before numbers).

Medium, sim held, on the first after build (`1f7d728`, before the master's round; `QOTI_FIXEDRES=1 QOTI_HOLD=1 QOTI_PRESETS=medium node apps/client/e2e/v2-perf.mjs`), after against before:

| Scene | Moving GPU ms avg (after / before) | Draws (after / before) | Triangles (after / before) | Rest: moving / still / idle, shadow renders (after) |
|---|---|---|---|---|
| hamlet | 963 / 1277 | 66 / 71 | 0.19 M / 0.27 M | 0 / 1 / 16, 1 |
| village | 938 / 1591 | 135 / 141 | 0.27 M / 0.28 M | 0 / 6 / 0, 6 |
| town | 909 / 407 (V2.0's distrusted number) | 102 / 97 | 0.35 M / 0.31 M | 0 / 1 / 7, 1 |
| grown | 1307 / 1455 | 132 / 128 | 0.45 M / 0.40 M | 0 / 3 / 0, 3 |

Every preset, sim running, on the final build (`QOTI_FIXEDRES=1 node apps/client/e2e/v2-perf.mjs`): moving GPU ms avg, draws and moving triangles after (before):

| Scene | Low | Medium | High | Ultra |
|---|---|---|---|---|
| hamlet | 727, 58, 0.05 M (877, 72, 0.05 M) | 2025, 84, 0.29 M (1952, 75, 0.21 M) | 2230, 79, 0.58 M (3306, 91, 0.78 M) | 2297, 110, 1.26 M (no frame) |
| village | 1007, 133, 0.24 M (1139, 119, 0.22 M) | 2346, 188, 0.41 M (3093, 190, 0.34 M) | 4375, 225, 2.50 M (4549, 224, 1.99 M) | 3818, 358, 4.54 M (no frame) |
| town | 1218, 109, 0.34 M (1388, 83, 0.31 M) | 3224, 169, 0.71 M (no frame) | n/a, 181, 4.03 M (n/a, 88, 0.68 M) | 5520, 292, 4.33 M (no frame) |
| grown | 1164, 123, 0.36 M (1384, 112, 0.26 M) | 2774, 214, 0.80 M (n/a, 183, 0.56 M) | 4015, 201, 1.78 M (5796, 213, 2.05 M) | n/a, 374, 5.41 M (a partial frame) |

Every row is inside its draw and triangle budget (Medium 300 and 3 M, High 450 and 6 M, Ultra 450 and 12 M); the most is the grown village on Medium (214 draws, 0.80 M) and on Ultra (374 draws, 5.41 M). What V2 adds on Medium is the meadow carpet (60 to 100 k triangles at the default camera), the dabbed crowns and, from V2X, far decor (the grown village's wide shot: 0.51 M against 0.45 M, 182 draws against 166); the master's round took dabs out again (the village of 130 on Medium, 0.55 M on the first after build, 0.41 M on the final).

Night, Medium, 22:00, sim held, the light map against the 32-light loop on the same build (`QOTI_HOUR=22 QOTI_HOLD=1 QOTI_PRESETS=medium ... grown village town`, again with `QOTI_QUERY=lights=loop`), moving GPU ms avg / p95:

| Scene | Light map, final build | 32-light loop, final build | Earlier pairs (map / loop, avg) |
|---|---|---|---|
| grown | 1205 / 3086 | 1549 / 2876 | 1486 / 1287 |
| village | 987 / 2386 | 1123 / 2795 | 1304 / 1126, and a loop run of 986 |
| town | 1024 / 2980 | 349 / 422 | 709 / 371, and a loop run of 1247 |

In software the two nights cannot be told apart: the map was cheaper on the final build in the grown village and the village of 130 and dearer in the first pair, and the town's loop rows swing from 349 to 1247 ms between runs of the same build (the cheap frames V2.0 distrusted). V2A's own two pairs found them level. So the laptops' 22:00 rows decide the night acceptance and the loop's retirement.

**The rest check** (`tools/measure/rest.mjs`): a static layer that changes every frame at rest would keep the still frame redrawing with nothing on screen to say so. With the sim held, the grown village on Medium at 22:00 changed nothing in 40 s after a four-minute settle; with the sim running, the town on Low changed three times in 40 s (two buildings the sim was building, one lamp). The rests in the tables above end in still frames because one software frame spans most of the 10 s rest, which on a laptop is a fraction of a second of settling.

**The owner's laptop, after V2** (2026-11-15, Apple M4, Chrome 156, 1512 x 982 at 2x, the live build; the full table is in `docs/playtests/V2.md`): Medium holds its 12 ms moving budget, 5.7 to 7.6 ms GPU by day and 6.8 to 10.1 ms at night (the town's p95 21 ms at night); Medium's idle frame takes about 5.6 ms by day and about 10 ms at night against the 4 ms budget, and High's moving frame 13.6 to 18.4 ms by day and 16.2 to 25.6 ms at night. Draws at most 165 and triangles at most 2.31 M. The pattern array took 50 ms at load. Night costs more than day most at rest (about 4.5 ms an idle frame), where only the moving layers and the final pass (with its bloom, on at golden hour and night since V1) draw; the run with `?debug&lights=loop` on the same laptop says how much of it is the light map. The owner found buildings a little bright at night: lit panes now glow at 1.7 times their candle color (2.4 before, as flames still do) and walls take lamplight at 0.65 (0.8 before).

**The owner's laptop, after #41** (2026-11-15, the same M4, `docs/playtests/V2.md`): Medium's idle frame at night now takes what it takes by day (5.0 to 5.8 ms GPU, against 9.6 to 10.1 before #41 and 4.9 to 6.0 by day); moving, 5.4 to 6.1 ms by day and 8.1 to 8.5 at night. Against the 32-light loop on the same build (`?debug&lights=loop`) at 22:00 the light map is cheaper moving (Medium 8.1 to 8.5 ms against 8.6 to 9.3; High 19.1 to 20.1 against 20.7 to 24.9) and no dearer at rest, so on this laptop the night acceptance holds. The loop's retirement waits on Kat's laptop's pair of runs.

**Still to come**: Kat's laptop, deferred by the owner on 2026-11-15 (Measure this laptop on the live link, and again with `?debug&lights=loop`), which decides the night acceptance on the weaker laptop, the idle budget there, the carpet's reach per preset and the 32-light loop's retirement; until then the loop stays behind its debug switch, which costs nothing unless asked for. No before table was ever taken on either laptop: V2 shipped first, and the loop stands in for the night before it.

**Budgets** for what the redesign adds, on the weaker laptop on Medium unless a preset is named, all *(tune against the measured tables)*:

| Metric | Budget |
|---|---|
| Moving frames [V2 to V4] | no new full-screen pass; the 12 ms GPU and 300 draw budgets above stand |
| Night with the light map [V2] | a night moving frame costs no more GPU time than the 32-light loop it replaces, on the same scene; redrawing the map under 2 ms, one instanced draw, only when a light changes. *R3F*: the lamplighter's round holds it: lamps reached between two frames redraw the map once, each lamp one still frame and no shadow render (`r3f-walk.mjs`: 0.20 to 0.40 ms in software, 573 discs) |
| Painted green [V2] | trees and meadows within 0.5 M triangles in the village scene; opaque geometry only |
| Dressing [V3] | 0.3 M triangles and 12 draws, inside the decor detail distance |
| Endpaper map [V3] | redrawn in a worker in under 150 ms, never on the main thread; no scene draw while it shows in full |
| Rest-frame refinement [V4] | each sample frame within 12 ms; idle back within 4 ms once settled; settled inside 0.6 s on High at 60 fps |
| Trade choice and growth [R1] | under 2 ms a night at City scale (R1B's `growth night` bench line: 2,000 residents, a City's mix of specialized buildings, after 15 warm nights; flatTown's own mix, ten times as many specialized buildings, is reported beside it. Measured 2026-11-12: 1.3 to 1.6 ms, and 1.6 to 2.1 ms for the stress mix. R1X, after its two speed rounds, in this container with nothing else running: 1.39 and 2.22 ms in two runs of the same build, 1.34 and 1.35 for the stress mix; R1F's stricter `r1 growth night` (a town short of every good, so every bar scores every trade) 2.56 and 2.45 ms, still over; the owner moved it to R2's bench work, read on a reference laptop (2026-11-15). On R1X's final build: the growth line 2.02 and 1.72 ms, the stress mix 1.43 and 1.34, the stricter scene 1.82 and 1.67 ms, the carrier 0.34 and 0.38 ms, so the container's swing straddles the budget from run to run) |
| The carrier [R1] | under 0.5 ms a day (R1A's `carrier R1A` line, the heaviest visit at City scale. R1X, same two runs: 0.34 and 0.58 ms; R1F's `r1 carrier day` 0.52 and 0.85. The container's timings swing by half from run to run of the same build, so read the laptop's: `npm run bench` on a reference machine decides. P12: the visit also builds the trade page for `balances.updated`, about 0.03 ms of the day; in the container `r1 carrier day` reads either about 0.47 or about 0.65 ms from run to run, with the page and with it switched off alike. 2026-12-21: `r1 carrier day` is the best of three runs, each its own warm world, since one run's median moved from 0.39 to 0.58 ms over eight runs of unchanged code on one machine; a regression still fails, as even the best run is then slow) |
| The place pass [R2] | 1 ms an hour at Village scale, 3 ms at City scale |
| Planning the round [R2] | under 0.4 ms a tick for 2,000 residents between 17:00 and 17:30 |
| The inn's guests planning [I4] | under 0.2 ms for the one pass at 18:00 with a full inn, at City scale with every grown-up out (I4E's `guests planning` bench line: 0.08 to 0.10 ms measured in a cloud container, the residents' plans counted afresh inside the timed pass) |
| Gaps, supplies, masters, the Town Book [R2, R3] | under 1 ms an hour together |
| Follow the thread's counts [R3] | the busiest hour's writes (the 18:00 baskets and the hour's deliveries) under 1 ms, the midnight halving under 0.5 ms, and one Thread (an inspector's worker request) under 4 ms, at City scale on a table full to the bound (R3D's `r3d threads` bench line) |

**V3's headroom** [V3.0 records the before, V3X fills the laptops]. Worst moving scene per preset on the grown village (`v3-perf.mjs`, 11:00, sim running; `docs/build/screenshots/v3-before-perf.md`), against V2X's table, with the laptops' columns for V3X:

| Preset | Budget (draws, triangles) | V2X, worst moving | V3.0 before, worst draws | V3.0 before, worst triangles | V3X after | Owner's laptop, night GPU ms | Kat's laptop, night GPU ms |
|---|---|---|---|---|---|---|---|
| Low | 300, 1.5 M | 133, 0.36 M | 179 (far240) | 0.45 M (street) | 124 (street), 0.58 M (far200) | waits on Measure this laptop | waits on Measure this laptop |
| Medium | 300, 3 M | 214, 0.80 M | 231 (far240) | 0.63 M (far240) | 167 (village), 0.69 M (village); 22:00: 167, 0.82 M (village) | waits on Measure this laptop | waits on Measure this laptop |
| High | 450, 6 M | 225, 4.03 M | 266 (far120) | 2.23 M (far120) | 194 (village), 2.48 M (village) | waits on Measure this laptop | waits on Measure this laptop |
| Ultra | 450, 12 M | 374, 5.41 M | **479 (far120), over** | 6.79 M (far120) | 366 (far120), 7.06 M (far120): inside | waits on Measure this laptop | waits on Measure this laptop |

The far scenes are new in V3 (V2X measured no camera past the grown village's wide shot), so they set the worst rows; Ultra's far120 is over its draw budget on `main` before any V3 change, and is V3C's and V3X's to bring under. V3.0 adds no draw and no triangle (its two layers draw nothing).

*As built (V3X, 2026-11-16)*: `docs/build/screenshots/v3-after-perf.md`, the same method in the same container (software renderer: draws and triangles only). Every scene on every preset is inside its draw and triangle budget, moving and at rest; Ultra's far120 is back inside (366 of 450 draws, after V3C joined the ground and water by block). The far views are no longer the dearest: from 240 tiles the map draws alone (1 draw a frame under it; the table's 8 to 14 on Low, Medium and High are means over a path that zooms in and out), and the worst rows are the village's on Low to High. Dressing: one draw, about 2,300 triangles at the street and village cameras (V3A's A/B), against 12 and 0.3 M; the horizon one draw, about 1,600 triangles. The endpaper map draws in its worker in 34 to 117 ms at 2048 (V3D's runs), under 150 ms, and never on the main thread. What the far camera still pays for (the shadow pass, Ultra's second still pass for the AO, nature, trees and decor per chunk) is inside the budgets and left for V4, whose subject is the still frame. The laptops' GPU columns wait on Measure this laptop on the live link (`docs/playtests/V3.md`); the Medium rows must hold 12 ms GPU moving and 4 ms idle on Kat's laptop.

**V4's before** [V4.0 records it, V4X fills the laptops]. V4.0 changes nothing on screen (`v4-shots.mjs` against `main`: every static pixel the same), so its branch is the before. In the build container's software renderer (`v4-perf.mjs street village far120`, the grown village, 11:00, the sim paused, 1440 x 900; `docs/build/screenshots/v4-before-perf.md`), draws and triangles moving and of the still frame (the measure's new still part: every frame drawing the still frame again, at the scene's own view), against Medium's 300 and 3 M and High's and Ultra's 450:

| Preset | Moving draws, triangles (street / village / far120) | Still frame draws (street / village / far120) | Still frame against a moving frame, software ms |
|---|---|---|---|
| Low | 128, 0.56 M / 103, 0.33 M / 91, 0.37 M | n/a (no still-frame cache) | n/a |
| Medium | 161, 0.87 M / 214, 0.75 M / 134, 0.53 M | 153 / 205 / 134 | 0.91 to 0.97 |
| High | 130, 1.14 M / 199, 1.81 M / 209, 1.89 M | 129 / 199 / 206 | 0.93 to 1.11 |
| Ultra | 127, 1.25 M / 186, 2.11 M / 202, 3.84 M | 219 / 323 / 350 | 1.07 to 1.35 |

What it says for V4A: a still frame costs about what a moving frame costs (the static scene at the still ratio plus the idle pass), so a sample frame of the refinement is a moving frame's worth of work, each one at rest; on Ultra it is more, since the still frame draws the static scene twice (the AO's normal pass), and 350 draws at far120 leaves 100 of the 450 for anything a sample adds. Settling today is two frames (the move, then the still frame) on every preset with a cache. The milliseconds are ratios only; the laptops' Still frame column decides the counts (`docs/playtests/V4.md`): on Kat's laptop on Medium a sample frame must fit 12 ms GPU and the idle frame return within 4 ms once settled. The laptops' runs wait on the owner and Kat (`docs/playtests/V3.md` for V3's after, which is also V4's before for moving and idle frames).

*As built (V4A, 2026-11-23)*: `docs/build/screenshots/v4-v4a-perf.md`, the same method on frozen builds of the P3C base (`3612826` before; V4A on it, with refinement and with `?debug&refine=0`). The laptops' tables in `docs/playtests/V4.md` are still empty, so the counts stand on this table and the budgets: on Kat's laptop on Medium a sample frame must fit 12 ms GPU (the governor's `SAMPLE_BUDGET_MS`, measured per preset on the laptop itself, turns Medium's 8 off where it does not) and idle frames return within 4 ms once settled (the developed picture is written once into the frame's own format, so a settled idle frame is the before's); on High, its 16 samples inside 36 frames (0.6 s at 60 fps).

| Preset | Moving draws, triangles (street / village / far120): V4A; `refine=0`; before | Still frame draws (street / village / far120): V4A; before | A sample frame's draws (street / village) | Settled in frames (street / village / far120) |
|---|---|---|---|---|
| Low | 109, 0.41 M / 95, 0.28 M / 100, 0.37 M; 130, 0.55 M / 96, 0.28 M / 100, 0.38 M; 130, 0.55 M / 97, 0.30 M / 101, 0.37 M | n/a | n/a (never refines) | n/a |
| Medium | 131, 0.61 M / 214, 0.73 M / 136, 0.53 M; 132, 0.65 M / 214, 0.74 M / 136, 0.53 M; 131, 0.63 M / 214, 0.74 M / 136, 0.53 M | 156 / 201 / 136; 156 / 201 / 136 | 145 to 151 / 193 to 199 | 10 / 10 / 10 (8 samples; 0.15 s at 60 fps) |
| High | 130, 1.13 M / 200, 1.64 M / 208, 1.68 M; 133, 1.34 M / 203, 1.68 M / 211, 1.69 M; 133, 1.33 M / 203, 1.68 M / 211, 1.69 M | 129 / 198 / 208; 132 / 203 / 211 | 119 to 125 / 189 to 196 | 18 / 15 of 16 at the 60 s limit / 18 (16 samples; 0.28 s at 60 fps) |
| Ultra | 127, 1.24 M / 184, 2.06 M / 202, 3.39 M; 130, 1.58 M / 187, 2.34 M / 205, 3.47 M; 130, 1.58 M / 187, 1.98 M / 205, 3.48 M | 220 / 319 / 350; 225 / 325 / 356 | 119 to 125 / 167 to 174 | 32 samples need 34 frames (0.55 s at 60 fps); the 60 s limit cut software at 23, 11 and 10 |

What it says: moving frames cost what they did. Their draws are the before's within three, and their triangles move by up to 0.36 M from run to run of the same code (the before against `refine=0` at Ultra's village): in software a 5 s path holds one or two frames, so the column is whichever frame it caught. The code a moving frame runs is the before's, apart from one uniform-guarded lens fetch in the final pass that a moving frame skips. A sample frame draws the static scene once from the jittered camera, its own shadow pass and the fold; on Ultra it draws no AO pass (the AO is drawn once a still frame), so it draws about what a moving frame draws and fewer than Ultra's still frame, and in software it takes about a moving frame's time. Every sample frame is inside its preset's draw budget (300 on Medium, 450 on High and Ultra). High settles in 17 rest frames, 0.28 s at 60 fps, inside 0.6 s. Ultra's AO keeps its own normal pass: fed the still frame's depth it saved about 120 draws but stippled every lawn (`v4-v4a-ultra-ao-stipple.jpg`). A camera jump leaves the buildings, nature and terrain swapping levels of detail a batch a frame, each swap a static change that draws the still frame and the shadow map again (the same with refinement off); in software that runs for a minute, on a laptop for a few frames, and no sample starts until it ends. The laptops' Still frame column and V4X's after runs decide Medium's 8.

*As built (V4X, 2026-11-24)*: `docs/build/screenshots/v4x-perf.md`, the same method on the merged head (V4.0, V4A, V4B, V4C, `main` with P3A, and V4X's fixes), with refinement and with `?debug&refine=0` on that one build. Moving frames still cost what they did: on every preset and scene the moving draws and triangles sit at or under the before's (Medium 119, 0.54 M / 173, 0.63 M / 116, 0.49 M against 161, 0.87 M / 214, 0.75 M / 134, 0.53 M; High 97, 0.77 M / 199, 1.65 M / 207, 1.69 M against 130, 1.14 M / 199, 1.81 M / 209, 1.89 M; Ultra 101, 0.89 M / 183, 2.06 M / 200, 3.39 M against 127, 1.25 M / 186, 2.11 M / 202, 3.84 M), with the run-to-run spread V4A measured. The still frame draws what it drew (Medium 153 / 205 / 135, High 129 / 197 / 191, Ultra 219 / 317 / 343). Medium settles in 10 frames on all three scenes and High's street in 18 (16 samples); High's village and far view and Ultra reach the script's 60 s limit in software, as in V4A's run. The one look change that adds geometry is the lot pad's ease (`surface.ts`, `pinReach`): the terrain layer draws 81,697 triangles at the street camera against 77,878 before it and 110,169 at the village camera against 105,241 (about 5% of the terrain, 0.5% of the frame), and a terrain chunk dense with pads builds about 1.4 times as long (3.2 to 4.5 ms in Node on a synthetic one; edits rebuild only the chunks they touch), while a chunk in open ground costs what it did (the surface cache reads the pins in a ring round its block, so the chunk's margin keeps the fast path: `surface.test.ts`'s whole-valley median 1.48 ms against the base's 1.60 in this container). A capture with samples is one scene pass and one sun shadow pass a sample, drawn in one frame at rest (spread over frames, walking residents and smoke would ghost in the mean); book pictures ask for 8 once per page, and none where resting frames do not develop. The laptops' tables, as it is and with `refine=0`, wait on the owner's and Kat's runs (`docs/playtests/V4.md`, After V4); until then Medium keeps its 8 samples on the governor's word (a laptop whose sample frames take over 12 ms GPU develops none).

*As built (V5A, 2026-12-22), buildings in the Age of Steam.* The same container and method (`QOTI_MOVE=5 QOTI_REST=5 QOTI_STILL=2 QOTI_HOLD=1 node tools/measure/perf.mjs street village`), the grown village on the hub before the cycle, and on the cycle's build drawn as the Old Age and as the Age of Steam (`QOTI_QUERY='era=steam&style=steam'`: every building in its Steam set, grown homes as Brick Terraces and Stucco Crescents). Moving draws and triangles, the still frame's draws in brackets:

| Scene | Preset | Hub before | Cycle, Old Age | Cycle, drawn as Steam | Budget |
|---|---|---|---|---|---|
| street | Low | 123, 0.49 M | | 142, 0.47 M | 300, 1.5 M |
| street | Medium | 223, 1.58 M (217) | 213, 1.61 M (147) | 223, 1.59 M (223) | 300, 3 M |
| street | High | 220, 1.94 M (219) | | 218, 1.95 M (219) | 450, 6 M |
| street | Ultra | 212, 4.17 M (153) | | 212, 4.18 M (153) | 450, 12 M |
| village | Low | 125, 0.48 M | | 106, 0.48 M | 300, 1.5 M |
| village | Medium | 206, 0.96 M (238) | 242, 1.51 M (242) | 246, 1.24 M (243) | 300, 3 M |
| village | High | 251, 2.94 M (252) | | 252, 2.94 M (253) | 450, 6 M |
| village | Ultra | 221, 4.81 M (408) | | 230, 4.82 M (410) | 450, 12 M |

Every row is inside its budget, and a town drawn as Steam costs what the Old Age does: a Steam home's taller floors and sash grid stay inside the row budgets (a block of 24 joined Steam homes is 40,094 triangles near and 2,078 far against 70,000 and 3,000; no row home passes 150 far), and buildings are a small share of a frame's triangles beside trees, meadow and decor. The village on Medium read 0.96 M, 1.51 M and 1.24 M in three runs of the Old Age and Steam: a 5 s path holds two or three frames in software, so the frame sampled differs, as V4A found. The laptops' numbers wait for the playtest evening.

*As built (V7, 2026-12-23), poster paint and the pen.* The same container, 1280 by 800 (`QOTI_SIZE=1280x800 QOTI_PRESETS=medium QOTI_MOVE=12 QOTI_REST=6 QOTI_STILL=4 QOTI_HOLD=1 node tools/measure/perf.mjs village`), `main` before the cycle against the cycle's build:

| Village, Medium | Before | V7 | Budget |
|---|---|---|---|
| Moving, software ms (p95) | 828 (1,228) | 1,023 (1,434) | |
| Moving draws, triangles | 159, 0.63 M | 167, 0.75 M | 300, 3 M |
| Still frame, software ms | 1,458 | 1,518 | |
| Still frame's draws | 242 | 269 | 300 |
| Idle, software ms | 63 | 72 | |

Draws and triangles are inside the budget. The milliseconds are a CPU doing a GPU's work: an earlier pair of runs read 931 against 980 moving and 1,262 against 1,647 still, so take a moving frame as 5 to 25 percent dearer, a still one as up to 30 (once a rest) and an idle one as about one more texture read (the pen's line sheet). What a moving frame pays for is the ground's washes (value noise, four hashes a look, about ten looks a pixel of grass) and the pen's five depth reads. If a laptop minds, the first thing to try is that noise from a small tiling texture, which `main`'s ground would gain from too; the second is the line sheet at half size. The laptops' own numbers (Settings, Measure this laptop) decide, and the Medium rows must still hold 12 ms GPU moving and 4 ms idle on Kat's.

**The lanes test** [R1 records it, R2 enforces it]. P2 becomes a bench assertion. `npm run lanes -w @qoti/bench` plays each bench seed for 70 days three ways: both lanes, the Hearth's advisors off, and the Ledger's off after founding (no new zones, specialized buildings or streets; the carrier on its defaults). From R2 it fails unless each one-lane town ends with at most three quarters of the residents of the town played by both, and no more than half its Craftsfolk households. The Ledger's advisor places no decor and the Hearth's zones nothing, so neither can stand in for the other. On 2026-11-10, before the redesign, the Hearth-off town ended with 106% (willow) and 84% (hazel) of the residents (`19-evenings.md`).

*R1X's run (2026-11-15, recorded, not enforced)*: residents and Craftsfolk households at day 70, and the percent of the town played by both:

| Seed | Both | Hearth off | Ledger off after founding |
|---|---|---|---|
| willow | 113, 7 | 191 (169%), 0 | 29 (26%), 0 |
| hazel | 106, 0 | 198 (187%), 0 | 24 (23%), 0 |
| oak | 171, 0 | 159 (93%), 0 | 30 (18%), 0 |
| birch | 91, 0 | 108 (119%), 0 | 22 (24%), 0 |

The Ledger-off towns would pass R2's rule on every seed; the Hearth-off towns would fail it on every seed (93 to 187%): without the Hearth's decor and plans a town spends its timber and builders on homes and on three seeds grows faster, though it reaches no Craftsfolk (charm 25 is the Hearth's). R2's evening round is where the Hearth must start to matter for growth. (The lanes runs use the lanes script's own options, so their both-lanes towns differ from `npm run targets`. The both-lanes runs took 86 to 142 Ledger decisions in 70 days.)

*R2E's run (2026-11-16, enforced: `npm run lanes` exits 1 past either bar)*: on R2.0's stand-ins nobody goes out and the seeds stand where R1X left them (Hearth off 145 to 172% of the residents, Ledger off 21 to 32%). On a trial merge with R2A to R2C and R2F the Hearth starts to matter for growth: oak's Hearth-off town ends at 56% (pass), willow's at 66% with R2A to R2C alone, and every one-lane town has no Craftsfolk while the both-lanes towns have 2 to 8 households; willow (110%), hazel (135%) and birch (153%) still fail on residents. The tables are in `docs/build/cycle-r2e-bench.md`, As built; R2X tunes against them.

*R2X's run (2026-11-17, the wave merged and tuned)*: passes on every seed. Hearth off ends at 38 / 48 / 33 / 64% of the both-lanes town's residents (willow, hazel, oak, birch) and Ledger off at 21 / 30 / 19 / 39%; no one-lane town has a Craftsfolk household, while the both-lanes towns have 2 to 9. What carries it is the master's ruling of 2026-11-16: past 16 households newcomers come only as fast as fair evenings send folk out (`19-evenings.md`, As built (R2X)). The Ledger sent 91 to 132 commands in 70 days with raids on (willow's watch target had turned 2, 4, 2, 4 eleven times, putting it at 153 until the autoplayer gave it slack).

**Decisions, not chores** [R1]. The bench counts the autoplayer's commands by kind and fails if the Ledger needed more than 150 in 70 days or used a pause to balance labor (`13-ledger.md`, Tuning targets). The count before the redesign was about 700, 261 of them pauses and 321 order changes. *With the Town (I4X)*: a pair that goes on for its Town inside those 70 days sends 93 to 193 (over the limit on three of six seeds, `13-ledger.md`, What holds). The limit was set when a Village was the top; whether to read it to the Village's seal or to raise it for a Town is the owner's to say, and until then `npm run lanes` fails on it.

## Tests

| Layer | What | Where |
|---|---|---|
| Sim unit | every command (validate and apply), every system, rules, worldgen properties (river spans the map, start area flat, deposits present), serialize round trip, migrations | `packages/sim/**/*.test.ts` |
| Determinism | golden scripts (seed, settings, turns) replayed twice in Node must give identical hashes; the same script in a browser worker (Playwright) must match the Node hash | `packages/sim/test/golden/`, `apps/client/e2e/determinism.spec.ts` |
| Content | unique ids, valid references, sane values; every art kit id exists | `packages/content`, `apps/client` |
| Protocol | RoomCore with fake connections: ordering, `sys.*` injection, empty turns, snapshots and pruning, desync and version flows, limits | `packages/protocol` |
| Client unit | road route proposals, mirror patching, ghost validity equals sim validation (property test) | `apps/client/src/**/*.test.ts` |
| End to end | two browser contexts on the dev server: create, invite, join, both build, both see the same thing, hashes match, reload and catch up, pause from one pauses both | `apps/client/e2e/` |
| Visual review | gallery screenshots at fixed seeds, uploaded as CI artifacts (no pixel assertions) | `apps/gallery/e2e/` |
| Playability (P1) | the dead-end hunt: `npm run audit -w @qoti/bench` plays several seeds through a year and one through the Village chapter, watching for no builders, a building idle for want of an input a whole season, a wish nobody could grant, a festival that never started, a standing order never filled (`HealthWatch`, read-only), and reports wishes offered and never granted; the repo tests check statically that every player command has a sender in the client, every removable building can be placed again, and every wish, goal, guide step and plaque can be met by content | `tools/bench/src/audit.ts`, `test/every-command-has-a-sender.test.ts`, `packages/sim/test/p1/` |
| Playability, from the redesign | the audit's health kinds follow the new rules: a business without its raw good for a whole day while its family's rule lets the carrier buy [R1]; a site waiting on a good nothing will bring (`site-unsupplied`; R2X: the carrier's case only after two visits the treasury could pay for brought none, since Food and Fuel load first and a full cart brings a site's Materials the next day) [R1]; a demand bar lit for a season while suitable land is zoned and free [R1]; a bar that says a lot is free and waiting three days running with nothing started on one (`growth-wait-broken`, P2: the pass must start the lot or say why not) [R1]; a built building nobody can walk to (`building-cut-off`, R2X: a lot that grew across a garden bed's door; decor that blocks walking may not shut a door in either: build.place, project.start, decor.place, decor.placeRun and decor.move answer CUT_OFF, and the ghosts agree) [R2]; a town whose growth waits on its evenings with neither the Homes bar's reason nor a gap saying so (`growth-waits-unseen`, R2X) [R2]; a gap that no command could close, a place nobody can reach, Treats that never sell where folk come, a tier no town can reach, a garden lot built on [R2, as built by R2E: `gap-dead-end` (and R2C's `gap-unmeetable`, a kind whose closing piece the town cannot build at all), `place-unreachable`, `treats-unsold`, `tier-unreachable`, `garden-grown`]; the autoplayer itself stuck on one refused command five days, or leaving a stocked Hearth site of its own un-nudged a working day from Village rank [R2E]; a supplied piece that can never be supplied, a master's good with no shelf to sell from, a Town Book page content cannot produce [R3]; the hands spiral (`hands-spiral`, P3A: food under three days in hand and food jobs open at two midday looks running, while hands work past the first at workplaces that do not feed the town, or three sites wait with the Homes bar naming no lever) [P3A]; households that missed breakfast two mornings running while the shelf nearest their door holds at least as many food units as everyone who shops there still lacks for tomorrow (`meals-missed`, P3A: food in reach that nobody eats; a shelf too thin for its queue is a shortage, which the Ledger's food and `meals-unpaid` lines name, not a dead end) [P3A]; and, for the autoplayer itself, an action the planner holds back on five separate days (`heldActions`, beside R2E's `stuckCommands`; P3A: willow's herbalist was sent to one spot by a door every visit for 70 days, so no household reached Craftsfolk) [P3A]. From P3A the audit plays every seed a second time as a newcomer pair (`autoplay` with `newcomer: true`, `tools/bench/src/newcomer.ts`: workplaces first, Homes zoned on the third morning, the bars answered every three days in a lump, no places for the first five evenings, several sites at once and no labor sums), since the tuned autoplayer never meets the spiral a person does; `npm run newcomer -w @qoti/bench` prints its hands, jobs, food, hunger by cause and how long the first sites took. The static achievable check covers every wish, twist, guide step, gap and page. P7 (the merge's hunt): a Village project's site counts as stalled only once its goods are in and nobody has called a work day for two days, since a called day waits out the festival, the County Show and storms by design (`site-stalled`); and the autoplayer never sets a building down where the walk grid shuts every way to its door, decor included (`findSpot`, and the planner refuses such a spot from any advisor), as the sim's own reach check ignores decor | `tools/bench/src/audit.ts`, `packages/sim/test/` |
| Playability, from the Town | [I4H] the audit plays a third kind of run: the Town fixture (`apps/client/src/app/fixtures/town.qoti`) resumed for twelve days, since no bench seed reaches a Town in the audit's year. Seven health kinds watch what a Town can get stuck on: a Charter goal no town at that rank can meet (`goal-unmeetable`), a contract offered or taken on whose goods the town has neither held nor made for a day (`contract-unmeetable`), an engine a day without coal although the pass is open, the carrier may bring it and the treasury can pay (`engine-cold`), a district policy with nothing in it to act on (`policy-idle`), a restyle three days short of a material nothing brings (`restyle-starved`), a guest with no room, or two evenings with nowhere to go (`guest-stranded`), and a pattern hinted at that content cannot produce (`pattern-unproducible`). I4X's own hunt added two: a contract taken on whose goods the page says the town could load and of which the cart takes none for three days (`contract-unsent`), and, in any town, a building whose hands have worked five days and made nothing, with no word on it to say why (`works-in-vain`: Lodges had planted saplings past the ground they counted, and planted for ever); and, in any town, a tenth of the homes without breakfast two mornings running while a day's eating stood at full makers' doors or golden in the fields (`food-uncollected`: the town grew it and nobody fetched it). `npm run outcomes` ends with the Town's own rows: the claim day and what held it back, its breakfasts (no morning from the claim with a tenth of the homes without), each flow of money, a Town played on for a year, and one scripted scene per system (contracts, guests, Old Town, policies, a restyle, smoke, the trial) | `packages/sim/src/view/healthTown.ts`, `packages/sim/test/health/town.test.ts`, `tools/bench/src/{audit,townOutcomes,townScenes,townRecord}.ts` |
| The lanes test, decisions not chores | see the redesign section above | `tools/bench/src/lanes.ts` |

## CI

GitHub Actions on every pull request and on `main`: install (cached), typecheck, lint, the unit tests' fast tier, build, bench (fails on sim and worldgen budgets); beside it, the unit tests' long tier in a job of its own, and end-to-end (Chromium) in eight shards. The two tiers (P13, `vitest.config.ts`): `npm test` runs every test but the long ones in three to four minutes on a four-core machine; `npm run test:long` runs the `*.long.test.ts` files and the tests tagged `long`, which play the sim for days, seasons and years or sweep seeds. Nothing runs in only one place: CI runs both on every pull request. `npm run e2e:smoke` runs the end-to-end tests tagged `@smoke` (solo, co-op, determinism, the menu, the hamlet, the guardrail, resilience, reports). Artifacts: Playwright report, gallery screenshots, bench report. A deploy job on `main` runs when Cloudflare secrets are configured. The browser tests draw at half the points across (`deviceScaleFactor` in `apps/client/playwright.config.ts`; `QOTI_E2E_SCALE=1` for whole pictures): without a graphics chip, most of a test's time goes into painting pixels it never reads.

**A time limit on a browser test (2026-12-21)**: a limit is there to end a test that hangs, so it has room for the slowest host CI hands out. Such a host takes up to 2.5 times an ordinary one's time over the same test, the same 2.5 the unit tests and the bench allow a slow host (`tools/measure/hostSpeed.ts`, Performance budgets above). So a limit is at least 2.5 times the test's time on an ordinary CI host, which is the test taking at most 40% of its limit there. A test that runs two seats gets 4 times its ordinary time: two browsers share the slow host's cores and fall behind faster than one (a two-seat test with 2.5 times room was cut off on a host where single-seat tests ran 1.7 times slow). The default is 300 s (`apps/client/playwright.config.ts`), and a test that takes over two minutes on an ordinary host sets its own with `test.setTimeout`. After every run the time limit reporter (`tools/measure/timeLimitRoom.ts`, tests beside it) lists the tests that passed with more than 40% of their limit used, each with the limit that would give it room. On an ordinary host those are limits to raise; on a slow one, where the whole run is long, the list is the host's. It lists and never fails a run, because one run cannot tell a tight limit from a slow host. The job's own limit follows the same rule: Playwright splits the suite by test count in file order, with a job limit of 90 minutes another shard is due when the longest passes 35 on an ordinary host. (Five shards had their longest at 26; the Town's tests and V7's picture, which the software renderer pays for in full, took it to 60, and a slow host cut it off on 2026-12-23. It is eight since, and thirty limits were raised to the room rule the same day.) Before this, the middle of three shards took 55 to 57 minutes against a limit of 75 and was cut off on three runs in five, and thirteen tests passed with less room than the rule gives (one at 108 s of 120).

## Definition of done (every cycle)

1. Every acceptance criterion in the brief is met and demonstrated by a test, a bench number or a screenshot.
2. Typecheck, lint, both tiers of unit tests, determinism and end-to-end tests pass, with no new warnings.
3. If the saved state shape changed: `SAVE_VERSION` bumped, migration and test added.
4. Budgets for the touched areas are met; numbers are in the PR.
5. Spec sections updated where behavior differs from the docs; one line in `CHANGELOG.md` under the iteration's release, a sentence a person can read (the detail goes in the cycle brief's As built); the cycle's row in `docs/build/README.md` says where it stands.
6. Anything a player will see or do differently has a line in the in-game note on what is new (`apps/client/src/ui/whatsNew.ts`, a new entry at the top dated the day it ships): what a player will notice, in Tobias's voice, never how it was built. A cycle with nothing a player sees adds nothing.
7. No em dashes in any text; UI copy follows the tone in `17-presentation.md`.
8. The playability audit runs clean (`npm run audit -w @qoti/bench`), or the PR explains each flag; a playtest problem the audit missed gets a check for its whole class (P1, `31-parallel-development.md`, Build and review loop).
9. A PR into `main` with what changed, how to try it, screenshots or a short clip for anything visual, and follow-ups. Screenshots are attached to the PR (or linked as a CI artifact), never committed: `test/repo-images.test.ts` holds the tree's pictures to a byte budget (`docs/build/screenshots/README.md`).

## Playtests

At the end of each iteration the two players play at least one evening together on the live link and fill in `docs/playtests/I<n>.md`:

- What was the best moment? What felt like a chore?
- Was anything confusing? Where did you get stuck?
- Did each lane have enough to do? Did you need each other?
- Bugs, desyncs, performance on each laptop (fps from the debug overlay).
- Three things to change before the next iteration.

## Issue labels

`bug`, `desync`, `perf`, `art`, `ux`, `balance`, `content`, `spec`, plus the iteration (`I1`) and track (`track:render`).
