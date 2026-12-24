// The oak before anybody has put a hand to it: the hole and its heap with the spade in it, the young tree by it
// with its roots in a sack, the stake, and the chalk ring round them all. One shape, for the layer of marks.
import {
  chalkRing,
  OAK_HEAP,
  oakHeap,
  oakHole,
  oakRoots,
  oakSapling,
  oakSpade,
  oakStake,
  SPADE_LONG,
  type V3,
} from '@qoti/art';
import { OAK } from '@qoti/content';
import type { BufferGeometry } from 'three';
import { joined } from '../joined';

/** Where it waits: beside the hole, its sack on the grass, leaning a little as anything does that is waiting. */
const WAITS: V3 = [0.4, 0.17, 0.06];

export function oakAtRest(): BufferGeometry {
  const lean = -0.1;
  return joined([
    [chalkRing(OAK.ring), [0, 0, 0]],
    [oakHole(), [0, 0, 0]],
    [oakStake(), [0, 0, -0.15]],
    [oakHeap(), OAK_HEAP],
    [
      oakSpade().rotateZ(0.14).rotateY(0.5),
      [OAK_HEAP[0] + 0.05, 0.13 + SPADE_LONG * 0.95, OAK_HEAP[2] + 0.06],
    ],
    [oakRoots().rotateZ(lean), WAITS],
    [oakSapling(0).rotateZ(lean), WAITS],
  ]);
}
