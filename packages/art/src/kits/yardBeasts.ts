// A farmyard's pig and its goats. The pig is a long barrel on four short pegs, all back, ham and jowl, with
// a flat wet snout, ears that flop over the eyes and a tail wound once round; pink, or pink with a black
// saddle, or ginger with black dabs. The goat is all angles: a square beard, horns swept back, a narrow
// deep body with its hips showing and long hair hung from its flanks, a tail that stands up, and a look. Tile units,
// facing +z on y 0.
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { quadLeg, type QuadLegs } from '../quadGait';
import type { AnimalArt, AnimalLevel } from './animals';
import { add, blots, Hide, norm, step, tone, type Mark, type Paint } from './coat';
import { brushLine, curved, hollowEar, jawed, mildEye } from './faces';
import { both, carve, egg, lay, laying, limb, softly, touch } from './form';
import { formedLimbs } from './limbs';
import { onHead, stockArt, stockForms, youngOf, type Forms, type StockBuild } from './stock';

const half = Math.PI / 2;
const row = (list: readonly number[], y: (z: number) => number): V3[] => list.map((z) => [0, y(z), z]);
const line = (a: V3, b: V3, shares: readonly number[]): V3[] =>
  shares.map((k) => [0, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const mask = (v: number, soft: number): number => step(-soft, soft, v);

// ------------------------------------------------------------------------------------------------ the pig

interface PigCoat {
  skin: number;
  under: number;
  snout: number;
  /** Its marking: a band over the shoulders, or dabs all over. */
  dark?: number;
  marks?: 'saddle' | 'dabs';
}

const PIGS: readonly PigCoat[] = [
  { skin: 0xf3c0ae, under: 0xda958b, snout: 0xe59a90 },
  { skin: 0xf0b8a6, under: 0xd48e86, snout: 0xdc958c, dark: 0x3f3539, marks: 'saddle' },
  { skin: 0xd2884e, under: 0xa9634a, snout: 0xbd8070, dark: 0x4a342c, marks: 'dabs' },
];
export const PIG_COATS = PIGS.length;

const pigLeg = (x: number, z: number, hind: boolean, k = 1): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.064 * k, lower: 0.052 * k, bend: -1, rest: [-0.36, 0.14], slide: 0.2 })
    : quadLeg({ x, z, upper: 0.057 * k, lower: 0.055 * k, bend: 1, rest: [0.12, -0.09], slide: 0.34 });

