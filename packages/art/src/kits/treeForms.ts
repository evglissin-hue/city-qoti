// How each forest tree is put together: its stem, the boughs that leave it and the lobes of leaf they
// carry, as plain numbers, before anything is drawn (`trees.ts` draws them, near and far from the same
// form). Every species has an architecture of its own, so a wood can be read by its outlines: the oak
// wide and low on a forked bole, the birch slender and in company, the pine in whorls on a bare stem,
// the willow a fountain, the maple a lamp on a clean stem, the poplar a feather, the rowan small and
// open.
//
// Grown trees come in `GROWN_SHAPES` shapes a species and one veteran more. The shapes are by where a
// tree has stood all its life, which is what makes a tree the shape it is, and the trees layer hands
// them out by it (`SHAPE`): alone in a meadow it is wide and whole to the ground; at a wood's edge it
// keeps its low boughs on the side that faces the light (+x here; the layer turns it outward); deep in
// a wood it is a tall clean stem with its head in the roof. Units are tiles, about one and a half to a
// grown oak; the stem stands on the origin.
import type { V3 } from '../geometry';

/** Where a grown tree of each shape belongs. A veteran may stand anywhere. */
export const SHAPE = {
  /** Alone in the open: wide, and leafy to the ground. */
  open: 0,
  /** Among others with some room: the species as a child would draw it. */
  round: 1,
  /** Deep in a wood: a long clean stem, its head up in the roof. */
  tall: 2,
  /** At a wood's edge: low boughs reaching out (+x) and little behind. */
  edge: 3,
  /** Its own idea: forked, leaning, twinned or uneven. */
  odd: 4,
  /** The one in thirty that everybody remembers. */
  veteran: 5,
} as const;
export type TreeShape = (typeof SHAPE)[keyof typeof SHAPE];
/** Grown shapes a species has, besides its veteran. */
export const GROWN_SHAPES = 5;

/** A stem, a bough or a branch: its middle line from its parent to its end, and its radius along it. */
export interface Bough {
  pts: V3[];
  r: number[];
  /** 0 the stem, 1 a bough, 2 a branch that only shows when the leaves are off (or through a gap). */
  rank: 0 | 1 | 2;
  /** Dead wood: silver, bare in any season. */
  dead?: boolean;
}

/** A lobe of leaf as it grows, before the crown's light is worked out. */
export interface LobeSeed {
  c: V3;
  r: V3;
  /** Pale young growth or old dark leaf, beside the tree's own color (-1 to 1). */
  tone?: number;
  /** Not the tree's own: ivy on its bole, or a ball of mistletoe (green all winter). */
  guest?: 'ivy' | 'mistletoe';
}

/** A curtain of whips hanging from a point of the rim: its top, the way out, half its width and its drop. */
export interface Whip {
  p: V3;
  out: V3;
  wide: number;
  drop: number;
}

/** One bough of a conifer: from the stem out to a hanging tip, a flat spray of needles along it. */
export interface Fan {
  /** Where it leaves the stem, and its tip. */
  from: V3;
  tip: V3;
  /** Its half width at the widest. */
  wide: number;
}

/** What only one tree has: a hollow in the bole, a bracket fungus, a lightning scar, a sawn or snapped end. */
export interface Mark {
  kind: 'hollow' | 'bracket' | 'scar' | 'snapped' | 'knob';
  at: V3;
  /** The way it faces and its size. */
  out: V3;
  size: number;
}

export interface TreeForm {
  boughs: Bough[];
  lobes: LobeSeed[];
  whips: Whip[];
  fans: Fan[];
  marks: Mark[];
  /** Root spurs at the foot, and how far they run (in stem radii). */
  roots: number;
  spread: number;
}

export type FormFn = (shape: TreeShape, rnd: () => number) => TreeForm;

const TAU = Math.PI * 2;

const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** A ring of lobes round the stem, each on a bough of its own. */
interface Ring {
  n: number;
  /** How far out and how high the lobes sit. */
  reach: number;
  y: number;
  /** A lobe's radii across and up. */
  r: number;
  h: number;
  /** Where on the stem the boughs leave it, and how thick they are there. */
  from: number;
  thick: number;
  /** How much the bough lifts on its way (a share of its length). */
  lift?: number;
  /** How much farther and bigger on the +x side than on the other (a share). */
  heavy?: number;
  /** The ring's first direction (radians), else its own roll. */
  turn?: number;
  /** The slice of the circle it fills, in turns, about `turn` (all of it unless given). */
  slice?: number;
}

/** Grows a form: keeps the parts and the dice. */
export class Grower {
  readonly form: TreeForm = { boughs: [], lobes: [], whips: [], fans: [], marks: [], roots: 4, spread: 2.1 };

  constructor(readonly rnd: () => number) {}

  /** Between -1 and 1. */
  jog(): number {
    return this.rnd() * 2 - 1;
  }

  roots(n: number, spread = 2.1): this {
    this.form.roots = n;
    this.form.spread = spread;
    return this;
  }

  stem(pts: V3[], r: number[]): this {
    this.form.boughs.push({ pts, r, rank: 0 });
    return this;
  }

  /** A point of the first stem at a height. */
  on(y: number, stem = 0): V3 {
    const s = this.form.boughs.filter((b) => b.rank === 0)[stem]!;
    for (let i = 1; i < s.pts.length; i++) {
      const [a, b] = [s.pts[i - 1]!, s.pts[i]!];
      if (y <= b[1] || i === s.pts.length - 1)
        return lerp3(a, b, Math.min(1, Math.max(0, (y - a[1]) / Math.max(1e-4, b[1] - a[1]))));
    }
    return s.pts[0]!;
  }

  /** A bough from `a` to `b` that leaves its parent low and turns up (or, `lift` below 0, droops) on its way. */
  bough(a: V3, b: V3, r0: number, r1: number, lift = 0.12, rank: 1 | 2 = 1, dead = false): this {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const k = len * 0.07;
    const kink = (t: number): V3 => {
      const p = lerp3(a, b, t);
      return [p[0] + this.jog() * k, p[1] - lift * len * Math.sin(Math.PI * t), p[2] + this.jog() * k];
    };
    const pts = rank === 1 ? [a, kink(0.36), kink(0.7), b] : [a, kink(0.5), b];
    const r = pts.map((_, i) => r0 + ((r1 - r0) * i) / (pts.length - 1));
    this.form.boughs.push({ pts, r, rank, ...(dead ? { dead: true } : {}) });
    return this;
  }

