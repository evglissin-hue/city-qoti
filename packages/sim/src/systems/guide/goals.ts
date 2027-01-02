// The first days guide's named predicates, for the goals a JSON condition cannot say well.
// Registered in conditions/code.ts, one line each. Pure: reads state, never writes.
import { content } from '@qoti/content';
import { FIELD_GOOD_FERTILITY, LEDGER_CATEGORIES, MAP_SIZE } from '../../constants';
import type { Building, WorldState } from '../../contracts';
import { decorTileX, decorTileZ, isHomeDef } from '../../conditions/geo';
import { Road, Water } from '../../map/layers';
import { findRoute } from '../../conditions/route';
import { doorTileOf } from '../movement/api';
import { onFoundingPath } from '../economy/start';
import { findById } from '../../state/entities';
import { LANDMARK_TAG, landmarkPiece } from '../../state/lean';
import { dayIndex } from '../economy/time';
import { riverNear } from '../wilds/deeds';
import { askOf } from './tasks';

/** Spending the guide counts as building the town, not running it: left out of "in the black". */
const INVESTMENT: readonly string[] = ['construction', 'roads', 'fields', 'terraforming'];

/**
 * A workplace of the players' own (a site counts: the lane comes first) whose door stands on a road
 * that reaches the valley gate without leaving the road. The founding town hall and storehouse do
 * not count, so the starting lane alone never ticks it. With a `ref` (a building id) only one of those will do.
 */
export function guideLane(
  state: WorldState,
  _bind?: unknown,
  _params?: readonly [string, number][],
  ref?: string,
): boolean {
  const [gx, gz] = state.meta.valleyGate;
  const gate = gz * MAP_SIZE + gx;
  for (const b of state.buildings) {
    if (!isOwnWorkplace(b) || (ref !== undefined && b.def !== ref)) continue;
    const door = doorTileOf(state, b.id);
    if (door >= 0 && findRoute(state, door, gate, true)) return true;
  }
  return false;
}

/** A workplace the players raised themselves: not the hall, and not a storehouse. */
export function isOwnWorkplace(b: Building): boolean {
  const def = content.buildingById.get(b.def);
  if (!def?.jobs || def.category === 'civic') return false;
  return !def.tags?.includes('storehouse');
}

/** Homes raised on their lots. The founding cottages have no lot. */
function homesOnLots(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings)
    if (b.stage === 'built' && b.lot && isHomeDef(content.buildingById.get(b.def))) n++;
  return n;
}

/**
 * Homes zoned and the first `built` (default 2) raised on their lots. Homes grow only on
 * zoned land, so a home on a lot is the proof of both.
 */
export function guideHomes(state: WorldState, _bind: unknown, params: readonly [string, number][]): boolean {
  return homesOnLots(state) >= paramOf(params, 'built', 2);
}

const FARMS_LAYER = content.zones.find((z) => z.id === 'farms')?.layerValue ?? -1;

/** Tiles zoned Farmland on good soil (FIELD_GOOD_FERTILITY). */
function goodFarmland(state: WorldState): number {
  const m = state.map;
  let n = 0;
  for (let i = 0; i < m.zone.length; i++)
    if (m.zone[i] === FARMS_LAYER && m.fertility[i]! >= FIELD_GOOD_FERTILITY) n++;
  return n;
}

/** At least `tiles` (default 9) tiles zoned Farmland on good soil. */
export function guideFarmland(
  state: WorldState,
  _bind: unknown,
  params: readonly [string, number][],
): boolean {
  return goodFarmland(state) >= paramOf(params, 'tiles', 9);
}

/**
 * Tiles of footpath of the players' own. The valley is founded with a path across the end of its lane,
 * so tiles on that line do not count (`onFoundingPath`): a fresh valley starts with none.
 */
function ownPath(state: WorldState): number {
  const road = state.map.road;
  let n = 0;
  for (let i = 0; i < road.length; i++)
    if (road[i] === Road.path && !onFoundingPath(state, i % MAP_SIZE, Math.floor(i / MAP_SIZE))) n++;
  return n;
}

/** At least `tiles` (default 6) tiles of footpath of the players' own. */
export function guidePath(state: WorldState, _bind: unknown, params: readonly [string, number][]): boolean {
  return ownPath(state) >= paramOf(params, 'tiles', 6);
}

