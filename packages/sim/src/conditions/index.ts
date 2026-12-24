// Condition DSL evaluator (C3.0 contract; C3B). Wish offers and targets and achievements are
// Conditions (types in @qoti/content). A Binding gives the places a wish was bound to;
// achievements evaluate with an empty binding. Pure: reads state, never writes.
//
// Distances are gaps between tile rectangles (conditions/geo.ts): a target on a tile touching the
// home is 0 tiles away, so "within 3" means the home's own footprint plus three rings around it.
import { agreementsKept } from '../systems/agreements/api';
import { callingsCount } from '../systems/callings/api';
import { mastersCount, mastersMade } from '../systems/masters/api';
import { lampSeasons } from '../systems/supplies/api';
import { pagesFound, pagesTogether } from '../systems/townbook/api';
import { hasTag, isFood } from '../state/zones';
import { type CharmCategory, type Condition, content, type PlaceRef, type Target } from '@qoti/content';
import { MAP_SIZE, NEED_IDS, RANKS } from '../constants';
import type { EntityId, MapLayers, Rect, WorldState } from '../contracts';
import { treeStage } from '../map/layers';
import { findById } from '../state/entities';
import { townStock } from '../view/hamlet';
import { codePredicates } from './code';
import { businessCount, businessTradeCount, foodFlavorCount } from './feats';
import {
  buildingRect,
  decorInRect,
  decorTileX,
  decorTileZ,
  expandRect,
  householdIn,
  isHomeDef,
  rectGap2,
  tileGap2,
  within,
} from './geo';

export interface Binding {
  residentId?: EntityId;
  home?: EntityId;
  work?: EntityId;
  market?: EntityId;
}

/** Evaluates a condition against the world. Unknown or unbound places make spatial tests false. */
export function evaluate(state: WorldState, cond: Condition, bind: Binding = {}): boolean {
  if ('all' in cond) {
    for (const c of cond.all) if (!evaluate(state, c, bind)) return false;
    return true;
  }
  if ('any' in cond) {
    for (const c of cond.any) if (evaluate(state, c, bind)) return true;
    return false;
  }
  if ('not' in cond) return !evaluate(state, cond.not, bind);
  if ('near' in cond) {
    const n = cond.near;
    const place = placeRect(state, n.of, bind);
    if (!place) return false;
    const exclude = n.excludeSelf ? placeBuildingId(n.of, bind) : 0;
    const need = n.atLeast ?? 1;
    return countNear(state, n, place, n.within, need, exclude, n.also) >= need;
  }
  if ('count' in cond) {
    const v = countOf(state, cond.count.what, cond.count.ref);
    return inRange(v, cond.count.atLeast, cond.count.atMost);
  }
  if ('charm' in cond) {
    const c = cond.charm;
    const place = placeRect(state, c.of, bind);
    if (!place) return false;
    return inRange(charmAt(state, place, c.layer, c.radius ?? 0), c.atLeast, c.atMost);
  }
  if ('stock' in cond) {
    const s = cond.stock;
    const good = content.goodIndex.get(s.good);
    if (good === undefined) return false;
    return stockAt(state, good, s.at, bind) >= s.atLeast;
  }
  if ('resident' in cond) return residentMatches(state, cond.resident, bind);
  if ('code' in cond) {
    const fn = codePredicates.get(cond.code);
    return fn ? fn(state, bind, cond.params ?? [], cond.ref) : false;
  }
  return false;
}

function inRange(v: number, atLeast: number | undefined, atMost: number | undefined): boolean {
  if (atLeast !== undefined && v < atLeast) return false;
  if (atMost !== undefined && v > atMost) return false;
  return true;
}

// --- Places ------------------------------------------------------------------------------------

/** The building a place names, or 0 for tiles and unbound places. */
export function placeBuildingId(of: PlaceRef, bind: Binding): EntityId {
  if (of === 'home') return bind.home ?? 0;
  if (of === 'work') return bind.work ?? 0;
  if (of === 'nearestMarket') return bind.market ?? 0;
  if ('building' in of) return of.building;
  return 0;
}

/** The inclusive tile rect of a place, or null when it is unbound or gone. */
export function placeRect(state: WorldState, of: PlaceRef, bind: Binding): Rect | null {
  if (typeof of === 'object' && 'tile' in of) {
    const [x, z] = of.tile;
    return [x, z, x, z];
  }
  const id = placeBuildingId(of, bind);
  const b = id ? findById(state.buildings, id) : undefined;
  return b ? buildingRect(b) : null;
}

