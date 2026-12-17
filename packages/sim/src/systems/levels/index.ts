// Business levels (docs/spec/13-ledger.md, Levels; R1B builds it). Daily at 23:30, after the day's
// selling: a business moves up a level after three days running of steady custom, reliable inputs
// and room to grow (and, for level 3, a master on the crew); it slides back one level after four
// failing days, keeping its walls. Specialized buildings climb by their own good days (R3H,
// levels/specialized.ts).
import { specializedDayEnd } from './specialized';
import { content, MASTERY, type BuildingDef, type TradeDef } from '@qoti/content';
import { BUSINESS_LEVEL_MAX, MAP_SIZE, TICKS_PER_DAY, Zone } from '../../constants';
import type { Building, BusinessCounters, System, TickCtx, WorldState } from '../../contracts';
import { Road } from '../../map/layers';
import { entranceTiles, footprintSize } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { emptyCounters, levelOf } from '../../state/zones';
import { businessView } from '../../view/businesses';
import { buildingView } from '../../view';
import { dailyOffset, dayIndex } from '../economy/time';
import { release } from '../residents/jobs';
import { wantsTables } from '../growth/cafes';
import { eveningPassers } from '../growth/outlets';
import { invalidatePlaces } from '../places';
import { outOfSeason } from './season';
import { bumpPlaceInputs } from '../places/inputs';
import { canReachLevel3, masterOf } from '../masters/api';
import { openTradePieces, TRADE_PIECES_LEVEL } from '../growth/trades';
import { chronicle } from '../chronicle/api';

/**
 * Good days in a row that move a business up a level. P3A: two (was three), so a business that does
 * well from the start is level 2 by its fourth or fifth evening, where a player still notices it.
 */
export const LEVEL_UP_DAYS = 2;
/** Failing days in a row that move a business down a level. */
export const LEVEL_DOWN_DAYS = 4;
/** Customers a day a shop needs to hold level 2 and level 3 (and to climb toward them). */
export const SHOP_CUSTOMERS: readonly number[] = [6, 15];
/** Free farm-zoned tiles needed in reach for each hand a farmstead's next level adds: a grain farm. */
export const FIELD_TILES_A_HAND = 12;
/** The same for any other farmland trade. */
export const FARM_TILES_A_HAND = 6;
/** How far (Chebyshev tiles from the footprint) a farmstead looks for ground to grow into. */
export const FARM_REACH = 8;

/** The street a business wants at its door for a level: a lane for level 2, a street for level 3. */
function roadNeeded(level: number): number {
  return level >= 3 ? Road.street : Road.lane;
}

/** Free farm-zoned tiles (no lot, no field) within FARM_REACH of the building's footprint. */
function freeFarmTiles(state: WorldState, b: Building, def: BuildingDef): number {
  const [w, d] = footprintSize(def, b.rot);
  const m = state.map;
  let n = 0;
  for (let z = Math.max(0, b.z - FARM_REACH); z < Math.min(MAP_SIZE, b.z + d + FARM_REACH); z++) {
    for (let x = Math.max(0, b.x - FARM_REACH); x < Math.min(MAP_SIZE, b.x + w + FARM_REACH); x++) {
      const i = z * MAP_SIZE + x;
      if (m.zone[i] === Zone.farms && m.lot[i] === 0 && m.fieldOwner[i] === 0) n++;
    }
  }
  return n;
}

/** Room to grow to level `to` (docs/spec/13-ledger.md, Levels: a street at the door, or free ground). */
export function roomToGrow(state: WorldState, b: Building, trade: TradeDef, to: number): boolean {
  const def = content.buildingById.get(b.def);
  if (!def) return false;
  if (trade.zone === 'farms') {
    const added = trade.crew[to - 1]! - trade.crew[to - 2]!;
    const per = trade.id === 'grain-farm' ? FIELD_TILES_A_HAND : FARM_TILES_A_HAND;
    return freeFarmTiles(state, b, def) >= per * added;
  }
  const { front } = entranceTiles(def, b.x, b.z, b.rot);
  return (state.map.road[front[1] * MAP_SIZE + front[0]] ?? 0) >= roadNeeded(to);
}

