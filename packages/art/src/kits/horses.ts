// The carter's cob: a horse with weight in it. A deep round barrel on short cannons, quarters like a
// loaf, a crested neck and a kind, plain head; the mane in locks fallen to the off side, a tail to the
// hocks, and white feather over big hooves. In harness always, for that is how the town knows her: a
// stuffed collar with brass hames, a bridle, a pad and girth with the shafts' loops, the breeching round behind.
// Bay, dapple gray and black. Tile units, facing +z on y 0; nothing stands out past 0.118 to
// the side, for the shafts run there (kits/vehicles.ts).
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import type { AnimalArt, AnimalLevel } from './animals';
import {
  add,
  bump,
  cross,
  Hide,
  lerp3,
  norm,
  step,
  sub,
  tone,
  type Mark,
  type Paint,
  type Ring,
} from './coat';
import { paintedLimbs } from './limbs';

interface Coat {
  coat: number;
  under: number;
  mane: number;
  maneTip: number;
  /** The leg from the knee to where the white begins. */
  shin: number;
  muzzle: number;
  /** The pad's cloth. */
  cloth: number;
  dapple?: number;
}

const COATS: readonly Coat[] = [
  {
    coat: 0x9c5a34,
    under: 0x6f4236,
    mane: 0x3a2a28,
    maneTip: 0x5a4038,
    shin: 0x4a332c,
    muzzle: 0x5a3f38,
    cloth: 0xc65848,
  },
  {
    coat: 0xb9b2b0,
    under: 0x8c8490,
    mane: 0xece5da,
    maneTip: 0xcfc4bd,
    shin: 0x7d7479,
    muzzle: 0x776c70,
    cloth: 0x4e7ea6,
    dapple: 0xd8d2cc,
  },
  {
    coat: 0x54403c,
    under: 0x3b2f36,
    mane: 0x2a2226,
    maneTip: 0x463a3c,
    shin: 0x3b2e2e,
    muzzle: 0x7a6260,
    cloth: 0xd0983e,
  },
];

const LEATHER = 0x6d4228;
const STRAP = 0x4a2f22;
const BRASS = 0xe2b04c;
const WHITE = 0xf7f1e6;

const BARREL: Ring[] = [
  { p: [0, 0.35, -0.262], rx: 0, ry: 0 },
  { p: [0, 0.352, -0.245], rx: 0.063, ry: 0.068 },
  { p: [0, 0.344, -0.188], rx: 0.099, ry: 0.101 },
  { p: [0, 0.327, -0.108], rx: 0.105, ry: 0.102 },
  { p: [0, 0.316, -0.018], rx: 0.109, ry: 0.102 },
  { p: [0, 0.32, 0.07], rx: 0.103, ry: 0.105 },
  { p: [0, 0.331, 0.14], rx: 0.09, ry: 0.108 },
  { p: [0, 0.332, 0.196], rx: 0.069, ry: 0.09 },
  { p: [0, 0.327, 0.228], rx: 0, ry: 0 },
];

const NECK: Ring[] = [
  { p: [0, 0.35, 0.115], rx: 0.071, ry: 0.112 },
  { p: [0, 0.413, 0.186], rx: 0.061, ry: 0.097 },
  { p: [0, 0.476, 0.238], rx: 0.05, ry: 0.081 },
  { p: [0, 0.53, 0.276], rx: 0.041, ry: 0.063 },
  { p: [0, 0.562, 0.302], rx: 0.036, ry: 0.05 },
];

const HEAD: Ring[] = [
  { p: [0, 0.603, 0.282], rx: 0, ry: 0 },
  { p: [0, 0.595, 0.299], rx: 0.036, ry: 0.041 },
  { p: [0, 0.573, 0.33], rx: 0.0445, ry: 0.053 },
  { p: [0, 0.542, 0.366], rx: 0.0385, ry: 0.054 },
  { p: [0, 0.508, 0.401], rx: 0.0305, ry: 0.041 },
  { p: [0, 0.48, 0.43], rx: 0.0295, ry: 0.035 },
  { p: [0, 0.46, 0.453], rx: 0.0325, ry: 0.0315 },
  { p: [0, 0.449, 0.466], rx: 0.0235, ry: 0.021 },
  { p: [0, 0.445, 0.471], rx: 0, ry: 0 },
];