const PIG: StockBuild = {
  key: 'pig',
  trunk: (haunch) => [
    egg([0, 0.142, -0.01], [0.08, 0.079, 0.15], 0),
    egg([0, 0.128, -0.014], [0.077, 0.068, 0.12], 0.05),
    egg([0, 0.133, 0.105], [0.055, 0.062, 0.05], 0.04),
    // A back that bows up from the shoulders to the hams.
    limb([0, 0.179, -0.1], [0, 0.189, -0.01], 0.034, 0.036, 0.05, 1.3),
    limb([0, 0.189, -0.01], [0, 0.177, 0.085], 0.036, 0.034, 0.05, 1.3),
    both(egg([0.044, 0.136, 0.074], [0.036, 0.066, 0.048], 0.04)),
    egg([0, 0.15, -0.13], [0.06, 0.06, 0.05], 0.04),
    both(egg([0.043, 0.136, -0.116], haunch ? [0.044, 0.066, 0.057] : [0.039, 0.061, 0.051], 0.045)),
  ],
  neck: [
    limb([0, 0.149, 0.08], [0, 0.157, 0.155], 0.069, 0.05, 0),
    egg([0, 0.126, 0.138], [0.046, 0.036, 0.046], 0.04),
  ],
  head: [
    egg([0, 0.1605, 0.162], [0.0455, 0.0445, 0.044], 0),
    // A face that dips before the snout, round cheeks and a small chin.
    limb([0, 0.15, 0.188], [0, 0.1345, 0.221], 0.0295, 0.0222, 0.03),
    both(egg([0.025, 0.138, 0.166], [0.0235, 0.034, 0.036], 0.028)),
    limb([0, 0.129, 0.178], [0, 0.1175, 0.226], 0.0195, 0.0118, 0.022),
    both(egg([0.034, 0.169, 0.184], [0.012, 0.009, 0.015], 0.016, 0.3)),
  ],
  soft: [0.045, 0.045],
  thigh: [
    // (Well under the ham's own skin where it lies in it, and out of it only lower down: two skins in one place are a saw.)
    egg([0.0475, 0.126, -0.112], [0.0275, 0.05, 0.043], 0.02),
    limb([0.049, 0.12, -0.104], [0.049, 0.09, -0.1], 0.0305, 0.0285, 0.03, 0.86),
  ],
  shoulder: [egg([0.047, 0.128, 0.08], [0.027, 0.042, 0.032], 0.03)],
  spines: {
    near: {
      trunk: {
        path: row([-0.118, -0.095, -0.072, -0.046, -0.018, 0.01, 0.038, 0.064, 0.088], () => 0.143),
        back: [0.3, 0.6, 0.9, 1.2, half],
        front: [0.4, 0.8, 1.2, half],
        seg: 22,
      },
      neck: {
        path: line([0, 0.146, 0.092], [0, 0.152, 0.152], [0, 0.25, 0.5, 0.75, 1]),
        back: [],
        front: [0.5],
        seg: 18,
      },
      head: {
        path: line([0, 0.156, 0.158], [0, 0.131, 0.232], [0, 0.16, 0.33, 0.52, 0.72, 0.88]),
        back: [0.5, 1, half],
        front: [0.55, half],
        seg: 18,
      },
    },
    far: {
      trunk: {
        path: row([-0.112, -0.055, 0.01, 0.07], () => 0.143),
        back: [0.6, 1.1, half],
        front: [0.8, half],
        seg: 11,
      },
      neck: { path: line([0, 0.146, 0.096], [0, 0.153, 0.152], [0, 1]), back: [], front: [0.7], seg: 9 },
      head: {
        path: line([0, 0.156, 0.16], [0, 0.131, 0.232], [0, 0.45, 0.92]),
        back: [0.8, half],
        front: [],
        seg: 9,
      },
    },
  },
  legs: [
    pigLeg(0.047, 0.082, false),
    pigLeg(-0.047, 0.082, false),
    pigLeg(0.049, -0.102, true),
    pigLeg(-0.049, -0.102, true),
  ],
  measures: {
    arm: 0.0235,
    knee: 0.0145,
    shank: 0.0112,
    gaskin: 0.027,
    hock: 0.0165,
    hoof: 0.0136,
    fetlock: 0.0245,
    cloven: true,
    flat: 0.9,
  },
  hip: [0.17, -0.11],
  blade: [0.17, 0.07],
  root: [0, 0.15, 0.098],
  run: { length: 0.072, way: 0.1 },
  lip: [0, 0.108, 0.243],
  // (She roots with the snout straight down before her: the poll hardly gives.)
  bow: 0.55,
  chin: 0.026,
  tail: { root: [0, 0.183, -0.168], length: 0.045 },
  stride: 0.13,
  pace: 0.12,
  shadow: 0.2,
};
const PIGLET: StockBuild = {
  ...youngOf(PIG, {
    key: 'piglet',
    k: 0.42,
    lift: 0.004,
    head: 0.54,
    legs: [
      pigLeg(0.02, 0.034, false, 0.46),
      pigLeg(-0.02, 0.034, false, 0.46),
      pigLeg(0.0205, -0.043, true, 0.46),
      pigLeg(-0.0205, -0.043, true, 0.46),
    ],
    measures: {
      arm: 0.0098,
      knee: 0.0062,
      shank: 0.0046,
      gaskin: 0.0112,
      hock: 0.0071,
      hoof: 0.0057,
      fetlock: 0.0108,
      cloven: true,
      flat: 0.9,
    },
    stride: 0.055,
    pace: 0.16,
    shadow: 0.084,
  }),
  // (As thick in the neck as in the head, which is too big for it.)
  neck: [
    limb([0, 0.0665, 0.034], [0, 0.0715, 0.066], 0.031, 0.0272, 0),
    egg([0, 0.0565, 0.06], [0.0225, 0.0165, 0.02], 0.02),
  ],
};

