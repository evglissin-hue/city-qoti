// What climbs: roses over an arch and round a door, wisteria along the eaves, a creeper up the corner of a
// house that goes crimson in October, ivy that does nothing of the kind. Drawn for the crown material, as the hedges are, with the garden's own
// year (fruitTrees.ts says how). Each comes in the few shapes there is something to climb in this valley
// (`CLIMB`), at the size of the thing it climbs, so a street of doors shares one row of the pool; a kit asks for
// one with `ShapeBuilder.plant`.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { GROWS, PLACE, TreeBuilder } from './trees';
import type { Kit } from './types';

/**
 * What there is to climb, as `params.shape`; where there are two, the second is in another color.
 * - `arch`: a rose arch's hoop across x (`ARCH`), from both feet.
 * - `fan`: up a trellis that faces +z, from the trough at its foot.
 * - `left`, `right`: round a door in a wall that faces +z, rooted on that side of it, the wall at z 0.
 * - `arbor`: over the arbor seat.
 * - `corner`: up the corner of a house (x 0, the wall at z 0) and along under its eaves toward +x.
 * - `post`: up a post, and out at the head of it.
 * - `gate`: over the lower, rounder hoop of a garden gate (`GATE`).
 */
export const CLIMB = {
  arch: 0,
  fan: 2,
  left: 4,
  right: 6,
  arbor: 8,
  corner: 9,
  post: 11,
  gate: 12,
} as const;
export const CLIMB_SHAPES = 13;
/** Ivy asks for nothing to climb but a wall: a patch of it `IVY.wide` across and `IVY.high`, in two hands. */
export const IVY = { wide: 0.36, high: 0.86, shapes: 2 } as const;
/** The hoop a rose arch is: half its width, where it springs from and how far it rises over that. */
export const ARCH = { wide: 0.22, spring: 0.42, rise: 0.2 } as const;
/** And the hoop over a garden gate. */
export const GATE = { wide: 0.25, spring: 0.29, rise: 0.25 } as const;

/** One stem of it: a path from the root, its girth, and the way it faces where it lies flat against something. */
interface Strand {
  path: readonly V3[];
  r: number;
  out?: V3;
}

/** The stems of a shape. */
function strandsOf(shape: number, rnd: () => number): Strand[] {
  if (shape < CLIMB.fan || shape === CLIMB.gate) {
    const H = shape === CLIMB.gate ? GATE : ARCH;
    const n = 6;
    const hoop = Array.from({ length: n + 1 }, (_, i): V3 => {
      const a = Math.PI - (i / n) * Math.PI;
      return [Math.cos(a) * H.wide, H.spring + Math.sin(a) * H.rise, 0];
    });
    const [left, right] = [hoop.slice(0, 5), hoop.slice(4).reverse()];
    return [
      { path: [[-H.wide - 0.02, 0, 0.02], [-H.wide, 0.2, 0], ...left], r: 0.066 },
      { path: [[H.wide + 0.02, 0, -0.01], [H.wide, 0.2, 0], ...right], r: 0.06 },
    ];
  }
  const out: V3 = [0, 0, 1];
  if (shape < CLIMB.left)
    return (
      [
        [-0.05, -0.16, 0.6],
        [0.0, 0.0, 0.5],
        [0.05, 0.17, 0.62],
      ] as const
    ).map(([x0, x1, top]) => ({
      path: [
        [x0, 0.08, 0.02],
        [x0 * 0.6 + x1 * 0.5, top * 0.5, 0.028],
        [x1, top * 0.8, 0.028],
        [x1 + x1 * 0.2, top, 0.022],
      ],
      r: 0.07,
      out,
    }));
  if (shape < CLIMB.arbor) {
    // (A door is 0.28 wide and its head at 0.68 wherever a rose is grown round it.)
    const d = shape < CLIMB.right ? -1 : 1;
    const u = 0.195;
    const over = Array.from({ length: 5 }, (_, i): V3 => {
      const a = Math.PI * (i / 4);
      return [d * Math.cos(a) * u, 0.6 + Math.sin(a) * 0.15, 0.03];
    });
    return [
      {
        path: [[d * (u + 0.03), 0, 0.05], [d * u, 0.34, 0.03], ...over, [-d * (u + 0.015), 0.44, 0.03]],
        r: 0.056,
        out,
      },
    ];
  }
  if (shape === CLIMB.arbor)
    return [
      {
        path: [
          [-0.24, 0, -0.02],
          [-0.245, 0.3, -0.02],
          [-0.2, 0.56, -0.02],
          [0, 0.65, -0.02],
          [0.2, 0.56, -0.02],
          [0.245, 0.36, -0.02],
          [0.25, 0.22, -0.02],
        ],
        r: 0.068,
      },
    ];
  if (shape < CLIMB.post)
    return [
      {
        path: [
          [0.05, 0, 0.04],
          [0.045, 0.3, 0.025],
          [0.055, 0.62, 0.025],
          [0.1, 0.86, 0.025],
          [0.3, 0.95 + rnd() * 0.03, 0.03],
          [0.56, 0.93, 0.03],
        ],
        r: 0.062,
        out,
      },
      {
        path: [
          [0.06, 0, 0.04],
          [0.12, 0.26, 0.025],
          [0.13, 0.5, 0.025],
        ],
        r: 0.056,
        out,
      },
    ];
  return [
    {
      path: [
        [0.03, 0, 0.02],
        [0.012, 0.24, 0],
        [-0.01, 0.46, 0],
        [0.04, 0.6, 0],
        [0.13, 0.62, 0],
      ],
      r: 0.052,
    },
  ];
}

