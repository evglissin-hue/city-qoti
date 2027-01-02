// Where the surveyor would put it. He walks ahead with a lump of chalk: a site for a building, a stretch beside a
// road for a brush, the way from a door to the road, a path down to the water. Pure reads of the valley as the
// client has it, by the rules the tools themselves go by, so nothing is chalked out that the tool would refuse.
// The card on the table lights what comes out of here on the ground (ui/firstDays/coach.ts).
import { signal, type Signal } from '@preact/signals';
import { content, type BuildingDef } from '@qoti/content';
import {
  canPlaceBuilding,
  canPlaceDecor,
  canPlantTree,
  Deposit,
  entranceTiles,
  FIELD_GOOD_FERTILITY,
  footprintSize,
  MAP_SIZE,
  onFoundingPath,
  POND_FERTILITY,
  POND_MAX_HEIGHT,
  Road,
  Terrain,
  TILE_FP,
  Water,
  type BuildingView,
  type LayerName,
  type Rot4,
} from '@qoti/sim';
import { cutsOff } from '../../input/standing';
import type { Mirror } from '../../state/mirror';

const S = MAP_SIZE;

export type Tile = [number, number];

/**
 * What is chalked out: the tiles to light, the point on the ground to look at, and the tile the pin goes in: the far
 * end of a way, the middle of anything else.
 */
export interface Chalk {
  tiles: Tile[];
  /** Tiles, fractional. */
  look: Tile;
  pin: Tile;
}

const isRiver = (w: number) => w === Water.river || w === Water.riverDeep;
const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < S && z < S;
const tileOf = (i: number): Tile => [i % S, Math.floor(i / S)];

function chalk(tiles: Tile[]): Chalk {
  let x = 0;
  let z = 0;
  for (const t of tiles) {
    x += t[0];
    z += t[1];
  }
  const n = Math.max(1, tiles.length);
  const look: Tile = [x / n + 0.5, z / n + 0.5];
  return { tiles, look, pin: [Math.floor(look[0]), Math.floor(look[1])] };
}

/** A way, whose pin stands at its far end. */
function way(tiles: Tile[]): Chalk {
  const at = chalk(tiles);
  return tiles.length > 0 ? { ...at, pin: tiles[tiles.length - 1]! } : at;
}

/** Every tile of a box. */
function box(x: number, z: number, w: number, d: number): Tile[] {
  const out: Tile[] = [];
  for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) out.push([x + dx, z + dz]);
  return out;
}

/** The middle of the ground the valley was founded on: the town hall's own doorstep, near enough. */
export function townMiddle(m: Mirror): Tile {
  const [x0, z0, x1, z1] = m.meta.startArea;
  return [Math.floor((x0 + x1) / 2), Math.floor((z0 + z1) / 2)];
}

// --- The ways ----------------------------------------------------------------------------------------------

/** What it costs a new road to cross a tile: open ground little, a tree a good deal (it would come down). */
const OPEN = 2;
const WOODED = 9;
const STEP_UP = 2;

/** How to get from anywhere to the roads that lead to the valley gate, over ground a road could be laid on. */
export interface Ways {
  /** 1 for a road tile joined to the gate. */
  road: Uint8Array;
  /** The cost of a new road from here to the nearest of them, 0 on one, or -1 where none can be laid. */
  cost: Int32Array;
  /** How many tiles of footpath a new one from here would end up as, with the path it would carry on from. */
  length: Int32Array;
}

/** What the chalk goes by. The rest of the map (its charm, its wear, its footfall) moves all day long. */
const GROUND: readonly LayerName[] = [
  'height',
  'terrain',
  'water',
  'road',
  'tree',
  'occupant',
  'zone',
  'lot',
  'fieldOwner',
];

const grounds = new WeakMap<Mirror, Signal<number>>();

/**
 * Bumps when the ground changes in a way that could move a mark: a road, a roof, a zone, a tree, a piece of decor.
 * Read in a render, it draws again when that happens.
 */
export function groundRev(m: Mirror): number {
  let rev = grounds.get(m);
  if (!rev) {
    const own = signal(0);
    grounds.set(m, (rev = own));
    m.onChange((c) => {
      if (c.full || c.buildings || c.decor || GROUND.some((l) => c.rects.has(l))) own.value++;
    });
  }
  return rev.value;
}

const litter = new WeakMap<Mirror, { rev: number; on: Uint8Array }>();