/** A pig in one of its coats; `young` a piglet, all head. */
export function* pigArt(coat: number, level: AnimalLevel, young = false): Steps<AnimalArt> {
  const c = PIGS[coat % PIGS.length]!;
  const near = level === 'near';
  const b = young ? PIGLET : PIG;
  const k = young ? 0.42 : 1;
  const f = yield* stockForms(b, near);
  yield;
  const tall = 0.24 * k;
  const [body, head, tail] = [new Hide(tall), new Hide(tall), new Hide(tall)];
  const saddle = (p: V3): number =>
    0.054 - Math.abs(p[2] / k - 0.062 + 0.14 * Math.abs(p[1] / k - 0.15)) + 0.004 * Math.sin((p[1] * 90) / k);
  // (The dabs are the coat's shader's, as a pied cow's islands are: coatPaint.ts.)
  const mark = c.marks === 'saddle' ? saddle : null;
  const pied = c.marks === 'dabs';
  const soft = near ? 0.004 : 0.001;
  const skin = (p: V3, n: V3): number => {
    // Pinker where the blood is near: under the belly, at the knees, along the ears.
    const o = tone(c.skin, c.under, 0.75 * step(0.15, -0.85, n[1]) + 0.35 * step(0.075, 0.03, p[1] / k));
    return tone(o, 0xffffff, 0.1 * step(0.55, 1, n[1]));
  };
  const paint: Paint = (p, n) => (mark ? tone(skin(p, n), c.dark!, 0.95 * mask(mark(p), soft)) : skin(p, n));
  const marks: Mark[] | undefined = mark ? softly(mark, soft, paint).slice(near ? 0 : 1) : undefined;
  // (Bristles, laid back along the flank and down the leg: bare as a peach it is a toy's.)
  body.wear('hair', pied);
  yield* laying(
    body,
    f.trunk,
    paint,
    marks,
    (p) => p[2] > b.root[2] && f.neckField(p[0], p[1], p[2]) < -0.02 * k,
  );
  yield;
  head.wear('hair');
  yield* laying(head, f.neck, paint, marks, (p) => f.headThere(p[0], p[1], p[2]) < -0.008 * k);
  yield;
  yield* onHead(head, b, pigFace(head, c, near, young, f));
  yield;
  pigTail(tail, c, near, b, k);
  yield;
  const limbs = yield* formedLimbs(level, b.legs, {
    measures: b.measures,
    thigh: b.thigh,
    shoulder: b.shoulder,
    hip: b.hip,
    blade: b.blade,
    light: f.light,
    pied,
    upper: (p, n) => tone(skin(p, n), c.under, 0.12),
    lower: tone(c.skin, c.under, 0.42),
    hoofPaint: 0x7a5850,
    coat: 'hide',
  });
  return yield* stockArt(b, { body, head, tail }, limbs, pied ? 2 : undefined);
}

function* pigFace(
  h: Hide,
  c: PigCoat,
  near: boolean,
  young: boolean,
  { headField: f, head: skin }: Forms,
): Steps<void> {
  const dark = c.marks === 'saddle' ? c.dark! : c.skin;
  const spots = blots(11, 62);
  const dabs = c.marks === 'dabs' ? (p: V3): number => (spots(p) - 0.5) * 0.02 : null;
  const paint: Paint = (p, n) => {
    let o = tone(c.skin, c.under, 0.6 * step(0.1, -0.85, n[1]));
    o = tone(o, 0xffffff, 0.1 * step(0.5, 1, n[1]));
    if (dabs) o = tone(o, c.dark!, 0.95 * mask(dabs(p), 0.002));
    // Rosy at the cheek, and toward the snout.
    const cheek = Math.hypot((Math.abs(p[0]) - 0.043) * 0.8, p[1] - 0.142, p[2] - 0.176);
    o = tone(o, c.snout, 0.42 * step(0.024, 0.006, cheek));
    const d = Math.hypot((Math.abs(p[0]) - 0.039) * 0.8, p[1] - 0.164, p[2] - 0.189);
    o = tone(o, c.under, 0.5 * step(0.015, 0.006, d));
    return tone(o, c.snout, 0.75 * step(0.2, 0.236, p[2]));
  };
  h.wear('hair');
  if (near)
    yield* jawed(
      h,
      [0.12, 0.236],
      [0.14, 0.176],
      laying(h, skin, paint, dabs ? softly(dabs, 0.002, paint) : undefined),
    );
  else lay(h, skin, paint);
  yield;
  // The snout: a round plate, wet and pinker, with two holes in it.
  h.wear('warm');
  const fore = norm([0, -0.2, 1]);
  const plate = (z: number, y: number, r: number): { p: V3; rx: number; ry: number } => ({
    p: [0, y, z],
    rx: r * 1.06,
    ry: r,
  });
  h.skin({
    rings: near
      ? [
          plate(0.228, 0.1328, 0.0212),
          plate(0.2355, 0.1313, 0.0246),
          plate(0.2415, 0.13, 0.0254),
          plate(0.2455, 0.1292, 0.0236),
          plate(0.2465, 0.129, 0),
        ]
      : [plate(0.222, 0.1325, 0.0265), plate(0.243, 0.1298, 0.0252), plate(0.2465, 0.129, 0)],
    seg: near ? 16 : 7,
    paint: (p) => tone(c.snout, 0xffffff, 0.1 * step(0.14, 0.15, p[1])),
  });
  const ear = young ? 0.8 : 1;
  for (const s of [-1, 1]) {
    yield;
    // An ear folded forward over the eye.
    const root: V3 = [s * 0.0315, 0.1965, 0.152];
    const tip: V3 = [s * (0.0315 + 0.036 * ear), 0.1965 - 0.0115 * ear, 0.152 + 0.043 * ear];
    if (!near) {
      // (Its under face lit from the side, not from below: a flap that lies on the head is no dark hole in it.)
      const own = tone(dark, c.under, 0.3);
      const [a, b]: [V3, V3] = [add(root, [s, 0, 0], 0.016), add(root, [-s, 0, 0], 0.016)];
      const mid: V3 = [s * 0.05, 0.2, 0.18];
      for (const n of [
        [s * 0.5, 0.85, 0.1],
        [s, -0.3, 0],
      ] as V3[]) {
        h.two(a, n, own, b, n, own, mid, n, own);
        h.two(b, n, own, mid, n, own, tip, n, own);
      }
      continue;
    }
    h.wear('warm');
    hollowEar(h, {
      root,
      tip,
      face: [-s * 0.5, -0.86, -0.1],
      w: 0.0245 * ear,
      widest: 0.4,
      root0: 0.72,
      cup: 0.42,
      sag: -0.013 * ear,
      outer: dark,
      inner: c.under,
      tipPaint: c.marks === 'saddle' ? undefined : tone(c.skin, c.under, 0.5),
      flicks: true,
    });
    h.wear('warm');
    h.dab(add([s * 0.0094, 0.1302, 0.2468], fore, 0.0004), fore, 0.0052, 9, 0x8a4f4c, 0.72);
    const [at, out] = touch(f, [0, 0.162, 0.187], [s, 0.12, 0.35]);
    mildEye(h, {
      at: add(at, out, young ? -0.0018 : -0.001),
      out: norm([s, 0.24, 0.5]),
      r: young ? 0.0092 : 0.0086,
      iris: 0x2b1d1c,
      low: 0x7a5140,
      lid: young ? 0.08 : 0.12,
      lidPaint: tone(c.skin, c.under, 0.5),
      // (The far corner the lower: with the fore one down it scowls.)
      slant: -0.16,
    });
    // A mouth that turns up at its corner.
    const lip = [0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9, 1].map((t) =>
      touch(
        f,
        [0, 0.1205 + 0.004 * t, 0.226 - 0.026 * t],
        [s * (0.12 + 0.9 * t), -0.52 + 0.62 * t * t, 0.45 - 0.4 * t],
        0.0008,
      ),
    );
    brushLine(h, lip, (t) => 0.0021 * (1 - 0.4 * t), 0xa8605a);
  }
}

