# I4D: Trade contracts and Port Amberly

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4d-trade-port`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Opus. **Ports**: client 5274, relay 8884.
**Depends on**: I4.0. **Runs alongside**: I4A to I4C, I4E to I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 32 to 36).*

## Goal

A Town trades further and plans ahead. Once a post office stands, the neighbors offer contracts (the archive's "deliver 200 wool by Autumn day 5 at 3 coins each"): taken on, the town sends the goods with the cart by the deadline for a better price than the cart's, which rewards planning; short, it pays a fee for what is missing and loses a little renown, which is the risk. And Port Amberly, the coast town, opens to the Town by the cart: it sells sea coal for the steam mills, tea and glass, and pays best for the masters' goods and the town's specialties. Both are new money over the valley's edge, so both are measured before they are tuned.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 32 to 36; Lessons, the money; File ownership I4D; the order of a day)
- `docs/spec/13-ledger.md`: Goods (later flavors), The carrier and trade (with the As builts of R1A, R1X and P12I, the trade page); `docs/spec/archive/13-ledger-chains.md`: Trade (contracts as planned; its dock and commission As builts are out of date: read the code)
- `docs/spec/15-progression.md`: Renown, Achievements (Contract Kept), the City Charter's "3 contracts kept"; `docs/spec/20-architecture.md`: I4 contracts

## You own

The I4D paths in the wave notes: `packages/sim/src/systems/agreements/**`, `systems/carrier/**`, `systems/trade/**`, `systems/dock/**`, `view/agreements.ts`, the I4 lines of `view/balances.ts` and `view/tradePage.ts`; content `agreements.ts`, `neighbors.ts`, the numbers of tea in `goods.ts`; tests in `packages/sim/test/{agreements,carrier,trade}/`.

## You can rely on

- I4.0: `AgreementsState`, `agreement.accept` and `agreement.decline` (validate and store), `AgreementTuning` (`content.agreements`), `AgreementView` and `agreements.updated`, the `agreements` system (47), `agreementsKept` stubbed and wired into conditions (the `agreementsKept` count), the `forfeits` expense category; Port Amberly appended last in the neighbors (`rank: 'town'`, its trade row in every valley); tea, coal and glass appended to the goods; the post office's def (`eveningBuildings.ts`, I4E's numbers); `worksWants` wired into your carrier's essentials (I4B's body).
- As built: the carrier (`systems/carrier/index.ts`, its visit's order in the header; `terms.ts`, `first.ts` (put first), `standing.ts` and `buyer.ts` (P12I), `sellers.ts`: `neighborTrades` already gates a neighbor by `rank`); trade (`systems/trade/index.ts`: drift by hash from the neighbor's content index, deals refreshed each season); commissions (`systems/commissions/index.ts`: offers on days 1 and 4 at 09:54, chosen by `cyrb128(seed:commission:day:salt)`, three days to wait; a model for offers, not for delivery); the trade page (`view/tradePage.ts`, built inside `balancesView`); money (`book()` and `pay()` in `systems/economy/api.ts`; the invariant; `economy.lastSeason.produced` by good); renown (`addRenown`, which takes negative points).

## Tasks

1. **Contracts** (Rulings 32 to 34; `systems/agreements/**`): from Town rank, with a post office standing (`postOfficeStands`), offers on days 1 and 4 of a season, two open at most, each from a neighbor that trades with the town: a good the town made last season that the neighbor buys (never wool or coal, never a good the carrier keeps), an amount sized to a share of last season's making, a price a unit above the cart's, a fee a unit short, a deadline in the next season (numbers in `agreements.ts`). Chosen by hash of the seed, the day and the neighbor. An offer waits 3 days, then lapses.
2. **Delivery**: an accepted contract's goods go first in the cart's room out each day (before put first and ordinary sales), only from stock above the family's reserve and its winter mark (a festival's put-by goods have already left stock), paid at the contract's price on delivery (`exports`) and counted in `carrier.shipped` (so standing grows). At 23:50 on the deadline the rest is judged: kept (renown +2, the count, a letter) or short (the fee for each unit missing as `forfeits`, from coins in hand only, the rest waived; renown -1; a letter). A closed pass and a frozen river stop deliveries as they stop the cart: an offer with a winter deadline says so.
3. **Port Amberly** (Ruling 35): reached by the cart from Town rank (the boat stays Millhaven's); sells sea coal, tea and glass; buys the masters' goods and the town's specialties at better prices than the valley's neighbors; one season's deal or more, like the others; its drift and impact as the others' (its row is last, so the other neighbors' drift is unchanged). Check `someoneSells`, `someoneBuys` and `bestNeighbor` with a rank-gated third neighbor, and the market's price cap.
4. **Tea** (Ruling 36): a Treats flavor for households once Port Amberly is reachable; the carrier's variety first brings it for a tier that lacks a flavor. Its numbers in `goods.ts`.
5. **The Balances**: Port Amberly in Neighbors (the tab renders any neighbor already); contracts and their loads among the trade page's orders, with what went and what is left (`view/tradePage.ts`); the I4 lines of `balancesView`. The screens are I4G's: give them the view fields.
6. **Money, measured**: every delivery, fee and Port Amberly trade books with the invariant intact. Report, on two bench seeds once I4H's Town runs exist (or a scripted Town), what contracts and the port add to a Town's season and debt per resident against a baseline taken on the hub after I4.0 (`npm run report -w @qoti/bench`).
7. **Tests**: offers only for goods the town made and the neighbor buys, only with a post office; an accepted contract delivers with the cart's loads first and pays; a short contract charges its fee from coins in hand, takes its renown and nothing else; nothing under a mark or a reserve leaves; Port Amberly unreachable before Town rank and reachable after, by the cart, stopped by the closed pass; its tea reaches a shelf and counts for a household's variety; a master's good sells there; the money invariant through every case; `agreementsKept` counts; a year hashes the same twice (a long test).

## Acceptance criteria

- [ ] No `I4 stand-in (I4D)` marker is left; Contract Kept has a setup in `packages/sim/test/hearth/achievements.test.ts` and is not in `PENDING`.
- [ ] A headless Town with a post office is offered contracts it can meet, keeps one and misses one with the fee and renown as specified; Port Amberly's tea reaches a Merchants household's variety.
- [ ] The carrier's day stays inside its 0.5 ms (compare with the hub in the same container: it already reads at its edge); debt per resident is reported; a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers and build pass.

## Out of scope

The contracts' feed line, orders rows and the post office's inspector on screen (I4G); barges and canals (wave two); advisors that accept contracts (I4H); the masters' goods themselves (R3B's, as built).

## Notes

- `packages/sim/test/carrier/inert.long.test.ts` pins a season of hashes and `tools/bench/src/carrierEvents.test.ts` the carrier day's events: I4.0 re-baselined both for its own changes; re-baseline again only with the rule named.
- `fees` is an income category (stalls and the Bath House); a contract's fee is `forfeits`, an expense.
- Contracts never take from shelves the way `takeFromTown` does for commissions: reserves and marks hold.
- No RNG stream: offers by hash.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Built on `cycle/i4d-trade-port` (2026-12-21), one session, two rounds of the loop on the offers' sizing. The rules as built are in `docs/spec/13-ledger.md`, As built (I4D); the additive contract members in `20-architecture.md`, I4 contracts.

- **Contracts** (`systems/agreements/index.ts`, `api.ts`, `time.ts`): offers at 09:54 on the offer days from Town rank with a post office (`postOfficeStands` reads a built `post-office`), one a neighbor that trades and has none open, two open at most, by `cyrb128(seed:agreement:day:neighbor)`; lapses after three days; judging at 23:54 (sent in full, kept that night; else at the deadline), the fee from coins in hand as `forfeits`, the rest waived; closed contracts leave the list a season later. Letters for an offer (with a winter warning), a kept contract and a short one.
- **The offers' size, two rounds.** Ruling 33's "a share of last season's making" alone offered a scripted Town the fish and cheese it eats (willow raised to Town rank: 6 accepted, 0 kept, 4 short), so an offer is also capped by what the town could send. Projected from the cart's recent sales, a stocked Town was offered candles it had already sold off; the cap is now what the town holds to spare now, above the reserve and the winter mark (the mark counted before it stands). *For the master:* a deviation from the letter of Ruling 33 in the direction of "offered contracts it can meet".
- **Loads** (`systems/carrier/index.ts`, `sendAgreements`): first on the cart's room out, after 4b and before put first; above the reserve, the standing mark and what places want tonight; the contract's price as exports, the neighbor's log and impact, `shipped`; a notice line of their own. Cart only.
- **Port Amberly and tea**: content as I4.0 laid it already met Rulings 35 and 36 (every specialty's and master's good on its buy list above the others' factors; tea rank-gated); no number changed. Tests prove the gate, the boat's neighbor, `bestNeighbor`, `someoneSells`, `someoneBuys`, the price cap, a master's good sold there, and tea reaching a shelf and a Merchants household's variety.
- **Views**: `AgreementView.holds` (`contractSpare`) and `winter`; the trade page's `contracts` rows and a good's `contract` units, absent with none under way (so the carrier's pinned events and the inert snapshot are unchanged).
- **Tests**: `test/agreements/{offers,judging,town}.test.ts`, `year.long.test.ts` (a stocked willow Town with three contracts taken on, a year, played twice: same hash, one kept, two short, the money invariant), `test/carrier/agreement-loads.test.ts`, `test/trade/port-amberly.test.ts`. Contract Kept already had its setup (I4.0). The browser worker: `packages/sim/scripts/town-year-hash.ts` and a test in `apps/client/e2e/determinism.spec.ts`.
- **Money, measured** (a scratch harness: willow day 70 and ember day 84, a year each, the sim alone with no autoplayer, stores stocked as the inert run has them; coins over the year). Willow: Village 364 exports, 243 imports, 13.1 owed a resident; Town with the port and a post office 436, 261, 13.3, no offer (nothing to spare), Port Amberly took 16 units for 187 coins. Ember: Village 375, 462, 16.5; Town 433, 476, 15.5, one offer (28 candles), short, 34 coins of fees. Debt per resident moves -1.0 to +0.2. Unstocked, the Towns had nothing to spare and got no offers. No bench seed reaches Town rank by day 70 (the Town Charter is I4A's), so `npm run report` reads the same as the hub; I4H's Town runs are the real measure.
