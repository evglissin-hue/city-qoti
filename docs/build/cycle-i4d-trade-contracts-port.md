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

Filled in by the cycle.
