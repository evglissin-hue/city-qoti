// What things are kept in: casks with a belly to them, slatted crates one can see into, sacks that
// slump. The cask and the crate here are the ones every yard, shop front, cart and wharf has; the two
// decor pieces made of them have three looks each, so no two stacks along a street are one stack.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, cut, globe, lathe, off, tone, unit } from './handwork';
import { lookOf } from './seats';
import type { Kit } from './types';

const TAU = Math.PI * 2;

/** How a cask swells: its radius along its length, from one head to the other (shares of its widest). */
const BELLY: readonly (readonly [number, number])[] = [
  [0, 0.83],
  [0.24, 0.965],
  [0.5, 1],
  [0.76, 0.965],
  [1, 0.83],
];

export interface CaskOptions {
  /** Staves (sides); fewer for one of a dozen in a yard. */
  staves?: number;
  /** Which way its length runs from its foot: up, unless it lies on its side. */
  axis?: V3;
  /** What shows inside when its head is off: water, apples' red, dark. */
  open?: number;
  hoops?: number;
  /** A bung in its side, where a lying cask is filled. */
  bung?: boolean;
}

/**
 * A cask standing (or lying) with its foot's middle at `p`: staves each of their own piece of oak, iron
 * hoops driven on toward the belly, and a head set down inside the chime.
 */
export function cask(
  s: ShapeBuilder,
  p: V3,
  r: number,
  h: number,
  wood: number,
  rnd: () => number,
  o: CaskOptions = {},
): void {
  const { staves = 10, axis = [0, 1, 0], open, hoops = 4, bung = false } = o;
  const f = unit(axis);
  const u = unit(Math.abs(f[1]) < 0.9 ? [f[2], 0, -f[0]] : [1, 0, 0]);
  const v: V3 = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
  const t0 = rnd() * TAU;
  const at = (j: number, rr: number, t: number): V3 => {
    const a = t0 + (j / staves) * TAU;
    return off(off(off(p, f, t * h), u, Math.cos(a) * rr), v, Math.sin(a) * rr);
  };
  const out = (j: number): V3 => {
    const a = t0 + ((j + 0.5) / staves) * TAU;
    return [
      u[0] * Math.cos(a) + v[0] * Math.sin(a),
      u[1] * Math.cos(a) + v[1] * Math.sin(a),
      u[2] * Math.cos(a) + v[2] * Math.sin(a),
    ];
  };
  const was = s.currentSurface;
  s.surface(SURFACE.woodGrain);
  const back: V3 = [-f[0], -f[1], -f[2]];
  for (let j = 0; j < staves; j++) {
    const c = tone(vary(wood, rnd, 0.9), (rnd() - 0.55) * 0.22);
    const n = out(j);
    for (let k = 0; k + 1 < BELLY.length; k++) {
      const [[a, ra], [b, rb]] = [BELLY[k]!, BELLY[k + 1]!];
      const tilt = ((ra - rb) * r) / ((b - a) * h);
      s.quad(
        at(j, ra * r, a),
        at(j + 1, ra * r, a),
        at(j + 1, rb * r, b),
        at(j, rb * r, b),
        c,
        off(n, f, tilt),
      );
    }
    // The chime, worn pale, and the head let in below it.
    const [rim, well] = [BELLY[4]![1] * r, BELLY[4]![1] * r * 0.84];
    const deep = 1 - (open === undefined ? 0.045 : 0.14);
    s.quad(at(j, rim, 1), at(j + 1, rim, 1), at(j + 1, well, 1), at(j, well, 1), tone(c, 0.34), f);
    s.quad(at(j, well, 1), at(j + 1, well, 1), at(j + 1, well, deep), at(j, well, deep), tone(c, -0.3), [
      -n[0],
      -n[1],
      -n[2],
    ]);
    // Its head is three boards.
    const board = Math.floor(((Math.cos(t0 + ((j + 0.5) / staves) * TAU) + 1) / 2) * 2.99);
    s.tri(
      off(p, f, deep * h),
      at(j, well, deep),
      at(j + 1, well, deep),
      open ?? tone(wood, [0.06, 0.2, 0.1][board]!),
      f,
    );
    if (Math.abs(f[1]) < 0.9)
      s.tri(
        p,
        at(j, BELLY[0]![1] * r, 0),
        at(j + 1, BELLY[0]![1] * r, 0),
        tone(wood, [0.02, 0.16, 0.08][board]!),
        back,
      );
  }
  s.surface(SURFACE.wroughtIron);
  const iron = palette.metal;
  const places = hoops >= 4 ? [0.06, 0.27, 0.68, 0.89] : [0.1, 0.84];
  for (const t of places) {
    const w = 0.052;
    const girth = (q: number): number => {
      let k = 0;
      while (k + 2 < BELLY.length && BELLY[k + 1]![0] < q) k++;
      const [[a, ra], [b, rb]] = [BELLY[k]!, BELLY[k + 1]!];
      return (ra + ((rb - ra) * (q - a)) / (b - a)) * r + 0.0026;
    };
    for (let j = 0; j < staves; j++) {
      const n = out(j);
      s.quad(
        at(j, girth(t), t),
        at(j + 1, girth(t), t),
        at(j + 1, girth(t + w), t + w),
        at(j, girth(t + w), t + w),
        j % 3 ? iron : tone(iron, 0.14),
        n,
      );
    }
  }
  if (bung) {
    s.surface(SURFACE.woodGrain);
    const up = off(off(p, f, h * 0.5), [0, 1, 0], r * 1.0);
    lathe(
      s,
      [
        [0.011, up[1] - 0.004, tone(wood, -0.35)],
        [0.01, up[1] + 0.008, tone(wood, 0.3)],
        [0, up[1] + 0.009, tone(wood, 0.3)],
      ],
      5,
      { x: up[0], z: up[2] },
    );
  }
  s.surface(was);
}