/** A point on rings along a spine: `i` along them (a half is halfway), the angle from the top, `lift` off the skin; and the way out. */
function on(rings: readonly Ring[], i: number, a: number, lift = 0): [V3, V3] {
  const k = Math.min(rings.length - 2, Math.floor(i));
  const t = i - k;
  const [r, q] = [rings[k]!, rings[k + 1]!];
  const p = lerp3(r.p, q.p, t);
  const up = cross(norm(sub(q.p, r.p)), [1, 0, 0]);
  const rx = r.rx + (q.rx - r.rx) * t + lift;
  const ry = r.ry + (q.ry - r.ry) * t + lift;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  return [
    [s * rx, p[1] + up[1] * c * ry, p[2] + up[2] * c * ry],
    norm([s / rx, (up[1] * c) / ry, (up[2] * c) / ry]),
  ];
}

/** A strap laid along points of a skin, each with its way out, `w` wide the way `across` runs. */
function strap(h: Hide, pts: readonly (readonly [V3, V3])[], across: V3, w: number, paint: Paint): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [[a, na], [b, nb]] = [pts[i]!, pts[i + 1]!];
    const [a0, a1] = [add(a, across, -w / 2), add(a, across, w / 2)];
    const [b0, b1] = [add(b, across, -w / 2), add(b, across, w / 2)];
    h.tri3(a0, na, a1, na, b1, nb, paint);
    h.tri3(a0, na, b1, nb, b0, nb, paint);
  }
}

function bodyOf(h: Hide, c: Coat, near: boolean): void {
  const paint: Paint = (_p, n) => tone(c.coat, c.under, 0.62 * step(0.15, -0.85, n[1]));
  h.skin({
    rings: near ? BARREL : [0, 1, 2, 4, 6, 8].map((i) => BARREL[i]!),
    seg: near ? 11 : 6,
    // Two round quarters with a crease between them, high withers.
    warp: (p) => {
      const crease = bump(p[2], -0.2, 0.09) * step(0.03, 0, Math.abs(p[0])) * step(0.36, 0.42, p[1]);
      const withers = bump(p[2], 0.12, 0.06) * step(0.03, 0, Math.abs(p[0])) * step(0.4, 0.43, p[1]);
      return [p[0], p[1] - 0.011 * crease + 0.012 * withers, p[2]];
    },
    paint,
  });
  if (!near) return;
  for (const s of [-1, 1]) {
    // The quarter, round behind and drawing in to the stifle; the shoulder, long and sloped.
    h.skin({
      rings: [
        { p: [s * 0.05, 0.428, -0.186], rx: 0, ry: 0 },
        { p: [s * 0.062, 0.385, -0.188], rx: 0.037, ry: 0.064 },
        { p: [s * 0.066, 0.312, -0.182], rx: 0.044, ry: 0.076 },
        { p: [s * 0.065, 0.24, -0.166], rx: 0.036, ry: 0.052 },
        { p: [s * 0.064, 0.185, -0.176], rx: 0, ry: 0 },
      ],
      seg: 7,
      up: [0, 0, 1],
      paint,
    });
    h.skin({
      rings: [
        { p: [s * 0.045, 0.41, 0.09], rx: 0, ry: 0 },
        { p: [s * 0.062, 0.345, 0.126], rx: 0.035, ry: 0.052 },
        { p: [s * 0.065, 0.27, 0.152], rx: 0.036, ry: 0.044 },
        { p: [s * 0.064, 0.195, 0.158], rx: 0, ry: 0 },
      ],
      seg: 6,
      up: [0, 0, 1],
      paint,
    });
    if (c.dapple !== undefined)
      // Dapples, as a gray wears them: rounds of paler hair over the ribs and quarters.
      for (const [i, a, r] of [
        [2.1, 0.75, 0.0125],
        [2.7, 1.15, 0.0135],
        [3.2, 0.62, 0.011],
        [3.6, 1.35, 0.014],
        [4.1, 0.85, 0.0115],
        [4.6, 1.2, 0.0125],
        [5.2, 0.8, 0.011],
        [3.1, 1.75, 0.011],
        [4.2, 1.7, 0.0115],
      ] as const) {
        const [p, n] = on(BARREL, i, a * s, 0.0022);
        h.dab(p, n, r, 6, c.dapple);
      }
  }
}

