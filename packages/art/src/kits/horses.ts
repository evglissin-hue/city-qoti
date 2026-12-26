// The carter's cob: a horse with weight in it. A deep round barrel on short cannons, quarters like a
// loaf, a crested neck that runs into high withers, and a kind, plain head; the mane in locks fallen to the off side,
// a tail to the hocks, and white feather over big hooves. In harness always, for that is how the town knows her: a
// stuffed collar with brass hames, a bridle, a pad and girth with the shafts' loops, the breeching round behind.
// Bay, dapple gray and black. Tile units, facing +z on y 0; nothing stands out past 0.118 to
// the side, for the shafts run there (kits/vehicles.ts).
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { quadLeg, type QuadLegs } from '../quadGait';
import type { AnimalArt, AnimalLevel } from './animals';
import { add, bump, cross, Hide, lerp3, norm, step, sub, tone, type Paint } from './coat';
import { brushLine, hollowEar, jawed, mildEye } from './faces';
import { both, carve, egg, lay, laying, limb, softly, touch, type Field, type Mass } from './form';
import { formedLimbs } from './limbs';
import { stockArt, stockForms, type Forms, type StockBuild } from './stock';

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

const half = Math.PI / 2;

const trunk = (haunch: boolean): Mass[] => [
  egg([0, 0.322, 0.004], [0.103, 0.104, 0.165], 0),
  egg([0, 0.316, -0.05], [0.106, 0.1, 0.13], 0.05),
  egg([0, 0.327, 0.125], [0.083, 0.107, 0.096], 0.05),
  // Two rounds of muscle at the breast, the withers high, a broad short back.
  both(egg([0.034, 0.29, 0.196], [0.033, 0.042, 0.034], 0.035)),
  limb([0, 0.4, 0.02], [0, 0.417, 0.09], 0.022, 0.025, 0.05, 0.9),
  limb([0, 0.417, 0.09], [0, 0.404, 0.18], 0.025, 0.012, 0.04, 0.9),
  limb([0, 0.398, 0.03], [0, 0.402, -0.12], 0.024, 0.028, 0.045, 1.6),
  // Quarters like a loaf: round, with a crease down the middle.
  egg([0, 0.362, -0.172], [0.085, 0.078, 0.1], 0.05),
  both(egg([0.041, 0.398, -0.162], [0.038, 0.041, 0.076], 0.024)),
  both(egg([0.066, 0.348, 0.112], [0.032, 0.09, 0.052], 0.045, -0.35)),
  both(limb([0.06, 0.306, 0.176], [0.066, 0.274, 0.136], 0.036, 0.034, 0.04, 0.8)),
  both(egg([0.049, 0.31, -0.196], haunch ? [0.05, 0.094, 0.079] : [0.044, 0.088, 0.072], 0.05, 0.1)),
  carve(both(egg([0.128, 0.362, -0.082], [0.032, 0.036, 0.035], 0.045))),
];
const THIGH: Mass[] = [
  egg([0.062, 0.312, -0.19], [0.0385, 0.088, 0.07], 0.03, 0.12),
  limb([0.06, 0.37, -0.18], [0.062, 0.264, -0.15], 0.046, 0.044, 0.04, 0.7),
  limb([0.056, 0.34, -0.243], [0.062, 0.236, -0.2], 0.031, 0.027, 0.04, 0.76),
];
const NECK: Mass[] = [
  limb([0, 0.36, 0.1], [0, 0.545, 0.282], 0.108, 0.05, 0, 0.62),
  // The crest, a carthorse's, and the windpipe under it.
  limb([0, 0.43, 0.085], [0, 0.532, 0.2], 0.036, 0.034, 0.04, 0.72),
  limb([0, 0.532, 0.2], [0, 0.584, 0.274], 0.034, 0.022, 0.03, 0.72),
  limb([0, 0.505, 0.296], [0, 0.335, 0.205], 0.03, 0.05, 0.05, 0.62),
];
const HEAD: Mass[] = [
  egg([0, 0.566, 0.322], [0.042, 0.045, 0.052], 0, 0.8),
  egg([0, 0.583, 0.32], [0.036, 0.024, 0.033], 0.02, 0.8),
  limb([0, 0.562, 0.345], [0, 0.488, 0.426], 0.037, 0.0258, 0.03),
  egg([0, 0.4685, 0.446], [0.0305, 0.0275, 0.03], 0.025, 0.8),
  both(egg([0.0185, 0.47, 0.452], [0.0142, 0.0142, 0.0165], 0.014, 0.8)),
  // The round of the jowl, a lean jaw, a chin.
  both(egg([0.022, 0.539, 0.322], [0.0185, 0.042, 0.042], 0.025, 0.8)),
  limb([0, 0.515, 0.345], [0, 0.457, 0.421], 0.024, 0.0175, 0.03, 1.1),
  egg([0, 0.4475, 0.4365], [0.0175, 0.0135, 0.0175], 0.014),
  both(egg([0.037, 0.5755, 0.341], [0.0142, 0.012, 0.02], 0.018, 0.8)),
];