/** Tiles of pond. Only the pond tool makes pond water. */
function pondTiles(state: WorldState): number {
  const water = state.map.water;
  let n = 0;
  for (let i = 0; i < water.length; i++) if (water[i] === Water.pond) n++;
  return n;
}

/** At least `tiles` (default 4) tiles of pond. */
export function guidePond(state: WorldState, _bind: unknown, params: readonly [string, number][]): boolean {
  return pondTiles(state) >= paramOf(params, 'tiles', 4);
}

function paramOf(params: readonly [string, number][], name: string, fallback: number): number {
  for (const [k, v] of params) if (k === name) return v;
  return fallback;
}

/** What a goal's `ref` names as a place: the river, or what the valley was founded with. */
export type GuidePlace = 'bank' | 'landmark';

/** Whether a tile is within `by` tiles of a place (a square, as everything on the grid is). */
function nearPlace(state: WorldState, x: number, z: number, place: string, by: number): boolean {
  if (place === 'bank') return riverNear(state, z * MAP_SIZE + x, by);
  const mark = landmarkPiece(state);
  return !!mark && Math.abs(decorTileX(mark) - x) <= by && Math.abs(decorTileZ(mark) - z) <= by;
}

/**
 * A footpath of the players' own, `tiles` of it at least (default 6), that comes within `within` tiles (default 3) of
 * the place in `ref` ('bank' or 'landmark'), joined by road or path all the way to the valley gate: one can walk there
 * from the town with clean boots. (A tile of it at the end of a cart lane is not a walk.)
 */
export function guidePathTo(
  state: WorldState,
  _bind: unknown,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  return pathEnd(state, params, (ref ?? 'bank') as GuidePlace) >= 0;
}

/** The tile of that path that comes nearest to the place, or -1 while there is none. */
export function pathEnd(state: WorldState, params: readonly [string, number][], place: GuidePlace): number {
  const by = paramOf(params, 'within', 3);
  const least = paramOf(params, 'tiles', 6);
  const [gx, gz] = state.meta.valleyGate;
  const gate = gz * MAP_SIZE + gx;
  const road = state.map.road;
  const tried = new Set<number>();
  for (let i = 0; i < road.length; i++) {
    if (road[i] !== Road.path || tried.has(i)) continue;
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    if (onFoundingPath(state, x, z) || !nearPlace(state, x, z, place, by)) continue;
    // Too short a stretch of it, or one that goes nowhere: none of its other tiles will do either.
    const own = new Set<number>();
    const long = stretch(state, i, own);
    for (const t of own) tried.add(t);
    if (long < least || !findRoute(state, i, gate, true)) continue;
    for (let near = 0; near <= by; near++)
      for (const t of own)
        if (nearPlace(state, t % MAP_SIZE, Math.floor(t / MAP_SIZE), place, near)) return t;
  }
  return -1;
}

/** The tiles of the players' own footpath joined to `from`, into `out`; returns how many. */
function stretch(state: WorldState, from: number, out: Set<number>): number {
  const road = state.map.road;
  const next = [from];
  out.add(from);
  let n = 0;
  while (next.length > 0) {
    const i = next.pop()!;
    n++;
    const x = i % MAP_SIZE;
    for (const j of [x > 0 ? i - 1 : -1, x < MAP_SIZE - 1 ? i + 1 : -1, i - MAP_SIZE, i + MAP_SIZE]) {
      if (j < 0 || j >= road.length || out.has(j) || road[j] !== Road.path) continue;
      if (onFoundingPath(state, j % MAP_SIZE, Math.floor(j / MAP_SIZE))) continue;
      out.add(j);
      next.push(j);
    }
  }
  return n;
}

/** `n` pieces (default 1) with a tag within `within` tiles (default 3) of a place, from a `ref` like 'seat@bank'. */
export function guideDecorAt(
  state: WorldState,
  _bind: unknown,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const [tag, place] = (ref ?? '').split('@');
  if (!tag || !place) return false;
  const by = paramOf(params, 'within', 3);
  const need = paramOf(params, 'n', 1);
  let n = 0;
  for (const d of state.decor) {
    const tags = content.decorById.get(d.def)?.tags;
    if (!tags?.includes(tag) || tags.includes(LANDMARK_TAG)) continue;
    if (nearPlace(state, decorTileX(d), decorTileZ(d), place, by) && ++n >= need) return true;
  }
  return false;
}

