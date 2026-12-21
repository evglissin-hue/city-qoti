// The counts and named predicates the new feats read (docs/spec/15-progression.md, R1
// feats): businesses that grew on their own, the flavors of Food on offer, Porridge No More, Market
// Day. Pure reads of state.
import { isMasterGood } from '../state/masters';
import { content } from '@qoti/content';
import type { WorldState } from '../contracts';
import { rankAtLeast } from '../state/village';
import { findById } from '../state/entities';
import { familyIndex, hasTag, isFood, jobsOf } from '../state/zones';
import { gardenFlavors } from '../systems/hearth/garden';
import { dayIndex } from '../systems/economy/time';
import { doorTile } from '../systems/movement/api';
import { flavorsOnOffer, seenLately, SHELF_GOODS } from '../systems/market/balances';
import type { Binding } from './index';
import { GOOD_FAMILIES, MAP_SIZE } from '../constants';

/** Standing businesses that grew on a lot, by `ref` (a trade id, def id or tag) when given. */
function grownBusinesses(state: WorldState, ref?: string) {
  return state.buildings.filter(
    (b) => b.stage === 'built' && !!b.trade && b.lot !== undefined && (ref === undefined || hasTag(b, ref)),
  );
}

/** Count 'businesses': businesses standing that nobody placed by hand. */
export function businessCount(state: WorldState, ref?: string): number {
  return grownBusinesses(state, ref).length;
}

/** Count 'businessTrades': distinct trades among them ("three kinds of workshop" with ref 'workshop'). */
export function businessTradeCount(state: WorldState, ref?: string): number {
  const seen = new Set<string>();
  for (const b of grownBusinesses(state, ref)) seen.add(b.trade!);
  return seen.size;
}

/** Count 'foodFlavors': flavors on offer in the Food family, or in the family `ref` names. */
export function foodFlavorCount(state: WorldState, ref?: string): number {
  const family = ref === undefined ? 0 : GOOD_FAMILIES.findIndex((f) => f === ref);
  return family < 0 ? 0 : flavorsOnOffer(state, ref === undefined ? familyIndex('food') : family);
}

/**
 * Porridge No More: there is a household, and every household with a home has three or more
 * flavors of Food in reach: what it could buy over the last three days (R1A's sightings) plus its
 * garden's flavors.
 */
export function porridgeNoMore(state: WorldState): boolean {
  const food = familyIndex('food');
  let homes = 0;
  for (const h of state.households) {
    if (!h.homeId) continue;
    homes++;
    const flavors = new Set<number>();
    for (const g of SHELF_GOODS[food]!) if (seenLately(state, h, g)) flavors.add(g);
    for (const g of gardenFlavors(state, h)) flavors.add(g);
    if (flavors.size < 3) return false;
  }
  return homes > 0;
}

/**
 * Market Day: every base flavor of Food is in stock at once on the town's outlets (buildings tagged
 * 'market': stalls, shops, the market square; storehouses and the granary are outlets but not stalls). A base flavor is a Food good from the land
 * (`raw` true in content/goods.ts: grain, vegetables, fruit, fish, cheese); bread is made, so it is
 * not asked for.
 */
export function marketDay(state: WorldState, _bind?: Binding): boolean {
  const base: number[] = [];
  // A master's good (butter) is never a base flavor.
  for (let g = 0; g < content.goods.length; g++)
    if (isFood(g) && content.goods[g]!.raw && !isMasterGood(g)) base.push(g);
  if (base.length === 0) return false;
  const have = new Set<number>();
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || !hasTag(b, 'market')) continue;
    for (const g of base) if ((b.rt.store[g] ?? 0) > 0) have.add(g);
  }
  return have.size === base.length;
}

/** A named param of a condition, or its default. */
function paramOf(params: readonly [string, number][] | undefined, name: string, fallback: number): number {
  for (const [k, v] of params ?? []) if (k === name) return v;
  return fallback;
}

/**
 * The Town's feats are earned from Town rank (Ruling 44): a Hamlet has every home a few steps from
 * everything, so the 15-Minute Town would be met by the first cottage, and a Village plays exactly as
 * it did before the Town's feats were real.
 */
const TOWN_FEATS_FROM = 'town';

/**
 * Patterns that count as a green place besides every page with a 'nature' site bonus: lawns and
 * parks whose site bonus is comfort or none, though they are plainly somewhere to sit on grass.
 */
export const GREEN_PATTERNS: readonly string[] = [
  'bandstand-on-green',
  'festival-ground',
  'pocket-park',
  'tree-place',
];

/** Whether a standing pattern site is green: a nature page, or one of GREEN_PATTERNS. */
function isGreenSite(pattern: string): boolean {
  return (
    GREEN_PATTERNS.includes(pattern) || content.patternById.get(pattern)?.siteBonus.category === 'nature'
  );
}

interface Spot {
  tile: number;
  /** The building it belongs to, or 0 for a site tile. */
  id: number;
}

