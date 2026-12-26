// Folk and ground for the tests of the festival's dance (festivalFloor.test.ts, festivalDance.test.ts): made-up guests
// of every size a figure comes in, and a square green with a stage at its north edge.
import { HELD } from '@qoti/art';
import { hash2 } from './coords';
import { FOLK_SCALE, type FestivalGround, type Guest } from './festivalFloor';

/** Somebody by their id: a child one in five, an elder one in fourteen, of any build a figure comes in. */
export function guest(id: number, more: Partial<Guest> = {}): Guest {
  const roll = hash2(id, 77, 3);
  const child = more.child ?? roll < 0.2;
  const tall = (child ? 0.7 : 1) * FOLK_SCALE;
  const wide = tall * (child ? 1 : 0.92 + 0.2 * hash2(id, 78, 3));
  return {
    id,
    reach: HELD.ring.at[0] * wide,
    fore: HELD.ring.at[2] * tall,
    tall,
    child,
    old: !child && roll > 0.93,
    minds: false,
    house: 5000 + Math.floor(id / 3),
    pair: id % 3 === 2 ? id : id - (id % 3),
    ...more,
  };
}
/** So many of them. */
export const guests = (n: number, from = 100): Guest[] =>
  Array.from({ length: n }, (_, i) => guest(from + i * 7));

/** What the ring goes round. */
export type Heart = 'maypole' | 'pole' | 'fire';

/** A festival's ground: a square site with its stage on the north edge, on open grass that goes on past it. */
export function green(size: number, heart: Heart = 'pole', stage = true): FestivalGround {
  const centre = { x: 60 + size / 2, z: 60 + size / 2 + 0.6 };
  return {
    stage: stage ? { x: centre.x, z: 60.5 } : null,
    centre,
    radius: size / 2,
    open: () => true,
    heart: { r: heart === 'fire' ? 0.38 : 0.05, ribbons: heart === 'maypole' ? 1.5 : null },
  };
}
