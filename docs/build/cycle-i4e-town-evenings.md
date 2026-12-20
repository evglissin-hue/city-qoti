# I4E: The Town's evenings

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4e-town-evenings`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable (it rides the evening's hot path and writes a story). **Ports**: client 5275, relay 8885.
**Depends on**: I4.0. **Runs alongside**: I4A to I4D, I4F to I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 37 to 41).*

## Goal

A Town's evenings grow. The library, theater, inn and post office join the round as places with their own reasons to go; the theater's show nights and, in the Age of Steam, the bandstand's band nights draw a crowd. The inn brings guests: visitors who arrive in the afternoon, take a room, walk the evening round on the room the town's own folk leave, buy their Treats on the way and leave in the morning, so a good town earns from outside by being a good town. Captain Wendell Rook, a retired river captain, comes to a Town with a promenade, moorings and a riverside inn, and Juniper Reed becomes the bandstand's bandmaster.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 37 to 41; Lessons, the money and hot paths; File ownership I4E; Handshakes; the order of a day)
- `docs/spec/19-evenings.md`: Places, The round, Evening trade, Good evenings, Masters, Data and budgets
- `docs/spec/11-residents.md`: Traits (Bookish), Story characters (Captain Wendell Rook, Juniper Reed); `docs/spec/12-hearth.md`: Festivals (music), Village projects (the bandstand, As built P7I)
- `docs/spec/15-progression.md`: Renown, Village kinds (guests as walkers on the round); `docs/spec/14-challenge.md`: Seasons (visitors in summer), One valley (homes that stay in on a raid's eve)
- `docs/spec/22-quality.md`: the lanes test, the round's planning budget; `docs/spec/20-architecture.md`: R2 contracts, I4 contracts

## You own

The I4E paths in the wave notes: `packages/sim/src/systems/tourism/**`, `systems/stories/**`, `view/tourism.ts`, the guests' line in `view/evening.ts`; content `eveningBuildings.ts`, `tourism.ts`, a new `captain.ts` (Rook's arc) and its line at the end of the stories registry, Juniper's `mastery` in `stories.ts` and her `MasterDef` line in `masters.ts`, Bookish's library wish in `wishes.ts`; tests in `packages/sim/test/{tourism,stories}/`.

## You can rely on

- I4.0: the library, theater, inn, post office and the Lighthouse in `eveningBuildings.ts` with stand-in numbers (hosts with seats and shelter are already places on the round, through `BuildingDef.host`); `HostDef.rooms` and `favoredBy` (read by the taste); `TourismState`, `TourismTuning` (`content.tourism`), `TourismView`, `tourism.updated`, the `tourism` system (101); `PlaceState.guests` and `PlaceView.guests`; `DrawParts.performance` with `performanceAt` wired into the draw; `writeGuestRows` wired into the agent frame, `AgentFlags.guest`; `plannedCounts` exported from `residents/round.ts`; `recordSale`'s guest flag; the `innByRiver` predicate wired into conditions; `printingPressStands` (I4B's).
- As built: places and hosts (`systems/places/build.ts`: a built building with `def.host` becomes a `host:<id>` place); the planner (`systems/residents/round.ts`: residents plan at their own minute over the 17:00 hour, seats and standing room taken on arrival from `occupancy`, residents only; `waitPerHour`); evening trade (`systems/market/trade.ts`'s `tradePass`, `placeServes`, `sellTreat`; the tavern pours from its input, tagged `tavern`, through `market/round.ts`'s sellers); the tally and `PlaceState.visitors` (read by watched ground, gaps, the buyer's cart and more: guests stay out of them); view-only walkers from the gate (`view/season/visitors.ts`: circus and day visitors, the scout; their id bases); outside money as `visitors` (`book()`); the bandstand (P7I's project building, a host with standing room for 8; P9H's program and afternoon band on screen); `hasBandstand` (unchanged); story arcs (`content/stories.ts`, `systems/stories/index.ts`: `ensureStoryRows`, one letter an hour; the content tests in `content/stories.test.ts` and `folk.test.ts`; Barnaby's Stone Bridge as the model of a finale landmark); masters (`content/masters.ts`, story masters made once an arc is done); wishes (`bakeryNearby` as the model of a trait-gated wish with a code predicate).

## Tasks

1. **The hosts' reasons** (Ruling 37; numbers in `eveningBuildings.ts`): the library (quiet and sheltered; Bookish folk favor it through `favoredBy`); the theater (sheltered; show nights on days 2 and 5 of each season add to its draw through `performanceAt`); the inn (a common room, rooms for guests, and it pours a Treat from its own input as the tavern does: a `tavern`-style tag and a method with a Treat input, so the porters stock it); the post office (a sheltered meeting host; I4D reads it standing). In the Age of Steam the bandstand holds a band night on day 3 of each season (the brass band Sundays; never the festival day) that adds to its draw, more with its bandmaster.
2. **Guests** (Rulings 38 and 39; `systems/tourism/**`): from Town rank with an inn standing, guests arrive at the valley gate at 16:00 (how many from renown's level, rooms free, the season with summer most, an Old Town and a printing press standing; none while the pass is closed or while a raid's signs are out), take a room for one to three nights, and leave at 09:00. At 18:00, after every resident has planned, each guest plans one to three stops on the room the residents' plans leave (`plannedCounts`), scored as residents score (draw, distance from the inn, crowd), saved on its row so a joining seat reads the same plan. Guests buy a Treat at a stop that serves one, after the residents of that hour, through `recordSale` with the guest flag (money from outside as `visitors`), and pay for the room (`visitors`). `PlaceState.guests` counts them; the residents' tally, `PlaceState.visitors`, the lanes test and the evening goal never see them. `TourismState.season` keeps the season's guests and takings. Choose guests by hash (seed, day, inn); no RNG stream.
3. **Guests on screen, from the sim**: `writeGuestRows` draws each guest as a view-only walker from the gate to the inn, along its stops, and back (as the circus's visitors are drawn), with `AgentFlags.guest` and an id base of its own after the day visitors'; the edition's guests line and the place view's guests (for I4G).
4. **Captain Wendell Rook** (Ruling 40; `content/captain.ts`, arc id `captain`, appended last to the stories registry): he arrives at Town rank; four to six steps that ask for a Promenade by the Water, a mooring post, an inn within 6 tiles of the river (`innByRiver`: river water only, not a pond) and an evening at it; his finale unlocks the Lighthouse (a landmark raised by hand, `requires: { story: true }`). Letters in his voice: warm, dry, a man who misses the water, distinct from Tobias's. The arc passes `stories.test.ts` and `folk.test.ts`; every step has a solo reading where it needs one.
5. **Juniper Reed's mastery** (Ruling 41): `mastery: 'bandstand'` on her arc and a `MasterDef` with no good, title bandmaster; with her arc done and a bandstand standing she is its master, counts for Master of the House and the Town Charter's master, and a band night with its bandmaster draws more.
6. **Bookish's library wish** (`wishes.ts`): "a library within 14 tiles of home" for Bookish residents, voiced only from Town rank (where one can be built), with its thanks.
7. **Money, measured**: report on a bench Town (I4H's or scripted) what guests bring a summer season, and debt per resident with and without guests.
8. **Tests**: each host is a place with its seats, shelter and nights; a Bookish resident favors the library; guests arrive only with an inn and free rooms, more in summer and with an Old Town or a printing press, none on a raid's eve or while the pass is closed, stay their nights and leave; a full-house evening where guests take no resident's seat and the residents' tally is the same with guests on and off; their purchases book as outside money with the invariant intact; a seat joining at 18:30 reads its partner's guests and stops hour by hour to 21:00; Rook arrives, his steps are met, the Lighthouse unlocks; the static achievable check passes for his steps and the wish; a year hashes the same twice (a long test).

## Acceptance criteria

- [ ] No `I4 stand-in (I4E)` marker is left.
- [ ] A headless summer evening in a Town with an inn: guests arrive, walk the round, buy Treats and leave; no resident lost a seat to one; the lanes test and the evening goal pass with guests on.
- [ ] The residents' planning line (the bench's round planning lines, at their edge already) does not move with guests on; guests' own planning at 18:00 with a full inn stays under 0.2 ms (a new bench line through I4H, or your own sorted line in `tools/bench`); a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers and build pass.

## Out of scope

The new buildings' looks and the band's look and sound (V5A, V5B); the inspectors, place card and edition on screen (I4G); the seven pages, Bandstand Green among them (I4F); Old Town's rule (I4C); advisors (I4H); the chapel and guest house (not in I4).

## Notes

- "Guests" already means festival guests and gathering guests in the code, "show" the County Show, "visitors" several things: keep names plain and specific (`tourism`, `guest rows`, `performance`).
- `market/round.ts` is a leaf with no sale code: the guests' purchase path lives in tourism and calls `recordSale` and the outlet's stock as the residents' path does.
- P12C's scout walks as a stranger on a raid's eve: guests are not drawn on those evenings (they stay in), so the telegraph stays clear.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Filled in by the cycle.
