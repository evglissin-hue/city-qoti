// What a valley's lean adds to the generated map (docs/build/cycle-p12-one-valley.md, P12H):
// old wood at the edges of the woods (Works, Garden), extra stone and clay near the start (Works), a lake with a wildflower shore and old trees round it
// (Garden), an old shrine on high ground with a spring below it (Shrine). Everything here draws from
// the lean's own stream ('lean'), in this fixed order, after every draw worldgen makes, and only for a
// valley with a lean: a valley with none never reaches this file. Nothing here touches the start area,
// the valley road or the tiles beside it.
import { content, type LeanWorldgen } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import type { LeanId, MapLayers, Rect, Rng } from '../contracts';
import { rngFromSeed } from '../rng/streams';
import { Deposit, Flags, Terrain, TREE_MATURE, TREE_SPECIES, treeValue, Water } from './layers';

const S = MAP_SIZE;
/** The mountain border worldgen keeps (worldgen's BORDER). */
const BORDER = 6;

/** Where a lean's landmark piece stands, a tile, and the decor id it is. */
export interface Landmark {
  decor: string;
  x: number;
  z: number;
}

/** Extra stone and clay land within this many tiles of the start area (worldgen's DEPOSIT_REACH). */
export const LEAN_DEPOSIT_REACH = 40;
/** Draws the Works lean's extra deposits may take before it settles for what it has. */
export const DEPOSIT_TRIES = 40000;
/** Lake, shrine and spring keep this many tiles clear of the start area. */
export const LEAN_START_CLEAR = 6;
/** And this many of the valley road. */
export const LEAN_ROAD_CLEAR = 3;
/** The lake keeps this much land between it and the river (it is a lake, not a bay). */
export const LAKE_RIVER_GAP = 3;
/** The landmark stands within this many tiles of the start area's middle where it can. */
export const LANDMARK_REACH = 64;
/** The shrine's ground, lowest first: high ground if there is any in reach. */
export const SHRINE_HEIGHTS: readonly number[] = [6, 5, 4, 3];
/** The glade it stands in, in tiles from the shrine: a grown tree hides what is less than three behind it. */
export const GLADE = 3;
/** Its spring lies within this many tiles of the shrine, on low ground (a pond is dug at level 1 or less). */
export const SPRING_REACH = 20;

export function applyLean(
  map: MapLayers,
  seed: string,
  lean: LeanId,
  dials: LeanWorldgen,
  dist: Uint16Array,
  start: Rect,
): Landmark | null {
  const rng = rngFromSeed(seed, 'lean');
  const clear = clearance(map, start);
  if (dials.oldWood) oldWood(map, rng, dials.oldWood, dist, clear);
  if (dials.deposits && dials.deposits > 1) extraDeposits(map, rng, dials.deposits, dist, start);
  const decor = content.leanById.get(lean)?.landmark?.decor;
  let landmark: Landmark | null = null;
  if (dials.lake) {
    // On the town's side of the river, so the walk to it needs no bridge.
    const side = reachable(map, start);
    const lake = dig(
      map,
      rng,
      dials.lake,
      lakeSeed(map, rng, dist, clear, start, side),
      dist,
      clear,
      LAKE_RIVER_GAP,
    );
    shore(map, rng, lake);
    const spot = lake.length ? besideWater(map, lake, clear, start, reachable(map, start)) : -1;
    if (decor && spot >= 0) landmark = { decor, x: spot % S, z: (spot - (spot % S)) / S };
  }
  if (dials.shrineSpring) {
    const site = shrineSite(map, rng, dist, clear, start);
    if (site) {
      dig(map, rng, dials.shrineSpring, site.spring, dist, clear, 1);
      settle(map, site.shrine);
      if (decor) landmark = { decor, x: site.shrine % S, z: (site.shrine - (site.shrine % S)) / S };
    }
  }
  return landmark;
}

