# I4C: Districts, policies and styles

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4c-districts`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable (it crosses zoning, growth, construction, traffic and the patterns). **Ports**: client 5273, relay 8883.
**Depends on**: I4.0. **Runs alongside**: I4A, I4B, I4D to I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 26 to 31).*

## Goal

From Town rank the town is drawn into districts, each with a policy in place of new chains and a style. A market quarter lights up its streets of an evening and favors shops, a mill quarter works late and has the porters' first call, a garden quarter grows no workshops and is a pleasant place to live, an old town keeps growing in the Old Age. Buildings that grow in a district take its style; a district restyled to the Age of Steam is rebuilt by the builders a building a day for paint and materials, and a revival of an older look costs the same. A cluster of older buildings kept around a gathering place is an Old Town, a pattern of its own, and restyling one of its buildings breaks it. With no style chosen, a lot leans toward the town's calling, as R3C left for this cycle.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 26 to 31; File ownership I4C; Handshakes; the order of a day)
- `docs/spec/13-ledger.md`: Zoning and growth, Districts, Levers, The season plan; `docs/spec/19-evenings.md`: Evening streets
- `docs/spec/12-hearth.md`: District styles, the Pattern Book (how a rule is written); `docs/spec/18-eras.md`: Rules (eras layer; restyling; revivals), Old Town
- `docs/spec/15-progression.md`: Callings (style weights; the R3C As built); `docs/spec/10-world-and-building.md`: Customization, Moving
- `docs/spec/20-architecture.md`: I4 contracts

## You own

The I4C paths in the wave notes: `packages/sim/src/systems/districts/**`, `systems/zoning/**`, `systems/growth/**`, `systems/construction/**`, `systems/traffic/**`, `systems/hearth/patterns/detectors/oldTown.ts` and its registry line, `view/districts.ts`; content `districts.ts`, `styles.ts`, `oldTown.ts`, the reading of `callings.ts`'s `styleWeights`; tests in `packages/sim/test/{districts,zoning,growth,construction,traffic}/`.

## You can rely on

- I4.0: the `district` layer and `DistrictsState` rows; `district.paint`, `setPolicy`, `setStyle` (with `restyle`), `rename` and `remove` (validate and store; the brush is I4G's); `DistrictPolicyId`, `DistrictPolicyDef` and `DistrictTuning`; `DistrictStyleDef.era` on the four starters and the two Steam styles (`terrace`, `crescent`); `Building.era` and `restyled`; `valleyEra`; `districtAt` (real); the stubs `policyAllows`, `policyDesirability`, `styleFor`, `growsInEra`, `worksLate` (wired into `keepsLongHours`), `deliveryFirst` (wired into the porters' job order), `eveningStreetAt`, `districtName`; `season.setPlan`'s `buildFirst: 'district:<id>'`; `DistrictView` and `districts.updated`; the `districts` system (25); Old Town's pattern def and its two pieces (`oldTown.ts`), its detector not registered.
- As built: lots, growth and the style pick (`pickStyle(state, lot)` in `systems/growth/desirability.ts`, run when a lot is cut; `growLot` in `growth/api.ts` copies `lot.style`); the trade choice (`tradeTerms`, `chooseTrade`; P12G's place term and `tradeCalls`, `callingSites`); lot desirability in zoning's hourly slice; the demand bars (`growth/bars.ts`: `freeLots`, `craftPull`); builders and jobs (`systems/construction/index.ts`: `matchBuilders`, every 20 ticks from 08:00 to 19:00), `buildsFirst` (`construction/first.ts`, an exact zone id today); evening streets (`road.setEvening`, `Flags.evening`, carts keeping off 17:00 to 21:00 in `traffic/evening.ts`); `keepsLongHours` (builders, porters and carters work to 19:00 and plan their evening late); P12G's `decorCost.ts` (paying a piece from the town's whole stock) as the model for paying a restyle; the patterns engine and a detector's shape (`systems/hearth/patterns/shared.ts`).

## Tasks

1. **Drawing districts**: a district is named from what stands there, as places are (`districtName`), renamed by either seat; a tile in one district at most; up to 15 (*tune*). From Town rank.
2. **The policies** (Ruling 27), each read where it applies and each with an effect a player can see:
   - **market**: `eveningStreetAt` is true on every street and lane tile in the quarter (carts keep off from 17:00 to 21:00, the evening grid counts it pleasant), and its Shops lots come first in growth's order (`policyDesirability`).
   - **mill**: `worksLate` is true for the hands of workshops in the quarter, so they work to 19:00 and plan their evening at 19:00 as builders do (more output, fewer of them out in the early evening: measure the lanes test and the evening goal with a mill quarter); `deliveryFirst` puts the quarter's workshops first in the porters' order.
   - **garden**: `policyAllows` refuses every workshop trade in the quarter; the bars, P12G's calls and the health readers leave its Workshops lots out, so nothing says it is waiting for them; its homes gain desirability.
   - **old-town**: `growsInEra` is the Old Age for growth in the quarter whatever the valley's era; restyles never touch it.
   Say in the pull request how each shows its effect (the audit's case for a policy that changes nothing).
3. **Styles** (Ruling 28): `styleFor` gives a lot in a district the district's style, read when a building grows (`growLot`), not only when the lot is cut; a lot with no district style leans by the town's calling (`CallingDef.styleWeights`, through the earned callings in `townBook.callings`), else C4B's pick. Styles are keyed by era: a district may take a Steam style only once the valley is in the Age of Steam.
4. **Restyling** (Ruling 29): the 06:10 pass hands the builders the day's restyle jobs, one building a day per district (*tune*), nearest the district's middle first. A job is a builder's task (not a site: the building keeps working and housing), pays the style's materials from the town's whole stock at its start (as `decorCost.ts` pays a piece) and paint in coins (`construction`); with the stock short it waits. Done, the building takes the style, the style's era and `restyled`. Landmarks and the Town Hall are skipped; a building's own custom choices win over the style's defaults; footprints never change. The district's row records what is done and what waits.
5. **Old Town** (Ruling 30): the detector (six or more buildings of an earlier era than the valley's within 6 tiles of a well, the Market Square or a fountain, none restyled), the site bonus, unlocks and hint as content says; more guests for I4E (it reads the site's existence: say how in your pull request). A restyle or removal of a member breaks the site; before the era turns none can exist.
6. **The season plan's district** (Ruling 31): `buildsFirst` reads `district:<id>` and the builders take that district's sites first; a zone id keeps working.
7. **Tests**: a district painted, renamed, removed; each policy changes what it says and nothing else (evening streets in a market quarter, shops first; a late shift with more output and those hands planning at 19:00; porters first; no workshop in a garden quarter and no waiting bar for one; old town growth in the Old Age after the era turns); grown buildings take the district's style, else the calling's lean; a restyle to Steam rebuilds one building a day for its paint and materials and turns its era; Old Town found after the era turns and broken by a restyle; a seat joining mid-restyle reads the same; a year hashes the same twice (a long test).

## Acceptance criteria

- [x] No `I4 stand-in (I4C)` marker is left.
- [x] Each policy and a restyle visibly change a headless Town as specified; Old Town is found after the era turns and broken by a restyle.
- [x] Growth's night stays inside its 2 ms at City scale with districts and policies (the bench's growth lines; compare with the hub in the same container); `worksLate` and the evening-street check cost nothing measurable for residents and tiles outside a district; the lanes test passes and the evening goal's worst fair evening is reported with a mill quarter.
- [x] A year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers and build pass.

## Out of scope

The district brush, the Districts book and the policy and style choosers on screen (I4G); drawing styles and eras (V5A); lamps and street furniture by district (V5B); the advisors (I4H); parcels (wave two).

## Notes

- `keepsLongHours` and the porters' order are called for every resident and every job: `worksLate` and `deliveryFirst` return at once when the valley has no mill quarter.
- `Building.era` changes only by restyling (and is set at a site's creation, by I4.0's code and your old-town growth): never set it anywhere else.
- `content/styles.test.ts` pins the style ids, `validate.test.ts` accepts only decor and building ids in a pattern's unlocks, and the art kit's `districtStyle` matches ids by substring (the Steam ids avoid it; V5A draws them).
- Growth already counts construction sites toward its limit of three at a time: restyle jobs are not sites, so they never hold growth back.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Built 2026-12-21 on `cycle/i4c-districts` by one session, one round and a review round. No stand-in marker is left.

- **Where a thing stands**: a lot is in the district its middle tile is painted into, a building in the one under the middle of its footprint, a road tile in its own. `systems/districts/api.ts` answers every question from the layer and the rows when asked and stays light (content, the era, footprints), because the residents' schedule, the porters and the evening streets import it; growth's part of a style (the callings' lean) lives in `growth/api.ts` (`grownStyle`), which the first draft had in the api and which made an import cycle through logistics.
- **Names**: `systems/districts/names.ts`, from the street names' words, "Quarter" after them. A district is named after its first stroke and again as it is drawn further, until a seat renames it (the paint command writes the tiles first and then asks for the name: an edit to `commands/district.ts`).
- **Market quarter**: `eveningTile` (`traffic/evening.ts`) is the seat's flag or a road in a market quarter; the cart router, the barrow layer and its signature, the 17:00 route grid and the cart noise read it (two of those are in `systems/movement`, edited to ask `eveningTest`). The carts' route cache is dropped by the district commands through `districtsChanged`. Shops lots: 20 desirability, and first among the Shops lots growth tries.
- **Mill quarter**: a works is any building the content tags `workshop`. `worksLate` and `deliveryFirst` are memoed by workplace for the tick. The late shift ends at 19:00 because it rides on the builders' long day (`keepsLongHours` reads `BUILD_HOURS[1]` and the evening is planned at `PLACES.latePlanHour`); `DistrictTuning.millLateHour` says the same hour and a test holds the three together, since tuning it alone would change nothing.
- **Garden quarter**: `policyAllows` in the trade choice and the calls, `lotGrows` in the empty lots, the free lots, the bar's land reasons and the unanswered-demand health check (one line in `view/health.ts`). The district commands write the bars again when a garden quarter changes. A workshop already standing stays and may retool.
- **Old town**: `growsInEra` and `districtStyle` (a district's Steam style is not grown in one); a restyle set on one is dropped at the next 06:10.
- **Styles**: as `12-hearth.md` now says. The callings' lean is read wherever a calling is earned, a Village included (the golden year earns none, so it did not move).
- **Restyling**: `systems/districts/restyle.ts`, the 06:10 pass and the builders' third kind of work (`construction/index.ts`). One contract addition, agreed with the master: `DistrictRow.restyle.jobs`, the paid jobs with their builder-ticks, so a job survives a save and a seat joining mid-restyle reads the same. A job is opened only on a building a builder can walk to from a staffed builder's place, so a town with no builders pays for nothing and a building across an unbridged river is passed over; `DistrictView.restyle.short` says what the next one waits for (a good, `coins`, `builders`). A restyle job takes one builder ahead of the sites (four builder-hours a district a day), so a town that is always building still gets to it; this is the one way a restyle slows growth, and it is small.
- **Old Town**: the detector as `18-eras.md` now says. A removal ends the site when it leaves fewer than six; a restyle of any building in reach ends it at once (the brief's "a restyle or removal of a member breaks the site", read strictly for the restyle and by count for the removal, since a detector keeps no memory of who its members were).
- **The season plan's district**: `construction/first.ts`.
- **Tests**: `packages/sim/test/districts/` (commands, names, the mill quarter, restyling, Old Town, a year), `growth/district-policies.test.ts`, `growth/district-styles.test.ts`, `traffic/market-quarter.test.ts`, `construction/build-first-district.test.ts`; the long tier's `districts/year.long.test.ts` plays willow's version 13 Village as a Town with four districts for a year (same hash twice and for a seat joining halfway, the money invariant held, seven buildings restyled); `apps/client/e2e/determinism.spec.ts` replays the same year in a browser worker.
- **Checks** (2026-12-21, in this container, on the branch with the hub merged): typecheck, lint and build pass; the fast tier passes (651 files, 6,227 tests); the long tier passes (111 and 120 tests, the golden year unmoved); the e2e smoke set passes but for the co-op latency check (1,439 ms against 250, the container's software rendering); the district year hashes the same in Node and in a browser worker (`f614bd90dce450bb`); the audit passes with no dead-end flag; the lanes test passes (Ledger 93 of 150 in 70 days, as on the hub: the autoplayer draws no districts).
- **The bench against the hub, same container**: one full run each. Every line is inside its budget on both but the r1 carrier day on this branch's run (0.55 ms against 0.46 on the hub's run, budget 0.5; this cycle does not touch the carrier, and the carrier R1A line moved the same way, 0.44 against 0.35: the host). The growth night read 1.95 ms on this branch's run and 1.33 on the hub's, so it was measured alone, alternating the two builds in fresh processes: 1.57 and 1.68 ms cold on this branch against 1.59 and 1.44 on the hub, 0.91 to 1.02 ms warm on both. Districts cost growth's night nothing that can be measured in a valley without them. Round planning 0.181 ms a tick (hub 0.197), the r2a planning difference 0.320 (hub 0.310): `worksLate` costs nothing measurable with no mill quarter.
- **A mill quarter and the evenings** (`npx tsx tools/measure/mill-quarter.ts`: each bench seed for 70 days as it is, and with every workshop in a mill quarter from day 20; an extreme, since a player draws one over some works):

  | Seed | Worst fair evening | Mean fair evening | Late hands | Residents | Made by the works |
  |---|---|---|---|---|---|
  | willow | 56% to 45% | 77% to 75% | 27 | 144 to 140 | 5,439 to 4,721 |
  | hazel | 61% to 50% | 78% to 71% | 18 | 119 to 103 | 6,421 to 6,342 |
  | oak | 44% to 30% | 67% to 50% | 32 | 111 to 123 | 5,708 to 6,952 |
  | birch | 63% to 51% | 80% to 71% | 15 | 92 to 74 | 3,551 to 3,111 |

  The late shift does what the ruling says (the bench is manned to seven, the hands are out later and fewer of them find a place), and the cost is large when the whole town works late: the worst fair evening falls 11 to 14 points and three of four towns end smaller, because quiet evenings hold homes back. The works make more per resident on three seeds (hazel 54 to 62, oak 51 to 57, birch 39 to 42; willow 38 to 34) but more in all only on oak. For I4H and I4X to tune; the lever is in `systems/residents` (see the mill quarter above).
- **Dead ends looked for** (the autoplayer draws no districts, so the audit cannot find these): a restyle with no builders, with a building nobody can reach, with the stock or the coins short, on an old town, on an empty district, called off mid-job, its building removed or moved mid-job, its district removed mid-job; a garden quarter over the only Workshops land (the bar asks for land, the health check is not fooled by the lot); a market quarter over a storehouse's street (its doors get no delivery from 17:00 to 21:00, and the building says so, as on any evening street).

