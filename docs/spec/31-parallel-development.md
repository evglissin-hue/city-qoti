# 31. Parallel development

How several agent sessions (Claude Cowork or Claude Code) build City Qoti at the same time without stepping on each other.

## Waves and cycles

A **cycle** is one agent session working from one brief on one branch, ending in one PR into `main`. A **wave** is a set of cycles that run in parallel. Each iteration is: a short serial contracts cycle, a parallel wave, then an integration cycle.

| Iteration | Serial first | Parallel wave | Integration |
|---|---|---|---|
| I0 | C1 foundation | C2A world and sim, C2B render and art kit, C2C co-op and saves, C2D client UX | C2X |
| I1 | C3.0 hamlet contracts | C3A residents, C3B Hearth v1, C3C Ledger v1, C3D hamlet art and rendering, C3E hamlet UI | C3X (also writes the I2 briefs) |
| I2 to I5 | written by the previous integration cycle | | |
| V1 | V1.0 look contracts (surface ids, palette 2.0, the pattern array interface, reserved `Era`, static and moving layers, presets with Ultra, GPU timer, the file split, scenes and perf scripts) | V1A materials and light, V1B buildings detail, V1C ground, water and nature, V1D lean renderer | V1X |
| R1 Zones first | R1.0 zones contracts (it alone may remove the chain economy's contracts) | R1A the economy core, R1B land and businesses, R1C the Ledger's interface, R1D the Hearth's tools and the first days, R1E art for trades, R1F the bench | R1X, on one branch, into `main` in one merge |
| V2 Light and green | V2.0 look contracts and measuring | V2A night, V2B green, V2C what V1 left half-wired | V2X |
| R2 and V3, R3 and V4 | written by the previous integration cycle (`30-roadmap.md`, The redesign) | | |
| V5 and V6 (the old V3 and V4) | inside I4 and I5's contracts cycles | with the I4 and I5 waves | with I4X and I5X |

V1 splits the render and art track by subpath so its four cycles can run at once on V1.0's shared contract:

| V1 cycle | Owns |
|---|---|
| V1.0 | the contract and split files listed in its brief (`docs/build/cycle-v1-0-look-contracts.md`) |
| V1A | `packages/art/src/{materials,palette,patterns}.ts` and the values in `surface.ts`; `apps/client/src/render/{material,look,lighting,env}.ts`; the gallery's surfaces section |
| V1B | `packages/art/src/kits/` (buildings, props, residents) except `nature.ts` and `trees.ts`; helpers in `packages/art/src/{shapes,geometry}.ts`; `apps/client/src/render/{kitGeometry.ts,layers/buildings.ts}` |
| V1C | `packages/art/src/kits/{nature,trees}.ts`; `render/layers/{terrain,roads,water,nature,trees,blobs}.ts`; `render/{ground,surface,scatter,groundAo}.ts` |
| V1D | `apps/client/src/render/{renderer,post,quality,resolution,chunks,batch,gpuTimer,cache,shadows,lod}.ts`, `apps/client/e2e/v1-perf.mjs` |

Two files would otherwise be shared, so V1.0 splits them: the kit material moves from `renderer.ts` to `material.ts` (V1A), and the final pass's color code moves from `post.ts` to `look.ts` (V1A), leaving the frame graph in `post.ts` and the frame loop in `renderer.ts` to V1D.

A V1 wave runs beside gameplay cycles that own sim and UI paths (I3's C5B, C5C, C5D, C5F, C5H); a gameplay cycle that owns render or art paths (C5E) waits for V1X.

The redesign's pairs split the same way (2026-11-10). In the first pair, V2 owns `packages/art/src/{materials,patterns,surface,palette}.ts`, the nature, trees, props, decor, vehicles and residents kits, and `apps/client/src/render` but the buildings layer; R1E owns the building, workplace and service kits and `render/layers/buildings.ts`; the other R1 cycles own `packages/sim`, `packages/content`, `tools/bench`, `apps/client/src/{ui,input,state}`. The contracts cycles write the exact lists in their briefs. A few look items sit outside render and art paths and are named in `30-roadmap.md` (The redesign, Order of work): V2.0 builds Measure this laptop before either wave starts, R1C takes paper by lamplight, V4C takes the tea-break camera's one file under `input/`.

Briefs live in `docs/build/`. The board in `docs/build/README.md` tracks status.

## Tracks and ownership

Each brief names the paths it owns. Owners may change anything inside them. Outside them, a cycle may only make small, necessary edits (a registry line, a missing export, a type it needs added) and must list them in its PR.

| Track | Owns |
|---|---|
| Sim and world | `packages/sim/src/map`, `src/rules`, `src/commands`, `src/systems/<its systems>`, `packages/content/src` (its data), `tools/bench` |
| Render and art | `packages/art`, `apps/gallery`, `apps/client/src/render` |
| Co-op and saves | `packages/protocol`, `apps/server`, `tools/dev-server`, `apps/client/src/net`, `packages/sim/src/state` (serialize, hash, migrations) |
| Client UX | `apps/client/src/app`, `src/input`, `src/ui`, `src/state` |
| Integration | everything, but only to merge, fix and tune |

## Contracts policy

Contracts are the shared types every track codes against:

- `packages/sim/src/contracts/**`
- `packages/protocol/src/messages.ts`
- `packages/content/src/types.ts`
- `apps/client/src/render/api.ts`, `src/input/tool.ts`, `src/net/connection.ts`, `src/worker/messages.ts`, `src/audio/api.ts` (from C5.0), `src/render/soundSpots.ts` (from P7.0: layers publish the sounds of what they draw)

Rules:

1. Contracts are defined by the serial cycle at the start of each iteration (C1, C3.0, ...).
2. During a parallel wave, contract changes are **additive only**: new optional fields, new union members, new types. Never rename, remove or change meaning.
3. A cycle that truly needs a breaking change stops that part of the work, writes the proposal in its PR description, and works around it. The integration cycle decides.
4. Adding a union member (a new command or event) in a wave: add it in the contracts file in its own commit, so merges are trivial.

## Registries, not edits

To keep parallel PRs from colliding, every extensible list is a registry with one line per entry:

- commands: `packages/sim/src/commands/index.ts`
- systems: `packages/sim/src/systems/index.ts`
- content: `packages/content/src/index.ts`
- render layers: `apps/client/src/render/layers/index.ts`
- tools: `apps/client/src/input/tools/index.ts`
- lens toolbars: `apps/client/src/ui/lenses.ts`
- panels: `apps/client/src/ui/panels/index.ts`
- art kits: `packages/art/src/kits/index.ts`

Keep registry entries sorted alphabetically: two PRs adding different lines then merge cleanly in almost every case.

## Branches and pull requests

- `main` is always green and deployable.
- Branch per cycle: `cycle/<id>-<slug>`, for example `cycle/02b-render-kit`.
- Rebase or merge `main` into your branch before opening the PR and again if `main` moves. Run the full checks after.
- PR title: `C2B: render and art kit`. Body: what changed, how to try it, screenshots, bench numbers, contract additions, edits outside owned paths, follow-ups.
- Merge order inside a wave does not matter; the second PR resolves conflicts against `main`.
- Who merges: the human, or the integration cycle. Wave PRs may also be merged as they turn green, if their brief says so.

## Integration cycles

An integration cycle (C2X, C3X, ...):

1. Merges the wave's PRs in a sensible order, resolving conflicts.
2. Runs everything: tests, e2e with two browsers, bench, a manual playthrough script.
3. Fixes integration bugs, removes duplicated helpers, tunes numbers against the spec.
4. Deploys (if credentials exist) and prepares the playtest notes file.
5. Updates the spec where reality differs, and the cycle board.
6. Writes the next iteration's briefs (C3X writes the I2 briefs from `30-roadmap.md` and the playtest).

## Build and review loop

The owner's call (2026-11-08, from P1 on): every big build iteration (a cycle, a wave, an integration, a polish pass) runs as this loop.

1. **Master**: one session on Opus at max effort. It plans, writes a short brief per task (goal, owned paths, acceptance checks) and owns the result. It keeps the hard calls for itself: contracts, determinism, saves, anything that crosses packages.
2. **Executors**: the master spawns several agents on a lower tier (Sonnet; Haiku for mechanical chores), one well-scoped task each, in separate worktrees when tasks could collide. The `executor` agent (`.claude/agents/executor.md`) is pinned to Sonnet for this. Agent worktrees start from `main`, not from the master's branch, so each brief's first step is merging the master's branch into the worktree. Executors build what the brief says; they do not redesign, and they stop and report when the brief is wrong.
3. **Quality check**: the master reviews every diff against its brief and the hard rules in `CLAUDE.md`, and runs typecheck, lint, tests, build, bench and e2e.
4. **Dead-end hunt**: automated checks and simulations find what a player would get stuck on, before a human playtest does. The playability audit (`npm run audit -w @qoti/bench`) plays several seeds through a full year with the autoplayer, and the repo tests check content and contracts statically. Between them they flag:
   - wishes, goals and commissions that are offered but cannot be met;
   - anything that can be removed but not rebuilt;
   - buildings idle for a season for want of an input;
   - goods that run dry and stall building with no way to get more;
   - plans, festivals and orders that change nothing;
   - sim commands no tool or button can send;
   - stuck sites, walkers and builders.

   Every flag is fixed or explained in the PR. When a playtest finds something the hunt missed, add a check for that whole class of problem, not only for the one case.
5. **Player's chair**: the master then plays the change as a player would. It launches the game, takes screenshots and walks through the situations a player actually meets: the first hour, a busy town, both seats at once, winter, a mistake and its undo. It reads every new line of text in place. It asks what a newcomer would misread, where they would get stuck, and whether it is fun, and then makes the improvements itself or through another executor round.
6. **Rounds**: one or two rounds of steps 3 to 5 after each big iteration, before the PR. The PR says what each round found and fixed.

And five more (the owner, 2027-01-02, out of three notes on building games that he had kept):

- **Tutorials teach inside the game.** The scene shows the next step, somebody in the valley asks for it, and nothing is pointed at until about twenty seconds have gone by without progress. Everything asked for has a result one can see.
- **Measure before you judge.** The first ten minutes of a build are counted before anybody has an opinion of them: buttons, words to read, the share of the window that is text, waits of more than ten seconds, how fast panels open, odd corners and type sizes, contrast. Numbers first; suggestions after.
- **Play the tutorial doing only what it says**, in twenty valleys of every kind. It always finishes, nothing is refused, and everything it asks for gets used (`apps/client/src/ui/firstDays/follow.long.test.ts`).
- **Three pages every agent reads first**: `docs/brief.md`, `docs/voice.md`, `docs/parked.md`. They stay one page each (`test/one-page.test.ts`).
- **Check the feel by name**: forgiving hands, weight when something lands, a warning before the harm, what one needs to know shown in the world, and no long run of bad luck. The PR says which apply and how each was met.

Portable prompt (paste into another account, session or game to adopt the loop there):

```
Adopt this way of building and save it so it outlives this session.

Build and review loop, for every big build iteration of this game:
1. Master: you run on Opus at max effort. Turn the request (playtest notes, ideas) into a
   numbered list, trace each item in the code (read-only explorer agents are fine), make
   the design calls, and write a short brief per task: goal, owned paths, decisions,
   acceptance checks.
2. Executors: spawn several agents on a lower model (Sonnet; Haiku for chores), one task
   each, in separate worktrees when they could collide. A new worktree may start from the
   default branch, so each executor first merges your working branch. They build what the
   brief says, add tests, run the checks and report; they do not redesign.
3. Quality check: review every diff against its brief and the repo's rules, merge, and run
   typecheck, lint, tests, build and benchmarks.
4. Dead-end hunt: automated checks and simulations (scripted or AI play across several
   seeds and a long stretch of game time, plus static checks of content and code) must
   find what a player would get stuck on before a human does: requests or goals that
   can't be met, things that can be removed but not rebuilt, buildings idle for lack of
   input, resources that run dry with no way to get more, actions that silently do
   nothing, features with no button. Build these checks if the repo lacks them. Fix or
   explain every flag. When a human playtest finds something they missed, add a check
   for that whole class of problem.
5. Player's chair: play it as a player would. Launch it, screenshot it, walk through the
   real situations a player meets (the first hour, a busy late game, every mode, a mistake
   and its undo), read every new line of text in place, and ask what a newcomer would
   misread, get stuck on or find dull. Then make the improvements yourself or through
   another executor round.
6. Rounds: one or two rounds of steps 3 to 5 after each big iteration, before the PR; the
   PR lists what each round found and fixed.
Always: teach inside the game (the scene shows the next step, somebody in it asks, nothing
is pointed at for the first 20 seconds); measure the first ten minutes in numbers before
judging them; play the tutorial doing only what it says on 20 different starts; keep three
one-page files every agent reads first (the brief with its non-goals, the voice, parked
ideas); and check the feel by name (forgiving controls, impact, warning before danger,
information in the world, no long unlucky streaks).

Save it:
- In your memory (your user-level CLAUDE.md or memory file) as a standing rule for all
  projects.
- In this repo: a one-line rule in CLAUDE.md, a "Build and review loop" section in the
  docs that say how work is built, and .claude/agents/executor.md (an executor agent
  pinned to model: sonnet that follows briefs, stays inside its paths, tests and reports).
Commit those on your working branch and tell me where you put them.
```

## How to run a cycle

Requirements: a shell with git and Node 22+, network access to GitHub and the npm registry, push access to the repo. A browser (Playwright's Chromium) is needed for e2e and screenshots. If an environment lacks something, the agent says so in its PR and does what it can.

Kickoff prompt (paste into a Cowork or Claude Code session, changing the cycle id):

```
You are a developer on City Qoti, a cozy two-player town builder for the browser.
Repository: github.com/evglissin-hue/city-qoti
1. Clone the repo (or update your copy) and check out main.
2. Read CLAUDE.md, then docs/build/cycle-02b-render-kit.md. Read only the other docs that brief lists.
3. Create the branch named in the brief, do the work, and commit in small steps.
4. When every acceptance criterion passes, push and open a PR into main as the brief describes.
5. Report back: the PR link, what passed, bench numbers, and anything you could not do.
```

## Writing a brief

Use `docs/build/_template.md`: goal, read list (as short as possible), owned paths, inputs it can rely on, tasks, acceptance criteria, out of scope, notes. A good brief fits in about two pages and links to spec sections instead of copying them.
