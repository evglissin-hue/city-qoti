// The yard cat's near make, painted with kits/coat.ts. Three ways a cat keeps a yard, by the seed: sitting
// up with its tail round its feet, loafed with its paws tucked under, or curled nose to tail. Four coats: a
// ginger tabby, a gray tabby, a black with a white bib and mittens, and a cream with a darker mask. Facing
// +z, on y 0, tiles. The dressing layer draws its pieces still, so the cat is all in the sculpt.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { add, blots, Hide, lerp3, step, tone, type Mark, type Ring } from './coat';

export type CatPose = 'sit' | 'loaf' | 'curl';

interface CatCoat {
  fur: number;
  light: number;
  /** The stripes of a tabby, the mask of the cream. */
  dark: number;
  tabby: boolean;
  /** A white bib, belly and mittens. */
  bib: boolean;
  iris: number;
}

/** The coats: the fur, its light (the bib, the belly, the muzzle), its dark. */
const CAT_COATS: readonly CatCoat[] = [
  { fur: 0xd08a45, light: 0xf5e6c8, dark: 0x9a5426, tabby: true, bib: true, iris: 0xb9c25a },
  { fur: 0x9a958c, light: 0xe6e0d4, dark: 0x57524c, tabby: true, bib: false, iris: 0xc9b04a },
  { fur: 0x33302f, light: 0xf2ecdf, dark: 0x201d1c, tabby: false, bib: true, iris: 0xb9c25a },
  { fur: 0xe9d9b6, light: 0xf8f1e0, dark: 0x9a7a58, tabby: false, bib: false, iris: 0x7fa6b8 },
];
const NOSE = 0xc98a86;
const LID = 0x2a2220;
const INNER = 0xd9a8a0;

/** The pose by the seed, as the yard's far make chooses it. */
export function catPose(seed: number): CatPose {
  return (['sit', 'loaf', 'curl'] as const)[Math.floor(Math.abs(seed) / 4) % 3]!;
}

/** The coat by the seed (0 to 3). */
export function catCoat(seed: number): number {
  return Math.abs(seed) % 4;
}