  lobe(c: V3, r: number, h: number, more: Partial<LobeSeed> = {}): this {
    const k = 0.93 + this.rnd() * 0.14;
    this.form.lobes.push({ c, r: [r * k, h * k, r * (1.86 - k)], ...more });
    return this;
  }

  /** A ring of boughs with a lobe on the end of each. */
  ring(R: Ring, stem = 0): this {
    const turn = R.turn ?? this.rnd() * TAU;
    const slice = R.slice ?? 1;
    for (let i = 0; i < R.n; i++) {
      const share = slice >= 1 ? i / R.n : R.n === 1 ? 0 : i / (R.n - 1) - 0.5;
      const a = turn + share * slice * TAU + (this.jog() * 0.34 * slice) / Math.max(1, R.n / 5);
      const side = 1 + (R.heavy ?? 0) * Math.cos(a);
      const from = this.on(R.from * (0.94 + this.rnd() * 0.12), stem);
      const foot = this.on(0.01, stem);
      const reach = R.reach * side * (0.9 + this.rnd() * 0.2);
      const big = Math.sqrt(side) * (0.9 + this.rnd() * 0.2);
      const c: V3 = [
        foot[0] * 0 + this.on(R.y, stem)[0] + Math.cos(a) * reach,
        R.y + this.jog() * R.h * 0.3,
        this.on(R.y, stem)[2] + Math.sin(a) * reach,
      ];
      if (R.thick > 0) {
        const end: V3 = [c[0] - Math.cos(a) * R.r * 0.3, c[1] - R.h * 0.25, c[2] - Math.sin(a) * R.r * 0.3];
        this.bough(from, end, R.thick, R.thick * 0.42, R.lift ?? 0.12);
        // Two branches on into the lobe, which carry its twigs in winter.
        for (const s of [-1, 1]) {
          const b = a + s * (0.7 + this.rnd() * 0.3);
          this.bough(
            end,
            [
              c[0] + Math.cos(b) * R.r * big * 0.72,
              c[1] + R.h * (0.15 + this.rnd() * 0.4),
              c[2] + Math.sin(b) * R.r * big * 0.72,
            ],
            R.thick * 0.4,
            R.thick * 0.14,
            0.1,
            2,
          );
        }
      }
      this.lobe(c, R.r * big, R.h * big);
    }
    return this;
  }
}

// The oak: a short, thick bole on buttress roots that forks into heavy boughs, and a wide, low head of
// big lobes with daylight under them.
const oak: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(5, 2.3);
  const { jog } = { jog: () => g.jog() };
  switch (shape) {
    case SHAPE.open:
      g.stem(
        [
          [0, 0, 0],
          [0.02 * jog(), 0.2, 0.02 * jog()],
          [0.03 * jog(), 0.42, 0.03 * jog()],
        ],
        [0.15, 0.128, 0.13],
      );
      g.ring({
        n: 6,
        reach: 0.68,
        y: 0.66,
        r: 0.35,
        h: 0.25,
        from: 0.36,
        thick: 0.066,
        lift: 0.1,
        heavy: 0.1,
      });
      g.ring({ n: 4, reach: 0.36, y: 0.98, r: 0.34, h: 0.26, from: 0.42, thick: 0.06, lift: 0.02 });
      g.ring({ n: 1, reach: 0.04, y: 1.22, r: 0.29, h: 0.22, from: 0.42, thick: 0.05, lift: 0 });
      break;
    case SHAPE.round:
      g.stem(
        [
          [0, 0, 0],
          [0.03 * jog(), 0.28, 0.03 * jog()],
          [0.05 * jog(), 0.56, 0.05 * jog()],
        ],
        [0.135, 0.11, 0.108],
      );
      g.ring({ n: 5, reach: 0.52, y: 0.86, r: 0.32, h: 0.245, from: 0.5, thick: 0.058, heavy: 0.16 });
      g.ring({ n: 3, reach: 0.3, y: 1.16, r: 0.31, h: 0.25, from: 0.56, thick: 0.052, lift: 0.02 });
      g.ring({ n: 1, reach: 0.04, y: 1.4, r: 0.25, h: 0.2, from: 0.56, thick: 0.04, lift: 0 });
      break;
    case SHAPE.tall:
      g.stem(
        [
          [0, 0, 0],
          [0.04 * jog(), 0.42, 0.04 * jog()],
          [0.07 * jog(), 0.98, 0.07 * jog()],
        ],
        [0.12, 0.096, 0.082],
      );
      g.ring({ n: 5, reach: 0.44, y: 1.28, r: 0.31, h: 0.235, from: 0.9, thick: 0.05 });
      g.ring({ n: 3, reach: 0.24, y: 1.56, r: 0.3, h: 0.24, from: 0.98, thick: 0.045, lift: 0.02 });
      g.ring({ n: 1, reach: 0.03, y: 1.78, r: 0.23, h: 0.19, from: 0.98, thick: 0.034, lift: 0 });
      // A bough that died in the shade, long ago.
      g.bough(g.on(0.68), [-0.24, 0.8, 0.1 * jog()], 0.028, 0.012, 0.1, 1, true);
      break;
    case SHAPE.edge:
      g.stem(
        [
          [0, 0, 0],
          [0.05, 0.26, 0.02 * jog()],
          [0.13, 0.6, 0.03 * jog()],
        ],
        [0.135, 0.11, 0.105],
      );
      // Low and far out over the meadow, the way every edge oak grows.
      g.ring({
        n: 4,
        reach: 0.72,
        y: 0.56,
        r: 0.31,
        h: 0.22,
        from: 0.4,
        thick: 0.062,
        lift: 0.14,
        turn: 0,
        slice: 0.46,
      });
      g.ring({ n: 5, reach: 0.44, y: 0.96, r: 0.32, h: 0.245, from: 0.56, thick: 0.054, heavy: 0.3 });
      g.ring({ n: 2, reach: 0.2, y: 1.26, r: 0.3, h: 0.23, from: 0.6, thick: 0.045, lift: 0.02 });
      g.ring({ n: 1, reach: 0.04, y: 1.46, r: 0.22, h: 0.18, from: 0.6, thick: 0.03, lift: 0 });
      break;
    case SHAPE.odd: {
      // Forked from the knee, each half with a head of its own at its own height.
      g.stem(
        [
          [0, 0, 0],
          [-0.02, 0.24, 0],
          [-0.2, 0.52, 0.04],
          [-0.32, 0.84, 0.06],
        ],
        [0.15, 0.13, 0.082, 0.06],
      );
      g.stem(
        [
          [0, 0.16, 0],
          [0.13, 0.44, -0.03],
          [0.26, 0.78, -0.02],
          [0.3, 1.14, 0.02],
        ],
        [0.11, 0.092, 0.074, 0.054],
      );
      g.ring({ n: 4, reach: 0.34, y: 0.9, r: 0.29, h: 0.22, from: 0.7, thick: 0.045 }, 0);
      g.ring({ n: 1, reach: 0.02, y: 1.14, r: 0.25, h: 0.2, from: 0.84, thick: 0.03, lift: 0 }, 0);
      g.ring({ n: 4, reach: 0.36, y: 1.18, r: 0.3, h: 0.23, from: 0.94, thick: 0.045 }, 1);
      g.ring({ n: 2, reach: 0.14, y: 1.46, r: 0.26, h: 0.2, from: 1.1, thick: 0.034, lift: 0 }, 1);
      break;
    }
    default:
      // The hollow oak: a bole a family could sit in, a crown drawn down round it, and the dead antlers
      // of the crown it once had standing out of the top.
      g.roots(7, 2.0);
      g.stem(
        [
          [0, 0, 0],
          [0.02, 0.22, 0],
          [0.05, 0.5, 0.02],
          [0.02, 0.68, 0.03],
        ],
        [0.235, 0.205, 0.17, 0.15],
      );
      g.ring({ n: 6, reach: 0.68, y: 0.72, r: 0.33, h: 0.235, from: 0.46, thick: 0.078, lift: 0.14 });
      g.ring({ n: 3, reach: 0.34, y: 1.0, r: 0.3, h: 0.22, from: 0.62, thick: 0.06, turn: 2.6, slice: 0.6 });
      g.bough(g.on(0.62), [0.16, 1.56, 0.06], 0.075, 0.02, -0.04, 1, true);
      g.bough([0.1, 1.12, 0.05], [0.42, 1.5, 0.12], 0.036, 0.012, 0.06, 1, true);
      g.bough([0.12, 1.24, 0.05], [-0.12, 1.62, -0.06], 0.03, 0.01, 0.06, 1, true);
      g.bough(g.on(0.6), [-0.3, 1.38, -0.12], 0.05, 0.014, 0, 1, true);
      g.form.marks.push({ kind: 'hollow', at: [0.05, 0.27, 0.2], out: [0.15, 0.05, 1], size: 0.13 });
  }
  return g.form;
};

