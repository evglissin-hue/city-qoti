// How large the wild ones are drawn. True to size a rabbit is a few brown pixels at the play camera, so the small
// ones were always drawn half again and twice as large as life; near the eye, beside a person on the evening walk,
// that made a rabbit the size of a dog. So their size goes with the distance, as folk's breadth does
// (presence.ts): true to the rest of the valley within the near range, and grown toward the play camera's.
import type { WildKind } from '@qoti/art';
import { presenceShare } from './presence';

/** Each kind's size near the eye and from the play camera's distance on, times its own scale (`Wild.scale`). */
export const WILD_SIZE: Partial<Record<WildKind, readonly [near: number, far: number]>> = {
  badger: [0.85, 1.1],
  deer: [0.8, 1],
  fox: [0.85, 1.1],
  hare: [1.3, 2.1],
  hedgehog: [0.9, 1.5],
  heron: [0.85, 1.05],
  otter: [0.95, 1.2],
  rabbit: [0.95, 2.05],
  squirrel: [0.9, 1.55],
};

/** A kind's size at a distance from the eye (tiles): never smaller farther off. Pure. */
export function wildSize(kind: WildKind, distance: number): number {
  const [near, far] = WILD_SIZE[kind] ?? [1, 1];
  return near + (far - near) * presenceShare(distance);
}
