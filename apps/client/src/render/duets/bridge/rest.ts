// The bridge while nobody has opened it: a post at each bank with half a ribbon rolled on the top of it.
import { ribbonPost } from '@qoti/art';
import type { BufferGeometry } from 'three';
import type { Mirror } from '../../../state/mirror';
import { toWorld } from '../ground';
import { bridgeGround, endOf, POST } from './scene';

export const postAtRest = (): BufferGeometry => ribbonPost(true, 1);

/** Where the two posts of a waiting bridge stand, the first hand's first. */
export function postSpots(m: Mirror, tile: number): { x: number; z: number; heading: number }[] {
  const g = bridgeGround(m, tile);
  if (!g) return [];
  return ([0, 1] as const).map((hand) => {
    const s = endOf(hand);
    const [x, z] = toWorld(g, s * (g.half + POST.back), -s * POST.aside);
    return { x, z, heading: g.heading };
  });
}