/** 1 on tiles nothing new may touch: the start area and the road, with their margins. */
function clearance(map: MapLayers, start: Rect): Uint8Array {
  const out = new Uint8Array(S * S);
  const [x0, z0, x1, z1] = start;
  for (let z = Math.max(0, z0 - LEAN_START_CLEAR); z <= Math.min(S - 1, z1 + LEAN_START_CLEAR); z++)
    for (let x = Math.max(0, x0 - LEAN_START_CLEAR); x <= Math.min(S - 1, x1 + LEAN_START_CLEAR); x++)
      out[z * S + x] = 1;
  const R = LEAN_ROAD_CLEAR;
  for (let i = 0; i < S * S; i++) {
    if (!map.road[i] && !(map.flags[i]! & Flags.valleyGate)) continue;
    const x = i % S;
    const z = (i - x) / S;
    for (let dz = -R; dz <= R; dz++)
      for (let dx = -R; dx <= R; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nz >= 0 && nx < S && nz < S) out[nz * S + nx] = 1;
      }
  }
  return out;
}

/**
 * 1 on every dry tile a walker can reach from the middle of the start area: no water, and no step of
 * two levels or more (movement/astar.ts treats one as a cliff). The landmarks stand on these, so the
 * day visitors can always walk to them.
 */
function reachable(map: MapLayers, start: Rect): Uint8Array {
  const out = new Uint8Array(S * S);
  const [x0, z0, x1, z1] = start;
  const from = ((z0 + z1) >> 1) * S + ((x0 + x1) >> 1);
  const queue = [from];
  out[from] = 1;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]!;
    const x = i % S;
    for (const n of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) {
      if (n < 0 || n >= S * S || out[n] || map.water[n]) continue;
      if (Math.abs(map.height[n]! - map.height[i]!) >= 2) continue;
      out[n] = 1;
      queue.push(n);
    }
  }
  return out;
}

const inside = (x: number, z: number, margin = BORDER): boolean =>
  x >= margin && z >= margin && x < S - margin && z < S - margin;

/** Works, Garden: open grass within 2 tiles of a wood (as it stood) is wooded at `share`, mature. */
function oldWood(map: MapLayers, rng: Rng, share: number, dist: Uint16Array, clear: Uint8Array): void {
  const { tree, terrain, height } = map;
  const wooded = tree.slice();
  for (let z = BORDER + 2; z < S - BORDER - 2; z++)
    for (let x = BORDER + 2; x < S - BORDER - 2; x++) {
      const i = z * S + x;
      if (tree[i] || clear[i] || map.road[i] || map.flags[i]! & Flags.startArea) continue;
      if (terrain[i] !== Terrain.grass || dist[i]! < 6 || height[i]! > 11) continue;
      let edge = false;
      for (let dz = -2; dz <= 2 && !edge; dz++)
        for (let dx = -2; dx <= 2 && !edge; dx++) if (wooded[i + dz * S + dx]) edge = true;
      if (!edge || !rng.chance(share)) continue;
      const h = height[i]!;
      const species =
        h <= 3
          ? TREE_SPECIES.oak
          : h <= 8
            ? rng.chance(0.5)
              ? TREE_SPECIES.oak
              : TREE_SPECIES.pine
            : TREE_SPECIES.pine;
      tree[i] = treeValue(species, TREE_MATURE);
      terrain[i] = Terrain.forestFloor;
    }
}