function harness(h: Hide, c: Coat, near: boolean): void {
  // The collar: stuffed leather round the root of the neck, square to it.
  const mid = lerp3(NECK[1]!.p, NECK[2]!.p, 0.34);
  const axis = norm(sub(NECK[2]!.p, NECK[1]!.p));
  const up = cross(axis, [1, 0, 0]);
  const n = near ? 11 : 6;
  const loop = (k: number, grow: number, fore: number): V3 => {
    const a = (k / n) * Math.PI * 2;
    return add(
      add(add(mid, [1, 0, 0], Math.sin(a) * (0.067 + grow)), up, Math.cos(a) * (0.099 + grow)),
      axis,
      fore,
    );
  };
  h.skin({
    rings: Array.from({ length: n + 1 }, (_, k) => {
      // Thicker low down, where the pull is.
      const w = 1 + 0.3 * (0.5 - 0.5 * Math.cos((k / n) * Math.PI * 2));
      return { p: loop(k, 0, 0), rx: 0.0165 * w, ry: 0.0125 * w };
    }),
    seg: near ? 5 : 3,
    side: axis,
    paint: (p) => tone(LEATHER, 0x3f2a22, 0.35 + 0.35 * step(0.42, 0.36, p[1])),
  });
  // The pad on its cloth, the girth under it.
  const at = 4.12;
  const wide: V3 = [0, 0, 1];
  const ring = (a: number, lift: number): readonly [V3, V3] => on(BARREL, at, a, lift);
  const arc = (a0: number, a1: number, k: number, lift: number): (readonly [V3, V3])[] =>
    Array.from({ length: k + 1 }, (_, i) => ring(a0 + ((a1 - a0) * i) / k, lift));
  if (!near) {
    strap(h, arc(-1.05, 1.05, 3, 0.006), wide, 0.1, c.cloth);
    return;
  }
  strap(h, arc(-1.0, 1.0, 5, 0.0085), wide, 0.104, c.cloth);
  strap(h, arc(-0.62, 0.62, 4, 0.0145), wide, 0.052, LEATHER);
  strap(h, arc(0.62, Math.PI * 2 - 0.62, 8, 0.0055), wide, 0.024, STRAP);
  for (const s of [-1, 1]) {
    // A hame each side, from low on the collar to a brass knob over the crest; the terret ring; the loop the shaft rides in.
    const k = (t: number): number => (s > 0 ? t : n - t);
    h.bar(
      [loop(k(n * 0.36), 0.006, 0.014), loop(k(n * 0.2), 0.01, 0.016), loop(k(n * 0.055), 0.021, 0.013)],
      [0.0052, 0.0068, 0.0055],
      4,
      BRASS,
    );
    h.ball(loop(k(n * 0.05), 0.03, 0.013), [0.0085, 0.0095, 0.0085], 5, 3, BRASS);
    const [t, tn] = ring(0.5 * s, 0.016);
    h.ball(add(t, tn, 0.005), [0.0045, 0.0075, 0.0075], 4, 2, BRASS);
    const [q] = ring(1.42 * s, 0.006);
    strap(
      h,
      [
        [q, [s, 0, 0]],
        [
          [s * 0.1165, 0.248, q[2]],
          [s, 0, 0],
        ],
      ],
      wide,
      0.02,
      STRAP,
    );
    h.spot([s * 0.1175, 0.262, q[2]], [s, 0.1, 0], 0.0085, 0.002, 6, BRASS);
    // The breeching: a strap from the loop back round the quarters, a hand under the tail.
    const back: (readonly [V3, V3])[] = [
      [
        [s * 0.1165, 0.262, q[2] - 0.01],
        [s, 0, 0],
      ],
      [
        [s * 0.1165, 0.288, -0.13],
        [s, 0, 0],
      ],
      [
        [s * 0.108, 0.3, -0.2],
        [s, 0, -0.3],
      ],
      [
        [s * 0.072, 0.306, -0.256],
        [s * 0.6, 0, -0.8],
      ],
      [
        [0, 0.308, -0.27],
        [0, 0, -1],
      ],
    ];
    strap(h, back, [0, 1, 0], 0.019, STRAP);
  }
}

