// Woodcutters and foresters (docs/spec/13-ledger.md, I1 buildings). A woodcutter fells mature
// trees within its range, thinning the thickest stands first so lone trees and grove edges (the
// charming ones) last longest. A forester plants saplings within its range, next to existing
// trees where it can, so woods regrow as groves rather than as polka dots.
import type { BuildingDef } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, Rect, Rng, TickCtx, WorldState } from '../../contracts';
import { TREE_MATURE, treeSpecies, treeStage, treeValue } from '../../map/layers';
import { greenOak } from '../../rules/duets';
import { canPlantTree } from '../../rules/tree';
import { footprintSize } from '../../rules/footprint';
import { worldIndex } from '../../state/worldIndex';
import { atLevel } from '../../state/zones';
import { markCharmDirty } from '../hearth/charm/dirty';
import { doorTile } from '../movement/api';
import { seasonTerm } from '../hand/api';
import { felledDeed, plantedDeed } from '../wilds/deeds';
import { tileDistance } from '../logistics/stores';
import { winterMark } from '../carrier/api';
import { firewoodADay, woodpile } from '../seasons/stores';
import { townStock } from '../../view/hamlet';
import { content } from '@qoti/content';

export const FORESTRY_RANGE = 8;
/**
 * True while a Lodge's woods hold fewer trees of any age than its site rule asks (the town grew
 * into them: lots, fields, sites). Its crew then plants rather than fells, so the woods come back
 * instead of holding at what the town left (hazel's Village Lodge stood at 7 young trees of 12).
 * Its woods are the ground it plants and fells at its level. Counted within the site rule's eight
 * tiles alone, a grown Lodge whose saplings landed past them planted for ever, with ten to seventy
 * grown trees in reach (five of the six bench towns had one by day 90).
 */
export function woodsThin(state: WorldState, b: Building, def: BuildingDef): boolean {
  const rule = def.placement?.find((r) => r.kind === 'woods');
  if (!rule || rule.kind !== 'woods') return false;
  // The axes hang up for a season in the hedges: planting is all a lodge does, as in a thin wood.
  if (seasonTerm(state, 'axes-hung-up')) return true;
  const [x0, z0, x1, z1] = reachRect(b, def, atLevel(b, 'reach', rule.within));
  const tree = state.map.tree;
  let n = 0;
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) if (tree[z * MAP_SIZE + x] && ++n >= rule.trees) return false;
  return true;
}

/** Candidate tiles a forester considers per sapling. */
const PLANT_TRIES = 24;

/** The footprint rect grown by `range`, clamped to the map. */
export function reachRect(b: Building, def: BuildingDef, range: number): Rect {
  const [w, d] = footprintSize(def, b.rot);
  return [
    Math.max(0, b.x - range),
    Math.max(0, b.z - range),
    Math.min(MAP_SIZE - 1, b.x + w - 1 + range),
    Math.min(MAP_SIZE - 1, b.z + d - 1 + range),
  ];
}

function isMature(v: number): boolean {
  return v !== 0 && treeStage(v) >= TREE_MATURE;
}

/** Trees (any stage) on the 8 tiles around a tile. */
function treeNeighbors(tree: Uint8Array, x: number, z: number): number {
  let n = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE) continue;
      if (tree[nz * MAP_SIZE + nx]) n++;
    }
  }
  return n;
}

export function countMatureTrees(state: WorldState, b: Building, def: BuildingDef, range: number): number {
  const [x0, z0, x1, z1] = reachRect(b, def, range);
  const tree = state.map.tree;
  let n = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (isMature(tree[z * MAP_SIZE + x]!)) n++;
  // The oak on the green is nobody's timber.
  const kept = greenOak(state);
  const [kx, kz] = [kept % MAP_SIZE, Math.floor(kept / MAP_SIZE)];
  if (kept >= 0 && kx >= x0 && kx <= x1 && kz >= z0 && kz <= z1 && isMature(tree[kept]!)) n--;
  return n;
}