/** True when the business's day met the terms of its own level (custom and inputs). */
function holdsLevel(c: BusinessCounters, trade: TradeDef, level: number): boolean {
  if (c.shortToday) return false;
  if (!trade.method) return c.customersToday >= SHOP_CUSTOMERS[level - 2]!;
  return !(c.madeToday > 0 && c.soldToday * 5 < c.madeToday * 4);
}

/** True when the day was steady custom with reliable inputs (the next level's terms bar room and keeper). */
function steady(c: BusinessCounters, trade: TradeDef, level: number): boolean {
  if (c.shortToday) return false;
  if (!trade.method) return c.customersToday >= SHOP_CUSTOMERS[level - 1]!;
  return c.madeToday > 0 && c.soldToday * 5 >= c.madeToday * 4;
}

/** Hands past the level's crew go home, newest first, never mid-task or carrying. */
function trimCrew(state: WorldState, ctx: TickCtx, b: Building): void {
  const rt = b.rt;
  if (!rt) return;
  const crew = levelCrew(b);
  for (let i = rt.workers.length - 1; i >= 0 && rt.workers.length > crew; i--) {
    const r = findById(state.residents, rt.workers[i]!);
    if (!r || r.activity.kind === 'task' || r.carry) continue;
    release(state, r, false, ctx);
  }
}

function levelCrew(b: Building): number {
  const crew = content.tradeById.get(b.trade ?? '')?.crew;
  return crew ? crew[levelOf(b) - 1]! : 0;
}

/** R2B: the shop's tables, set or cleared after the level decision; the places and the art hear of a change. */
function settleCafe(state: WorldState, ctx: TickCtx, b: Building, levelBefore: number): void {
  const now = wantsTables(state, b, levelOf(b));
  const changed = now !== !!b.cafe;
  if (now) b.cafe = true;
  else delete b.cafe;
  if (changed) bumpPlaceInputs(state);
  if (!changed && levelOf(b) === levelBefore) return;
  invalidatePlaces(state);
  ctx.events.push({ e: 'building.updated', b: buildingView(b) });
}

/**
 * R3B: level 3 is held by a master on the crew. Without one (and not a migrated level 3, which holds
 * by `levelKept` until a master works there) the business keeps its level `MASTERY.graceDays` days
 * from `masterGone`, then slides one level. True when it slid today (that is its day's decision).
 */
function masterGrace(state: WorldState, ctx: TickCtx, b: Building, c: BusinessCounters): boolean {
  if (masterOf(state, b) !== 0) {
    delete c.masterGone;
    delete c.levelKept;
    return false;
  }
  if (c.levelKept) return false;
  const today = dayIndex(state.tick);
  c.masterGone ??= today;
  if (today - c.masterGone < MASTERY.graceDays) return false;
  b.level = 2;
  bumpPlaceInputs(state);
  c.levelDays = 0;
  trimCrew(state, ctx, b);
  delete c.masterGone;
  return true;
}

/**
 * P3A: the first time a business reaches a level, the Chronicle says so (and the Ledger's feed reads
 * it there). A business that slid back and climbs again is not news twice: the entries it already
 * has count the levels it reached before.
 */
function announceGrowth(state: WorldState, ctx: TickCtx, b: Building, trade: TradeDef): void {
  const level = levelOf(b);
  let before = 0;
  for (const e of state.chronicle) if (e.kind === 'business-grew' && e.refs[0] === b.id) before++;
  if (before >= level - 1) return;
  const keeper = b.keeperId ? findById(state.residents, b.keeperId) : undefined;
  const name = trade.name.toLowerCase();
  chronicle(state, ctx, 'business-grew', {
    text: [
      ['business', keeper ? `the ${keeper.family} ${name}` : `the ${name}`],
      ['level', String(level)],
      ['hands', handsWord(trade.crew[level - 1] ?? 0)],
    ],
    refs: keeper ? [b.id, keeper.id] : [b.id],
  });
}