/** The stems of a patch of ivy on a wall at z 0: up in the middle, out to both sides near the ground. */
function ivyStrands(shape: number, rnd: () => number): Strand[] {
  const d = shape ? -1 : 1;
  const out: V3 = [0, 0, 1];
  const stem = (r: number, ...path: readonly (readonly [number, number])[]): Strand => ({
    path: path.map(([x, y], i): V3 => [d * (x + (i ? (rnd() - 0.5) * 0.02 : 0)), y, i ? 0.02 : 0.034]),
    r,
    out,
  });
  return [
    stem(0.05, [-0.05, 0], [-0.08, 0.24], [-0.03, 0.46], [-0.07, 0.68], [-0.01, IVY.high - 0.04]),
    stem(0.052, [0, 0], [0.07, 0.17], [0.06, 0.36], [0.11, 0.55], [0.09, 0.66]),
    stem(0.046, [0.05, 0], [0.13, 0.09], [0.16, 0.22], [0.13, 0.34]),
    stem(0.044, [-0.09, 0], [-0.15, 0.13], [-0.16, 0.31]),
  ];
}

interface Sort {
  leaf: number;
  wood: number;
  /** Its flowers, one color a shape, and how they are borne: heads among the leaves, or tassels below them. */
  flower: readonly number[];
  tassels?: boolean;
  /** Leaves to a girth of its length. */
  thick: number;
}
const SORTS: Readonly<Record<'climbing-rose' | 'creeper' | 'ivy' | 'wisteria', Sort>> = {
  'climbing-rose': {
    leaf: 0x6c9a4c,
    wood: 0x86684c,
    flower: [0xec7f9e, 0xfbeedd, 0xf2a35e, 0xc9354e, 0xf6b9c6, 0xe8597c, 0xfbeedd, 0xf2b8a0],
    thick: 4.6,
  },
  creeper: { leaf: 0x66994a, wood: 0x7a6450, flower: [], thick: 6 },
  ivy: { leaf: 0x4c7d42, wood: 0x6f5c4a, flower: [], thick: 3.6 },
  wisteria: { leaf: 0x86ab58, wood: 0x857262, flower: [0xb09ae6, 0xc9b8f2], tassels: true, thick: 3.6 },
};

const mix = (a: V3, b: V3, k: number): V3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Places along a path, `step` apart. */
function walk(path: readonly V3[], step: number): V3[] {
  const out: V3[] = [];
  let over = step * 0.5;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (; over < l; over += step) out.push(mix(a, b, over / l));
    over -= l;
  }
  return out;
}

