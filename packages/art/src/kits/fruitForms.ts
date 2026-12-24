// How a gardener's trees are put together, as `treeForms.ts` has the woods': a stem, its boughs and the
// lobes of leaf they carry, before anything is drawn (`fruitTrees.ts` draws them). What tells one from
// another is what somebody wanted of it. An apple is kept low, where a hand reaches, and wide, until its
// longest limb needs a prop; a cherry is let go into a cloud on a clean stem; a pear goes up whatever
// anybody does; a plum is all elbows. Against a wall they are tied down flat, in tiers or in a fan, and a
// pleached row is a hedge on stilts. Five shapes of each and a veteran: the fourth (`young`) still has its
// stake. Units are tiles; an apple is a little over three residents tall.
import type { V3 } from '../geometry';
import { Grower, type TreeForm } from './treeForms';

/** The shapes a planted tree comes in, by its kind's own list; the last of each is its oldest. */
export type PlantedForm = (shape: number, rnd: () => number) => TreeForm;

/** A shape every kind has: planted lately, a stake beside it. */
export const YOUNG = 4;

/** A pole somebody has set: under a limb, or beside a stem. */
function pole(g: Grower, foot: V3, head: V3, r = 0.013): void {
  const mid: V3 = [(foot[0] + head[0]) / 2, (foot[1] + head[1]) / 2, (foot[2] + head[2]) / 2];
  g.form.boughs.push({ pts: [foot, mid, mid, head], r: [r, r, r, r * 0.9], rank: 1, dead: true });
}

/** A forked prop under a limb at `under`, its foot a little way off to `side`. */
function prop(g: Grower, under: V3, side: V3): void {
  const crook: V3 = [under[0], under[1] - 0.045, under[2]];
  pole(g, [under[0] + side[0], 0, under[2] + side[2]], crook, 0.014);
  for (const s of [-1, 1])
    pole(g, crook, [under[0] - side[2] * s * 0.6, under[1] + 0.03, under[2] + side[0] * s * 0.6], 0.009);
}

/** A young tree's stake, and the strap that holds it. */
function stake(g: Grower, top: number): void {
  pole(g, [0.075, 0, 0.02], [0.07, top, 0.015], 0.014);
  g.form.boughs.push({
    pts: [
      [-0.03, top - 0.05, 0],
      [0.02, top - 0.045, 0.02],
      [0.05, top - 0.045, 0.02],
      [0.09, top - 0.05, 0.016],
    ],
    r: [0.007, 0.007, 0.007, 0.007],
    rank: 1,
    dead: true,
  });
}