// The birch: slender white stems, leaning in twos and threes from one root, under an airy head that
// hangs in fine sprays.
const birch: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.8);
  const jog = (): number => g.jog();
  /** A stem with its sprays up both sides, from `low` to its tip. */
  const mast = (foot: V3, top: V3, r: number, low: number, n: number, wide: number, size: number): void => {
    const stem = g.form.boughs.filter((b) => b.rank === 0).length;
    g.stem(
      [
        foot,
        [foot[0] + (top[0] - foot[0]) * 0.22, top[1] * 0.36, foot[2] + (top[2] - foot[2]) * 0.22],
        [foot[0] + (top[0] - foot[0]) * 0.58, top[1] * 0.7, foot[2] + (top[2] - foot[2]) * 0.58],
        top,
      ],
      [r, r * 0.8, r * 0.5, r * 0.16],
    );
    const turn = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      const y = low + (top[1] * 0.96 - low) * t;
      const a = turn + i * 2.4 + jog() * 0.4;
      // Widest a third of the way up, closing to the tip.
      const out =
        wide * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78))) * (0.85 + rnd() * 0.3);
      const at = g.on(y, stem);
      const c: V3 = [at[0] + Math.cos(a) * out, y + jog() * 0.03, at[2] + Math.sin(a) * out];
      g.bough(g.on(y - 0.13, stem), c, r * 0.36, r * 0.12, -0.08);
      g.bough(
        lerp3(at, c, 0.6),
        [c[0] + Math.cos(a + 0.9) * size * 0.8, c[1] - size * 0.2, c[2] + Math.sin(a + 0.9) * size * 0.8],
        r * 0.18,
        r * 0.06,
        -0.1,
        2,
      );
      const k = size * (1.08 - 0.42 * t) * (0.9 + rnd() * 0.2);
      g.lobe(c, k, k * 0.95);
    }
    g.lobe([top[0], top[1] + 0.02, top[2]], size * 0.6, size * 0.8);
  };
  switch (shape) {
    case SHAPE.open:
      // Weeping: a wide head, its skirts hung with fine whips.
      mast([0, 0, 0], [0.05 * jog(), 1.56, 0.05 * jog()], 0.062, 0.62, 10, 0.28, 0.21);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + jog() * 0.3;
        g.form.whips.push({
          p: [Math.cos(a) * 0.33, 0.86 + jog() * 0.1, Math.sin(a) * 0.33],
          out: [Math.cos(a), 0.25, Math.sin(a)],
          wide: 0.13,
          drop: 0.42,
        });
      }
      break;
    case SHAPE.round:
      mast([0, 0, 0], [0.1 * jog(), 1.66, 0.1 * jog()], 0.055, 0.7, 9, 0.22, 0.195);
      break;
    case SHAPE.tall:
      mast([0, 0, 0], [0.12 * jog(), 2.0, 0.12 * jog()], 0.055, 1.18, 8, 0.2, 0.19);
      break;
    case SHAPE.edge:
      // Two from one root, the outer one leaning well out for the light.
      mast([0.03, 0, 0], [0.52, 1.44, 0.06], 0.052, 0.62, 8, 0.2, 0.185);
      mast([-0.03, 0, 0.02], [-0.1, 1.72, -0.04], 0.052, 0.84, 7, 0.19, 0.18);
      break;
    case SHAPE.odd:
      // Three from one root, at three heights.
      mast([0.03, 0, 0.02], [0.4, 1.3, 0.2], 0.046, 0.66, 6, 0.17, 0.175);
      mast([-0.03, 0, 0.02], [-0.36, 1.5, 0.16], 0.048, 0.76, 6, 0.17, 0.175);
      mast([0, 0, -0.03], [0.04, 1.78, -0.26], 0.05, 0.92, 6, 0.18, 0.18);
      break;
    default: {
      // The one the gale took the top out of, still in leaf below the break and shelved with fungus.
      g.roots(4, 1.9);
      g.stem(
        [
          [0, 0, 0],
          [0.03, 0.42, 0],
          [0.02, 0.84, 0.02],
          [0.06, 1.18, 0.03],
        ],
        [0.095, 0.078, 0.066, 0.058],
      );
      g.ring({ n: 4, reach: 0.34, y: 0.86, r: 0.2, h: 0.18, from: 0.66, thick: 0.03 });
      g.ring({ n: 2, reach: 0.24, y: 1.1, r: 0.18, h: 0.17, from: 0.9, thick: 0.026, turn: 2.2, slice: 0.4 });
      g.form.marks.push({ kind: 'snapped', at: [0.06, 1.18, 0.03], out: [0.2, 1, 0.1], size: 0.06 });
      // The top itself, hung up by a strip of bark.
      g.bough([0.07, 1.16, 0.03], [0.5, 0.62, 0.2], 0.034, 0.01, 0.04, 1, true);
      for (const [y, a, k] of [
        [0.34, 0.9, 1],
        [0.46, 1.5, 0.8],
        [0.62, 0.7, 0.62],
      ] as const)
        g.form.marks.push({
          kind: 'bracket',
          at: [Math.cos(a) * 0.075, y, Math.sin(a) * 0.075],
          out: [Math.cos(a), 0, Math.sin(a)],
          size: 0.075 * k,
        });
    }
  }
  return g.form;
};

