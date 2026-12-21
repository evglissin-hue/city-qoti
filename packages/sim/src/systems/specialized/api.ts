// Specialized buildings' reach and capacity (docs/spec/13-ledger.md, Land and specialized buildings;
// docs/build/r1-wave-notes.md, Cross-track APIs). Signatures fixed by R1.0, insides by R1B.
// R1C's ghost ring and Businesses book, R1A's granary draw and the growth pass read these.
//
// Reach is walking distance along road tiles from the building's door front, with a short hop
// (Manhattan HOP tiles) from a road tile to a door or lot that does not stand on one.
import { masterRoom } from '../masters/api';
import { callingRoom } from '../callings/api';
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, EntityId, WorldState } from '../../contracts';
import { entranceTiles, footprintTiles } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { atLevel, hasTag } from '../../state/zones';
import { doorTile } from '../movement/api';
import { steamRoom } from '../steam/api';

const S = MAP_SIZE;
/** A door or lot may sit this many tiles (Manhattan) off the nearest road tile and still count. */
const HOP = 3;
/** Reach when a specialized building's def names none but it enables a trade or stores goods. */
const DEFAULT_REACH = 24;

/**
 * A building's reach, walked once: steps along roads (-1 where none) over the box of tiles it could
 * reach, and the road tiles of that box as they were, so a new building elsewhere (which bumps the
 * network version) does not make it walk again unless the roads in its box changed.
 */
interface ReachGrid {
  version: number;
  /** The door front tile the walk starts from. */
  door: number;
  def: string;
  x: number;
  z: number;
  rot: number;
  x0: number;
  z0: number;
  w: number;
  h: number;
  dist: Int16Array;
  roads: Uint8Array;
  map: Map<number, number> | null;
  /** The reach it was walked for (a level climbed or slid walks it again). */
  reach: number;
}

const cache = new WeakMap<WorldState, Map<EntityId, ReachGrid>>();

/** Its reach in tiles at its level (`levels.reach`, the Market Stall's 14, 18, 22). */
export function specializedReach(b: Pick<Building, 'def' | 'level'>): number {
  const def = content.buildingById.get(b.def);
  if (!def) return 0;
  if (def.reach) return atLevel(b, 'reach', def.reach);
  return def.specialized && (def.enables?.length || def.stores?.length)
    ? atLevel(b, 'reach', DEFAULT_REACH)
    : 0;
}

/** The farthest a building of this def reaches at any level (bounds for searches around it). */
export function maxReach(def: { reach?: number; levels?: { reach?: number[] } } | undefined): number {
  let r = def?.reach ?? DEFAULT_REACH;
  for (const v of def?.levels?.reach ?? []) r = Math.max(r, v);
  return r;
}

/** True when the box's road tiles are as the grid saw them. */
function sameRoads(state: WorldState, g: ReachGrid): boolean {
  const road = state.map.road;
  for (let z = 0; z < g.h; z++) {
    const row = (g.z0 + z) * S + g.x0;
    const at = z * g.w;
    for (let x = 0; x < g.w; x++) if ((road[row + x]! > 0 ? 1 : 0) !== g.roads[at + x]) return false;
  }
  return true;
}

/**
 * The network version at which the road layer last changed, worked out once per network version
 * (a new building bumps the version but leaves the roads alone): the version itself when the roads
 * differ from the last look, else the earlier one. Every grid looks when it is walked, so a grid
 * walked at the epoch or later saw the roads as they are now and still holds; the result is always
 * what walking again would give.
 */
const epochs = new WeakMap<WorldState, Map<string, { version: number; epoch: number; copy: Uint8Array }>>();

/**
 * True when the layer is as the copy saw it: byte for byte (`flag` false), or tile for tile as
 * "above 0" (`flag` true, a road's kind may change and stay a road). The copy holds the layer's own
 * bytes; where a flagged tile differs but still reads the same, the copy is brought up to date, so
 * the next look runs over equal words. Four tiles at a time when both arrays sit on word boundaries.
 */