/**
 * The mature tree to fell next: the one with the most trees around it, then the nearest to the
 * door, then the lowest tile index; never the oak on the green. -1 when none is in range.
 */
export function treeToFell(state: WorldState, b: Building, def: BuildingDef, range: number): number {
  const [x0, z0, x1, z1] = reachRect(b, def, range);
  const tree = state.map.tree;
  const door = doorTile(b, def);
  const kept = greenOak(state);
  let best = -1;
  let bestScore = -Infinity;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const i = z * MAP_SIZE + x;
      if (!isMature(tree[i]!) || i === kept) continue;
      const score = treeNeighbors(tree, x, z) * 64 - tileDistance(door, i);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
  }
  return best;
}

function treeChanged(state: WorldState, ctx: TickCtx, i: number): void {
  const x = i % MAP_SIZE;
  const z = (i - x) / MAP_SIZE;
  const rect: Rect = [x, z, x, z];
  ctx.events.push({ e: 'tiles.changed', rect, layers: ['tree'] });
  ctx.dirty.mark('tree', rect);
  markCharmDirty(state, rect);
}

export function fellTree(state: WorldState, ctx: TickCtx, i: number): void {
  felledDeed(state, i);
  state.map.tree[i] = 0;
  treeChanged(state, ctx, i);
}

/**
 * Plants one sapling within range: of PLANT_TRIES random plantable tiles, the one with the most
 * neighboring trees (up to 4, so groves stay walkable), away from roads and doors. Species follow
 * the neighbors. False when no tile would do.
 */
export function plantSapling(
  state: WorldState,
  ctx: TickCtx,
  b: Building,
  def: BuildingDef,
  range: number,
  rng: Rng,
): boolean {
  const [x0, z0, x1, z1] = reachRect(b, def, range);
  const reader = worldIndex(state).reader;
  const m = state.map;
  let best = -1;
  let bestScore = -Infinity;
  for (let k = 0; k < PLANT_TRIES; k++) {
    const x = rng.range(x0, x1);
    const z = rng.range(z0, z1);
    if (!plantable(state, reader, x, z)) continue;
    const n = treeNeighbors(m.tree, x, z);
    const score = Math.min(n, 4) * 4 - Math.max(0, n - 4) * 2 + rng.int(3);
    if (score > bestScore) {
      bestScore = score;
      best = z * MAP_SIZE + x;
    }
  }
  if (best < 0) return false;
  setSapling(state, ctx, best, rng);
  return true;
}

/**
 * Plants back a thin wood (woodsThin): as plantSapling, and where its random tiles all miss, on one of
 * the few left in range. False only when there is no ground at all.
 */
export function plantBack(
  state: WorldState,
  ctx: TickCtx,
  b: Building,
  def: BuildingDef,
  range: number,
  rng: Rng,
): boolean {
  if (plantSapling(state, ctx, b, def, range, rng)) return true;
  const left = groundToPlant(state, b, def, range, Infinity);
  if (left.length === 0) return false;
  setSapling(state, ctx, left[rng.int(left.length)]!, rng);
  return true;
}

/** The first `most` tiles within range a sapling may stand on, in tile order. */
export function groundToPlant(
  state: WorldState,
  b: Building,
  def: BuildingDef,
  range: number,
  most: number,
): number[] {
  const [x0, z0, x1, z1] = reachRect(b, def, range);
  const reader = worldIndex(state).reader;
  const out: number[] = [];
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      if (!plantable(state, reader, x, z)) continue;
      out.push(z * MAP_SIZE + x);
      if (out.length >= most) return out;
    }
  return out;
}

/**
 * True while a Lodge has work for its hands: a grown tree to fell from a wood that is not thin, or a
 * thin wood with ground to plant it back on. A thin wood with none is left standing: felled to the last
 * tree it would never come back, whatever ground the town gave it later.
 */
export function lodgeHasWork(state: WorldState, b: Building, def: BuildingDef, range: number): boolean {
  if (woodsThin(state, b, def)) return groundToPlant(state, b, def, range, 1).length > 0;
  return countMatureTrees(state, b, def, range) > 0;
}