/** Works: stone and clay until each is `factor` times what the valley had, in clusters, near the start first. */
function extraDeposits(map: MapLayers, rng: Rng, factor: number, dist: Uint16Array, start: Rect): void {
  const { deposit, terrain, height, water, road, flags } = map;
  let stone = 0;
  let clay = 0;
  for (let i = 0; i < S * S; i++) {
    if (deposit[i] === Deposit.stone) stone++;
    else if (deposit[i] === Deposit.clay) clay++;
  }
  const want = [Math.round(stone * (factor - 1)), Math.round(clay * (factor - 1))];
  const [x0, z0, x1, z1] = start;
  const R = LEAN_DEPOSIT_REACH;
  const bx0 = Math.max(BORDER + 1, x0 - R);
  const bz0 = Math.max(BORDER + 1, z0 - R);
  const bx1 = Math.min(S - BORDER - 2, x1 + R);
  const bz1 = Math.min(S - BORDER - 2, z1 + R);
  const open = (i: number): boolean =>
    !water[i] && !road[i] && !deposit[i] && !(flags[i]! & Flags.startArea) && terrain[i] !== Terrain.mountain;
  const suits = (k: number, i: number): boolean =>
    k === 0 ? terrain[i] === Terrain.rock || height[i]! >= 5 : terrain[i] === Terrain.sand || dist[i]! <= 3;
  for (let k = 0; k < 2; k++) {
    const kind = k === 0 ? Deposit.stone : Deposit.clay;
    let added = 0;
    for (let tries = 0; tries < DEPOSIT_TRIES && added < want[k]!; tries++) {
      // The first half of the draws near the start, the rest anywhere in the valley.
      const near = tries < DEPOSIT_TRIES / 2;
      const x = near ? bx0 + rng.int(bx1 - bx0 + 1) : BORDER + 1 + rng.int(S - 2 * BORDER - 3);
      const z = near ? bz0 + rng.int(bz1 - bz0 + 1) : BORDER + 1 + rng.int(S - 2 * BORDER - 3);
      const c = z * S + x;
      if (!open(c) || !suits(k, c)) continue;
      // A small cluster round it: radius 1 or 2, on the ground that suits the kind.
      const r = 1 + rng.int(2);
      for (let dz = -r; dz <= r && added < want[k]!; dz++)
        for (let dx = -r; dx <= r && added < want[k]!; dx++) {
          if (dx * dx + dz * dz > r * r + 1) continue;
          const i = c + dz * S + dx;
          if (!open(i) || !suits(k, i)) continue;
          deposit[i] = kind;
          added++;
        }
    }
  }
}

/** Garden: the middle of the lake, on low ground near the start where it can be. */
function lakeSeed(
  map: MapLayers,
  rng: Rng,
  dist: Uint16Array,
  clear: Uint8Array,
  start: Rect,
  side: Uint8Array,
): number {
  const near: number[] = [];
  const far: number[] = [];
  const [x0, z0, x1, z1] = start;
  const cx = (x0 + x1) >> 1;
  const cz = (z0 + z1) >> 1;
  // Low ground all round the middle, so the lake has room to be round; less room if none has more.
  for (const r of [2, 1, 0]) {
    for (let z = BORDER + 6; z < S - BORDER - 6; z += 2)
      for (let x = BORDER + 6; x < S - BORDER - 6; x += 2) {
        const i = z * S + x;
        if (!side[i] || !diggable(map, i, clear) || dist[i]! < LAKE_RIVER_GAP + 2 || dist[i]! > 60) continue;
        let room = true;
        for (let dz = -r; dz <= r && room; dz++)
          for (let dx = -r; dx <= r && room; dx++) if (!diggable(map, i + dz * S + dx, clear)) room = false;
        if (!room) continue;
        (Math.abs(x - cx) + Math.abs(z - cz) <= LANDMARK_REACH ? near : far).push(i);
      }
    const list = near.length ? near : far;
    if (list.length) return list[rng.int(list.length)]!;
  }
  return -1;
}

/** Low, open land a pond may lie on (as a dug pond: level 1 or less). */
function diggable(map: MapLayers, i: number, clear: Uint8Array): boolean {
  if (i < 0 || i >= S * S || clear[i] || map.water[i] || map.road[i]) return false;
  const t = map.terrain[i];
  if (t === Terrain.rock || t === Terrain.mountain || t === Terrain.water) return false;
  return map.height[i]! <= 1 && map.deposit[i] === Deposit.none;
}

/**
 * Pond water grown from `from` over diggable land, about `tiles` of it, roundish: each step takes the
 * frontier tile nearest the middle, give or take a draw. Keeps `gap` tiles of land from the river.
 */