function headOf(h: Hide, c: Coat, near: boolean): void {
  const paint: Paint = (_p, n) => tone(c.coat, c.under, 0.55 * step(0.1, -0.85, n[1]));
  h.skin({
    rings: near ? NECK : [NECK[0]!, NECK[2]!, NECK[4]!],
    seg: near ? 9 : 5,
    // The crest stands up along the top, a carthorse's.
    shape: (u, a) => 1 + 0.1 * Math.max(0, Math.cos(a)) ** 2 * Math.sin(Math.PI * Math.min(1, u + 0.1)),
    paint,
  });
  const blaze: Mark = {
    at: (p, n) => {
      const u = (0.603 - p[1]) / 0.158;
      return (
        0.0095 +
        0.011 * step(0.55, 0.95, u) +
        0.004 * bump(u, 0.18, 0.12) -
        Math.abs(p[0]) -
        (n[1] + n[2] < 0.1 || u < 0.08 ? 1 : 0)
      );
    },
    paint: WHITE,
  };
  h.skin({
    rings: near ? HEAD : [HEAD[0]!, HEAD[2]!, HEAD[5]!, HEAD[8]!],
    seg: near ? 9 : 5,
    turn: near ? 0 : 0.5,
    // A flat face, the round of the jowl, hollow before it.
    shape: (u, a) =>
      1 -
      0.06 * Math.max(0, Math.cos(a)) ** 4 * bump(u, 0.45, 0.3) +
      0.09 * Math.max(0, -Math.cos(a)) * bump(u, 0.36, 0.16) -
      0.07 * Math.sin(a) ** 2 * bump(u, 0.62, 0.14),
    paint,
    marks: near ? [{ at: (p) => 0.464 - p[1], paint: tone(c.muzzle, 0xe0b8a8, 0.18) }, blaze] : undefined,
  });
  if (!near)
    h.tri3(
      [-0.013, 0.604, 0.352],
      [0, 0.7, 0.7],
      [0.013, 0.604, 0.352],
      [0, 0.7, 0.7],
      [0, 0.476, 0.474],
      [0, 0.6, 0.8],
      WHITE,
    );
  for (const s of [-1, 1]) {
    // Ears up, a little forward, their insides pale.
    const ear: V3[] = [
      [s * 0.021, 0.592, 0.297],
      [s * 0.031, 0.627, 0.299],
      [s * 0.03, 0.66, 0.31],
    ];
    if (!near) {
      h.tri3(ear[0]!, [s, 0, 0.5], add(ear[0]!, [0, 0, 1], 0.02), [s, 0, 0.5], ear[2]!, [s, 0, 0.5], c.coat);
      h.tri3(
        ear[0]!,
        [-s, 0, -0.5],
        add(ear[0]!, [0, 0, 1], 0.02),
        [-s, 0, -0.5],
        ear[2]!,
        [-s, 0, -0.5],
        c.coat,
      );
      continue;
    }
    h.lock({
      from: ear[0]!,
      to: ear[2]!,
      out: [s * 0.3, -0.1, -1],
      w: 0.0135,
      belly: 0.006,
      root: 0.7,
      paint: c.coat,
    });
    h.lock({
      from: ear[0]!,
      to: ear[2]!,
      out: [s * 0.45, -0.1, 1],
      w: 0.0118,
      belly: 0.001,
      root: 0.7,
      paint: tone(c.coat, 0xe8cdb8, 0.45),
    });
    h.eye({
      at: [s * 0.0425, 0.572, 0.343],
      out: [s * 0.94, 0.22, 0.3],
      r: 0.0105,
      iris: 0x251a18,
      lid: 0.55,
      lidPaint: tone(c.coat, 0x1c1416, 0.55),
    });
    h.spot([s * 0.0175, 0.461, 0.4585], [s * 0.7, 0.3, 0.75], 0.0062, 0.0008, 5, 0x2a1d1c, 1.35, 0.5 * s);
  }
  // The mane: locks from the crest, long to the off side, short to the near one.
  const crest = (u: number): V3 => {
    const [p] = on(NECK, u, 0, 0.008 + 0.006 * Math.sin((Math.PI * u) / 4));
    return p;
  };
  if (!near) {
    for (const s of [-1, 1])
      h.lock({
        from: crest(3.9),
        to: add(crest(0.5), [s, -1.2, -0.1], 0.02),
        out: [s, 0.5, 0],
        w: 0.042,
        belly: 0.03,
        root: 0.5,
        paint: c.mane,
      });
    return;
  }
  const falls: [number, number, number][] = [
    // u along the crest, how far it falls, how far back it blows
    [3.95, 0.062, 0.012],
    [3.45, 0.084, 0.006],
    [2.95, 0.096, 0.014],
    [2.45, 0.105, 0.004],
    [1.95, 0.108, 0.016],
    [1.45, 0.104, 0.006],
    [0.95, 0.092, 0.018],
    [0.5, 0.07, 0.008],
  ];
  falls.forEach(([u, fall, blow], i) => {
    const top = crest(u);
    const [side] = on(NECK, u, -0.85, 0.012);
    const down = norm([side[0] - top[0], side[1] - top[1] - 0.05, side[2] - top[2]]);
    h.lock({
      from: add(top, [0.35, 0, 0], 0.01),
      to: add(add(top, down, fall), [0, 0, -1], blow),
      out: [-1, 0.55, 0.05],
      w: 0.0215,
      belly: 0.02,
      root: 0.75,
      sweep: i % 2 ? 0.006 : -0.004,
      paint: i % 3 === 1 ? tone(c.mane, c.maneTip, 0.3) : c.mane,
      tip: c.maneTip,
      both: i === 0,
    });
    if (i === 7) return;
    const [near2] = on(NECK, u - 0.25, 0.62, 0.007);
    h.lock({
      from: add(top, [-0.4, 0, 0], 0.01),
      to: add(add(near2, [0.2, -1, -0.2], 0.012 + 0.016 * (i % 2)), [0, 0, -1], 0.006),
      out: [1, 0.75, 0],
      w: 0.0225,
      belly: 0.012,
      root: 0.85,
      sweep: i % 2 ? -0.006 : 0.004,
      paint: i % 3 === 2 ? tone(c.mane, c.maneTip, 0.3) : c.mane,
      tip: c.maneTip,
    });
  });
  // The forelock, down between the eyes.
  for (const [x, d] of [
    [-0.007, -0.01],
    [0.009, 0.004],
  ] as const)
    h.lock({
      from: [x, 0.606, 0.296],
      to: [x + d, 0.566, 0.362],
      out: [0, 0.75, 0.65],
      w: 0.0135,
      belly: 0.012,
      paint: c.mane,
      tip: c.maneTip,
    });
  // The bridle: a band round the nose, the cheek pieces up to the poll, a brass boss under each ear.
  const nose = (i: number, l: number): Ring => {
    const [r, q] = [HEAD[4]!, HEAD[5]!];
    return { p: lerp3(r.p, q.p, i), rx: r.rx + (q.rx - r.rx) * i + l, ry: r.ry + (q.ry - r.ry) * i + l };
  };
  h.skin({ rings: [nose(0.35, 0.0028), nose(0.72, 0.0028)], seg: 9, paint: STRAP });
  for (const s of [-1, 1]) {
    strap(
      h,
      [
        [
          [s * 0.0325, 0.497, 0.4],
          [s, 0.1, 0],
        ],
        [
          [s * 0.0415, 0.545, 0.352],
          [s, 0.1, 0],
        ],
        [
          [s * 0.0375, 0.592, 0.31],
          [s, 0.4, 0],
        ],
      ],
      norm([0, 0.7, 0.7]),
      0.0075,
      STRAP,
    );
    h.spot([s * 0.0385, 0.584, 0.32], [s, 0.35, 0.1], 0.0062, 0.002, 5, BRASS);
  }
}

