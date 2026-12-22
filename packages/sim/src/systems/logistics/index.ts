// Porters (docs/spec/13-ledger.md, Logistics). Every PORTER_MATCH_EVERY ticks during work hours,
// each idle porter in id order takes the best job in reach of its storehouse:
//
//   priority construction and an engine's coal > food to stalls > production inputs and construction
//   (nearest first, C4X) > clearing outputs
//
// with ties going to the nearest source. A shelf nobody can fill from within reach is filled from
// the nearest food in town, however far (`walkForFood`). A job reserves goods at the source (reservedOut) and
// room at the destination (reservedIn), so nothing is promised twice. Trips walk through the
// movement API and never assume arrival in the same tick.
import { recordThread } from '../threads/api';
import { FOOD_GOODS, methodOf } from '../../state/zones';
import type { BuildingDef } from '@qoti/content';
import { content } from '@qoti/content';
import { PORTER_CARRY, PORTER_MATCH_EVERY, STALL_RESTOCK_TARGET, WHEELBARROW_CARRY } from '../../constants';
import type {
  Building,
  BuildingRuntime,
  EntityId,
  PorterJob,
  Resident,
  System,
  TickCtx,
  WorldState,
} from '../../contracts';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { rankAtLeast } from '../../state/village';
import { constructionStage } from '../../view/hamlet';
import { emitBuilding } from '../economy/emit';
import { isBuildTime, tickOfDay } from '../economy/time';
import { doorTile } from '../movement/api';
import { pathBetween } from '../movement/paths';
import { eveningClosed, eveningTile } from '../traffic/evening';
import { syncEveningStatus } from './evening';
import { adoptStrays, staffed, storehouseReach, within, type Reach } from './range';
import {
  defOf,
  foodIncoming,
  isMarket,
  isStorage,
  isStorehouse,
  outputCap,
  storageSpace,
  takes,
  stowNearest,
  tileDistance,
} from './stores';
import { buildsFirst } from '../construction/first';
import { deliveryFirst } from '../districts/api';
import { engineTarget } from '../steam/api';
import { deliverUpgrade } from '../tiers/api';
import { deliverModule } from '../modules';
import { isCartJob, keepCarts, matchCarts, stepCartJob, tickIdleCarts, type CartHooks } from './carts';
import { available, finishTask, startTask, tickReturning, walkTo } from './tasks';
import { countSold } from '../levels/counters';
import { INPUT_ONLY } from '../market/balances';

/**
 * Job classes in matching order: lower is more urgent (PorterJob.priority). A steam mill's coal is a
 * trip a day, and without it the engine and its mill's extra room stop, so it goes before the shelves.
 */
export const JobClass = {
  prioritySite: 0,
  boilerCoal: 0,
  stallFood: 1,
  input: 2,
  site: 3,
  clearing: 4,
} as const;

/** Units of each Wares or Treats good a market keeps on its shelf. */
export const MARKET_GOODS_TARGET = 8;

/** Production inputs are topped up to this many cycles' worth. */
export const INPUT_TARGET_CYCLES = 2;

/** Units a shelf lacks before a porter crosses the town to fill it. */
export const LONG_WALK_ROOM = 8;

const MATCH_OFFSET = 5;
const NO_CLASS = 99;

interface Spot {
  b: Building;
  def: BuildingDef;
  rt: BuildingRuntime;
  door: number;
}

/** A destination wanting goods. good -1: any food (market stalls choose for variety). */
interface Need {
  dest: Spot;
  good: number;
  want: number;
  cls: number;
  /** A steam mill's coal, relayed from storehouse to storehouse ahead of other hauls. */
  boiler?: true;
}

export const logistics: System = {
  id: 'logistics',
  order: 40,
  every: 1,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const workTime = isBuildTime(state.tick);
    if (state.logistics.jobs.length > 0) tickJobs(state, ctx, workTime);
    tickReturning(state, workTime);
    // One cart per cart shed, parked when idle.
    if (state.tick % PORTER_MATCH_EVERY === MATCH_OFFSET) keepCarts(state);
    if (state.carts.length > 0) tickIdleCarts(state);
    if (workTime && state.tick % PORTER_MATCH_EVERY === MATCH_OFFSET) matchPorters(state);
    // The evening bits follow the street's hours and the carts' waits within a match period.
    if (state.tick % PORTER_MATCH_EVERY === MATCH_OFFSET) syncEveningStatus(state, ctx);
    if (tickOfDay(state.tick) === 0) decayFlows(state);
  },
};

/**
 * Capability id the Wheelbarrows innovation unlocks: a wheelbarrow doubles a porter's load to
 * WHEELBARROW_CARRY (R1 renamed it from 'porter-carry-6', which it had kept since I2).
 */