// --- Near ---------------------------------------------------------------------------------------

/**
 * Counts targets within `within` tiles of `place`, stopping early at `stopAt`. With `also`, a
 * target only counts when it has `also.target` within `also.within` tiles of itself.
 */
export function countNear(
  state: WorldState,
  target: Target,
  place: Rect,
  within: number,
  stopAt: number,
  exclude: EntityId = 0,
  also?: { target: Target; within: number },
): number {
  const w2 = within * within + within;
  const area = expandRect(place, within);
  let n = 0;
  const accept = (r: Rect): boolean => !also || countNear(state, also.target, r, also.within, 1) >= 1;

  if ('tag' in target || 'decor' in target) {
    const decor = decorInRect(state, area);
    decor.sort((a, b) => a.id - b.id);
    for (const d of decor) {
      const def = content.decorById.get(d.def);
      if (!def) continue;
      if ('tag' in target ? !def.tags.includes(target.tag) : d.def !== target.decor) continue;
      const x = decorTileX(d);
      const z = decorTileZ(d);
      if (tileGap2(x, z, place) > w2 || !accept([x, z, x, z])) continue;
      if (++n >= stopAt) return n;
    }
    return n;
  }

  if ('building' in target || 'buildingTag' in target || 'buildingCategory' in target || 'home' in target) {
    for (const b of state.buildings) {
      if (b.stage !== 'built' || b.id === exclude) continue;
      const def = content.buildingById.get(b.def);
      if (!def) continue;
      if ('building' in target && b.def !== target.building && b.trade !== target.building) continue;
      if ('buildingTag' in target && !hasTag(b, target.buildingTag)) continue;
      if ('buildingCategory' in target && def.category !== target.buildingCategory) continue;
      if ('home' in target && !(isHomeDef(def) && householdIn(state, b.id))) continue;
      const r = buildingRect(b, def);
      if (rectGap2(r, place) > w2 || !accept(r)) continue;
      if (++n >= stopAt) return n;
    }
    return n;
  }

  if ('tree' in target) {
    const mature = target.tree === 'mature';
    const m = state.map;
    for (let z = area[1]; z <= area[3]; z++) {
      for (let x = area[0]; x <= area[2]; x++) {
        const v = m.tree[z * MAP_SIZE + x]!;
        if (!v || (mature && treeStage(v) < 3)) continue;
        if (tileGap2(x, z, place) > w2 || !accept([x, z, x, z])) continue;
        if (++n >= stopAt) return n;
      }
    }
    // Ornamental trees are decor; they always count as grown.
    return n + countNear(state, { tag: 'tree' }, place, within, stopAt - n, 0, also);
  }

  // Tile layers: water and roads.
  const m = state.map;
  const want = 'road' in target ? target.road : null;
  for (let z = area[1]; z <= area[3]; z++) {
    for (let x = area[0]; x <= area[2]; x++) {
      const i = z * MAP_SIZE + x;
      if ('water' in target) {
        if (!m.water[i]) continue;
      } else {
        const r = m.road[i]!;
        if (!r || (want === 'path' && r !== 1) || (want === 'lane' && r !== 2)) continue;
      }
      if (tileGap2(x, z, place) > w2 || !accept([x, z, x, z])) continue;
      if (++n >= stopAt) return n;
    }
  }
  return n;
}

// --- Counters -----------------------------------------------------------------------------------

