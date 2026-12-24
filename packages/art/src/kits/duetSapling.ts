// The green's oak while it is young (docs/spec/23-two-at-the-table.md, 8): a stem no thicker than a thumb, a few
// boughs going up, and more leaves than it knows what to do with. It is grown as every tree of the valley is
// (a form drawn by trees.ts, for the crown material), on boughs of its own: slim enough to put both hands
// round, clean to over the head of whoever holds it, and tall enough to lean. When it is a tree it is drawn as
// the valley's other oaks are.
import type { BufferGeometry } from 'three';
import { seeded } from '../geometry';
import { Grower, type TreeForm } from './treeForms';
import { treeOf } from './trees';

/** How tall it is in its first season, in tiles: twice whoever plants it. */
export const SAPLING_TALL = 1;

const SEED = 97;

/** How it gets on, a season each: how tall, how thick, how many boughs to a round, how far they go, and their leaf. */
const AGES = [
  { tall: 1, thick: 1, boughs: 3, reach: 1, leaf: 1 },
  { tall: 1.3, thick: 1.6, boughs: 4, reach: 1.1, leaf: 1.02 },
  { tall: 1.5, thick: 2.7, boughs: 5, reach: 1.6, leaf: 1.36 },
] as const;
/** Seasons it is drawn as itself; after them it is one of the valley's oaks. */
export type SaplingAge = 0 | 1 | 2;

/** Two rounds of boughs and a leader, a lobe of leaf on the end of each. */
function form(age: SaplingAge): TreeForm {
  const { tall, thick: t, boughs: n, reach, leaf } = AGES[age];
  const g = new Grower(seeded(SEED)).roots(age === 2 ? 4 : 0, 1.8);
  const k = SAPLING_TALL * tall;
  const l = k * leaf;
  g.stem(
    [
      [0, 0, 0],
      [0.011 * k, 0.3 * k, 0.006 * k],
      [-0.009 * k, 0.6 * k, -0.01 * k],
      [0.008 * k, 0.88 * k, 0.004 * k],
    ],
    [0.0165 * t, 0.0135 * t, 0.0098 * t, 0.005 * t],
  );
  const low = { reach: 0.2 * k * reach, y: 0.615 * k, r: 0.122 * l, h: 0.09 * l };
  g.ring({ n, ...low, from: 0.43 * k, thick: 0.0085 * t, lift: 0.1, turn: 0.5 });
  const high = { reach: 0.14 * k * reach, y: 0.785 * k, r: 0.118 * l, h: 0.096 * l };
  g.ring({ n, ...high, from: 0.61 * k, thick: 0.0074 * t, lift: 0.06, turn: 1.55 });
  const top = { reach: 0.015 * k, y: 0.93 * k, r: 0.1 * l, h: 0.094 * l };
  g.ring({ n: 1, ...top, from: 0.8 * k, thick: 0.0054 * t, lift: 0 });
  return g.form;
}

/** The young oak, its foot at the origin, for the crown material: `age` 0 as it was planted, then a season each. */
export function oakSapling(age: SaplingAge = 0): BufferGeometry {
  return treeOf('oak', form(age), SEED, age === 2 ? 2 : 1);
}
