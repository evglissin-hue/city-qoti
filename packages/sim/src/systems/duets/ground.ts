// Somewhere to do it (docs/spec/23-two-at-the-table.md, 8): an act that belongs to no road and no site wants a
// piece of open ground as near as may be to what it is about.
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { WorldState } from '../../contracts';

/**
 * The middle of the nearest square of clear ground to a tile: `r` tiles each way with nothing built, planted,
 * put down, zoned or sown on it, and dry. A road is not clear, for people want to get by. Null when there is
 * none within `reach`.
 */
export function clearing(state: WorldState, tile: number, r: number, reach: number): number | null {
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
    !pieces.has(t);
  let best: number | null = null;
  let least = Infinity;
  for (let dz = -reach; dz <= reach; dz++)
    for (let dx = -reach; dx <= reach; dx++) {
      const far = dx * dx + dz * dz;
      if (far >= least) continue;
      const x = x0 + dx;
      const z = z0 + dz;
      if (x < r || z < r || x >= MAP_SIZE - r || z >= MAP_SIZE - r) continue;
      const level = map.height[z * MAP_SIZE + x];
      let open = true;
      for (let j = -r; j <= r && open; j++)
        for (let i = -r; i <= r && open; i++) {
          const t = (z + j) * MAP_SIZE + x + i;
          open = clear(t) && map.height[t] === level;
        }
      if (!open) continue;
      least = far;
      best = z * MAP_SIZE + x;
    }
  return best;
}
