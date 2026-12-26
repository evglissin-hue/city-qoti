// How large the wild ones are drawn. True to size a rabbit is a few brown pixels at the play camera, so they were always
// drawn twice as large as life and more; near the eye, beside a person on the evening walk, that made a rabbit the size
// of a dog, a fox taller than a hound and a heron as tall as a man. So their size goes with the distance, as folk's
// breadth does (presence.ts): near the eye a little over life (by a person of half a tile a rabbit sits 0.4 m long, a roe
// is 1 m at the withers, a fox half a meter at the shoulder), and grown from there toward the play camera's.
import type { WildKind } from '@qoti/art';
import { presenceShare } from './presence';

/** Each kind's size near the eye and from the play camera's distance on, times its own scale (`Wild.scale`). */
export const WILD_SIZE: Partial<Record<WildKind, readonly [near: number, far: number]>> = {
  badger: [0.72, 1.1],
  deer: [0.7, 1],
  fox: [0.74, 1.1],
  hare: [1.05, 2.1],
  hedgehog: [0.78, 1.5],
  heron: [0.7, 1.05],
  otter: [0.9, 1.2],
  rabbit: [0.8, 2.05],
  squirrel: [0.78, 1.55],
};

/** A kind's size at a distance from the eye (tiles): never smaller farther off. Pure. */
export function wildSize(kind: WildKind, distance: number): number {
  const [near, far] = WILD_SIZE[kind] ?? [1, 1];
  return near + (far - near) * presenceShare(distance);
}