/** One business's day end. */
function dayEnd(state: WorldState, ctx: TickCtx, b: Building): void {
  const trade = content.tradeById.get(b.trade ?? '');
  if (!trade || !b.rt) return;
  const c = (b.counters ??= emptyCounters());
  if (b.keeperId && !findById(state.residents, b.keeperId)) b.keeperId = 0;
  // Out of season: neither fails nor counts; its level and its keeper's days wait.
  if (!outOfSeason(state, b)) {
    const level = levelOf(b);
    // R2B: evening steps past a shop's door are customers for its level (stepsPerCustomer to one).
    if (trade.id === 'shop') {
      const def = content.buildingById.get(b.def);
      if (def) {
        const { front } = entranceTiles(def, b.x, b.z, b.rot);
        c.customersToday += Math.floor(
          eveningPassers(state, front[1] * MAP_SIZE + front[0]) / content.places.stepsPerCustomer,
        );
      }
    }
    const active = c.madeToday > 0 || c.customersToday > 0;
    if (b.keeperId && active && b.rt.workers.includes(b.keeperId)) c.keeperDays += 1;
    const slid = level >= 3 && masterGrace(state, ctx, b, c);
    const up =
      level < BUSINESS_LEVEL_MAX &&
      steady(c, trade, level) &&
      roomToGrow(state, b, trade, level + 1) &&
      (level + 1 < 3 || canReachLevel3(state, b, c));
    if (slid) {
      // The slide was today's decision.
    } else if (up) {
      c.levelDays = Math.max(0, c.levelDays) + 1;
      if (c.levelDays >= LEVEL_UP_DAYS) {
        b.level = level + 1;
        bumpPlaceInputs(state);
        c.levelDays = 0;
        announceGrowth(state, ctx, b, trade);
      }
    } else if (level >= 2 && !holdsLevel(c, trade, level)) {
      c.levelDays = Math.min(0, c.levelDays) - 1;
      if (c.levelDays <= -LEVEL_DOWN_DAYS) {
        b.level = level - 1;
        bumpPlaceInputs(state);
        c.levelDays = 0;
        trimCrew(state, ctx, b);
      }
    } else {
      c.levelDays = 0;
    }
    // P12G: a business at level 2 opens its trade's Hearth pieces for good (the first one to get there).
    if (levelOf(b) >= TRADE_PIECES_LEVEL) openTradePieces(state, ctx, trade);
    // R3B: below level 3 nothing is kept and nobody is missed.
    if (levelOf(b) < 3) {
      delete c.levelKept;
      delete c.masterGone;
    }
    if (trade.id === 'shop') settleCafe(state, ctx, b, level);
  }
  c.madeToday = 0;
  c.soldToday = 0;
  c.customersToday = 0;
  c.shortToday = false;
  // One event a business a day keeps the Businesses book fresh (level, days, keeper, status).
  ctx.events.push({ e: 'business.updated', b: businessView(state, b) });
}

export const levels: System = {
  id: 'levels',
  order: 69,
  every: TICKS_PER_DAY,
  offset: dailyOffset(23, 100),
  tick(state, ctx) {
    if (!isStandard(state)) return;
    // R3H: specialized buildings with levels first: a Windmill's day reads its bakers' counters
    // before their own day end resets them (levels/specialized.ts).
    for (const b of state.buildings) {
      if (!b.trade && b.stage === 'built' && b.rt && content.buildingById.get(b.def)?.levels)
        specializedDayEnd(state, ctx, b);
    }
    for (const b of state.buildings) if (b.trade && b.stage === 'built' && b.rt) dayEnd(state, ctx, b);
  },
};

/** "1 hand", "3 hands": the count and its noun travel together so the sentence reads at any count. */
function handsWord(n: number): string {
  return `${n} ${n === 1 ? 'hand' : 'hands'}`;
}
