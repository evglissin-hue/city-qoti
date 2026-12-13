# P12: one valley

**Iteration**: after P11, before I4. **Wave**: serial (a master; P12.0, then two waves of executors). **Branch**: `cycle/p12-one-valley`.
**Depends on**: P11 ([evglissin-hue/city-qoti#86](https://github.com/evglissin-hue/city-qoti/pull/86)). **Runs alongside**: nothing. **Carries forward**: P10, Village kinds (`docs/spec/15-progression.md`).

## Goal

The owner's review (2026-12-13): Hearth and Ledger "still feel a bit disjointed", "the dangers are not very present", and the game should be "more interesting and unique". When this cycle is done both players handle the same things (a street at dusk, a riverbank, a turn-out), danger shows in the valley every evening, and each valley has a lean its players picked, goods it is known for and one page for its trade.

## The owner's notes, as a numbered list

The numbers are the review's fifteen ideas. Each track's Today line is its trace in the code.

1. **"let's go for 2,4,5,6."** Ideas 2 (P12A), 4 (P12D), 5 (P12B) and 6 (P12C).
2. **"8, but it needs to be clear to player."** P12G, with a list of its own for exactly that.
3. **"11,12."** P12E and P12F.
4. **"a little bit deeper into specialization of villages, and that starting location would be different, and that could also be picked ... it shouldn't be a restriction."** P12H.
5. **"sold on a world market, but we should make it quite easy, right, and not a grindy process ... I'm happy to automate certain things."** P12I.

## The master's decisions

- **Save version 13 belongs to P12.0 alone.** Its migration declares every new saved field, empty. Five tracks save nothing (the table).
- **The same dangers, shown and shared.** Nothing new attacks, nobody is hurt, and every threat stays telegraphed (P36 names "a scout's report"). The Hearth reads the pressure as a band in words, never the number. On Peaceful the raid tracks stay silent.
- **A load each way stays.** One cart space for imports and exports to fight over was dropped: R1X gave the cart a full load each way because a Village that bought every morning sold nothing. The scarce thing is the room out.
- **Either seat can close anything new**, so a solo founder is never stuck.
- **Every number is a starting point**, marked _(tune)_.

## The tracks

| Track | What                                     | Wave  | Saved state                        |
| ----- | ---------------------------------------- | ----- | ---------------------------------- |
| P12.0 | Contracts, save 13, watched ground       | first | owns version 13                    |
| P12A  | Eyes on the street                       | one   | none                               |
| P12B  | Danger in both lenses                    | one   | none                               |
| P12C  | The scout                                | one   | none                               |
| P12D  | Turn-out days                            | one   | `projects.turnOut`                 |
| P12E  | Scars and anniversaries                  | two   | `marks`                            |
| P12F  | Water meadows                            | one   | none                               |
| P12G  | Trades make pieces, patterns call trades | one   | none                               |
| P12H  | A valley with a lean, picked             | one   | `settings.lean`                    |
| P12I  | The trade page                           | two   | `carrier.shipped`, `carrier.first` |

### P12.0: contracts, save 13 and watched ground

- **Player**: the Threat overlay gains a soft wash where the town has eyes.
- **Rules** (all _(tune)_): a tile is watched when lit, within 2 tiles of a place with 6 folk present, within 3 of a Watch member on post, or in a crewed tower's range. Derived, never saved.
- **Today**: `packages/sim/src/systems/threats/api.ts` (`litTiles`, `towerRange`), `packages/sim/src/systems/places/occupancy.ts`.
- **Contracts, saves**: `SAVE_VERSION` 13 and `migrate12to13`, tested on a real version 12 valley; `watchedTiles(state)`; an event `watched.updated`, shaped like `footfall.updated`; a `spared` hook that `flood` asks (P12D, P12F).
- **Checks**: a version 12 valley loads; both seats hash alike after a raid night.
- **Risk**: cost: a raid reads it every tick, so memoize it as occupancy is.

### P12A: Eyes on the street

- **Player**: on a raid night the town no longer empties. A square with six neighbors on its benches under a lit lantern holds: they stay out, raiders skirt it, and one who crosses it loses heart.
- **Rules** (all _(tune)_): a place holds with 6 folk present and a lit tile, judged at 18:00 as the raid starts. On the tiles it watches a raider loses morale at the lantern's rate (4 units a tick), and the raiders' plan adds 6 to the tile's step cost (a wall is 20). The bell sends home everyone but folk at a holding place, who take no fright.
- **Today**: `packages/sim/src/systems/raids/run.ts` (paths, fright), `packages/sim/src/systems/raids/grid.ts` (`WALL_COST`), `packages/sim/src/systems/defenses/index.ts` (`LANTERN`), `packages/sim/src/systems/watch/overrides.ts` (`bellIndoors`).
- **Contracts, saves**: none saved; `RaidView.held`, additive.
- **Checks**: in `tools/bench/src/raids.bench.ts` a holding square on the approach turns back two raiders of a band; stores on dark ground still lose goods beside four holding places.
- **Risk**: a lively town nobody can raid, so the drain stays small.

### P12B: Danger in both lenses

- **Player**: the Hearth can switch on the Threat and Floodplain overlays and reads the pressure as a band in words. While a raid's signs are out, homes far from watched ground stay in of an evening; a lantern line brings them back. A gap names the weak spot.
- **Rules** (all _(tune)_): a household whose door is over 6 tiles from watched ground stays in while signs are out, never more than half the town; its night does not count, as a storm night does not. Gap `darkDoor`: one of the three richest stores has an unwatched door 2 evenings running under a rising or high band.
- **Today**: `apps/client/src/ui/lenses.ts` (both overlays `lens: 'ledger'`), `apps/client/src/ui/panels/Watch.tsx`, `packages/sim/src/view/season/threat.ts` (`pressureBand`), `packages/sim/src/systems/residents/evening.ts` (`closeEvening`), `packages/content/src/gaps.ts`.
- **Contracts, saves**: none saved; `ThreatView.pressureBand` (its `band` is the raid's), one `GapKind` member, `GapDef.from: 'P12'`, additive.
- **Checks**: a household 10 tiles out stays in, then goes out the evening after a lantern line reaches it; `npm run audit` raises no `gap-dead-end` for the gap, solo included.
- **Risk**: evenings gate tiers, so a kept-in night must hold the evenings need as a storm does.

### P12C: The scout

- **Player**: at dusk on the eve of a raid a stranger in a coat too large for him walks from the raid's side to the richest store's door and back: tomorrow's path. Pass him under a lit lantern or a full bench and the edition remarks on him, and a smaller band comes.
- **Rules** (all _(tune)_): he sets out at 19:00 on the path the raiders would take that evening and is judged at 20:30. With 6 watched tiles on his way he was seen: `signs` gains `scout-seen` and `strength` drops by 2, never under `RAIDERS_MIN`. Unseen, `signs` gains `scout` and his footprints mark the route.
- **Today**: `packages/sim/src/systems/threats/pressure.ts` (`signsFor`, `latestTelegraph`), `packages/sim/src/systems/raids/grid.ts`, and the circus's view-only walkers in `packages/sim/src/view/season/visitors.ts`.
- **Contracts, saves**: no new shape: two more ids in `ScheduledRaid.signs` and a write to `strength`.
- **Checks**: his tiles equal the first raider's planned path on the same state; a town with no store worth robbing gets no scout.
- **Risk**: lit towns now meet smaller bands, so the raid bench is read again.

### P12D: Turn-out days

- **Player**: when a flood, an early frost or a raid is forecast, the alert offers **Call a turn-out** to either seat, once a season, and says who will come, which workplaces lose the day and what will be spared. The town then does it in view: sandbags, straw over the wheat, a door kept all evening.
- **Rules** (all _(tune)_): `planVolunteers` with an ask of 8, from 09:00 to 16:00 on the eve; a later call gets the hours left. Flood: two hands sandbag one floodplain building, richest store first, and it loses nothing. Frost: a hand covers 12 field tiles. Raid: that evening the hands stand at the richest store's door, which holds as a place does (P12A).
- **Today**: `packages/sim/src/systems/projects/api.ts` (`planVolunteers`), `packages/sim/src/systems/projects/override.ts`, `packages/sim/src/systems/weather/index.ts` (`flood`), `packages/sim/src/systems/production/fields.ts` (`frostFields`); events are forecast 1 to 2 days ahead.
- **Contracts, saves**: command `turnOut.call`; `projects.turnOut` (P12.0 declares it).
- **Checks**: 8 hands spare the four richest floodplain buildings and no others; the button refuses, with its reason, when nothing would be spared.
- **Risk**: an automatic yes: one a season, the lost day shown before the call.

### P12E: Scars and anniversaries

- **Player**: after a flood, a raid or a wolf night that cost something, the spot keeps a mark: the building says "The water stood here, Spring 3 of year 2." The Hearth gets one memorial piece for it (a high-water post, a mended-gate plaque, a wolf stone). A year on, folk gather there on the day; after two kept years it is a Town Book page and a festival twist.
- **Rules** (all _(tune)_): one mark a kind; a later trouble adds a line. The memorial stands within 3 tiles of the mark and belongs to the nearest place. On the day that place draws 15 more, and 12 visitors keep the anniversary. Its pages carry no leaning and sit outside the book's count and hints.
- **Today**: Chronicle entries with a snapshot tile from `packages/sim/src/systems/weather/index.ts`, `packages/sim/src/systems/raids/run.ts` and `packages/sim/src/systems/raids/wolves.ts`; customs in `packages/content/src/townBook.ts`; twists in `packages/content/src/customTwists.ts`.
- **Contracts, saves**: `marks` (P12.0 declares it); `CustomDef.kind: 'anniversary'`, additive; three locked decor pieces.
- **Checks**: a second flood adds a line, not a mark; no calling, feat or hint needs an anniversary page, so Peaceful and never-flooded valleys lose nothing.
- **Risk**: thin while troubles are rare; three small art kits.

### P12F: Water meadows

- **Player**: the riverbank becomes ground both players want. Reeds, ponds, hedges and trees on the floodplain shelter the buildings among them when the river rises, and a flood leaves silt that enriches floodplain farmland for a year. Each stretch of bank is a choice: a garden that guards the mill, a working waterfront, or rich, risky fields.
- **Rules** (all _(tune)_): shelter is counted per chunk from pieces on floodplain tiles at the habitat table's points (reeds 25, a pond tile 14, a hedge 14, a tree 6); at 100 the chunk's buildings lose nothing. Flooded field tiles lose half their young crop, then read 20 fertility higher for a year.
- **Today**: `packages/sim/src/systems/weather/index.ts` (`flood`: a fifth of condition and of each stored good), `packages/sim/src/map/layers.ts` (`Flags.floodplain`), `packages/content/src/nature.ts`, `packages/sim/src/systems/production/fields.ts` (`cropGrowth`).
- **Contracts, saves**: none saved: silt is read from the latest flood in `weather.events`.
- **Checks**: the same flood costs a sawmill its timber on a bare bank and nothing beside four reed beds; a chunk reaches 100 with hedges alone, which are never locked.
- **Risk**: a flood comes about one spring in two, so the forecast names each building still exposed.

### P12G: Trades make pieces, patterns call trades

- **Player**: a carpenter with two at the bench makes settles for the Hearth, a weaver awnings, a chandler candle stands, each costing a little of the trade's good. In return a place the Hearth built calls the trade that suits it to the next free lot nearby.
- **Rules** (all _(tune)_): `TradeDef.unlocks` opens its pieces for good when a business of the trade first reaches level 2, as `MasterDef.unlocks` does; a piece costs 2 of the trade's good, refunded when removed. The trade score gains a term, `place`: 125 for a lot within 3 tiles of a pattern site a Town Book specialty pairs with a good the trade or its master makes (cider maker, baker, hives, orchard), else 100. Need stays in the product, so no place calls a trade the town has no use for.
- **Clear to the player**:
  1. **First meeting**: from the first day the pieces sit locked on the Decor picker's shelf, labeled "With a trade", and a carpenter's road to level 2 says "At level 2: settles for the Hearth."
  2. **A locked piece says**, on hover, who makes it and the next step: "No carpenter yet. Zone Workshops in reach of a sawmill."
  3. **The pull, before**: under the Zones overlay a free lot in reach of a calling place wears the pattern's glyph beside the trade's icon, and the lot's peek and the place's card say "Calls: a cider maker". **After**: the business's card keeps "By the Orchard Path, which suits it."
  4. **The valley says**, in the evening edition: "A cider maker has opened by the Orchard Path. The path asked for one.", crediting the seat that laid the pattern.
- **Today**: `packages/sim/src/systems/growth/trades.ts` (`tradeTerms`), `packages/content/src/townBook.ts` (the pairs), `packages/sim/src/systems/economy/decorCost.ts`, `apps/client/src/input/catalog.ts` (`earnHow`), `apps/client/src/ui/panels/levelWords.ts`, `apps/client/src/ui/peekWords.ts`.
- **Contracts, saves**: none saved (pieces land in `hearth.unlocked`); `TradeDef.unlocks`, `TradeTerms.place`, additive.
- **Checks**: of two equal lots, the one three tiles from a site grows the called trade; the three trades can stand by Village rank on every bench seed, solo included.
- **Risk**: decorating must never feel rationed: three new pieces, and nothing free today gains a lock or a price.

## The economy: a lean, a page and a name (P12H, P12I)

**Trade today**

1. A cart at the gate at 10:00 each day the pass is open, and a boat every third day from a River Dock, trade unasked: each family is bought up to its reserve and sold above twice it (`packages/sim/src/systems/carrier/index.ts`).
2. The levers are per family, never per good: a rule, a reserve, a sell switch, one daily budget (`packages/sim/src/commands/carrier.ts`).
3. The peddler carries 20 units at 140% and 60%; a Trading Post 40 at Village rank and 16 more a cart, at 120% and 85%; the boat 120 at 110% and 92%; each a full load each way (`packages/sim/src/systems/carrier/terms.ts`).
4. Prices are two neighbors' lists that drift daily and sag as the town sells; each offers one deal a season, and commissions come on days 1 and 4 (`packages/content/src/neighbors.ts`, `packages/sim/src/systems/trade/index.ts`, `packages/sim/src/systems/commissions/index.ts`).
5. Nothing rewards shipping one good over ten, the masters' goods leave last, and every valley is the same land (`apps/client/src/ui/panels/Balances.tsx` shows it all).

So the automation the owner asks for exists, and the "world market" is these two neighbors read as one price a good.

**P10, carried forward.** Stays: its rule ("every town imports through the carrier and pays for it with something"; a kind is what that something is), callings earned from the Town Book, the lean in one line on the New Valley screen, guests' coins booked as `visitors`. Changes: three kinds become five leans (the owner splits the works into fishing, farming and making); the lean is picked, P10's first question; the works' standing order becomes standing a good. Waits (dropped from this cycle, kept in the design): guests as walkers, the pilgrims' way, terraces, the mill race. Its second question is settled by default: one lean a valley, callings earned as today.

### P12H: a valley with a lean, picked

- **Player**: New Valley offers three valleys side by side, each a small painted map, a name and one line ("Hazelmere: a broad, slow river, and more fish than sense"). Pick one, or draw three more. A lean is an abundance and an invitation, never a lock: every valley can do everything, and what it lacks it can import.

| Lean   | What the generator turns up                | So, by rules that exist                     | Its goods (standing counts double) |
| ------ | ------------------------------------------ | ------------------------------------------- | ---------------------------------- |
| River  | a river twice as wide, more floodplain     | more bank to build on, a bigger catch       | fish, smoked fish                  |
| Plain  | fertility 80 or more across the floor      | a full crop nearly anywhere                 | grain, bread, cheese               |
| Works  | twice the stone and clay, old forest       | quarry, brickworks and sawmill sites near   | furniture, cloth, brick, toys      |
| Garden | a lake, old trees, wildflower meadow       | charm and habitats at once; visitors' coins | honey, cider, jam, cordial         |
| Shrine | an old shrine on high ground with a spring | visitors' coins from the first season       | candles, mead                      |

- **Rules** (all _(tune)_): `settings.lean`, optional, fixed at founding; the three offered differ in lean. The generator pushes dials it has (river width, fertility, deposits, forest) and adds the lake or the shrine, from its own RNG stream, keeping today's guarantees (stone and clay in reach, a level start on workable soil, the valley road). One new reader: a fishery's catch runs from 1000 permille on today's three-tile river to 1500 on broad water. A Garden or Shrine landmark draws day visitors before any calling: half of `visitorPennies`, shown as view-only walkers. A lean grants no calling.
- **Today**: `packages/sim/src/map/worldgen.ts` (`generateValley` ignores its settings), `packages/sim/src/contracts/settings.ts`, `apps/client/src/app/title/NewValley.tsx`, `apps/client/src/app/title/actions.ts` (`createBody`).
- **Contracts, saves**: `ValleySettings.lean` (P12.0 declares it); older valleys have none.
- **Checks**: 200 seeds a lean keep every worldgen guarantee; a valley with no lean hashes as on `main`; the autoplayer reaches Village rank in every lean, so none is a trap.
- **Risk**: the largest tuning and art job; the landmarks may start on existing kits.

### P12I: the trade page

- **Player**: a new first tab of the Balances book (today Families and Neighbors): **We sell**, **We buy**, **We keep**. Each row is a good with one sentence from the steward: "Cider: selling what is over six days of Treats. 14 went today for 21 coins." "Bread: buying up to three days of Food. A baker in a windmill's reach would save 6 coins a day." "Timber: kept. Selling Materials is off." The head shows the cart: "Out 40 of 40. Twelve cider stayed behind; another cart adds 16." A player who never opens it gets today's sensible town.
- **Rules** (all _(tune)_):
  - **The steward** is today's carrier, its rules unchanged, plus the sentences; one price a good, the best neighbor's (`bestNeighbor`).
  - **Put first** (`carrier.setFirst`; two goods at Village, three at Town): they leave first when room runs out. With none set the order is today's.
  - **Standing**: each good counts the units shipped, double when the valley leans to it and double again for a master's good. At 150 it is **asked for**: it sells at the neighbor's full price (the specialties' rule, widened) and commissions name it. At 600 the town's top two goods are **known for**: a buyer's cart takes 8 a day outside the cart's room, 16 when last evening drew 20 folk to a place within 6 tiles of the Trading Post. Standing never fades.
  - **Orders** are today's commissions and the season's deal, answered on the page.
- **Both halves**: in a fishing or workshop town the Hearth's evenings win the fisher or the carpenter the four hearts a master needs, and a master's good counts double; and a lively place by the Trading Post doubles what the buyer takes.
- **Today**: the five lines above; `cartPercent` and `bestNeighbor` in `packages/sim/src/systems/carrier/terms.ts`.
- **Contracts, saves**: `carrier.shipped`, `carrier.first` (P12.0 declares them); command `carrier.setFirst`; a `trade` block on `BalancesView`, additive.
- **Checks**: 600 units of one good earn the buyer's cart and 60 each of ten earn nothing; the autoplayer, which never opens the page, reaches the same rank on every bench seed.
- **Risk**: standing lifts income everywhere, so the tuned year moves: one retune, last, with the `npm run tune` table.

## Order of work

1. **P12.0 first**: every other track reads its field, its `spared` hook or a saved field it declares.
2. **Wave one, side by side.** P12D's raid case waits for P12A.
3. **Wave two**: P12E marks what P12D and P12F spared or lost; P12I is last, because it retunes the year once.
4. **Then the standing loop** (`docs/spec/31-parallel-development.md`), with one round played solo.

## Not in this cycle

- The review's other ideas: Letters home, Mischief at the edge, Let winter shut the door, The camp on the hill, The Almanac, Gossip: places hear things, Societies, The County inquiry.
- New goods (unless question 1), guests as walkers, a market simulation, rules per good (R1 removed them), a water simulation.

## For the owner to settle

Each has the default the build takes if nobody answers.

1. **Tools.** The example good does not exist: R1 removed tools with the chains. Default: no new good; a Works valley is known for furniture, cloth, brick and toys. If yes: one made good from timber and stone, and a toolmaker trade.
2. **Guests.** Default: day visitors stay a daily sum; P10's guests who walk in and stop at places wait.
3. **How many leans.** Default: all five. The alternative: River, Plain and Works first.
4. **Trade pieces.** Default: earned once and kept, not only while the business stands.
5. **Older valleys.** Default: no lean; they play on as today, with the trade page.
