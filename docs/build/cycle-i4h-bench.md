# I4H: The bench

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4h-bench`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Opus. **Ports**: client 5278, relay 8888.
**Depends on**: I4.0; measures I4A to I4F as they land. **Runs alongside**: I4A to I4G, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md`.*

## Goal

The autoplayer plays a Town the way a sensible pair would, in both profiles (tuned and newcomer), and the bench measures what wave one promises: when each seed claims the Town and whether it weathers the trial, the era turning, Merchants, steam and smoke, districts and policies, contracts and Port Amberly, guests, the new pages and feats; the money, with every new flow over the valley's edge measured as debt per resident; R2's and R3's lines still holding; the budgets. The dead-end hunt grows a check for each new way a player could get stuck, so I4X can tune against numbers.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Starting from today's code; Lessons, all of them; the order of a day)
- R3E's As built (`docs/build/cycle-r3e-bench.md`) and R3X's (`cycle-r3x-integration.md`); P12's settled points (`docs/build/p12-wave-notes.md`, Settled at the merges: the siting advisor asks the sim, oak's money)
- `docs/spec/22-quality.md`: The lanes test, the redesign's budgets, Playability; `docs/spec/31-parallel-development.md`: Build and review loop, step 4
- `docs/spec/15-progression.md`: Ranks and Charters (Town); `docs/spec/13-ledger.md`: Population tiers, What holds

## You own