const leg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.172, lower: 0.124, bend: -1, rest: [-0.38, 0.14], slide: 0.22 })
    : quadLeg({ x, z, upper: 0.15, lower: 0.13, bend: 1, rest: [0.12, -0.09], slide: 0.36 });

/** Along the face from the poll (0) to the lip (1). */
const along = (p: V3): number => ((p[2] - 0.29) * 0.76 - (p[1] - 0.598) * 0.65) / 0.243;
const faceAt = (k: number): V3 => [0, 0.576 - 0.107 * k, 0.309 + 0.135 * k];

const COB: StockBuild = {
  key: 'cob',
  trunk,
  neck: NECK,
  head: HEAD,
  soft: [0.05, 0.03],
  thigh: THIGH,
  shoulder: [egg([0.062, 0.3, 0.142], [0.018, 0.05, 0.038], 0.04)],
  spines: {
    near: {
      trunk: {
        path: [-0.18, -0.155, -0.13, -0.1, -0.068, -0.034, 0, 0.034, 0.066, 0.096, 0.124, 0.15].map((z) => [
          0,
          0.324 + 0.2 * Math.max(0, -z - 0.07),
          z,
        ]),
        back: [0.3, 0.6, 0.9, 1.2, half],
        front: [0.32, 0.64, 0.98, half],
        seg: 22,
      },
      neck: {
        path: [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.9, 1].map((k) => [
          0,
          0.37 + 0.186 * k,
          0.108 + 0.178 * k,
        ]),
        back: [],
        front: [0.6],
        seg: 18,
      },
      head: {
        path: [0, 0.12, 0.25, 0.39, 0.54, 0.69, 0.84, 0.97].map(faceAt),
        back: [0.45, 0.95, half],
        front: [0.45, 0.95, half],
        seg: 18,
      },
    },
    far: {
      trunk: {
        path: [-0.175, -0.115, -0.04, 0.04, 0.105, 0.148].map((z) => [
          0,
          0.324 + 0.2 * Math.max(0, -z - 0.07),
          z,
        ]),
        back: [0.6, 1.1, half],
        front: [0.7, half],
        seg: 12,
      },
      neck: {
        path: [0.05, 0.4, 0.75, 1.02].map((k) => [0, 0.37 + 0.186 * k, 0.108 + 0.178 * k]),
        back: [],
        front: [0.8],
        seg: 8,
      },
      head: { path: [0.05, 0.36, 0.72, 0.97].map(faceAt), back: [0.8, half], front: [0.7, half], seg: 8 },
    },
  },
  legs: [
    leg(0.062, 0.146, false),
    leg(-0.062, 0.146, false),
    leg(0.062, -0.158, true),
    leg(-0.062, -0.158, true),
  ],
  measures: {
    arm: 0.0365,
    knee: 0.0215,
    shank: 0.0152,
    gaskin: 0.0425,
    hock: 0.0245,
    hoof: 0.0232,
    fetlock: 0.04,
    cloven: false,
  },
  hip: [0.385, -0.182],
  blade: [0.362, 0.112],
  root: [0, 0.374, 0.146],
  run: { length: 0.236, way: 0.92 },
  lip: [0, 0.44, 0.45],
  tail: { root: [0, 0.416, -0.232], length: 0.27 },
  stride: 0.3,
  pace: 0.6,
  shadow: 0.3,
};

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