/** The tiles with a piece of decor on them (1), or with one a road may run past (2). */
function decorOn(m: Mirror): Uint8Array {
  const rev = groundRev(m);
  const kept = litter.get(m);
  if (kept?.rev === rev) return kept.on;
  const on = new Uint8Array(S * S);
  for (const d of m.decor.values()) {
    const i = Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);
    if (on[i] !== 1) on[i] = content.decorById.get(d.def)?.onRoad ? 2 : 1;
  }
  litter.set(m, { rev, on });
  return on;
}

const waysOf = new WeakMap<Mirror, { rev: number; ways: Ways }>();

/** The ways, worked out once for each change of the ground. */
export function townWays(m: Mirror): Ways {
  const rev = groundRev(m);
  const kept = waysOf.get(m);
  if (kept?.rev === rev) return kept.ways;
  const ways = findWays(m);
  waysOf.set(m, { rev, ways });
  return ways;
}

function findWays(m: Mirror): Ways {
  const decor = decorOn(m);
  // Whether a road could be laid over a tile (a bridge is another day's work).
  const roadable = (i: number) => !m.layers.water[i] && !m.layers.occupant[i] && decor[i] !== 1;
  const { road: roads, height, tree } = m.layers;
  const road = new Uint8Array(S * S);
  const cost = new Int32Array(S * S).fill(-1);
  const length = ownPaths(m);
  const [gx, gz] = m.meta.valleyGate;
  // The roads joined to the gate, from the gate inward.
  const joined: number[] = [];
  const add = (i: number) => {
    if (road[i] || !roads[i]) return;
    road[i] = 1;
    cost[i] = 0;
    joined.push(i);
  };
  add(gz * S + gx);
  for (let k = 0; k < joined.length; k++) for (const j of around(joined[k]!)) add(j);
  // Then outward over open ground, cheapest first (a bucket for each cost: they are small whole numbers).
  const buckets: number[][] = [joined.slice()];
  for (let c = 0; c < buckets.length; c++) {
    const bucket = buckets[c];
    if (!bucket) continue;
    for (const i of bucket) {
      if (cost[i] !== c) continue;
      for (const j of around(i)) {
        if (roads[j] ? road[j] : !roadable(j)) continue;
        const up = Math.abs(height[j]! - height[i]!);
        if (up >= 2) continue;
        const to = c + (tree[j] ? WOODED : OPEN) + up * STEP_UP;
        if (cost[j]! >= 0 && cost[j]! <= to) continue;
        cost[j] = to;
        length[j] = length[i]! + 1;
        (buckets[to] ??= []).push(j);
      }
    }
  }
  return { road, cost, length };
}

/** For each tile of footpath the players laid, how many there are in that stretch of it; 0 anywhere else. */
function ownPaths(m: Mirror): Int32Array {
  const { road } = m.layers;
  const out = new Int32Array(S * S);
  const mine = (i: number) => road[i] === Road.path && !onFoundingPath(m, i % S, Math.floor(i / S));
  const seen = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (seen[i] || !mine(i)) continue;
    const stretch = [i];
    seen[i] = 1;
    for (let k = 0; k < stretch.length; k++)
      for (const j of around(stretch[k]!))
        if (!seen[j] && mine(j)) {
          seen[j] = 1;
          stretch.push(j);
        }
    for (const j of stretch) out[j] = stretch.length;
  }
  return out;
}

/** The four tiles beside one, those on the map. */
function around(i: number): number[] {
  const x = i % S;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < S - 1) out.push(i + 1);
  if (i >= S) out.push(i - S);
  if (i < S * (S - 1)) out.push(i + S);
  return out;
}

/**
 * The tiles a new road from here to the roads would take, from the town's end to this one, the road it starts from
 * left out; empty on a road already, null where none can be laid. It keeps straight on wherever that is as short.
 */
export function wayBack(m: Mirror, from: Tile): Tile[] | null {
  const { cost } = townWays(m);
  let at = from[1] * S + from[0];
  if (!inside(from[0], from[1]) || cost[at]! < 0) return null;
  const { height, tree } = m.layers;
  const out: Tile[] = [];
  let step = 0;
  while (cost[at]! > 0) {
    out.push(tileOf(at));
    // The next tile is any that this one's cost came from; the one straight on, if it is one of them.
    const here = cost[at]! - (tree[at] ? WOODED : OPEN);
    let next = -1;
    for (const j of around(at)) {
      if (cost[j]! < 0) continue;
      const up = Math.abs(height[j]! - height[at]!);
      if (up >= 2 || cost[j]! + up * STEP_UP !== here) continue;
      if (next < 0 || j - at === step) next = j;
    }
    // A road tile of a stretch the gate does not know: nothing leads on from it.
    if (next < 0) return null;
    step = next - at;
    at = next;
  }
  return out.reverse();
}

