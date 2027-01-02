// Jobs (docs/spec/11-residents.md and the I1 wave notes): adults and young residents take the
// open job that matters most (food first, see slotPriority), nearest first among equals; they are
// released when the building goes or is paused, and `present` always equals the workers inside
// their workplace. Each hour one worker may move from a less important job to a more important
// open one, so a new farm or fishery gets hands even when everyone is already employed.
import { content, type BuildingDef, type ProductionMethod } from '@qoti/content';
import { BuildingStatus } from '../../constants';
import type { Building, Resident, TickCtx, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { TOWN_HALL } from '../../state/hamlet';
import { isFood, jobsOf, methodOf } from '../../state/zones';
import { businessView } from '../../view/businesses';
import { townStock } from '../../view/hamlet';
import { setInside } from '../movement/api';
import { doorOf, householdOf, isWorkingAge, manhattan } from './places';
import { winterMark } from '../carrier/api';
import { holdsOut } from '../guide/asking';
import { brickTeaches } from '../innovations/api';
import { isResting } from '../levels/resting';
import { larderWelcomes, seasonNow, woodpileShort } from '../seasons/api';
import { firewoodADay, woodpile } from '../seasons/stores';
import { engineTarget, STEAM_MILL } from '../steam/api';
import { jobFits, tierShortages } from '../tiers/api';
import { lamplighterJobs } from '../supplies/lamplighter';
import { pushHistory } from './records';
import { dayIndex } from './time';
import { masterKeeps } from '../masters/api';

/** Open job slots at a built building, or 0 (paused and resting buildings hire nobody). */
export function openJobs(b: Building): number {
  if (b.stage !== 'built' || !b.rt || b.rt.paused || isResting(b)) return 0;
  return Math.max(0, jobsOf(b) - b.rt.workers.length);
}

/** Food goods by id: what a food job makes (grain is eaten as porridge, so it counts too). */
const FOOD = new Set(content.goods.filter((g) => g.family === 'food').map((g) => g.id));

/**
 * What the town is short of right now, recomputed each hour before hiring: food under three days
 * of eating (stock and pantries), and building materials under what open sites still need plus a
 * small reserve. Producers of short goods hire first.
 */
export interface Shortages {
  food: boolean;
  goods: Set<string>;
  /** More than PLENTY_DAYS of food in hand, so farms and fishers can spare hands. */
  plenty?: boolean;
  /**
   * Autumn, and the larder could not see the town and a family more through the winter
   * (seasons/api.ts), so the gardens' last days of growing come before other work.
   */
  winter?: boolean;
  /**
   * Goods are piling up for want of porters (a quarter or more of the producing buildings sit
   * with full output), so the extra porters of each storehouse are hired like any other work.
   */
  haul?: boolean;
  /** Playtest round six: town stone is under STONE_RUSH and an open site still needs stone. */
  stoneRush?: boolean;
}

/** Town stone below which a site waiting on stone puts the quarry's first hand ahead of all work. */
export const STONE_RUSH = 20;

/** Share of producing buildings with full output at which porters count as short. */
export const HAUL_SHORT_SHARE = 0.25;

/** The family the autumn gardens work for: food work leads while one this size could not move in. */
export const WAITING_FAMILY = 4;

/**
 * Hands that may move to more important work in an hour while the town is short of food or its
 * autumn larder is (else one).
 */
export const FOOD_MOVES = 4;

/** Days of food in hand above which food jobs stop outranking other work. */
export const PLENTY_DAYS = 8;

export function shortages(state: WorldState): Shortages {
  const stock = townStock(state);
  // Food anywhere in town (shelves, producers' buffers, pantries). Porters, not farmers, fix food
  // stuck in buffers, and the first porter of each storehouse is never poached (slotPriority).
  let food = 0;
  for (let g = 0; g < content.goods.length; g++) {
    if (!isFood(g)) continue;
    food += stock[g]!;
    for (const h of state.households) food += h.pantry[g] ?? 0;
  }
  const goods = new Set<string>();
  const needs = new Array<number>(content.goods.length).fill(0);
  for (const b of state.buildings) {
    const c = b.rt?.construction;
    if (c) for (let g = 0; g < needs.length; g++) needs[g]! += c.needs[g] ?? 0;
  }
  const stoneGood = content.goodIndex.get('stone')!;
  const stoneRush = stock[stoneGood]! < STONE_RUSH && needs[stoneGood]! > 0;
  for (const id of ['timber', 'stone', 'brick']) {
    const g = content.goodIndex.get(id)!;
    if (stock[g]! < needs[g]! + 20) goods.add(id);
  }
  // Brick the Steam Engine is learned from, however much of it the stores hold: a Town short of hands
  // sent none to a Brickworks with twenty on the shelf, and waited more than a year for its engine.
  if (brickTeaches(state)) goods.add('brick');
  // What the Craftsfolk basket is short of (nothing before the Village).
  for (const id of tierShortages(state, stock)) goods.add(id);
  // From autumn to the thaw, firewood while the woodpile could not see the winter through.
  if (woodpileShort(state)) goods.add('firewood');
  // From Summer day 4, firewood toward the season plan's Fuel mark (days times households).
  const fuel = winterMark(state, 1);
  if (fuel !== null && woodpile(state) < fuel * firewoodADay(state)) {
    goods.add('firewood');
  }
  // A site waiting on materials the stores already hold waits for porters, not goods (willow's
  // cottages waited days for stone with forty in store while each storehouse kept two of its four).
  let stockedWait = false;
  for (const b of state.buildings) {
    const c = b.rt?.construction;
    if (stockedWait || b.stage !== 'construction' || !c) continue;
    if (!(b.rt!.status & BuildingStatus.waitingMaterials)) continue;
    let any = false;
    let all = true;
    for (let g = 0; g < c.needs.length; g++) {
      const n = c.needs[g] ?? 0;
      if (n <= 0) continue;
      any = true;
      if (stock[g]! < n) all = false;
    }
    stockedWait = any && all;
  }
  let producing = 0;
  let full = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || b.rt.paused) continue;
    const def = content.buildingById.get(b.def);
    if (!methodOf(b) || def?.category === 'service') continue;
    producing++;
    if (b.rt.status & BuildingStatus.outputFull) full++;
    // A maker at work missing an input the stores hold waits for porters too (oak's weavers
    // stood a day with no wool while twelve sat in store in winter).
    if (!stockedWait && b.rt.workers.length > 0 && b.rt.status & BuildingStatus.missingInput) {
      const m = methodOf(b);
      if (m?.inputs.some(([id]) => (stock[content.goodIndex.get(id) ?? -1] ?? 0) > 0)) stockedWait = true;
    }
  }
  return {
    food: food < 3 * state.residents.length,
    winter: seasonNow(state).season === 2 && !larderWelcomes(state, WAITING_FAMILY),
    goods,
    plenty: food > PLENTY_DAYS * state.residents.length,
    haul: stockedWait || (producing > 0 && full >= producing * HAUL_SHORT_SHARE),
    stoneRush,
  };
}