const coatOf =
  (c: Coat) =>
  (p: V3, n: V3): number => {
    // Darker along the back and toward the ground, a warm light along the barrel's side.
    const low = tone(
      c.coat,
      c.under,
      0.6 * step(0.1, -0.85, n[1]) + 0.16 * step(0.5, 1, n[1]) * step(0.36, 0.42, p[1]),
    );
    return tone(low, 0xffe2b8, 0.07 * bump(p[1], 0.33, 0.07) * Math.abs(n[0]));
  };

function* bodyOf(h: Hide, c: Coat, near: boolean, f: Forms): Steps<void> {
  const paint = coatOf(c);
  h.wear('hair');
  yield* laying(h, f.trunk, paint, undefined, (p) => p[2] > 0.13 && f.neckField(p[0], p[1], p[2]) < -0.02);
  if (!near || c.dapple === undefined) return;
  // Dapples, as a gray wears them: soft rounds of paler hair over the ribs and quarters.
  const all = f.light;
  let done = 0;
  for (const s of [-1, 1])
    for (const [z, a, r] of [
      [-0.19, 0.72, 0.017],
      [-0.158, 1.16, 0.0185],
      [-0.142, 0.62, 0.0155],
      [-0.2, 1.38, 0.016],
      [-0.112, 0.95, 0.017],
      [-0.09, 1.36, 0.0175],
      [-0.066, 0.7, 0.015],
      [-0.052, 1.1, 0.018],
      [-0.03, 1.55, 0.0175],
      [0.058, 1.0, 0.0165],
      [0.05, 1.45, 0.0175],
      [0.088, 1.25, 0.0155],
    ] as const) {
      if (done++ % 6 === 0) yield;
      const from: V3 = [0, z < -0.12 ? 0.35 : 0.325, z];
      const [m, n] = touch(all, from, [Math.sin(a) * s, Math.cos(a), 0], 0.0012);
      const u = norm(cross([0, 1, 0], n));
      const v = cross(n, u);
      const rim = Array.from({ length: 6 }, (_, i) => {
        const b = (i / 6) * Math.PI * 2;
        const q = add(add(m, u, Math.cos(b) * r * 1.15), v, Math.sin(b) * r);
        return touch(all, from, sub(q, from), 0.0006);
      });
      const pale = tone(paint(m, n), c.dapple, 0.8);
      rim.forEach(([p, np], i) => {
        const [q, nq] = rim[(i + 1) % 6]!;
        h.two(m, n, pale, p, np, paint(p, np), q, nq, paint(q, nq));
      });
    }
}