// --- Sites -------------------------------------------------------------------------------------------------

/** How far from the town a site is looked for, tiles. */
const SITE_REACH = 46;

/** Rings of tiles round one, nearest first. */
function* rings(at: Tile, reach: number): Generator<[number, number, number]> {
  yield [at[0], at[1], 0];
  for (let r = 1; r <= reach; r++) {
    for (let k = -r; k < r; k++) {
      yield [at[0] + k, at[1] - r, r];
      yield [at[0] + r, at[1] + k, r];
      yield [at[0] - k, at[1] + r, r];
      yield [at[0] - r, at[1] - k, r];
    }
  }
}

export interface Site extends Chalk {
  x: number;
  z: number;
  rot: Rot4;
}

/** What has to be about before a building's rules are worth asking, or null for one that goes anywhere. */
function hintOf(m: Mirror, def: BuildingDef): ((x: number, z: number) => boolean) | null {
  const { water, deposit, tree } = m.layers;
  for (const rule of def.placement ?? []) {
    if (rule.kind === 'deposit') {
      const want = Deposit[rule.deposit];
      return (x, z) => deposit[z * S + x] === want;
    }
    if (rule.kind === 'waterEdge' || rule.kind === 'river')
      return (x, z) => around(z * S + x).some((i) => isRiver(water[i]!)) && !water[z * S + x];
    if (rule.kind === 'woods')
      return (x, z) => {
        // (A stand of trees on one side of it at least, before all of them are counted.)
        let n = 0;
        for (let dz = -3; dz <= 4; dz += 2)
          for (let dx = -3; dx <= 4; dx += 2) if (inside(x + dx, z + dz) && tree[(z + dz) * S + x + dx]) n++;
        return n >= 3;
      };
  }
  return null;
}

/**
 * The best site for a building: near the town, its door a short way from a road that leads to the gate, and
 * somewhere the building tool would say yes to. Null with none in reach.
 */
export function siteFor(m: Mirror, def: BuildingDef, near: Tile = townMiddle(m)): Site | null {
  const hint = hintOf(m, def);
  const { cost } = townWays(m);
  let best: Site | null = null;
  let least = Infinity;
  for (const [x, z, r] of rings(near, SITE_REACH)) {
    // Every ring further out costs more than the last: past this one nothing can be better.
    if (r >= least) break;
    if (!inside(x, z) || (hint && !hint(x, z))) continue;
    for (const rot of [0, 1, 2, 3] as Rot4[]) {
      const [w, d] = footprintSize(def, rot);
      // The hint's own tile lies somewhere under the footprint, or beside it.
      const bx = x - ((w - 1) >> 1);
      const bz = z - ((d - 1) >> 1);
      if (!inside(bx, bz) || !inside(bx + w - 1, bz + d - 1)) continue;
      const { front } = entranceTiles(def, bx, bz, rot);
      if (!inside(front[0], front[1])) continue;
      const away = cost[front[1] * S + front[0]]!;
      if (away < 0) continue;
      // The tool holds a building the way it was drawn, where it fits that way round (input/standing.ts).
      const score = r + away / OPEN + (rot === 0 ? 0 : 2);
      if (score >= least) continue;
      if (!canPlaceBuilding(m, def, bx, bz, rot).ok) continue;
      if (cutsOff(m, def, bx, bz, rot)) continue;
      least = score;
      // The pin goes where the pointer holds it, which for an even number of tiles is not the middle.
      best = { ...chalk(box(bx, bz, w, d)), pin: [x, z], x: bx, z: bz, rot };
    }
  }
  return best;
}

// --- Stretches beside a road --------------------------------------------------------------------------------

export interface StretchAsk {
  /** How far back from the road, and how far along it, at most and at least. */
  deep: number;
  long: number;
  least: number;
  /** The soil has to be good, and the better the nearer. */
  soil?: boolean;
  /** On this side of nobody's door: any road will do for a home, a farm has carts. */
  carts?: boolean;
  /** Within the porters' round: nobody builds where no planks are ever brought. */
  served?: boolean;
}

/** How far a storehouse's porters go, where it does not say. */
const ROUND = 24;

