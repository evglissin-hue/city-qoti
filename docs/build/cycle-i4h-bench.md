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
13. **A bench that holds on a slow host**: done before you start, in the coordinator's PR #89 with the host calibration (`tools/measure/hostSpeed.ts`): every enforced bench line meets its budget in one place in `tools/bench`, its raw and scaled readings printed and in `bench-report.json`. Your new lines (task 12) use that place. Time `r1 carrier day` as the best of a few runs, not one median: it has no headroom (0.39 to 0.58 ms against 0.5 on one machine, the hub and `main` alike), and I4B and I4D both add to the carrier's day.

## Acceptance criteria

- [ ] The baseline table, then the lanes test, the evening goal, P3A's lines and the decisions count on every bench seed in both profiles (the lanes test on the tuned one), held or each failing seed measured and explained for I4X.
- [ ] The outcome tests pass, or each miss is explained with its number and the cycle it needs; the Town claim day is reported per seed and profile.
- [ ] The I4 health kinds flag their cases in unit tests and stay quiet on a sensible run; debt per resident is reported with the new flows.
- [ ] The I4 bench lines hold their budgets (compare with the hub in the same container); a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers, build and bench pass.
- [ ] Your new bench lines meet their budgets through the host calibration (#89), raw and scaled readings both in `bench-report.json`.

## Out of scope

Changing a system to make a number pass (report it to the master and I4X); the interface (I4G); the rules behind every item (I4A to I4F).

## Notes

- Variance between runs is large: read every target over several seeds and runs; the container's timings swing by half, so medians.
- Never re-baseline a golden hash unless a rule changed, and say which; the advisors changing is a rule change for the golden year.
- The dead-end hunt is this cycle's own product: run it on every round.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

### The baseline

Measured on the hub at `6bbb86d4` (I4.0, I4B and I4D in; I4A, I4C, I4E and I4F not yet), 70 days, `npm run report` and `npm run lanes`:

```
seed            worst@d mean crf% lean led/hea/ref treats mn/avg/mx/end gard climb         mstr     pg cl lit% all/win debt/res owed/line health
willow          45%@15   74%  29%    0 115/464/2   11/54.1/131/63          0 6:foresters-l 20/26/26  2  0 98%/100%     18.1 2604/2880     treats-unsold:1
willow/newcomer 58%@69   75%   0%    7 159/647/4   0/5.6/30/0              0 4:foresters-l 35/11/11  1  0 42%/50%      19.7 3016/3060     none
hazel           61%@69   79%  12%    0 102/1030/1  0/31.0/83/25            0 4:foresters-l 40/16/16  2  0 59%/59%      19.0 2256/2380     none
hazel/newcomer  60%@66   79%  14%    0 116/698/0   0/8.4/20/19             0 5:foresters-l 29/13/13  1  0 27%/37%      18.6 1845/1980     none
oak             44%@66   67%   3%    0 116/720/2   12/31.2/76/22           0 3:foresters-l 30/13/13  2  0 51%/62%      19.8 2200/2220     treats-unsold:1
oak/newcomer    64%@22   78%   4%    0 89/426/1    3/15.9/34/11            0 6:foresters-l 19/8/8    2  0 29%/38%      21.4 1175/1100     treats-unsold:1
birch           63%@52   81%  13%    0 90/795/5    0/21.5/69/0             0 7:fishery:2   23/12/12  3  1 53%/66%      17.7 1624/1840     site-unsupplied:1
birch/newcomer  51%@67   73%   7%    0 84/636/10   0/9.4/19/18             0 6:foresters-l 30/12/12  1  0 42%/60%      18.3 1319/1440     hands-spiral:1
```

| Lanes test | both: residents, Craftsfolk households | Hearth off: residents | Ledger off: residents | Ledger decisions (limit 150) | Hearth | refused |
|---|---|---|---|---|---|---|
| willow | 132, 12 | 51 (39%) | 23 (17%) | 120 | 465 | 2 |
| hazel | 98, 2 | 51 (52%) | 24 (24%) | 95 | 818 | 0 |
| oak | 107, 4 | 47 (44%) | 23 (21%) | 117 | 617 | 3 |
| birch | 90, 7 | 46 (51%) | 24 (27%) | 93 | 827 | 6 |

Every lanes run passes, and no lane alone raises a Craftsfolk household on any seed. Before any of the wave's own flows, every seed owes most of its credit line on the last day, and oak's newcomers are past theirs (1,175 on 1,100).

### What was built

- **Resuming**: `autoplay`'s `from` plays on from a saved valley (`TUNE_LOAD`; `TUNE_PURSE` puts coins in its hand from outside, for a pictures' valley only). It is what makes a Town affordable to test: the claim is a season's play away, the year after it another minute.
- **The Ledger's advisors** (`tools/bench/src/advisors/`): `civic` (post office, clinic, school, library, inn, theater, in the order the homes ask), `contracts` (signs only when the town holds the goods three times over and declines the rest), `quarters` (market, mill and old town quarters), `steam` (a mill to drive, then an engine on the spot whose plume falls on the fewest places and homes), and the trial in `watch` (six posted at the three richest doors, a tower by the richest, the bell, the lanterns and a turn-out). At Town rank the land advisor also zones past lots no porter reaches and lays ten streets more.
- **The Hearth's**: `styles` (dresses districts and restyles to the era, or keeps an Old Town) and `townPages` (follows the Town pages' hints).
- **Health**: seven kinds in `view/healthTown.ts`, and the audit's Town run.
- **Outcomes**: `townOutcomes.ts`, `townScenes.ts` (one scripted scene a system) and `townRecord.ts` (a run's days, feats, pages and each flow of money), printed by `npm run outcomes`; the same record's columns in the report, the targets and the year view.
- **The road to the Town** (`townRoad.ts`, `npm run road -w @qoti/bench`): the Charter's goals still open by day, what alone keeps each Settlers household back, and a claimed Town's season books with its upkeep by building.
- **The Town fixture** (`npm run fixture:town -w @qoti/client`, `?debug&fixture=town`): willow, from founding to past the seal, then on until an engine, an inn and a quarter stand. It has coins from outside from day 80, so money is never read from it.
- **Bench lines** (`townSystems.bench.ts`): the night with four districts against none (growth's own 2 ms), and the patterns pass on a Town's folk and pieces. The second has a budget of its own, 6 ms an hour, twice the hamlet's 3, because the scene has ten times the hamlet's residents and pieces; it is a pass an hour, spread nowhere near a tick's budget at play. The guests' evening is I4E's line.

### The lanes with the new advisors

`npm run lanes` on the hub with I4A to I4D in (70 days; no seed is a Town by then, so what moved is the wave's rules and not the Town's advisors: the golden year did not move):

| Lanes test | both: residents, Craftsfolk households | Hearth off: residents | Ledger off: residents | Ledger decisions (limit 150) | Hearth | refused |
|---|---|---|---|---|---|---|
| willow | 120, 10 | 51 (43%) | 23 (19%) | 124 | 465 | 2 |
| hazel | 98, 2 | 51 (52%) | 24 (24%) | 99 | 818 | 0 |
| oak | 110, 6 | 47 (43%) | 23 (21%) | 133 | 639 | 3 |
| birch | 96, 4 | 46 (48%) | 24 (25%) | 94 | 817 | 6 |

Every run passes, and no lane alone raises a Craftsfolk household.

### The report on the whole wave

The same 70 days with I4A to I4F in and the new advisors playing:

```
seed            worst@d mean crf% lean led/hea/ref treats mn/avg/mx/end gard climb         mstr     pg cl lit% all/win debt/res owed/line health
willow          45%@15   74%  24%    0 118/473/2   2/68.9/127/89           0 6:foresters-l 20/27/27  3  1 90%/100%     18.4 2397/2600     treats-unsold:1
  as a Town: town 66, trial -, era -, mer% -, eng/coal/smk 0/0/0, qtr/pol/rst 2/2/0, kept/mis 0/0, port s/b 0/0, guest -, tpg 1, feat 2
willow/newcomer 61%@67   76%   0%    4 159/630/3   0/5.6/30/0              0 4:foresters-l 35/11/11  1  0 41%/47%      19.1 2858/3000     none
hazel           55%@62   78%   8%    0 113/1087/1  0/28.8/67/9             0 4:foresters-l 38/15/15  2  0 60%/49%      19.1 2542/2660     none
hazel/newcomer  60%@66   79%  14%    0 116/698/0   0/8.4/20/19             0 5:foresters-l 29/13/13  1  0 27%/37%      18.6 1845/1980     none
oak             54%@28   71%   5%    0 113/722/2   12/39.0/99/47           0 3:foresters-l 30/16/16  3  0 51%/74%      19.6 2216/2260     treats-unsold:1
oak/newcomer    64%@22   78%   4%    0 89/426/1    3/15.9/34/11            0 6:foresters-l 19/8/8    2  0 29%/38%      21.4 1175/1100     treats-unsold:1
birch           63%@52   81%  13%    0 90/795/5    0/21.5/69/0             0 7:fishery:2   23/12/12  3  1 53%/66%      17.7 1624/1840     site-unsupplied:1
birch/newcomer  51%@67   73%   7%    0 84/636/10   0/9.4/19/18             0 6:foresters-l 30/12/12  1  0 42%/60%      18.3 1319/1440     hands-spiral:1
```

Beside the baseline: the worst fair evening is level on willow, birch and the newcomers but willow's (58% to 61%), up on oak (44% to 54%) and down on hazel (61% to 55%, above its 48% line). Debt a resident is within 0.6 of a coin of the baseline on every seed, newcomers included: the wave's flows only start at the Town, and willow alone is one by day 70. The health column is the baseline's, flag for flag. Of the newcomer rows, three are the baseline's to the digit and willow's has fewer lean days (7 to 4).

### The bench beside the hub

`npm run bench` on the hub at `51709b71` and on this branch merged with it, one after the other on the same quiet container: both meet every budget. The lines they share are level (town growth 0.645 and 0.667 ms, market 0.749 and 0.785, the evening 0.893 and 0.975, guests' planning 0.085 and 0.083, on an ordinary host). The two new lines, read and then held against the host's calibration (both in `bench-report.json` as `readMs` and `atReferenceMs`):

| Line | read | on an ordinary host | budget |
|---|---|---|---|
| town districts night: 15 districts over 378 lots, a restyle in every third | 1.41 ms | 1.262 ms | 2 ms |
| town patterns: 400 residents, 555 pieces, all 28 patterns | 4.39 ms | 3.928 ms | 6 ms an hour |

The Town fixture's year hashes the same in Node and in a browser worker (`determinism.spec.ts`).

### The checks

With the tuned hub (`d140740e`) merged: typecheck, lint, build and the fast tier (683 files, 6,540 tests) pass here, and the long tier passes in CI. The e2e smoke set passes 7 of 8 here; the eighth is `coop.spec.ts`, whose 250 ms latency line reads 1,495 ms in this container. Before that merge: the bench, the long tier here, and the Town fixture's year in Node and a browser worker. The audit's Town run fails on one flag, `business-short` on the brickworks, described below; the check stands as it was. Left for the finished hub: the fixture regrown, the lanes, the full audit, the outcomes, and `SPARE_TIMES` in the contracts advisor.

### What the runs say, for I4X

Every number here, and in the report and lanes tables above, was read before the tuning round these findings led to (Rulings 50 to 57 in the wave notes): it is the before of that round's before and after.

- **The Town is reached late or not at all, and the goal that holds it is Craftsfolk.** On the whole wave (`npm run road`, 120 days, tuned): rowan claims it on day 41 and willow on day 66; hazel, oak, birch and ash never do. No newcomer pair does. For the tuned towns every other goal comes in by itself: residents between day 60 and 120, a pattern late, and `wares` last where it is open.

  | Town Charter, goals open | day 60 | day 90 | day 120 | best Craftsfolk residents |
  |---|---|---|---|---|
  | willow | patterns 7/8 | claimed 66 | | 41 on day 65 |
  | hazel | craftsfolk 5/40 | craftsfolk 12/40 | craftsfolk 6/40, wares 1/2 | 22 on day 41 |
  | oak | residents 109/120, craftsfolk 4/40, patterns 7/8 | craftsfolk 12/40, patterns 7/8 | craftsfolk 6/40, wares 1/2 | 29 on day 115 |
  | birch | residents 84/120, craftsfolk 5/40, watch 0/6 | residents 107/120, craftsfolk 8/40, watch 0/6 | craftsfolk 20/40 | 25 on day 118 |
  | rowan | claimed 41 | | | 50 on day 40 |
  | ash | craftsfolk 9/40 | craftsfolk 1/40 | craftsfolk 3/40 | 14 on day 112 |
  | willow/newcomer | craftsfolk 2/40, patterns 7/8, pages 1/2 | craftsfolk 0/40, patterns, food, wares, pages | craftsfolk 3/40, food, wares, pages | 11 on day 49 |
  | hazel/newcomer | residents 97/120, craftsfolk 6/40, wares, watch, pages | residents 105/120, craftsfolk 0/40, wares, watch | craftsfolk 0/40, wares 1/2 | 10 on day 72 |
  | oak/newcomer | residents 55/120, craftsfolk 0/40, patterns, wares, watch | residents 78/120, craftsfolk 3/40, patterns, watch | craftsfolk 3/40, patterns 7/8, wares 1/2 | 4 on day 118 |
  | birch/newcomer | residents 68/120, craftsfolk 8/40, wares, watch, pages | residents 100/120, craftsfolk 0/40, wares, watch, pages | craftsfolk 0/40, food, wares, pages | 16 on day 51 |
  | rowan/newcomer | craftsfolk 2/40, wares 1/2 | craftsfolk 6/40, wares 1/2 | craftsfolk 5/40, wares 1/2 | 13 on day 95 |
  | ash/newcomer | residents 78/120, craftsfolk 29/40, watch 0/6 | residents 85/120, craftsfolk 26/40, watch 0/6 | residents 90/120, craftsfolk 10/40, watch 0/6 | 33 on day 94 |

- **The count falls as well as rises.** Craftsfolk households drop back a tier all the time, up to six in a season, so a town at 20 is a town at 6 two weeks later. What keeps the rest Settlers is not one thing:
  - *Tuned towns*: savings, alone or with evenings, hold most of them from spring to autumn (hazel on day 90: 24 savings alone, 4 evenings alone, 16 both, 15 something else). Evenings alone matter on willow and little elsewhere.
  - *Winter fuel*: from the second winter on (the third on hazel) nearly every Settlers household lacks "fuel" for part of the winter, 100 to 340 household days a season, and none in any other season. It stops the move up for a quarter of the year.
  - *A herbalist nearby* holds 20 to 95 household days a season on every seed: the reach is short for a town of this size.
  - *Newcomers* never get past the kinds: `wares` and `food` (and `treats`) hold 100 to 340 household days in every season, savings and evenings hardly any.
  - A flat over a shop can never be a townhouse, so its household is held back for good: 18 to 36 household days a season, three to six homes a town.
- **A Town does not pay its way.** Seen in a claimed Town's own books (coins a season of six days):

  | | taxes | upkeep | sales less wages | trade, net | grants and commissions | interest |
  |---|---|---|---|---|---|---|
  | willow, days 67 to 120 (nine seasons) | 277 to 344 | 340 to 399 | -219 to +172 | -261 to +199 | 0 to 200 | 1 to 120 |
  | rowan, days 43 to 120 (thirteen seasons) | 279 to 395 | 313 to 420 | -187 to +198 | -98 to +179 | 0 to 290 | 1 to 90 |

  Taxes fall short of upkeep every season, by 48 to 69 coins on willow and 7 to 34 on rowan (once 25 over). Sales and wages, two far larger sums, nearly cancel and decide the rest: a season is good when sales run past wages. Upkeep by building, before the pressure dial, on willow's day 120 (about 95 coins a day): farmsteads 27, storehouses 16, herbalists 12, workshops 9, corner shops 6; the steam mill and the windmill add 5. On rowan (about 100): storehouses 20, farmsteads 15, herbalists 14, fisheries 13, workshops 12. So the upkeep is the Village's buildings, not the Town's, and a lever that leaves the Village alone has to sit on the income side or on the dial at Town rank.
- **A maker living on bought goods rests a day at a time.** The carrier brings a maker its raw good only once it cannot run a cycle (`addMakerWant`), so one that burns its last just after the cart waits a day and a porter's walk. The Town's brickworks does so with its firewood, and the audit's Town run flags it once (`business-short`, 24 hours). It mends itself, the rule is the Village's, and the check is right about what it saw, so neither was touched.
- **No Merchants household was seen in any run.** Every Craftsfolk home that could move up lacks Wares of three kinds, most lack a clinic and a school in reach, and a watched street by the door.
- **The Steam Engine can take two or three years to learn.** It asks for twenty bricks fired since the seal, but `shortages` (`systems/residents/jobs.ts`) counts bricks as short only under twenty in store, and in a Town short of hands little but a short good gets one. Rowan sealed on day 118 had fired 12 by day 140 and 18 some 35 days later, with 22 bricks in store and both brickworks empty, and learned it about day 186. A line there would mend it: bricks are short while the Steam Engine is next and its count is not in.
- **Hands are the Town's limit.** 65 to 90 jobs stand open, and with the ruling that labor needs no lever there is nothing a Ledger can do but house more folk. Homes come slower than they could, since each needs timber and the cart brings 20 a day at most.
- **The Steam Engine can be learned with nothing to drive.** Neither Town had a windmill or a sawmill when it came. The Steam Engine's card could say that an engine needs one.
- **Posting the Watch is not enough alone.** Six at three doors with the bell and the lanterns still lost 40 goods and the trial on willow; with a tower by each door and a turn-out the same town lost 16 and passed.
- **Town pages hid behind Village ones.** The Pattern Book showed three hints at a time in order, so a Town that skipped the Hedgerow Lane, the Sitting Wall and the Kitchen Garden was never shown a Town page's. Mended on the hub: the hints now keep room for a Town's own.
- **Contracts reward stock, not promise.** Holding the goods one and a half times over at the signing, willow kept one and missed four: the homes buy from the same shelves while the cart waits for its mornings.
