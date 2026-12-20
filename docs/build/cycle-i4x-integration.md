# I4X: Integration and tuning

**Iteration**: I4 Town, wave one. **Wave**: integration. **Branch**: `cycle/i4x-integration` (the hub; I4.0 and the wave's pull requests land on it). **Model**: the I4 master (Opus, max effort). **Ports**: client 5281, relay 8891.
**Depends on**: I4A to I4H, V5A, V5B. **Runs alongside**: any cycle on `main`, merged in as it lands.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md`.*

## Goal

Wave one is one game: a grown Village, sealed, sees the Town Charter, claims it, weathers its bandit raid trial and enters the Age of Steam with a moment every seat sees; the Ledger raises steam mills whose smoke the Hearth screens or argues about, draws districts with policies, keeps contracts and trades with Port Amberly; the Hearth styles and restyles districts, keeps an Old Town and composes the new evening places; guests walk the round; Merchants move in; the Town's pages and feats can be earned; the town looks like a picture-book town grown round an old core; nothing a player meets is a dead end; R2's and R3's lines still hold; and the wave reaches `main` in one merge.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (all of it); the ten wave pull requests
- `docs/spec/30-roadmap.md`: I4 Town, V5; `docs/spec/18-eras.md`; `docs/spec/15-progression.md`: Ranks and Charters
- `docs/spec/22-quality.md`: the budgets, the lanes test, Playability, Definition of done, Playtests; `docs/spec/13-ledger.md`: Population tiers, What holds
- `docs/spec/31-parallel-development.md`: Integration cycles, Build and review loop

## You own

Everything, but only to merge, fix and tune; and the changelog, the what's-new note and the board for the wave.

## Tasks

1. **Merge the wave** into the hub as each pull request passes review and CI (CI runs on pull requests into any base): `main` first whenever it moves; the order otherwise does not matter (owned paths do not overlap), but I4A before I4H's Town fixture and I4G's last checks. Run everything after each merge that touches the sim.
2. **Stand-ins**: `test/stand-ins.test.ts` flipped to hold that none is left; `PENDING` in `packages/sim/test/hearth/achievements.test.ts` holds no I4 feat; `OWED_SENDERS` and `OWED_FIELDS` hold no I4 entry; finish or cut what a cycle left, and say which.
3. **Tune** against the roadmap's I4 scope for wave one, on every bench seed and both profiles with I4H's tables. Targets (the master's, 2026-12-20; the spec sets none for the Town): the Town claimed on every bench seed in the tuned profile by a day set from I4H's first readings (for scale, the Village is claimed on days 13 to 19 tuned, and a year is 24 days), and in the newcomer profile within a year after that; the trial weathered first time when the advisor prepares and failed (then weathered) when it does not, with nothing lost beyond the raid's own losses; the first Merchants household within a season of the claim; a steam mill's smoke visibly costing a place downwind; every policy changing what it says; a contract kept and one missed on some seed; guests on summer evenings without a resident losing a seat; each new page found on some seed. Every number is in content; record what holds in `15-progression.md`, `18-eras.md` and the roadmap.
4. **Money**: debt per resident at the Town no worse than I4H's baseline at the Village on any seed, unless the owner rules otherwise; each new flow (contracts, Port Amberly, guests, coal, restyling) measured and named in the pull request.
5. **Keep the lines**: the lanes test on every seed (guests counted apart); the evening goal's worst fair evening not below the baseline (a mill quarter's late shift is the new pressure); P3A's hands and food in both profiles; the decisions count; a full evening of 2,000 residents with a full inn inside its budgets. If a line moves, tune the design's numbers, never the test.
6. **Determinism and co-op**: smoke, policies, restyles, guests and performances as pure functions of saved state (the joining-seat tests); a year with a sealed Town hashes the same in Node and a browser worker; two browsers play a year online through the trial and the era moment (`apps/client/e2e/online-year.spec.ts`, `QOTI_YEAR=1`); the version 13 fixture opens and plays, and the older fixtures through every step.
7. **The fixtures**: I4H's Town fixture current at version 14; regrow `apps/client/src/app/fixtures/grown.qoti` only if a test needs it (it changes the title's stills and every grown picture).
8. **The dead-end hunt and the player's chair** (two rounds): every goal, trial, page, hint, feat, contract offer and story step can be met; the audit (with I4H's Town run) is quiet or each flag explained. Play: the Village seal and the Town Charter going up; the claim and the trial raid evening from both seats and solo; the era moment (card, fireworks, grade, music); a district drawn, policied, styled and restyled, each undone; the first steam mill and its smoke over a place, screened by a hedge; a contract kept and one missed; guests at the inn on a summer evening; Rook's letters to his Lighthouse; an Old Town kept and then broken; winter with a steam mill and the pass closed; read every new line in place. Pictures with `npm run shots`.
9. **The look**: V5A and V5B on the merged sim with the Town fixture; pictures before and after in every scene and hour; `tools/measure/perf.mjs` and both laptops' Measure this laptop runs (or the owner's word) against `22-quality.md`; R3F's lamps with the gas color and V4A's refinement (no pop).
10. **Ship**: update the spec where the build differs (never the design's intent without the owner); write the wave's `CHANGELOG.md` release ("I4 wave one: The Town") from the pull requests' sentences and one what's-new entry in `apps/client/src/ui/whatsNew.ts` from their lines; the board's rows and each brief's As built checked; wave two's briefs (its contracts cycle first, proposed I4.5 at save version 15, with the wave notes' reserved shapes; V5D beside it) and the playtest notes file (`docs/playtests/I4.md`); one pull request from the hub into `main`, left open for the owner.

## Acceptance criteria

- [ ] The roadmap's I4 scope for wave one: every item with its evidence in the pull request (test, bench table or picture), and the targets of task 3.
- [ ] The lanes test, the evening goal, P3A's lines and the decisions count hold on every bench seed in both profiles (the lanes test tuned).
- [ ] No `I4 stand-in` left; `OWED_SENDERS` and `OWED_FIELDS` hold no I4 entry; any skip back on or rewritten.
- [ ] A version 13 save opens and plays on the merged branch; a year hashes the same in Node and a browser worker; two browsers play a year online through the era moment.
- [ ] Typecheck, lint, both unit tiers, build, e2e (two browsers) and bench pass (the container's known failures compared with `main`; CI decides); budgets hold, including the I4 lines and V5's frame budgets.
- [ ] The wave reaches `main` in one pull request, left open.

## Out of scope

New design (wave two and I5); wave two's items beyond its briefs.

## Notes

- `SAVE_VERSION` is 14 (I4.0). If a wave cycle needed another saved field, keep one version for the merge; wave two takes 15.
- No new RNG stream was planned; if a cycle added one, it must be appended in its own commit with its reason.
- Keep a list of what each pull request left for I4X, and close it before the merge.
- A Village's money is a closed loop: read debt per resident, never coins alone.
- Run it as the build and review loop: two rounds of quality check, dead-end hunt and player's chair before the pull request, each round's findings in it.

## As built

Filled in by the cycle.