function pigTail(h: Hide, c: PigCoat, near: boolean, b: StockBuild, k: number): void {
  // Once round and a point.
  const { root } = b.tail;
  const n = near ? 13 : 5;
  const pts: V3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * Math.PI * 2.9;
    const wide = 0.0135 * Math.min(1, t * 2.4);
    pts.push([
      Math.sin(a) * wide * k,
      root[1] + (Math.cos(a) * wide - 0.0135 * Math.min(1, t * 2.4) - 0.016 * t) * k,
      root[2] + (0.006 - 0.034 * t) * k,
    ]);
    radii.push(i === n ? 0 : 0.0066 * (1 - 0.6 * t) * k);
  }
  h.wear('warm');
  h.bar(pts, radii, near ? 6 : 3, tone(c.skin, c.under, 0.5));
}

// ------------------------------------------------------------------------------------------------ the goat

interface GoatCoat {
  coat: number;
  under: number;
  /** The stripe down the back, the face's bands, the legs. */
  dark: number;
  beard: number;
}

const GOATS: readonly GoatCoat[] = [
  { coat: 0xf6eee0, under: 0xd3c4b8, dark: 0xe6dac8, beard: 0xfaf4e8 },
  { coat: 0xbd8e62, under: 0x7d5a48, dark: 0x3f3330, beard: 0x6b4c3a },
  { coat: 0x827879, under: 0x595159, dark: 0xf0e9df, beard: 0xd8d0c8 },
];
export const GOAT_COATS = GOATS.length;

const goatLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.115, lower: 0.084, bend: -1, rest: [-0.38, 0.14], slide: 0.2 })
    : quadLeg({ x, z, upper: 0.1, lower: 0.09, bend: 1, rest: [0.12, -0.09], slide: 0.34 });

