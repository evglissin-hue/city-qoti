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

/** Seven boughs and a leader, a lobe of leaf on each: `age` 1 has one bough more in each round, and is thicker. */
function form(age: 0 | 1): TreeForm {
  const g = new Grower(seeded(SEED)).roots(0);
  const k = SAPLING_TALL * (age ? 1.3 : 1);
  const t = age ? 1.6 : 1;
  g.stem(
    [
      [0, 0, 0],
      [0.011 * k, 0.3 * k, 0.006 * k],
      [-0.009 * k, 0.6 * k, -0.01 * k],
      [0.008 * k, 0.88 * k, 0.004 * k],
    ],
    [0.0165 * t, 0.0135 * t, 0.0098 * t, 0.005 * t],
  );
  g.ring({
    n: 3 + age,
    reach: 0.2 * k,
    y: 0.615 * k,
    r: 0.122 * k,
    h: 0.09 * k,
    from: 0.43 * k,
    thick: 0.0085 * t,
    lift: 0.1,
    turn: 0.5,
  });
  g.ring({
    n: 3 + age,
    reach: 0.14 * k,
    y: 0.785 * k,
    r: 0.118 * k,
    h: 0.096 * k,
    from: 0.61 * k,
    thick: 0.0074 * t,
    lift: 0.06,
    turn: 1.55,
  });
  g.ring({
    n: 1,
    reach: 0.015 * k,
    y: 0.93 * k,
    r: 0.1 * k,
    h: 0.094 * k,
    from: 0.8 * k,
    thick: 0.0054 * t,
    lift: 0,
  });
  return g.form;
}

/** The young oak, its foot at the origin, for the crown material: `age` 0 as it was planted, 1 a season on. */
export function oakSapling(age: 0 | 1 = 0): BufferGeometry {
  return treeOf('oak', form(age), SEED);
}