export const WHEELBARROW = 'porter-carry-8';
export { WHEELBARROW_CARRY };

/** Units a porter carries of a good: its `carry`, or 8 once the town has wheelbarrows. */
export function carryOf(state: WorldState, good: number): number {
  const carry = content.goods[good]?.carry ?? PORTER_CARRY;
  return state.hearth.unlocked.includes(WHEELBARROW) ? Math.max(carry, WHEELBARROW_CARRY) : carry;
}

function spotsOf(state: WorldState): Spot[] {
  const out: Spot[] = [];
  const closed = eveningClosed(state);
  for (const b of state.buildings) {
    const def = defOf(b);
    if (!b.rt || !def) continue;
    const door = doorTile(b, def);
    // A door that opens onto the river (a fisher's hut turned the wrong way) can never be
    // walked to; matching it would send porters on the same failed trip every round while other
    // sites wait (a Village autoplay stalled on two such huts).
    if (state.map.water[door]) continue;
    // From 17:00 to 21:00 no job runs to or from a door on an evening street (a barrow
    // cannot reach it, and carts keep off it).
    if (closed && eveningTile(state, door)) continue;
    out.push({ b, def, rt: b.rt, door });
  }
  return out;
}

/**
 * A Treat that a trade turns into something that is no Treat (honey into the chandler's candles) is
 * also taken from the outlets' shelves for that trade's input. The Treats shelves fill first (class 1)
 * and took every unit the hives made, so the chandler's input stood at nothing, it rested and let its hand
 * go, and the lanterns went dark for want of candles with 20 to 40 honey on the shelves (willow, birch).
 */
const MAKERS_TAKE_FROM_SHELVES: ReadonlySet<number> = new Set(
  content.trades.flatMap((t) => {
    const out = t.makes === null ? undefined : content.goodIndex.get(t.makes);
    if (out === undefined || content.goods[out]!.family === 'treats') return [];
    return t.from.flatMap((id) => {
      const g = content.goodIndex.get(id);
      return g !== undefined && content.goods[g]!.family === 'treats' ? [g] : [];
    });
  }),
);

/**
 * Units a porter may pick up here: storehouse stock or a producer's output. Stalls keep theirs, but
 * for a good no household buys (wool): R2B, one a shop took onto its shelf before shelves kept to what
 * households buy goes on to the maker that wants it.
 */
export function sourceAvail(
  b: Building,
  def: BuildingDef | undefined,
  good: number,
  /** The need is a maker's own input, which may take a Treat off a shelf (`MAKERS_TAKE_FROM_SHELVES`). */
  forMaker = false,
): number {
  const rt = b.rt;
  if (!rt || b.stage !== 'built') return 0;
  if (isStorehouse(def)) return (rt.store[good] ?? 0) - (rt.reservedOut[good] ?? 0);
  if (
    isMarket(def) &&
    (INPUT_ONLY.has(content.goods[good]?.id ?? '') || (forMaker && MAKERS_TAKE_FROM_SHELVES.has(good)))
  ) {
    return (rt.store[good] ?? 0) - (rt.reservedOut[good] ?? 0);
  }
  if (isStorage(def)) return 0;
  return (rt.output[good] ?? 0) - (rt.reservedOut[good] ?? 0);
}

