# I4.0: Town contracts

**Iteration**: I4 Town, wave one (The Town; `docs/build/i4-wave-notes.md`). **Wave**: serial, built by the I4 master on `cycle/i4x-integration` (the hub) with executor agents. **Depends on**: P13 (on the hub). **Unblocks**: I4A to I4H, V5A, V5B. **Ports**: client 5270, relay 8880.
*Rewritten 2026-12-20 against the code at P13's head (the R3X draft of 2026-11-23 predated P4 to P13).*

## Goal

Wave one's contracts exist in their final form on the hub, compile, pass their tests and run a fresh valley and a migrated version 13 valley on stand-ins that keep today's game, so the ten wave cycles build in parallel against types that will not move, each in files no other cycle edits. Policy is additive (`31-parallel-development.md`, Contracts policy). The wave adds saved state, so this cycle takes save version 14. It wires every reader the wave changes in files no wave cycle owns to typed stubs, and makes the wave notes and the briefs final.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (all of it: the rulings, ownership, stand-ins and handshakes are this cycle's spec)
- `docs/spec/18-eras.md`; `docs/spec/20-architecture.md` (R3, P7 and P12 contracts: the form of the section this cycle writes); `docs/spec/21-networking-and-saves.md` (Version changes)
- `docs/spec/31-parallel-development.md` (Contracts policy, Registries, Build and review loop)

## You own

`packages/sim/src/contracts/**`, `packages/content/src/types.ts` and the content the contracts need to validate (stand-in defs and tuning in the new content files the wave notes name), `packages/protocol/src/messages.ts` (additive, if needed), `packages/sim/src/commands/**` (the new handlers), `packages/sim/src/state/**` (version 14), `systems/index.ts` (the four slots), the new systems' stub files, the one-line reader wiring of task 5 and the small real pieces of task 6 in files no wave cycle owns, `apps/client/src/state/mirror.ts` (the four signals), `apps/client/src/render/kitGeometry.ts` (the era in the kit params), `packages/art/src/kits/types.ts` (`KitAnchors.stacks`), the goods' client tokens and icons, `test/**` (the stand-ins test, the names test's ids, the sender test's cycles), `packages/sim/test/**` for the above, `docs/build/i4-wave-notes.md`, the I4 and V5 briefs, the "I4 contracts" section of `20-architecture.md`, version 14 in `21-networking-and-saves.md`.

## Tasks

1. **Types** (`packages/sim/src/contracts/town.ts`, new, and additive members elsewhere):
   - Era: `EraState { now: Era; since: number }` (absolute day); `WorldState.era?` (absent: the Old Age since founding); `Building.era?: Era` (absent: `old`), `Building.restyled?: true`; `CharterState.sealed?: string[]` (Charter ids sealed, in order); `EraView { era; since: number | null; opens: { hearth: string[]; ledger: string[] } }`; event `era.changed`.
   - Steam: `Building.smoke?: number` (today's plume, 0 to 100); `BuildingRuntime.burned?: number` (units burned since the last settling); `BuildingView.smoke?`; `WindView { dir: 0..7; strength: 0..3 }` (dir is the way it blows: 0 north, clockwise); `WeatherView.wind?`.
   - Districts: map layer `district` (Uint8, appended to `LAYER_NAMES`); `DistrictRow { id; name; policy: DistrictPolicyId | null; style: string | null; restyle?: { style: string; startedTick: number } }`; `DistrictsState { list: DistrictRow[] }`; `WorldState.districts`; `DistrictPolicyId = 'market' | 'mill' | 'garden' | 'old-town'`; `DistrictView` (id, name, policy, style, era of its style, tiles count, the restyle under way); event `districts.updated`; `BuildingView.era?` and `district?`.
   - Trade contracts: `Agreement { id; neighbor; good; amount; price; fee; offeredDay; deadline; status: 'offered' | 'accepted' | 'kept' | 'short' | 'declined' | 'lapsed'; delivered }`; `AgreementsState { list: Agreement[]; next: number; kept: number; short: number }`; `WorldState.agreements`; `AgreementView`; event `agreements.updated`; ledger category `forfeits` (expense, appended).
   - Tourism: `Guest { id; inn: EntityId; arrived: number; nights: number; stops: [place: string, hour: number][] }`; `TourismState { guests: Guest[]; next: number; season: { guests: number; pennies: number } }`; `WorldState.tourism`; `TourismView`; event `tourism.updated`; `PlaceState.guests?: number[]` (by evening, as `visitors`); `PlaceView.guests?`; `DrawParts.performance?`; `AgentFlags.guest` (16384).
   - Content types: `DistrictStyleDef.era?`; `DistrictPolicyDef` and `DistrictTuning`; `SteamTuning`, `AgreementTuning`, `TourismTuning`, `EraContent` (the moment's words and what each era opens); `NeedsBasket.near?: [def: string, tiles: number][]` and `watched?: number`; `HostDef.rooms?` and `favoredBy?: { traits: string[]; bonus: number }`; `CountWhat` members `watchMembers` and `agreementsKept`.
   - Commands (each in its own commit, at two-space indent in the union so the sender test reads it): `district.paint { id; tiles }` (id 0 clears; a new id, the next free up to 15, makes a district), `district.setPolicy { id; policy }`, `district.setStyle { id; style; restyle? }`, `district.rename { id; name }`, `district.remove { id }`, `agreement.accept { id }`, `agreement.decline { id }`.
2. **Content** (stand-in numbers and existing looks, every number *tune*):
   - Goods appended after the twenty-five, never reordered: `coal` (Fuel, raw), `glass` (Materials, made), `tea` (Treats, raw); their tokens, rules and icons in the client (`ui/theme.css`, `ui/styles/goods.css`, `ui/goodIcons.tsx`).
   - The Town Charter (`charters.ts`; rank `town`, from `village`; the goals, the `raid` trial's name and blurb, unlocks `['merchant']`, its proclamation); the Merchants basket (`baskets.ts`); `townBuildings.ts` (clinic, Merchants' house); `steamBuildings.ts` (steam mill, Glassworks, Printing Press); `eveningBuildings.ts` (library, theater, inn, post office, the Lighthouse); the three innovations (`innovations.ts`, with conditions that cannot hold while the era stays old); `steam.ts`, `districts.ts`, `agreements.ts`, `tourism.ts`, `era.ts`; the two Steam styles and `era` on the four starters (`styles.ts`); Port Amberly appended last (`neighbors.ts`); the seven pages and Old Town (`townPatterns.ts`, `oldTown.ts`; rank `town`, detectors not registered); the era's pieces and the pages' unlock pieces (`townDecor.ts`, `oldTown.ts`; `eras` on the era's pieces); the feats (`townAchievements.ts`).
   - Validation passes: every def names goods, pieces, buildings and unlocks that exist; the pinned counts in content tests move with a line saying why.
3. **Commands**: the seven handlers validate (rank, ids, tiles through `checkTiles`, names through `cleanName`) and store, with a test each; district names come from `districtName` (a stub); `season.setPlan` accepts `buildFirst: 'district:<id>'` for a district that exists. `OWED_SENDERS` names I4G for each (widen the sender test's cycle unions).
4. **Systems**: register `districts` (25), `steam` (31, daily in the weather's tick), `agreements` (47), `tourism` (101) with stand-ins that do nothing; `packages/sim/test/turn.test.ts` pins them.
5. **The cross-track API with stubs, its readers wired now** (the wave notes' table): `smokeAt` in charm's compute (noise, before the muffle); `steamRoom` in `capacityOf`; `worksWants` in the carrier's essentials; `worksLate` in `keepsLongHours`; `deliveryFirst` in the porters' job order; `performanceAt` in the draw; `writeGuestRows` in the agent frame; `agreementsKept` and the feats' predicates in conditions; `innByRiver` in conditions. Each stub returns at once and is marked `// I4 stand-in (I4x): ...`.
6. **Small real pieces** (each keeps today's game):
   - `valleyEra`, `buildingEra`; `Building.era` set at a site's creation from the valley's era (absent while it is old); the era gate in `meetsRequires` (a def with `eras` waits for the earliest era it lists).
   - `windOf` (a compass step and a strength from the seed, the day and the weather; no trigonometry) and `WeatherView.wind`.
   - `districtAt`, `DistrictView`, `districts.updated` from the commands.
   - The Charter sequence: a claimed Charter with a trial leaves the next Charter off the board until sealed (the stand-in holds it off even after the seal); the judge appends to `sealed`; `trialPassed` reads `sealed` too.
   - `plannedCounts` exported from `residents/round.ts`; `HostDef.favoredBy` read by the taste (returns at once for a host without it); `recordSale` takes a guest flag (counts the place row, the Town Book and the outlet's round sales, not the residents' tally).
   - Coal in `INPUT_ONLY`; tea kept out of the Treats line's missing flavors until a neighbor that sells it is reachable.
   - `buildingView` gains `era`, `district`, `smoke`; the four views and events; the Mirror's `era`, `districts`, `agreements` and `tourism` signals (loaded from the snapshot, kept from the events).
   - `params.era` in the client's kit params, absent while it is old (so no key changes and nothing rebuilds); `KitAnchors.stacks` (empty on every kit).
   - The counts `watchMembers` (real) and `agreementsKept` (stub); the predicate `eraAtLeast` (real).
7. **Saves**: `SAVE_VERSION` 14 and a frozen, idempotent `state/migrate14.ts` (`migrate13to14`; it reads no system code or content, keeping its own small tables): the `district` layer all zeros; `districts`, `agreements` and `tourism` empty; every per-good array padded for the three new goods (everything `migrate9.ts` padded, plus `carrier.shipped`, `supplies.drawn` and `supplies.carried.units`, the places' `customers` and `goodEvenings`; sizes read from the save); Port Amberly's trade row (drift and impact at 1000); the three innovation rows in sorted place; the `forfeits` slot in every money array; `charter.sealed` from a passed trial. A real version 13 Village fixture, written at the hub before the bump with `TUNE_SAVE=<file> npm run tune -w @qoti/bench <days> <seed>` (a sealed First Winter, masters, Town Book pages, lit lamps), tested to load, play on, and save and load to the same hash (`packages/sim/test/saves/version-13.test.ts`), and the older fixtures through every step. The hash covers the new state (`state/hash.ts`, `serialize.ts`). Pinned hashes move with the rule named: the golden year, the carrier's inert snapshot, the worldgen pins.
8. **Stand-ins and names**: every stand-in marked; `test/stand-ins.test.ts` (in the repo project, reading `git ls-files` as `test/names.test.ts` does) holds that every `I4 stand-in (X)` names one of I4A to I4H, V5A, V5B; `test/names.test.ts` knows the V5 and V6 ids.
9. **Docs**: the "I4 contracts" section in `20-architecture.md`; version 14 in `21-networking-and-saves.md`; the spec lines the rulings change (`12-hearth.md`'s I4 list, `19-evenings.md`'s bandstand ruling); the wave notes and briefs final against the built names; the board's I4 rows.

## Acceptance criteria

- [ ] The contracts match the wave notes and `18-eras.md` (Data); content validation passes; every new command has a handler test and an owed sender naming I4G; the stand-ins test and the system order test pass.
- [ ] A fresh valley and the version 13 fixture (migrated) run 10 in-game days on stand-ins with no error, the money invariant intact and the same hash twice, in Node and in a browser worker (`e2e/determinism.spec.ts`); nothing a player meets changes but the Town-rank teasers in the picker and the Town's pages and feats listed as unwritten; `npm run lanes -w @qoti/bench` passes.
- [ ] `npm run shots -- grown` on the hub after I4.0 matches the same scene before it (the eight looks).
- [ ] Typecheck, lint, both unit tiers, build, `npm run e2e:smoke` and the bench pass (the bench compared with the hub before I4.0 in the same container).
- [ ] The "I4 contracts" section, version 14, the wave notes, the briefs and the board are done.

## Out of scope

The real systems (I4A to I4F), the panels (I4G), the bench (I4H), every look (V5A, V5B), anything of wave two.

## Notes

- Every number is *tune*; stand-in numbers can be rough, but keep stand-ins cheap: every hook returns at once when it has nothing to do.
- No new RNG stream.
- Run as the build and review loop: the master keeps the contracts, the migration, the wiring and the docs; executors take the content stand-ins, the command handlers with their tests and the client tokens.

## As built

Built 2026-12-20 and 21 by the I4 master on `cycle/i4x-integration`, with three executors (the Town's buildings and Charter; the pages, pieces, feats and styles; the seven command handlers) in worktrees, each reviewed and merged.

- **Contracts** as the tasks say, with these differences: `WorldState.era` is required (`{ now: 'old', since: 0 }` from founding, the migration adds it) rather than optional; `BuildingView.district` was dropped before the wave (a building's district is the `district` layer at its tiles, which the client has; `districtAt` in the sim); `writeGuestRows(state, out, n, grow)` takes the agent frame's growth callback like the day visitors' rows; the agreements system runs hourly at 54 past, so offers come at 09:54 and deadlines are judged at 23:54; `GoodDef.rank` (new) gates the Town's goods.
- **Today's game kept, measured**: the golden year (`r1-year.json`, recorded before I4.0) replayed on the hub after I4.0 matches the state before I4.0 hour by hour, every field it had (505 hours compared; per-good arrays cut to the twenty-five goods, money arrays to the twenty-two categories), and the autoplayer sends the same 436 turns, so the golden script did not move. The check caught tea joining the Treats basket's flavors (every household's Treats demand split seven ways from the first evening) and the Craftsfolk shortages naming tea: `goodOpen` (`state/village.ts`) now keeps a good of a later rank out of the baskets' asks, the Balances lines and the shortages until the valley reaches it. Coal is in `INPUT_ONLY`. The growth pass picks styles from `stylesOpen` (the eras reached), so the four starters keep their order.
- **Small real pieces beyond the tasks**: `eraOpen` (the era gate for buildings and pieces), `InsertOptions.era`, the Town views split by owner (`view/era.ts`, `view/districts.ts`, `view/agreements.ts`, `view/tourism.ts`).
- **Saves**: version 14, `state/migrate14.ts`; the fixture `v13-willow-day60.json` (seed willow, 60 days, written at 0bd03536) and `packages/sim/test/saves/version-13.test.ts`.
- **Names**: I4.0's own contract comments had opened with "I4:" (the names test's cycle tag); they say what the field is now. The names test knows V5 and V6; `test/stand-ins.test.ts` holds that every marker names a wave cycle and is a comment.