// The pine: a bare stem, its boughs in whorls that droop and lift at the tip, a year's growth between
// one and the next, and a ragged top.
const pine: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(4, 1.9);
  const jog = (): number => g.jog();
  /** Whorls from `low` to `top` on the stem, `wide` at the bottom one, closing to the leader. */
  const whorls = (
    low: number,
    top: number,
    n: number,
    wide: number,
    droop: number,
    gone: number,
    heavy = 0,
  ): void => {
    for (let k = 0; k < n; k++) {
      const t = k / Math.max(1, n - 1);
      const y = low + (top - low) * (1 - Math.pow(1 - t, 1.14)) * 0.97 + jog() * 0.02;
      const R = wide * (1 - Math.pow(t, 0.92) * 0.8) * (0.92 + rnd() * 0.16);
      const count = Math.round(7 - t * 2);
      const turn = rnd() * TAU;
      for (let i = 0; i < count; i++) {
        // A bough lost here and there, so the sky shows through and no two sides match.
        const lost = rnd() < gone * (1 - t * 0.6);
        const a = turn + (i / count) * TAU + jog() * 0.22;
        const reach = R * (0.8 + rnd() * 0.36) * (1 + heavy * Math.cos(a));
        const at = g.on(y);
        const lift = 0.1 * (1 - t) + 0.05;
        if (lost) continue;
        g.form.fans.push({
          from: [at[0], y + lift, at[2]],
          tip: [
            at[0] + Math.cos(a) * reach,
            y - droop * reach * (0.7 + rnd() * 0.6) + t * 0.05,
            at[2] + Math.sin(a) * reach,
          ],
          wide: reach * (0.32 + rnd() * 0.07) + 0.035,
        });
      }
    }
  };
  /** The leader standing out of the last whorl, and this year's shoots round its foot. */
  const leader = (top: number, h: number): void => {
    const at = g.on(top);
    g.form.fans.push({ from: [at[0], top - 0.06, at[2]], tip: [at[0], top + h, at[2]], wide: h * 0.36 });
    const turn = rnd() * TAU;
    for (let i = 0; i < 4; i++) {
      const a = turn + (i / 4) * TAU;
      g.form.fans.push({
        from: [at[0], top - 0.02, at[2]],
        tip: [at[0] + Math.cos(a) * h * 0.62, top + h * 0.16, at[2] + Math.sin(a) * h * 0.62],
        wide: h * 0.3,
      });
    }
  };
  const mast = (h: number, r: number, bend: number): void => {
    const [bx, bz] = [jog() * bend, jog() * bend];
    g.stem(
      [
        [0, 0, 0],
        [bx * 0.4, h * 0.34, bz * 0.4],
        [bx, h * 0.68, bz],
        [bx * 1.1, h, bz * 1.1],
      ],
      [r, r * 0.8, r * 0.46, r * 0.12],
    );
  };
  switch (shape) {
    case SHAPE.open:
      mast(1.37, 0.085, 0.03);
      whorls(0.26, 1.34, 8, 0.68, 0.3, 0.06);
      leader(1.36, 0.22);
      break;
    case SHAPE.round:
      mast(1.54, 0.08, 0.04);
      whorls(0.5, 1.5, 8, 0.54, 0.34, 0.1);
      leader(1.53, 0.22);
      break;
    case SHAPE.tall:
      mast(1.98, 0.078, 0.05);
      whorls(0.94, 1.94, 8, 0.45, 0.36, 0.14);
      leader(1.97, 0.22);
      // Stubs of the whorls the shade took.
      for (let i = 0; i < 4; i++) {
        const a = rnd() * TAU;
        const y = 0.42 + i * 0.13;
        g.bough(g.on(y), [Math.cos(a) * 0.2, y - 0.02, Math.sin(a) * 0.2], 0.014, 0.005, 0, 1, true);
      }
      break;
    case SHAPE.edge:
      mast(1.46, 0.082, 0.03);
      whorls(0.34, 1.42, 8, 0.56, 0.34, 0.08, 0.34);
      leader(1.45, 0.22);
      break;
    case SHAPE.odd: {
      // The old pine of the hilltops: a bare red stem with a crook in it, and flat tables of needles.
      g.stem(
        [
          [0, 0, 0],
          [0.06, 0.44, 0.02],
          [-0.03, 0.94, 0],
          [0.09, 1.4, 0.03],
        ],
        [0.1, 0.082, 0.064, 0.034],
      );
      const plates: [number, number, number, number, number][] = [
        // x, y, z, radius, thickness
        [0.46, 1.06, 0.14, 0.27, 0.1],
        [-0.42, 1.22, -0.1, 0.31, 0.11],
        [0.12, 1.36, -0.36, 0.27, 0.1],
        [0.38, 1.5, 0.1, 0.32, 0.12],
        [-0.12, 1.62, 0.12, 0.34, 0.13],
      ];
      for (const [x, y, z, r, h] of plates) {
        g.bough(g.on(Math.min(1.32, y - 0.22)), [x * 0.86, y - h * 0.4, z * 0.86], 0.034, 0.014, 0.16);
        g.lobe([x, y, z], r, h);
        g.lobe([x * 0.62 + 0.05 * jog(), y + h * 0.5, z * 0.62 + 0.05 * jog()], r * 0.62, h * 0.9);
      }
      break;
    }
    default:
      // Struck by lightning: the top blown out, one side burned bare down to a long pale scar.
      mast(1.5, 0.105, 0.03);
      whorls(0.42, 1.06, 5, 0.56, 0.36, 0.2, -0.3);
      g.form.marks.push({ kind: 'scar', at: [0.05, 0.2, 0.05], out: [0.8, 0, 0.6], size: 1.24 });
      for (const [y, a, l] of [
        [0.9, 0.5, 0.3],
        [1.1, 0.9, 0.24],
        [1.22, -0.6, 0.2],
      ] as const)
        g.bough(g.on(y), [Math.cos(a) * l, y + 0.05, Math.sin(a) * l], 0.022, 0.006, 0, 1, true);
  }
  return g.form;
};