function climb(
  id: keyof typeof SORTS,
  shape: number,
  far: boolean,
  solid: boolean,
  seed: number,
): BufferGeometry {
  const S = SORTS[id];
  const t = new TreeBuilder();
  t.bake = false;
  const rnd = seeded(seed * 53 + 17);
  const leaf = vary(S.leaf, seeded(shape + 3), 0.5);
  const strands = id === 'ivy' ? ivyStrands(shape, rnd) : strandsOf(shape, rnd);
  const highest = Math.max(...strands.flatMap((s) => s.path.map((p) => p[1])));
  const level = (y: number): number => 0.24 + 0.56 * Math.min(1, y / highest);
  if (solid) {
    t.s.surface(SURFACE.leaf);
    for (const s of strands)
      for (const p of walk(s.path, s.r * 2))
        t.s.blob(p[0], p[1], p[2], s.r, s.r, s.r * (s.out ? 0.6 : 1), leaf, 0);
    return t.build(1);
  }
  // The stems, brown and a little twisted, bare from January to April.
  t.s.surface(SURFACE.timber);
  if (!far)
    for (const s of strands)
      t.ribbon(
        s.path.map((p, i) => [p[0] + (i ? (rnd() - 0.5) * 0.02 : 0), p[1], p[2]] as V3),
        s.path.map((_, i) => (id === 'wisteria' ? 0.017 : 0.012) * (1 - (0.7 * i) / s.path.length)),
        S.wood,
        { top: mixHex(S.wood, palette.leaf, 0.3) },
      );
  t.s.surface(SURFACE.leaf);
  for (const s of strands) {
    // Which way a place on it can look: all round a rope of it, or out of the wall.
    const look = (): V3 => {
      const a = rnd() * Math.PI * 2;
      const up = 0.55 * (rnd() * 1.5 - 0.4);
      if (!s.out) return [Math.cos(a), up, Math.sin(a)];
      return [Math.cos(a) * 0.62, up, 0.75 + 0.25 * rnd()];
    };
    // (Thick in one place and thin in the next: nobody grows a rope.)
    const waves = [rnd() * 6.28, rnd() * 6.28];
    const girth = (p: V3): number =>
      s.r *
      (1 + 0.24 * Math.sin((p[0] + p[1]) * 13 + waves[0]!) + 0.16 * Math.sin((p[0] - p[1]) * 23 + waves[1]!));
    const at = (p: V3, n: V3, k: number): V3 => {
      const l = Math.hypot(...n);
      const q = (girth(p) * k) / l;
      return [
        p[0] + n[0] * q,
        p[1] + n[1] * q,
        p[2] + n[2] * (s.out ? (s.r * Math.min(k, 1.5) * 0.62) / l : q),
      ];
    };
    const spots = walk(s.path, s.r * (far ? 2.9 : 1.25)).filter((p) => p[1] > 0.05);
    for (const [i, p] of spots.entries()) {
      const hex = vary(mixHex(leaf, rnd() < 0.5 ? 0xb5c653 : 0x3f7a4a, 0.05 + 0.12 * rnd()), rnd, 0.6);
      if (far || i % 2 === 0)
        t.card({
          p,
          n: s.out ? [0, 0.35, 0.94] : [0, 1, 0],
          hex,
          w: s.r * (far ? 3 : 1.9),
          h: s.r * (far ? 3 : 1.9),
          place: far ? PLACE.puff : PLACE.nearPuff,
          grows: GROWS.leaf,
          level: level(p[1]) - 0.1,
        });
      if (far) continue;
      const n = Math.floor(S.thick * (0.8 + 0.4 * rnd()));
      for (let k = 0; k < n; k++) {
        const out = look();
        // (One in six has let go and leans out for something else to hold.)
        t.card({
          p: at(
            [p[0] + (rnd() - 0.5) * s.r, p[1] + (rnd() - 0.5) * s.r, p[2]],
            out,
            rnd() < 0.16 ? 1.5 : 0.8,
          ),
          n: out,
          hex: vary(hex, rnd, 0.6),
          w: 0.074 + 0.02 * rnd(),
          h: 0.074 + 0.02 * rnd(),
          place: PLACE.spray,
          grows: GROWS.leaf,
          level: level(p[1]),
          lobe: { c: p, r: s.r },
        });
      }
      if (i % 3 === 1)
        t.card({
          p: [p[0], p[1] + 0.01, p[2] + (s.out ? 0.02 : 0)],
          n: s.out ? [0, 0.3, 0.95] : [0, 1, 0],
          hex: vary(mixHex(S.wood, 0xb09a88, 0.4), rnd, 0.8),
          w: s.r * 1.5,
          h: s.r * 1.5,
          place: PLACE.twigs,
          grows: GROWS.twig,
          level: 0.5,
        });
    }
    if (!S.flower.length) continue;
    const flower = S.flower[shape % S.flower.length]!;
    const long = shape >= CLIMB.corner && shape < CLIMB.post;
    const heads = walk(s.path, far ? 0.24 : S.tassels ? 0.085 : long ? 0.07 : 0.05).filter(
      (p) => p[1] > 0.14,
    );
    for (const p of heads) {
      const out = look();
      const q = at(p, S.tassels ? [out[0] * 0.5, -0.5, s.out ? 0.9 : out[2]] : out, s.out ? 1.5 : 1.25);
      const bloom = (c: V3, size: number, tone: number): void => {
        t.card({
          p: c,
          n: s.out ? [out[0] * 0.3, 0.4, 0.9] : out,
          hex: vary(mixHex(flower, 0xffffff, tone), rnd, 0.5),
          w: size,
          h: size * (S.tassels ? 1 : 0.86),
          place: PLACE.puff,
          grows: GROWS.petal,
          level: 0.55 + 0.35 * level(p[1]),
          lobe: { c, r: size },
        });
      };
      if (!S.tassels) bloom(q, far ? 0.13 : 0.054 + 0.026 * rnd(), 0.16 * rnd());
      else {
        const hangs = 0.1 + 0.07 * rnd();
        const n = far ? 1 : 3;
        for (let k = 0; k < n; k++)
          bloom(
            [q[0], q[1] - (hangs * (k + 0.4)) / n, q[2]],
            far ? 0.13 : 0.075 - 0.016 * k,
            0.24 - 0.12 * k,
          );
      }
    }
  }
  return t.build(1);
}

const climber = (id: keyof typeof SORTS): Kit => ({
  id,
  kind: 'nature',
  build: (opts) => {
    const asked = opts?.params?.['shape'];
    const shapes = id === 'ivy' ? IVY.shapes : CLIMB_SHAPES;
    const shape = typeof asked === 'number' ? Math.min(shapes - 1, Math.max(0, Math.floor(asked))) : 0;
    return climb(
      id,
      shape,
      opts?.lod === 'low',
      opts?.params?.['solid'] === 1,
      opts?.seed ?? 61 + shape * 13,
    );
  },
});

export const climbingRose = climber('climbing-rose');
export const creeper = climber('creeper');
export const ivy = climber('ivy');
export const wisteria = climber('wisteria');