/** Whether porters come as far as a tile of road, as the town judges a lot by the road in front of it. */
function portersCome(m: Mirror): (x: number, z: number) => boolean {
  const from: [x: number, z: number, by: number][] = [];
  for (const b of m.buildings.values()) {
    const def = content.buildingById.get(b.def);
    if (b.stage !== 'built' || !def?.tags?.includes('storehouse')) continue;
    const [x, z] = entranceTiles(def, b.x, b.z, b.rot).front;
    from.push([x, z, def.coverage?.find((c) => c.kind === 'logistics')?.radius ?? ROUND]);
  }
  return (x, z) => from.some(([sx, sz, by]) => Math.abs(x - sx) + Math.abs(z - sz) < by);
}

/** Ground that is free: no road, water, building or field on it, nothing zoned there, nobody's flowers. */
function openGround(m: Mirror, i: number): boolean {
  const L = m.layers;
  return (
    !L.road[i] &&
    !L.water[i] &&
    !L.occupant[i] &&
    !L.zone[i] &&
    !L.fieldOwner[i] &&
    !L.lot[i] &&
    !decorOn(m)[i]
  );
}

const clears = new WeakMap<Mirror, { rev: number; on: Uint8Array }>();

/**
 * Ground that no lot is ever cut on, whatever is painted over it (sim systems/zoning/lots.ts has the rules): two
 * tiles straight on from the end of a road, in front of a door that faces the open, and right beside a piece.
 */
function keptClear(m: Mirror): Uint8Array {
  const rev = groundRev(m);
  const kept = clears.get(m);
  if (kept?.rev === rev) return kept.on;
  const on = new Uint8Array(S * S);
  const { road } = m.layers;
  for (let i = 0; i < S * S; i++) {
    if (!road[i]) continue;
    const beside = around(i).filter((j) => road[j]);
    if (beside.length !== 1) continue;
    const step = i - beside[0]!;
    for (let k = 1; k <= 2; k++) {
      const [x, z] = [(i % S) + (Math.abs(step) === 1 ? step * k : 0), Math.floor(i / S)];
      const to = i + step * k;
      if (x >= 0 && x < S && z >= 0 && to >= 0 && to < S * S) on[to] = 1;
    }
  }
  for (const b of m.buildings.values()) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const [x, z] = entranceTiles(def, b.x, b.z, b.rot).front;
    if (inside(x, z) && !road[z * S + x]) on[z * S + x] = 1;
  }
  for (const d of m.decor.values()) {
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    for (const [tx, tz] of box(x - 1, z - 1, 3, 3)) if (inside(tx, tz)) on[tz * S + tx] = 1;
  }
  clears.set(m, { rev, on });
  return on;
}

/**
 * A stretch of open ground beside a road, for a brush: as near the town as there is one, on ground that will take a
 * lot (none of it more than a step above the rest), with few trees to fell (or on the best soil, for a farm). Null
 * where no road has room beside it.
 */
export function stretchFor(m: Mirror, ask: StretchAsk, near: Tile = townMiddle(m)): Chalk | null {
  const { road } = townWays(m);
  const clear = keptClear(m);
  const { height, tree, fertility, road: kind } = m.layers;
  const come = ask.served ? portersCome(m) : () => true;
  let best: Tile[] | null = null;
  let least = Infinity;
  const from = ask.carts ? Road.lane : Road.path;
  for (let i = 0; i < road.length; i++) {
    if (!road[i] || kind[i]! < from) continue;
    const [x, z] = tileOf(i);
    // Along x or along z from here, on either side of the road.
    for (const [ax, az] of [
      [1, 0],
      [0, 1],
    ] as const) {
      for (const side of [1, -1]) {
        const tiles: Tile[] = [];
        let trees = 0;
        let soil = 0;
        let low = 255;
        let high = 0;
        for (let k = 0; k < ask.long; k++) {
          const rx = x + ax * k;
          const rz = z + az * k;
          const r = rz * S + rx;
          if (!inside(rx, rz) || !road[r] || kind[r]! < from || !come(rx, rz)) break;
          const row: Tile[] = [];
          for (let q = 1; q <= ask.deep; q++) {
            const tx = rx + az * q * side;
            const tz = rz + ax * q * side;
            const t = tz * S + tx;
            if (!inside(tx, tz) || !openGround(m, t) || clear[t] || Math.abs(height[t]! - height[r]!) > 1)
              break;
            if (ask.soil && fertility[t]! < FIELD_GOOD_FERTILITY) break;
            low = Math.min(low, height[t]!);
            high = Math.max(high, height[t]!);
            if (high - low > 1) break;
            row.push([tx, tz]);
          }
          if (row.length < ask.deep) break;
          for (const [tx, tz] of row) {
            if (tree[tz * S + tx]) trees++;
            soil += fertility[tz * S + tx]!;
          }
          tiles.push(...row);
          const long = k + 1;
          if (long < ask.least) continue;
          const mx = rx - (ax * k) / 2 + az * side * 2;
          const mz = rz - (az * k) / 2 + ax * side * 2;
          const far = Math.abs(mx - near[0]) + Math.abs(mz - near[1]);
          const score =
            far + (trees / tiles.length) * 12 - long * 1.5 - (ask.soil ? soil / tiles.length / 4 : 0);
          if (score >= least) continue;
          least = score;
          best = tiles.slice();
        }
      }
    }
  }
  return best && chalk(best);
}