function makes(m: ProductionMethod | null, short: Shortages): 'short' | 'food' | 'other' {
  if (!m) return 'other';
  for (const [g] of m.outputs) {
    if (short.goods.has(g) || (short.food && FOOD.has(g))) return 'short';
  }
  if (m.kind === 'farm' && short.food) return 'short';
  return m.kind === 'farm' || m.outputs.some(([g]) => FOOD.has(g)) ? 'food' : 'other';
}

/** True when the method grows or makes Food. */
function growsFood(m: ProductionMethod | null): boolean {
  return !!m && (m.kind === 'farm' || m.outputs.some(([g]) => FOOD.has(g)));
}

/**
 * The rank just behind the town's circulation (the first builder and each storehouse's first
 * porter, 0): a food workplace's first hand, every food hand while the town is short of food, and the
 * first hand of a workplace making another short good. Ahead of the second builder and porter, the
 * vendors and the first hands of other work (1 and 2).
 */
export const FIRST_AFTER_CIRCULATION = 0.5;
/**
 * The later hands of a workplace making a short good that is not food (a lodge's second and
 * third while sites wait on timber): after every food hand, ahead of the second builder and porter.
 * At 1 beside them, oak's one lodge kept a single hand for ten days and its homes waited on timber.
 */
export const SHORT_LATER_HANDS = 0.75;