The I4H paths in the wave notes: `tools/bench/**` (advisors, `lanes.ts`, `outcomes.ts`, `targets*`, `audit.ts`, `autoplay.ts`, `debt.ts`, `benchReport.ts`, new `townSystems.bench.ts` and `townOutcomes.ts`), `packages/sim/src/view/health.ts` and `healthContent.ts` (the I4 kinds), `apps/client/scripts/grow-fixture.mjs` and a Town fixture (`apps/client/src/app/fixtures/town.qoti`, the `town` kind's line in `apps/client/src/app/fixture.ts`), the golden year when the advisors change (`npm run golden:year -w @qoti/bench`); tests in `tools/bench/src/**/*.test.ts` and `packages/sim/test/health/`.

## You can rely on

- I4.0's contracts and commands (the district commands, `agreement.accept` and `agreement.decline`, `season.setPlan`'s district), the views (`EraView`, `DistrictView`, `AgreementView`, `TourismView`, `BuildingView.smoke`), and I4A to I4F as they land: merge the hub often.
- As built: the advisors (`tools/bench/src/advisors/index.ts`: lamps, supplies, places, shops, land and streets, siting (which asks the build command's own validator), money (pays the loan back under the line)); outcomes with a `needs` column (`outcomes.ts`), `eveningOutcomes.ts` (`npm run outcomes`), `benchReport.ts` (`npm run report`: debt per resident, the credit line, the Craftsfolk share, the worst fair evening, decisions, health flags), `npm run tune` (with `TUNE_SAVE`, `TUNE_LEAN`, `TUNE_SKIP`), `npm run audit` (24 days on four seeds and 44 Village days on hazel; `EXPLAINED`), `npm run lanes` (the tuned profile; the decisions limit 150 in 70 days), `variety.ts`, `craftsfolk.ts`, `settlers.ts`; `HealthWatch` (`packages/sim/src/view/health.ts`) and `healthContent.ts`; the bench's scene lists (`townEvening.bench.ts`'s `TOWN_EVENING_SCENES`, sorted and tested), the numbered module list in `bench.ts`.
- Autoplay always founds a valley (`autoplay.ts`): it cannot yet resume from a save.

## Tasks

The advisors' strategies are how a sensible pair would play; adjust them where a measured run says otherwise and say so.

1. **A fresh baseline first**: on the hub after I4.0, read `npm run report` on every bench seed and both profiles (debt per resident, the Craftsfolk share at day 70, the worst fair evening, decisions) and `npm run lanes`, and put the table in your As built: every I4 cycle and I4X compare against it.
2. **Autoplay from a save**: the autoplayer resumes from a saved valley (a `TUNE_LOAD=<file>` beside `TUNE_SAVE`), so long runs start from a fixture, never from founding (long autoplay tests stay under 300 s on a slow host; wall-clock tests take the best of several runs).
3. **A Town fixture** (once I4A lands): the bench seed that claims the Town first, played on past the seal into the Age of Steam with a steam mill, a district or two, an inn and a few Merchants households, saved as `apps/client/src/app/fixtures/town.qoti` (`grow-fixture.mjs` grows it; `?debug&fixture=town`), for V5's and I4G's pictures, I4X's playthrough and the outcome tests. Until it lands, a scripted Town from a grown Village serves.
4. **The Ledger's advisor** grows into a Town's: claims the Town when its goals hold and prepares the trial (the Watch, walls, towers, lanterns lit, a turn-out); after the Steam Engine raises a steam mill by the mill whose plume falls on the fewest places and homes, and keeps coal in store before winter; draws a market quarter by the shops and a mill quarter by the works with their policies; takes on contracts it holds the goods for and declines the rest; builds a post office and an inn. It places no decor and sets no style.
5. **The Hearth's advisor** grows too: styles districts and restyles the core to the era, or keeps an Old Town where one stands (an old-town quarter); composes places by the inn, theater, library and bandstand; follows the Town pages' hints. It never zones, draws a district, sets a policy or takes on a contract.
6. **Outcomes** (`townOutcomes.ts`, in `npm run outcomes`, each row naming the cycle its number needs): the Town claim day per seed and profile (with what holds households back, `settlers.ts`'s reading, if it is out of reach); the trial weathered when prepared and failed (then returning, losing only its own raid's goods) when not (a scripted scene); the era turning once; the first Merchants household; a place under a steam mill's smoke drawing less (scripted); each policy's effect (scripted); a restyle finishing; Old Town found and broken; a contract kept and one missed; guests on a summer evening, none taking a resident's seat; each new page found somewhere; each feat's count moving.
7. **Money**: debt per resident on every seed and profile beside the baseline, with what contracts, Port Amberly, guests, coal and restyling each move (read from `AgreementsState`, `TourismState.season`, the carrier's coal and the restyles' coins; the ledger keeps `forfeits` apart); flag any flow that pushes a Town past its credit line.
8. **Lines that must hold** on every seed: the lanes test (guests counted apart); the evening goal's worst fair evening not below the baseline's (a mill quarter's late shift is the new pressure: report its cost); P3A's hands and food (about a third of hands in food, no missed breakfast with food in reach) in both profiles; the decisions count (the Town's new choices count: report how many a season the Ledger now takes).
9. **Health kinds** (`view/health.ts`, coordinated with each cycle; content-only checks in `healthContent.ts`): a Town Charter goal the town can never meet; a contract offered that the town cannot meet; a steam mill resting a whole day for coal while the carrier may buy; a policy that changes nothing where it is set; a restyle job waiting days on a material nothing brings; a guest with no room or no place in reach; a Town page or hint content cannot produce. Quiet on a sensible run, or each flag explained in `audit.ts`'s `EXPLAINED`.
10. **The dead-end hunt reaches the Town**: the audit gains a Town run from the fixture (resumed, so it stays within minutes), so I4's kinds are hunted where they live.
11. **Targets and the year view** gain I4's columns (Town day, trial, era day, Merchants share, steam mills and coal, smoke over places, districts and policies, contracts kept and missed, Port Amberly's trade, guests a season, pages found, feats); extend the existing tables, never a second one.
12. **Bench lines** (`townSystems.bench.ts`, sorted scenes, each with a budget): the smoke settling and `smokeAt` at City scale (1 ms a day); the restyle pass and the policies' readers inside growth's night (2 ms); contracts and tourism inside the shared hour (1 ms, `r3 together`'s list); guests' planning at 18:00 with a full inn (0.2 ms); the patterns pass with the new detectors at Town scale. Other cycles' lines join through your list, one sorted line each.
13. **A bench that holds on a slow host** (use the shared calibration in `tools/measure/hostSpeed.ts`, which the coordinator builds for the client's wall-clock unit tests and the master merges into the hub first; one calibration for both; ruled 2026-12-21: CI's check job goes over budget on slow hosts about one run in two, every line about 1.7 times `main`'s, so a red bench there says nothing): `npm run bench` measures a calibration line in the same run, a fixed workload that shares no code with the sim (integer and typed-array work of about the sim's mix, run several times, its best kept), and scales every budget by how slow the host is against a reference figure recorded on a reference run; the raw numbers are still printed and written to `bench-report.json` beside the scaled ones, with the calibration figure. The rule goes into `docs/spec/22-quality.md` (Budgets) in a sentence. A real sim regression must still fail: a test seeds a deliberate slowdown in one line (a busy loop in a test-only scene) and the check fails on it at the calibrated budget, on this host and on a fast one. Never scale a budget up without the calibration line measured in the same run.

## Acceptance criteria

- [ ] The baseline table, then the lanes test, the evening goal, P3A's lines and the decisions count on every bench seed in both profiles (the lanes test on the tuned one), held or each failing seed measured and explained for I4X.
- [ ] The outcome tests pass, or each miss is explained with its number and the cycle it needs; the Town claim day is reported per seed and profile.
- [ ] The I4 health kinds flag their cases in unit tests and stay quiet on a sensible run; debt per resident is reported with the new flows.
- [ ] The I4 bench lines hold their budgets (compare with the hub in the same container); a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers, build and bench pass.
- [ ] The bench's calibration line scales its budgets to the host, the raw and scaled numbers are both in `bench-report.json`, the seeded slowdown fails the check, and `22-quality.md` says the rule.

## Out of scope

Changing a system to make a number pass (report it to the master and I4X); the interface (I4G); the rules behind every item (I4A to I4F).

## Notes

- Variance between runs is large: read every target over several seeds and runs; the container's timings swing by half, so medians.
- Never re-baseline a golden hash unless a rule changed, and say which; the advisors changing is a rule change for the golden year.
- The dead-end hunt is this cycle's own product: run it on every round.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Filled in by the cycle.
