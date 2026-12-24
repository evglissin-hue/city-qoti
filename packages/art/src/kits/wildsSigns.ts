// What the river, the wood and the hill leave in autumn where they mean to do something at midwinter
// (docs/spec/23-two-at-the-table.md, 7): the river stakes of light, the wood things that are only just coming
// up, the hill chips of itself. The client's own layer sets them out on the very tiles
// (render/layers/wilds.ts), beside what it draws flat on the ground: tracks, seams, a ring in the grass.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit } from './types';

const TAU = Math.PI * 2;

/** Light, as the river keeps it: nearly white at the heart, the blue of thin ice at the rim. */
const ICE_CORE = [0.93, 0.99, 1] as const;
const ICE_RIM = [0.56, 0.84, 0.97] as const;

/**
 * A stake of ice-pale light standing in the ground: a thin spindle of it, bright at the heart and gone at the
 * tip, in a sheath of its own glow. About `tall` high, its foot at the origin. Colors carry their own alpha
 * (four to a vertex); it is drawn unlit.
 */
export function lightStake(seed: number, tall = 0.6): BufferGeometry {
  const rnd = seeded(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const lean = (rnd() - 0.5) * 0.14;
  const leanZ = (rnd() - 0.5) * 0.14;
  /** Rings of the spindle: height, half width, and how solid the light is there. */
  const shell = (
    rings: readonly (readonly [h: number, r: number, a: number])[],
    rgb: readonly [number, number, number],
    sides: number,
  ): void => {
    const at = (ring: number, k: number): [number, number, number] => {
      const [h, r] = rings[ring]!;
      const t = (k / sides) * TAU;
      return [Math.cos(t) * r + lean * h, h * tall, Math.sin(t) * r + leanZ * h];
    };
    const put = (ring: number, k: number): void => {
      pos.push(...at(ring, k));
      col.push(...rgb, rings[ring]![2]);
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        put(i, k);
        put(i + 1, k);
        put(i + 1, k + 1);
        put(i, k);
        put(i + 1, k + 1);
        put(i, k + 1);
      }
  };
  shell(
    [
      [0, 0.05, 0],
      [0.08, 0.062, 0.34],
      [0.5, 0.045, 0.2],
      [1.05, 0.012, 0],
    ],
    ICE_RIM,
    6,
  );
  shell(
    [
      [0, 0.012, 0.5],
      [0.1, 0.021, 0.98],
      [0.55, 0.014, 0.86],
      [1, 0.002, 0.1],
    ],
    ICE_CORE,
    4,
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.computeBoundingSphere();
  return g;
}

/** A leaf lying off a stem: a lozenge with a fold down it, `long` by `wide`, looking along `a` and tipped up by `up`. */
function leaf(
  s: ShapeBuilder,
  at: V3,
  a: number,
  long: number,
  wide: number,
  up: number,
  hex: number,
  tip = mixHex(hex, 0xffffff, 0.2),
): void {
  const [c, d] = [Math.cos(a), Math.sin(a)];
  const mid = (t: number, w: number, drop: number): V3 => [
    at[0] + c * long * t - d * w,
    at[1] + up * long * t - drop,
    at[2] + d * long * t + c * w,
  ];
  const end = mid(1, 0, 0);
  for (const side of [-1, 1]) {
    const e = mid(0.52, wide * side, wide * 0.3);
    s.triC(at, e, end, hex, hex, tip, [0, 1, 0]);
  }
}

/** A tree in its first autumn: a stem, two seed leaves and two of its own, and the shell it came out of. */
export const seedling: Kit = {
  id: 'seedling',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 81);
    const s = new ShapeBuilder(opts?.lod);
    const tall = 0.13 + rnd() * 0.06;
    const lean: V3 = [(rnd() - 0.5) * 0.05, tall, (rnd() - 0.5) * 0.05];
    s.surface(SURFACE.timber);
    beam(s, [0, 0, 0], lean, 0.009, 0x9c7a4e);
    s.surface(SURFACE.leaf);
    const turn = rnd() * TAU;
    for (let k = 0; k < 2; k++) {
      leaf(
        s,
        [lean[0] * 0.6, tall * 0.62, lean[2] * 0.6],
        turn + k * Math.PI,
        0.07,
        0.026,
        0.15,
        vary(0x8fbf55, rnd, 1),
      );
      leaf(s, lean, turn + Math.PI / 2 + k * Math.PI, 0.1, 0.034, 0.42, vary(0xa9cf5c, rnd, 1.2), 0xe0e889);
    }
    leaf(s, lean, turn + 0.6, 0.06, 0.02, 1.2, 0xc8dd77);
    s.surface(SURFACE.timber);
    s.blob(0.05, 0.012, 0.03, 0.02, 0.014, 0.016, 0xa9764a, 0, rnd);
    return s.build();
  },
};