/** A face, its middle at `at` and turned by `turn`: broad cheeks, a short muzzle, ears, whiskers, eyes open or shut. */
function face(h: Hide, c: CatCoat, at: V3, turn: number, nod: number, asleep: boolean): void {
  const [s, k] = [Math.sin(turn), Math.cos(turn)];
  const [sn, cn] = [Math.sin(nod), Math.cos(nod)];
  // The head's own frame: x to its side, y up, z the way it looks.
  const dir = (x: number, y: number, z: number): V3 => {
    const [yy, zz] = [y * cn - z * sn, y * sn + z * cn];
    return [x * k + zz * s, yy, -x * s + zz * k];
  };
  const P = (x: number, y: number, z: number): V3 => add(at, dir(x, y, z));
  const read = (p: V3): V3 => {
    const d: V3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
    const [x, zz] = [d[0] * k - d[2] * s, d[0] * s + d[2] * k];
    return [x, d[1] * cn + zz * sn, -d[1] * sn + zz * cn];
  };
  const edge = blots(17, 120);
  const muzzle: Mark = {
    at: (p) => {
      const q = read(p);
      const w = 0.0125 - 0.55 * Math.max(0, q[1] + 0.001) - Math.abs(q[0]) + 0.0012 * edge(p);
      return c.bib ? Math.min(w, q[2] - 0.004) : Math.min(-0.003 - q[1] + 0.0012 * edge(p), q[2] - 0.006);
    },
    paint: c.light,
  };
  const mask: Mark = {
    at: (p) => {
      const q = read(p);
      return 0.0155 - Math.hypot(q[0], q[1] + 0.001) + 0.0014 * edge(p) - (q[2] > 0 ? 0 : 1);
    },
    paint: tone(c.fur, c.dark, 0.72),
  };
  const ring = (z: number, y: number, rx: number, ry: number): Ring => ({ p: P(0, y, z), rx, ry });
  h.skin({
    rings: [
      ring(-0.021, 0, 0, 0),
      ring(-0.015, 0.001, 0.017, 0.0155),
      ring(-0.004, 0.002, 0.0235, 0.0205),
      ring(0.008, 0, 0.022, 0.018),
      ring(0.0165, -0.0035, 0.0145, 0.0115),
      ring(0.0225, -0.006, 0.0085, 0.0065),
      ring(0.0245, -0.006, 0, 0),
    ],
    seg: 9,
    side: dir(1, 0, 0),
    paint: c.fur,
    marks: c.fur === CAT_COATS[3]!.fur ? [mask] : [muzzle],
  });
  h.spot(P(0, -0.0015, 0.0232), dir(0, 0.3, 1), 0.0026, 0.0009, 3, NOSE, 1.3, Math.PI / 6);
  for (const x of [-1, 1]) {
    h.stroke(
      P(0.0002 * x, -0.0045, 0.0245),
      P(x * 0.0062, -0.0062, 0.021),
      dir(x * 0.3, -0.2, 1),
      0.0012,
      x * 0.0012,
      LID,
    );
    // Ears: a back, a lining, set wide.
    const [a, b, t] = [
      P(x * 0.0205, 0.0115, -0.004),
      P(x * 0.006, 0.0185, 0.0015),
      P(x * 0.0195, 0.0375, -0.0015),
    ];
    const back = dir(x * 0.35, 0.3, -0.9);
    const front = dir(x * 0.15, 0.1, 1);
    const root = P(x * 0.013, 0.014, -0.009);
    h.tri3(a, dir(x, 0.2, -0.3), t, back, root, back, c.fur);
    h.tri3(root, back, t, back, b, dir(-x, 0.4, -0.3), c.fur);
    h.tri3(a, front, b, front, t, front, c.fur);
    const [ia, ib, it] = [lerp3(a, t, 0.08), lerp3(b, t, 0.08), lerp3(a, t, 0.88)].map((q) =>
      add(q, front, 0.0006),
    ) as [V3, V3, V3];
    h.tri3(
      lerp3(ia, ib, 0.14),
      front,
      lerp3(ib, ia, 0.14),
      front,
      lerp3(it, ib, 0.06),
      front,
      tone(INNER, c.fur, 0.25),
    );
    // Whiskers would be a hair wide: two pale strokes read as them.
    for (const y of [-0.004, -0.0075])
      h.stroke(
        P(x * 0.009, y, 0.019),
        P(x * 0.027, y - 0.001 + (y > -0.005 ? 0.003 : -0.002), 0.012),
        dir(x * 0.3, 0.3, 1),
        0.0007,
        0.0015 * x,
        0xf4efe4,
      );
    const e = P(x * 0.0108, 0.0042, 0.0174);
    const out = dir(x * 0.5, 0.16, 0.86);
    if (asleep)
      h.stroke(P(x * 0.0172, 0.0038, 0.0142), P(x * 0.0058, 0.003, 0.0208), out, 0.0016, x * 0.0022, LID);
    else
      h.eye({
        at: e,
        out,
        r: 0.0062,
        iris: c.iris,
        lid: 0.04,
        lidPaint: tone(c.fur, c.dark, 0.6),
        ring: tone(c.fur, LID, 0.6),
      });
  }
  if (c.tabby) {
    // The M on a tabby's forehead and the lines back from its eyes.
    for (const x of [-1, 0, 1])
      h.stroke(
        P(x * 0.0055, 0.0125, 0.0152),
        P(x * 0.0085, 0.0225, 0.001),
        dir(x * 0.2, 0.8, 0.5),
        0.003,
        0,
        c.dark,
      );
    for (const x of [-1, 1]) {
      h.stroke(
        P(x * 0.0188, 0.0015, 0.0135),
        P(x * 0.0242, -0.002, -0.004),
        dir(x, 0, 0.3),
        0.0026,
        0,
        c.dark,
      );
      h.stroke(
        P(x * 0.0182, -0.006, 0.0115),
        P(x * 0.0222, -0.0095, -0.004),
        dir(x, -0.2, 0.3),
        0.0024,
        0,
        c.dark,
      );
    }
  }
}

