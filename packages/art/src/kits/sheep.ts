// The sheep. A flock is of one breed, and a breed is a wool, a face and a pair of legs: the down
// sheep, cream wool on a charcoal face; the hill sheep, gray and white-faced, the rams with a curl of
// horn; and the heath sheep, brown with a blaze. Each stands in its fleece, in curls laid row over row
// so that they break its outline; shorn, thin and faintly combed, for the summer; and there
// are lambs, all legs and ears. Tile units, facing +z on y 0.
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import { animalArt, grazeAngle, type AnimalArt, type AnimalLevel } from './animals';
import { bump, Hide, norm, ringsAt, step, tone, type Mark, type Paint, type Ring } from './coat';
import { paintedLimbs, type PaintedLimb } from './limbs';

/** What a sheep is wearing: its fleece, its fleece and a ram's horns, nothing but a clip, or a lamb's first wool. */
export type SheepGuise = 'fleece' | 'lamb' | 'ram' | 'ramShorn' | 'shorn';

interface Breed {
  wool: number;
  deep: number;
  /** Shorn, the short wool left. */
  clip: number;
  face: number;
  muzzle: number;
  leg: number;
  /** The inside of an ear. */
  inner: number;
  eye: number;
  /** A white blaze down the face. */
  blaze?: number;
  horn: number;
}

const BREEDS: readonly Breed[] = [
  {
    wool: 0xf6eedd,
    deep: 0xc2b3ae,
    clip: 0xeaddc6,
    face: 0x3a312f,
    muzzle: 0x5b4d49,
    leg: 0x3a312f,
    inner: 0x8b6a66,
    eye: 0xd8a44a,
    horn: 0xd2bd95,
  },
  {
    wool: 0xc4bcb6,
    deep: 0x8a7f86,
    clip: 0xa9a09c,
    face: 0xf2ebe0,
    muzzle: 0xd9c4ba,
    leg: 0xece3d5,
    inner: 0xdba9a0,
    eye: 0x3a2c22,
    horn: 0xd2bd95,
  },
  {
    wool: 0x96704e,
    deep: 0x5f4540,
    clip: 0x7d5c44,
    face: 0x4a3530,
    muzzle: 0x6b524a,
    leg: 0x4a3530,
    inner: 0x9b736a,
    eye: 0xd8a44a,
    blaze: 0xf3ebde,
    horn: 0xc9b189,
  },
];

/** How many breeds of sheep there are. */
export const SHEEP_BREEDS = BREEDS.length;

/** A fleece's shape under the curls: rump to chest, deep and round, the belly hanging. */
const BARREL: Ring[] = [
  { p: [0, 0.246, -0.208], rx: 0, ry: 0 },
  { p: [0, 0.247, -0.188], rx: 0.08, ry: 0.082 },
  { p: [0, 0.238, -0.12], rx: 0.114, ry: 0.109 },
  { p: [0, 0.232, -0.015], rx: 0.119, ry: 0.113 },
  { p: [0, 0.238, 0.08], rx: 0.109, ry: 0.108 },
  { p: [0, 0.25, 0.142], rx: 0.081, ry: 0.086 },
  { p: [0, 0.256, 0.17], rx: 0, ry: 0 },
];

/** A point on rings along z at `z` and the angle `a` from the top, and the way out of the skin there. */
function onRings(rings: readonly Ring[], z: number, a: number): [V3, V3] {
  let i = 0;
  while (i < rings.length - 2 && rings[i + 1]!.p[2] < z) i++;
  const [r, q] = [rings[i]!, rings[i + 1]!];
  const t = Math.min(1, Math.max(0, (z - r.p[2]) / (q.p[2] - r.p[2])));
  const mix = (x: number, y: number): number => x + (y - x) * t;
  const [rx, ry, cy] = [mix(r.rx, q.rx), mix(r.ry, q.ry), mix(r.p[1], q.p[1])];
  // How fast it draws in along the spine tips the skin toward the nearer end.
  const tip = -(q.rx + q.ry - r.rx - r.ry) / 2 / (q.p[2] - r.p[2]);
  const n = norm([Math.sin(a) / Math.max(rx, 0.02), Math.cos(a) / Math.max(ry, 0.02), 0]);
  return [
    [Math.sin(a) * rx, cy + Math.cos(a) * ry, z],
    norm([n[0], n[1], Math.max(-2.5, Math.min(2.5, tip))]),
  ];
}