/** The same cask from afar: a drum that swells, and the band of its iron. */
export function caskFar(
  s: ShapeBuilder,
  p: V3,
  r: number,
  h: number,
  wood: number,
  axis: V3 = [0, 1, 0],
): void {
  const was = s.currentSurface;
  s.surface(SURFACE.woodGrain);
  if (axis[1] > 0.9) {
    farCylinder(s, p[0], p[2], r * 0.86, r, p[1], p[1] + h * 0.5, wood, 6, 0, false);
    farCylinder(s, p[0], p[2], r, r * 0.86, p[1] + h * 0.5, p[1] + h, tone(wood, 0.08), 6);
  } else {
    const f = unit(axis);
    const u = unit([f[2], 0, -f[0]]);
    const n = 6;
    const at = (j: number, t: number, k: number): V3 => {
      const a = (j / n) * TAU;
      return off(off(off(p, f, t * h), u, Math.cos(a) * r * k), [0, 1, 0], Math.sin(a) * r * k);
    };
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * TAU;
      const o = off([u[0] * Math.cos(a), 0, u[2] * Math.cos(a)], [0, 1, 0], Math.sin(a));
      s.quad(
        at(j, 0, 0.88),
        at(j + 1, 0, 0.88),
        at(j + 1, 1, 0.88),
        at(j, 1, 0.88),
        tone(wood, 0.1 * o[1]),
        o,
      );
      s.tri(off(p, f, h), at(j, 1, 0.88), at(j + 1, 1, 0.88), tone(wood, 0.16), f);
      s.tri(p, at(j, 0, 0.88), at(j + 1, 0, 0.88), tone(wood, 0.16), [-f[0], 0, -f[2]]);
    }
  }
  s.surface(was);
}

// --- Crates ----------------------------------------------------------------------------------------