/**
 * How much the k-th job at a building matters, lower first: 0 the first builder and the first porter
 * of each storehouse; 0.5 (FIRST_AFTER_CIRCULATION) the first hand of a food workplace, every
 * food hand while food is short and the first hand of a workplace making another short good (timber
 * and stone the sites wait on); 0.75 (SHORT_LATER_HANDS) the later hands of such a workplace; 1 the
 * second builder, the second porter and stall vendors; 2 food when there is enough; 3 everything else that
 * makes things; 4 the remaining builders and porters (3 for the porters while goods pile up for want
 * of them, C4X: never ahead of a workplace's first hand; and with the larder short as well, a storehouse's
 * first two at 0 and the rest at 1). Without a porter nothing moves and without
 * a builder nothing gets built, so those two are never poached; past them a hamlet of eight keeps fed
 * and keeps building before it hauls. A food workplace standing full in a hungry town spares its later
 * hands (jobPriority).
 */
export function slotPriority(
  def: BuildingDef,
  k: number,
  short: Shortages = NO_SHORTAGES,
  method: ProductionMethod | null = def.methods?.[0] ?? null,
): number {
  const role = def.jobs?.role ?? 'worker';
  if (role === 'builder') return k === 0 ? 0 : k === 1 ? 1 : 4;
  // The hands a specialized building's level adds (past its level 1 crew) come last, behind food
  // work (6, never a tie with plentiful food's 5), the builders and the porters, so a bigger crew never
  // takes a hand a farm, a fishery or a site wants (the owner's first complaint was too few workers).
  // A Fishery's are food work and rank as such.
  const levelOne = def.levels?.crew?.[0];
  if (levelOne !== undefined && k >= levelOne && makes(method, NO_SHORTAGES) !== 'food') return 6;
  // With the larder short, of the winter in autumn or of three days in any season, and goods piling up for
  // want of porters, a storehouse's first two porters come first and the rest rank with food work (a
  // harvest waiting in full baskets fills no larder). Autumn alone had this: a Town hungry in spring kept
  // 45 hands in full fisheries and 19 of its 47 porters' places filled, and moved in a day two fifths of
  // what it moved the day autumn came.
  if (role === 'porter' && short.haul && (short.winter || short.food)) return k <= 1 ? 0 : 1;
  // The granary's porters rank behind the storehouse's, so a fresh town's few hands also
  // reach its workplaces (the first rank 1, the second 4; a storehouse's first porter stays 0).
  if (role === 'porter' && (def.id === 'granary' || isFoodStore(def))) return k === 0 ? 1 : 4;
  if (role === 'porter') return k === 0 ? 0 : k === 1 ? 1 : short.haul ? 3 : 4;
  if (role === 'vendor') return 1;
  // A tavern, herbalist or school open matters like a stall's vendor; and a town sitting on
  // more than eight days of food lets its plots, farms and fishers go to other work first.
  if (def.category === 'service') return k === 0 ? 0 : 1;
  // Playtest round six: a site waiting on the last of the stone puts the quarry's first hand ahead
  // of everything (never poached from, see rebalanceJobs: only a first-hand hire goes this high).
  if (short.stoneRush && k === 0 && !!method?.outputs.some(([g]) => g === 'stone')) return -1;
  const kind = makes(method, short);
  // A shortage ranks every hand of a food workplace just behind the circulation, but only the
  // first hand of one that makes some other short good (timber or stone for the sites): with a
  // handful of hands and both short, a lodge and a quarry took every hand at the first porter's rank,
  // nobody carried, and food sat in the fishery's baskets while homes went hungry (the newcomer runs).
  if (kind === 'short')
    return k === 0 || (short.food && growsFood(method)) ? FIRST_AFTER_CIRCULATION : SHORT_LATER_HANDS;
  // Food work, with the larder short of the winter in autumn: ahead of other workplaces. Its first hand
  // keeps the place it has all year; at 1 with the rest of them, every grain farm of a Town stood without
  // a hand through autumn, its fields golden, behind the second porters and the stalls' vendors.
  if (kind === 'food' && short.winter) return k === 0 ? FIRST_AFTER_CIRCULATION : 1;
  // Every workplace gets its first hand before any gets a second, so a building the Ledger
  // places always starts (a clay pit that never digs never invents the kiln). A food
  // workplace's first hand comes before the second builder and porter and the stall's vendor (a
  // fresh hamlet's sixth hand kept the stall and left its one fishery empty).
  if (k === 0) return growsFood(method) ? FIRST_AFTER_CIRCULATION : 2;
  // The mill and the bakery keep their hands: bread is its own need for Craftsfolk.
  const grows = method?.kind !== 'craft';
  return kind === 'food' ? (short.plenty && grows ? 5 : 2) : 3;
}