/** Low and spreading on a short bole, its boughs out and down again. */
const apple: PlantedForm = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.7);
  const jog = (k: number): number => g.jog() * k;
  switch (shape) {
    case 0: {
      // The one in the picture book: a limb gone out so far that it stands on a prop.
      g.stem(
        [
          [0, 0, 0],
          [0.015 + jog(0.01), 0.13, jog(0.012)],
          [0.02, 0.27, jog(0.02)],
        ],
        [0.074, 0.057, 0.055],
      );
      g.ring({
        n: 4,
        reach: 0.33,
        y: 0.58,
        r: 0.185,
        h: 0.145,
        from: 0.24,
        thick: 0.037,
        lift: 0.17,
        turn: 1.1,
        slice: 0.72,
      });
      g.ring({ n: 3, reach: 0.15, y: 0.76, r: 0.19, h: 0.15, from: 0.26, thick: 0.031, lift: 0.05 });
      g.ring({ n: 1, reach: 0.04, y: 0.91, r: 0.14, h: 0.105, from: 0.26, thick: 0.02, lift: 0 });
      const end: V3 = [0.47, 0.41, 0.05 + jog(0.04)];
      g.bough(g.on(0.21), end, 0.036, 0.015, 0.09);
      g.lobe([end[0] + 0.03, end[1] + 0.05, end[2]], 0.135, 0.1);
      g.lobe([0.3, 0.5, end[2] * 0.6], 0.125, 0.095);
      prop(g, [end[0] - 0.06, end[1] - 0.02, end[2]], [0.03, 0, 0.055]);
      break;
    }
    case 1:
      // Opened up like a goblet, so the sun gets at the apples in the middle.
      g.stem(
        [
          [0, 0, 0],
          [jog(0.012), 0.12, jog(0.012)],
          [jog(0.02), 0.25, jog(0.02)],
        ],
        [0.078, 0.06, 0.058],
      );
      g.ring({ n: 6, reach: 0.34, y: 0.65, r: 0.18, h: 0.16, from: 0.23, thick: 0.035, lift: 0.24 });
      g.ring({ n: 3, reach: 0.17, y: 0.77, r: 0.155, h: 0.12, from: 0.24, thick: 0.024, lift: 0.1 });
      break;
    case 2:
      // Leaning after the light, with a crutch under its bole.
      g.stem(
        [
          [0, 0, 0],
          [0.05, 0.13, jog(0.012)],
          [0.14, 0.27, 0.01],
        ],
        [0.078, 0.06, 0.054],
      );
      g.ring({ n: 5, reach: 0.32, y: 0.55, r: 0.18, h: 0.14, from: 0.25, thick: 0.035, heavy: 0.22 });
      g.ring({ n: 3, reach: 0.17, y: 0.73, r: 0.185, h: 0.145, from: 0.27, thick: 0.03, lift: 0.04 });
      g.ring({ n: 1, reach: 0.05, y: 0.88, r: 0.13, h: 0.1, from: 0.27, thick: 0.02, lift: 0 });
      prop(g, [0.17, 0.25, 0.01], [0.07, 0, 0.02]);
      break;
    case 3:
      // Two stems from one stool: somebody meant to cut one of them out.
      for (const s of [-1, 1]) {
        const i = s < 0 ? 0 : 1;
        g.stem(
          [
            [s * 0.012, 0, 0],
            [s * 0.075, 0.15, s * 0.02],
            [s * 0.12, 0.31, s * 0.045],
          ],
          [0.056, 0.045, 0.04],
        );
        g.ring({ n: 4, reach: 0.25, y: 0.56 + i * 0.07, r: 0.165, h: 0.135, from: 0.28, thick: 0.03 }, i);
        g.ring({ n: 2, reach: 0.1, y: 0.74 + i * 0.08, r: 0.16, h: 0.13, from: 0.3, thick: 0.024 }, i);
      }
      break;
    case YOUNG:
      g.roots(0);
      g.stem(
        [
          [0, 0, 0],
          [jog(0.01), 0.2, jog(0.01)],
          [0.01, 0.44, 0],
        ],
        [0.032, 0.026, 0.024],
      );
      g.ring({ n: 4, reach: 0.17, y: 0.57, r: 0.13, h: 0.11, from: 0.4, thick: 0.018 });
      g.ring({ n: 3, reach: 0.08, y: 0.72, r: 0.115, h: 0.1, from: 0.43, thick: 0.014, lift: 0 });
      stake(g, 0.42);
      break;
    default:
      // Older than the house: hollow, half of it dead, and the best apples of any.
      g.roots(4, 1.6);
      g.stem(
        [
          [0, 0, 0],
          [-0.035, 0.14, 0.01],
          [0.02, 0.3, 0.02],
        ],
        [0.118, 0.092, 0.078],
      );
      g.ring({
        n: 5,
        reach: 0.36,
        y: 0.56,
        r: 0.17,
        h: 0.125,
        from: 0.26,
        thick: 0.044,
        lift: 0.2,
        turn: 0.4,
        slice: 0.82,
      });
      g.ring({ n: 2, reach: 0.17, y: 0.73, r: 0.165, h: 0.125, from: 0.29, thick: 0.034 });
      g.bough(g.on(0.28), [-0.24, 0.8, -0.1], 0.034, 0.012, 0.04, 1, true);
      g.bough([-0.14, 0.58, -0.06], [-0.36, 0.72, -0.02], 0.016, 0.006, 0.05, 1, true);
      g.lobe([0.17, 0.5, 0.2], 0.075, 0.07, { guest: 'mistletoe' });
      g.form.marks.push({ kind: 'hollow', at: [-0.028, 0.15, 0.082], out: [-0.1, 0.05, 1], size: 0.052 });
  }
  return g.form;
};

