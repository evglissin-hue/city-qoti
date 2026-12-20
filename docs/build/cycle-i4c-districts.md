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

- [ ] No `I4 stand-in (I4C)` marker is left.
- [ ] Each policy and a restyle visibly change a headless Town as specified; Old Town is found after the era turns and broken by a restyle.
- [ ] Growth's night stays inside its 2 ms at City scale with districts and policies (the bench's growth lines; compare with the hub in the same container); `worksLate` and the evening-street check cost nothing measurable for residents and tiles outside a district; the lanes test passes and the evening goal's worst fair evening is reported with a mill quarter.
- [ ] A year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers and build pass.

## Out of scope

The district brush, the Districts book and the policy and style choosers on screen (I4G); drawing styles and eras (V5A); lamps and street furniture by district (V5B); the advisors (I4H); parcels (wave two).

## Notes

- `keepsLongHours` and the porters' order are called for every resident and every job: `worksLate` and `deliveryFirst` return at once when the valley has no mill quarter.
- `Building.era` changes only by restyling (and is set at a site's creation, by I4.0's code and your old-town growth): never set it anywhere else.
- `content/styles.test.ts` pins the style ids, `validate.test.ts` accepts only decor and building ids in a pattern's unlocks, and the art kit's `districtStyle` matches ids by substring (the Steam ids avoid it; V5A draws them).
- Growth already counts construction sites toward its limit of three at a time: restyle jobs are not sites, so they never hold growth back.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Filled in by the cycle.