function sameLayer(layer: Uint8Array, copy: Uint8Array, flag: boolean): boolean {
  const n = layer.length;
  let i = 0;
  if ((layer.byteOffset & 3) === 0 && (copy.byteOffset & 3) === 0) {
    const words = n >> 2;
    const a = new Uint32Array(layer.buffer, layer.byteOffset, words);
    const b = new Uint32Array(copy.buffer, copy.byteOffset, words);
    for (let w = 0; w < words; w++) {
      if (a[w] === b[w]) continue;
      if (!flag) return false;
      for (let j = w << 2; j < (w << 2) + 4; j++) {
        if (layer[j]! > 0 !== copy[j]! > 0) return false;
        copy[j] = layer[j]!;
      }
    }
    i = words << 2;
  }
  for (; i < n; i++) {
    if (flag ? layer[i]! > 0 !== copy[i]! > 0 : layer[i] !== copy[i]) return false;
  }
  return true;
}

/** The network version at which a layer last changed, as roadEpoch says (`flag`: only "above 0" counts). */
function layerEpoch(state: WorldState, name: string, layer: Uint8Array, flag: boolean): number {
  const v = state.networkVersion;
  let perState = epochs.get(state);
  if (!perState) {
    perState = new Map();
    epochs.set(state, perState);
  }
  const hit = perState.get(name);
  if (hit && hit.version === v) return hit.epoch;
  if (hit) {
    hit.version = v;
    if (!sameLayer(layer, hit.copy, flag)) {
      hit.epoch = v;
      hit.copy.set(layer);
    }
    return hit.epoch;
  }
  perState.set(name, { version: v, epoch: v, copy: layer.slice() });
  return v;
}

function roadEpoch(state: WorldState): number {
  return layerEpoch(state, 'road', state.map.road, true);
}

function heightEpoch(state: WorldState): number {
  return layerEpoch(state, 'height', state.map.height, false);
}

/** The building's reach grid, walked again only when it moved or the roads in its box changed. */
function reachGrid(state: WorldState, b: Building): ReachGrid {
  let perState = cache.get(state);
  if (!perState) {
    perState = new Map();
    cache.set(state, perState);
  }
  const hit = perState.get(b.id);
  const reach = specializedReach(b);
  if (
    hit &&
    hit.def === b.def &&
    hit.x === b.x &&
    hit.z === b.z &&
    hit.rot === b.rot &&
    hit.reach === reach
  ) {
    if (hit.version === state.networkVersion) return hit;
    // No road anywhere changed since it was walked, or none in its own box did.
    if (roadEpoch(state) <= hit.version || sameRoads(state, hit)) {
      hit.version = state.networkVersion;
      return hit;
    }
  }
  // Look at the roads now, so the epoch check above can trust this grid later (see roadEpoch).
  roadEpoch(state);
  const door = doorTile(b);
  const dx0 = door % S;
  const dz0 = Math.floor(door / S);
  const span = reach + HOP;
  const x0 = Math.max(0, dx0 - span);
  const z0 = Math.max(0, dz0 - span);
  const w = Math.min(S, dx0 + span + 1) - x0;
  const h = Math.min(S, dz0 + span + 1) - z0;
  const dist = new Int16Array(w * h).fill(-1);
  const roads = new Uint8Array(w * h);
  const road = state.map.road;
  for (let z = 0; z < h; z++)
    for (let x = 0; x < w; x++) roads[z * w + x] = road[(z0 + z) * S + x0 + x]! > 0 ? 1 : 0;
  if (reach > 0) {
    const buckets: number[][] = [];
    for (let k = 0; k <= reach; k++) buckets.push([]);
    for (let dz = -HOP; dz <= HOP; dz++) {
      for (let dx = -HOP + Math.abs(dz); dx <= HOP - Math.abs(dz); dx++) {
        const x = dx0 + dx - x0;
        const z = dz0 + dz - z0;
        if (x < 0 || z < 0 || x >= w || z >= h) continue;
        const i = z * w + x;
        const gap = Math.abs(dx) + Math.abs(dz);
        if (!roads[i] || gap > reach) continue;
        if (dist[i]! < 0 || gap < dist[i]!) {
          dist[i] = gap;
          buckets[gap]!.push(i);
        }
      }
    }
    for (let d = 0; d < reach; d++) {
      const bucket = buckets[d]!;
      for (let k = 0; k < bucket.length; k++) {
        const i = bucket[k]!;
        if (dist[i] !== d) continue;
        const x = i % w;
        const z = (i - x) / w;
        for (let n = 0; n < 4; n++) {
          const nx = x + (n === 0 ? 1 : n === 1 ? -1 : 0);
          const nz = z + (n === 2 ? 1 : n === 3 ? -1 : 0);
          if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
          const j = nz * w + nx;
          if (!roads[j] || (dist[j]! >= 0 && dist[j]! <= d + 1)) continue;
          dist[j] = d + 1;
          buckets[d + 1]!.push(j);
        }
      }
    }
  }
  const g: ReachGrid = {
    version: state.networkVersion,
    door,
    def: b.def,
    x: b.x,
    z: b.z,
    rot: b.rot,
    x0,
    z0,
    w,
    h,
    dist,
    roads,
    map: null,
    reach,
  };
  perState.set(b.id, g);
  return g;
}