function dig(
  map: MapLayers,
  rng: Rng,
  tiles: number,
  from: number,
  dist: Uint16Array,
  clear: Uint8Array,
  gap: number,
): number[] {
  if (from < 0) return [];
  const fx = from % S;
  const fz = (from - fx) / S;
  const taken = new Set<number>();
  const frontier: number[] = [from];
  const out: number[] = [];
  const ok = (i: number): boolean => {
    const x = i % S;
    return inside(x, (i - x) / S, BORDER + 2) && diggable(map, i, clear) && dist[i]! > gap;
  };
  taken.add(from);
  while (out.length < tiles && frontier.length) {
    let best = 0;
    let bestScore = Infinity;
    for (let k = 0; k < frontier.length; k++) {
      const i = frontier[k]!;
      const dx = (i % S) - fx;
      const dz = Math.floor(i / S) - fz;
      const score = dx * dx + dz * dz + rng.uniform(0, 5);
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
    }
    const i = frontier.splice(best, 1)[0]!;
    if (!ok(i)) continue;
    out.push(i);
    const x = i % S;
    for (const n of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) {
      if (n < 0 || n >= S * S || taken.has(n)) continue;
      taken.add(n);
      frontier.push(n);
    }
  }
  for (const i of out) {
    map.water[i] = Water.pond;
    map.terrain[i] = Terrain.water;
    map.height[i] = 0;
    map.tree[i] = 0;
  }
  return out;
}

/** Garden: a wildflower meadow round the lake, and old trees a little back from it. */
function shore(map: MapLayers, rng: Rng, lake: readonly number[]): void {
  if (!lake.length) return;
  const near = ringDistance(map, lake, 6);
  const willows = content.trees.filter((t) => t.habitat === 'waterside').map((t) => t.species);
  for (let i = 0; i < S * S; i++) {
    const d = near[i]!;
    if (d === 0 || d > 6 || map.road[i] || map.flags[i]! & Flags.startArea) continue;
    const t = map.terrain[i];
    if (d <= 3 && (t === Terrain.grass || t === Terrain.forestFloor)) {
      map.terrain[i] = Terrain.meadow;
      if (d <= 1) map.tree[i] = 0;
    }
    if (d >= 3 && !map.tree[i] && map.terrain[i] !== Terrain.rock && rng.chance(0.18)) {
      const species =
        d <= 4 && willows.length
          ? willows[rng.int(willows.length)]!
          : rng.chance(0.5)
            ? TREE_SPECIES.oak
            : TREE_SPECIES.birch;
      map.tree[i] = treeValue(species, TREE_MATURE);
    }
  }
}

/** Tiles from the nearest of `from` (Chebyshev), up to `reach`; 0 on them and beyond the reach. */
function ringDistance(map: MapLayers, from: readonly number[], reach: number): Uint8Array {
  const out = new Uint8Array(S * S);
  const set = new Set(from);
  for (const i of from) {
    const x = i % S;
    const z = (i - x) / S;
    for (let dz = -reach; dz <= reach; dz++)
      for (let dx = -reach; dx <= reach; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
        const n = nz * S + nx;
        if (set.has(n) || map.water[n]) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        if (!out[n] || d < out[n]!) out[n] = d;
      }
  }
  return out;
}

/** Garden: the summerhouse's tile: dry level ground beside the lake, nearest the start. */
function besideWater(
  map: MapLayers,
  lake: readonly number[],
  clear: Uint8Array,
  start: Rect,
  walk: Uint8Array,
): number {
  const near = ringDistance(map, lake, 4);
  const [x0, z0, x1, z1] = start;
  const cx = (x0 + x1) >> 1;
  const cz = (z0 + z1) >> 1;
  // Two tiles back from the water on a 3 x 3 of dry ground if there is one; else further back, or
  // on any dry tile a walker reaches.
  for (const [ring, roomy] of [
    [2, true],
    [3, true],
    [2, false],
    [3, false],
    [4, false],
  ] as const) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < S * S; i++) {
      if (near[i] !== ring || !walk[i]) continue;
      const x = i % S;
      const z = (i - x) / S;
      if (!inside(x, z, BORDER + 2) || clear[i]) continue;
      if (roomy ? !standable(map, i, clear) : map.terrain[i] === Terrain.rock) continue;
      const d = Math.abs(x - cx) + Math.abs(z - cz);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      settle(map, best);
      return best;
    }
  }
  return -1;
}

