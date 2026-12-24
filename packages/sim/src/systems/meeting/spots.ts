// What a custom does to the ground, once, as it is sealed: the lane made wider takes its tree down.
import { MAP_SIZE } from '../../constants';
import type { TickCtx, WorldState } from '../../contracts';
import { markCharmDirty, markCharmSoon } from '../hearth/charm/dirty';

/** The old tree by the lane comes down (the timber goes to whoever it was that wanted the wood). */
export function fellLaneTree(state: WorldState, ctx: TickCtx, tile: number): void {
  if (state.map.tree[tile] === 0) return;
  state.map.tree[tile] = 0;
  const x = tile % MAP_SIZE;
  const z = (tile - x) / MAP_SIZE;
  ctx.events.push({ e: 'tiles.changed', rect: [x, z, x, z], layers: ['tree'] });
  ctx.dirty.mark('tree', [x, z, x, z]);
  markCharmDirty(state, [x, z, x, z]);
  markCharmSoon(state);
}