function needsOf(state: WorldState, spots: readonly Spot[]): Need[] {
  const out: Need[] = [];
  // Room is kept for Treats only while some store or maker has a Treat to bring; with none in
  // town the room would only cost a stall its food.
  let treatsToBring = false;
  for (const s of spots) {
    if (treatsToBring || isMarket(s.def)) continue;
    for (let g = 0; g < content.goods.length && !treatsToBring; g++)
      if (content.goods[g]!.family === 'treats' && sourceAvail(s.b, s.def, g) > 0) treatsToBring = true;
  }
  for (const s of spots) {
    const { b, def, rt } = s;
    const c = rt.construction;
    if (b.stage === 'construction') {
      if (!c || rt.paused) continue;
      for (let g = 0; g < c.needs.length; g++) {
        const want = c.needs[g]! - rt.reservedIn[g]!;
        if (want > 0)
          out.push({ dest: s, good: g, want, cls: c.priority ? JobClass.prioritySite : JobClass.site });
      }
      continue;
    }
    // A home upgrading to the next tier waits for its materials like a site.
    if (rt.upgrade) {
      for (let g = 0; g < rt.upgrade.length; g++) {
        const want = rt.upgrade[g]! - rt.reservedIn[g]!;
        if (want > 0) out.push({ dest: s, good: g, want, cls: JobClass.site });
      }
      continue;
    }
    // A module's materials come like an upgrade's.
    if (rt.moduleWork) {
      for (let g = 0; g < rt.moduleWork.length; g++) {
        const want = rt.moduleWork[g]! - rt.reservedIn[g]!;
        if (want > 0) out.push({ dest: s, good: g, want, cls: JobClass.site });
      }
      continue;
    }
    if (isMarket(def)) {
      const space = storageSpace(s.b, rt);
      const kept = treatsToBring ? treatsReserve(def, rt) : 0;
      // An outlet that takes Wares or Treats (the Market Square takes every family, a stall
      // Food and Treats) is kept stocked with them too, a few of each. One with no Treat held or
      // coming asks for them before its food (ties go to the first need: a Square filled its thirty
      // food first, a trip a time, and reached the evening bare).
      const goodsNeeds = (treats: boolean): void => {
        for (let g = 0; g < content.goods.length; g++) {
          const family = content.goods[g]!.family;
          if ((family !== 'wares' && family !== 'treats') || !takes(def, g)) continue;
          if ((family === 'treats') !== treats) continue;
          // A shelf holds what households buy; wool is the weaver's input, never a Wares flavor
          // (a Village's shops each kept eight while its weaver went without, and the carrier would
          // not buy what the town held).
          if (INPUT_ONLY.has(content.goods[g]!.id)) continue;
          const room = Math.min(
            MARKET_GOODS_TARGET - (rt.store[g] ?? 0) - (rt.reservedIn[g] ?? 0),
            treats ? space : space - kept,
          );
          if (room > 0) out.push({ dest: s, good: g, want: room, cls: JobClass.stallFood });
        }
      };
      const bare = kept >= (content.places.treatsRoom ?? 12);
      if (bare) goodsNeeds(true);
      // Food and Wares stop short of the last `treatsRoom` units of storage while the Treats held
      // (and on their way) are fewer than that, so a pantry the food restock filled never leaves the
      // shelf bare for the round (measured: shops ended the afternoon full of food and Wares, 3 Treats).
      const want = Math.min(STALL_RESTOCK_TARGET - foodIncoming(rt), space - kept);
      if (want > 0) out.push({ dest: s, good: -1, want, cls: JobClass.stallFood });
      if (!bare) goodsNeeds(true);
      goodsNeeds(false);
      continue;
    }
    const method = methodOf(s.b);
    if (rt.paused || !method || method.kind !== 'craft') continue;
    // A tavern's pouring stock is its Treats on the round (the owner's ruling), so its Treat
    // input is kept to a shelf's worth (`treatsRoom`), not two cycles: two ciders poured away by day
    // left the round nothing to sell, and the tavern's nothing-to-sell gap never closed.
    const pours = s.def.tags?.includes('tavern') ?? false;
    const boiler = !!engineTarget(state, s.b);
    for (const [id, qty] of method.inputs) {
      const g = content.goodIndex.get(id);
      if (g === undefined) continue;
      const target =
        pours && content.goods[g]!.family === 'treats'
          ? Math.max(INPUT_TARGET_CYCLES * qty, content.places.treatsRoom ?? 12)
          : INPUT_TARGET_CYCLES * qty;
      const want = target - rt.input[g]! - rt.reservedIn[g]!;
      if (want <= 0) continue;
      if (boiler) out.push({ dest: s, good: g, want, cls: JobClass.boilerCoal, boiler });
      else out.push({ dest: s, good: g, want, cls: JobClass.input });
    }
  }
  return out;
}

/**
 * Units of a market outlet's storage held back from food and Wares for its Treats: the room
 * (`PLACES.treatsRoom`) less the Treats it holds or has coming, never below 0; none when it takes no Treats.
 */
export function treatsReserve(def: BuildingDef | undefined, rt: BuildingRuntime): number {
  let held = 0;
  let takesAny = false;
  for (let g = 0; g < content.goods.length; g++) {
    if (content.goods[g]!.family !== 'treats' || !takes(def, g)) continue;
    takesAny = true;
    held += (rt.store[g] ?? 0) + (rt.reservedIn[g] ?? 0);
  }
  return takesAny ? Math.max(0, (content.places.treatsRoom ?? 12) - held) : 0;
}

/** Food goods in the order a stall wants them: what it holds least of first (variety). */
function stallOrder(rt: BuildingRuntime): number[] {
  return [...FOOD_GOODS].sort(
    (a, b) => rt.store[a]! + rt.reservedIn[a]! - (rt.store[b]! + rt.reservedIn[b]!) || a - b,
  );
}