const hash = (seed: number, i: number, k: number): number => {
  const s = Math.sin(seed * 7.3 + i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** The wool's two paints: its crowns, cooler underneath, and the foot of a curl where it tucks under the next. */
const crownOf =
  (br: Breed): Paint =>
  (_p, n) =>
    tone(br.wool, br.deep, 0.42 * step(0.25, -0.8, n[1]));
const footOf =
  (br: Breed): Paint =>
  (_p, n) =>
    tone(br.wool, br.deep, 0.72 + 0.28 * step(0.4, -0.7, n[1]));

/** The curls of a fleece: rows round the barrel from rump to chest, each lying in the gaps of the last. */
function fleece(h: Hide, br: Breed, seed: number): void {
  const [crown, foot] = [crownOf(br), footOf(br)];
  const rows = [-0.2, -0.15, -0.092, -0.032, 0.028, 0.088, 0.14];
  rows.forEach((z, r) => {
    const end = r === 0 || r === rows.length - 1;
    const reach = end ? 1.8 : 2.3;
    const n = r === 0 ? 4 : end ? 5 : r % 2 ? 6 : 7;
    for (let i = 0; i < n; i++) {
      const k = r * 11 + i;
      const a = ((i / (n - 1)) * 2 - 1) * reach + (hash(seed, k, 1) - 0.5) * 0.24;
      const [p, out] = onRings(BARREL, z + (hash(seed, k, 2) - 0.5) * 0.024, a);
      const s = 0.86 + 0.34 * hash(seed, k, 3);
      // The wool falls down the sides and back.
      const lie = norm([
        Math.sin(a) * 0.9,
        -Math.abs(Math.sin(a)) - 0.12,
        -0.55 + (hash(seed, k, 4) - 0.5) * 0.9,
      ]);
      h.curl({
        at: p,
        out,
        lie,
        r: 0.042 * s,
        h: 0.031 * s,
        n: 6,
        crown,
        foot,
        spin: hash(seed, k, 5),
      });
    }
  });
}

const FACE: Ring[] = [
  { p: [0, 0.335, 0.196], rx: 0, ry: 0 },
  { p: [0, 0.331, 0.21], rx: 0.032, ry: 0.03 },
  { p: [0, 0.317, 0.24], rx: 0.037, ry: 0.039 },
  { p: [0, 0.291, 0.281], rx: 0.0265, ry: 0.032 },
  { p: [0, 0.268, 0.313], rx: 0.0225, ry: 0.0235 },
  { p: [0, 0.256, 0.331], rx: 0, ry: 0 },
];

/** The face: a long Roman nose, the eyes out at the sides of a flat brow, ears that hang out level. */
function face(h: Hide, br: Breed, near: boolean, k = 1, eyes = 0.0088): void {
  const marks: Mark[] = [
    // The bare muzzle, and a blaze where the breed has one.
    { at: (p) => p[2] - 0.303 + (p[1] - 0.262) * 0.35, paint: br.muzzle },
  ];
  if (br.blaze !== undefined)
    marks.unshift({
      at: (p, n) => 0.011 + 0.006 * step(0.26, 0.21, p[2]) - Math.abs(p[0]) - (n[1] + n[2] < 0.1 ? 1 : 0),
      paint: br.blaze,
    });
  h.skin({
    rings: near ? FACE : FACE.filter((_, i) => i !== 1 && i !== 3),
    seg: near ? 8 : 5,
    turn: near ? 0 : 0.5,
    shape: (u, a) =>
      1 +
      0.1 * Math.max(0, Math.cos(a)) ** 2 * bump(u, 0.62, 0.28) +
      0.1 * Math.max(0, -Math.cos(a)) * bump(u, 0.42, 0.24),
    paint: (_p, n) => tone(br.face, 0x9a8a92, 0.1 * step(0.4, 1, n[1])),
    marks: near ? marks : undefined,
  });
  for (const s of [-1, 1]) {
    // An ear: a leaf from the side of the poll, out and a little down, its pink side forward.
    const root: V3 = [s * 0.027, 0.329, 0.213];
    const tip: V3 = [s * 0.092 * k, 0.311, 0.203];
    if (near) {
      h.lock({
        from: root,
        to: tip,
        out: [0, 0.35, 1],
        w: 0.0165 * k,
        belly: 0.004,
        root: 0.5,
        paint: br.inner,
      });
      h.lock({
        from: root,
        to: tip,
        out: [0, 0.35, -1],
        w: 0.0175 * k,
        belly: 0.006,
        root: 0.5,
        paint: br.face,
      });
      // Gold with the pupil lying across it on a dark face, dark on a pale one; the lid low, for she is a sheep.
      const pale = br.eye < 0x500000;
      h.eye({
        at: [s * 0.0352, 0.3195, 0.2485],
        out: [s * 0.93, 0.28, 0.3],
        r: eyes,
        iris: br.eye,
        pupil: pale ? undefined : 0x17110f,
        slit: true,
        lid: 0.75,
        lidPaint: pale ? 0x6d574c : tone(br.face, 0x000000, 0.4),
      });
      h.spot([s * 0.0092, 0.2665, 0.3215], [s * 0.45, 0.25, 1], 0.0036, 0.0006, 4, 0x1d1614, 1.4);
    } else {
      const [up, low]: [V3, V3] = [
        [s * 0.014, 0.341, 0.212],
        [s * 0.014, 0.317, 0.212],
      ];
      for (const z of [1, -1]) h.tri3(up, [0, 0.5, z], low, [0, 0.1, z], tip, [0, 0.3, z], br.face);
    }
  }
}

/** A ram's horn: out from the poll, back, down and forward again under the ear. */
function horn(h: Hide, br: Breed, near: boolean): void {
  const turns: [number, number, number, number][] = [
    // side, up, forward (from the poll), radius
    [0.012, 0.014, 0.012, 0.0185],
    [0.034, 0.03, -0.006, 0.0185],
    [0.054, 0.022, -0.03, 0.0165],
    [0.066, -0.006, -0.036, 0.0145],
    [0.07, -0.034, -0.016, 0.0118],
    [0.074, -0.04, 0.014, 0.0085],
    [0.083, -0.024, 0.032, 0.005],
    [0.09, -0.008, 0.032, 0],
  ];
  for (const s of [-1, 1]) {
    const pts = (near ? turns : turns.filter((_, i) => i % 2 === 0 || i === 7)).map(
      ([x, y, z, r]) => [[s * x, 0.33 + y, 0.215 + z] as V3, r] as const,
    );
    h.bar(
      pts.map(([p]) => p),
      pts.map(([, r]) => r),
      near ? 4 : 3,
      // Ringed as it grew.
      (p) => tone(br.horn, 0x9a7f63, 0.35 + 0.35 * Math.sin((p[1] + p[2] * 0.6) * 260)),
    );
  }
}

const NECK: Ring[] = [
  { p: [0, 0.236, 0.075], rx: 0.07, ry: 0.078 },
  { p: [0, 0.268, 0.145], rx: 0.062, ry: 0.066 },
  { p: [0, 0.3, 0.198], rx: 0.046, ry: 0.05 },
  { p: [0, 0.315, 0.222], rx: 0, ry: 0 },
];

function woolHead(h: Hide, br: Breed, near: boolean): void {
  if (!near) {
    h.skin({
      rings: NECK,
      seg: 6,
      shape: (u, a) => 1.16 + 0.08 * Math.cos(a * 3) * Math.cos(u * 9),
      paint: (_p, n) => tone(br.wool, br.deep, 0.2 + 0.45 * step(0.2, -0.7, n[1])),
    });
    h.lock({
      from: [0, 0.35, 0.19],
      to: [0, 0.338, 0.246],
      out: [0, 1, 0.2],
      w: 0.03,
      belly: 0.012,
      root: 0.8,
      paint: br.wool,
    });
    return;
  }
  const [crown, foot] = [crownOf(br), footOf(br)];
  h.skin({ rings: NECK, seg: 6, paint: foot });
  // The ruff, and a topknot falling over the brow.
  for (const [z, n, off] of [
    [0.118, 5, 0],
    [0.176, 5, 0.5],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (((i + off) / n) * 2 - 1) * Math.PI + Math.PI / n;
      const [p, out] = onRings(NECK, z, a);
      const r = 0.038 - off * 0.008;
      h.curl({
        at: p,
        out,
        lie: norm([Math.sin(a), -0.5, -0.5]),
        r,
        h: 0.027,
        crown,
        foot,
        spin: hash(3, i, n),
      });
    }
  h.curl({
    at: [0, 0.348, 0.206],
    out: norm([0, 0.93, 0.2]),
    lie: [0, -0.4, 1],
    r: 0.027,
    h: 0.021,
    crown,
    foot,
  });
  for (const s of [-1, 1])
    h.curl({
      at: [s * 0.018, 0.345, 0.218],
      out: norm([s * 0.5, 0.8, 0.4]),
      lie: norm([s * 0.3, -0.5, 1]),
      r: 0.019,
      h: 0.018,
      crown,
      foot,
      spin: 0.3 * s,
    });
}

/** The far fleece: the barrel itself in lumps, light on the crowns and deep between. */
function farFleece(h: Hide, br: Breed): void {
  const lump = (u: number, a: number): number => Math.cos(u * Math.PI * 8) * Math.cos(a * 4);
  const z = [-0.226, -0.196, -0.145, -0.09, -0.034, 0.022, 0.078, 0.13, 0.17];
  h.skin({
    rings: z.map((q, i) => {
      const [side, up] = [onRings(BARREL, q, Math.PI / 2)[0], onRings(BARREL, q, 0)[0]];
      const end = i === 0 || i === z.length - 1;
      const cy = onRings(BARREL, q, Math.PI / 2)[0][1];
      return { p: [0, cy, q] as V3, rx: end ? 0 : side[0], ry: end ? 0 : up[1] - cy };
    }),
    seg: 8,
    shape: (u, a) => 1.17 + 0.1 * lump(u, a),
    paint: (p, n) => {
      const u = z.findIndex((q) => Math.abs(q - p[2]) < 0.012);
      const a = Math.round((Math.atan2(p[0], p[1] - 0.24) / Math.PI) * 4);
      return tone(br.wool, br.deep, ((u + a) & 1 ? 0.62 : 0) + 0.38 * step(0.15, -0.8, n[1]));
    },
  });
}

const LEGS: QuadLegs = [
  quadLeg({ x: 0.058, z: 0.112, upper: 0.098, lower: 0.074, bend: 1, rest: [0.2, -0.15] }),
  quadLeg({ x: -0.058, z: 0.112, upper: 0.098, lower: 0.074, bend: 1, rest: [0.2, -0.15] }),
  quadLeg({ x: 0.058, z: -0.135, upper: 0.112, lower: 0.07, bend: -1, rest: [-0.36, 0.2] }),
  quadLeg({ x: -0.058, z: -0.135, upper: 0.112, lower: 0.07, bend: -1, rest: [-0.36, 0.2] }),
];

function limbShape(br: Breed): PaintedLimb {
  return {
    top: 0.024,
    depth: 1.25,
    joint: 0.0125,
    shank: 0.0078,
    foot: 'cloven',
    footR: 0.0115,
    upper: br.leg,
    lower: br.leg,
    hoof: tone(br.leg, 0x1c1716, 0.7),
  };
}

/** A shorn sheep's frame: a goat's, very nearly. */
const SHORN: Ring[] = [
  { p: [0, 0.25, -0.196], rx: 0, ry: 0 },
  { p: [0, 0.254, -0.182], rx: 0.05, ry: 0.056 },
  { p: [0, 0.248, -0.13], rx: 0.071, ry: 0.076 },
  { p: [0, 0.236, -0.03], rx: 0.079, ry: 0.079 },
  { p: [0, 0.236, 0.06], rx: 0.073, ry: 0.082 },
  { p: [0, 0.246, 0.128], rx: 0.054, ry: 0.066 },
  { p: [0, 0.254, 0.158], rx: 0, ry: 0 },
];

/** What the shears leave: a thin sheep in short wool, combed in bands where the blades went round her. */
function shorn(body: Hide, head: Hide, br: Breed, near: boolean): void {
  const pale = tone(br.clip, br.wool, 0.7);
  const paint: Paint = (_p, n) => tone(br.clip, br.deep, 0.45 * step(0.25, -0.8, n[1]));
  const swath: Paint = (_p, n) => tone(pale, br.deep, 0.45 * step(0.25, -0.8, n[1]));
  body.skin({
    rings: ringsAt(SHORN, near ? 14 : 6),
    seg: near ? 9 : 7,
    // The hips show, and the hollow before them.
    shape: (u, a) => {
      const w = Math.min(a, Math.PI * 2 - a);
      return (
        1 +
        0.12 * bump(u, 0.27, 0.13) * Math.max(0, Math.cos(2 * (w - 0.8))) -
        0.1 * bump(u, 0.45, 0.14) * step(0.9, 0.2, Math.abs(w - 1.6))
      );
    },
    // Each swath leans back over the ribs, the way the shearer turned her.
    warp: near ? (p) => [p[0], p[1], p[2] + (p[1] - 0.24) * 0.16] : undefined,
    paint,
    band: near ? (i) => (i % 2 ? swath : undefined) : undefined,
  });
  head.skin({
    rings: [
      { p: [0, 0.244, 0.075], rx: 0.048, ry: 0.066 },
      { p: [0, 0.282, 0.15], rx: 0.036, ry: 0.048 },
      { p: [0, 0.318, 0.204], rx: 0.028, ry: 0.034 },
      { p: [0, 0.326, 0.222], rx: 0, ry: 0 },
    ],
    seg: near ? 7 : 5,
    paint,
  });
  if (near)
    head.curl({
      at: [0, 0.342, 0.208],
      out: norm([0, 0.95, 0.15]),
      lie: [0, -0.3, 1],
      r: 0.02,
      h: 0.013,
      crown: pale,
      foot: br.clip,
    });
}

/** A lamb's legs: long for it, and not quite in hand. */
const LAMB_LEGS: QuadLegs = [
  quadLeg({ x: 0.033, z: 0.062, upper: 0.072, lower: 0.06, bend: 1, rest: [0.16, -0.12] }),
  quadLeg({ x: -0.033, z: 0.062, upper: 0.072, lower: 0.06, bend: 1, rest: [0.16, -0.12] }),
  quadLeg({ x: 0.034, z: -0.07, upper: 0.08, lower: 0.057, bend: -1, rest: [-0.36, 0.2] }),
  quadLeg({ x: -0.034, z: -0.07, upper: 0.08, lower: 0.057, bend: -1, rest: [-0.36, 0.2] }),
];

function lamb(body: Hide, head: Hide, tail: Hide, br: Breed, near: boolean): void {
  // Tight new wool, whiter than its mother's: small knots all over, no curls yet.
  const wool = tone(br.wool, 0xffffff, 0.35);
  const foot = tone(wool, br.deep, 0.55);
  const n = near ? 9 : 6;
  const len = near ? 9 : 5;
  const rings: Ring[] = Array.from({ length: len }, (_, i) => {
    const u = i / (len - 1);
    const k = i === 0 || i === len - 1 ? 0 : Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.55);
    return {
      p: [0, 0.153 + 0.012 * (1 - u) * u * 4 + 0.012 * step(0.6, 1, u), -0.112 + 0.206 * u] as V3,
      rx: 0.045 * k,
      ry: 0.05 * k,
    };
  });
  let i = 0;
  body.skin({
    rings,
    seg: n,
    shape: (u, a) =>
      1.03 + (near ? 0.075 : 0.05) * Math.cos(u * Math.PI * (len - 1)) * Math.cos(a * (near ? 4.5 : 3)),
    paint: (_p, m) => tone(wool, foot, (i++ % 2 ? 0.55 : 0.05) + 0.4 * step(0.2, -0.8, m[1])),
  });
  head.skin({
    rings: [
      { p: [0, 0.152, 0.05], rx: 0.034, ry: 0.041 },
      { p: [0, 0.184, 0.088], rx: 0.026, ry: 0.031 },
      { p: [0, 0.21, 0.112], rx: 0.019, ry: 0.022 },
      { p: [0, 0.216, 0.12], rx: 0, ry: 0 },
    ],
    seg: near ? 7 : 5,
    paint: (_p, m) => tone(wool, foot, 0.2 + 0.4 * step(0.2, -0.8, m[1])),
  });
  const poll: V3 = [0, 0.33, 0.2];
  const at: V3 = [0, 0.226, 0.108];
  head.within(0.74, poll, at, () => {
    face(head, br, near, 1.18, 0.0112);
    if (near)
      head.curl({
        at: [0, 0.343, 0.21],
        out: norm([0, 0.93, 0.2]),
        lie: [0, -0.3, 1],
        r: 0.026,
        h: 0.017,
        crown: wool,
        foot,
      });
  });
  // The tail, long until somebody docks it, and never still.
  const to = near ? tail : body;
  to.bar(
    [
      [0, 0.176, -0.104],
      [0, 0.158, -0.123],
      [0, 0.118, -0.126],
      ...(near ? [[0, 0.088, -0.122] as V3] : []),
      [0, 0.074, -0.119],
    ],
    near ? [0.01, 0.0125, 0.0125, 0.0105, 0] : [0.01, 0.012, 0.01, 0],
    near ? 5 : 3,
    (_p, m) => tone(wool, foot, 0.15 + 0.5 * step(0.2, -0.6, m[1])),
  );
}

/** A sheep of a breed in a guise, at a make. */
export function sheepArt(breed: number, level: AnimalLevel, guise: SheepGuise = 'fleece'): AnimalArt {
  const br = BREEDS[breed % BREEDS.length]!;
  const near = level === 'near';
  if (guise === 'ram' || guise === 'ramShorn') {
    // A ram is a ewe with another head on, so a flock's bodies and legs stay in the batches they are in.
    const ewe = animalArt('sheep', breed, level, guise === 'ram' ? 'fleece' : 'shorn');
    const head = new Hide(0.36);
    if (guise === 'ram') woolHead(head, br, near);
    else shorn(new Hide(), head, br, near);
    face(head, br, near);
    horn(head, br, near);
    return { ...ewe, head: head.build() };
  }
  const young = guise === 'lamb';
  const tall = young ? 0.24 : 0.36;
  const body = new Hide(tall);
  const head = new Hide(tall);
  const tail = new Hide(tall);
  const legs = young ? LAMB_LEGS : LEGS;
  const bare = guise === 'shorn';
  if (young) lamb(body, head, tail, br, near);
  else {
    if (bare) shorn(body, head, br, near);
    else {
      if (near) {
        body.skin({ rings: BARREL.filter((_, i) => i !== 3), seg: 6, paint: footOf(br) });
        fleece(body, br, breed);
      } else farFleece(body, br);
      woolHead(head, br, near);
    }
    face(head, br, near);
    // The docked tail, a last curl hanging over the breech.
    const to = near ? tail : body;
    const slim = bare ? 0.7 : 1;
    to.curl({
      at: [0, 0.266, bare ? -0.196 : -0.226],
      out: norm([0, 0.3, -1]),
      lie: [0, -1, 0],
      r: 0.025 * slim,
      h: 0.024 * slim,
      long: 1.6,
      n: near ? 6 : 3,
      crown: bare ? br.clip : crownOf(br),
      foot: footOf(br),
    });
  }
  const shape = limbShape(br);
  const k = young ? 0.68 : 1;
  const limbs = paintedLimbs(level, legs, {
    ...shape,
    // Short wool to the thigh, where a fleece hid it.
    ...(bare ? { upperMarks: [{ at: (p: V3) => p[1] + 0.052, paint: br.clip }] } : {}),
    top: shape.top * k,
    joint: shape.joint * (young ? 0.8 : 1),
    shank: shape.shank * (young ? 0.78 : 1),
    footR: shape.footR * (young ? 0.76 : 1),
  });
  const neck: V3 = young ? [0, 0.158, 0.062] : [0, 0.235, 0.1];
  const muzzle: V3 = young ? [0, 0.226 - 0.074 * 0.74, 0.108 + 0.131 * 0.74] : [0, 0.256, 0.331];
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck,
    stride: young ? 0.13 : 0.19,
    pace: young ? 0.24 : 0.18,
    shadow: young ? 0.13 : 0.22,
    quad: { legs, limbs },
    tail: near ? tail.build() : undefined,
    tailRoot: young ? [0, 0.176, -0.104] : [0, 0.288, -0.2],
    graze: grazeAngle(neck, muzzle),
  };
}
