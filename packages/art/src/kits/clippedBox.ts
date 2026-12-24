// Box that somebody has clipped into something: two rounds and a ball on a stem, a cone with a spiral cut
// round it from the foot to the tip, one great round, and a sitting hare. Drawn as the box hedge is
// (hedges.ts): a body with soft shoulders, a nap of small leaves over all of it and one shoot out of place.
// It is green all year. What it stands in (an urn, a bed) is its kit's; a kit asks for one by its shape.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { nap, shoot } from './hedges';
import { GROWS, TreeBuilder } from './trees';
import type { Kit } from './types';

/** The forms, as `params.shape`. */
export const CLIPPED = { rounds: 0, spiral: 1, round: 2, hare: 3 } as const;
export const CLIPPED_SHAPES = 4;

const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A surface over (u round, v up), each 0 to 1: a place, and how much light its clipping leaves it. */
type Skin = (u: number, v: number) => { p: V3; level: number };

/** Lays a skin: its faces, and near a nap of leaves over them. */
function lay(
  t: TreeBuilder,
  skin: Skin,
  round: number,
  up: number,
  leaf: number,
  sprays: number,
  rnd: () => number,
  /** The size of its leaves. */
  grain = 0.03,
): void {
  const e = 0.004;
  const normal = (u: number, at: number): V3 => {
    // (Not at the poles themselves, where every way round is the same point and there is no way out.)
    const v = Math.min(0.985, Math.max(0.015, at));
    const [a, b, c, d] = [
      skin(u + e, v).p,
      skin(u - e, v).p,
      skin(u, Math.min(1, v + e)).p,
      skin(u, Math.max(0, v - e)).p,
    ];
    const [x, y] = [
      [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
    ] as [V3, V3];
    return unit([y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]]);
  };
  for (let j = 0; j < up; j++)
    for (let i = 0; i < round; i++) {
      const [u0, u1, v0, v1] = [i / round, (i + 1) / round, j / up, (j + 1) / up];
      const mid = skin((u0 + u1) / 2, (v0 + v1) / 2);
      const hex = vary(leaf, rnd, 0.7);
      t.part(GROWS.leaf, mid.level, (s) => {
        const [a, b, c, d] = [skin(u0, v0).p, skin(u1, v0).p, skin(u1, v1).p, skin(u0, v1).p];
        const [na, nb, nc, nd] = [normal(u0, v0), normal(u1, v0), normal(u1, v1), normal(u0, v1)];
        const out = normal((u0 + u1) / 2, (v0 + v1) / 2);
        if (j > 0) s.triNv(a, b, c, na, nb, nc, hex, hex, hex, out);
        if (j < up - 1 || j === 0) s.triNv(a, c, d, na, nc, nd, hex, hex, hex, out);
      });
    }
  for (let i = 0; i < sprays; i++) {
    // (Spread by the golden ratio, so no two lie in a line.)
    const [u, v] = [(i * 0.618) % 1, 0.06 + 0.9 * ((i + rnd()) / sprays)];
    const { p, level } = skin(u, v);
    const n = normal(u, v);
    // (Small leaves, sunk in the face they lie on: whoever clipped it meant the edge to be seen.)
    const sunk: V3 = [p[0] - n[0] * grain * 0.42, p[1] - n[1] * grain * 0.42, p[2] - n[2] * grain * 0.42];
    nap(t, sunk, n, vary(leaf, rnd, 1), grain * (0.85 + 0.35 * rnd()), Math.min(0.9, level + 0.06));
  }
}

/** A round thing: an egg at `c`, `r` across, `square` how much it is a box with its edges off. */
const egg =
  (c: V3, r: V3, square = 0): Skin =>
  (u, v) => {
    const a = u * Math.PI * 2;
    const b = (v - 0.5) * Math.PI;
    let [x, y, z] = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    if (square) {
      const k = 1 / Math.pow(Math.abs(x) ** 5 + Math.abs(y) ** 5 + Math.abs(z) ** 5, 1 / 5);
      [x, y, z] = [x * (1 + (k - 1) * square), y * (1 + (k - 1) * square), z * (1 + (k - 1) * square)];
    }
    return {
      p: [c[0] + x * r[0], c[1] + y * r[1], c[2] + z * r[2]],
      level: 0.2 + 0.58 * v,
    };
  };