function matchPorters(state: WorldState): void {
  const reaches = storehouseReach(state);
  const idle: { r: Resident; reach: Reach }[] = [];
  for (const reach of reaches) {
    // A paused storehouse keeps its porters indoors.
    if (reach.b.rt!.paused) continue;
    for (const id of reach.b.rt!.workers) {
      const r = findById(state.residents, id);
      if (r && available(r, reach.b)) idle.push({ r, reach });
    }
  }
  if (idle.length === 0 && state.carts.length === 0) return;
  idle.sort((a, b) => a.r.id - b.r.id);
  const spots = spotsOf(state);
  adoptStrays(
    reaches,
    spots.map((s) => s.door),
  );
  const needs = needsOf(state, spots);
  // Carts take the long hauls first; porters share what is left (same needs, same reservations).
  if (state.carts.length > 0) matchCarts(state, spots, needs, CART_HOOKS);
  const round: Round = { spots, needs, reaches, far: null };
  for (const { r, reach } of idle) assign(state, round, r, reach);
}

/** One round of matching: what every idle porter of it chooses from. */
interface Round {
  spots: readonly Spot[];
  needs: Need[];
  reaches: readonly Reach[];
  /** Built when a porter first has nothing nearer to carry to a shelf (`farFood`). */
  far: FarFood | null;
}

/** Food worth crossing the town for, and the shelves that wait for it. */
interface FarFood {
  /** Stores and makers' doors with a load of some food to give. */
  doors: Spot[];
  /** Shelves with room for a load that no porters can fill from within their own range. */
  shelves: Need[];
}

function farFood(round: Round): FarFood {
  const doors = round.spots.filter((s) => FOOD_GOODS.some((g) => sourceAvail(s.b, s.def, g) >= PORTER_CARRY));
  const fed = round.reaches.filter((r) => staffed(r) && doors.some((s) => within(r, s.door)));
  const shelves = round.needs.filter(
    (n) => n.good < 0 && n.want >= LONG_WALK_ROOM && !fed.some((r) => within(r, n.dest.door)),
  );
  return { doors, shelves };
}

/**
 * The long walk for bread. A shelf waits for a porter whose range holds both it and some food, and in a
 * long town there may be none: oak's centre went without breakfast at the end of a winter, its two
 * granaries and its Market Square swept bare, while eight hundred loaves and cheeses lay in the granary at
 * the north edge and the porters of the whole town stood idle. Then a porter at either end, with
 * nothing nearer to bring a shelf, carries it across: the shortest way round by the food and the
 * shelf. A granary between, or a cart, still feeds the shelf many times quicker. Not while evening
 * streets are closed: a granary on one reads as no food near by, and is open again in the morning.
 */
function walkForFood(
  state: WorldState,
  round: Round,
  reach: Reach,
  from: number,
): { need: Need; src: Spot; dest: Spot; good: number } | null {
  if (eveningClosed(state)) return null;
  const far = (round.far ??= farFood(round));
  for (;;) {
    let best: { need: Need; src: Spot; dest: Spot; good: number } | null = null;
    let bestD = Infinity;
    for (const need of far.shelves) {
      if (need.want < LONG_WALK_ROOM) continue;
      const shelfNear = within(reach, need.dest.door);
      let order: number[] | null = null;
      for (const s of far.doors) {
        if (!shelfNear && !within(reach, s.door)) continue;
        const d = tileDistance(from, s.door) + tileDistance(s.door, need.dest.door);
        if (d >= bestD) continue;
        order ??= stallOrder(need.dest.rt);
        const good = order.find((g) => sourceAvail(s.b, s.def, g) >= PORTER_CARRY);
        if (good === undefined) continue;
        best = { need, src: s, dest: need.dest, good };
        bestD = d;
      }
    }
    if (!best || pathBetween(state, best.src.door, best.dest.door)) return best;
    // One of the two lies across a river with no bridge, and is left out of this round: the one the porter
    // cannot walk to either.
    const { src, dest } = best;
    if (pathBetween(state, reach.door, src.door)) far.shelves = far.shelves.filter((n) => n.dest !== dest);
    else far.doors = far.doors.filter((s) => s !== src);
  }
}