/** A cloud: round heaps of flower on a clean stem, drifting out a little farther than it should. */
const cherry: PlantedForm = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.7);
  const jog = (k: number): number => g.jog() * k;
  switch (shape) {
    case 0:
      g.stem(
        [
          [0, 0, 0],
          [0.02, 0.2, jog(0.015)],
          [-0.01, 0.42, jog(0.02)],
        ],
        [0.068, 0.05, 0.047],
      );
      g.ring({ n: 6, reach: 0.37, y: 0.73, r: 0.2, h: 0.15, from: 0.4, thick: 0.036, lift: 0.07 });
      g.ring({ n: 4, reach: 0.2, y: 0.93, r: 0.2, h: 0.155, from: 0.42, thick: 0.03, lift: 0 });
      g.ring({ n: 1, reach: 0.04, y: 1.09, r: 0.17, h: 0.13, from: 0.42, thick: 0.02, lift: 0 });
      break;
    case 1:
      // Two clouds: the low one has got away to one side.
      g.stem(
        [
          [0, 0, 0],
          [0.03, 0.22, 0.01],
          [-0.05, 0.5, jog(0.02)],
        ],
        [0.07, 0.052, 0.044],
      );
      g.bough(g.on(0.3), [0.33, 0.56, 0.07], 0.036, 0.016, 0.1);
      g.lobe([0.4, 0.62, 0.09], 0.17, 0.125);
      g.lobe([0.25, 0.68, -0.05], 0.15, 0.115);
      g.lobe([0.3, 0.6, 0.23], 0.13, 0.1);
      g.ring({ n: 5, reach: 0.29, y: 0.86, r: 0.19, h: 0.15, from: 0.47, thick: 0.033, lift: 0.05 });
      g.ring({ n: 3, reach: 0.14, y: 1.05, r: 0.18, h: 0.145, from: 0.5, thick: 0.026, lift: 0 });
      break;
    case 2: {
      // A weeping one: an umbrella, let down to where the children can shake it.
      g.stem(
        [
          [0, 0, 0],
          [0.02, 0.3, jog(0.015)],
          [0, 0.68, 0],
        ],
        [0.06, 0.046, 0.04],
      );
      g.ring({ n: 6, reach: 0.27, y: 0.83, r: 0.17, h: 0.125, from: 0.66, thick: 0.028, lift: -0.16 });
      g.ring({ n: 3, reach: 0.11, y: 0.97, r: 0.17, h: 0.12, from: 0.68, thick: 0.022, lift: 0 });
      const turn = rnd() * 6.28;
      for (let i = 0; i < 13; i++) {
        const a = turn + (i / 13) * Math.PI * 2 + jog(0.12);
        const d = 0.36 + 0.07 * rnd();
        const [c, s] = [Math.cos(a), Math.sin(a)];
        g.form.whips.push({
          p: [c * d, 0.84 + jog(0.03), s * d],
          out: [c, 0.25, s],
          wide: 0.07 + 0.03 * rnd(),
          drop: 0.36 + 0.26 * rnd(),
        });
      }
      break;
    }
    case 3:
      // Wide and flat as a table, the oldest way to grow one.
      g.stem(
        [
          [0, 0, 0],
          [-0.02, 0.17, 0.01],
          [0.02, 0.36, 0],
        ],
        [0.076, 0.058, 0.052],
      );
      g.ring({ n: 7, reach: 0.43, y: 0.66, r: 0.175, h: 0.115, from: 0.34, thick: 0.036, lift: 0.08 });
      g.ring({ n: 4, reach: 0.21, y: 0.78, r: 0.185, h: 0.12, from: 0.36, thick: 0.028, lift: 0 });
      g.ring({ n: 1, reach: 0.02, y: 0.87, r: 0.15, h: 0.1, from: 0.36, thick: 0.02, lift: 0 });
      break;
    case YOUNG:
      g.roots(0);
      g.stem(
        [
          [0, 0, 0],
          [jog(0.01), 0.22, jog(0.01)],
          [0, 0.48, 0],
        ],
        [0.03, 0.025, 0.022],
      );
      g.ring({ n: 4, reach: 0.16, y: 0.63, r: 0.135, h: 0.11, from: 0.45, thick: 0.017, lift: 0.04 });
      g.ring({ n: 2, reach: 0.06, y: 0.79, r: 0.125, h: 0.105, from: 0.47, thick: 0.013, lift: 0 });
      stake(g, 0.46);
      break;
    default:
      g.roots(4, 1.8);
      g.stem(
        [
          [0, 0, 0],
          [0.035, 0.18, 0],
          [0, 0.4, 0.02],
        ],
        [0.105, 0.08, 0.07],
      );
      g.ring({ n: 6, reach: 0.42, y: 0.74, r: 0.21, h: 0.15, from: 0.38, thick: 0.046, lift: 0.1 });
      g.ring({ n: 4, reach: 0.24, y: 0.95, r: 0.21, h: 0.16, from: 0.4, thick: 0.036, lift: 0.02 });
      g.ring({ n: 2, reach: 0.09, y: 1.12, r: 0.17, h: 0.13, from: 0.4, thick: 0.024, lift: 0 });
      g.form.marks.push({ kind: 'bracket', at: [0.085, 0.24, 0.03], out: [0.94, 0, 0.3], size: 0.055 });
  }
  return g.form;
};