/** One runner of bramble, over the fence and down again: it roots where it lands. Goes along +x from the origin. */
export const brambleShoot: Kit = {
  id: 'bramble-shoot',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 82);
    const s = new ShapeBuilder(opts?.lod);
    const long = 0.46 + rnd() * 0.16;
    const high = 0.17 + rnd() * 0.07;
    const sway = (rnd() - 0.5) * 0.24;
    const at = (t: number): V3 => [long * t, high * 4 * t * (1 - t) * (1 - 0.25 * t), sway * t * t];
    const steps = 6;
    s.surface(SURFACE.timber);
    for (let k = 0; k < steps; k++) beam(s, at(k / steps), at((k + 1) / steps), 0.011 - k * 0.0011, 0x8f4f4a);
    s.surface(SURFACE.leaf);
    for (let k = 1; k <= steps; k++) {
      const p = at((k - 0.3) / steps);
      const a = (k % 2 ? 1 : -1) * (1.0 + rnd() * 0.4) + sway;
      const hex = vary(k > 4 ? 0x9fbf57 : k % 3 === 0 ? 0xb8763f : 0x6f9a48, rnd, 1.2);
      const size = 0.085 - k * 0.005;
      for (const turn of [-0.75, 0, 0.75]) leaf(s, p, a + turn, size, size * 0.36, 0.28, hex);
    }
    return s.build();
  },
};

/** A cluster of honey fungus: it comes up round a tree the autumn before the tree comes down. */
export const honeyFungus: Kit = {
  id: 'honey-fungus',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 83);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.plain);
    const n = 6 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + rnd() * 0.5;
      const d = 0.02 + 0.075 * Math.sqrt(k / n);
      const r = 0.03 + rnd() * 0.024 - d * 0.1;
      const h = 0.05 + rnd() * 0.05 * (1 - d * 6);
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      beam(s, [x * 0.5, 0, z * 0.5], [x, h, z], r * 0.26, 0xe9d9b4);
      s.blob(x, h, z, r, r * 0.52, r, vary(0xd99a4a, rnd, 1), 1, rnd, 0.06, 0xf0c57c);
    }
    return s.build();
  },
};

/** Slivers of pale stone the ground has pushed up on edge. */
export const stoneChips: Kit = {
  id: 'stone-chips',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 84);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.stone);
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const a = rnd() * TAU;
      const d = k === 0 ? 0 : 0.05 + rnd() * 0.08;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      const h = 0.05 + rnd() * (k === 0 ? 0.08 : 0.035);
      const w = 0.03 + rnd() * 0.025;
      const t = rnd() * TAU;
      const [c, e] = [Math.cos(t), Math.sin(t)];
      const hex = vary(0xc6c0b4, rnd, 0.6);
      const lean = (rnd() - 0.5) * 0.05;
      const foot = (u: number, v: number): V3 => [
        x + c * w * u - e * w * 0.42 * v,
        0,
        z + e * w * u + c * w * 0.42 * v,
      ];
      const top: V3 = [x + lean, h, z + lean * 0.6];
      const ring: V3[] = [foot(-1, -0.4), foot(0.1, -1), foot(1, 0.2), foot(0, 1)];
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        s.tri(p, q, top, i % 2 ? hex : mixHex(hex, 0x000000, 0.12), [
          (p[0] + q[0]) / 2 - x,
          0.3,
          (p[2] + q[2]) / 2 - z,
        ]);
      });
    }
    return s.build();
  },
};