/** Finds the best job for one porter and starts it. */
function assign(state: WorldState, round: Round, r: Resident, reach: Reach, tries = 0): void {
  const { spots, needs, reaches } = round;
  const from = r.inside ? reach.door : r.tile;
  let bestCls: number = NO_CLASS;
  let bestD = Infinity;
  let bestNeed: Need | null = null;
  let bestSrc: Spot | null = null;
  let bestDest: Spot | null = null;
  let bestGood = -1;
  let bestFirst = false;

  // From Village rank, sites and workshop inputs share a class (the nearer source wins; among
  // sites the oldest, so they finish one at a time). With inputs strictly first, a busy Village
  // always had some workshop wanting logs, and its sites waited for good (a tavern stood at 0 of 42
  // materials for weeks with 69 bricks and 121 planks in store). A Hamlet keeps I1's order, which
  // its first evenings are tuned to.
  const fair = rankAtLeast(state, 'village');
  for (const need of needs) {
    const cls = fair && need.cls === JobClass.site ? JobClass.input : need.cls;
    if (need.want <= 0 || cls > bestCls || !within(reach, need.dest.door)) continue;
    const goods = need.good >= 0 ? [need.good] : stallOrder(need.dest.rt);
    // Among equal classes, a site on the season plan's "build first" zone is served first.
    const first = buildsFirst(state, need.dest.b) || deliveryFirst(state, need.dest.b);
    for (const g of goods) {
      let found = false;
      for (const s of spots) {
        if (
          s === need.dest ||
          sourceAvail(s.b, s.def, g, need.cls === JobClass.input) <= 0 ||
          !within(reach, s.door)
        )
          continue;
        found = true;
        const d = tileDistance(from, s.door);
        if (cls < bestCls || (first === bestFirst ? d < bestD : first)) {
          bestFirst = first;
          bestCls = cls;
          bestD = d;
          bestNeed = need;
          bestSrc = s;
          bestDest = need.dest;
          bestGood = g;
        }
      }
      // A stall takes the food it lacks most, even when another kind sits closer.
      if (found && need.good < 0) break;
    }
  }

  // A relay. A need beyond this storehouse's reach, at a place another storehouse
  // reaches, gets the goods carried to that storehouse when it holds too few: its own porters
  // take them on. Without it, goods piled at one end of a long village never reach a site at the
  // other (a Village autoplay deadlocked with 400 planks in store and three sites waiting).
  // It waits for a porter with nothing else to do, but for a boiler's coal: a Town down to a porter
  // a storehouse in spring has none idle, and coal lay nine days in store with the engine cold.
  const boilers = bestCls > JobClass.boilerCoal ? needs.filter((n) => n.boiler) : [];
  const coal = boilers.length > 0 ? findRelay(state, spots, boilers, reach, reaches, from) : null;
  // Then a shelf nobody can fill from near by, ahead of inputs and sites as a shelf always is; but one
  // porter of each storehouse keeps to the work beside it, and walks only when there is none. The site
  // left waiting could be the very granary that would end the walk.
  const stays = !!bestNeed && reach.b.rt!.workers[0] === r.id;
  const bread =
    !coal && !stays && bestCls > JobClass.stallFood ? walkForFood(state, round, reach, from) : null;
  const relay = coal ?? bread ?? (bestNeed ? null : findRelay(state, spots, needs, reach, reaches, from));
  if (relay) {
    bestCls = coal ? JobClass.boilerCoal : bread ? JobClass.stallFood : JobClass.clearing;
    bestNeed = relay.need;
    bestSrc = relay.src;
    bestDest = relay.dest;
    bestGood = relay.good;
  }

  if (!bestNeed) {
    // Clearing outputs: a full enough output buffer goes to the nearest storehouse with room.
    for (const s of spots) {
      if (s.b.stage !== 'built' || isStorage(s.def) || !within(reach, s.door)) continue;
      const min = Math.min(PORTER_CARRY, outputCap(s.def));
      for (let g = 0; g < s.rt.output.length; g++) {
        if (sourceAvail(s.b, s.def, g) < min) continue;
        const d = tileDistance(from, s.door);
        if (d >= bestD) continue;
        const dest = nearestStorehouse(spots, reach, s, g);
        if (!dest) continue;
        bestCls = JobClass.clearing;
        bestD = d;
        bestSrc = s;
        bestDest = dest;
        bestGood = g;
      }
    }
  }
  if (!bestSrc || !bestDest || bestGood < 0) return;
  // A destination porters cannot walk to from the source (a site across the river with
  // no bridge) is dropped for this round, so it cannot hold up every other job.
  if (bestSrc.door !== bestDest.door && !pathBetween(state, bestSrc.door, bestDest.door)) {
    if (!bestNeed || tries >= 4) return;
    bestNeed.want = 0;
    assign(state, round, r, reach, tries + 1);
    return;
  }

  const g = bestGood;
  let qty = Math.min(
    carryOf(state, g),
    sourceAvail(bestSrc.b, bestSrc.def, g, !!bestNeed && bestNeed.cls === JobClass.input),
  );
  if (bestNeed) qty = Math.min(qty, bestNeed.want);
  if (isStorage(bestDest.def)) qty = Math.min(qty, storageSpace(bestDest.b, bestDest.rt));
  if (qty <= 0) return;

  const lg = state.logistics;
  const job: PorterJob = {
    id: lg.nextJobId++,
    porter: r.id,
    from: bestSrc.b.id,
    to: bestDest.b.id,
    good: g,
    qty,
    stage: 0,
    priority: bestCls,
  };
  bestSrc.rt.reservedOut[g]! += qty;
  bestDest.rt.reservedIn[g]! += qty;
  if (bestNeed) bestNeed.want -= qty;
  lg.jobs.push(job);
  if (startTask(state, r, job.id, bestSrc.door) === 'unreachable') {
    unreserve(job, bestSrc.b, bestDest.b);
    lg.jobs.pop();
    finishTask(state, r, false);
  }
}