/** Upright, narrow and pointed: a pear goes up. */
const pear: PlantedForm = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.6);
  const jog = (k: number): number => g.jog() * k;
  const mast = (top: number, r: number, lean = 0): void => {
    g.stem(
      [
        [0, 0, 0],
        [jog(0.012) + lean * 0.3, top * 0.34, jog(0.012)],
        [jog(0.016) + lean * 0.75, top * 0.72, jog(0.016)],
        [lean, top, 0],
      ],
      [r, r * 0.8, r * 0.5, r * 0.24],
    );
  };
  switch (shape) {
    case 0:
      mast(1.04, 0.058);
      g.ring({ n: 5, reach: 0.21, y: 0.47, r: 0.15, h: 0.15, from: 0.3, thick: 0.027, lift: 0.16 });
      g.ring({ n: 4, reach: 0.17, y: 0.71, r: 0.145, h: 0.15, from: 0.54, thick: 0.023, lift: 0.12 });
      g.ring({ n: 3, reach: 0.1, y: 0.93, r: 0.125, h: 0.135, from: 0.78, thick: 0.018, lift: 0.06 });
      g.ring({ n: 1, reach: 0.01, y: 1.13, r: 0.095, h: 0.13, from: 0.96, thick: 0, lift: 0 });
      break;
    case 1:
      // A column, the way a nursery sends it.
      mast(1.2, 0.05);
      g.ring({ n: 4, reach: 0.13, y: 0.45, r: 0.125, h: 0.15, from: 0.3, thick: 0.02, lift: 0.2 });
      g.ring({ n: 4, reach: 0.12, y: 0.68, r: 0.12, h: 0.15, from: 0.52, thick: 0.018, lift: 0.16 });
      g.ring({ n: 3, reach: 0.09, y: 0.91, r: 0.115, h: 0.15, from: 0.76, thick: 0.016, lift: 0.1 });
      g.ring({ n: 2, reach: 0.04, y: 1.12, r: 0.1, h: 0.13, from: 0.98, thick: 0.012, lift: 0 });
      g.ring({ n: 1, reach: 0, y: 1.29, r: 0.07, h: 0.1, from: 1.1, thick: 0, lift: 0 });
      break;
    case 2:
      // Forked half way, both halves in a hurry.
      g.stem(
        [
          [0, 0, 0],
          [0.01, 0.26, 0],
          [-0.09, 0.62, 0.02],
          [-0.11, 0.96, 0.03],
        ],
        [0.06, 0.05, 0.034, 0.014],
      );
      g.stem(
        [
          [0.01, 0.24, 0],
          [0.07, 0.42, -0.02],
          [0.13, 0.72, -0.03],
          [0.14, 1.12, -0.02],
        ],
        [0.04, 0.036, 0.028, 0.012],
      );
      g.ring({ n: 4, reach: 0.16, y: 0.54, r: 0.13, h: 0.14, from: 0.4, thick: 0.02, turn: 3.1, slice: 0.8 });
      g.ring({ n: 2, reach: 0.08, y: 0.78, r: 0.125, h: 0.14, from: 0.64, thick: 0.018 }, 0);
      g.ring({ n: 1, reach: 0.01, y: 0.98, r: 0.095, h: 0.12, from: 0.88, thick: 0 }, 0);
      g.ring(
        { n: 3, reach: 0.13, y: 0.66, r: 0.13, h: 0.15, from: 0.5, thick: 0.02, turn: 0, slice: 0.7 },
        1,
      );
      g.ring({ n: 2, reach: 0.07, y: 0.92, r: 0.125, h: 0.15, from: 0.78, thick: 0.016 }, 1);
      g.ring({ n: 1, reach: 0.01, y: 1.15, r: 0.095, h: 0.13, from: 1, thick: 0 }, 1);
      break;
    case 3:
      // A flame leaning off the wind.
      mast(1.02, 0.056, 0.12);
      g.ring({ n: 5, reach: 0.2, y: 0.46, r: 0.145, h: 0.14, from: 0.3, thick: 0.026, heavy: 0.24 });
      g.ring({ n: 4, reach: 0.15, y: 0.69, r: 0.14, h: 0.15, from: 0.54, thick: 0.022, heavy: 0.2 });
      g.ring({ n: 2, reach: 0.08, y: 0.9, r: 0.12, h: 0.14, from: 0.76, thick: 0.017 });
      g.ring({ n: 1, reach: 0.01, y: 1.1, r: 0.09, h: 0.125, from: 0.94, thick: 0 });
      break;
    case YOUNG:
      g.roots(0);
      mast(0.82, 0.03);
      g.ring({ n: 4, reach: 0.11, y: 0.45, r: 0.105, h: 0.115, from: 0.32, thick: 0.014, lift: 0.14 });
      g.ring({ n: 3, reach: 0.08, y: 0.64, r: 0.1, h: 0.115, from: 0.52, thick: 0.012, lift: 0.1 });
      g.ring({ n: 1, reach: 0.01, y: 0.83, r: 0.08, h: 0.11, from: 0.74, thick: 0 });
      stake(g, 0.44);
      break;
    default:
      // The parish pear: as old as anything, tall as a house, and nobody has ever eaten one twice.
      g.roots(4, 1.8);
      mast(1.26, 0.09);
      g.ring({ n: 5, reach: 0.27, y: 0.6, r: 0.18, h: 0.165, from: 0.4, thick: 0.036, lift: 0.18 });
      g.ring({ n: 4, reach: 0.22, y: 0.87, r: 0.175, h: 0.165, from: 0.66, thick: 0.03, lift: 0.14 });
      g.ring({ n: 3, reach: 0.13, y: 1.12, r: 0.15, h: 0.15, from: 0.92, thick: 0.022, lift: 0.08 });
      g.ring({ n: 1, reach: 0.02, y: 1.34, r: 0.11, h: 0.13, from: 1.14, thick: 0 });
      g.form.marks.push({ kind: 'knob', at: [0.03, 0.24, 0.07], out: [0, 0, 1], size: 0.042 });
  }
  return g.form;
};

