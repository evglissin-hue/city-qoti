// What follows a district command (commands/district.ts calls this after it paints, sets a policy or
// removes a district): the caches and views that read a policy from the layer and the rows hear of
// it at once. A market quarter's streets are evening streets, so the carts' routes are planned
// again and charm hears the calm; a garden quarter's Workshops lots are not on offer, so the demand
// bars read again whether land waits.
import type { DistrictPolicyId } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Rect, TickCtx, WorldState } from '../../contracts';
import { refreshDemand } from '../growth';
import { markCharmDirty } from '../hearth/charm/dirty';
import { noteEveningChange } from '../traffic/evening';
import { hasPolicy } from './api';

/**
 * `rect` bounds the tiles the command touched (null when none); `was` is the policy a row held before
 * the command changed or removed it.
 */
export function districtsChanged(
  state: WorldState,
  ctx: TickCtx | null,
  rect: Rect | null,
  was: DistrictPolicyId | null = null,
): void {
  if (was === 'market' || hasPolicy(state, 'market')) {
    noteEveningChange(state);
    markCharmDirty(state, rect);
  }
  if (was === 'garden' || hasPolicy(state, 'garden')) refreshDemand(state, ctx);
}

/** The bounds of a district's painted tiles, or null when it has none. */
export function districtRect(state: WorldState, id: number): Rect | null {
  const layer = state.map.district;
  const size = MAP_SIZE;
  let x0 = size;
  let z0 = size;
  let x1 = -1;
  let z1 = -1;
  for (let i = 0; i < layer.length; i++) {
    if (layer[i] !== id) continue;
    const x = i % size;
    const z = (i - x) / size;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return x1 < 0 ? null : [x0, z0, x1, z1];
}