function isFoodStore(def: BuildingDef): boolean {
  return def.stores?.length === 1 && def.stores[0] === 'food';
}

const NO_SHORTAGES: Shortages = { food: false, goods: new Set() };

/** Total open job slots in town. */
export function openJobCount(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings) n += openJobs(b);
  return n;
}

function insertSorted(list: number[], id: number): void {
  let i = list.length;
  while (i > 0 && list[i - 1]! > id) i--;
  if (list[i - 1] !== id) list.splice(i, 0, id);
}

/** Sets a business's keeper and tells the Businesses book (when a tick context is at hand). */
function setKeeper(state: WorldState, ctx: TickCtx | undefined, b: Building, id: number): void {
  if ((b.keeperId ?? 0) === id) return;
  b.keeperId = id;
  ctx?.events.push({ e: 'business.updated', b: businessView(state, b) });
}

/** The hand who has served the business longest: the oldest latest 'job' line for it, ties by id. */
function longestServing(state: WorldState, b: Building): number {
  let best = 0;
  let bestDay = Infinity;
  for (const id of b.rt?.workers ?? []) {
    const r = findById(state.residents, id);
    if (!r) continue;
    let day = -Infinity;
    for (let i = r.history.length - 1; i >= 0; i--) {
      const h = r.history[i]!;
      if (h.kind === 'job' && h.ref === b.id) {
        day = h.day;
        break;
      }
    }
    if (day < bestDay || (day === bestDay && id < best)) {
      best = id;
      bestDay = day;
    }
  }
  return best;
}

/**
 * Gives the resident a job at the building (moving the present count if they are inside). The first
 * hand of a business with no keeper becomes its keeper (docs/spec/13-ledger.md, A business).
 */
export function hire(state: WorldState, r: Resident, b: Building, ctx?: TickCtx): void {
  if (!b.rt) return;
  const inside = r.inside;
  if (inside) setInside(state, r, 0);
  r.jobId = b.id;
  insertSorted(b.rt.workers, r.id);
  if (inside) setInside(state, r, inside);
  pushHistory(state, r, 'job', b.id);
  if (b.trade && (!b.keeperId || !findById(state.residents, b.keeperId))) setKeeper(state, ctx, b, r.id);
  // A keeper who took work elsewhere no longer keeps an empty business.
  for (const o of state.buildings) {
    if (o.keeperId === r.id && o.id !== b.id && o.rt && o.rt.workers.length === 0)
      setKeeper(state, ctx, o, 0);
  }
}

/** Ends the resident's job. `lost` logs it (the workplace went away). */
export function release(state: WorldState, r: Resident, lost = false, ctx?: TickCtx): void {
  if (!r.jobId) return;
  // The lamplighter holds the Town Hall's job off its books of builders.
  dropLamplighter(state, r.id);
  const b = findById(state.buildings, r.jobId);
  const inside = r.inside;
  if (inside) setInside(state, r, 0);
  if (b?.rt) {
    const i = b.rt.workers.indexOf(r.id);
    if (i >= 0) b.rt.workers.splice(i, 1);
  }
  if (lost) pushHistory(state, r, 'job-lost', r.jobId);
  r.jobId = 0;
  if (inside && b) setInside(state, r, inside);
  if (r.activity.kind === 'work' || r.activity.kind === 'commute' || r.activity.kind === 'task') {
    r.activity = { kind: 'home' };
  }
  // The keeper goes: the longest-serving hand left takes the keys; with none left, the business
  // keeps its keeper while they live (a hire elsewhere clears it, see `hire`).
  if (b?.trade && b.keeperId === r.id) {
    const next = longestServing(state, b);
    if (next) setKeeper(state, ctx, b, next);
    else if (!findById(state.residents, r.id)) setKeeper(state, ctx, b, 0);
  }
}

/**
 * A business whose growth named a keeper (a keen resident) hires them first once it is built and
 * has a job open (they leave their current work), at most once: a keeper who has worked there
 * already is left to the normal priorities. An apprentice still serving, or one mid-task, waits for
 * a later hour; a keeper who is gone is struck off so the first hand takes the keys.
 */