/** A small, twiggy vase, crooked at every joint. */
const plum: PlantedForm = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.6);
  const jog = (k: number): number => g.jog() * k;
  if (shape === YOUNG) {
    g.roots(0);
    g.stem(
      [
        [0, 0, 0],
        [jog(0.01), 0.18, 0],
        [0, 0.38, 0],
      ],
      [0.028, 0.023, 0.02],
    );
    g.ring({ n: 4, reach: 0.15, y: 0.52, r: 0.115, h: 0.095, from: 0.36, thick: 0.015 });
    g.ring({ n: 2, reach: 0.06, y: 0.65, r: 0.1, h: 0.085, from: 0.38, thick: 0.012, lift: 0 });
    stake(g, 0.38);
    return g.form;
  }
  const lean = shape % 2 ? 0.1 : 0.02;
  g.stem(
    [
      [0, 0, 0],
      [lean * 0.2 - 0.02, 0.12, jog(0.015)],
      [lean, 0.25, jog(0.02)],
    ],
    [0.062, 0.048, 0.046],
  );
  g.ring({
    n: 5 + (shape % 3),
    reach: 0.3,
    y: 0.55,
    r: 0.145,
    h: 0.12,
    from: 0.22,
    thick: 0.03,
    lift: 0.22,
    heavy: lean,
  });
  g.ring({ n: 4, reach: 0.16, y: 0.71, r: 0.145, h: 0.12, from: 0.24, thick: 0.024, lift: 0.1 });
  g.ring({ n: 1, reach: 0.03, y: 0.84, r: 0.11, h: 0.09, from: 0.25, thick: 0.018, lift: 0 });
  return g.form;
};