// --- Ways to somewhere -------------------------------------------------------------------------------------

/** The way from a building's door to the roads: empty when it has one, null when there is none to be had. */
export function wayFromDoor(m: Mirror, b: Pick<BuildingView, 'def' | 'x' | 'z' | 'rot'>): Chalk | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const tiles = wayBack(m, entranceTiles(def, b.x, b.z, b.rot).front);
  return tiles && way(tiles);
}

/** Whether a tile is within `by` tiles of a river (a square, as everything on the grid is). */
export function byRiver(m: Mirror, x: number, z: number, by: number): boolean {
  for (let dz = -by; dz <= by; dz++)
    for (let dx = -by; dx <= by; dx++)
      if (inside(x + dx, z + dz) && isRiver(m.layers.water[(z + dz) * S + x + dx]!)) return true;
  return false;
}

/** Whether a tile is near a place the first days ask for: the river, or a spot on the map. */
export type Near = (x: number, z: number) => boolean;

export const nearRiver =
  (m: Mirror, by: number): Near =>
  (x, z) =>
    byRiver(m, x, z, by);

export const nearSpot =
  (at: Tile, by: number): Near =>
  (x, z) =>
    Math.abs(x - at[0]) <= by && Math.abs(z - at[1]) <= by;

/** Near a house, as its people measure it when they wish for something (sim conditions/geo.ts, `within`). */
export function nearHouse(b: Pick<BuildingView, 'def' | 'x' | 'z' | 'rot'>, by: number): Near {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
  return (x, z) => {
    const gx = Math.max(0, b.x - x, x - (b.x + w - 1));
    const gz = Math.max(0, b.z - z, z - (b.z + d - 1));
    return gx * gx + gz * gz <= by * by + by;
  };
}

/**
 * The cheapest way from the roads to anywhere near a place: empty when a road is there already. `least` asks for a
 * path of that many tiles, counting what is laid of it: where a lane has got there first, one worth walking all the same.
 */
export function wayTo(m: Mirror, near: Near, least = 0): Chalk | null {
  const { cost, length } = townWays(m);
  let end = -1;
  for (let i = 0; i < cost.length; i++) {
    if (cost[i]! < 0 || length[i]! < least || (end >= 0 && cost[i]! >= cost[end]!)) continue;
    if (near(i % S, Math.floor(i / S))) end = i;
  }
  if (end < 0) return null;
  const tiles = wayBack(m, tileOf(end));
  return tiles && way(tiles);
}

/** A footpath of the town's own, `least` tiles of it, already runs to somewhere near a place. */
export function pathNear(m: Mirror, near: Near, least: number): boolean {
  const { road, length } = townWays(m);
  for (let i = 0; i < road.length; i++)
    if (road[i] && m.layers.road[i] === Road.path && length[i]! >= least && near(i % S, Math.floor(i / S)))
      return true;
  return false;
}

/** The first `paces` of a way worth walking: toward the river, from the town's own doors. */
export function firstPaces(m: Mirror, paces: number): Chalk | null {
  const down = wayTo(m, nearRiver(m, 1));
  if (down && down.tiles.length >= paces) return way(down.tiles.slice(0, paces));
  // The river is at the door, or out of reach: any open ground that is that far off.
  const { cost } = townWays(m);
  const at = townMiddle(m);
  for (const [x, z] of rings(at, SITE_REACH)) {
    if (!inside(x, z) || cost[z * S + x]! < paces * OPEN) continue;
    const tiles = wayBack(m, [x, z]);
    if (tiles && tiles.length >= paces) return way(tiles.slice(0, paces));
  }
  return null;
}