/** Spots in buckets of `size` x `size` cells, keyed with a one cell margin so a 3x3 look never wraps. */
class SpotBuckets {
  private readonly cols: number;
  private readonly cells = new Map<number, Spot[]>();
  constructor(private readonly size: number) {
    this.cols = Math.ceil(MAP_SIZE / size) + 2;
  }
  private key(cx: number, cz: number): number {
    return (cz + 1) * this.cols + cx + 1;
  }
  add(tile: number, id = 0): void {
    const k = this.key(
      Math.floor((tile % MAP_SIZE) / this.size),
      Math.floor(Math.floor(tile / MAP_SIZE) / this.size),
    );
    const list = this.cells.get(k);
    if (list) list.push({ tile, id });
    else this.cells.set(k, [{ tile, id }]);
  }
  /** True when a spot (other than `skip`'s own) lies within squared distance `r2` of the tile. */
  near(tile: number, r2: number, skip: number): boolean {
    const x = tile % MAP_SIZE;
    const z = Math.floor(tile / MAP_SIZE);
    const cx = Math.floor(x / this.size);
    const cz = Math.floor(z / this.size);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        for (const s of this.cells.get(this.key(cx + dx, cz + dz)) ?? []) {
          if (s.id === skip && skip !== 0) continue;
          const ex = (s.tile % MAP_SIZE) - x;
          const ez = Math.floor(s.tile / MAP_SIZE) - z;
          if (ex * ex + ez * ez <= r2) return true;
        }
    return false;
  }
}

/**
 * The 15-Minute Town: there is a home, and every household with a home has, within `tiles`
 * (default 10) tiles as the crow flies of its door, an outlet with Food on the shelf, a workplace
 * (not its own home) and a green pattern site. Straight distances over buckets, never a route
 * search: this is checked each hour until earned.
 */
export function fifteenMinuteTown(
  state: WorldState,
  _bind?: Binding,
  params?: readonly [string, number][],
): boolean {
  if (!rankAtLeast(state, TOWN_FEATS_FROM)) return false;
  const reach = paramOf(params, 'tiles', 10);
  const size = Math.max(1, Math.ceil(reach));
  // A rounded disk, as the Pattern Book's reaches are (geo's `within`).
  const r2 = reach * reach + reach;
  const food = new SpotBuckets(size);
  const work = new SpotBuckets(size);
  const green = new SpotBuckets(size);
  const homes: { door: number; id: number }[] = [];
  const owned = new Set<number>();
  for (const h of state.households) if (h.homeId) owned.add(h.homeId);
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    if (owned.has(b.id)) homes.push({ door: doorTile(b), id: b.id });
    const def = content.buildingById.get(b.def);
    if (def?.tags?.includes('outlet') && b.rt) {
      for (let g = 0; g < content.goods.length; g++)
        if (isFood(g) && (b.rt.store[g] ?? 0) > 0) {
          food.add(doorTile(b), b.id);
          break;
        }
    }
    if (jobsOf(b) > 0) work.add(doorTile(b), b.id);
  }
  for (const site of state.hearth.sites) {
    if (!isGreenSite(site.pattern)) continue;
    green.add(site.anchor);
    for (const t of site.tiles) green.add(t);
  }
  let any = false;
  for (const h of state.households) {
    const home = h.homeId ? findById(state.buildings, h.homeId) : undefined;
    if (!home || home.stage !== 'built') continue;
    any = true;
    const door = doorTile(home);
    if (!food.near(door, r2, 0) || !work.near(door, r2, home.id) || !green.near(door, r2, 0)) return false;
  }
  return any;
}

/**
 * Reformed: a former bandit (taken in on a bond that starts at nothing) has grown to `bond` (default
 * 5) hearts with the town.
 */
export function reformedAtBond(
  state: WorldState,
  _bind?: Binding,
  params?: readonly [string, number][],
): boolean {
  if (!rankAtLeast(state, TOWN_FEATS_FROM)) return false;
  const bond = paramOf(params, 'bond', 5);
  return state.residents.some((r) => r.reformed === true && r.bond >= bond);
}

/**
 * Old Friends: two residents of different households are friends at `level` (default 5), and both
 * households have lived in town `days` (default 48) days.
 */
export function oldFriends(
  state: WorldState,
  _bind?: Binding,
  params?: readonly [string, number][],
): boolean {
  if (!rankAtLeast(state, TOWN_FEATS_FROM)) return false;
  const level = paramOf(params, 'level', 5);
  const settledBy = dayIndex(state.tick) - paramOf(params, 'days', 48);
  const veteran = new Map<number, boolean>();
  for (const h of state.households) veteran.set(h.id, h.arrivedDay <= settledBy);
  const byId = new Map<number, (typeof state.residents)[number]>();
  for (const r of state.residents) byId.set(r.id, r);
  for (const r of state.residents) {
    if (!veteran.get(r.householdId)) continue;
    for (const f of r.friends) {
      if (f.level < level) continue;
      const other = byId.get(f.id);
      if (other && other.householdId !== r.householdId && veteran.get(other.householdId)) return true;
    }
  }
  return false;
}