function* harness(h: Hide, c: Coat, near: boolean, f: Forms): Steps<void> {
  h.wear('warm');
  // The collar: stuffed leather round the root of the neck, square to it.
  const [low, high]: [V3, V3] = [
    [0, 0.413, 0.186],
    [0, 0.476, 0.238],
  ];
  const mid = lerp3(low, high, 0.34);
  const axis = norm(sub(high, low));
  const up = cross(axis, [1, 0, 0]);
  const n = near ? 15 : 6;
  const loop = (k: number, grow: number, fore: number): V3 => {
    const a = (k / n) * Math.PI * 2;
    return add(
      add(add(mid, [1, 0, 0], Math.sin(a) * (0.066 + grow)), up, Math.cos(a) * (0.1 + grow)),
      axis,
      fore,
    );
  };
  h.skin({
    rings: Array.from({ length: n + 1 }, (_, k) => {
      // Thicker low down, where the pull is.
      const w = 1 + 0.3 * (0.5 - 0.5 * Math.cos((k / n) * Math.PI * 2));
      return { p: loop(k, 0, 0), rx: 0.0165 * w, ry: 0.0128 * w };
    }),
    seg: near ? 6 : 3,
    side: axis,
    paint: (p) => tone(LEATHER, 0x3f2a22, 0.35 + 0.35 * step(0.42, 0.36, p[1])),
  });
  yield;
  // The pad on its cloth, the girth under it.
  const at = -0.007;
  const wide: V3 = [0, 0, 1];
  const all: Field = (x, y, z) => Math.min(f.light(x, y, z), f.bodyField(x, y, z));
  const ring = (a: number, lift: number, z = at): [V3, V3] =>
    touch(all, [0, 0.32, z], [Math.sin(a), Math.cos(a), 0], lift);
  const arc = (a0: number, a1: number, k: number, lift: number): (readonly [V3, V3])[] =>
    Array.from({ length: k + 1 }, (_, i) => ring(a0 + ((a1 - a0) * i) / k, lift));
  if (!near) {
    strap(h, arc(-1.05, 1.05, 4, 0.006), wide, 0.1, c.cloth);
    return;
  }
  strap(h, arc(-1.0, 1.0, 9, 0.0075), wide, 0.104, tone(c.cloth, 0x3a1f24, 0.35));
  strap(h, arc(-0.97, 0.97, 9, 0.0085), wide, 0.092, c.cloth);
  strap(h, arc(-0.62, 0.62, 7, 0.0138), wide, 0.052, LEATHER);
  strap(h, arc(0.62, Math.PI * 2 - 0.62, 16, 0.0048), wide, 0.024, STRAP);
  for (const s of [-1, 1]) {
    // A hame each side, from low on the collar to a brass knob over the crest; the terret ring; the loop the shaft rides in.
    const k = (t: number): number => (s > 0 ? t : n - t);
    h.bar(
      [0.36, 0.28, 0.2, 0.125, 0.055].map((t, i) =>
        loop(k(n * t), [0.006, 0.0085, 0.01, 0.013, 0.021][i]!, 0.0155),
      ),
      [0.0048, 0.006, 0.0068, 0.0062, 0.0052],
      5,
      BRASS,
    );
    h.ball(loop(k(n * 0.05), 0.03, 0.013), [0.0085, 0.0095, 0.0085], 7, 3, BRASS);
    const [t, tn] = ring(0.5 * s, 0.016);
    h.ball(add(t, tn, 0.005), [0.0045, 0.0075, 0.0075], 5, 3, BRASS);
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
    h.spot([s * 0.1175, 0.262, q[2]], [s, 0.1, 0], 0.0085, 0.002, 10, BRASS);
    // The breeching: a strap from the loop back round the quarters, a hand under the tail.
    const back: (readonly [V3, V3])[] = [
      [
        [s * 0.1165, 0.262, q[2] - 0.01],
        [s, 0, 0],
      ],
      [
        [s * 0.1165, 0.278, -0.052],
        [s, 0, 0],
      ],
      [
        [s * 0.1155, 0.3, -0.092],
        [s, 0, 0],
      ],
      [
        [s * 0.111, 0.322, -0.13],
        [s, 0, 0],
      ],
      ...[1.62, 1.9, 2.2, 2.55, 2.86, Math.PI].map((b): readonly [V3, V3] =>
        // (High on the quarter, where the thigh hardly moves under it, and off it by as much as it does.)
        touch(all, [0, 0.336, -0.16], [s * Math.sin(b), 0, Math.cos(b)], 0.0105),
      ),
    ];
    strap(h, back, [0, 1, 0], 0.019, STRAP);
  }
}

