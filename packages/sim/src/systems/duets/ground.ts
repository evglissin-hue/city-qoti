// Somewhere to do it (docs/spec/23-two-at-the-table.md, 8): an act that belongs to no road and no site wants a
// piece of open ground as near as may be to what it is about.
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { WorldState } from '../../contracts';
import { Terrain } from '../../map/layers';

/** How far apart the middles of two things that are waiting on open ground have to be. */
const APART = 5;

/**
 * The middle of the nearest square of clear ground to a tile, for `act`: `r` tiles each way with nothing
 * built, planted, put down, zoned or sown on it, dry and without stones, and nothing else that takes two waiting there. A
 * road is not clear, for people want to get by. Null when there is none within `reach`.
 */
export function clearing(
  state: WorldState,
  act: string,
  tile: number,
  r: number,
  reach: number,
): number | null {
  const { map } = state;
  const x0 = tile % MAP_SIZE;
  const z0 = (tile - x0) / MAP_SIZE;
  const pieces = new Set<number>();
  for (const d of state.decor) {
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    if (Math.abs(x - x0) > reach + r || Math.abs(z - z0) > reach + r) continue;
    pieces.add(z * MAP_SIZE + x);
  }
  const clear = (t: number): boolean =>
    map.occupant[t] === 0 &&
    map.road[t] === 0 &&
    map.water[t] === 0 &&
    map.tree[t] === 0 &&
    map.lot[t] === 0 &&
    map.fieldOwner[t] === 0 &&
    map.terrain[t]! <= Terrain.meadow &&
    !pieces.has(t);
  const taken = state.duets.ready.filter((row) => row[0] !== act).map((row) => row[2]);
  const free = (x: number, z: number): boolean =>
    taken.every(
      (t) => Math.max(Math.abs((t % MAP_SIZE) - x), Math.abs(Math.floor(t / MAP_SIZE) - z)) >= APART,
    );
  const open = (x: number, z: number): boolean => {
    if (x < r || z < r || x >= MAP_SIZE - r || z >= MAP_SIZE - r || !free(x, z)) return false;
    const level = map.height[z * MAP_SIZE + x];
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const t = (z + j) * MAP_SIZE + x + i;
        if (!clear(t) || map.height[t] !== level) return false;
      }
    return true;
  };
  // Where it waits already will do for as long as it is clear, whatever has been pulled down since.
  const now = state.duets.ready.find((row) => row[0] === act)?.[2];
  if (now !== undefined && open(now % MAP_SIZE, Math.floor(now / MAP_SIZE))) return now;
  let best: number | null = null;
  let least = Infinity;
  for (let dz = -reach; dz <= reach; dz++)
    for (let dx = -reach; dx <= reach; dx++) {
      const far = dx * dx + dz * dz;
      if (far >= least || !open(x0 + dx, z0 + dz)) continue;
      least = far;
      best = (z0 + dz) * MAP_SIZE + x0 + dx;
    }
  return best;
}
