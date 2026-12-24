// Where people cut across the grass, as the ground draws it (layers/roads.ts `qTrailPaint`). The sim wears a
// tile a little with every step (`wear`), and a lawn everybody crosses is worn all over: joining each worn
// tile to every worn neighbor drew a net on it. A way is only drawn where one is plainly more used than the
// ground on either side; whatever is trodden without being a way is thin grass and bare patches.
//
// A byte a tile: the high nibble how worn it is, the low one which ways leave it to the east, the south, the
// south east and the south west (a way is told once, by the tile it leaves).
import { MAP_SIZE, Terrain } from '@qoti/sim';

const N = MAP_SIZE;

export const Trail = { E: 1, S: 2, SE: 4, SW: 8 } as const;
const WAYS = [
  [Trail.E, 1, 0],
  [Trail.S, 0, 1],
  [Trail.SE, 1, 1],
  [Trail.SW, -1, 1],
] as const;

/** Wear at which the grass begins to show it, and the wear past that at which it is bare. */
const FROM = 24;
const SPAN = 150;
/** How much more than the ground beside it a way is used. */
const PLAINLY = 1.2;
/** A corner is cut only where nobody goes round it. */
const ROUND = 0.6;

interface Reads {
  wear?: ArrayLike<number>;
  road: ArrayLike<number>;
  water: ArrayLike<number>;
  occupant: ArrayLike<number>;
  terrain: ArrayLike<number>;
}

/** How worn open ground is, 0 to 1; nothing where there is a road, a field, a house or water. */
export function wornAt(L: Reads, x: number, z: number): number {
  if (x < 0 || z < 0 || x >= N || z >= N) return 0;
  const i = z * N + x;
  if (L.road[i] || L.water[i] || L.occupant[i] || L.terrain[i] === Terrain.field) return 0;
  return Math.min(1, Math.max(0, ((L.wear?.[i] ?? 0) - FROM) / SPAN));
}

const roadAt = (L: Reads, x: number, z: number): boolean =>
  x >= 0 && z >= 0 && x < N && z < N && !!L.road[z * N + x];

/** Whether people plainly go from (x, z) to its neighbor (x + dx, z + dz), which may be a road. */
export function isWay(L: Reads, x: number, z: number, dx: number, dz: number): boolean {
  const [bx, bz] = [x + dx, z + dz];
  const [a, b] = [wornAt(L, x, z), wornAt(L, bx, bz)];
  const [ra, rb] = [roadAt(L, x, z), roadAt(L, bx, bz)];
  // Onto a road a way goes as worn as it is; two roads are no trail's business.
  const used = ra ? b : rb ? a : Math.min(a, b);
  if (used <= 0 || (ra && rb)) return false;
  const beside = (sx: number, sz: number): number => {
    const [p, q] = [wornAt(L, x + sx, z + sz), wornAt(L, bx + sx, bz + sz)];
    return ra ? q : rb ? p : (p + q) / 2;
  };
  if (dx && dz)
    return (
      !ra &&
      !rb &&
      !roadAt(L, x + dx, z) &&
      !roadAt(L, x, z + dz) &&
      Math.max(wornAt(L, x + dx, z), wornAt(L, x, z + dz)) < used * ROUND
    );
  return used > PLAINLY * Math.max(beside(dz, dx), beside(-dz, -dx));
}

/** A tile's byte in the ground's data texture. */
export function trailByte(L: Reads, x: number, z: number): number {
  let ways = 0;
  for (const [bit, dx, dz] of WAYS) if (isWay(L, x, z, dx, dz)) ways |= bit;
  return (Math.round(wornAt(L, x, z) * 15) << 4) | ways;
}