export function countOf(state: WorldState, what: string, ref?: string): number {
  switch (what) {
    case 'residents':
      return state.residents.length;
    case 'households':
      return state.households.length;
    case 'patternsDiscovered':
      return state.hearth.discovered.length;
    case 'pattern': {
      let n = 0;
      for (const s of state.hearth.sites) if (s.pattern === ref) n++;
      return n;
    }
    case 'wishesGranted':
      return state.stats.wishesGranted;
    case 'goodProduced': {
      const i = ref === undefined ? undefined : content.goodIndex.get(ref);
      return i === undefined ? 0 : (state.economy.everProduced[i] ?? 0);
    }
    case 'seasonsInSurplus':
      return state.economy.seasonsInSurplus;
    case 'builtTogether':
      return state.stats.builtTogether;
    case 'togetherSites': {
      let n = 0;
      for (const s of state.hearth.sites) if (s.seats.length >= 2) n++;
      return n;
    }
    case 'foodDays':
      return foodDays(state);
    case 'tierResidents': {
      let n = 0;
      for (const r of state.residents) if (r.tier === ref) n++;
      return n;
    }
    case 'requestsFulfilled':
      // Gaps are the requests the town writes itself, and a closed one counts where a
      // fulfilled request did (19-evenings.md, Gaps: Together goals, Odette's arc, the guide).
      return state.village.requestsFulfilled + state.gaps.closedCount;
    case 'goodsAtMarket':
      return goodsAtMarket(state);
    case 'innovations': {
      let n = 0;
      for (const i of state.innovations) if (i.unlockedTick >= 0) n++;
      return n;
    }
    // Story goals and shared goals.
    case 'buildings':
      return builtCount(state, ref, false);
    case 'byWater':
      return builtCount(state, ref, true);
    case 'innovation':
      for (const i of state.innovations) if (i.id === ref) return i.unlockedTick >= 0 ? 1 : 0;
      return 0;
    case 'rank':
      return Math.max(0, RANKS.indexOf(state.charter.rank));
    case 'plansApproved':
      return state.village.plansApproved;
    case 'weddings':
      return state.village.weddings;
    case 'renown':
      return state.renown.level;
    case 'festivalStars':
      return state.seasons.bestStars;
    case 'fieldGuide':
      return state.nature.guide.length;
    case 'sighted':
      return state.nature.guide.some((e) => e.species === ref) ? 1 : 0;
    case 'raidsHeld':
      return state.seasons.raidsHeld;
    case 'warmWinters':
      return state.seasons.warmWinters;
    case 'businesses':
      return businessCount(state, ref);
    case 'businessTrades':
      return businessTradeCount(state, ref);
    case 'foodFlavors':
      return foodFlavorCount(state, ref);
    case 'importFreeWinters':
      return state.seasons.importFreeWinters ?? 0;
    // The gaps pass keeps these (systems/gaps).
    case 'gapsClosed':
      return state.gaps.closedCount;
    case 'gapsClosedEachSeat':
      // The pair's two seats: the one that has closed fewer.
      return Math.min(state.gaps.closedBySeat[0] ?? 0, state.gaps.closedBySeat[1] ?? 0);
    case 'eveningsOut':
      return state.evenings.outRun;
    case 'eveningsHalfOut':
      return state.evenings.outFair ?? 0;
    case 'eveningsAllOut':
      return state.evenings.allOut;
    case 'seatedSeasons':
      return state.evenings.seatedSeasons;
    // Each owner's count (supplies R3A, masters R3B, the Town Book and callings R3C).
    case 'lampSeasons':
      return lampSeasons(state);
    case 'masters':
      return mastersCount(state, ref);
    case 'mastersMade':
      return mastersMade(state);
    case 'townBookPages':
      return pagesFound(state, ref);
    case 'pagesTogether':
      return pagesTogether(state);
    case 'callings':
      return callingsCount(state, ref);
    // The County Show's measures.
    case 'foodProduced':
      return foodProduced(state, ref);
    case 'decor':
      return decorCount(state, ref);
    // The Town's: the Watch's members (Reformed's count) and contracts kept (Contract Kept).
    case 'watchMembers':
      return state.watch.members.length;
    case 'agreementsKept':
      return agreementsKept(state);
    case 'showPoints': {
      const last = state.show.results[state.show.results.length - 1];
      let n = 0;
      if (last) for (const c of last.classes) n += c.rosette;
      return n;
    }
    default:
      return 0;
  }
}

/** Units of Food ever produced; `ref` 'raw' or 'made' keeps those. */
function foodProduced(state: WorldState, ref: string | undefined): number {
  const ever = state.economy.everProduced;
  let n = 0;
  for (let i = 0; i < content.goods.length; i++) {
    const g = content.goods[i]!;
    if (!isFood(i)) continue;
    if ((ref === 'raw' && !g.raw) || (ref === 'made' && g.raw)) continue;
    n += ever[i] ?? 0;
  }
  return n;
}

/** Decor standing, not linear runs or unkept festival pieces; `ref` a tag or def id keeps those. */
function decorCount(state: WorldState, ref: string | undefined): number {
  let n = 0;
  for (const d of state.decor) {
    if (d.festival && !d.festival.kept) continue;
    const def = content.decorById.get(d.def);
    if (!def || def.linear) continue;
    if (ref !== undefined && d.def !== ref && !def.tags.includes(ref)) continue;
    n++;
  }
  return n;
}

