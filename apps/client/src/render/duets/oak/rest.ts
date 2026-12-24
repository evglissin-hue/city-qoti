// The oak before anybody has put a hand to it: the hole and its heap with the spade in it, its roots in a sack
// beside them, the stake, and the chalk ring round them all. One shape, for the layer of marks; the young tree
// that grows out of the sack is drawn as trees are (young.ts).
import {
  chalkRing,
  OAK_HEAP,
  oakHeap,
  oakHole,
  oakRoots,
  oakSpade,
  oakStake,
  SPADE_LONG,
  type V3,
} from '@qoti/art';
import { OAK } from '@qoti/content';
import { type BufferGeometry, Matrix4 } from 'three';
import { joined } from '../joined';

/** Where it waits: beside the hole, its sack on the grass, leaning a little as anything does that is waiting. */
const WAITS: V3 = [0.4, 0.17, 0.06];
const LEANS = -0.1;

/** Where the foot of the young tree is as it waits, in the hole's own space. */
export const oakWaits = (): Matrix4 => new Matrix4().makeRotationZ(LEANS).setPosition(...WAITS);

export function oakAtRest(): BufferGeometry {
  return joined([
    [chalkRing(OAK.ring), [0, 0, 0]],
    [oakHole(), [0, 0, 0]],
    [oakStake(), [0, 0, -0.15]],
    [oakHeap(), OAK_HEAP],
    [
      oakSpade().rotateZ(0.14).rotateY(0.5),
      [OAK_HEAP[0] + 0.05, 0.13 + SPADE_LONG * 0.95, OAK_HEAP[2] + 0.06],
    ],
    [oakRoots().rotateZ(LEANS), WAITS],
  ]);
}
