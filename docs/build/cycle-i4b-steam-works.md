# I4B: Steam works, coal and smoke

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4b-steam-works`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Opus. **Ports**: client 5272, relay 8882.
**Depends on**: I4.0. **Runs alongside**: I4A, I4C to I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 19 to 25).*

## Goal

The Age of Steam changes how the Ledger plays. Once the Steam Engine is invented, the Ledger can raise a steam mill: an engine house with a tall stack beside a windmill or sawmill, which gives that mill room for two more bakers or carpenters and keeps a sawmill at full strength through a frozen winter. It burns coal, which the carrier brings from Port Amberly, and it smokes: the smoke drifts downwind and lowers charm there, and with it the draw of every place and the pull of every home it reaches, so where industry goes is an argument between the lanes, and the Hearth can screen it with hedges and trees. The Glassworks makes glass on the riverbank; the Printing Press is the town paper.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 19 to 25; File ownership I4B; Handshakes)
- `docs/spec/18-eras.md`: Rules (the era opens the palette, innovations bring the machines), Age of Steam (with the redesign's note)
- `docs/spec/13-ledger.md`: Goods, Land and specialized buildings, The carrier and trade; `docs/spec/15-progression.md`: Innovations
- `docs/spec/12-hearth.md`: Charm; `docs/spec/19-evenings.md`: Places (the draw is mostly charm); `docs/spec/20-architecture.md`: I4 contracts

## You own

The I4B paths in the wave notes: `packages/sim/src/systems/steam/**`, `systems/production/**`, `systems/specialized/**`, `systems/innovations/**`, `view/steam.ts`; content `steam.ts`, `steamBuildings.ts`, the numbers of coal and glass in `goods.ts`, the three rows in `innovations.ts`; tests in `packages/sim/test/{steam,production,specialized,innovations}/`.

## You can rely on

- I4.0: coal (Fuel, raw, in `INPUT_ONLY` so households never buy it and the Fuel line ignores it) and glass (Materials, made) in the goods; Port Amberly sells both from Town rank; the steam mill, Glassworks and Printing Press defs with stand-in numbers; the three innovations with conditions that cannot hold while the era is old; `SteamTuning` (`content.steam`); the `steam` system (31, in the weather's tick, after it); `smokeAt` wired into charm's compute (the noise term, before the muffle), `steamRoom` into `capacityOf`, `worksWants` into the carrier's essentials; `Building.smoke` (copied to `BuildingView.smoke`) and `rt.burned`; `windOf` (real); `valleyEra` and the predicate `eraAtLeast`.
- As built: specialized buildings (`systems/specialized/api.ts`: reach along roads, `capacityOf` with `masterRoom` and `callingRoom`, the frozen Sawmill's one carpenter fewer at `def.id === 'sawmill'`); the levels (`systems/levels/`; the levels' "full house" counts `capacityOf`); production (`systems/production/index.ts`: a building with one method, every input required; the Bath House's burn-only `heat-baths` method is the model for an engine); charm (`systems/hearth/charm/compute.ts`, `markChunks` in `dirty.ts`, the precedent of `streetNoise`); the carrier's essentials (`systems/carrier/index.ts`: a maker's raw good at four cycles, outside the budget).

## Tasks

1. **The Steam Engine** (Ruling 25): its condition (the Age of Steam and a Brickworks that has fired 20 brick since the era turned, *tune*, with a progress bar through `measures.ts`) unlocks the steam mill.
2. **The steam mill** (Ruling 19): a specialized building (on a road; Town rank, the Steam Engine) that drives the nearest windmill or sawmill within 6 tiles, ties by id, one mill per engine. While it ran yesterday, `steamRoom` gives that mill +2 room (its bakers or carpenters), and a driven sawmill loses no carpenter to the frozen river. It burns 1 coal a day of work (a burn-only method, porters bringing coal from the stores). Without coal it rests and the mill falls back to its own count. `worksWants` asks the carrier for the coal the steam mills need for the next days when the stores run short (as a maker's raw good). Keep `steamRoom` O(1) per call (it is read for every specialized building on the day's checks).
3. **Smoke** (Ruling 21): the settling (in the weather's tick, after it) sets each steam mill's `Building.smoke` from yesterday's burn (`rt.burned`, then reset), and marks the charm chunks under the old and the new plumes (`markChunks`; a plume can be longer than `CHARM_REACH`). `smokeAt(state, x, z)` is a pure function of the works' smoke and `windOf`: a plume running downwind some tiles (*tune*), fading, from a works list kept sorted by tile and bounded (never a scan of the town per tile). It enters charm as noise before the muffle, so hedges, walls and grown trees screen it. A place under a plume draws less through charm alone; do not add a second hook to the draw or to desirability.
4. **The Glassworks** (Ruling 23): a specialized building on the river's edge (the `river` site rule), Town rank, the Glassworks innovation (the Age of Steam and a Brickworks standing) and a Brickworks standing; its one method makes glass from firewood. It does not smoke in the sim (its chimney smokes on screen, V5A's and V5B's).
5. **The Printing Press** (Ruling 24): its innovation (the Age of Steam, a library and a Sawmill standing) opens the building; it has no method; `printingPressStands(state)` (in `systems/steam/api.ts`, for I4E's guests) is all the sim asks of it.
6. **Coal by the cart**: check that the carrier buys coal from Port Amberly for the steam mills through `worksWants` (an essential, from Town rank), that the closed pass stops it like any import (so a steam town keeps coal in store for winter: the Fuel reserve does not cover it, the stores do), and that no household buys coal. Measure what coal costs a Town a season (`npm run report -w @qoti/bench`'s debt per resident before and after a steam mill on one bench seed).
7. **Tests**: the Steam Engine unlocks on its condition and not before; a steam mill drives the nearest mill within 6 tiles and no other, gives it +2 room while it burns, keeps a sawmill whole through the freeze, rests without coal and the mill falls back; smoke lowers charm downwind by the day's wind and not upwind, a hedge row screens part of it, and a place under the plume (charm under 70, since the draw caps charm at 70) draws less than the same place upwind; after every hour of an autoplayed Town year with smoke, the charm layers match a full recompute (a long test; a seat joining reads the same); the Glassworks sites only on the river's edge after its innovation; the money invariant through coal bought and glass made; a year hashes the same twice (a long test).

## Acceptance criteria

- [ ] No `I4 stand-in (I4B)` marker is left.
- [ ] A headless Town raises a steam mill after the Steam Engine, grows the extra bakers or carpenters its mill can take, burns coal the carrier brings, keeps a sawmill whole through a frozen winter and smokes downwind; a place under its plume draws less than the same place upwind.
- [ ] The smoke settling stays under 1 ms a day at City scale and charm's recompute stays inside its own line (a bench line through I4H's scene list, or your own in `tools/bench` if I4H has not landed: one sorted line); a year hashes the same in Node and a browser worker; the lanes test passes; typecheck, lint, both unit tiers and build pass.

## Out of scope

Coal pits and seams, coal by barge (wave two); the mill quarter's late shift (I4C); the steam mill's, Glassworks' and Printing Press's looks and the plumes (V5A, V5B); the smoke overlay and the inspector lines (I4G); advisors that raise steam mills (I4H); households burning coal (ruled out for wave one).

## Notes

- Smoke works through charm only. Charm is a moving part of the draw (no place-index bump is needed for smoke).
- `restsFor` never rests a specialized building, and production simply stalls without an input: say in the inspector's data (`BuildingDetail`, through `view/steam.ts`) why a steam mill is resting.
- Content tests pin things you will move: the specialized buildings' list, the made goods, "every good is made or sold", the innovation unlock kinds, the levels' carried inputs. Update each with the reason in the commit.
- Every number is *tune* and lives in `steam.ts` and `steamBuildings.ts`.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Filled in by the cycle.