export function seatKeeper(state: WorldState, ctx: TickCtx, b: Building): boolean {
  if (!b.trade || !b.keeperId || !b.rt || openJobs(b) <= 0) return false;
  if (b.rt.workers.includes(b.keeperId)) return false;
  const r = findById(state.residents, b.keeperId);
  if (!r) {
    setKeeper(state, ctx, b, 0);
    return false;
  }
  if (r.history.some((h) => h.kind === 'job' && h.ref === b.id)) return false;
  if (!isWorkingAge(r) || r.activity.kind === 'task' || r.carry) return false;
  const k = r.activity.kind;
  if (k === 'arrive' || k === 'leave' || !householdOf(state, r)?.homeId) return false;
  if (r.apprentice && r.apprentice.untilDay > dayIndex(state.tick)) return false;
  if (!jobFits(r.tier, content.buildingById.get(b.def))) return false;
  if (r.jobId) release(state, r, false, ctx);
  hire(state, r, b, ctx);
  return true;
}

/** Can this resident take a job? Working age, housed, settled in and not on their way out. */
function jobSeeker(state: WorldState, r: Resident): boolean {
  if (r.jobId || !isWorkingAge(r)) return false;
  const k = r.activity.kind;
  if (k === 'arrive' || k === 'leave' || holdsOut(state, r)) return false;
  return !!householdOf(state, r)?.homeId;
}

/** A building that cannot work as things stand (nothing to fell, no fields, no inputs). */
const STUCK = BuildingStatus.noTrees | BuildingStatus.noFields | BuildingStatus.missingInput;

/** True when hands would do the building no good as things stand: the jobs pass sends it any last. */
export function isStuck(b: Building): boolean {
  return !!b.rt && (b.rt.status & STUCK) !== 0;
}

/**
 * Where a steam mill's stokers rank (an engine with a mill to drive): both of them, as a food
 * workplace's first hand. One alone cannot raise steam inside a work day, and room for two more
 * businesses rides on the pair (two more bakers at a windmill, so in a hungry season too). At 1, beside
 * the vendors, every new farm's first hand came out of the boiler room, and a Town, which always has
 * more jobs than hands, seldom sent one back.
 */
export const ENGINE_HANDS = FIRST_AFTER_CIRCULATION;

/** True while a building's output stands to the brim (the hourly status bit). */
function standsFull(b: Building): boolean {
  return !!b.rt && (b.rt.status & BuildingStatus.outputFull) !== 0;
}

/** Priority of a job at a building: its slot priority, or last when the building is stuck. */
function jobPriority(state: WorldState, b: Building, def: BuildingDef, k: number, short: Shortages): number {
  // A tavern out of cider or a herbalist out of herbs still serves; it is never stuck.
  if (def.category !== 'service' && isStuck(b)) return 5;
  if (b.def === STEAM_MILL && engineTarget(state, b)) return ENGINE_HANDS;
  // In a hungry town the later hands of a food workplace standing full rank with plain work: another fish
  // on that pile feeds nobody, and at the rank of every food hand they were never spared to carry it off.
  if (k > 0 && short.food && standsFull(b) && growsFood(methodOf(b))) return 3;
  return slotPriority(def, k, short, methodOf(b));
}

/** Priority of a building's next open slot (Infinity when it has none). */
function openPriority(state: WorldState, b: Building, short: Shortages): number {
  if (openJobs(b) <= 0) return Infinity;
  const def = content.buildingById.get(b.def);
  return def ? jobPriority(state, b, def, b.rt!.workers.length, short) : Infinity;
}

/** Takes `id` off the lamplighters' list (sorted by id), if it is there. */
function dropLamplighter(state: WorldState, id: number): void {
  const list = state.supplies.lamplighters;
  if (list.length === 0) return;
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
}

/**
 * The lamplighters' places. Their `jobId` is the Town Hall's and they are never among its
 * builders (`rt.workers`). Ids gone or no longer on the Town Hall's job come off the list; while the
 * town has fewer than `lamplighterJobs`, the job seeker whose home door is nearest the Town Hall's
 * takes one (ties by id); while it has more, the highest id lets go.
 */