/**
 * Walking distance along road tiles (tile index to steps) from a specialized building's door, for
 * every road tile within its reach (R1C's ring draws these).
 */
export function reachDistances(state: WorldState, b: Building): ReadonlyMap<number, number> {
  const g = reachGrid(state, b);
  if (!g.map) {
    g.map = new Map();
    for (let i = 0; i < g.dist.length; i++) {
      if (g.dist[i]! < 0) continue;
      const x = i % g.w;
      g.map.set((g.z0 + (i - x) / g.w) * S + g.x0 + x, g.dist[i]!);
    }
  }
  return g.map;
}

/**
 * The road tiles (tile index to steps along roads) a specialized building of this kind would reach
 * standing at x, z: the same walk the sim does (from the door front, with the short hop to the first
 * road), for any road reader, so the client can draw the ghost's reach before anything is built.
 * Empty for a def with no reach. Not cached: call it when the building or the roads change.
 */
export function reachRoadTiles(
  road: (x: number, z: number) => boolean,
  at: { def: string; x: number; z: number; rot: number },
): Map<number, number> {
  const out = new Map<number, number>();
  const def = content.buildingById.get(at.def);
  const reach = def
    ? (def.reach ?? (def.specialized && (def.enables?.length || def.stores?.length) ? DEFAULT_REACH : 0))
    : 0;
  if (!def || reach <= 0) return out;
  const { front } = entranceTiles(def, at.x, at.z, at.rot as 0 | 1 | 2 | 3);
  const [fx, fz] = front;
  for (let dz = -HOP; dz <= HOP; dz++) {
    for (let dx = -HOP + Math.abs(dz); dx <= HOP - Math.abs(dz); dx++) {
      const x = fx + dx;
      const z = fz + dz;
      if (x < 0 || z < 0 || x >= S || z >= S || !road(x, z)) continue;
      const gap = Math.abs(dx) + Math.abs(dz);
      if (gap > reach) continue;
      const i = z * S + x;
      const old = out.get(i);
      if (old === undefined || gap < old) out.set(i, gap);
    }
  }
  // Breadth-first by steps, so the first time a tile is reached is its shortest.
  for (let d = 0; d <= reach; d++) {
    const frontier = [...out].filter(([, v]) => v === d).map(([k]) => k);
    if (d === reach) break;
    for (const i of frontier) {
      const x = i % S;
      const z = (i - x) / S;
      for (const [nx, nz] of [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1],
      ] as const) {
        if (nx < 0 || nz < 0 || nx >= S || nz >= S || !road(nx, nz)) continue;
        const j = nz * S + nx;
        if (!out.has(j)) out.set(j, d + 1);
      }
    }
  }
  return out;
}

/**
 * withinReach for many tiles against one building: its reach grid found once (the growth pass asks a
 * windmill about every baker near it).
 */
