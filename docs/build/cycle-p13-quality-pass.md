# P13: A broad quality pass

**Iteration**: after P12, before I4. **Wave**: serial (one master; the twelve items in order). **Branch**: `claude/inspiring-tesla-gf9j1y` (no pull request until the owner asks for one).
**Depends on**: P12 ([#87](https://github.com/evglissin-hue/city-qoti/pull/87)). **Runs alongside**: nothing.

## Goal

The owner asked for quality "in a very broad sense" and accepted twelve suggestions from a review of `main` at P12 (2026-12-19). When this pass is done the first frame shows the town, the system's words scan, there are fewer doors to hold, the town reads as a place at noon and at dusk, the title shows the game's own look, the repository is light and its tests are tiered, the code is organized by what it is, the CSS has a scale, a crash reaches the builders, the players can leave notes and frame times without a chore, and the docs tell the truth.

## Read

- `CLAUDE.md`
- `docs/spec/31-parallel-development.md` (Build and review loop)
- `docs/spec/22-quality.md` (budgets, Definition of done), `docs/spec/17-presentation.md` (the interface and the look) for items 1 to 5 and 9

## You own

Everything, for this pass, with these limits: no change to the sim's behavior or its contracts (items 3 and 8 are interface and organization only), protocol changes additive, a `SAVE_VERSION` bump only if saved state changes shape (none is planned).

## Tasks, in order

1. **Screenshots leave the tree** (item 6). Keep a curated set; a byte budget test; the rule in `CLAUDE.md`, the PR template and the definition of done.
2. **Two test tiers** (item 7). `npm test` fast; `npm run test:long` holds the simulated years; CI runs both in parallel; an e2e smoke set.
3. **A crash reaches the builders** (item 10). An error boundary, global handlers, a calm message, the report stored with the valley.
4. **Notes and frame times** (item 11). A note to the builders in two clicks, passive frame-time histograms with a Settings switch, `npm run notes`.
5. **The first frame shows the town** (item 1), **words that scan** (item 2), **the title in the game's own look** (item 5).
6. **The look** (item 4): an earthier roof range, soft smoke, a golden dusk. No frame time spent.
7. **Fewer doors** (item 3): merged books, one "what the town wants" list per lens, a badge for what is new.
8. **A type and color scale** (item 9) and **code organized by what it is** (item 8).
9. **Docs that tell the truth** (item 12): README, a changelog in releases, the board, "what is new" in the game.

## Acceptance criteria

- [ ] Each item's own check (listed in As built) passes.
- [ ] Typecheck, lint, both unit tiers, build, e2e and bench pass; the playability audit runs clean.
- [ ] Spec updated where behavior changed; `CHANGELOG.md` and the board row written.
- [ ] Definition of done in `docs/spec/22-quality.md`

## Out of scope

- Rewriting history to shrink the pack (the owner's call; As built says what it would save).
- New gameplay; anything in the sim beyond names and comments.

## As built

Filled in as each item lands.

**Screenshots leave the tree** (item 6). 3,194 pictures and one clip left `docs/build/screenshots/`; 32 stay (the V0 look reference, the V1X comparisons and C4E's village town), with the four owner shots in `docs/playtests/`, 36 pictures and 9.0 MB in all. `test/repo-images.test.ts` holds tracked pictures to 12 MB, 60 files and 1.1 MB a file; specs write theirs to `apps/client/test-results/shots/` (`SHOTS_DIR` in `e2e/helpers.ts`); the rule is in `CLAUDE.md`, the PR template and the definition of done. Every old shot is in history (`docs/build/screenshots/README.md` says how to get one back). The pack: this clone's 3.02 GiB pack holds 4,605 screenshot blobs, 2.88 GB of it; a history rewrite (the owner's call, not done) would leave about 0.15 GB.

**Two test tiers** (item 7). `npm test` runs the fast tier: every test file but the `*.long.test.ts` ones, less the tests tagged `long` (Vitest's test tags). `npm run test:long` (`scripts/test-long.mjs`) runs the long tier in two runs, the long files whole, then the tagged tests in the others, each run loading only the files it needs. The rule (in `vitest.config.ts`): a file of nothing but slow tests is named `*.long.test.ts`, so the fast tier never loads it (loading a test file costs about a second under load, through Vite's module runner); a slow test among quick ones is tagged on itself or its describe, its heavy setup in a hook, not the describe's body. Slow is a day or more of the sim, a seed sweep, or about a second and a half alone. 39 files are long, and 107 tests and describes in 64 other files are tagged; nothing was dropped or skipped. Found on the way: `p7i/rules.test.ts` and `p7i/all.test.ts` imported helpers from `p7i/sign.test.ts`, which ran the village sign's tests three times over; the helpers moved to `p7i/helpers.ts`, and `test/test-files.test.ts` now fails on any test file imported by another. Timings on this four-core container: the old single run 18 min; the fast tier 3 min 8 s (`maxWorkers: '100%'`, four workers; three gave 4 min 45 s before the tagging). CI runs the long tier as its own job beside `check` and the e2e shards. `npm run e2e:smoke` runs the eight end-to-end tests tagged `@smoke` (solo, co-op, the golden determinism script, the menu, the hamlet, the guardrail, resilience, reports).

**A crash reaches the builders** (item 10). `app/crash.ts`: the window's `error` and `unhandledrejection`, an error boundary round the app and round the game's interface (`ui/CrashCard.tsx`), and the sim worker's own error (now with its stack, an additive `worker/messages.ts` field) all report once a page, at most five, with the message, the stack, the build, the sim version, the turn and tick, the last state hash and the seat. The browser's and the network's own noise (ResizeObserver loops, cross-origin "Script error.", aborted or failed fetches, autoplay refusals) is not a crash. A passing error puts up a calm card under the top bar ("Something came loose", Carry on or Reload the valley); a fatal one stands over the valley; a worker crash leaves the session's own failure screen to speak. Reports are kept with the valley on a new route beside the perf runs (`packages/protocol/src/reports.ts`, additive; the Worker's SQLite `reports` table, the dev relay's `<id>.reports.json`, a solo valley's local storage), capped by kind and trimmed to the newest 20 crashes, 30 notes and 60 frame samples.

**Notes and frame times** (item 11). F8 (or the menu's A note to the builders) opens a slip under the top bar, from either seat: one line, Send, and the note goes with a JPEG of the view (stepped down until it fits 320 KB), the camera (`__qoti.view` puts it back exactly), the lens, the preset, the turn, tick and hash, the build and the seat; two clicks from the menu, one key. Ordinary play samples frame times (`app/frameSampler.ts`): every frame's interval into a ten-bucket histogram per preset and per scene state (moving, still, idle), sent every five minutes of play, on a preset change and when the page goes, with the GPU string, screen and pixel ratio; a comparison and two increments a frame. Settings, Share frame times, turns it off; a test harness's browser sends none. `npm run notes -- '<valley link>'` (`scripts/notes.mjs`, `docs/ops/notes.md`) writes the notes, crashes, frame tables and perf runs into `docs/playtests/notes-<date>-<valley>.md`, the pictures into the ignored `shots/notes/`. Found on the way: the first days guide's letter caught Escape and the arrow keys in the capture phase, so a field over it (the slip) could not close or move its caret; the letter now leaves a field's keys alone (`input/typing.ts`, one `isTyping` for the four places that had their own).

**The first frame shows the town** (item 1). The welcome stood in the middle of the screen, over the hamlet it describes (the coordinator's still `04-first-frame.png`: a sheet of paper over grass). The surveyor's notes now stand to the left, under a wash that clears over the town, and on the first morning, unless the player has moved the camera, the camera puts the start area in the middle of the room beside the letter (`frameTownBeside`, `CameraController.offsetFocus`, the renderer's `atStartView`). Measured at 1440 x 900, the letter's right edge at 589 px: the hall at (933, 409), the storehouse, granary, well and both cottages between x 876 and 1091; at 1280 x 800, the letter to 580 px and the hall at (981, 390). When the notes close on an unmoved view the town glides back to the middle. `e2e/first-frame.spec.ts` checks every hamlet building is right of the letter and on screen at both sizes, then the glide back; with the old placement it fails (all six under the letter). The decision on the owner's behalf: the letter stands left rather than shrinking or moving the camera alone, since a letter is read left to right and the town is what the eye goes to next.

**Words that a person says** (item 2). The trade page (`ui/panels/balancesTrade.tsx`, `tradeWords.ts`) was ten sentences a screen, each row restating its family's rule and eight of them ending "Nothing over yet.". Now the head gives the figures (Cart 19 of 20 out, the buyer's cart, what goes first) and the steward's note, in the steward's own voice ("Room to spare on the cart. Whatever we make more of, it will carry."; "Otherwise I pick, and I am partial to whatever pays."); We sell and We buy are tables, one good a row with what went (or came) and what it fetched (or cost), grouped by family with the rule said once ("Food keeps twelve days, sells the rest"), the Put first switch kept; a row's note is a few words (12 waiting for room; 110 more to be asked for by name; a baker here would save 6 coins a day); We keep is one line a reason. The Evening Edition's "the evening averaged 54 out of 100" reads "and folk came home pleased enough" (`eveningMood`, the turns where the top bar's evening words turn), and so does the edition's tally line. Swept: the season report's and the newcomers' "54% of the grown-ups" read "about half" (`shareWord`), and the Pattern Book's "Closest so far (63%)" reads "about two thirds of the way". Left as they are: the top bar's tooltips (they carry the scale beside the word on purpose), meters with their own scale, and a building's condition percent in its inspector. Word tests updated (`tradeWords.test.ts`, `balances.test.ts`, `edition.test.ts`, `r2c/edition.test.ts`, `r2c/season.test.ts`, the new `evenings/words.test.ts`).

**The title shows the game** (item 5). The painted SVG valley is gone; the title's picture is a still of the grown village from the real renderer (High, 1920 x 1080 drawn, 1600 x 900 shipped as WebP), by day (142 KB) and at dusk (63 KB), picked by the player's clock as before, bundled with the client. Menu and picture both show at about 0.9 s from navigation on the dev server; the live valley fades in over the still as it did over the painting. The stills are made by the new shots tool (`npm run shots -- stills`, `tools/shots/shots.mjs`), and a unit test keeps them small. The decision on the owner's behalf: the grown village rather than the player's own last valley, since a still must ship with the build and the live backdrop already shows the player's own town once it loads; day and dusk rather than more hours, to stay small.