/** Ground a sapling may stand on: plantable, no field, and a tile clear of roads and buildings. */
function plantable(
  state: WorldState,
  reader: ReturnType<typeof worldIndex>['reader'],
  x: number,
  z: number,
): boolean {
  if (!canPlantTree(reader, x, z).ok || state.map.fieldOwner[z * MAP_SIZE + x]) return false;
  return !nearRoadOrBuilding(state, x, z);
}

function setSapling(state: WorldState, ctx: TickCtx, i: number, rng: Rng): void {
  state.map.tree[i] = treeValue(speciesFor(state, i, rng), 0);
  plantedDeed(state, i);
  treeChanged(state, ctx, i);
}

/** Saplings stay a tile clear of roads and buildings, so frontage and doors stay open. */
function nearRoadOrBuilding(state: WorldState, x: number, z: number): boolean {
  const { road, occupant } = state.map;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE) continue;
      const i = nz * MAP_SIZE + nx;
      if (road[i] || occupant[i]) return true;
    }
  }
  return false;
}

/** The most common species among the neighbors, else a random one. */
function speciesFor(state: WorldState, i: number, rng: Rng): number {
  const x = i % MAP_SIZE;
  const z = (i - x) / MAP_SIZE;
  const counts = new Array<number>(MAX_SPECIES + 1).fill(0);
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE) continue;
      const v = state.map.tree[nz * MAP_SIZE + nx]!;
      if (v) counts[treeSpecies(v)] = (counts[treeSpecies(v)] ?? 0) + 1;
    }
  }
  let best = 0;
  for (let s = 1; s < counts.length; s++) if (counts[s]! > counts[best]!) best = s;
  if (best > 0 && counts[best]! > 0) return best;
  return WILD[rng.int(WILD.length)]!;
}

/**
 * The species the lodge plants where no neighbor suggests one: the tree table's wild species
 * (every one but those only ever planted, the poplar), in species order.
 */
const WILD: readonly number[] = content.trees
  .filter((t) => t.habitat !== 'planted')
  .map((t) => t.species)
  .sort((a, b) => a - b);
const MAX_SPECIES = Math.max(...content.trees.map((t) => t.species));

/** Timber a felled tree gives, and firewood when the lodge is cutting fuel. */
export const TIMBER_PER_TREE = 4;
export const FIREWOOD_PER_TREE = 6;

/** Units of firewood the town should hold: the season plan's Fuel mark, else the carrier's reserve. */
export function fuelTarget(state: WorldState): number {
  const days = winterMark(state, 1) ?? state.carrier.families[1]?.reserve ?? 0;
  return days * Math.max(1, firewoodADay(state));
}

/** Timber is short when the town holds less than the open sites still need plus 20 (as the job rule reads it). */
function timberShort(state: WorldState): boolean {
  const g = content.goodIndex.get('timber');
  if (g === undefined) return false;
  let need = 0;
  for (const b of state.buildings) need += b.rt?.construction?.needs[g] ?? 0;
  return townStock(state)[g]! < need + 20;
}

/**
 * What a lodge's next felled tree gives: firewood while the town's woodpile is under the Fuel
 * target, else timber. When timber is short too, the lodge makes whichever it made less of today
 * (fuel first on a tie), so neither starves.
 */
export function lodgeYield(state: WorldState, b: Building): [good: string, qty: number] {
  const timber: [string, number] = ['timber', TIMBER_PER_TREE];
  const fuel: [string, number] = ['firewood', FIREWOOD_PER_TREE];
  if (woodpile(state) >= fuelTarget(state)) return timber;
  if (!timberShort(state)) return fuel;
  const rt = b.rt;
  const tg = content.goodIndex.get('timber') ?? -1;
  const fg = content.goodIndex.get('firewood') ?? -1;
  if (!rt || tg < 0 || fg < 0) return fuel;
  return (rt.producedToday[fg] ?? 0) <= (rt.producedToday[tg] ?? 0) ? fuel : timber;
}