const GOAT: StockBuild = {
  key: 'goat',
  trunk: (haunch) => [
    egg([0, 0.24, 0.005], [0.06, 0.073, 0.12], 0),
    // A belly like a barrel, lowest behind the middle, and a breast like the bow of a boat.
    egg([0, 0.226, -0.038], [0.072, 0.074, 0.096], 0.045),
    egg([0, 0.252, 0.076], [0.043, 0.064, 0.058], 0.04),
    egg([0, 0.24, 0.118], [0.024, 0.034, 0.034], 0.04, -0.3),
    limb([0, 0.3, 0.015], [0, 0.306, 0.065], 0.012, 0.0135, 0.034, 0.9),
    limb([0, 0.306, 0.065], [0, 0.297, 0.12], 0.0135, 0.007, 0.03, 0.9),
    limb([0, 0.297, 0.03], [0, 0.299, -0.1], 0.0145, 0.017, 0.034, 1.7),
    both(egg([0.035, 0.258, 0.068], [0.018, 0.05, 0.032], 0.03, -0.2)),
    both(limb([0.031, 0.232, 0.1], [0.036, 0.204, 0.078], 0.018, 0.018, 0.028, 0.84)),
    egg([0, 0.265, -0.114], [0.045, 0.044, 0.054], 0.034),
    both(egg([0.0415, 0.2985, -0.1], [0.0098, 0.0115, 0.0158], 0.019, 0.1, -0.3)),
    limb([0, 0.301, -0.1], [0, 0.294, -0.15], 0.0105, 0.0085, 0.034),
    both(egg([0.033, 0.228, -0.117], haunch ? [0.025, 0.056, 0.047] : [0.0215, 0.052, 0.043], 0.033, 0.1)),
    carve(both(egg([0.079, 0.273, -0.062], [0.025, 0.029, 0.026], 0.03))),
  ],
  neck: [
    limb([0, 0.262, 0.074], [0, 0.358, 0.148], 0.048, 0.026, 0, 0.7),
    limb([0, 0.292, 0.066], [0, 0.371, 0.137], 0.0145, 0.0115, 0.026, 0.9),
    limb([0, 0.348, 0.162], [0, 0.252, 0.118], 0.0145, 0.023, 0.03, 0.6),
  ],
  head: [
    egg([0, 0.378, 0.17], [0.0272, 0.0268, 0.031], 0, 0.62),
    egg([0, 0.3895, 0.17], [0.0218, 0.0145, 0.0215], 0.014),
    limb([0, 0.374, 0.185], [0, 0.3455, 0.231], 0.0215, 0.0152, 0.018),
    egg([0, 0.338, 0.2415], [0.0165, 0.0152, 0.0165], 0.016, 0.6),
    both(egg([0.0142, 0.361, 0.183], [0.0122, 0.023, 0.0235], 0.018, 0.5)),
    limb([0, 0.357, 0.19], [0, 0.329, 0.23], 0.0145, 0.0104, 0.016),
    both(egg([0.0232, 0.384, 0.1845], [0.009, 0.0076, 0.0125], 0.012, 0.5)),
  ],
  soft: [0.032, 0.02],
  thigh: [
    egg([0.04, 0.228, -0.116], [0.0185, 0.052, 0.042], 0.02, 0.14),
    limb([0.039, 0.262, -0.112], [0.04, 0.194, -0.1], 0.0235, 0.0232, 0.026, 0.68),
    limb([0.0365, 0.24, -0.15], [0.04, 0.176, -0.129], 0.0155, 0.0145, 0.026, 0.74),
  ],
  shoulder: [egg([0.04, 0.216, 0.076], [0.0072, 0.028, 0.022], 0.026)],
  spines: {
    near: {
      trunk: {
        path: row(
          [-0.124, -0.104, -0.083, -0.06, -0.034, -0.008, 0.018, 0.042, 0.064, 0.084],
          (z) => 0.244 + 0.12 * Math.max(0, -z - 0.045),
        ),
        back: [0.35, 0.7, 1.05, half],
        front: [0.35, 0.7, 1.05, half],
        seg: 20,
      },
      neck: {
        path: line([0, 0.262, 0.078], [0, 0.361, 0.15], [0, 0.17, 0.34, 0.51, 0.68, 0.84, 1]),
        back: [],
        front: [0.6],
        seg: 15,
      },
      head: {
        path: line([0, 0.3835, 0.161], [0, 0.3395, 0.238], [0, 0.13, 0.27, 0.42, 0.58, 0.74, 0.9, 1]),
        back: [0.5, 1, half],
        front: [0.45, 0.9, half],
        seg: 15,
      },
    },
    far: {
      trunk: {
        path: row([-0.12, -0.07, -0.01, 0.035, 0.064], (z) => 0.244 + 0.12 * Math.max(0, -z - 0.045)),
        back: [0.6, 1.1, half],
        front: [0.7, half],
        seg: 11,
      },
      neck: {
        path: line([0, 0.266, 0.082], [0, 0.361, 0.148], [0, 0.45, 1]),
        back: [],
        front: [0.8],
        seg: 7,
      },
      head: {
        path: line([0, 0.381, 0.165], [0, 0.3395, 0.238], [0, 0.42, 0.95]),
        back: [0.8, half],
        front: [0.7, half],
        seg: 7,
      },
    },
  },
  legs: [
    goatLeg(0.04, 0.084, false),
    goatLeg(-0.04, 0.084, false),
    goatLeg(0.04, -0.104, true),
    goatLeg(-0.04, -0.104, true),
  ],
  measures: {
    arm: 0.0168,
    knee: 0.0106,
    shank: 0.0071,
    gaskin: 0.0205,
    hock: 0.0124,
    hoof: 0.0112,
    fetlock: 0.0228,
    cloven: true,
  },
  hip: [0.27, -0.114],
  blade: [0.262, 0.066],
  root: [0, 0.264, 0.092],
  run: { length: 0.127, way: 1.06 },
  lip: [0, 0.3245, 0.246],
  tail: { root: [0, 0.296, -0.158], length: 0.052, way: 2.2 },
  stride: 0.21,
  pace: 0.19,
  shadow: 0.2,
};
const kidLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.072, lower: 0.0535, bend: -1, rest: [-0.38, 0.14], slide: 0.2 })
    : quadLeg({ x, z, upper: 0.0625, lower: 0.0575, bend: 1, rest: [0.12, -0.09], slide: 0.34 });
