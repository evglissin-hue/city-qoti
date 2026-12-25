# Measuring tools

Scripts, not tests: each drives the running game (or a picture of it) and prints numbers for a
person to read. The tests live beside the code and in `apps/client/e2e`; pictures for a review come
from the shots tool (`npm run shots`, `tools/shots`). Each script's header says what it needs and
how to run it.

| Script | What it measures |
|---|---|
| `boot.mjs` | Time from navigation to an interactive title menu and to the backdrop's first live frame, from a production build. |
| `colorblind.py` | A screenshot beside its colorblind simulation (deuteranopia, protanopia, tritanopia). |
| `lamp-round.mjs` | What each lamp the lamplighter lights costs the still frame. |
| `lamp-steps.mjs` | Lamps lit one at a time with the sim held, then the era turned under them: redraws, shadow renders and samples a step. |
| `layer-cost.mjs` | One render layer at a time over the grown village, so a layer's cost reads beside its triangles. |
| `mill-quarter.ts` | The evening goal and the works' output with every workshop in a mill quarter, beside the same seed as it is (headless, no game running). |
| `perf.mjs` | The perf table: moving, settling and settled frame times by scene and quality preset. |
| `rest.mjs` | The rest check: fails if a static layer keeps changing while nothing moves. |
| `side-by-side.mjs` | Two or more builds in turns: what opening the village and a frame at six views cost each, in processor time, on a machine that is busy with other things. |

Headless Chromium draws in software here, so draws and triangles mean something and milliseconds
only compare two builds. Take timings on a laptop (`QOTI_HEADED=1`).

Two modules here are imported, not run. The first is `hostSpeed.ts`, the host calibration. The unit tests that hold
code to a time budget (and the bench) time a fixed piece of work that shares no code with the game,
and hold their readings at an ordinary CI host's speed, so a host twice as slow does not fail code
that meets its budget and code that slows down still fails. The rule is in
`docs/spec/22-quality.md`, Performance budgets; its tests are in `hostSpeed.test.ts`, and the bench's
side of it is `tools/bench/src/budget.ts`.

The second is `timeLimitRoom.ts`, a Playwright reporter the end-to-end suite loads by path
(`apps/client/playwright.config.ts`). A browser test's time limit is there to end a test that hangs,
so it needs room for a slow host: 2.5 times the test's time on an ordinary one. After every run the
reporter lists the tests that passed with less room than that. It never fails a run; the rule is in
`docs/spec/22-quality.md`, CI, and its tests are in `timeLimitRoom.test.ts`.