// The willow: a fountain. Boughs go up and over, and everything after that hangs.
const willow: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(5, 2.2);
  const jog = (): number => g.jog();
  /** Curtains round a head: `n` of them at a reach and a height, down to `foot` off the ground. */
  const curtain = (
    n: number,
    reach: number,
    y: number,
    foot: number,
    wide: number,
    cx = 0,
    cz = 0,
    heavy = 0,
  ): void => {
    const turn = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + jog() * 0.2) / n) * TAU;
      const out = reach * (0.92 + rnd() * 0.16) * (1 + heavy * Math.cos(a));
      const top = y + jog() * 0.07;
      g.form.whips.push({
        p: [cx + Math.cos(a) * out, top, cz + Math.sin(a) * out],
        out: [Math.cos(a), 0.3, Math.sin(a)],
        wide: wide * (0.85 + rnd() * 0.3),
        drop: Math.max(0.2, top - foot * (0.6 + rnd() * 0.9)),
      });
    }
  };
  switch (shape) {
    case SHAPE.open:
      g.stem(
        [
          [0, 0, 0],
          [0.05, 0.26, 0.02],
          [0.02, 0.52, 0],
        ],
        [0.165, 0.135, 0.125],
      );
      g.ring({ n: 6, reach: 0.52, y: 1.04, r: 0.3, h: 0.22, from: 0.48, thick: 0.055, lift: -0.2 });
      g.ring({ n: 3, reach: 0.22, y: 1.26, r: 0.3, h: 0.22, from: 0.52, thick: 0.05, lift: -0.04 });
      curtain(11, 0.76, 1.04, 0.14, 0.2);
      curtain(7, 0.5, 0.96, 0.24, 0.2);
      break;
    case SHAPE.round:
      g.stem(
        [
          [0, 0, 0],
          [0.04 * jog(), 0.3, 0.04 * jog()],
          [0.06 * jog(), 0.64, 0.06 * jog()],
        ],
        [0.145, 0.12, 0.11],
      );
      g.ring({ n: 5, reach: 0.4, y: 1.2, r: 0.28, h: 0.22, from: 0.58, thick: 0.05, lift: -0.18 });
      g.ring({ n: 2, reach: 0.16, y: 1.42, r: 0.28, h: 0.21, from: 0.64, thick: 0.045, lift: -0.02 });
      curtain(10, 0.61, 1.18, 0.18, 0.18);
      curtain(6, 0.38, 1.1, 0.34, 0.18);
      break;
    case SHAPE.tall:
      g.stem(
        [
          [0, 0, 0],
          [0.05 * jog(), 0.46, 0.05 * jog()],
          [0.08 * jog(), 0.94, 0.08 * jog()],
        ],
        [0.13, 0.105, 0.092],
      );
      g.ring({ n: 5, reach: 0.36, y: 1.44, r: 0.27, h: 0.22, from: 0.88, thick: 0.046, lift: -0.16 });
      g.ring({ n: 2, reach: 0.14, y: 1.66, r: 0.26, h: 0.2, from: 0.94, thick: 0.04, lift: -0.02 });
      curtain(9, 0.54, 1.42, 0.5, 0.17);
      break;
    case SHAPE.edge:
      // Leaning right out, the way one leans over a stream.
      g.stem(
        [
          [0, 0, 0],
          [0.12, 0.24, 0.02],
          [0.34, 0.5, 0.02],
        ],
        [0.155, 0.13, 0.115],
      );
      g.ring({
        n: 6,
        reach: 0.46,
        y: 0.98,
        r: 0.28,
        h: 0.2,
        from: 0.44,
        thick: 0.05,
        lift: -0.18,
        heavy: 0.24,
      });
      g.ring({ n: 2, reach: 0.18, y: 1.18, r: 0.27, h: 0.2, from: 0.48, thick: 0.045, lift: -0.04 });
      curtain(10, 0.66, 0.96, 0.14, 0.19, 0.34, 0, 0.2);
      curtain(6, 0.42, 0.9, 0.26, 0.18, 0.4, 0);
      break;
    case SHAPE.odd:
      g.stem(
        [
          [0, 0, 0],
          [-0.14, 0.34, 0.02],
          [-0.26, 0.7, 0.06],
        ],
        [0.13, 0.1, 0.082],
      );
      g.stem(
        [
          [0.02, 0, 0],
          [0.16, 0.36, -0.03],
          [0.24, 0.86, -0.05],
        ],
        [0.12, 0.095, 0.075],
      );
      g.ring({ n: 4, reach: 0.34, y: 1.0, r: 0.26, h: 0.2, from: 0.66, thick: 0.042, lift: -0.18 }, 0);
      g.ring({ n: 4, reach: 0.34, y: 1.26, r: 0.27, h: 0.21, from: 0.82, thick: 0.042, lift: -0.18 }, 1);
      curtain(7, 0.5, 0.98, 0.16, 0.18, -0.26, 0.06);
      curtain(7, 0.5, 1.24, 0.3, 0.18, 0.24, -0.05);
      break;
    default: {
      // The pollard: cut at head height every few winters for two hundred years, a fist of knuckles with
      // a shock of straight rods standing out of it.
      g.roots(6, 1.8);
      g.stem(
        [
          [0, 0, 0],
          [0.03, 0.28, 0.02],
          [-0.02, 0.58, 0],
          [0, 0.74, 0],
        ],
        [0.215, 0.175, 0.165, 0.2],
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + jog() * 0.3;
        g.form.marks.push({
          kind: 'knob',
          at: [Math.cos(a) * 0.15, 0.74 + jog() * 0.03, Math.sin(a) * 0.15],
          out: [Math.cos(a), 0.6, Math.sin(a)],
          size: 0.085,
        });
      }
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4 + jog() * 0.2;
        const lean = 0.12 + 0.42 * Math.sqrt((i + 0.5) / 13);
        const top = 1.36 - lean * 0.34 + jog() * 0.06;
        g.bough(
          [Math.cos(a) * 0.12, 0.76, Math.sin(a) * 0.12],
          [Math.cos(a) * lean, top, Math.sin(a) * lean],
          0.017,
          0.006,
          -0.06,
        );
        if (i % 2 === 0)
          g.lobe([Math.cos(a) * lean * 0.96, top - 0.12, Math.sin(a) * lean * 0.96], 0.2, 0.23);
      }
      g.form.marks.push({ kind: 'hollow', at: [0.03, 0.3, 0.16], out: [0.1, 0, 1], size: 0.09 });
    }
  }
  return g.form;
};