/** A tail along points on the ground, banded on a tabby, its tip dark (or white with the bib). */
function tail(h: Hide, c: CatCoat, points: V3[], r: number): void {
  const n = points.length;
  const rings: Ring[] = points.map((p, i) => ({
    p,
    rx: i === n - 1 ? 0 : r * (1 - 0.3 * (i / n)),
    ry: i === n - 1 ? 0 : r * (1 - 0.3 * (i / n)),
  }));
  const lengths = points.map((p, i) =>
    i ? Math.hypot(p[0] - points[i - 1]![0], p[2] - points[i - 1]![2]) : 0,
  );
  const total = lengths.reduce((a, b) => a + b, 0);
  const along = (q: V3): number => {
    let [best, at, run] = [1e9, 0, 0];
    for (let i = 1; i < n; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
      const t = Math.min(
        1,
        Math.max(0, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / l2),
      );
      const e = Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t, q[2] - a[2] - d[2] * t);
      if (e < best) [best, at] = [e, (run + lengths[i]! * t) / total];
      run += lengths[i]!;
    }
    return at;
  };
  const marks: Mark[] = c.tabby
    ? [{ at: (p) => Math.sin(along(p) * 30) - 0.25, paint: c.dark }]
    : c === CAT_COATS[3]
      ? [{ at: (p) => along(p) - 0.35, paint: tone(c.fur, c.dark, 0.72) }]
      : [{ at: (p) => along(p) - 0.84, paint: c.light }];
  h.skin({ rings, seg: 5, side: [0, 1, 0], paint: c.fur, marks });
}

/**
 * A tabby's stripes: rings put in two by two along a body, the band between each two dark, narrow and wide by
 * turns. The skin's own bands, so they lie on it.
 */
function striped(rings: Ring[], at: readonly number[], axis: 1 | 2): { rings: Ring[]; dark: Set<number> } {
  const out = [...rings];
  const mix = (v: number): Ring => {
    let i = 0;
    while (i < rings.length - 2 && rings[i + 1]!.p[axis] < v) i++;
    const [r, q] = [rings[i]!, rings[i + 1]!];
    const t = (v - r.p[axis]) / (q.p[axis] - r.p[axis] || 1);
    return { p: lerp3(r.p, q.p, t), rx: r.rx + (q.rx - r.rx) * t, ry: r.ry + (q.ry - r.ry) * t };
  };
  const edges = new Set<Ring>();
  at.forEach((v, i) => {
    const w = i % 2 ? 0.0046 : 0.0062;
    const [a, b] = [mix(v - w / 2), mix(v + w / 2)];
    edges.add(a);
    // Rings a stripe would crowd make way for it.
    for (let k = out.length - 2; k > 0; k--)
      if (rings.includes(out[k]!) && Math.abs(out[k]!.p[axis] - v) < w * 0.9) out.splice(k, 1);
    out.push(a, b);
  });
  out.sort((a, b) => a.p[axis] - b.p[axis]);
  const dark = new Set<number>();
  out.forEach((r, i) => {
    if (edges.has(r)) dark.add(i);
  });
  return { rings: out, dark };
}