/** The neck, its mane in locks from the crest, long to the off side and short to the near one, and the head in its bridle. */
function* headOf(h: Hide, c: Coat, near: boolean, f: Forms): Steps<void> {
  const coat: Paint = (_p, n) => tone(c.coat, c.under, 0.55 * step(0.1, -0.85, n[1]));
  h.wear('hair');
  yield* laying(h, f.neck, coat, undefined, (p) => f.headField(p[0], p[1], p[2]) < -0.007);
  yield;
  const mask = (v: number, soft: number): number => step(-soft, soft, v);
  const blaze = (p: V3, n: V3): number => {
    const u = along(p);
    return (
      0.0098 +
      0.0105 * step(0.55, 0.95, u) +
      0.0045 * bump(u, 0.24, 0.13) -
      Math.abs(p[0]) -
      (n[1] + n[2] < 0.12 || u < 0.12 ? 1 : 0)
    );
  };
  const paint: Paint = (p, n) => {
    const u = along(p);
    let o = tone(c.coat, c.under, 0.55 * step(0.05, -0.9, n[1]) + 0.1 * step(0.6, 0.2, u));
    const d = Math.hypot((Math.abs(p[0]) - 0.043) * 0.8, p[1] - 0.571, p[2] - 0.345);
    o = tone(o, c.shin, 0.55 * step(0.022, 0.01, d));
    o = tone(o, c.muzzle, 0.92 * mask(u - 0.86, 0.09));
    return tone(o, WHITE, mask(blaze(p, n), 0.0022) * (1 - 0.25 * step(0.93, 1, u)));
  };
  const field = f.headField;
  h.wear('hide');
  if (near)
    yield* jawed(h, [0.456, 0.458], [0.512, 0.372], laying(h, f.head, paint, softly(blaze, 0.0022, paint)));
  else {
    // Far, the blaze is one stroke of white down the face.
    lay(h, f.head, (p, n) => (n[1] + n[2] > 1 ? tone(c.coat, c.under, 0.05) : paint([0.05, p[1], p[2]], n)));
    const down = [0.14, 0.42, 0.72, 0.96].map((k) => touch(field, faceAt(k), [0, 0.77, 0.64], 0.0012));
    brushLine(h, down, (t) => 0.02 + 0.014 * t, WHITE);
  }
  for (const s of [-1, 1]) {
    yield;
    // Ears up, a little forward, their insides pale.
    const ear: V3[] = [
      [s * 0.021, 0.59, 0.298],
      [s * 0.0325, 0.661, 0.313],
    ];
    h.wear('hide');
    if (!near) {
      const back = add(ear[0]!, [0, 0, 1], 0.022);
      h.tri3(ear[0]!, [s, 0, 0.5], back, [s, 0, 0.5], ear[1]!, [s, 0, 0.5], c.coat);
      h.tri3(ear[0]!, [-s, 0, -0.5], back, [-s, 0, -0.5], ear[1]!, [-s, 0, -0.5], c.coat);
      continue;
    }
    hollowEar(h, {
      root: ear[0]!,
      tip: ear[1]!,
      face: [s * 0.45, 0, 1],
      w: 0.0138,
      widest: 0.38,
      root0: 0.72,
      cup: 0.95,
      outer: c.coat,
      inner: tone(c.coat, 0xe8cdb8, 0.5),
      tipPaint: c.mane,
      rows: 5,
      flicks: true,
    });
    h.wear('warm');
    const [at, out] = touch(field, [0, 0.566, 0.343], [s, 0.12, 0.05]);
    mildEye(h, {
      at: add(at, out, -0.0024),
      out: norm([s, 0.16, 0.3]),
      r: 0.0125,
      iris: 0x1f1614,
      low: 0x5e3a25,
      lid: 0.34,
      lidPaint: tone(c.coat, 0x1c1416, 0.42),
      lashes: 4,
      lash: 0.6,
      slant: 0.4,
    });
    const [np, nn] = touch(field, [0, 0.4685, 0.448], [s * 0.72, 0.12, 0.68], 0.0004);
    h.spot(np, nn, 0.0062, 0.0004, 8, tone(c.muzzle, 0x171012, 0.72), 1.45, s * 0.7);
    const lip = [0.05, 0.19, 0.33, 0.47, 0.6, 0.74, 0.87, 1].map((t) =>
      touch(
        field,
        [0, 0.458 + 0.007 * t, 0.448 - 0.026 * t],
        [s * (0.1 + t), -0.42 + 0.3 * t, 0.9 - 0.95 * t],
        0.0009,
      ),
    );
    brushLine(h, lip, (t) => 0.0021 * (1 - 0.45 * t), tone(c.muzzle, 0x171012, 0.75));
  }
  yield;
  // The crest at a share of the neck, and the skin beside it.
  const spineAt = (u: number): V3 => [0, 0.392 + 0.176 * u, 0.13 + 0.158 * u];
  const over: V3 = [0, 0.69, -0.72];
  const crest = (u: number): [V3, V3] => touch(f.neckField, spineAt(u), over, 0.001);
  const side = (u: number, a: number, lift: number): [V3, V3] =>
    touch(f.neckField, spineAt(u), [Math.sin(a), over[1] * Math.cos(a), over[2] * Math.cos(a)], lift);
  h.wear('fur');
  if (!near) {
    // Far, a sheet of it down either side, its hem in points.
    for (const [a0, hem, lift] of [
      [-0.02, [-0.95, -1.25, -0.9, -1.2, -0.8], 0.007],
      [0.02, [0.36, 0.5, 0.34, 0.46, 0.3], 0.006],
    ] as const)
      for (let i = 0; i < 4; i++) {
        const [u, w] = [1 - 0.245 * i, 1 - 0.245 * (i + 1)];
        const [p, q] = [side(u, a0, 0.013), side(w, a0, 0.013)];
        const [r, t] = [side(u, hem[i]!, lift), side(w, hem[i + 1]!, lift)];
        h.two(p[0], p[1], c.mane, q[0], q[1], c.mane, t[0], t[1], c.maneTip);
        h.two(p[0], p[1], c.mane, t[0], t[1], c.maneTip, r[0], r[1], c.maneTip);
      }
    return;
  }
  // The roots: a ridge of hair standing along the crest, so no skin shows between the locks.
  const ridge = Array.from({ length: 12 }, (_, i) => i / 11);
  for (const [a0, a1, lift] of [
    [-0.02, -0.5, 0.006],
    [-0.5, -1.05, 0.0035],
    [0.02, 0.42, 0.005],
  ] as const)
    for (let i = 0; i < 11; i++) {
      const [p, q] = [side(ridge[i]!, a0, 0.009), side(ridge[i + 1]!, a0, 0.009)];
      const [r, t] = [side(ridge[i]!, a1, lift), side(ridge[i + 1]!, a1, lift)];
      h.tri3(p[0], p[1], q[0], q[1], t[0], t[1], c.mane);
      h.tri3(p[0], p[1], t[0], t[1], r[0], r[1], c.mane);
    }
  yield;
  for (let i = 0; i < 22; i++) {
    if (i === 12) yield;
    // Two layers of locks fallen to the off side, the under one longer.
    const upper = i % 2 === 1;
    const u = 0.985 - (i / 21) * 0.95;
    const wild = Math.sin(i * 12.9898) * 43758.5453;
    const r = wild - Math.floor(wild);
    const [top] = crest(u);
    const fall = (upper ? 0.95 : 1.25) + 0.25 * r;
    const [mid, mn] = side(u - 0.02, -fall, 0.007 + (upper ? 0.004 : 0));
    const down = add(mid, [0, -1, -0.12], (upper ? 0.012 : 0.03) + 0.016 * r);
    h.lock({
      from: add(top, [-0.4, 0.4, 0], 0.008),
      to: down,
      out: norm(add(mn, [0, 0.35, 0], 1)),
      w: 0.0125 + 0.003 * r,
      belly: 0.016,
      root: 0.8,
      sweep: (r - 0.5) * 0.02,
      paint: tone(c.mane, c.maneTip, upper ? 0.32 * r : 0.05),
      tip: tone(c.mane, c.maneTip, 0.6 + 0.4 * r),
      round: 0.35,
    });
    if (i % 2) continue;
    const [to, tn] = side(u - 0.03 - 0.02 * r, 0.52 + 0.4 * r, 0.0045);
    h.lock({
      from: add(top, [0.4, 0.4, 0], 0.008),
      to,
      out: norm(add(tn, [0, 0.5, 0], 1)),
      w: 0.0155,
      belly: 0.009,
      root: 0.9,
      sweep: (0.5 - r) * 0.026,
      paint: tone(c.mane, c.maneTip, 0.3 * r),
      tip: c.maneTip,
      round: 0.35,
    });
  }
  yield;
  // The forelock, down between the eyes.
  for (const [x, d, len] of [
    [-0.012, -0.012, 0.85],
    [0.012, 0.009, 0.9],
    [-0.004, -0.004, 1.15],
    [0.006, 0.004, 1.05],
    [0, 0.001, 0.7],
  ] as const)
    h.lock({
      from: [x, 0.609, 0.296],
      to: [x + d, 0.609 - 0.05 * len, 0.302 + 0.062 * len],
      out: [d * 12, 0.75, 0.65],
      w: 0.0095,
      belly: 0.011,
      root: 0.8,
      paint: c.mane,
      tip: c.maneTip,
      round: 0.8,
    });
  // The bridle: a band round the nose, the cheek pieces up to the poll, a brass boss under each ear.
  h.wear('warm');
  const down: V3 = [0, -0.64, 0.77];
  const upFace: V3 = [0, 0.77, 0.64];
  const round = (k: number, lift: number): [V3, V3][] =>
    Array.from({ length: 19 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2;
      return touch(field, faceAt(k), [Math.sin(a), upFace[1] * Math.cos(a), upFace[2] * Math.cos(a)], lift);
    });
  strap(h, round(0.62, 0.0032), down, 0.0125, STRAP);
  for (const s of [-1, 1]) {
    // (Up the cheek and behind the eye.)
    const cheek = (
      [
        [0.504, 0.394],
        [0.523, 0.371],
        [0.544, 0.349],
        [0.567, 0.322],
        [0.588, 0.302],
      ] as const
    ).map(([y, z]) => touch(field, [0, y, z], [s, 0, 0], 0.0026));
    const w = 0.0078;
    for (let i = 0; i < cheek.length - 1; i++) {
      const [[p, np], [q, nq]] = [cheek[i]!, cheek[i + 1]!];
      h.tri3(add(p, upFace, -w / 2), np, add(p, upFace, w / 2), np, add(q, upFace, w / 2), nq, STRAP);
      h.tri3(add(p, upFace, -w / 2), np, add(q, upFace, w / 2), nq, add(q, upFace, -w / 2), nq, STRAP);
    }
    const [bp, bn] = touch(field, [0, 0.579, 0.311], [s, 0, 0], 0.004);
    h.spot(bp, bn, 0.0062, 0.0022, 9, BRASS);
  }
}

