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

Built 2026-12-20 to 2026-12-22 by the I4 master on `cycle/i4x-integration`, beside the wave.

### The merge

- `main` went in once more after I4.0 (P13, #88). Then the ten, each read whole by the master and green in CI before it went in: I4D (#90), I4B (#91), I4C (#92), I4A (#94), I4E (#95), I4F (#96), I4H (#98), I4G (#97), V5A (#99) and V5B (#100); #93 gave the wave's browser tests and two timing tests room for a slow host.
- **No stand-in is left.** `test/stand-ins.test.ts` holds that none comes back; `OWED_SENDERS`, `OWED_FIELDS` and the feats' `PENDING` hold nothing of I4's.
- One save version for the wave: 14. No RNG stream was added.

### The scope and its evidence

Sim tests are in `packages/sim/test`, e2e specs in `apps/client/e2e`; the road's numbers are under The tuning.

| The roadmap's item | Tests | Played |
|---|---|---|
| The Town Charter and its raid trial | `charter/town-charter`, `trials/town-trial`, `trials/town-played.long`, `raids/post`, `raids/coming-doors`; `town-charter.spec` | the road; two browsers |
| The Age of Steam and its moment | `era/era`; `era-moment.spec` (two seats), `era-on-screen.spec`, `render/eraMoment` | two browsers; pictures |
| Steam mills, coal and smoke | `steam/` (the mill, the works, coal, smoke, stoking, a year); `smoke-overlay.spec` | the road; pictures |
| Districts: policies, styles, restyling | `districts/`, `growth/district-policies`, `growth/district-styles`, `traffic/market-quarter`; `districts.spec` | the outcomes' scenes; pictures |
| The Old Town | `districts/old-town`, `hearth/town-patterns` | the road |
| Trade contracts | `agreements/`, `carrier/agreement-loads`; `contracts.spec` | the road |
| Port Amberly | `trade/port-amberly` | the road's flows |
| The Merchants | `tiers/merchants` | two of the road's twelve runs (Left, below) |
| The library, the theater, the post office, the clinic, the inn and its guests | `tourism/`, `services/clinic`; `guests.spec` | the road |
| The seven pages | `hearth/town-pages`, `hearth/town-patterns`, `hearth/town-year.long` | five of them on the road: Allotments, Old Tree Sanctuary, Quiet Lane, Riverside Steps, and Old Town of I4C's; Arcade Street, Bandstand on the Green and Festival Ground only in tests |
| The Town's feats | `achievements/town-feats` | the road |
| Captain Rook, and the bandmaster | `stories/captain`, `stories/bandmaster` | his arc through to the Lighthouse, in its test |

### The tuning

Rulings 50 to 65 in `i4-wave-notes.md` are this cycle's, each with what was measured. In short: the Town Charter ticks a line once and keeps it, and asks for 12 Craftsfolk residents; a sealed Village's building coins are its folk's pay; a contract asks for half of what is spare and is filled from the shops' shelves too; Merchants ask what a town can have; brick is wanted until the Steam Engine is learned; an engine keeps its stokers and its coal comes first; a stretch of town leaves its buildings their own evenings; no Treat pairs with a Town page yet; what a prepared pair does for the trial adds up; an empty home says why it is empty; a Town eats what it grows; and a home burns one firewood a winter day.

On the final rules, founding to day 144 at Standard, every bench seed reaches its Town with both pairs: the tuned one on days 42 to 108, the newcomer one on days 63 to 139. Every tuned pair sees the trial's gang off the first time, five of the six with nothing lost, and four of the five newcomer pairs tried by then do too. The age turns on days 47 to 113; six of the twelve raise an engine; fifty-five contracts are kept and three missed; guests come to ten of the twelve; all eleven Towns past the seal keep an Old Town; Merchants move in on two. A grown Town eats: 15 bad mornings in 805 days of Town, where oak alone had 40 in a hundred. Debt a resident is 18.3 to 19.8 coins with the tuned pair (17.3 to 18.6 at the Village on `main`). The tables are in the wave notes (Tuning the Town), what holds in `13-ledger.md` and `15-progression.md`.

### The dead-end hunt

Each find, and what now holds its class:

- **A Lodge in a grown town planted for ever** (every valley's trap, `main`'s too; five of the six bench seeds had one caught). Fixed by counting its woods over its own reach (Ruling 52); the hunt's `works-in-vain`.
- **A Town's Charter lines were never all true in one hour** on four of the six seeds in a hundred days. A line met stays met (Ruling 50); `goal-unmeetable` watches for a line content cannot meet.
- **A Town that left three old hints up never heard of its own pages.** The Book keeps one older hint while a Town page is left (`roomForTown`).
- **An engine's stokers were taken by every new farm, and its coal waited behind the shops** (Ruling 60); `packages/sim/test/steam/stoking.test.ts` and the engine-year test hold it, and `engine-cold` watches.
- **A contract's goods stood in the shops while the cart went by** (Ruling 61); `contract-unsent`.
- **An Old Town swallowed the taverns inside it, and a bandstand on its green lost its band night** (Ruling 59); `PLACES.streetPatterns` and `Place.hosts`, with tests.
- **A prepared trial lost anyway** (Ruling 62): towers took the crew a door needed, the bell shut the gates on the Watch, the turn-out stood where the Watch already did, and nothing named the three doors. `ThreatView.doors` names them, and the trial's scenes on grown Towns hold the rest. The final road found the last of it: a guard stepped two tiles off a door to meet a raider, and a door is kept only from one, so rowan failed twice and birch once with every door posted. `test/raids/post.test.ts` now plays a gang against two doors a few tiles apart.
- **A dozen homes stood empty with the Homes bar quiet** (Ruling 63): `arrivalsHeld`, read by the bar, the home's card and the feed.
- **Grown Towns starved at the end of every winter** (Ruling 64), a fault of the wave: at three hundred folk the food was grown and stood at makers' doors, golden in the fields or in a granary the shops' porters did not reach, and homes took both of every night's starts from the farms. No table had read a breakfast; the road and the outcomes do now, and the hunt has `food-uncollected`.
- **A home burned two firewood a winter day** where every word in the game says one (Ruling 65), `main`'s fault too; a test runs a winter day's two passes together and counts the logs.
- **A claimed Town's bench play turned down nearly every contract**, a fault of the bench and not of the game (Ruling 56).

A reader who had not written them then went through these fixes with scripts of their own and found eight things, each shown on a saved Town; seven are fixed, each with a test. Two could have stopped a town for good: two bakers with no grain counted as food places waiting for hands and held back every new farm, which was what would have grown the grain; and the long walk took every porter of a storehouse, so a site beside them waited for ever. A winter farm's hands stood at the rows already cut with the sheaves a few steps on, and the whole crew was let go and hired again each time the door filled. The three doors a gang wants were counted once a night, and by dusk it went for another on a third of days. A shelf nobody could walk to stopped the walk for the town, and a granary on an evening street read as empty at five. The eighth is left: in a hungry town a dozen hands a day go into the porters' places in the evening, when the doors are full, and out again in the morning (`haul` in `systems/residents/jobs.ts`); nothing was seen to suffer by it.

**The audit** (`npm run audit`, hazel's and the Town's runs read again on the final rules) ends with five flags, no stuck command and no stalled Hearth site. Each was followed:

- Hazel's tavern site, twice (the year's run and the Village's play the same days), waits from day 14 to 18 for six bricks. The cart brings twenty units a visit and loads the new homes' timber first, four mornings running. The order is `main`'s, which has no such site on this seed; a turn for each good a site waits on would end it, and moves every valley's cart, so it is a round of its own.
- On the Town fixture: a cider maker a day without fruit, five coins in the treasury when the cart called; two homes of 160 without breakfast a second morning, each with somebody at the counter as the check looked, and nobody hungry the next day; four food places open with 2.9 days of food in store, just under the three at which hands move.

**The outcomes** (`npm run outcomes`): 62 pass, 30 miss, 17 do not apply. The Villages' misses are R2's and R3's own rows, as on `main` (willow's two runs miss 12, `main`'s 14). Every scripted scene of the Town passes, the trial prepared and unprepared among them. The Town's misses are the Merchants, one morning with 11% of the homes without breakfast, the pages the bench never finds and The 15-Minute Town.

**The lanes test** passes its rule on all six seeds: with the Hearth away a town ends at 21 to 51% of its size, with the Ledger away at 10 to 27%, and neither has a Craftsfolk home. Its other half, the decisions count, does not (Left, below). **The evening goal**: willow's worst fair evening has 48% of the folk out who could be (45% on `main`) and hazel's 50%. The newcomer pair's is worse than `main`'s (35% against 58% on willow), which fits a town that now grows on for its Charter faster than it adds places to go.

### The player's chair

Read and played in the running game: every book, card and inspector line of the grown Town, in words and in pictures; and two browsers on one valley from the eve of the trial through the raid at dusk on day 5, both seats reading the raid's report and then the title card that waits behind it, and on into the Age of Steam (rowan from day 64, Standard; the pull request has how far they played and the hash checks). What it turned up, all fixed: a missed contract's fee read "forfeits" in the Purse; the Watch's board called a town with eight raids seen off "Untested" once its valley was opened again; "78 of 40 coins spent today" on the trade page; a building's card read its first level's numbers at its third; the Kitchen Garden's chip was cut off before its point; the title's focus landed a frame late, which is why `title-menu.spec.ts` failed now and then; the Charter's board did not say that a ticked line stays ticked; a contract said its goods "would have to be made" when the town had them in reserve, and "now" of a count days old; and the title card promised fireworks at dusk to a seat that opened the valley a year after them.

### The look

Every new scene of the shots tool taken on the merged tree and looked at one by one: the Steam town by day, at golden hour and at night, the gas lamps against the Old Age's, a works' plume in a light air and in a gale, the era's and the Old Town's pieces near and far, band night, the evening the era turns with its fireworks, the clothes on the third day and a season on, and the board, the trial, the title card, the districts and a contract on the grown Town. Some scenes could not show what they were for and are mended in `tools/shots/shots.mjs`: the title card stood in front of the fireworks, the clothes, the gas lamps and the band, and the smoke scene's town had no engine. The pictures are on the pull request.

V5B's 12 ms for the still frame on a laptop's GPU is not measured: the cloud has no GPU. Measure this laptop, in Settings, settles it.

### The checks

- Typecheck, lint, the build, both test tiers, the bench and all five shards of the two-browser suite pass in CI; the pull request has the runs. The fast tier is 7,023 tests.
- A version 13 valley opens at version 14 and plays (`test/saves/version-13.test.ts`), and the older fixtures through every step. A year of the grown Town hashes the same in Node and a browser worker (`determinism.spec.ts`).
- The first page is 769 KB of script and style gzipped (710 on `main`; the cap is 1.5 MB), and all the game's script 2,150 KB (2,006).
- The raid run's bench: 0.14 ms a tick (budget 0.5) with 12 raiders and a Watch of 8.

### Left, and for the owner

In the order I would take them:

- **Merchants are rare**: two of twelve runs, three households at most. On the grown Town the nearest of 18 Craftsfolk homes lacks two things; all 18 lack a school within reach, 16 a third kind of Treat, 13 a clinic. A pair can site a school where the homes are and the autoplayer does not, so the playtest should say (Ruling 57).
- **The decisions limit** (150 in 70 days) was written for a Village. With a Town inside those days the tuned pair sends 93 to 193 commands, over it on three seeds of six (four on the lanes' own run): some three fifths of them buildings, streets and zones, none a pause or an order. The owner's to rule on (`22-quality.md`).
- **A town can outgrow its fields, and its woods.** Willow took on 71 folk in its fifth year, met the winter with 3.7 days of food and had a hungry week in spring; oak's newcomers took on a hundred with six farm lots standing free and the bar saying they were too far from a storehouse. Hazel built over the woods of all four of its Lodges, went into its fifth winter with three days of firewood where the season card asks for eight, and had no fire in any home on its last two days. The game says each of these as it comes; the autoplayer does not look past its porters' reach for a new Lodge (`lodges`, `tools/bench/src/advisors/land.ts`), and wave two's bench cycle should teach it.
- **The last frame budget**: V5B's 12 ms on a laptop's GPU.
- **The smoke overlay is faint on snow**: the plume's tiles read once looked for, the wind's pale arrow hardly.
- **A site's brick waits behind other sites' timber** on a full cart (the audit, above).
- **Porters' places** in a hungry town fill in the evening and empty in the morning, a dozen hands a day.
- **The raid's report** says "The morning after" and "this morning", and a gang seen off by a prepared Watch is gone by ten at night. `main`'s words, now read in the evening more often.
- **The bench never finds** Arcade Street, Bandstand on the Green or Festival Ground, and cannot make three pages it is hinted at (wave two's notes): wave two's bench cycle teaches it.
