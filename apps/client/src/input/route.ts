// Where a dragged road goes: straight or in an L, bent the way that fits, and round what stands in the way.
import { content } from '@qoti/content';
import { canPaintRoad, entranceTiles, MAX_ROAD_TILES, type RoadKind } from '@qoti/sim';
import type { Mirror } from '../state/mirror';

/**
 * Proposes a road route from a to b: straight when they share a row or column, otherwise an
 * L that runs along the longer leg first. Capped at the sim's 256-tile limit.
 */
export function proposeRoute(
  a: [number, number],
  b: [number, number],
  /** Flips the elbow so the shorter leg goes first. */
  flip = false,
): [number, number][] {
  const tiles: [number, number][] = [];
  const [ax, az] = a;
  const [bx, bz] = b;
  const sx = Math.sign(bx - ax);
  const sz = Math.sign(bz - az);
  const xFirst = Math.abs(bx - ax) >= Math.abs(bz - az) !== flip;
  let x = ax;
  let z = az;
  tiles.push([x, z]);
  const walk = (alongX: boolean) => {
    if (alongX) {
      while (x !== bx && tiles.length < MAX_ROAD_TILES) {
        x += sx;
        tiles.push([x, z]);
      }
    } else {
      while (z !== bz && tiles.length < MAX_ROAD_TILES) {
        z += sz;
        tiles.push([x, z]);
      }
    }
  };
  walk(xFirst);
  walk(!xFirst);
  return tiles;
}

/** A tile that stands on a building stands for its door: a road is laid to the ground before that. */
export function atTheDoor(m: Mirror, tile: [number, number]): [number, number] {
  const b = m.buildings.get(m.occupant(tile[0], tile[1]));
  const def = b && content.buildingById.get(b.def);
  return def ? entranceTiles(def, b.x, b.z, b.rot).front : tile;
}

/** How far to the side of a drag a way round is looked for, tiles. */
const ASIDE = 8;
/** What a tile of it costs, a bend, and a tree to fell; ground that has a road already is half price. */
const PACE = 10;
const BEND = 5;
const TREE = 3;
const EAST_SOUTH_WEST_NORTH = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/**
 * The shortest way from a to b that a road can take round whatever stands between them, with as few bends as that
 * allows: over dry ground only, since a bridge is somebody's decision. Null with none near by, or none that is not
 * more than twice as far, which is another road from the one that was drawn.
 */
export function wayRoundThings(
  m: Mirror,
  kind: RoadKind,
  a: [number, number],
  b: [number, number],
): [number, number][] | null {
  const x0 = Math.max(0, Math.min(a[0], b[0]) - ASIDE);
  const z0 = Math.max(0, Math.min(a[1], b[1]) - ASIDE);
  const w = Math.min(m.size - 1, Math.max(a[0], b[0]) + ASIDE) - x0 + 1;
  const d = Math.min(m.size - 1, Math.max(a[1], b[1]) + ASIDE) - z0 + 1;
  const free = new Int8Array(w * d);
  const clear = (i: number): boolean => {
    if (!free[i]) {
      const x = x0 + (i % w);
      const z = z0 + Math.floor(i / w);
      free[i] = (!m.water(x, z) || m.road(x, z) > 0) && canPaintRoad(m, kind, [[x, z]]).ok ? 1 : -1;
    }
    return free[i] === 1;
  };
  const from = (a[1] - z0) * w + a[0] - x0;
  const to = (b[1] - z0) * w + b[0] - x0;
  if (!clear(from) || !clear(to)) return null;
  // By tile and by the way one came to it, so that a bend can cost something. Cheapest first, a bucket a cost.
  const cost = new Int32Array(w * d * 4).fill(-1);
  const before = new Int32Array(w * d * 4).fill(-1);
  const buckets: number[][] = [[]];
  for (let k = 0; k < 4; k++) {
    cost[from * 4 + k] = 0;
    buckets[0]!.push(from * 4 + k);
  }
  for (let c = 0; c < buckets.length; c++)
    for (const node of buckets[c] ?? []) {
      if (cost[node] !== c) continue;
      const i = node >> 2;
      if (i === to) {
        const out: [number, number][] = [];
        for (let n = node; n >= 0; n = before[n]!)
          out.push([x0 + ((n >> 2) % w), z0 + Math.floor((n >> 2) / w)]);
        const most = 2 * (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) + ASIDE;
        return out.length <= Math.min(most, MAX_ROAD_TILES) ? out.reverse() : null;
      }
      const x = i % w;
      const z = Math.floor(i / w);
      const h = m.height(x0 + x, z0 + z);
      for (let k = 0; k < 4; k++) {
        const nx = x + EAST_SOUTH_WEST_NORTH[k]![0];
        const nz = z + EAST_SOUTH_WEST_NORTH[k]![1];
        if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
        const j = nz * w + nx;
        if (!clear(j) || Math.abs(m.height(x0 + nx, z0 + nz) - h) >= 2) continue;
        const pace = m.road(x0 + nx, z0 + nz) ? PACE / 2 : PACE + (m.tree(x0 + nx, z0 + nz) ? TREE : 0);
        const next = c + pace + (i !== from && k !== (node & 3) ? BEND : 0);
        const at = j * 4 + k;
        if (cost[at]! >= 0 && cost[at]! <= next) continue;
        cost[at] = next;
        before[at] = node;
        (buckets[next] ??= []).push(at);
      }
    }
  return null;
}

/**
 * The road a drag from a to b lays. The run the tool has always proposed, where that can be laid; else bent the other
 * way; else round whatever is in the way. `asked` is for whoever has bent it by hand (F): that one and no other.
 */
export function roadBetween(
  m: Mirror,
  kind: RoadKind,
  a: [number, number],
  b: [number, number],
  flip = false,
  asked = false,
): [number, number][] {
  const run = proposeRoute(a, b, flip);
  if (asked || canPaintRoad(m, kind, run).ok) return run;
  const bent = proposeRoute(a, b, !flip);
  if (canPaintRoad(m, kind, bent).ok) return bent;
  return wayRoundThings(m, kind, a, b) ?? run;
}