/** Built buildings whose def id or one of whose tags is `ref`; with `byWater`, only those within 3 tiles of open water. */
function builtCount(state: WorldState, ref: string | undefined, byWater: boolean): number {
  if (!ref) return 0;
  let n = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    const def = content.buildingById.get(b.def);
    // A business answers to its trade id too (hasTag).
    if (!def || !hasTag(b, ref)) continue;
    if (byWater && !waterWithin(state, buildingRect(b, def), 3)) continue;
    n++;
  }
  return n;
}

/** Open water (river, lake or sea) on a tile within n tiles of the rect, corners rounded. */
export function waterWithin(state: WorldState, rect: Rect, n: number): boolean {
  const r = expandRect(rect, n);
  for (let z = r[1]; z <= r[3]; z++) {
    for (let x = r[0]; x <= r[2]; x++) {
      if (state.map.water[z * MAP_SIZE + x] && within(tileGap2(x, z, rect), n)) return true;
    }
  }
  return false;
}

/** Whole days of food in town stores and outlets at one unit per resident per day. */
export function foodDays(state: WorldState): number {
  let food = 0;
  for (const b of state.buildings) {
    if (!b.rt) continue;
    for (let g = 0; g < content.goods.length; g++) {
      if (isFood(g)) food += (b.rt.store[g] ?? 0) + (b.rt.output[g] ?? 0);
    }
  }
  return Math.floor(food / Math.max(1, state.residents.length));
}

/** Distinct goods in stock at outlets (buildings tagged 'outlet'). */
export function goodsAtMarket(state: WorldState): number {
  const seen = new Array<boolean>(content.goods.length).fill(false);
  for (const b of state.buildings) {
    if (!b.rt || !content.buildingById.get(b.def)?.tags?.includes('outlet')) continue;
    for (let g = 0; g < seen.length; g++) if ((b.rt.store[g] ?? 0) > 0) seen[g] = true;
  }
  let n = 0;
  for (const s of seen) if (s) n++;
  return n;
}

// --- Charm and stock ----------------------------------------------------------------------------

const CHARM_LAYER: readonly [CharmCategory, keyof MapLayers][] = [
  ['nature', 'charmNature'],
  ['comfort', 'charmComfort'],
  ['light', 'charmLight'],
  ['view', 'charmView'],
  ['noise', 'charmNoise'],
];

/** Average of a charm layer over a place grown by `radius` tiles. */
export function charmAt(
  state: WorldState,
  place: Rect,
  layer: CharmCategory | undefined,
  radius: number,
): number {
  let name: keyof MapLayers = 'charm';
  for (const [c, l] of CHARM_LAYER) if (c === layer) name = l;
  const data = state.map[name];
  const r = expandRect(place, radius);
  let sum = 0;
  let n = 0;
  for (let z = r[1]; z <= r[3]; z++) {
    for (let x = r[0]; x <= r[2]; x++) {
      sum += data[z * MAP_SIZE + x]!;
      n++;
    }
  }
  return n > 0 ? sum / n : 0;
}

function stockAt(state: WorldState, good: number, at: PlaceRef | undefined, bind: Binding): number {
  if (at === undefined) return townStock(state)[good] ?? 0;
  const id = placeBuildingId(at, bind);
  const rt = id ? findById(state.buildings, id)?.rt : undefined;
  return rt ? (rt.store[good] ?? 0) + (rt.output[good] ?? 0) : 0;
}

// --- Residents ----------------------------------------------------------------------------------

function residentMatches(
  state: WorldState,
  q: {
    species?: string[];
    traits?: string[];
    noHome?: boolean;
    hasJob?: boolean;
    needBelow?: [need: string, value: number];
  },
  bind: Binding,
): boolean {
  const r = bind.residentId ? findById(state.residents, bind.residentId) : undefined;
  if (!r) return false;
  if (q.species && !q.species.includes(r.species)) return false;
  if (q.traits && !q.traits.some((t) => r.traits.includes(t))) return false;
  if (q.noHome !== undefined) {
    const h = findById(state.households, r.householdId);
    const homeless = !h || !h.homeId || !findById(state.buildings, h.homeId);
    if (homeless !== q.noHome) return false;
  }
  if (q.hasJob !== undefined && (r.jobId !== 0) !== q.hasJob) return false;
  if (q.needBelow) {
    const i = (NEED_IDS as readonly string[]).indexOf(q.needBelow[0]);
    if (i < 0 || (r.needs[i] ?? 0) >= q.needBelow[1]) return false;
  }
  return true;
}
