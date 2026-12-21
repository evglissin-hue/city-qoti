# I4.5: The wider valley's contracts

**Iteration**: I4 Town, wave two (The wider valley; `docs/build/i4-wave-two-notes.md`). **Wave**: serial, built by the wave two master (Opus, max effort) on its hub, `cycle/i4y-integration` from `main`, with executor agents. **Depends on**: I4X merged into `main` (wave one). **Unblocks**: I4J to I4R, V5D. **Ports**: client 5290, relay 8900 (the wave's cycles take 5291 and 8901 onward).
*Written 2026-12-21 by I4X from wave one's hub; nothing in it is built. Read it against the code of the day you start.*

## Goal

Wave two's contracts exist in their final form on its hub, compile, pass their tests and run a fresh valley (with and without the wide land) and a migrated version 14 valley on stand-ins that keep today's game, so the wave's cycles build in parallel against types that will not move, each in files no other cycle edits. Policy is additive (`31-parallel-development.md`, Contracts policy). The wave adds saved state, so this cycle takes save version 15. Before any type, it reconciles the plan with the code and rules on every open call, as I4.0 did for wave one.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-two-notes.md` (all of it: the plan and the proposed rulings W1 to W18); `docs/build/i4-wave-notes.md` (how wave one ran: its rulings, ownership table, stand-ins, handshakes and lessons are the form this cycle repeats)
- `docs/build/cycle-i4-0-contracts.md` (the form of a contracts cycle, and its As built: how "today's game kept" was proven)
- `docs/spec/10-world-and-building.md`: Parcels, Customization (Phase 3), the map layers; `docs/spec/14-challenge.md`: the threat table, Defenses, The Watch, floods; `docs/spec/15-progression.md`: Expansion; `docs/spec/18-eras.md`: Age of Steam; `docs/spec/12-hearth.md`: Time-lapse
- `docs/spec/20-architecture.md` (the I4 contracts section: the form of the section this cycle writes); `docs/spec/21-networking-and-saves.md` (Version changes, snapshots and storage); `docs/spec/31-parallel-development.md` (Contracts policy, Registries, Build and review loop)

## You own

`packages/sim/src/contracts/**`, `packages/content/src/types.ts` and the content the contracts need to validate (stand-in defs and tuning in new content files the notes name), `packages/protocol/src/{messages,valley,storage}.ts` (additive: the setting through `normalizeSettings`, the frame store's interface), `packages/sim/src/commands/**` (the new handlers), `packages/sim/src/state/**` (version 15), `systems/index.ts` (new slots), the new systems' stub files, the one-line reader wiring in files no wave cycle owns, `apps/client/src/state/mirror.ts` (new signals and the Mirror's `parcelUnlocked`), `test/**` (the stand-ins test's cycle ids, the names test's ids, the sender test's cycles), `packages/sim/test/**` for the above, the wave two notes, the wave's briefs, a "wave two contracts" section of `20-architecture.md`, version 15 in `21-networking-and-saves.md`.

## Tasks

1. **Reconcile and rule.** Read the notes' "What exists" against the code (it was read on wave one's hub; I4X, I5 work or fixes on `main` may have moved it). Confirm or replace each of W1 to W18 with a reason, answer the open questions, and measure what the rulings ask for first: W4's founding parcels on the twelve pinned seeds and the bench seeds; W11's ground heights by the start; the carrier's day, the raid run and worldgen on today's host through `held()`. Write the rulings into the notes, then the ownership table (every path a wave cycle edits, no path in two cycles), the stand-ins table and the handshakes, as wave one's notes have them.
2. **Types** (a new `contracts/wider.ts` and additive members elsewhere), as ruled; by the proposals: `ValleySettings.land?`; `ParcelRow` and `WorldState.parcels`; the features list (camps and dens: id, kind, tiles, strength); `kind?` on the raid records and views; the owl's nights in `ThreatsState` and its `AgentFlags` bit; `WatchState.routes?`; the canal's water level and the lock as the ruling has them; `SparedBy` gains `'levee'`; the `DecorDef` members for ditches; `Building.blocks?`; the barge's carrier rows and views; the frame store's messages and `RoomStorage` methods; the views and events each needs (`parcels.updated`, `features.updated` and so on). Commands, each in its own commit at two-space indent in the union: `parcel.buy`, `terrain.canal`, `watch.setRoute`, `watch.expedition`, `landmark.setBlocks`, and any the rulings add.
3. **Content** (stand-in numbers, every number *tune*): the parcels' rules' numbers; canal, lock, wharf, levee, ditch and boom defs with existing looks; the coal pit and its innovation; the camp, the den and the expedition tuning; the owl's and the river raid's tuning; the block kinds; the barge's units, days and carry cost. Validation passes; pinned counts in content tests move with a line saying why.
4. **Commands**: the handlers validate and store, with a test each; `OWED_SENDERS` names the cycle that gives each a sender.
5. **Systems** in free slots (the notes list them), stand-ins that do nothing; `packages/sim/test/turn.test.ts` pins them.
6. **The cross-track API with stubs, its readers wired now** in files no wave cycle owns, each stub marked `// I4 stand-in (<cycle>): ...` (widen `test/stand-ins.test.ts`'s cycle ids to I4J to I4R and V5D).
7. **Save version 15**: `SAVE_VERSION` 15, `migrate14to15` (W2: every parcel open, no features, no blocks but the Lighthouse's default set if W14 stands, `kind` absent), a version 14 fixture taken from a grown Town on wave one's `main` (`packages/sim/test/golden/v14-<valley>-day<n>.json`) and its test, as wave one did with version 13; the older fixtures through every step.
8. **Today's game kept, proven**: the golden year replayed hour by hour against `main` (the method in I4.0's As built: fingerprints with the new slices stripped), a fresh valley without the setting identical for ten days, the migrated version 14 fixture identical for ten days, and a fresh valley with the setting playing ten days on stand-ins with the money invariant.
9. **Docs**: the wave two contracts section of `20-architecture.md`; version 15 in `21-networking-and-saves.md`; the notes final; every wave cycle's brief written (`docs/build/cycle-i4j-*.md` to `cycle-i4r-*.md`, `cycle-v5d-*.md` checked, `cycle-i4y-integration.md`), each with its owned paths, what it can rely on, its tasks and acceptance criteria; the board's rows.

## Acceptance criteria

- [ ] Every proposed ruling confirmed or replaced in the notes with its reason; the ownership, stand-ins and handshakes tables complete.
- [ ] Typecheck, lint, both unit tiers, build, e2e smoke and bench pass on the hub (CI decides the container's known red, compared with `main`); no budget moves.
- [ ] Save version 15 with its migration test; the version 14 fixture opens and plays ten days; the older fixtures pass every step.
- [ ] Today's game kept: the golden year's hourly fingerprints match `main`'s; every worldgen pin holds without the setting.
- [ ] The wave's briefs final and the board updated; the wave notes say how the wave runs (as wave one's "How the wave works").

## Out of scope

Building any wave two rule beyond stand-ins (the wave's cycles); I5's design.

## Notes

- Wave one's hub method holds: wave sessions branch from the hub, open pull requests into it, merge the hub to catch up, and never rebase or force push; the master merges.
- The bench's host calibration (`tools/measure/hostSpeed.ts`, `held()` in `tools/bench/src/budget.ts`) times every new budget line.
- Ask before a contract's shape forces an unplanned save version; the wave keeps version 15 for its merge.

## As built

Filled in by the cycle.