/**
 * A relay job for a porter of `reach`: an open need outside its range whose destination another
 * storehouse in its range reaches, that storehouse short of the good, and a source in range.
 */
function findRelay(
  _state: WorldState,
  spots: readonly Spot[],
  needs: readonly Need[],
  reach: Reach,
  reaches: readonly Reach[],
  from: number,
): { need: Need; src: Spot; dest: Spot; good: number } | null {
  for (const need of needs) {
    if (need.want <= 0 || need.good < 0 || within(reach, need.dest.door)) continue;
    const g = need.good;
    for (const other of reaches) {
      if (other.b === reach.b || !staffed(other) || !within(reach, other.door)) continue;
      if (!within(other, need.dest.door)) continue;
      const dest = relayStore(spots, other, g, need.want);
      if (!dest) continue;
      const src = relaySource(spots, reach, need, dest, g, from, null, need.boiler ? reaches : null);
      if (src) return { need, src, dest, good: g };
    }
  }
  // More than one hop. A need whose own storehouses hold none of the good and reach no
  // source of it, beyond every storehouse in this one's range, gets the goods carried one storehouse
  // nearer along the fewest hops; that one's porters carry them on (oak's Village: four sites at the
  // north end waited up to 28 days for timber while the town's store of it climbed from 139 to 695,
  // all of it two storehouses away).
  // Whether this storehouse's range holds any of a good, asked once a good: a relay needs a source
  // in range, and most needs it cannot serve fail here before the costlier search for the hops.
  const inRange = new Map<number, boolean>();
  for (const need of needs) {
    if (need.want <= 0 || need.good < 0 || within(reach, need.dest.door)) continue;
    let any = inRange.get(need.good);
    if (any === undefined) {
      any = spots.some((s) => within(reach, s.door) && sourceAvail(s.b, s.def, need.good) > 0);
      inRange.set(need.good, any);
    }
    if (!any) continue;
    const hops = relayHops(spots, reaches, reach, need);
    if (!hops) continue;
    const dest = relayStore(spots, hops.next, need.good, need.want);
    if (!dest) continue;
    const src = relaySource(spots, reach, need, dest, need.good, from, hops.dist);
    if (src) return { need, src, dest, good: need.good };
  }
  return null;
}

/** The storehouse's spot when it takes the good, has room and holds less than `want` of it (on its way in counts). */
function relayStore(spots: readonly Spot[], other: Reach, g: number, want: number): Spot | null {
  const dest = spots.find((s) => s.b === other.b);
  if (!dest || !takes(dest.def, g) || storageSpace(dest.b, dest.rt) <= 0) return null;
  if (dest.rt.store[g]! + dest.rt.reservedIn[g]! - dest.rt.reservedOut[g]! >= want) return null;
  return dest;
}

/**
 * The source in range nearest the porter for a relay to `dest`. With `dist` (a relay of more than one
 * hop), a storehouse no farther from the need in hops than the destination is never a source, so
 * goods only ever move nearer the need. With `servers` (a boiler's coal, relayed ahead of other work),
 * nor is a storehouse whose own porters reach the need: they carry it there, where a relay took it from
 * one store by the engine to the next and back all day.
 */
function relaySource(
  spots: readonly Spot[],
  reach: Reach,
  need: Need,
  dest: Spot,
  g: number,
  from: number,
  dist: ReadonlyMap<Building, number> | null,
  servers: readonly Reach[] | null = null,
): Spot | null {
  let src: Spot | null = null;
  let bestD = Infinity;
  const cap = dist?.get(dest.b) ?? 0;
  for (const s of spots) {
    if (s === dest || s === need.dest || sourceAvail(s.b, s.def, g) <= 0 || !within(reach, s.door)) continue;
    if (dist && (dist.get(s.b) ?? Infinity) <= cap) continue;
    if (servers?.some((r) => r.b === s.b && staffed(r) && within(r, need.dest.door))) continue;
    const d = tileDistance(from, s.door);
    if (d < bestD) {
      bestD = d;
      src = s;
    }
  }
  return src;
}

/**
 * For a relay of more than one hop, the storehouse in `reach`'s range that is the next
 * step on the fewest hops (staffed storehouses that take the good, each in the last one's range) to a
 * storehouse whose range takes in the need, with every storehouse's hops from those; ties go to id
 * order. Null when no relay is called for: a storehouse in range reaches the need (one hop does), or
 * a storehouse that reaches it already holds the good or reaches a source of it (its porters bring it).
 */