// The maple: a lamp. A clean stem and a full, round, close head on it, smooth as a cloud.
const maple: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(4, 2.0);
  const jog = (): number => g.jog();
  const stem = (h: number, r: number, lean = 0): void => {
    g.stem(
      [
        [0, 0, 0],
        [lean * 0.4 + 0.02 * jog(), h * 0.5, 0.02 * jog()],
        [lean, h, 0.02 * jog()],
      ],
      [r, r * 0.8, r * 0.74],
    );
  };
  switch (shape) {
    case SHAPE.open:
      stem(0.42, 0.125);
      g.ring({ n: 6, reach: 0.5, y: 0.64, r: 0.29, h: 0.25, from: 0.36, thick: 0.048 });
      g.ring({ n: 5, reach: 0.44, y: 0.96, r: 0.3, h: 0.27, from: 0.42, thick: 0.045 });
      g.ring({ n: 3, reach: 0.2, y: 1.24, r: 0.29, h: 0.25, from: 0.42, thick: 0.04, lift: 0 });
      break;
    case SHAPE.round:
      stem(0.6, 0.11);
      g.ring({ n: 6, reach: 0.42, y: 0.86, r: 0.26, h: 0.235, from: 0.54, thick: 0.042 });
      g.ring({ n: 5, reach: 0.38, y: 1.14, r: 0.27, h: 0.245, from: 0.6, thick: 0.04 });
      g.ring({ n: 3, reach: 0.17, y: 1.38, r: 0.26, h: 0.23, from: 0.6, thick: 0.034, lift: 0 });
      break;
    case SHAPE.tall:
      stem(1.0, 0.1);
      g.ring({ n: 5, reach: 0.35, y: 1.24, r: 0.27, h: 0.24, from: 0.92, thick: 0.038 });
      g.ring({ n: 4, reach: 0.29, y: 1.52, r: 0.27, h: 0.25, from: 1.0, thick: 0.036 });
      g.ring({ n: 2, reach: 0.11, y: 1.76, r: 0.25, h: 0.22, from: 1.0, thick: 0.03, lift: 0 });
      break;
    case SHAPE.edge:
      stem(0.56, 0.115, 0.08);
      g.ring({ n: 4, reach: 0.56, y: 0.6, r: 0.27, h: 0.23, from: 0.42, thick: 0.045, turn: 0, slice: 0.48 });
      g.ring({ n: 6, reach: 0.4, y: 0.92, r: 0.27, h: 0.245, from: 0.54, thick: 0.042, heavy: 0.22 });
      g.ring({ n: 4, reach: 0.27, y: 1.2, r: 0.27, h: 0.245, from: 0.56, thick: 0.038, heavy: 0.2 });
      g.ring({ n: 1, reach: 0.03, y: 1.42, r: 0.25, h: 0.21, from: 0.56, thick: 0.03, lift: 0 });
      break;
    case SHAPE.odd:
      // An egg stood on its end, leaning a little.
      stem(0.62, 0.105, -0.05);
      g.ring({ n: 5, reach: 0.33, y: 0.88, r: 0.25, h: 0.24, from: 0.54, thick: 0.04 });
      g.ring({ n: 5, reach: 0.33, y: 1.18, r: 0.26, h: 0.25, from: 0.62, thick: 0.038 });
      g.ring({ n: 3, reach: 0.2, y: 1.46, r: 0.25, h: 0.25, from: 0.62, thick: 0.034, lift: 0 });
      g.ring({ n: 1, reach: 0.02, y: 1.7, r: 0.2, h: 0.2, from: 0.62, thick: 0.026, lift: 0 });
      break;
    default: {
      // Ivy has the stem, and one whole bough, and is thinking about the rest.
      stem(0.66, 0.135);
      g.ring({ n: 6, reach: 0.46, y: 0.92, r: 0.27, h: 0.24, from: 0.58, thick: 0.05 });
      g.ring({ n: 5, reach: 0.4, y: 1.2, r: 0.28, h: 0.25, from: 0.66, thick: 0.044 });
      g.ring({ n: 2, reach: 0.15, y: 1.44, r: 0.26, h: 0.22, from: 0.66, thick: 0.036, lift: 0 });
      for (let i = 0; i < 6; i++) {
        const a = i * 2.2 + jog() * 0.4;
        const y = 0.1 + i * 0.12;
        const out = 0.1 + 0.02 * jog();
        g.lobe([Math.cos(a) * out, y, Math.sin(a) * out], 0.12 - i * 0.004, 0.13, { guest: 'ivy' });
      }
      g.bough(g.on(0.6), [0.56, 0.78, 0.1], 0.05, 0.02, 0.1);
      g.lobe([0.3, 0.7, 0.06], 0.12, 0.1, { guest: 'ivy' });
      g.lobe([0.52, 0.72, 0.1], 0.13, 0.13, { guest: 'ivy' });
    }
  }
  return g.form;
};

