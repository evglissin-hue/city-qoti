# City Qoti: agent guide

A cozy two-player town builder for the browser. TypeScript monorepo: a deterministic simulation that runs in both players' browsers in lockstep, Three.js rendering, a Preact UI, and a Cloudflare Durable Object that relays commands and stores the town.

## Read only what your task needs

1. This file.
2. The three one-page files, whatever your task: `docs/brief.md` (what the game is, and what it is not), `docs/voice.md` (how it talks: lengths, banned words, ten good lines) and `docs/parked.md` (good ideas nobody is building; yours go there too).
3. Your cycle brief in `docs/build/`. It lists the spec sections you need.
4. Nothing else unless the brief says so. `docs/spec/README.md` is the index if you are lost.

## Commands

These are created in cycle C1; keep this list accurate.

- `npm ci`: install (also generates `packages/sim/src/version.generated.ts`)
- `npm run dev`: client and local relay (client on http://localhost:5173, relay on :8787)
- `npm test`: the fast tier of the unit tests (Vitest, three to four minutes; run it on every change); `npm run test:long`: the long tier, the tests that play days, seasons and years (`*.long.test.ts` files and tests tagged `long`; `vitest.config.ts` says which goes where)
- `npm run e2e`: Playwright (starts its own servers; first run needs `npx playwright install chromium`); `npm run e2e:smoke`: its smoke set (tests tagged `@smoke`)
- `npm run typecheck`, `npm run lint` (ESLint, Prettier check and leftover merge conflict markers), `npm run format`, `npm run build`
- `npm run bench`: headless simulation benchmarks with budget checks; `npm run tune`, `npm run audit` and `npm run lanes` (`-w @qoti/bench`): the autoplayer's day table, the dead-end hunt, and the lanes test with the decisions count
- `npm run shots -- <scene ...>`: pictures of named scenes of the running game for a review or a before and after (`--list` names them; needs `npm run dev`); the measuring scripts (boot numbers, the perf table, the rest check, layer cost) are in `tools/measure/`
- `npm run report -w @qoti/bench`: the evening outcomes in one table, a row per bench seed and profile
- `npm run road -w @qoti/bench`: what lies between a Village and its Town: the Charter's open goals, what keeps Settlers back, a claimed Town's books and breakfasts
- `npm run deploy`: Cloudflare deploy (needs credentials)
- `npm run notes -- '<valley link>'`: pulls the valley's notes to the builders, crash reports and frame times into `docs/playtests/` (`docs/ops/notes.md`); read them before planning a cycle after a playtest
- `npm run golden -w @qoti/sim`: regenerate `packages/sim/test/golden/i0-basic.json` (only when the script format changes)

## Layout

| Path | What |
|---|---|
| `packages/sim` | Deterministic simulation. No DOM, no Three, no network, no timers. |
| `packages/content` | Game data and its types. No logic. |
| `packages/protocol` | Network messages, RoomCore, storage adapters. |
| `packages/art` | Procedural geometry, palette, materials. |
| `apps/client` | The game: `app/`, `net/`, `worker/`, `state/`, `render/`, `input/`, `ui/`. |
| `apps/gallery` | Style kit viewer. |
| `apps/server` | Cloudflare Worker and the ValleyRoom Durable Object. |
| `tools/dev-server` | Local Node relay for development and e2e. |
| `tools/bench` | Benchmarks. |

Your brief says which paths you own. Outside them, make only small, necessary edits (a registry line, an export, an additive contract change) and list them in your PR.

## Hard rules

- **Determinism** in `packages/sim`: no `Math.random`, `Date`, `performance`, timers, `async`, `Intl`, or `Math.sin|cos|tan|atan2|exp|log|pow|hypot|cbrt` (and no `**`). Use the seeded RNG streams. Iterate arrays or Maps, never object keys. Per-good quantities are arrays indexed by good index. Every state change goes through a command. Lint enforces most of this.
- **Contracts** (`packages/sim/src/contracts/`, `packages/protocol/src/messages.ts`, `packages/content/src/types.ts`, and the client interfaces listed in `docs/spec/31-parallel-development.md`): additive changes only during parallel cycles. Never rename or remove; if you must, stop and propose it in your PR. R1.0, the zones-first contracts cycle, is the one cycle allowed to remove the chain economy's contracts (`docs/spec/20-architecture.md`, Redesign outline).
- **Registries**: add commands, systems, content, render layers, tools, lens entries, panels and art kits through their registries, one alphabetically sorted line each.
- **Saves**: any change to the shape of saved state bumps `SAVE_VERSION` and adds a migration with a test. The one exception is R1's fresh start (`docs/spec/21-networking-and-saves.md`): version 6 refuses older valleys instead of converting them.
- **Budgets** in `docs/spec/22-quality.md` are acceptance criteria.
- **Names say what code is, never when it was built.** Files, folders, identifiers and test names name the thing (`conditions/feats.ts`, `test/carrier/buying-order.test.ts`, `townEvening.bench.ts`), not the cycle that made it (`r1.ts`, `test/r1a/`). Comments keep the why and leave out cycle ids ("R1D: ", "(P9B)"): git and the cycle briefs keep the history. A save fixture named for its save version (`v12-hazel-day14.json`) is a name for what it is.
- **Where things go**: a sim test sits in `packages/sim/test/<system>/` beside its helpers and data, a client test beside its module; a stylesheet beside its component, or in `apps/client/src/ui/styles/` for the shared ones, added to `styles/game.ts` or `styles/shell.ts` at the place in the cascade its rules should win; e2e specs in `apps/client/e2e/` (specs and their helpers only); one-off scripts in the scratchpad, not the tree, and a measuring script worth keeping in `tools/measure/`.
- **Writing**: never use em dashes anywhere (docs, UI text, content, comments, commit messages). In-game text is warm, dry and witty, never babyish. US spelling.

## Workflow

- **Start from the latest `main`, every session.** Run `git fetch origin main` and check that your branch contains `origin/main` before you design anything; the session start hook (`.claude/hooks/session-start.sh`) warns when it does not. A checkout can arrive far behind `main`. Then look in the code (`apps/`, `packages/`, `tools/`) and the build board for what already exists: the docs alone do not tell you what is built.
- **Build and review loop** (standing rule): every big build iteration runs as the loop in `docs/spec/31-parallel-development.md`. An Opus max-effort master plans and briefs, and lower-tier `executor` agents (`.claude/agents/executor.md`, Sonnet) build. Then the master checks quality, runs the dead-end hunt (the playability audit and static checks find stuck states before a playtest does), and plays it from the player's chair, one or two rounds before the PR. A playtest bug the hunt missed gets a check for its whole class.
- Branch `cycle/<id>-<slug>` from `main`; one PR per cycle into `main`, using the PR template.
- Before opening the PR: typecheck, lint, both tiers of unit tests, build, e2e and bench pass.
- Screenshots go on the pull request (drag them into its description) or in a CI artifact, never in the tree. Specs write theirs to `apps/client/test-results/shots/`, the shots tool to `shots/`, both ignored; `test/repo-images.test.ts` fails when tracked pictures pass their budget (`docs/build/screenshots/README.md`).
- Update the spec where behavior differs from it, add a line to `CHANGELOG.md` under your iteration's release (one readable sentence; the detail goes in your brief's As built), give anything a player will notice a line in Tobias's note on what is new (`apps/client/src/ui/whatsNew.ts`), and update your row in `docs/build/README.md`.
- If you run out of time or context: push, open a draft PR, and list what is done and what remains.