/** What a crate holds: a heap of `hex` lumps of radius `r`, or straw. */
export type Load = 'apples' | 'cabbages' | 'pears' | 'bottles' | 'straw' | 'shut';
/** A place in a crate's mouth: x across it, y up from its foot, z deep. */
export type InCrate = (x: number, y: number, z: number) => V3;
/** A load somebody else knows how to lay: the crate's own frame, half its mouth, the height it lies at. */
export type Lay = (at: InCrate, w: number, d: number, y: number) => void;

/**
 * A slatted crate with its foot's middle at `c`, half as wide as `w`, as deep as `d` and `h` high, turned
 * `turn` radians: corner posts, slats with a gap between them one can see the dark through, and its load
 * heaped above the rim.
 */
export function crate(
  s: ShapeBuilder,
  c: V3,
  [w, h, d]: readonly [number, number, number],
  turn: number,
  wood: number,
  load: Load | Lay,
  rnd: () => number,
): void {
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const at = (x: number, y: number, z: number): V3 => [
    c[0] + x * ct - z * st,
    c[1] + y,
    c[2] + x * st + z * ct,
  ];
  const dir = (x: number, y: number, z: number): V3 => [x * ct - z * st, y, x * st + z * ct];
  const was = s.currentSurface;
  s.surface(SURFACE.woodGrain);
  const t = 0.0075;
  const rows = Math.max(2, Math.round(h / 0.05));
  const slat = (h - 0.006 * (rows - 1)) / rows;
  // The dark inside, seen between the slats.
  const dark = tone(wood, -0.6);
  for (const [x, z, n] of [
    [w - t, 0, [1, 0, 0]],
    [-w + t, 0, [-1, 0, 0]],
    [0, d - t, [0, 0, 1]],
    [0, -d + t, [0, 0, -1]],
  ] as [number, number, V3][]) {
    const side = x !== 0;
    const [p, q] = side
      ? [at(x, 0.004, -d + t), at(x, 0.004, d - t)]
      : [at(-w + t, 0.004, z), at(w - t, 0.004, z)];
    s.quad(p, q, [q[0], c[1] + h - 0.01, q[2]], [p[0], c[1] + h - 0.01, p[2]], dark, dir(...n));
  }
  for (let r = 0; r < rows; r++) {
    const y = r * (slat + 0.006) + slat / 2;
    for (const [a, b, n] of [
      [
        [-w, d],
        [w, d],
        [0, 0, 1],
      ],
      [
        [w, -d],
        [-w, -d],
        [0, 0, -1],
      ],
      [
        [w, d],
        [w, -d],
        [1, 0, 0],
      ],
      [
        [-w, -d],
        [-w, d],
        [-1, 0, 0],
      ],
    ] as [[number, number], [number, number], V3][]) {
      const c0 = vary(wood, rnd, 1.1);
      const slip = (rnd() - 0.5) * 0.004;
      const [p0, p1] = [at(a[0], y - slat / 2 + slip, a[1]), at(b[0], y - slat / 2 - slip, b[1])];
      const [q0, q1] = [at(a[0], y + slat / 2 + slip, a[1]), at(b[0], y + slat / 2 - slip, b[1])];
      const face = dir(...n);
      s.quad(p0, p1, q1, q0, c0, face);
      // The slat's own thickness along its top edge, worn.
      s.quad(q0, q1, off(q1, face, -t), off(q0, face, -t), tone(c0, 0.34), [0, 1, 0]);
    }
  }
  const post = tone(wood, -0.22);
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    bar(s, at(x * (w + 0.001), 0, z * (d + 0.001)), at(x * (w + 0.001), h + 0.004, z * (d + 0.001)), post, {
      w: 0.017,
      h: 0.017,
      up: dir(0, 0, 1),
      soft: 0,
      open: 'a',
      end: tone(wood, 0.3),
    });
  if (load === 'shut') {
    for (let i = 0; i < 3; i++) {
      const z = -d + ((i + 0.5) * 2 * d) / 3;
      bar(s, at(-w - 0.004, h + 0.004, z), at(w + 0.004, h + 0.004, z), vary(wood, rnd, 1), {
        w: (2 * d) / 3 - 0.003,
        h: 0.009,
        up: [0, 1, 0],
        wear: 0.3,
      });
    }
    s.surface(was);
    return;
  }
  s.quad(
    at(-w + t, h * 0.72, -d + t),
    at(w - t, h * 0.72, -d + t),
    at(w - t, h * 0.72, d - t),
    at(-w + t, h * 0.72, d - t),
    load === 'straw' ? 0xd9bf74 : dark,
    [0, 1, 0],
  );
  if (typeof load === 'function') load(at, w - 0.014, d - 0.014, h * 0.72);
  else heap(s, at, [w - 0.018, d - 0.018], h * 0.74, load, rnd);
  s.surface(was);
}