/** Trees planted by the players, as the wood itself counts them (systems/wilds). */
function treesPlanted(state: WorldState): number {
  return state.wilds.deeds.find((d) => d.id === 'planted')?.n ?? 0;
}

/** At least `trees` (default 3) trees planted by the players. */
export function guidePlanted(
  state: WorldState,
  _bind: unknown,
  params: readonly [string, number][],
): boolean {
  return treesPlanted(state) >= paramOf(params, 'trees', 3);
}

/** The goals here that are a number of something: what counts it, and the parameter that says how many. */
const COUNTED: Readonly<
  Record<string, readonly [count: (state: WorldState) => number, param: string, of: number]>
> = {
  guideFarmland: [goodFarmland, 'tiles', 9],
  guideHomes: [homesOnLots, 'built', 2],
  guidePath: [ownPath, 'tiles', 6],
  guidePlanted: [treesPlanted, 'trees', 3],
  guidePond: [pondTiles, 'tiles', 4],
};

/** How far along one of these goals is, [so far, wanted], or undefined for one that is not a number of anything. */
export function countedGoal(
  state: WorldState,
  code: string,
  params: readonly [string, number][],
): [number, number] | undefined {
  const row = COUNTED[code];
  if (!row) return undefined;
  const of = paramOf(params, row[1], row[2]);
  return [Math.min(row[0](state), of), of];
}

/** A farmstead business built, with someone on its books. */
export function guideFarmWorked(state: WorldState): boolean {
  return state.buildings.some(
    (b) => b.stage === 'built' && b.def === 'farmstead' && !!b.trade && (b.rt?.workers.length ?? 0) > 0,
  );
}

/** A workshop open on its lot, whatever its trade. */
export function guideWorkshop(state: WorldState): boolean {
  return state.buildings.some((b) => b.stage === 'built' && b.def === 'workshop' && !!b.trade);
}

/** The resident has a job at a workplace of the players' own, and it is open. */
export function worksAtOwn(state: WorldState, bind?: { residentId?: number | undefined }): boolean {
  const r = bind?.residentId ? findById(state.residents, bind.residentId) : undefined;
  const b = r?.jobId ? findById(state.buildings, r.jobId) : undefined;
  return !!b && b.stage === 'built' && isOwnWorkplace(b);
}

/** The first family has what it asked for; where nobody asked, or they let it go, somebody's wish was granted. */
export function guideAsked(state: WorldState): boolean {
  const a = askOf(state, 'hearth');
  return a ? a.had >= 0 : state.stats.wishesGranted > 0;
}

/**
 * One of the first family has spent an evening at what was made for them. Where nobody asked for anything the evening
 * comes all the same: it is seen in by the next morning.
 */
export function guideEvening(state: WorldState): boolean {
  const a = askOf(state, 'hearth');
  return a ? a.evening >= 0 : dayIndex(state.tick) >= 1;
}

/** A fishery, or a farmstead business, built, with someone on its books. */
export function guideFoodWorked(state: WorldState): boolean {
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || b.rt.workers.length === 0) continue;
    if (b.def === 'fishery' || (b.def === 'farmstead' && !!b.trade)) return true;
  }
  return false;
}

/**
 * Yesterday's books in the black: what came in beat what it cost to run the town. Building (sites,
 * roads, fields, terraforming) is left out, as an investment rather than a running cost.
 */
export function guideInBlack(state: WorldState): boolean {
  return runningBalance(state.economy.yesterday.money) > 0;
}

/** Income minus running costs, in pennies, for one ledger period's money column. */
export function runningBalance(money: readonly number[]): number {
  let net = 0;
  for (let i = 0; i < LEDGER_CATEGORIES.length; i++) {
    const c = LEDGER_CATEGORIES[i]!;
    const v = money[i] ?? 0;
    if (c.kind === 'income') net += v;
    else if (!INVESTMENT.includes(c.id)) net -= v;
  }
  return net;
}