/** A 3 x 3 of dry land around `i`, off the road, out of the start area, within a level of it. */
function standable(map: MapLayers, i: number, clear: Uint8Array): boolean {
  const h = map.height[i]!;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const n = i + dz * S + dx;
      if (clear[n] || map.water[n] || map.road[n]) return false;
      const t = map.terrain[n];
      if (t === Terrain.rock || t === Terrain.mountain || t === Terrain.water) return false;
      if (Math.abs(map.height[n]! - h) > 1) return false;
    }
  return true;
}

/**
 * Clears the ground round the shrine: of stone beside it, and of trees for a glade about it, wide enough that no tree
 * stands between the shrine and whoever looks for it from the town (its ground stays as it lay: no new cliffs).
 */
function settle(map: MapLayers, i: number): void {
  const R = GLADE;
  for (let dz = -R; dz <= R; dz++)
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dz * dz > R * R + 1) continue;
      const n = i + dz * S + dx;
      map.tree[n] = 0;
      if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) map.deposit[n] = Deposit.none;
      if (map.terrain[n] === Terrain.forestFloor) map.terrain[n] = Terrain.grass;
    }
}

/**
 * Shrine: a tile on the highest ground there is near the start, with low ground for a spring within
 * SPRING_REACH. Tries each height of SHRINE_HEIGHTS in turn, then any standable tile at all.
 */
function shrineSite(
  map: MapLayers,
  rng: Rng,
  dist: Uint16Array,
  clear: Uint8Array,
  start: Rect,
): { shrine: number; spring: number } | null {
  const [x0, z0, x1, z1] = start;
  const cx = (x0 + x1) >> 1;
  const cz = (z0 + z1) >> 1;
  const walk = reachable(map, start);
  const springNear = (i: number): number => {
    const x = i % S;
    const z = (i - x) / S;
    let best = -1;
    let bestD = Infinity;
    for (let dz = -SPRING_REACH; dz <= SPRING_REACH; dz++)
      for (let dx = -SPRING_REACH; dx <= SPRING_REACH; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (!inside(nx, nz, BORDER + 3)) continue;
        const n = nz * S + nx;
        if (!diggable(map, n, clear) || dist[n]! <= 2) continue;
        // Room for a small pond: its neighbors dry and low too.
        if (!diggable(map, n + 1, clear) || !diggable(map, n + S, clear) || !diggable(map, n + S + 1, clear))
          continue;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
    return best;
  };
  for (const minH of [...SHRINE_HEIGHTS, 0]) {
    const found: { shrine: number; spring: number }[] = [];
    for (let z = BORDER + 3; z < S - BORDER - 3; z += 2)
      for (let x = BORDER + 3; x < S - BORDER - 3; x += 2) {
        const i = z * S + x;
        const h = map.height[i]!;
        if (h < minH || h > 10 || Math.abs(x - cx) + Math.abs(z - cz) > LANDMARK_REACH) continue;
        if (!walk[i] || !standable(map, i, clear)) continue;
        // On the rise: nothing higher right beside it.
        let top = true;
        for (const n of [i - 2, i + 2, i - 2 * S, i + 2 * S]) if (map.height[n]! > h) top = false;
        if (!top && minH > 0) continue;
        const spring = springNear(i);
        if (spring >= 0) found.push({ shrine: i, spring });
      }
    if (found.length) return found[rng.int(found.length)]!;
  }
  return null;
}