// The poplar: a feather stood on end, every bough held up close to the stem.
const poplar: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(4, 1.9);
  const jog = (): number => g.jog();
  /** A plume: lobes twice as tall as they are wide laid close up a stem, by a profile of its own. */
  const plume = (
    foot: V3,
    top: V3,
    r: number,
    low: number,
    n: number,
    wide: (t: number) => number,
    size: number,
  ): void => {
    const stem = g.form.boughs.filter((b) => b.rank === 0).length;
    g.stem(
      [foot, [foot[0] * 0.5 + top[0] * 0.5, top[1] * 0.5, foot[2] * 0.5 + top[2] * 0.5], top],
      [r, r * 0.62, r * 0.12],
    );
    const turn = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const y = low + (top[1] - low) * t;
      const a = turn + i * 2.4 + jog() * 0.3;
      const w = wide(t);
      const at = g.on(y, stem);
      const c: V3 = [at[0] + Math.cos(a) * w, y, at[2] + Math.sin(a) * w];
      if (t < 0.9) g.bough(g.on(Math.max(0.2, y - 0.3), stem), c, r * 0.24, r * 0.07, -0.02);
      const k = size * (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.72))) * (0.92 + rnd() * 0.16);
      g.lobe(c, k, k * 1.72);
    }
    g.lobe([top[0], top[1] + size * 0.5, top[2]], size * 0.46, size * 1.25);
  };
  const flame = (w: number) => (t: number) => w * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.84));
  switch (shape) {
    case SHAPE.open:
      plume([0, 0, 0], [0.03 * jog(), 2.18, 0.03 * jog()], 0.085, 0.34, 15, flame(0.17), 0.17);
      break;
    case SHAPE.round:
      plume([0, 0, 0], [0.04 * jog(), 2.32, 0.04 * jog()], 0.08, 0.5, 14, flame(0.145), 0.155);
      break;
    case SHAPE.tall:
      plume([0, 0, 0], [0.05 * jog(), 2.62, 0.05 * jog()], 0.078, 0.94, 13, flame(0.13), 0.15);
      break;
    case SHAPE.edge:
      plume([0, 0, 0], [0.22, 2.2, 0.03], 0.082, 0.4, 14, (t) => 0.16 * (1 - t * 0.72), 0.16);
      break;
    case SHAPE.odd:
      // Two leaders, one of them winning.
      plume([0, 0, 0], [-0.1, 2.24, 0.02], 0.08, 0.46, 12, flame(0.13), 0.15);
      plume([0.02, 0.3, 0], [0.22, 1.72, -0.02], 0.05, 0.74, 8, flame(0.1), 0.135);
      break;
    default: {
      // Old, wide, its top out, and full of mistletoe.
      plume(
        [0, 0, 0],
        [0.06, 1.86, 0.02],
        0.115,
        0.56,
        13,
        (t) => 0.27 * Math.sin(Math.PI * (0.2 + t * 0.66)),
        0.185,
      );
      g.form.marks.push({ kind: 'snapped', at: [0.06, 1.86, 0.02], out: [0, 1, 0.2], size: 0.05 });
      // Mistletoe in a ball on the end of a bough here and there.
      const ends = g.form.boughs.filter((b) => b.rank === 1).map((b) => b.pts[b.pts.length - 1]!);
      [0.115, 0.1, 0.09, 0.085].forEach((r, i) => {
        const p = ends[(i * 3 + 1) % ends.length]!;
        g.lobe([p[0] * 1.12, p[1] - 0.02, p[2] * 1.12], r, r, { guest: 'mistletoe' });
      });
    }
  }
  return g.form;
};