const TURNS = 4.5;
/** A cone with one groove cut round it from its foot to its tip. */
const spiral =
  (foot: number, high: number, wide: number): Skin =>
  (u, v) => {
    const a = u * Math.PI * 2;
    const k = (((v * TURNS - u) % 1) + 1) % 1;
    // The shelf swells out and is undercut above: round at its lip, and a deep joint to the next.
    const lip = Math.sin(Math.PI * Math.pow(k, 0.72));
    // (Tucked in at the foot, where it comes off its stem.)
    const r = wide * (1 - 0.9 * v) * (0.6 + 0.4 * lip) * Math.min(1, 0.2 + v * 14);
    return {
      p: [Math.cos(a) * r, foot + high * v, Math.sin(a) * r],
      level: 0.14 + 0.6 * lip * (0.55 + 0.45 * k) + 0.06 * v,
    };
  };

function clip(shape: number, far: boolean, solid: boolean, seed: number): BufferGeometry {
  const t = new TreeBuilder();
  t.bake = false;
  const rnd = seeded(seed * 43 + 19);
  const leaf = vary(shape === CLIPPED.hare ? mixHex(0x588c42, palette.pine, 0.24) : 0x588c42, seeded(5), 0.3);
  if (shape !== CLIPPED.hare) {
    t.s.surface(SURFACE.timber);
    const top = shape === CLIPPED.spiral ? 0.3 : 0.62;
    const bark = mixHex(palette.bark, palette.wood, 0.3);
    t.ribbon(
      [
        [0, 0, 0],
        [0.004, top * 0.6, 0],
        [0, top, 0],
      ],
      [0.02, 0.018, 0.015],
      bark,
    );
  }
  t.s.surface(SURFACE.leaf);
  const cards = far || solid ? 0 : 1;
  const grain = shape === CLIPPED.hare ? 0.02 : 0.03;
  const body = (skin: Skin, sprays: number, fine = 1): void =>
    lay(
      t,
      skin,
      Math.round((far ? 6 : 10) * fine),
      far ? 3 : Math.round(6 * fine),
      leaf,
      sprays * cards,
      rnd,
      grain,
    );
  if (shape === CLIPPED.rounds) {
    body(egg([0, 0.345, 0], [0.16, 0.12, 0.16]), 58);
    body(egg([0, 0.58, 0], [0.115, 0.095, 0.115]), 34);
    body(egg([0, 0.735, 0], [0.052, 0.054, 0.052]), 12, 0.7);
    if (cards) shoot(t, 0.05, 0.655, 0.03, 0.09, leaf, rnd);
  } else if (shape === CLIPPED.round) {
    body(egg([0, 0.6, 0], [0.18, 0.165, 0.18]), 96, 1.2);
    if (cards) shoot(t, -0.06, 0.745, 0.04, 0.1, leaf, rnd);
  } else if (shape === CLIPPED.spiral) {
    lay(t, spiral(0.19, 0.64, 0.17), far ? 6 : 11, far ? 7 : 21, leaf, 74 * cards, rnd, 0.026);
    if (cards) shoot(t, 0.012, 0.8, 0, 0.07, leaf, rnd);
  } else {
    // The plinth he sits on, his haunches, back, chest and head, two ears up, his feet and a scut.
    body(egg([0, 0.09, 0], [0.172, 0.056, 0.172], 1), 40);
    body(egg([-0.045, 0.225, 0], [0.1, 0.09, 0.085]), 30);
    body(egg([0.035, 0.275, 0], [0.064, 0.1, 0.06]), 18, 0.8);
    body(egg([0.078, 0.387, 0], [0.062, 0.053, 0.05]), 14, 0.8);
    for (const z of [-1, 1]) {
      const ear = egg([0.045, 0.492, z * 0.034], [0.022, 0.082, 0.019]);
      lay(t, ear, far ? 4 : 6, far ? 2 : 4, leaf, 5 * cards, rnd, 0.014);
      if (!far)
        lay(t, egg([0.088, 0.162, z * 0.044], [0.042, 0.024, 0.024]), 6, 3, leaf, 3 * cards, rnd, 0.014);
    }
    if (!far)
      lay(
        t,
        egg([-0.142, 0.2, 0], [0.032, 0.032, 0.032]),
        6,
        3,
        mixHex(leaf, 0xd9e58a, 0.2),
        5 * cards,
        rnd,
        0.016,
      );
    if (cards) shoot(t, -0.09, 0.3, 0.02, 0.05, leaf, rnd);
  }
  return t.build(1);
}

export const clippedBox: Kit = {
  id: 'clipped-box',
  kind: 'nature',
  build: (opts) => {
    const asked = opts?.params?.['shape'];
    const shape =
      typeof asked === 'number' ? Math.min(CLIPPED_SHAPES - 1, Math.max(0, Math.floor(asked))) : 0;
    return clip(shape, opts?.lod === 'low', opts?.params?.['solid'] === 1, opts?.seed ?? 61 + shape * 13);
  },
};