function relayHops(
  spots: readonly Spot[],
  reaches: readonly Reach[],
  reach: Reach,
  need: Need,
): { next: Reach; dist: Map<Building, number> } | null {
  const g = need.good;
  const ends: Reach[] = [];
  for (const r of reaches) {
    if (!staffed(r) || !within(r, need.dest.door)) continue;
    if (r !== reach && within(reach, r.door)) return null;
    ends.push(r);
  }
  if (ends.length === 0) return null;
  for (const r of ends)
    for (const s of spots)
      if (s !== need.dest && within(r, s.door) && sourceAvail(s.b, s.def, g) > 0) return null;
  // Hops from the ends, out through the storehouses whose range takes in the last.
  const hop: Reach[] = [];
  for (const r of reaches) {
    if (r === reach || !staffed(r) || !takes(defOf(r.b), g)) continue;
    hop.push(r);
  }
  const dist = new Map<Building, number>();
  const queue: Reach[] = [];
  for (const r of ends) {
    if (!takes(defOf(r.b), g)) continue;
    dist.set(r.b, 0);
    queue.push(r);
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!;
    const d = dist.get(cur.b)! + 1;
    for (const r of hop) {
      if (dist.has(r.b) || !within(r, cur.door)) continue;
      dist.set(r.b, d);
      queue.push(r);
    }
  }
  let next: Reach | null = null;
  let best = Infinity;
  for (const r of hop) {
    const d = dist.get(r.b);
    if (d === undefined || d >= best || !within(reach, r.door)) continue;
    best = d;
    next = r;
  }
  if (!next) return null;
  dist.set(reach.b, best + 1);
  return { next, dist };
}

function nearestStorehouse(spots: readonly Spot[], reach: Reach, src: Spot, good: number): Spot | null {
  let best: Spot | null = null;
  let bestD = Infinity;
  for (const s of spots) {
    if (s === src || s.b.stage !== 'built' || !isStorehouse(s.def) || !takes(s.def, good)) continue;
    if (storageSpace(s.b, s.rt) <= 0 || !within(reach, s.door)) continue;
    const d = tileDistance(src.door, s.door);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function tickJobs(state: WorldState, ctx: TickCtx, workTime: boolean): void {
  const jobs = state.logistics.jobs;
  let kept = 0;
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i]!;
    const going = isCartJob(state, job)
      ? stepCartJob(state, ctx, job, CART_HOOKS)
      : stepJob(state, ctx, job, workTime);
    if (going) jobs[kept++] = job;
  }
  jobs.length = kept;
}

/** Advances one trip. False when the job is over (delivered or abandoned). */
function stepJob(state: WorldState, ctx: TickCtx, job: PorterJob, workTime: boolean): boolean {
  const r = findById(state.residents, job.porter);
  const src = findById(state.buildings, job.from);
  const dst = findById(state.buildings, job.to);
  if (!r) {
    abandon(state, job, src, dst);
    return false;
  }
  if (job.stage === 0) {
    if (!src?.rt || !dst?.rt) {
      abandon(state, job, src, dst);
      finishTask(state, r, workTime);
      return false;
    }
    const at = walkTo(state, r, doorTile(src));
    if (at === null) {
      abandon(state, job, src, dst);
      finishTask(state, r, workTime);
      return false;
    }
    if (!at) return true;
    const g = job.good;
    const pile = isStorage(defOf(src)) ? src.rt.store : src.rt.output;
    const got = Math.max(0, Math.min(job.qty, pile[g]!));
    pile[g]! -= got;
    if (pile === src.rt.output) countSold(src, got);
    src.rt.reservedOut[g] = Math.max(0, src.rt.reservedOut[g]! - job.qty);
    if (got < job.qty) dst.rt.reservedIn[g] = Math.max(0, dst.rt.reservedIn[g]! - (job.qty - got));
    job.qty = got;
    if (got === 0) {
      finishTask(state, r, workTime);
      return false;
    }
    r.carry = [g, got];
    job.stage = 1;
    walkTo(state, r, doorTile(dst));
    return true;
  }
  if (!dst?.rt) {
    stowNearest(state, r.tile, job.good, job.qty, 0);
    finishTask(state, r, workTime);
    return false;
  }
  const at = walkTo(state, r, doorTile(dst));
  if (at === null) {
    dst.rt.reservedIn[job.good] = Math.max(0, dst.rt.reservedIn[job.good]! - job.qty);
    stowNearest(state, r.tile, job.good, job.qty, dst.id);
    finishTask(state, r, workTime);
    return false;
  }
  if (!at) return true;
  deliver(state, ctx, job, dst);
  finishTask(state, r, workTime);
  return false;
}