function keepLamplighters(state: WorldState, ctx: TickCtx): number {
  const list = state.supplies.lamplighters;
  const hall = state.buildings.find((b) => b.def === TOWN_HALL && b.stage === 'built');
  for (let i = list.length - 1; i >= 0; i--) {
    const r = findById(state.residents, list[i]!);
    if (!r || !hall || r.jobId !== hall.id) list.splice(i, 1);
  }
  const jobs = hall ? lamplighterJobs(state) : 0;
  if (list.length === 0 && jobs === 0) return 0;
  while (list.length > jobs) {
    const r = findById(state.residents, list[list.length - 1]!);
    if (r) release(state, r, false, ctx);
    else list.pop();
  }
  if (!hall || list.length >= jobs) return 0;
  const hallDef = content.buildingById.get(hall.def);
  const hallDoor = doorOf(state, hall.id);
  const seekers: { r: Resident; d: number }[] = [];
  for (const r of state.residents) {
    if (!jobSeeker(state, r) || !jobFits(r.tier, hallDef)) continue;
    seekers.push({ r, d: manhattan(doorOf(state, householdOf(state, r)!.homeId), hallDoor) });
  }
  seekers.sort((a, b) => a.d - b.d || a.r.id - b.r.id);
  let hired = 0;
  for (const { r } of seekers) {
    if (list.length >= jobs) break;
    r.jobId = hall.id;
    pushHistory(state, r, 'job', hall.id);
    insertSorted(list, r.id);
    hired++;
  }
  // The first lamplighter ranks with a workplace's first hand (LAMPLIGHTER_RANK). In a town with
  // more jobs than hands nobody was ever jobless, so the job stayed open for good and no player saw
  // the round R3F draws: with no seeker, the first one comes from the least needed work below it (the
  // remaining builders and porters, a stuck workplace, a specialized building's level hands, and last
  // a workplace's later hands). Taking only from two ranks below left willow's Village, every hand a
  // first or second at a workplace, with the job open all evening (the R3X chair, round 2).
  if (list.length === 0 && jobs > 0) {
    const r = leastNeededHand(state, hallDef, LAMPLIGHTER_RANK + 1);
    if (r) {
      release(state, r, false, ctx);
      r.jobId = hall.id;
      pushHistory(state, r, 'job', hall.id);
      insertSorted(list, r.id);
      hired++;
    }
  }
  return hired;
}

/** The first lamplighter's rank among jobs (slotPriority's scale: a workplace's first hand). */
export const LAMPLIGHTER_RANK = 2;

/**
 * The newest hand at the building whose newest job matters least, at `atLeast` or below in
 * importance (higher numbers), as rebalanceJobs picks a hand to move; null when none qualifies.
 */
function leastNeededHand(state: WorldState, to: BuildingDef | undefined, atLeast: number): Resident | null {
  const short = shortages(state);
  let best: Resident | null = null;
  let bestP = atLeast - 1;
  for (const b of state.buildings) {
    const rt = b.rt;
    const def = content.buildingById.get(b.def);
    if (!rt || !def || rt.workers.length === 0) continue;
    const p = jobPriority(state, b, def, rt.workers.length - 1, short);
    if (p <= bestP) continue;
    for (let i = rt.workers.length - 1; i >= 0; i--) {
      const r = findById(state.residents, rt.workers[i]!);
      if (!r || r.activity.kind === 'task' || r.carry) continue;
      if (r.apprentice && r.apprentice.untilDay > dayIndex(state.tick)) continue;
      if (masterKeeps(r, b)) continue;
      if (!jobFits(r.tier, to)) continue;
      best = r;
      bestP = p;
      break;
    }
  }
  return best;
}

/**
 * Fills open jobs: each job seeker (by id) takes the most important open job (slotPriority), the
 * nearest by walking distance from home among equals (Manhattan between doors; ties by building
 * id). Returns the number hired.
 */
export function assignJobs(state: WorldState, ctx: TickCtx, only?: Resident): number {
  const hired = fillOpenJobs(state, ctx, only);
  return only ? hired : hired + keepLamplighters(state, ctx);
}