const KID = youngOf(GOAT, {
  key: 'kid',
  k: 0.55,
  lift: 0.017,
  head: 0.7,
  legs: [
    kidLeg(0.023, 0.046, false),
    kidLeg(-0.023, 0.046, false),
    kidLeg(0.023, -0.057, true),
    kidLeg(-0.023, -0.057, true),
  ],
  measures: {
    arm: 0.0098,
    knee: 0.0073,
    shank: 0.0045,
    gaskin: 0.0122,
    hock: 0.0085,
    hoof: 0.007,
    fetlock: 0.0152,
    cloven: true,
  },
  stride: 0.118,
  pace: 0.22,
  shadow: 0.112,
});

/** A goat in one of its coats; `young` a kid, without horns or beard. */
export function* goatArt(coat: number, level: AnimalLevel, young = false): Steps<AnimalArt> {
  const c = GOATS[coat % GOATS.length]!;
  const near = level === 'near';
  const b = young ? KID : GOAT;
  const k = young ? 0.55 : 1;
  const f = yield* stockForms(b, near);
  yield;
  const tall = 0.36 * k;
  const [body, head, tail] = [new Hide(tall), new Hide(tall), new Hide(tall)];
  const own = (_p: V3, n: V3): number => tone(c.coat, c.under, 0.75 * step(0.15, -0.8, n[1]));
  // An eel stripe from the withers to the tail.
  const stripe = (p: V3, n: V3): number =>
    0.0085 * k - Math.abs(p[0]) - (n[1] < 0.3 ? 1 : 0) - step(-0.12 * k, -0.15 * k, p[2]) * 0.012 * k;
  const paint: Paint = (p, n) => tone(own(p, n), c.dark, 0.95 * mask(stripe(p, n), 0.0028 * k));
  body.wear('hair');
  yield* laying(
    body,
    f.trunk,
    paint,
    near ? softly(stripe, 0.0028 * k, paint) : undefined,
    (p) => p[2] > b.root[2] && f.neckField(p[0], p[1], p[2]) < -0.016 * k,
  );
  yield;
  if (!young && near) flankHair(body, c, f, own);
  yield;
  head.wear('hair');
  yield* laying(head, f.neck, own, undefined, (p) => f.headThere(p[0], p[1], p[2]) < -0.006 * k);
  yield;
  yield* onHead(head, b, goatFace(head, c, near, young, f));
  yield;
  goatTail(tail, c, near, b, k);
  yield;
  const limbs = yield* formedLimbs(level, b.legs, {
    measures: b.measures,
    thigh: b.thigh,
    shoulder: b.shoulder,
    hip: b.hip,
    blade: b.blade,
    light: f.light,
    upper: (p, n) => tone(own(p, n), c.dark, 0.9 * step(0.135 * k, 0.1 * k, p[1] - (young ? 0.017 : 0))),
    lower: c.dark,
    hoofPaint: 0x3f3431,
  });
  return yield* stockArt(b, { body, head, tail }, limbs);
}

/**
 * Long hair hung from the flanks: a sheet of it that grows out of the coat, longest behind the elbow, its hem in points
 * of all lengths.
 */