function sit(h: Hide, c: CatCoat): void {
  // One line from the rump up the back to the neck: the spine leans, the haunch is part of it.
  const edge = blots(5, 70);
  const bib: Mark = {
    at: (p, n) => Math.min(0.02 - Math.abs(p[0]) + 0.004 * edge(p), n[2] - 0.1, p[1] - 0.012) * 40,
    paint: c.light,
  };
  const line: Ring[] = [
    { p: [0, 0.003, -0.012], rx: 0, ry: 0 },
    { p: [0, 0.006, -0.014], rx: 0.033, ry: 0.036 },
    { p: [0, 0.026, -0.018], rx: 0.0365, ry: 0.0395 },
    { p: [0, 0.05, -0.013], rx: 0.0305, ry: 0.034 },
    { p: [0, 0.072, -0.002], rx: 0.0245, ry: 0.027 },
    { p: [0, 0.091, 0.006], rx: 0.0215, ry: 0.0215 },
    { p: [0, 0.106, 0.01], rx: 0.0165, ry: 0.017 },
    { p: [0, 0.12, 0.013], rx: 0.0135, ry: 0.0135 },
    { p: [0, 0.134, 0.016], rx: 0, ry: 0 },
  ];
  const { rings, dark } = c.tabby
    ? striped(line, [0.033, 0.046, 0.06, 0.073, 0.087, 0.1], 1)
    : { rings: line, dark: new Set<number>() };
  h.skin({
    rings,
    seg: 11,
    up: [0, 0, 1],
    // The stripes sag to the sides, as a tabby's do.
    warp: (p) => [p[0], p[1] + (p[1] > 0.02 ? 0.0035 * Math.sin(p[0] * 210 + p[2] * 90) : 0), p[2]],
    paint: c.fur,
    band: (i) => (dark.has(i) ? c.dark : undefined),
    marks: c.bib ? [bib] : undefined,
  });
  // The haunches either side, folded, with the hind paws out in front of them.
  for (const x of [-1, 1]) {
    h.ball([x * 0.026, 0.024, -0.008], [0.0165, 0.0235, 0.028], 8, 5, c.fur);
    h.ball(
      [x * 0.032, 0.0058, 0.019],
      [0.0085, 0.0058, 0.0145],
      6,
      4,
      c.bib ? c.light : tone(c.fur, c.light, 0.35),
    );
    // The forelegs, straight down from the chest, a mitten at the end.
    const cuff: Mark = { at: (p) => 0.022 + 0.003 * edge(p) - p[1], paint: c.light };
    h.skin({
      rings: [
        { p: [x * 0.011, 0.072, 0.017], rx: 0, ry: 0 },
        { p: [x * 0.012, 0.055, 0.02], rx: 0.0095, ry: 0.0095 },
        { p: [x * 0.0115, 0.028, 0.026], rx: 0.0072, ry: 0.0075 },
        { p: [x * 0.0115, 0.0085, 0.0285], rx: 0.0068, ry: 0.0072 },
      ],
      seg: 6,
      up: [0, 0, 1],
      paint: c.fur,
      marks: c.bib ? [cuff] : undefined,
    });
    h.ball(
      [x * 0.0115, 0.0056, 0.033],
      [0.0086, 0.0056, 0.0118],
      6,
      4,
      c.bib ? c.light : tone(c.fur, c.light, 0.35),
    );
  }
  if (c.tabby)
    for (const x of [-1, 1])
      for (const y of [0.031, 0.043])
        h.stroke(
          [x * 0.0195, y, 0.0275],
          [x * 0.0045, y + 0.001, 0.0352],
          [x * 0.5, 0, 1],
          0.0032,
          0,
          c.dark,
        );
  tail(
    h,
    c,
    [
      [-0.012, 0.01, -0.052],
      [0.026, 0.009, -0.048],
      [0.047, 0.008, -0.02],
      [0.047, 0.0072, 0.012],
      [0.032, 0.0072, 0.038],
      [0.006, 0.0068, 0.0475],
    ],
    0.0088,
  );
  face(h, c, [0, 0.13, 0.021], 0.12, 0.08, false);
}

function loaf(h: Hide, c: CatCoat): void {
  const edge = blots(9, 60);
  const line: Ring[] = [
    { p: [0, 0.022, -0.07], rx: 0, ry: 0 },
    { p: [0, 0.027, -0.062], rx: 0.022, ry: 0.0225 },
    { p: [0, 0.031, -0.042], rx: 0.036, ry: 0.031 },
    { p: [0, 0.0325, -0.014], rx: 0.0375, ry: 0.0325 },
    { p: [0, 0.033, 0.014], rx: 0.0345, ry: 0.0325 },
    { p: [0, 0.034, 0.036], rx: 0.029, ry: 0.032 },
    { p: [0, 0.036, 0.052], rx: 0.02, ry: 0.026 },
    { p: [0, 0.034, 0.062], rx: 0, ry: 0 },
  ];
  const { rings, dark } = c.tabby
    ? striped(line, [-0.053, -0.037, -0.021, -0.004, 0.013, 0.029], 2)
    : { rings: line, dark: new Set<number>() };
  h.skin({
    rings,
    seg: 11,
    side: [1, 0, 0],
    // Flat where it lies; the stripes run a little back as they go down.
    warp: (p) => [
      p[0],
      Math.max(0, p[1]),
      p[2] - (Math.abs(p[2]) < 0.056 ? 0.0032 * Math.sin(p[1] * 130) : 0),
    ],
    paint: c.fur,
    band: (i) => (dark.has(i) ? c.dark : undefined),
    marks: c.bib
      ? [{ at: (p, n) => Math.min(n[2] - 0.25 + 0.1 * edge(p), 0.019 - Math.abs(p[0])) * 20, paint: c.light }]
      : undefined,
  });
  // The folded forepaws just show under the chest.
  for (const x of [-1, 1])
    h.ball(
      [x * 0.0125, 0.0058, 0.052],
      [0.0105, 0.0058, 0.0125],
      6,
      4,
      c.bib ? c.light : tone(c.fur, c.light, 0.3),
    );
  tail(
    h,
    c,
    [
      [0.01, 0.011, -0.064],
      [-0.024, 0.01, -0.062],
      [-0.043, 0.009, -0.04],
      [-0.0465, 0.008, -0.008],
      [-0.042, 0.0075, 0.022],
      [-0.028, 0.007, 0.044],
    ],
    0.0088,
  );
  face(h, c, [0, 0.0745, 0.054], 0.16, 0.12, true);
}