/** A lobe laid flat along local x, against a wall behind it (-z). */
function flat(g: Grower, x: number, y: number, z: number, rx: number, ry: number, rz: number): void {
  const k = 0.92 + g.rnd() * 0.16;
  g.form.lobes.push({ c: [x, y, z], r: [rx * k, ry * k, rz] });
}

/**
 * Tied to its wires in tiers, every bough level, a hand's depth from the wall: three winters' work for a
 * dozen pears. It stands at z 0 with the wall at its back (-z). Shape 1 is a fan.
 */
const espalier: PlantedForm = (shape, rnd) => {
  const g = new Grower(rnd).roots(0);
  const jog = (k: number): number => g.jog() * k;
  if (shape % 2) {
    g.stem(
      [
        [0, 0, 0.03],
        [jog(0.01), 0.07, 0.02],
        [0, 0.14, 0.01],
      ],
      [0.04, 0.034, 0.032],
    );
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.06 + (0.88 * i) / 6);
      const l = 0.44 + 0.07 * Math.sin(a) + jog(0.02);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const end: V3 = [c * l, 0.14 + s * l * 1.08, 0.01];
      g.bough([0, 0.12, 0.01], end, 0.02, 0.007, 0.03);
      for (const t of [0.5, 0.78, 1.02])
        flat(g, end[0] * t, 0.14 + (end[1] - 0.14) * t, 0.012, 0.05 + 0.045 * t, 0.045 + 0.036 * t, 0.045);
    }
    return g.form;
  }
  const tiers = [0.24, 0.45, 0.66];
  g.stem(
    [
      [0, 0, 0.03],
      [jog(0.008), 0.24, 0.012],
      [jog(0.008), 0.48, 0.01],
      [0, 0.7, 0.01],
    ],
    [0.036, 0.03, 0.024, 0.016],
  );
  for (const [k, y] of tiers.entries())
    for (const s of [-1, 1]) {
      const l = 0.47 - k * 0.02;
      g.bough([0, y - 0.03, 0.01], [s * l, y + 0.005, 0.01], 0.019, 0.008, -0.03);
      for (let i = 0; i < 4; i++)
        flat(g, s * (0.09 + i * 0.115), y + 0.035 + jog(0.01), 0.014, 0.078, 0.066, 0.05);
    }
  flat(g, 0, 0.75, 0.014, 0.08, 0.07, 0.05);
  return g.form;
};

/** One of a pleached row: a clean stem and a box of leaf above head height, meeting its neighbors' (local x). */
const pleached: PlantedForm = (_, rnd) => {
  const g = new Grower(rnd).roots(3, 1.5);
  g.stem(
    [
      [0, 0, 0],
      [g.jog() * 0.008, 0.28, g.jog() * 0.008],
      [0, 0.58, 0],
      [0, 0.8, 0],
    ],
    [0.042, 0.034, 0.031, 0.018],
  );
  for (const y of [0.62, 0.78])
    for (const s of [-1, 1]) {
      g.bough([0, y - 0.04, 0], [s * 0.42, y, 0], 0.02, 0.008, -0.02);
      for (let i = 0; i < 3; i++)
        g.form.lobes.push({ c: [s * (0.1 + i * 0.165), y + 0.03, g.jog() * 0.012], r: [0.125, 0.1, 0.12] });
    }
  return g.form;
};

export const PLANTED_FORMS: Readonly<Record<string, PlantedForm>> = {
  apple,
  cherry,
  espalier,
  pear,
  pleached,
  plum,
};