function flankHair(h: Hide, c: GoatCoat, { light }: Forms, own: (p: V3, n: V3) => number): void {
  const n = 18;
  const tip = tone(c.coat, c.under, 0.42);
  const rough = (i: number, k: number): number => {
    const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  h.wear('fur');
  for (const s of [-1, 1]) {
    // Where a lock begins and the next one does: high on the flank, over the turn of the belly, and at the hem.
    const at = (i: number): { rows: [V3, V3][]; full: number } => {
      const t = i / n;
      const z = 0.074 - 0.176 * t + (i > 0 && i < n ? 0.007 * (rough(i, s) - 0.5) : 0);
      const row = (a: number, lift: number): [V3, V3] =>
        touch(light, [0, 0.24, z], [Math.sin(a) * s, Math.cos(a), 0], lift);
      const full = Math.sin(Math.PI * Math.min(1, 0.05 + 0.9 * t)) ** 0.6;
      const [top, mid, low] = [row(1.72, -0.005), row(2.0, 0.0016 * full), row(2.26, 0.0042 * full)];
      const hem: V3 = [low[0][0], low[0][1] - (0.007 + 0.006 * rough(i, s + 5)) * full, low[0][2] - 0.004];
      return { rows: [top, mid, [hem, low[1]]], full };
    };
    const cols = Array.from({ length: n + 1 }, (_, i) => at(i));
    for (let i = 0; i < n; i++) {
      const [a, b] = [cols[i]!, cols[i + 1]!];
      const shade = 0.16 * rough(i, s + 9);
      const paint = (p: V3, m: V3): number => tone(own(p, m), c.under, shade);
      for (let r = 0; r < 2; r++) {
        const [[p, np], [q, nq], [u, nu], [v, nv]] = [a.rows[r]!, b.rows[r]!, a.rows[r + 1]!, b.rows[r + 1]!];
        h.two(p, np, r ? paint : own, q, nq, r ? paint : own, v, nv, paint);
        h.two(p, np, r ? paint : own, v, nv, paint, u, nu, paint);
      }
      const [[p, np], [q, nq]] = [a.rows[2]!, b.rows[2]!];
      const long = (0.006 + 0.015 * rough(i, s + 3)) * Math.min(a.full, b.full);
      const point: V3 = [
        p[0] * 0.97,
        Math.min(p[1], q[1]) - long,
        (p[2] + q[2]) / 2 - 0.004 - 0.005 * rough(i, s + 4),
      ];
      h.two(p, np, paint, q, nq, paint, point, np, tip);
      h.two(p, [-s, -0.3, 0], tip, q, [-s, -0.3, 0], tip, point, [-s, -0.3, 0], tip);
    }
  }
}

function* goatFace(
  h: Hide,
  c: GoatCoat,
  near: boolean,
  young: boolean,
  { headField: f, head: skin }: Forms,
): Steps<void> {
  const along = (p: V3): number => ((p[2] - 0.146) * 0.87 - (p[1] - 0.394) * 0.5) / 0.137;
  // A band from the eye to the lip each side.
  const band = (p: V3, n: V3): number =>
    0.0072 -
    Math.abs(Math.abs(p[0]) - 0.0168 + 0.0075 * along(p)) -
    (along(p) < 0.24 || n[1] < -0.35 ? 1 : 0);
  const paint: Paint = (p, n) => {
    let o = tone(c.coat, c.under, 0.6 * step(0.05, -0.85, n[1]));
    o = tone(o, c.dark, 0.92 * mask(band(p, n), 0.0018));
    const d = Math.hypot((Math.abs(p[0]) - 0.028) * 0.8, p[1] - 0.381, p[2] - 0.185);
    o = tone(o, c.under, 0.5 * step(0.014, 0.005, d));
    return tone(o, tone(c.under, 0xd9a89c, 0.5), 0.9 * mask(along(p) - 0.9, 0.07));
  };
  h.wear('hide');
  if (near)
    yield* jawed(h, [0.33, 0.244], [0.362, 0.188], laying(h, skin, paint, softly(band, 0.0018, paint)));
  else lay(h, skin, paint);
  for (const s of [-1, 1]) {
    yield;
    const root: V3 = [s * 0.0225, 0.3905, 0.158];
    const tip: V3 = [s * 0.075, young ? 0.386 : 0.374, 0.166];
    h.wear('hide');
    if (near) {
      hollowEar(h, {
        root,
        tip,
        face: [0, 0.1, 1],
        w: 0.0128 * (young ? 1.12 : 1),
        widest: 0.42,
        root0: 0.5,
        cup: 0.7,
        sag: -0.004,
        outer: c.coat,
        inner: 0xd9a89c,
        tipPaint: c.dark,
        rows: 5,
        flicks: true,
      });
      h.wear('warm');
      const [at, out] = touch(f, [0, 0.378, 0.1845], [s, 0.1, 0.05]);
      // The yellow eye, its pupil lying across it.
      mildEye(h, {
        at: add(at, out, young ? -0.0034 : -0.0012),
        out: norm([s, 0.2, young ? 0.36 : 0.28]),
        r: young ? 0.0098 : 0.0077,
        iris: young ? 0x3a281a : 0x94742f,
        low: young ? 0x74512b : 0xe0ba5a,
        pupil: 0x1c1512,
        slit: true,
        lid: young ? 0.24 : 0.42,
        lidPaint: tone(c.coat, 0x3a2a26, 0.3),
        slant: young ? 0.05 : 0.2,
      });
      const [np, nn] = touch(f, [0, 0.339, 0.241], [s * 0.45, 0.16, 0.88], 0.0004);
      h.spot(np, nn, 0.0029, 0.0002, 6, 0x4a3230, 1.5, s * 0.8);
      const lip = [0.04, 0.18, 0.32, 0.46, 0.6, 0.74, 0.87, 1].map((t) =>
        touch(
          f,
          [0, 0.3315 + 0.006 * t, 0.239 - 0.018 * t],
          [s * (0.08 + t), -0.4 + 0.36 * t, 0.9 - 0.9 * t],
          0.0007,
        ),
      );
      brushLine(h, lip, (t) => 0.0014 * (1 - 0.6 * t), tone(0x5a4340, c.under, 0.35));
    } else
      for (const z of [1, -1])
        h.tri3(
          add(root, [0, 1, 0], 0.012),
          [0, 0.4, z],
          add(root, [0, -1, 0], 0.011),
          [0, 0.2, z],
          tip,
          [0, 0.3, z],
          c.coat,
        );
    if (young) continue;
    // Horns back in a sweep, ringed.
    h.wear('warm');
    const pts: V3[] = [
      [s * 0.0115, 0.397, 0.157],
      // (Swept back from the root: one that rises straight points ahead like a feeler when she grazes.)
      [s * 0.0165, 0.426, 0.14],
      [s * 0.0245, 0.449, 0.111],
      [s * 0.034, 0.459, 0.075],
      [s * 0.043, 0.454, 0.044],
    ];
    const horn: Paint = (p) =>
      tone(
        0x9a8b7a,
        0x57494a,
        0.42 + 0.4 * Math.sin((p[1] - p[2]) * 420) * step(0.07, 0.11, p[2]) + 0.2 * step(0.1, 0.07, p[2]),
      );
    if (near) curved(h, pts, [0.0094, 0.0088, 0.0072, 0.0045, 0.0006], 6, 4, horn);
    else h.bar([pts[0]!, pts[1]!, pts[2]!, pts[4]!], [0.009, 0.0085, 0.007, 0], 3, 0x7d6e64);
  }
  if (young) return;
  // The beard, which goes with the jaw.
  h.wear('fur');
  const beard = near
    ? ([
        [0, 0.229, 1, 0],
        [-0.0055, 0.225, 0.86, 1],
        [0.0055, 0.224, 0.9, 2],
        [-0.002, 0.218, 0.74, 3],
        [0.003, 0.234, 0.62, 4],
      ] as const)
    : ([[0, 0.226, 1, 0]] as const);
  h.moving(
    () => (near ? 1 : 0),
    () => {
      for (const [x, z, len, i] of beard)
        h.lock({
          from: [x, 0.3275, z],
          to: [x * 0.9, 0.3275 - 0.058 * len, z - 0.014],
          out: [x * 90, 0.1, 1],
          w: near ? 0.0086 : 0.0095,
          belly: 0.004,
          root: 0.85,
          paint: tone(c.beard, c.under, 0.1 * i),
          tip: tone(c.beard, c.under, 0.5),
          both: true,
          round: 0.6,
        });
    },
  );
}

/** A short tail that stands up: a stub in a brush of hair, dark over it and white below. */
function goatTail(h: Hide, c: GoatCoat, near: boolean, b: StockBuild, k: number): void {
  const { root } = b.tail;
  h.wear('fur');
  const at = (up: number, back: number, x = 0): V3 => [x * k, root[1] + up * k, root[2] - back * k];
  const pale = tone(c.coat, 0xffffff, 0.35);
  h.bar(
    [at(-0.006, -0.01), at(0.014, 0.006), at(0.032, 0.017)],
    [0.0085 * k, 0.0078 * k, 0],
    near ? 6 : 3,
    c.coat,
  );
  if (!near) return;
  for (const [x, len, s] of [
    [0, 1, 1],
    [-0.005, 0.86, 1],
    [0.005, 0.9, 1],
    [-0.0085, 0.72, 0],
    [0.0085, 0.7, 0],
    [0, 0.84, -1],
    [-0.0055, 0.7, -1],
    [0.0055, 0.74, -1],
  ] as const)
    h.lock({
      from: at(0.004, 0.001 + 0.004 * s, x * 0.7),
      to: at(0.042 * len, 0.024 * len - 0.003 * s, x * 1.25),
      out: [x * 160, s * 0.55, s === 0 ? -0.2 : -s],
      w: 0.0062 * k,
      belly: 0.0045 * k,
      root: 0.9,
      paint: s > 0 ? c.dark : s < 0 ? pale : c.coat,
      tip: s > 0 ? tone(c.dark, c.coat, 0.5) : c.coat,
      both: true,
      round: 0.6,
    });
}
