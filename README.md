# City Qoti

A cozy two-player town builder for the browser. Two players on two laptops grow a hamlet in a storybook river valley into a lively little city over many evenings. One lane is the town's heart, the Hearth: residents and their wishes, places to gather, festivals, nature. The other is its Ledger: zoning, the carrier, trade and the town's balances. They need each other, there are real stakes and no game over, and a light defense layer tests the town a few times a year. A solo valley plays both lanes.

Status (2026-12-25): the hamlet, the village and the seasons (I0 to I3), the zones-first redesign with its evening round, masters and Town Book (R1 to R3), the Town and the Age of Steam (I4 wave one, V5), the look from the Painted Miniature to poster paint, pen and enamel with its two nature rounds (V1 to V9), the features for two (E1), the Old Age soundtrack (M1) and the polish rounds P1 to P13 are merged into `main`. What is open is on the [build board](docs/build/README.md), what comes after in the [roadmap](docs/spec/30-roadmap.md), what changed in the [changelog](CHANGELOG.md).

- Spec: [docs/spec/README.md](docs/spec/README.md) (start with the [principles](docs/spec/01-principles.md))
- Build board and cycle briefs: [docs/build/README.md](docs/build/README.md)
- Agent guide and house rules: [CLAUDE.md](CLAUDE.md)

## Quick start

You need Node 22 or newer (`.nvmrc` says 22).

```sh
npm ci          # install (also generates the sim version file)
npm run dev     # local relay on :8787 and the client on http://localhost:5173
```

Open http://localhost:5173 and pick a valley:

- **Two-tab co-op, locally.** Click **New valley for two**, pick one of the three valleys and found it. The invite card shows a link; open it in a second tab, another browser profile or a laptop on the same network (use your machine's address instead of `localhost`). The second player clicks **Join the valley**. Each tab is one seat.
- **Solo.** Click **A quiet solo valley**. It runs entirely in the browser (IndexedDB), works with the relay stopped and survives a reload.
- **Continue.** The title offers the valley you played last (**Pick up where you left off**) and lists the others; the seat tokens stay in this browser only.

Controls: a middle drag or two fingers move across the valley (WASD or the arrows too), the wheel or a pinch zooms (+ and - too), a right drag turns the view (Q and E turn, F and G tilt), left click uses the current tool, R turns the piece you are placing. Space pauses, 1 to 3 set your speed, Tab swaps between the Hearth and the Ledger, Esc or a right click puts the tool down, Ctrl+Z undoes, F8 sends the builders a note with a picture of the view, and ? shows every key, the books' letters included.

Add `?debug` to the URL for the dev overlay and the `window.__qoti` test hook.

## Checks

```sh
npm run typecheck   # tsc in every workspace
npm run lint        # ESLint (with the sim determinism rules), Prettier and leftover merge markers
npm test            # Vitest, the fast tier: every area, three to four minutes
npm run test:long   # Vitest, the long tier: the tests that play days, seasons and years
npm run build       # client, gallery and a dry-run Worker bundle
npm run e2e         # Playwright: co-op, solo and determinism specs (starts its own servers)
npm run e2e:smoke   # Playwright: the smoke set, a few minutes
npm run bench       # headless sim benchmarks; fails over the worldgen and tick budgets
```

`npm test` is the one to run on every change; CI runs the long tier beside it (`vitest.config.ts` says which test goes where). The first `npm run e2e` on a new machine needs a browser: `npx playwright install chromium`.

Tools for looking closer:

- `npm run shots -- <scene ...>` draws stills of set scenes (`tools/shots/`), into the ignored `shots/` folder; pictures stay out of the repository (`docs/build/screenshots/README.md`).
- `tools/measure/` holds scripts that drive the running game and print numbers: boot time, frame times by preset, the rest check, one layer's cost, a colorblind view ([its README](tools/measure/README.md)).
- `npm run notes -- '<valley link>'` pulls what a valley kept for the builders (notes, crash reports, frame times) into `docs/playtests/` ([docs/ops/notes.md](docs/ops/notes.md)).
- `npm run tune`, `npm run audit` and `npm run lanes` (`-w @qoti/bench`): the autoplayer's day table, the hunt for stuck states, and the lanes test.

## Layout

| Path | What |
|---|---|
| `packages/sim` | Deterministic simulation: contracts, worldgen, rules, commands, systems, saves |
| `packages/content` | Game data and its types |
| `packages/protocol` | Network messages, RoomCore and storage adapters |
| `packages/art` | Procedural geometry, palette and materials |
| `apps/client` | The game (Vite, Three.js, Preact) |
| `apps/gallery` | Style kit viewer (`npm run dev -w @qoti/gallery`) |
| `apps/server` | Cloudflare Worker and the ValleyRoom Durable Object |
| `tools/dev-server` | Local relay for development and end to end tests |
| `tools/bench` | Benchmarks, the autoplayer and the playability audit |
| `tools/shots`, `tools/measure` | Stills of set scenes; scripts that measure the running game |
| `tools/audio` | The music and sounds: manifests, fetch and render scripts, and the gates every recording passes |

## Each cycle

A change ships with a line in [CHANGELOG.md](CHANGELOG.md) under its release, and anything a player will notice gets a line in Tobias's note on what is new (`apps/client/src/ui/whatsNew.ts`), which the game shows once after an update. The whole list is the definition of done in [docs/spec/22-quality.md](docs/spec/22-quality.md).

## Deploying

One time, by a human: create a free Cloudflare account, run `npx wrangler login`, then `npm run deploy`. It prints the game's URL. Details in [docs/ops/deploy.md](docs/ops/deploy.md) and [docs/spec/21-networking-and-saves.md](docs/spec/21-networking-and-saves.md#hosting). The deploy workflow here runs only when the repository holds the two Cloudflare secrets; without them it checks and skips, as it did for P12. Cloudflare's own Workers Builds check is connected to the repository as well: it has passed on `main` and failed on every other branch, so treat a merge into `main` as a deploy until someone has looked at that build's settings in the Cloudflare dashboard.