// --- Small things ------------------------------------------------------------------------------------------

/** Whether a piece of decor could stand at the middle of a tile, clear of the roads. */
function pieceFits(m: Mirror, def: string, x: number, z: number): boolean {
  const d = content.decorById.get(def);
  if (!d || !inside(x, z) || m.layers.road[z * S + x]) return false;
  return canPlaceDecor(m, d, x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2, 0).ok;
}

/** The spot for a piece near a place: where it fits, nearest the place, and on the town's side of it. */
export function spotFor(m: Mirror, def: string, at: Tile, near: Near, reach: number): Chalk | null {
  const { cost } = townWays(m);
  let best: Tile | null = null;
  let least = Infinity;
  for (const [x, z, r] of rings(at, reach)) {
    if (r >= least) break;
    if (!inside(x, z) || !near(x, z)) continue;
    const c = cost[z * S + x]!;
    // Beside the way there, not on it.
    const score = r + (c < 0 ? 6 : Math.min(6, c / OPEN / 2));
    if (score >= least || !pieceFits(m, def, x, z)) continue;
    least = score;
    best = [x, z];
  }
  return best && chalk([best]);
}

/** The spot for one tree by somebody's house: nearest their door, out of the way of it and of the path. */
export function treeBy(m: Mirror, door: Tile, near: Near, reach: number): Chalk | null {
  const clear = keptClear(m);
  let second: Tile | null = null;
  for (const [x, z] of rings(door, reach)) {
    if (!inside(x, z) || !near(x, z) || !canPlantTree(m, x, z).ok) continue;
    if (!clear[z * S + x]) return chalk([[x, z]]);
    second ??= [x, z];
  }
  return second && chalk([second]);
}

/** How near the hall a row may begin: past the doors of the founding buildings. */
const ROW_FROM = 5;
const ROW_REACH = 24;

/** `n` spots in a row near the town, `gap` tiles from one to the next, for things that look like one job. */
function rowAbout(m: Mirror, n: number, gap: number, fits: (x: number, z: number) => boolean): Chalk | null {
  const { cost } = townWays(m);
  const open = (x: number, z: number) => inside(x, z) && cost[z * S + x]! > 0 && fits(x, z);
  for (const [x, z, r] of rings(townMiddle(m), ROW_REACH)) {
    if (r < ROW_FROM || !open(x, z)) continue;
    for (const [dx, dz] of [
      [gap, 0],
      [0, gap],
    ] as const) {
      const row: Tile[] = [];
      while (row.length < n && open(x + dx * row.length, z + dz * row.length))
        row.push([x + dx * row.length, z + dz * row.length]);
      if (row.length === n) return chalk(row);
    }
  }
  return null;
}

/** A bed of flowers: a row of plantings side by side. */
export const flowersAbout = (m: Mirror, n: number): Chalk | null =>
  rowAbout(m, n, 1, (x, z) => pieceFits(m, 'flower-bed', x, z));

/** A row of trees with room for their crowns. */
export const treesAbout = (m: Mirror, n: number): Chalk | null =>
  rowAbout(m, n, 2, (x, z) => canPlantTree(m, x, z).ok);

/** Two tiles by two that would take a pond: low, green, open ground a little way from the doors. */
export function pondFor(m: Mirror): Chalk | null {
  const L = m.layers;
  const takes = (x: number, z: number): boolean => {
    if (!inside(x, z)) return false;
    const i = z * S + x;
    if (!openGround(m, i) || L.tree[i] || L.height[i]! > POND_MAX_HEIGHT) return false;
    if (L.fertility[i]! < POND_FERTILITY) return false;
    return L.terrain[i] === Terrain.grass || L.terrain[i] === Terrain.meadow;
  };
  for (const [x, z, r] of rings(townMiddle(m), SITE_REACH)) {
    if (r < 6) continue;
    const tiles = box(x, z, 2, 2);
    // A dry step round it too, so nobody's way is cut.
    if (
      tiles.every(([tx, tz]) => takes(tx, tz)) &&
      box(x - 1, z - 1, 4, 4).every(([tx, tz]) => dry(m, tx, tz))
    )
      return chalk(tiles);
  }
  return null;
}

function dry(m: Mirror, x: number, z: number): boolean {
  return inside(x, z) && !m.layers.water[z * S + x] && !m.layers.occupant[z * S + x];
}