/** Lumps heaped in a crate's mouth, or the necks of bottles in straw. */
export function heap(
  s: ShapeBuilder,
  at: (x: number, y: number, z: number) => V3,
  [w, d]: readonly [number, number],
  y: number,
  load: Exclude<Load, 'shut'>,
  rnd: () => number,
): void {
  s.surface(SURFACE.plain);
  if (load === 'straw' || load === 'bottles') {
    for (let i = 0; i < 9; i++) {
      const [x, z, a] = [(rnd() - 0.5) * 1.8 * w, (rnd() - 0.5) * 1.8 * d, rnd() * TAU];
      const [p, q] = [
        at(x, y, z),
        at(x + Math.cos(a) * 0.05, y + 0.012 + rnd() * 0.03, z + Math.sin(a) * 0.05),
      ];
      const n: V3 = [-Math.sin(a), 0.5, Math.cos(a)];
      const c = vary(0xe3c97e, rnd, 1.4);
      s.tri(p, off(p, [Math.sin(a), 0, -Math.cos(a)], 0.009), q, c, n);
      s.tri(p, off(p, [Math.sin(a), 0, -Math.cos(a)], 0.009), q, c, [-n[0], n[1], -n[2]]);
    }
    if (load === 'straw') return;
    for (const [x, z] of [
      [-0.5, -0.45],
      [0.5, -0.4],
      [-0.45, 0.5],
      [0.48, 0.46],
    ] as const) {
      const p = at(x * w, y, z * d);
      const glass = rnd() < 0.5 ? 0x5f8a62 : 0x7a5a3c;
      lathe(
        s,
        [
          [0.0145, p[1], glass],
          [0.0145, p[1] + 0.022, tone(glass, 0.12)],
          [0.006, p[1] + 0.036, glass],
          [0.006, p[1] + 0.056, tone(glass, 0.2)],
          [0.007, p[1] + 0.056, 0xc9a878],
          [0, p[1] + 0.064, 0xc9a878],
        ],
        6,
        { x: p[0], z: p[2] },
      );
    }
    return;
  }
  const [r, body, top] = (
    {
      apples: [0.0205, palette.apple, 0xe9c05a],
      cabbages: [0.036, 0x9dbb72, 0xcfe0a4],
      pears: [0.0215, 0xc9bd5a, 0xe6d98a],
    } as const
  )[load];
  const [nx, nz] = [
    Math.max(1, Math.floor((2 * w) / (r * 1.9))),
    Math.max(1, Math.floor((2 * d) / (r * 1.9))),
  ];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const [x, z] = [((i + 0.5) / nx - 0.5) * 2 * w, ((j + 0.5) / nz - 0.5) * 2 * d];
      const crown = 1 - Math.max(Math.abs(x) / w, Math.abs(z) / d);
      const p = at(
        x + (rnd() - 0.5) * r * 0.4,
        y + r * 0.4 + crown * r * 1.1 + rnd() * r * 0.3,
        z + (rnd() - 0.5) * r * 0.4,
      );
      const k = 0.9 + rnd() * 0.2;
      const c = vary(rnd() < 0.24 ? mixHex(body, top, 0.6) : body, rnd, 1.2);
      globe(s, p[0], p[1], p[2], r * k, 0.92, c, mixHex(c, top, 0.45), load === 'cabbages' ? 7 : 5, true);
    }
}