function deliver(state: WorldState, ctx: TickCtx, job: PorterJob, dst: Building): void {
  const rt = dst.rt!;
  const g = job.good;
  const n = job.qty;
  rt.reservedIn[g] = Math.max(0, rt.reservedIn[g]! - n);
  const c = rt.construction;
  if (dst.stage === 'construction' && c) {
    const before = constructionStage(rt);
    const used = Math.min(n, c.needs[g]!);
    c.needs[g]! -= used;
    c.delivered[g]! += used;
    const e = state.economy;
    e.today.consumed[g]! += used;
    e.season.consumed[g]! += used;
    if (n > used) stowNearest(state, doorTile(dst), g, n - used, dst.id);
    if (constructionStage(rt) !== before) emitBuilding(state, ctx, dst);
  } else if (rt.upgrade) {
    const used = deliverUpgrade(state, ctx, dst, g, n);
    if (n > used) stowNearest(state, doorTile(dst), g, n - used, dst.id);
  } else if (rt.moduleWork) {
    const used = deliverModule(state, ctx, dst, g, n);
    if (n > used) stowNearest(state, doorTile(dst), g, n - used, dst.id);
  } else if (isStorage(defOf(dst))) {
    rt.store[g]! += n;
  } else {
    rt.input[g]! += n;
  }
  addFlow(state, job.from, job.to, n);
  // Follow the thread's door pairs (R3D's body).
  recordThread(state, job.from, job.to, g, n);
}

const CART_HOOKS: CartHooks = {
  sourceAvail,
  deliver,
  stallOrder,
  clearingClass: JobClass.clearing,
};

function unreserve(job: PorterJob, src: Building | undefined, dst: Building | undefined): void {
  const g = job.good;
  if (job.stage === 0 && src?.rt) src.rt.reservedOut[g] = Math.max(0, src.rt.reservedOut[g]! - job.qty);
  if (dst?.rt) dst.rt.reservedIn[g] = Math.max(0, dst.rt.reservedIn[g]! - job.qty);
}

/** Drops a job whose porter is gone: reservations released, carried goods back to a storehouse. */
function abandon(
  state: WorldState,
  job: PorterJob,
  src: Building | undefined,
  dst: Building | undefined,
): void {
  unreserve(job, src, dst);
  if (job.stage === 1) {
    const at = src ? doorTile(src) : dst ? doorTile(dst) : 0;
    stowNearest(state, at, job.good, job.qty, 0);
  }
}

/**
 * Cancels or reroutes the porter jobs touching a building that is about to be removed
 * (refundRemoval). Goods already carried toward it go to the nearest other storehouse instead.
 */
export function cancelJobsFor(state: WorldState, id: EntityId, workTime: boolean): void {
  const jobs = state.logistics.jobs;
  let kept = 0;
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i]!;
    const touches = job.from === id || job.to === id;
    if (!touches || (job.stage === 1 && job.from === id && job.to !== id)) {
      jobs[kept++] = job;
      continue;
    }
    const src = findById(state.buildings, job.from);
    const dst = findById(state.buildings, job.to);
    const r = findById(state.residents, job.porter);
    if (job.stage === 1 && job.to === id && r) {
      const next = rerouteTarget(state, r.tile, job.good, job.qty, id);
      if (next) {
        job.to = next.id;
        next.rt!.reservedIn[job.good]! += job.qty;
        walkTo(state, r, doorTile(next));
        jobs[kept++] = job;
        continue;
      }
    }
    abandon(state, job, src, dst);
    if (r) finishTask(state, r, workTime);
  }
  jobs.length = kept;
}

function rerouteTarget(
  state: WorldState,
  tile: number,
  good: number,
  qty: number,
  exclude: EntityId,
): Building | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.id === exclude || b.stage !== 'built' || !b.rt) continue;
    const def = defOf(b);
    if (!isStorehouse(def) || !takes(def, good) || storageSpace(b, b.rt) < qty) continue;
    const d = tileDistance(tile, doorTile(b, def));
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

function addFlow(state: WorldState, from: EntityId, to: EntityId, units: number): void {
  const flows = state.logistics.flows;
  for (const f of flows) {
    if (f[0] === from && f[1] === to) {
      f[2] += units;
      return;
    }
  }
  flows.push([from, to, units]);
  flows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/**
 * At midnight flows halve, so the overlay weighs recent days most (a decaying count of about two
 * days of deliveries). Pairs that fade out or lost a building drop off.
 */
function decayFlows(state: WorldState): void {
  const flows = state.logistics.flows;
  let kept = 0;
  for (let i = 0; i < flows.length; i++) {
    const f = flows[i]!;
    f[2] = Math.floor(f[2] / 2);
    if (f[2] > 0 && findById(state.buildings, f[0]) && findById(state.buildings, f[1])) flows[kept++] = f;
  }
  flows.length = kept;
}