const LEGS: QuadLegs = [
  quadLeg({ x: 0.064, z: 0.15, upper: 0.15, lower: 0.126, bend: 1, rest: [0.15, -0.1] }),
  quadLeg({ x: -0.064, z: 0.15, upper: 0.15, lower: 0.126, bend: 1, rest: [0.15, -0.1] }),
  quadLeg({ x: 0.064, z: -0.17, upper: 0.17, lower: 0.12, bend: -1, rest: [-0.42, 0.25] }),
  quadLeg({ x: -0.064, z: -0.17, upper: 0.17, lower: 0.12, bend: -1, rest: [-0.42, 0.25] }),
];

/** The carter's cob in one of three coats at a make. */
export function cobArt(coat: number, level: AnimalLevel): AnimalArt {
  const c = COATS[coat % COATS.length]!;
  const near = level === 'near';
  const body = new Hide(0.5);
  const head = new Hide(0.5);
  const tail = new Hide(0.5);
  bodyOf(body, c, near);
  harness(body, c, near);
  headOf(head, c, near);
  // The tail: a dock, then locks to the hocks, the longest in the middle.
  if (near) {
    tail.skin({
      rings: [
        { p: [0, 0.414, -0.238], rx: 0.013, ry: 0.013 },
        { p: [0, 0.385, -0.276], rx: 0.021, ry: 0.02 },
        { p: [0, 0.3, -0.302], rx: 0.03, ry: 0.029 },
        { p: [0, 0.215, -0.3], rx: 0.023, ry: 0.022 },
        { p: [0, 0.158, -0.293], rx: 0, ry: 0 },
      ],
      seg: 5,
      paint: c.mane,
    });
    for (const [i, [a, y, len]] of (
      [
        [Math.PI, 0.36, 0.225],
        [1.95, 0.35, 0.195],
        [-1.95, 0.35, 0.21],
        [0.95, 0.31, 0.155],
        [-0.95, 0.31, 0.145],
      ] as const
    ).entries()) {
      const d: V3 = [Math.sin(a), 0, Math.cos(a)];
      const mid: V3 = [0, y, y > 0.33 ? -0.288 : -0.3];
      tail.lock({
        from: add(mid, d, 0.014),
        to: add([0, y - len, -0.294], d, 0.012),
        out: [d[0], 0.15, d[2]],
        w: 0.019,
        belly: 0.0215,
        root: 0.35,
        sweep: (i % 2 ? 1 : -1) * 0.007,
        paint: i % 2 ? tone(c.mane, c.maneTip, 0.4) : c.mane,
        tip: c.maneTip,
      });
    }
  } else
    body.bar(
      [
        [0, 0.41, -0.236],
        [0, 0.33, -0.3],
        [0, 0.15, -0.296],
      ],
      [0.017, 0.031, 0],
      3,
      c.mane,
    );
  const limbs = paintedLimbs(level, LEGS, {
    top: 0.034,
    depth: 1.3,
    joint: 0.0205,
    // (Far, the shank spreads to the ground as the feather does.)
    shank: near ? 0.0135 : 0.0235,
    foot: 'hoof',
    footR: near ? 0.0215 : 0.027,
    upper: (p, n) =>
      tone(tone(c.coat, c.under, 0.3 * step(0.2, -0.8, n[1])), c.shin, 0.75 * step(-0.09, -0.15, p[1])),
    lower: near ? c.shin : tone(c.shin, WHITE, 0.75),
    hoof: 0x4c3f3b,
    // The feather: long white hair from below the knee, spread over the hoof.
    dress: (h, l) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.6;
        const d: V3 = [Math.sin(a), 0, Math.cos(a)];
        h.lock({
          from: add([0, -l * (0.42 + 0.07 * (i % 2)), 0], d, 0.0135),
          to: add([0, -l + 0.0075, 0.002], d, 0.0255),
          out: [d[0], 0.18, d[2]],
          w: 0.0165,
          belly: 0.0085,
          root: 0.7,
          paint: WHITE,
          tip: 0xe3d6c6,
        });
      }
    },
  });
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: LEGS.map((l) => [...l.pivot] as V3),
    neck: [0, 0.33, 0.16],
    stride: 0.3,
    pace: 0.6,
    shadow: 0.3,
    quad: { legs: LEGS, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: [0, 0.408, -0.236],
  };
}