/** The tail: a dock, then locks to the hocks, the longest in the middle, straight as it hangs. */
function tailOf(h: Hide, c: Coat, near: boolean): void {
  const { root } = COB.tail;
  const at = (down: number, back: number): V3 => [0, root[1] - down, root[2] - back];
  const ring = (down: number, back: number, r: number): { p: V3; rx: number; ry: number } => ({
    p: at(down, back),
    rx: r,
    ry: r,
  });
  h.wear('fur');
  h.skin({
    rings: near
      ? [
          ring(-0.006, -0.008, 0.011),
          ring(0.004, 0.018, 0.0145),
          ring(0.03, 0.04, 0.0195),
          ring(0.075, 0.052, 0.025),
          ring(0.13, 0.055, 0.0265),
          ring(0.185, 0.054, 0.021),
          ring(0.235, 0.053, 0.012),
          ring(0.262, 0.052, 0),
        ]
      : [
          ring(-0.004, -0.004, 0.014),
          ring(0.04, 0.042, 0.022),
          ring(0.13, 0.055, 0.03),
          ring(0.262, 0.052, 0),
        ],
    seg: near ? 9 : 5,
    paint: (p) => tone(c.mane, c.maneTip, 0.6 * step(root[1] - 0.1, root[1] - 0.26, p[1])),
  });
  if (!near) return;
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + 0.5;
    const d: V3 = [Math.sin(a), 0, Math.cos(a)];
    const from = 0.03 + 0.012 * (i % 6);
    const len = 0.15 + 0.014 * ((i * 5) % 6);
    h.lock({
      from: add(at(from, 0.04 + 0.1 * Math.min(0.1, from)), d, 0.0145),
      to: add(at(Math.min(0.27, from + len), 0.053), d, 0.0085),
      out: [d[0], 0.12, d[2]],
      w: 0.0118,
      belly: 0.0125,
      root: 0.4,
      sweep: (i % 2 ? 1 : -1) * 0.006,
      paint: tone(c.mane, c.maneTip, 0.4 * ((i * 3) % 4) * 0.33),
      tip: c.maneTip,
      round: 0.8,
    });
  }
}