function curl(h: Hide, c: CatCoat): void {
  // A round of cat: the back a ring, the head laid on the hind paws, the tail over the nose.
  const R = 0.032;
  const wide = [0, 0.024, 0.0285, 0.0305, 0.031, 0.031, 0.03, 0.028, 0.0235, 0];
  // From the shoulder at the front right, round by the back to the rump at the front left (`u` 0 to 1).
  const ring = (u: number): Ring => {
    const a = -0.15 - u * 5.3;
    const k = Math.min(8, Math.floor(u * 9));
    const r = wide[k]! + (wide[k + 1]! - wide[k]!) * (u * 9 - k);
    return { p: [Math.cos(a) * R, r ? r * 0.86 : 0.02, -Math.sin(a) * R], rx: r, ry: r * 0.94 };
  };
  // A tabby's back is ringed, two rings to a stripe.
  const at: number[] = c.tabby
    ? [0, 0.1, 0.17, 0.205, 0.29, 0.335, 0.42, 0.455, 0.54, 0.585, 0.67, 0.705, 0.8, 0.9, 1]
    : Array.from({ length: 10 }, (_, i) => i / 9);
  h.skin({
    rings: at.map(ring),
    seg: 9,
    side: [0, 1, 0],
    warp: (p) => [p[0], Math.max(0, p[1]), p[2]],
    paint: c.fur,
    band: (i) => (c.tabby && i > 1 && i < 11 && i % 2 === 0 ? c.dark : undefined),
    marks: c.bib
      ? [
          {
            at: (p) => 0.013 - Math.hypot(p[0] - 0.012, p[2] - 0.028) + step(0.02, 0, p[1]) * 0.004,
            paint: c.light,
          },
        ]
      : undefined,
  });
  // Filled in the middle, so no grass shows through a sleeping cat.
  h.ball([0.002, 0.018, 0.002], [0.022, 0.019, 0.022], 7, 4, tone(c.fur, c.dark, 0.18));
  for (const [x, z] of [
    [0.004, 0.047],
    [-0.012, 0.049],
  ] as const)
    h.ball([x, 0.006, z], [0.0085, 0.006, 0.0105], 6, 4, c.bib ? c.light : tone(c.fur, c.light, 0.3));
  tail(
    h,
    c,
    [
      [-0.044, 0.011, 0.012],
      [-0.043, 0.011, 0.038],
      [-0.022, 0.0115, 0.057],
      [0.008, 0.012, 0.062],
      [0.034, 0.0125, 0.055],
      [0.047, 0.013, 0.038],
    ],
    0.0088,
  );
  face(h, c, [0.021, 0.0265, 0.04], 0.72, 0.32, true);
}

const cats = new Map<number, BufferGeometry>();

/** The cat's near make for a seed (pose and coat as `catPose` and `catCoat`), cached, with the kit attributes. */
export function catNear(seed: number): BufferGeometry {
  const pose = catPose(seed);
  const c = catCoat(seed);
  const key = c * 10 + ['sit', 'loaf', 'curl'].indexOf(pose);
  let g = cats.get(key);
  if (!g) {
    const h = new Hide(0.16);
    (pose === 'sit' ? sit : pose === 'loaf' ? loaf : curl)(h, CAT_COATS[c]!);
    g = h.build();
    // Standing on y 0: the paws and the tail's underside just touch it.
    g.translate(0, -g.boundingBox!.min.y, 0);
    g.computeBoundingBox();
    cats.set(key, g);
  }
  return g.clone();
}