/** The heap from afar: one low lump of the load's color. */
function heapFar(s: ShapeBuilder, c: V3, w: number, h: number, d: number, load: Load): void {
  if (load === 'shut') return;
  const hex = {
    apples: palette.apple,
    cabbages: 0x9dbb72,
    pears: 0xc9bd5a,
    bottles: 0x6f8a66,
    straw: 0xdcc27a,
  }[load];
  s.surface(SURFACE.plain);
  farBox(
    s,
    c[0] - w * 0.8,
    c[1] + h * 0.9,
    c[2] - d * 0.8,
    c[0] + w * 0.8,
    c[1] + h * 1.12,
    c[2] + d * 0.8,
    hex,
    'b',
  );
}

// --- The two pieces --------------------------------------------------------------------------------

export const STORE_LOOKS = 3;

interface Stood {
  p: V3;
  r: number;
  h: number;
  axis?: V3;
  open?: number;
  bung?: boolean;
}

/** Three ways barrels are left: two and a small one standing, one on its side in a cradle, a rick of three. */
const BARREL_LOOKS: readonly (readonly Stood[])[] = [
  [
    { p: [-0.075, 0, 0.012], r: 0.08, h: 0.2 },
    { p: [0.092, 0, 0.05], r: 0.077, h: 0.192, open: 0x8fc6cb },
    { p: [0.028, 0, -0.1], r: 0.062, h: 0.15 },
  ],
  [
    { p: [-0.1, 0, -0.02], r: 0.078, h: 0.196 },
    { p: [0.09, 0.098, -0.115], r: 0.078, h: 0.21, axis: [0.06, 0, 1], bung: true },
    { p: [-0.05, 0, 0.128], r: 0.05, h: 0.12, open: 0xb95a40 },
  ],
  [
    { p: [-0.082, 0.082, -0.105], r: 0.077, h: 0.205, axis: [0.02, 0, 1] },
    { p: [0.082, 0.082, -0.1], r: 0.077, h: 0.205, axis: [-0.03, 0, 1] },
    { p: [0, 0.214, -0.098], r: 0.074, h: 0.2, axis: [0.015, 0, 1], bung: true },
  ],
];

export const barrels: Kit = {
  id: 'barrels',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, STORE_LOOKS);
    const rnd = seeded((opts?.seed ?? 4) + look * 23);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const oak = palette.wood;
    for (const [i, b] of BARREL_LOOKS[look]!.entries()) {
      const wood = vary([oak, 0xa07a54, 0xbd9468][(i + look) % 3]!, rnd, 0.8);
      s.levels(
        () =>
          cask(s, b.p, b.r, b.h, wood, rnd, {
            staves: i === 2 && look !== 2 ? 9 : 11,
            ...(b.axis ? { axis: b.axis } : {}),
            ...(b.open === undefined ? {} : { open: b.open }),
            ...(b.bung ? { bung: true } : {}),
          }),
        () => caskFar(s, b.p, b.r, b.h, wood, b.axis),
      );
    }
    // What the lying ones lie on: a cradle, or two bearers with wedges.
    s.surface(SURFACE.woodGrain);
    if (look === 1)
      s.nearOnly(() => {
        for (const z of [-0.07, 0.05])
          cut(
            s,
            [
              [-0.085, 0],
              [0.085, 0],
              [0.085, 0.052],
              [0.05, 0.034],
              [0, 0.024],
              [-0.05, 0.034],
              [-0.085, 0.052],
            ],
            [0.094, 0, z],
            [1, 0, 0],
            [0, 1, 0],
            0.022,
            palette.timber,
          );
      });
    if (look === 2)
      s.nearOnly(() => {
        for (const z of [-0.066, 0.062]) {
          bar(s, [-0.19, 0.0085, z], [0.19, 0.0085, z], palette.timber, {
            w: 0.026,
            h: 0.017,
            wear: 0.2,
            noBase: true,
          });
          for (const d of [-1, 1])
            cut(
              s,
              [
                [0, 0],
                [0.036, 0],
                [0.036, 0.034],
              ],
              [d * 0.176 - d * 0.036 * 0, 0.016, z],
              [-d, 0, 0],
              [0, 1, 0],
              0.022,
              tone(palette.timber, 0.14),
            );
        }
      });
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