export function reachTest(state: WorldState, specialized: Building): (tile: number) => boolean {
  const reach = specializedReach(specialized);
  if (reach <= 0) return () => false;
  const g = reachGrid(state, specialized);
  const gx = g.door % S;
  const gz = Math.floor(g.door / S);
  return (tile) => {
    if (tile < 0 || tile >= S * S) return false;
    const tx = tile % S;
    const tz = Math.floor(tile / S);
    if (Math.abs(gx - tx) + Math.abs(gz - tz) > reach + 2 * HOP) return false;
    for (let dz = -HOP; dz <= HOP; dz++) {
      for (let dx = -HOP + Math.abs(dz); dx <= HOP - Math.abs(dz); dx++) {
        const x = tx + dx - g.x0;
        const z = tz + dz - g.z0;
        if (x < 0 || z < 0 || x >= g.w || z >= g.h) continue;
        const d = g.dist[z * g.w + x]!;
        if (d >= 0 && d + Math.abs(dx) + Math.abs(dz) <= reach) return true;
      }
    }
    return false;
  };
}

/** True when a tile (index) lies within the specialized building's walking reach of its door. */
export function withinReach(state: WorldState, specialized: Building, tile: number): boolean {
  const reach = specializedReach(specialized);
  if (reach <= 0 || tile < 0 || tile >= S * S) return false;
  const g = reachGrid(state, specialized);
  // Walking along roads is never shorter than the Manhattan gap from the door, give or take a hop.
  const tx = tile % S;
  const tz = Math.floor(tile / S);
  if (Math.abs((g.door % S) - tx) + Math.abs(Math.floor(g.door / S) - tz) > reach + 2 * HOP) return false;
  for (let dz = -HOP; dz <= HOP; dz++) {
    for (let dx = -HOP + Math.abs(dz); dx <= HOP - Math.abs(dz); dx++) {
      const x = tx + dx - g.x0;
      const z = tz + dz - g.z0;
      if (x < 0 || z < 0 || x >= g.w || z >= g.h) continue;
      const d = g.dist[z * g.w + x]!;
      if (d >= 0 && d + Math.abs(dx) + Math.abs(dz) <= reach) return true;
    }
  }
  return false;
}

/** The buildings that answer to any of the tags (a pool `servedIdsFrom` can walk, in town order). */
export function taggedBuildings(state: WorldState, tags: readonly string[]): Building[] {
  const out: Building[] = [];
  for (const b of state.buildings) {
    let tagged = false;
    for (let i = 0; i < tags.length && !tagged; i++) tagged = hasTag(b, tags[i]!);
    if (tagged) out.push(b);
  }
  return out;
}

/** The door tiles of a pool, in its order (for `servedIdsFrom`, when the pool is walked many times). */
export function doorsOf(pool: readonly Building[]): Int32Array {
  const doors = new Int32Array(pool.length);
  for (let i = 0; i < pool.length; i++) doors[i] = doorTile(pool[i]!);
  return doors;
}

/**
 * servedIds over a pool the caller holds (`taggedBuildings` of its `enables`): the levels pass
 * builds the pool once for its night and walks it for every building it serves.
 */
export function servedIdsFrom(
  state: WorldState,
  specialized: Building,
  pool: readonly Building[],
  doors?: ArrayLike<number>,
): EntityId[] {
  // The reach grid is found once for the whole walk (not once per building).
  const inReach = reachTest(state, specialized);
  const ids: EntityId[] = [];
  for (let i = 0; i < pool.length; i++) {
    const b = pool[i]!;
    if (b.id !== specialized.id && inReach(doors ? doors[i]! : doorTile(b))) ids.push(b.id);
  }
  return ids.sort((a, b) => a - b);
}

/** Ids (ascending) of the businesses of the trades it enables whose door is in its reach. */
export function servedIds(state: WorldState, specialized: Building): EntityId[] {
  const def = content.buildingById.get(specialized.def);
  if (!def?.enables?.length) return [];
  return servedIdsFrom(state, specialized, taggedBuildings(state, def.enables));
}

/** Businesses of the trades it enables standing in its reach, built and going up alike. */
export function served(state: WorldState, specialized: Building): number {
  return servedIds(state, specialized).length;
}

