// P4 (the master's chair): a festival held in a built-up site (a lantern walk down a street, a green
// with a workshop on it) dresses only its open ground. The stage, the centrepiece, the posts, the
// lantern strings and the dancers' rings stand where nothing else stands: no building and no water,
// and for the stage and the centrepiece no road either. Pure reads of the Mirror's tile layers.
import { MAP_SIZE } from '@qoti/sim';

/** The Mirror's tile reads the festival needs (a structural slice, so tests can fake it). */
export interface GroundReads {
  occupant(x: number, z: number): number;
  road(x: number, z: number): number;
  water(x: number, z: number): number;
}

/** Whether a piece may stand on the tile under (x, z): inside the map, no building, no water, and no road unless `roads`. */
export function openTile(m: GroundReads, x: number, z: number, roads = true): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return false;
  if (m.occupant(tx, tz) !== 0 || m.water(tx, tz) !== 0) return false;
  return roads || m.road(tx, tz) === 0;
}

/** Whether a string from a to b passes over no building (sampled every 0.4 tiles, ends included). */
export function lineClear(m: GroundReads, ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.floor(ax + (bx - ax) * t);
    const z = Math.floor(az + (bz - az) * t);
    if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE || m.occupant(x, z) !== 0) return false;
  }
  return true;
}

/**
 * A w x d tile footprint inside `rect` (inclusive tiles) with every tile open and off the roads,
 * the one whose middle is nearest `prefer`; its middle in world tiles, or null when none fits.
 */
export function freeSpot(
  m: GroundReads,
  rect: readonly [number, number, number, number],
  w: number,
  d: number,
  prefer: { x: number; z: number },
): { x: number; z: number } | null {
  const [x0, z0, x1, z1] = rect;
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (let z = z0; z + d - 1 <= z1; z++)
    for (let x = x0; x + w - 1 <= x1; x++) {
      let ok = true;
      for (let dz = 0; dz < d && ok; dz++)
        for (let dx = 0; dx < w && ok; dx++) ok = openTile(m, x + dx + 0.5, z + dz + 0.5, false);
      if (!ok) continue;
      const cx = x + w / 2;
      const cz = z + d / 2;
      const dist = Math.hypot(cx - prefer.x, cz - prefer.z);
      if (dist < bestD) {
        bestD = dist;
        best = { x: cx, z: cz };
      }
    }
  return best;
}

/** The open, off-road tile middle nearest (x, z) inside `rect`, or null. */
export function nearestOpen(
  m: GroundReads,
  x: number,
  z: number,
  rect: readonly [number, number, number, number],
): { x: number; z: number } | null {
  return freeSpot(m, rect, 1, 1, { x, z });
}

/**
 * How far from (cx, cz) the ground stays open in every direction (sampled on rings every quarter
 * tile, 16 directions), at most `max`: the dancers' rings keep inside it.
 */
export function openRadius(m: GroundReads, cx: number, cz: number, max: number): number {
  for (let r = 0.5; r <= max; r += 0.25)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      if (!openTile(m, cx + Math.sin(a) * r, cz + Math.cos(a) * r)) return Math.max(0, r - 0.25);
    }
  return max;
}
