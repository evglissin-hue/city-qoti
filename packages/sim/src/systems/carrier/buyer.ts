// P12I: the buyer's cart (docs/build/cycle-p12-one-valley.md, The trade page). Once the town is known
// for a good and a Trading Post stands, a buyer's cart comes with the carrier and takes BUYER_UNITS a
// day of the known-for goods outside the cart's room, BUYER_LIVELY_UNITS when the last closed evening
// drew BUYER_LIVELY_FOLK folk to a place within BUYER_LIVELY_REACH tiles of the post. Kept apart from
// standing.ts, which the cart's prices read, since this reads the place index.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, WorldState } from '../../contracts';
import { placeState } from '../../state/evenings';
import { footprintSize } from '../../rules/footprint';
import { placeIndex } from '../places';
import { BUYER_LIVELY_FOLK, BUYER_LIVELY_REACH, BUYER_LIVELY_UNITS, BUYER_UNITS } from './standing';

/**
 * The liveliest place within BUYER_LIVELY_REACH tiles of the post on an evening (`back` entries from
 * the end of each place's visitors: 1 for the last one): its id and visitors, or null with none in reach.
 */
export function livelyByPost(
  state: WorldState,
  post: Building,
  back = 1,
): { id: string; folk: number } | null {
  const def = content.buildingById.get(post.def);
  const [sx, sz] = def ? footprintSize(def, post.rot) : [1, 1];
  const px = post.x;
  const pz = post.z;
  // The post's footprint widened by the reach, measured square as watched ground measures a place's.
  const x0 = px - BUYER_LIVELY_REACH;
  const x1 = px + sx - 1 + BUYER_LIVELY_REACH;
  const z0 = pz - BUYER_LIVELY_REACH;
  const z1 = pz + sz - 1 + BUYER_LIVELY_REACH;
  let best: { id: string; folk: number } | null = null;
  for (const place of placeIndex(state).places) {
    const row = placeState(state, place.id);
    const folk = row ? (row.visitors[row.visitors.length - back] ?? 0) : 0;
    if (folk <= 0 || (best && folk <= best.folk)) continue;
    let near = false;
    for (const t of place.tiles) {
      const x = t % MAP_SIZE;
      const z = (t - x) / MAP_SIZE;
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
        near = true;
        break;
      }
    }
    if (near) best = { id: place.id, folk };
  }
  return best;
}

/**
 * Units the buyer's cart takes at a visit: none without a post or a good the town is known for, else
 * BUYER_UNITS, or BUYER_LIVELY_UNITS when the evening `back` from the end drew BUYER_LIVELY_FOLK to a
 * place by the post.
 */
export function buyerUnits(
  state: WorldState,
  post: Building | null,
  known: readonly number[],
  back = 1,
): number {
  if (!post || known.length === 0) return 0;
  const lively = livelyByPost(state, post, back);
  return lively && lively.folk >= BUYER_LIVELY_FOLK ? BUYER_LIVELY_UNITS : BUYER_UNITS;
}