/** The carter's cob in one of three coats at a make. */
export function* cobArt(coat: number, level: AnimalLevel): Steps<AnimalArt> {
  const c = COATS[coat % COATS.length]!;
  const near = level === 'near';
  const [body, head, tail] = [new Hide(0.5), new Hide(0.5), new Hide(0.5)];
  const f = yield* stockForms(COB, near);
  yield;
  yield* bodyOf(body, c, near, f);
  yield;
  yield* harness(body, c, near, f);
  yield;
  yield* headOf(head, c, near, f);
  yield;
  tailOf(tail, c, near);
  yield;
  const own = coatOf(c);
  const { shank, hoof } = COB.measures;
  const limbs = yield* formedLimbs(level, COB.legs, {
    measures: COB.measures,
    thigh: COB.thigh,
    shoulder: COB.shoulder,
    hip: COB.hip,
    blade: COB.blade,
    light: f.light,
    upper: (p, n) => tone(own(p, n), c.shin, 0.88 * step(0.2, 0.135, p[1])),
    // (Far, the shank whitens to the ground as the feather does.)
    lower: near ? c.shin : (p) => tone(c.shin, WHITE, 0.95 * step(-0.03, -0.07, p[1])),
    hoofPaint: 0x5a4b44,
    // The feather: long white hair from below the knee, spread over the hoof.
    hidden: 0.56,
    dress: (h, l) => {
      h.wear('fur');
      const ring = (y: number, r: number, z = 0): { p: V3; rx: number; ry: number } => ({
        p: [0, y, z],
        rx: r,
        ry: r * 1.1,
      });
      const hem = -l + 0.012;
      h.skin({
        rings: [
          ring(-l * 0.4, shank * 0.98, -0.001),
          ring(-l * 0.51, shank * 1.24, -0.001),
          ring(-l + 0.038, shank * 1.5, -0.001),
          ring(-l + 0.022, hoof * 1.12, 0.003),
          ring(hem, hoof * 1.3, 0.005),
        ],
        seg: 14,
        up: [0, 0, 1],
        // It ends in points, longest behind.
        warp: (p) => {
          if (p[1] > hem + 0.001) return p;
          const a = Math.atan2(p[0], p[2] - 0.005);
          const long = 0.0055 * Math.cos(a * 7) - 0.003 * Math.max(0, -Math.cos(a));
          return [p[0], Math.max(-l + 0.002, p[1] - long), p[2]];
        },
        paint: (p) =>
          tone(
            tone(c.shin, WHITE, step(-l * 0.42, -l * 0.58, p[1])),
            0xdccfc0,
            0.35 * step(hem + 0.016, hem, p[1]),
          ),
      });
      for (const [a, len] of [
        [2.35, 0.9],
        [Math.PI, 1],
        [-2.35, 0.9],
      ] as const) {
        const d: V3 = [Math.sin(a), 0, Math.cos(a)];
        h.lock({
          from: add([0, -l + 0.052, -0.002], d, shank * 1.25),
          to: add([0, -l + 0.004, 0], d, hoof * 1.42 * len),
          out: [d[0], 0.3, d[2]],
          w: 0.0115,
          belly: 0.004,
          root: 0.6,
          paint: WHITE,
          tip: 0xe3d6c6,
          both: true,
          round: 0.7,
        });
      }
    },
  });
  return yield* stockArt(COB, { body, head, tail }, limbs);
}