interface Boxed {
  c: V3;
  size: readonly [number, number, number];
  turn: number;
  load: Load;
}

const CRATE_LOOKS: readonly (readonly Boxed[])[] = [
  [
    { c: [-0.062, 0, 0.004], size: [0.084, 0.128, 0.078], turn: 0.05, load: 'shut' },
    { c: [0.106, 0, 0.028], size: [0.062, 0.104, 0.068], turn: -0.16, load: 'cabbages' },
    { c: [-0.054, 0.142, -0.004], size: [0.066, 0.086, 0.06], turn: 0.24, load: 'apples' },
  ],
  [
    { c: [-0.08, 0, 0.012], size: [0.07, 0.1, 0.082], turn: -0.08, load: 'pears' },
    { c: [0.076, 0, -0.012], size: [0.074, 0.126, 0.074], turn: 0.1, load: 'shut' },
    { c: [0.082, 0.14, -0.016], size: [0.058, 0.074, 0.056], turn: -0.2, load: 'bottles' },
  ],
  [
    { c: [0.004, 0, -0.026], size: [0.092, 0.092, 0.066], turn: 0.02, load: 'shut' },
    { c: [-0.012, 0.106, -0.03], size: [0.08, 0.082, 0.06], turn: 0.13, load: 'cabbages' },
    { c: [0.064, 0, 0.11], size: [0.062, 0.076, 0.048], turn: -0.3, load: 'apples' },
  ],
];

export const crates: Kit = {
  id: 'crates',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, STORE_LOOKS);
    const rnd = seeded((opts?.seed ?? 6) + look * 29);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    for (const [i, b] of CRATE_LOOKS[look]!.entries()) {
      const wood = vary([0xc6a071, palette.wood, 0xa98c68][(i + look) % 3]!, rnd, 0.8);
      s.levels(
        () => crate(s, b.c, b.size, b.turn, wood, b.load, rnd),
        () => {
          const [w, h, d] = b.size;
          s.surface(SURFACE.woodGrain);
          const [ct, st] = [Math.cos(b.turn), Math.sin(b.turn)];
          const at = (x: number, y: number, z: number): V3 => [
            b.c[0] + x * ct - z * st,
            b.c[1] + y,
            b.c[2] + x * st + z * ct,
          ];
          for (const [p, q, n] of [
            [
              [-w, d],
              [w, d],
              [0, 1],
            ],
            [
              [w, -d],
              [-w, -d],
              [0, -1],
            ],
            [
              [w, d],
              [w, -d],
              [1, 0],
            ],
            [
              [-w, -d],
              [-w, d],
              [-1, 0],
            ],
          ] as [[number, number], [number, number], [number, number]][])
            s.quad(
              at(p[0], 0, p[1]),
              at(q[0], 0, q[1]),
              at(q[0], h, q[1]),
              at(p[0], h, p[1]),
              tone(wood, -0.06),
              [n[0] * ct - n[1] * st, 0, n[0] * st + n[1] * ct],
            );
          s.quad(
            at(-w, h, -d),
            at(w, h, -d),
            at(w, h, d),
            at(-w, h, d),
            b.load === 'shut' ? tone(wood, 0.16) : tone(wood, -0.4),
            [0, 1, 0],
          );
          heapFar(s, b.c, w * 0.92, h, d * 0.92, b.load);
        },
      );
    }
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- Sacks -----------------------------------------------------------------------------------------