function fillOpenJobs(state: WorldState, ctx: TickCtx, only?: Resident): number {
  if (!only) for (const b of state.buildings) if (b.keeperId) seatKeeper(state, ctx, b);
  const open: Building[] = [];
  for (const b of state.buildings) if (openJobs(b) > 0) open.push(b);
  if (open.length === 0) return 0;
  const short = shortages(state);
  let hired = 0;
  const seekers = only ? [only] : state.residents;
  for (const r of seekers) {
    if (!jobSeeker(state, r)) continue;
    const homeDoor = doorOf(state, householdOf(state, r)!.homeId);
    let best: Building | null = null;
    let bestP = Infinity;
    let bestD = Infinity;
    for (const b of open) {
      const p = openPriority(state, b, short);
      if (p === Infinity) continue;
      // Jobs at their tier or one below.
      if (!jobFits(r.tier, content.buildingById.get(b.def))) continue;
      const d = manhattan(homeDoor, doorOf(state, b.id));
      if (p < bestP || (p === bestP && d < bestD)) {
        bestP = p;
        bestD = d;
        best = b;
      }
    }
    if (!best) continue;
    hire(state, r, best, ctx);
    hired++;
  }
  return hired;
}

/**
 * Moves at most one worker an hour from the least important filled job to the most important
 * open one, when the open one matters more. Workers out on a Ledger task finish it first.
 */
export function rebalanceJobs(state: WorldState, ctx?: TickCtx): boolean {
  const short = shortages(state);
  let target: Building | null = null;
  let targetP = Infinity;
  for (const b of state.buildings) {
    const p = openPriority(state, b, short);
    if (p < targetP) {
      targetP = p;
      target = b;
    }
  }
  if (!target) return false;
  let from: Resident | null = null;
  let fromP = targetP;
  for (const b of state.buildings) {
    const rt = b.rt;
    const def = content.buildingById.get(b.def);
    if (!rt || !def || b === target || rt.workers.length === 0) continue;
    const p = jobPriority(state, b, def, rt.workers.length - 1, short);
    // Only a clear step up is worth the walk: two levels, or anything into a shortage.
    // A target ranked under 1 (the circulation, or food and short goods just behind it) takes a
    // hand from a short good's later hands (SHORT_LATER_HANDS) or anything after them, never from
    // another food hand or a short good's first.
    if (p <= fromP || p < (targetP >= 1 ? targetP + 2 : SHORT_LATER_HANDS)) continue;
    // The newest hand at that building moves; never someone mid-task.
    for (let i = rt.workers.length - 1; i >= 0; i--) {
      const r = findById(state.residents, rt.workers[i]!);
      if (!r || r.activity.kind === 'task' || r.carry) continue;
      // Apprentices see their season out.
      if (r.apprentice && r.apprentice.untilDay > dayIndex(state.tick)) continue;
      // A master stays where their trade needs them (level 3, the master's good, the miller's room).
      if (masterKeeps(r, b)) continue;
      if (!jobFits(r.tier, content.buildingById.get(target.def))) continue;
      fromP = p;
      from = r;
      break;
    }
  }
  if (!from) return false;
  release(state, from, false, ctx);
  hire(state, from, target, ctx);
  return true;
}

/**
 * Releases jobs at buildings that are gone and recounts `present`, so it holds even if another
 * system moved a worker without telling anyone.
 */
export function auditJobs(state: WorldState, ctx?: TickCtx): void {
  for (const r of state.residents) {
    if (!r.jobId) continue;
    const b = findById(state.buildings, r.jobId);
    if (!b) release(state, r, true, ctx);
    // Pausing a building lets its workers go (a Ledger lever for labor), once their task is done.
    else if (b.rt?.paused && r.activity.kind !== 'task' && !r.carry) release(state, r, false, ctx);
    // B: a business with nothing to do rests, and its hands go where work is.
    else if (isResting(b) && r.activity.kind !== 'task' && !r.carry) release(state, r, false, ctx);
    // A worker who has grown old hands the job on (the schedule no longer sends elders to
    // work, so the job sat empty; a Village autoplay lost its only miller that way).
    else if (!isWorkingAge(r) && r.activity.kind !== 'task' && !r.carry) release(state, r, false, ctx);
  }
  for (const b of state.buildings) {
    const rt = b.rt;
    if (!rt) continue;
    let present = 0;
    for (let i = rt.workers.length - 1; i >= 0; i--) {
      const r = findById(state.residents, rt.workers[i]!);
      if (!r || r.jobId !== b.id) {
        rt.workers.splice(i, 1);
        continue;
      }
      if (r.inside === b.id) present++;
    }
    rt.present = present;
  }
}