// The rowan: small and open, two or three stems from one foot, its leaf in flat trays with the sky
// between them.
const rowan: FormFn = (shape, rnd) => {
  const g = new Grower(rnd).roots(3, 1.8);
  const jog = (): number => g.jog();
  /** One stem from the foot, trays of leaf up its length and a tuft on its end. */
  const wand = (top: V3, r: number, n: number, low: number, out: number, size: number): void => {
    const stem = g.form.boughs.filter((b) => b.rank === 0).length;
    g.stem(
      [
        [top[0] * 0.05, 0, top[2] * 0.05],
        [top[0] * 0.34, top[1] * 0.42, top[2] * 0.34],
        [top[0] * 0.78, top[1] * 0.78, top[2] * 0.78],
        top,
      ],
      [r, r * 0.78, r * 0.5, r * 0.22],
    );
    const turn = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      const y = low + (top[1] - low) * (t * 0.86);
      const a = turn + i * 2.4 + jog() * 0.4;
      const at = g.on(y, stem);
      const reach = out * (1.1 - 0.4 * t) * (0.85 + rnd() * 0.3);
      const c: V3 = [at[0] + Math.cos(a) * reach, y + 0.05, at[2] + Math.sin(a) * reach];
      g.bough(g.on(y - 0.1, stem), c, r * 0.4, r * 0.14, 0.02);
      const k = size * (1.05 - 0.25 * t) * (0.9 + rnd() * 0.2);
      g.lobe(c, k, k * 0.7);
    }
    g.lobe([top[0], top[1] + 0.03, top[2]], size * 0.86, size * 0.66);
  };
  switch (shape) {
    case SHAPE.open:
      wand([0.3, 1.0, 0.1], 0.048, 4, 0.48, 0.24, 0.2);
      wand([-0.28, 1.14, 0.06], 0.05, 4, 0.52, 0.24, 0.2);
      wand([0.02, 1.26, -0.24], 0.046, 3, 0.62, 0.22, 0.19);
      break;
    case SHAPE.round:
      wand([0.18, 1.2, 0.06], 0.05, 5, 0.6, 0.23, 0.19);
      wand([-0.24, 1.02, -0.04], 0.044, 4, 0.54, 0.22, 0.185);
      break;
    case SHAPE.tall:
      wand([0.08 * jog(), 1.62, 0.08 * jog()], 0.052, 7, 0.92, 0.25, 0.19);
      break;
    case SHAPE.edge:
      wand([0.5, 0.98, 0.08], 0.048, 5, 0.44, 0.22, 0.19);
      wand([0.04, 1.28, -0.06], 0.048, 4, 0.66, 0.21, 0.185);
      break;
    case SHAPE.odd:
      wand([0.06, 1.34, 0.02], 0.056, 6, 0.58, 0.27, 0.2);
      wand([-0.36, 0.76, 0.12], 0.034, 2, 0.44, 0.16, 0.16);
      break;
    default:
      // Very old and still the first in berry: a fat twisted foot, half of it dead.
      g.roots(6, 2.0);
      wand([0.34, 1.0, 0.12], 0.078, 5, 0.46, 0.26, 0.21);
      wand([-0.2, 1.24, -0.12], 0.07, 5, 0.6, 0.25, 0.2);
      g.bough([-0.02, 0.24, 0.05], [-0.42, 0.92, 0.2], 0.05, 0.012, -0.04, 1, true);
      g.bough([-0.22, 0.6, 0.12], [-0.2, 0.98, 0.3], 0.022, 0.007, 0, 1, true);
      g.form.marks.push({ kind: 'hollow', at: [0.02, 0.2, 0.08], out: [0, 0, 1], size: 0.06 });
  }
  return g.form;
};

/** The grown forms by kit id. */
export const FORMS: Readonly<Record<string, FormFn>> = { birch, maple, oak, pine, poplar, rowan, willow };

/**
 * A young tree (stages 0 to 2) of a species, at its grown size: a whip with one tuft, a sapling with
 * three, then a small tree with its species' way of standing. The builder scales it down.
 */
export function youngForm(id: string, stage: number, rnd: () => number): TreeForm {
  const g = new Grower(rnd).roots(stage === 2 ? 3 : 0, 1.8);
  const jog = (): number => g.jog();
  const slim = id === 'birch' || id === 'poplar' || id === 'rowan';
  const tall = id === 'poplar' ? 1.7 : id === 'birch' ? 1.35 : 1.12;
  const r = slim ? 0.05 : 0.075;
  g.stem(
    [
      [0, 0, 0],
      [0.03 * jog(), tall * 0.4, 0.03 * jog()],
      [0.04 * jog(), tall * 0.8, 0.04 * jog()],
    ],
    [r, r * 0.8, r * 0.45],
  );
  if (id === 'pine') {
    const n = [3, 4, 6][stage]!;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const y = 0.16 + t * 0.92;
      const count = 6 - Math.round(t * 2);
      const turn = rnd() * TAU;
      for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * TAU + jog() * 0.2;
        const reach = (0.56 - 0.44 * t) * (0.86 + rnd() * 0.28);
        g.form.fans.push({
          from: [0, y + 0.16, 0],
          tip: [Math.cos(a) * reach, y - reach * 0.22, Math.sin(a) * reach],
          wide: reach * 0.38 + 0.02,
        });
      }
    }
    g.form.fans.push({ from: [0, 1.06, 0], tip: [0, 1.42, 0], wide: 0.13 });
    return g.form;
  }
  if (id === 'poplar') {
    const n = [2, 5, 9][stage]!;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      const a = i * 2.4;
      const w = 0.12 * Math.sin(Math.PI * (0.2 + 0.7 * t));
      const y = tall * (0.4 + 0.62 * t);
      g.lobe([Math.cos(a) * w, y, Math.sin(a) * w], 0.18 - 0.05 * t, 0.3 - 0.06 * t);
    }
    return g.form;
  }
  const wide = slim ? 0.2 : 0.3;
  if (stage === 0) {
    g.lobe([0.02 * jog(), tall * 0.8, 0], wide * 1.15, wide * 1.2);
    g.lobe([wide * 0.5, tall * 0.62, 0.05], wide * 0.7, wide * 0.6);
  } else {
    g.ring({
      n: stage === 1 ? 3 : 4,
      reach: wide * (stage === 1 ? 0.9 : 1.35),
      y: tall * (stage === 1 ? 0.68 : 0.62),
      r: wide * 0.92,
      h: wide * 0.76,
      from: tall * 0.46,
      thick: r * 0.42,
    });
    if (stage === 2)
      g.ring({
        n: 2,
        reach: wide * 0.62,
        y: tall * 0.86,
        r: wide * 0.9,
        h: wide * 0.76,
        from: tall * 0.6,
        thick: r * 0.36,
      });
    g.lobe([0.02 * jog(), tall * (stage === 1 ? 0.92 : 1.06), 0.02 * jog()], wide * 0.8, wide * 0.72);
  }
  if (id === 'willow' && stage > 0)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + jog() * 0.2;
      const out = wide * (stage === 1 ? 1.35 : 1.8);
      g.form.whips.push({
        p: [Math.cos(a) * out, tall * 0.72, Math.sin(a) * out],
        out: [Math.cos(a), 0.3, Math.sin(a)],
        wide: 0.17,
        drop: tall * 0.72 - 0.16,
      });
    }
  return g.form;
}