/**
 * A sack standing at (x, y, z), `r` round and `h` high: slumped on its foot, creased at the waist, tied at
 * the neck with its ears out. `open` shows what is in it over a rolled rim instead.
 */
export function sack(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  hex: number,
  rnd: () => number,
  open?: number,
): void {
  const n = 7;
  const t0 = rnd() * TAU;
  const lean = [(rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.22] as const;
  const lump = Array.from({ length: n }, () => 0.9 + rnd() * 0.2);
  const profile: readonly (readonly [number, number, number])[] =
    open === undefined
      ? [
          [0.86, 0, -0.16],
          [1.06, 0.16, -0.04],
          [1, 0.42, 0.04],
          [0.8, 0.68, 0.1],
          [0.34, 0.86, -0.12],
          [0.42, 1, 0.2],
        ]
      : [
          [0.88, 0, -0.16],
          [1.06, 0.2, -0.04],
          [1, 0.55, 0.05],
          [0.94, 0.84, 0.08],
          [1.04, 0.92, 0.24],
          [0.8, 0.95, 0.1],
        ];
  const at = (j: number, k: number): V3 => {
    const [rr, t] = profile[k]!;
    const a = t0 + ((j % n) / n) * TAU;
    const b = 1 + (lump[j % n]! - 1) * (k > 3 ? 0.3 : 1);
    return [
      x + lean[0] * t * h + Math.cos(a) * r * rr * b,
      y + t * h,
      z + lean[1] * t * h + Math.sin(a) * r * rr * b,
    ];
  };
  const was = s.currentSurface;
  s.surface(SURFACE.cloth);
  const middle = (k: number): V3 => [
    x + lean[0] * profile[k]![1] * h,
    y + profile[k]![1] * h,
    z + lean[1] * profile[k]![1] * h,
  ];
  for (let k = 0; k + 1 < profile.length; k++) {
    const [p, q] = [profile[k]!, profile[k + 1]!];
    const up = ((p[0] - q[0]) * r) / Math.max(0.01, (q[1] - p[1]) * h);
    for (let j = 0; j < n; j++) {
      const nn = (i: number): V3 => {
        const m = middle(k);
        const c = at(i, k);
        return unit([c[0] - m[0], up * r, c[2] - m[2]]);
      };
      const [a, b, c, d] = [at(j, k), at(j + 1, k), at(j + 1, k + 1), at(j, k + 1)];
      s.triNv(a, b, c, nn(j), nn(j + 1), nn(j + 1), tone(hex, p[2]), tone(hex, p[2]), tone(hex, q[2]));
      s.triNv(a, c, d, nn(j), nn(j + 1), nn(j), tone(hex, p[2]), tone(hex, q[2]), tone(hex, q[2]));
    }
  }
  const last = profile.length - 1;
  const m = middle(last);
  for (let j = 0; j < n; j++)
    s.tri(
      open === undefined ? off(m, [0, 1, 0], -0.1 * h) : off(m, [0, 1, 0], 0.1 * h),
      at(j, last),
      at(j + 1, last),
      open ?? tone(hex, -0.3),
      [0, 1, 0],
    );
  if (open === undefined) {
    // The string round its neck.
    const c = middle(4);
    lathe(
      s,
      [
        [r * 0.38, c[1] - 0.006, 0x8f6f4a],
        [r * 0.4, c[1], 0xa9875c],
        [r * 0.38, c[1] + 0.006, 0x8f6f4a],
      ],
      5,
      { x: c[0], z: c[2] },
    );
  }
  s.surface(was);
}