/**
 * True when the business has a place under the capacity: it is in reach and among the first
 * `capacityOf` served (by id), or, for a business not in the town yet, there is a place left.
 */
export function hasRoomFor(state: WorldState, specialized: Building, businessId: EntityId): boolean {
  const ids = servedIds(state, specialized);
  const cap = capacityOf(state, specialized);
  if (!findById(state.buildings, businessId)) return ids.length < cap;
  const at = ids.indexOf(businessId);
  return at >= 0 && at < cap;
}

/** Tiles (Chebyshev) from the footprint where the ground around a windmill is measured. */
const GROUND_NEAR = 2;
const GROUND_FAR = 6;

const raised = new WeakMap<WorldState, Map<EntityId, { key: string; version: number; levels: number }>>();

/** levelsAbove, kept until the building moves or the ground changes (heightEpoch). */
function levelsAboveCached(state: WorldState, b: Building): number {
  let perState = raised.get(state);
  if (!perState) {
    perState = new Map();
    raised.set(state, perState);
  }
  const key = `${b.def}:${b.x}:${b.z}:${b.rot}`;
  const hit = perState.get(b.id);
  if (hit && hit.key === key && (hit.version === state.networkVersion || heightEpoch(state) <= hit.version)) {
    hit.version = state.networkVersion;
    return hit.levels;
  }
  heightEpoch(state);
  const levels = levelsAbove(state, b);
  perState.set(b.id, { key, version: state.networkVersion, levels });
  return levels;
}

/** Levels the footprint's lowest tile stands above the floor of the average ground 2 to 6 tiles around it. */
function levelsAbove(state: WorldState, b: Building): number {
  const def = content.buildingById.get(b.def);
  if (!def) return 0;
  const tiles = footprintTiles(def, b.x, b.z, b.rot as 0 | 1 | 2 | 3);
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  let low = Infinity;
  for (const [x, z] of tiles) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
    low = Math.min(low, state.map.height[z * S + x]!);
  }
  let sum = 0;
  let n = 0;
  for (let z = z0 - GROUND_FAR; z <= z1 + GROUND_FAR; z++) {
    for (let x = x0 - GROUND_FAR; x <= x1 + GROUND_FAR; x++) {
      if (x < 0 || z < 0 || x >= S || z >= S) continue;
      const cheb = Math.max(x0 - x, x - x1, z0 - z, z - z1);
      if (cheb < GROUND_NEAR) continue;
      sum += state.map.height[z * S + x]!;
      n++;
    }
  }
  return n === 0 ? 0 : low - Math.floor(sum / n);
}

/**
 * How many it may serve: the def's capacity; the Windmill's raised capacity when it stands the
 * given number of levels above the ground around it; R3H, one more for each level it has climbed
 * (`levels.capacity`); a frozen river takes one carpenter from the Sawmill (its wheel is stopped)
 * unless a steam mill drives it; a steam mill that ran yesterday gives the mill it drives its room.
 */
export function capacityOf(state: WorldState, specialized: Building): number {
  const def = content.buildingById.get(specialized.def);
  if (!def) return 0;
  // A level's room for one more (the Windmill's bakers), on top of a raised mill's too.
  const base = def.capacity ?? 0;
  const more = atLevel(specialized, 'capacity', base) - base;
  let cap = base;
  if (def.raisedCapacity && levelsAboveCached(state, specialized) >= def.raisedCapacity[0]) {
    cap = Math.max(cap, def.raisedCapacity[1]);
  }
  cap += more;
  // A steam mill that ran yesterday drives it: room for more hands, and a sawmill it drives keeps
  // its whole count through the freeze (the engine turns the saw the frozen wheel cannot).
  const steam = steamRoom(state, specialized);
  if (def.id === 'sawmill' && state.weather.river.frozen && steam === 0) cap -= 1;
  // A master miller's room for one more baker, Mill Town's room by each mill.
  cap += masterRoom(state, specialized) + callingRoom(state, specialized);
  cap += steam;
  return Math.max(0, cap);
}
