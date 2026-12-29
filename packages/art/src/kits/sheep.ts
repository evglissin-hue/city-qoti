// The sheep. A flock is of one breed, and a breed is a wool, a face and a pair of legs: the down sheep, cream wool on
// a charcoal face; the hill sheep, gray and white-faced, the rams with a curl of horn; and the heath sheep, brown with
// a blaze. Each stands in its fleece, one deep soft mass in puffs with the curls painted on it; shorn, thin and faintly
// combed, with its hips showing, for the summer; and there are lambs, all legs and ears. Tile units, facing +z on y 0.
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { quadLeg, type QuadLegs } from '../quadGait';
import { animalMaking, type AnimalArt, type AnimalLevel } from './animals';
import { add, bump, Hide, lerp3, norm, step, tone, type Mark, type Paint } from './coat';
import { brushLine, curved, hollowEar, jawed, mildEye } from './faces';
import {
  both,
  carve,
  cast,
  casting,
  egg,
  form,
  lay,
  laying,
  limb,
  softly,
  spine,
  touch,
  woolly,
  type Field,
  type Mass,
} from './form';
import { formedLimbs, type LegMeasures } from './limbs';
import { onHead, stockArt, stockForms, type Forms, type Run, type StockBuild } from './stock';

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
    wool: 0xf8f1e2,
    deep: 0xcbbab4,
    clip: 0xefe2cc,
    face: 0x3f3634,
    muzzle: 0x6a5a55,
    leg: 0x3f3634,
    inner: 0x96726c,
    eye: 0xd8a44a,
    horn: 0xd2bd95,
  },
  {
    wool: 0xcac2bb,
    deep: 0x8a7f86,
    clip: 0xb3aaa5,
    face: 0xf2ebe0,
    muzzle: 0xdcc3b8,
    leg: 0xece3d5,
    inner: 0xdba9a0,
    eye: 0x4a3426,
    horn: 0xd2bd95,
  },
  {
    wool: 0x9c7655,
    deep: 0x5f4540,
    clip: 0x86644b,
    face: 0x4e3934,
    muzzle: 0x745a51,
    leg: 0x4e3934,
    inner: 0x9b736a,
    eye: 0xd8a44a,
    blaze: 0xf3ebde,
    horn: 0xc9b189,
  },
];

/** How many breeds of sheep there are. */
export const SHEEP_BREEDS = BREEDS.length;

const half = Math.PI / 2;

// ------------------------------------------------------------------------------------------------ the forms

const HEAD: Mass[] = [
  egg([0, 0.3175, 0.226], [0.0335, 0.0315, 0.036], 0, 0.55),
  // A long nose, a little bowed, on a neat narrow mouth.
  limb([0, 0.3165, 0.24], [0, 0.281, 0.302], 0.0262, 0.0182, 0.02),
  egg([0, 0.2695, 0.317], [0.0198, 0.018, 0.0198], 0.02, 0.6),
  both(egg([0.0165, 0.297, 0.242], [0.0155, 0.0275, 0.0285], 0.022, 0.5)),
  limb([0, 0.291, 0.25], [0, 0.26, 0.304], 0.0172, 0.0128, 0.02),
  both(egg([0.0272, 0.3245, 0.246], [0.0108, 0.0085, 0.0145], 0.014, 0.5)),
];

/** A lamb's head: a round brow, a short nose, cheeks. */
const LAMB_HEAD: Mass[] = [
  egg([0, 0.3185, 0.226], [0.0355, 0.0355, 0.0375], 0, 0.5),
  egg([0, 0.329, 0.234], [0.0295, 0.025, 0.026], 0.02),
  limb([0, 0.311, 0.24], [0, 0.288, 0.278], 0.0258, 0.0192, 0.022),
  egg([0, 0.281, 0.289], [0.0198, 0.018, 0.0185], 0.018, 0.6),
  both(egg([0.0175, 0.301, 0.24], [0.0165, 0.0255, 0.0262], 0.02, 0.5)),
  limb([0, 0.294, 0.246], [0, 0.2715, 0.279], 0.0178, 0.0138, 0.02),
];

/** Along the face from the poll (0) to the lip (1); a lamb's is short. */
const alongFace =
  (young: boolean) =>
  (p: V3): number =>
    ((p[2] - 0.2) * 0.85 - (p[1] - 0.335) * 0.52) / (young ? 0.122 : 0.153);

const FACE_NEAR: V3[] = [
  [0, 0.322, 0.216],
  [0, 0.316, 0.228],
  [0, 0.309, 0.242],
  [0, 0.301, 0.257],
  [0, 0.293, 0.272],
  [0, 0.285, 0.287],
  [0, 0.277, 0.3],
  [0, 0.27, 0.312],
];
const head = (near: boolean, long = 1): Run => ({
  path: (near ? FACE_NEAR : [FACE_NEAR[1]!, FACE_NEAR[3]!, FACE_NEAR[6]!]).map(([, y, z]) => [
    0,
    0.322 + (y - 0.322) * long,
    0.216 + (z - 0.216) * long,
  ]),
  back: near ? [0.5, 1, half] : [0.8, half],
  front: near ? [0.45, 0.9, 1.25, half] : [0.7, half],
  seg: near ? 14 : 7,
});

const leg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.108, lower: 0.074, bend: -1, rest: [-0.36, 0.14], slide: 0.2 })
    : quadLeg({ x, z, upper: 0.096, lower: 0.078, bend: 1, rest: [0.125, -0.085], slide: 0.34 });
const LEGS: QuadLegs = [
  leg(0.048, 0.094, false),
  leg(-0.048, 0.094, false),
  leg(0.047, -0.116, true),
  leg(-0.047, -0.116, true),
];
const MEASURES: LegMeasures = {
  arm: 0.0188,
  knee: 0.0112,
  shank: 0.0078,
  gaskin: 0.0235,
  hock: 0.0132,
  hoof: 0.0118,
  fetlock: 0.0235,
  cloven: true,
};

const zs = (list: readonly number[], y: (z: number) => number): V3[] => list.map((z) => [0, y(z), z]);

const FLEECE: StockBuild = {
  key: 'fleece',
  trunk: () => [
    egg([0, 0.247, -0.018], [0.115, 0.107, 0.168], 0),
    egg([0, 0.252, -0.108], [0.106, 0.1, 0.088], 0.06),
    egg([0, 0.246, 0.074], [0.097, 0.103, 0.082], 0.06),
    // A broad level back, wool on the haunches and the shoulders, a belly that hangs a little.
    limb([0, 0.306, -0.11], [0, 0.306, 0.055], 0.046, 0.044, 0.06, 1.4),
    both(egg([0.066, 0.2, -0.115], [0.046, 0.06, 0.06], 0.05)),
    both(egg([0.058, 0.205, 0.07], [0.042, 0.058, 0.05], 0.05)),
    egg([0, 0.188, -0.015], [0.08, 0.052, 0.11], 0.05),
    // One deep breast, not two.
    egg([0, 0.216, 0.105], [0.068, 0.062, 0.058], 0.06),
  ],
  neck: [
    limb([0, 0.256, 0.07], [0, 0.312, 0.186], 0.08, 0.045, 0),
    egg([0, 0.262, 0.158], [0.052, 0.048, 0.046], 0.04),
  ],
  head: HEAD,
  soft: [0.04, 0.012],
  shade: 0.6,
  // (Far, only the broadest of it: a coarse mesh would make stones of puffs.)
  rough: (f, near) => (near ? woolly(f, 0.054, 0.0105) : woolly(f, 0.12, 0.007)),
  spines: {
    near: {
      trunk: {
        path: zs([-0.118, -0.095, -0.072, -0.048, -0.024, 0, 0.024, 0.048, 0.07, 0.09], () => 0.246),
        back: [0.24, 0.48, 0.72, 0.96, 1.18, 1.38, half],
        front: [0.28, 0.56, 0.84, 1.12, 1.36, half],
        seg: 36,
      },
      neck: {
        path: [
          [0, 0.256, 0.09],
          [0, 0.266, 0.11],
          [0, 0.277, 0.13],
          [0, 0.288, 0.15],
          [0, 0.299, 0.168],
          [0, 0.308, 0.183],
        ],
        back: [],
        front: [0.4, 0.8, 1.2, half],
        seg: 22,
      },
      head: head(true),
    },
    far: {
      trunk: {
        path: zs([-0.115, -0.05, 0.015, 0.075], () => 0.244),
        back: [0.5, 1, half],
        front: [0.55, 1.05, half],
        seg: 13,
      },
      neck: {
        path: [
          [0, 0.258, 0.095],
          [0, 0.285, 0.145],
          [0, 0.308, 0.182],
        ],
        back: [],
        front: [0.8, half],
        seg: 9,
      },
      head: head(false),
    },
  },
  legs: LEGS,
  measures: MEASURES,
  hip: [0.25, -0.13],
  blade: [0.25, 0.08],
  root: [0, 0.262, 0.112],
  run: { length: 0.108, way: 0.6 },
  lip: [0, 0.256, 0.326],
  tail: { root: [0, 0.29, -0.2], length: 0.075 },
  stride: 0.19,
  pace: 0.18,
  shadow: 0.22,
};

/** A shorn sheep's frame: a goat's, very nearly. */
const SHORN: StockBuild = {
  ...FLEECE,
  key: 'shorn',
  trunk: (haunch) => [
    egg([0, 0.244, 0.004], [0.073, 0.078, 0.138], 0),
    egg([0, 0.238, -0.045], [0.077, 0.075, 0.11], 0.05),
    egg([0, 0.244, 0.082], [0.056, 0.077, 0.07], 0.05),
    limb([0, 0.297, 0.02], [0, 0.302, 0.08], 0.017, 0.018, 0.04, 0.9),
    limb([0, 0.302, 0.08], [0, 0.292, 0.145], 0.018, 0.009, 0.034, 0.9),
    limb([0, 0.298, 0.04], [0, 0.299, -0.11], 0.019, 0.022, 0.04, 1.7),
    both(egg([0.044, 0.256, 0.078], [0.024, 0.058, 0.038], 0.036, -0.2)),
    both(limb([0.039, 0.225, 0.112], [0.044, 0.2, 0.088], 0.022, 0.021, 0.034, 0.84)),
    egg([0, 0.262, -0.128], [0.051, 0.05, 0.06], 0.036),
    both(egg([0.049, 0.298, -0.112], [0.0115, 0.013, 0.018], 0.024, 0.1, -0.3)),
    both(egg([0.022, 0.285, -0.181], [0.01, 0.012, 0.012], 0.036)),
    limb([0, 0.303, -0.11], [0, 0.3, -0.18], 0.013, 0.01, 0.03),
    both(egg([0.038, 0.222, -0.132], haunch ? [0.031, 0.063, 0.055] : [0.027, 0.059, 0.051], 0.04, 0.1)),
    carve(both(egg([0.092, 0.272, -0.072], [0.03, 0.03, 0.028], 0.035))),
  ],
  neck: [
    limb([0, 0.258, 0.08], [0, 0.318, 0.188], 0.06, 0.033, 0, 0.74),
    limb([0, 0.292, 0.07], [0, 0.331, 0.18], 0.018, 0.014, 0.03, 0.9),
  ],
  soft: [0.035, 0.02],
  rough: undefined,
  spines: {
    near: {
      trunk: {
        path: zs(
          [-0.14, -0.118, -0.095, -0.07, -0.042, -0.012, 0.018, 0.046, 0.072, 0.096],
          (z) => 0.247 + 0.09 * Math.max(0, -z - 0.05),
        ),
        back: [0.35, 0.7, 1.05, half],
        front: [0.35, 0.7, 1.05, half],
        seg: 20,
      },
      neck: {
        path: [
          [0, 0.258, 0.085],
          [0, 0.27, 0.106],
          [0, 0.282, 0.127],
          [0, 0.294, 0.148],
          [0, 0.306, 0.168],
          [0, 0.317, 0.186],
        ],
        back: [],
        front: [0.6],
        seg: 14,
      },
      head: head(true),
    },
    far: {
      trunk: {
        path: zs([-0.135, -0.08, -0.015, 0.035, 0.07], () => 0.248),
        back: [0.6, 1.1, half],
        front: [0.7, half],
        seg: 11,
      },
      neck: {
        path: [
          [0, 0.262, 0.095],
          [0, 0.29, 0.145],
          [0, 0.309, 0.178],
        ],
        back: [],
        front: [0.8],
        seg: 8,
      },
      head: head(false),
    },
  },
  hip: [0.272, -0.132],
  blade: [0.262, 0.078],
  tail: { root: [0, 0.302, -0.182], length: 0.07 },
};
// (It comes out from under the hide at the flank, and is well in under it above: two skins as near each other as that
// would take turns to be the one that is seen.)
const SHORN_THIGH: Mass[] = [
  egg([0.0445, 0.202, -0.13], [0.0245, 0.05, 0.047], 0.02, 0.14),
  limb([0.034, 0.25, -0.124], [0.047, 0.185, -0.112], 0.026, 0.0285, 0.03, 0.68),
  limb([0.034, 0.226, -0.156], [0.0465, 0.17, -0.142], 0.019, 0.0175, 0.03, 0.74),
];

/** A lamb: long legs under a small tight coat, a head and ears too big for it. */
const lambLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.085, lower: 0.064, bend: -1, rest: [-0.38, 0.16], slide: 0.2 })
    : quadLeg({ x, z, upper: 0.075, lower: 0.068, bend: 1, rest: [0.125, -0.085], slide: 0.34 });
const LAMB: StockBuild = {
  key: 'lamb',
  trunk: (haunch) => [
    egg([0, 0.171, 0], [0.0405, 0.0405, 0.082], 0),
    egg([0, 0.174, -0.052], [0.039, 0.039, 0.045], 0.03),
    egg([0, 0.172, 0.044], [0.035, 0.041, 0.04], 0.03),
    both(egg([0.023, 0.153, -0.06], haunch ? [0.02, 0.036, 0.032] : [0.017, 0.033, 0.029], 0.026)),
    both(egg([0.024, 0.16, 0.044], [0.014, 0.032, 0.022], 0.026)),
  ],
  neck: [limb([0, 0.18, 0.04], [0, 0.231, 0.094], 0.033, 0.0215, 0, 0.84)],
  head: LAMB_HEAD,
  headSet: { k: 0.76, from: [0, 0.322, 0.212], to: [0, 0.24, 0.1] },
  soft: [0.026, 0.02],
  rough: (f, near) => (near ? woolly(f, 0.019, 0.0028) : f),
  spines: {
    near: {
      trunk: {
        path: zs([-0.056, -0.042, -0.028, -0.014, 0, 0.014, 0.028, 0.042, 0.054], () => 0.171),
        back: [0.3, 0.6, 0.9, 1.2, half],
        front: [0.32, 0.64, 0.96, half],
        seg: 24,
      },
      neck: {
        path: [
          [0, 0.182, 0.046],
          [0, 0.193, 0.058],
          [0, 0.204, 0.07],
          [0, 0.216, 0.082],
          [0, 0.228, 0.094],
        ],
        back: [],
        front: [0.6],
        seg: 14,
      },
      head: head(true, 0.77),
    },
    far: {
      trunk: {
        path: zs([-0.054, -0.018, 0.018, 0.05], () => 0.171),
        back: [0.7, half],
        front: [0.7, half],
        seg: 10,
      },
      neck: {
        path: [
          [0, 0.184, 0.048],
          [0, 0.206, 0.072],
          [0, 0.229, 0.095],
        ],
        back: [],
        front: [0.8],
        seg: 7,
      },
      head: head(false, 0.77),
    },
  },
  legs: [
    lambLeg(0.027, 0.05, false),
    lambLeg(-0.027, 0.05, false),
    lambLeg(0.027, -0.058, true),
    lambLeg(-0.027, -0.058, true),
  ],
  measures: {
    arm: 0.0108,
    knee: 0.0079,
    shank: 0.0048,
    gaskin: 0.0138,
    hock: 0.0092,
    hoof: 0.0076,
    fetlock: 0.0168,
    cloven: true,
  },
  hip: [0.18, -0.062],
  blade: [0.178, 0.044],
  root: [0, 0.184, 0.056],
  run: { length: 0.07, way: 0.88 },
  lip: [0, 0.267, 0.299],
  tail: { root: [0, 0.196, -0.09], length: 0.118 },
  stride: 0.13,
  pace: 0.24,
  shadow: 0.13,
};
const LAMB_THIGH: Mass[] = [
  egg([0.027, 0.155, -0.06], [0.0155, 0.034, 0.029], 0.02, 0.14),
  limb([0.027, 0.176, -0.058], [0.027, 0.145, -0.054], 0.0185, 0.0178, 0.02, 0.74),
];

// ------------------------------------------------------------------------------------------------ the paint

/** The wool's paint: cream in the open, cooler as it turns to the ground. (Its creases know that they are creases.) */
const woolOf =
  (br: Breed, wool = br.wool) =>
  (_p: V3, n: V3): number =>
    tone(wool, br.deep, 0.5 * step(0.15, -0.85, n[1]));

/** The face: a long nose, the eyes out at the sides of a flat brow, ears that hang out level, and a mouth that is nearly a smile. */
function* paintFace(
  h: Hide,
  br: Breed,
  near: boolean,
  { headField: f, head: skin }: Forms,
  young: boolean,
): Steps<void> {
  const along = alongFace(young);
  const mask = (v: number, soft: number): number => step(-soft, soft, v);
  const blaze = (p: V3, n: V3): number =>
    0.0105 + 0.0055 * step(0.45, 0.8, along(p)) - Math.abs(p[0]) - (n[1] + n[2] < 0.12 ? 1 : 0);
  const nose = (p: V3): number => along(p) - 0.78 - 2.2 * Math.abs(p[0]) * 0.5;
  const pale = br.eye < 0x600000;
  // (A lamb's eyes are big and dark, whatever they will be.)
  const dark = pale || young;
  const paint: Paint = (p, n) => {
    let c = tone(br.face, pale ? 0xb79a94 : 0x231c1f, 0.34 * step(-0.2, -0.95, n[1]));
    c = tone(c, pale ? 0xffffff : 0x8a7a80, 0.12 * step(0.35, 1, n[1]));
    if (br.blaze !== undefined) c = tone(c, br.blaze, mask(blaze(p, n), 0.002));
    const d = Math.hypot((Math.abs(p[0]) - 0.034) * 0.8, p[1] - 0.319, p[2] - 0.2495);
    c = tone(c, pale ? 0xa48276 : 0x1d1719, 0.5 * step(0.017, 0.007, d));
    return tone(c, br.muzzle, 0.9 * mask(nose(p), 0.07));
  };
  const marks: Mark[] = br.blaze === undefined ? [] : softly(blaze, 0.002, paint);
  h.wear('hide');
  // (The corner of the mouth: a lamb's face is shorter, and so is what hangs under it.)
  const [my, mz] = young ? [0.2815, 0.288] : [0.27, 0.316];
  if (near) yield* jawed(h, [my - 0.0095, mz + 0.006], [0.296, 0.252], laying(h, skin, paint, marks));
  else lay(h, skin, paint);
  const k = young ? 1.16 : 1;
  for (const s of [-1, 1]) {
    yield;
    const root: V3 = [s * 0.0262, 0.3305, 0.215];
    const tip: V3 = [s * 0.094 * k, young ? 0.322 : 0.313, 0.206];
    h.wear('hide');
    if (!near) {
      const [up, low]: [V3, V3] = [
        [s * 0.022, 0.343, 0.214],
        [s * 0.022, 0.316, 0.214],
      ];
      const mid: V3 = [s * 0.062 * k, 0.341, 0.21];
      for (const z of [1, -1]) {
        const own = z > 0 ? tone(br.inner, br.face, 0.4) : br.face;
        h.tri3(up, [0, 0.5, z], low, [0, 0.1, z], mid, [0, 0.4, z], own);
        h.tri3(low, [0, 0.1, z], mid, [0, 0.4, z], tip, [0, 0.3, z], own);
      }
      continue;
    }
    hollowEar(h, {
      root,
      tip,
      face: [0, 0.2, 1],
      w: 0.0172 * k,
      widest: 0.44,
      root0: 0.45,
      cup: 0.66,
      sag: -0.004,
      outer: br.face,
      inner: br.inner,
      rows: 5,
      flicks: true,
    });
    h.wear('warm');
    // Gold with the pupil lying across it on a dark face, dark on a pale one; the lid low, for she is a sheep.
    const [at, out] = touch(f, [0, 0.316, 0.249], [s, 0.1, 0.05]);
    mildEye(h, {
      at: add(at, out, young ? -0.0038 : -0.0014),
      out: norm([s, 0.2, young ? 0.34 : 0.26]),
      r: young ? 0.0118 : 0.0088,
      iris: dark ? 0x2c1f19 : 0x5c3d1f,
      low: young ? 0x5e3f2c : dark ? 0x84583a : 0xc9954a,
      pupil: dark ? undefined : 0x17110f,
      slit: true,
      lid: young ? 0.16 : 0.3,
      lidPaint: pale ? 0xa88b7c : tone(br.face, 0x8c7a74, 0.07),
      slant: 0.14,
    });
    const [np, nn] = touch(f, [0, my, mz], [s * 0.42, 0.12, 0.9], 0.0004);
    h.spot(np, nn, 0.0034, 0.0002, 6, tone(br.muzzle, 0x1d1416, 0.75), 1.5, s * 0.9);
    const lip = [0.02, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 1].map((t) =>
      touch(
        f,
        [0, my - 0.0075 + 0.007 * t, mz - 0.002 - 0.02 * t],
        [s * (0.05 + t), -0.36 + 0.3 * t, 0.94 - 0.9 * t],
        0.0008,
      ),
    );
    brushLine(h, lip, (t) => 0.0017 * (1 - 0.4 * t), tone(br.muzzle, 0x1d1416, 0.72));
  }
}

/** A topknot falling over the brow. */
function* topknot(h: Hide, br: Breed, near: boolean, wool: number, young: boolean): Steps<void> {
  const cap = form([
    egg([0, 0.345, 0.208], young ? [0.0235, 0.0165, 0.022] : [0.0265, 0.0185, 0.0265], 0),
    egg([0, young ? 0.349 : 0.339, 0.226], [0.018, 0.012, 0.0155], 0.016),
  ]);
  const f: Field = near ? woolly(cap, 0.0155, 0.0062, 5) : cap;
  h.wear('fleece');
  yield* laying(
    h,
    yield* casting(
      f,
      spine(
        near
          ? [
              [0, 0.342, 0.203],
              [0, 0.341, 0.213],
              [0, 0.339, 0.223],
            ]
          : [
              [0, 0.342, 0.204],
              [0, 0.339, 0.222],
            ],
        near ? [0.5, 1, half] : [half],
        near ? [0.5, 1, half] : [half],
      ),
      { seg: near ? 14 : 6 },
    ),
    woolOf(br, young ? tone(wool, br.deep, 0.1) : wool),
  );
}

/** A ram's horn: out from the poll, back, down and forward again under the ear, ringed as it grew. */
function* horn(h: Hide, br: Breed, near: boolean): Steps<void> {
  const turns: [number, number, number, number][] = [
    // side, up, forward (from the poll), radius
    [0.011, 0.012, 0.012, 0.0172],
    [0.033, 0.03, -0.004, 0.0182],
    [0.054, 0.025, -0.029, 0.0168],
    [0.067, -0.004, -0.038, 0.0146],
    [0.072, -0.033, -0.018, 0.0118],
    [0.076, -0.04, 0.013, 0.0085],
    [0.085, -0.025, 0.031, 0.0048],
    [0.093, -0.008, 0.032, 0.0006],
  ];
  h.wear('warm');
  for (const s of [-1, 1]) {
    yield;
    const pts = turns.map(([x, y, z, r]) => [[s * x, 0.33 + y, 0.215 + z] as V3, r] as const);
    const ringed: Paint = (p) =>
      tone(br.horn, 0x86694f, 0.3 + 0.34 * Math.sin((p[1] + p[2] * 0.6 + Math.abs(p[0]) * 0.4) * 330));
    if (near)
      curved(
        h,
        pts.map(([p]) => p),
        pts.map(([, r]) => r),
        6,
        3,
        ringed,
      );
    else
      h.bar(
        pts.map(([p]) => p),
        pts.map(([, r]) => r),
        3,
        ringed,
      );
  }
}

/** What the shears leave: short wool, combed in bands where the blades went round her. */
const clipped = (br: Breed): ((p: V3, n: V3) => number) => {
  const pale = tone(br.clip, br.wool, 0.75);
  return (p, n) => {
    const swath = 0.5 + 0.5 * Math.sin((p[2] + (p[1] - 0.24) * 0.3) * 205);
    return tone(
      tone(br.clip, pale, 0.15 + 0.7 * step(0.25, 0.75, swath)),
      br.deep,
      0.5 * step(0.2, -0.8, n[1]),
    );
  };
};

/** The tail: a last puff over the breech, docked; a lamb's long one, never still. */
function tailOf(h: Hide, br: Breed, near: boolean, b: StockBuild, guise: 'fleece' | 'lamb' | 'shorn'): void {
  const { root, length } = b.tail;
  const young = guise === 'lamb';
  const wide = young ? 0.0108 : guise === 'shorn' ? 0.0125 : 0.021;
  const back = young ? 0.012 : 0.01;
  // (From well inside the rump, and stout: a lamb's is swung right up, and must not come away.)
  const from: V3 = [0, root[1] - 0.003, root[2] + (young ? 0.016 : 0.008)];
  const turn: V3 = [0, root[1] - length * 0.3, root[2] - back];
  const end: V3 = [0, root[1] - length * 0.86, root[2] - back];
  const shape = form([
    limb(from, turn, wide * (young ? 1.05 : 0.72), wide, 0),
    limb(turn, end, wide, wide * 0.55, 0.01),
  ]);
  const f =
    near && guise !== 'shorn' ? woolly(shape, young ? 0.014 : 0.026, young ? 0.0022 : 0.005, 9) : shape;
  const run = [
    ...(near ? [0.1, 0.55] : [0.1]).map((t) => lerp3(from, turn, t)),
    ...(near ? [0.1, 0.4, 0.7, 0.96] : [0.05, 0.9]).map((t) => lerp3(turn, end, t)),
  ];
  h.wear(guise === 'shorn' ? 'hair' : 'fleece');
  lay(
    h,
    cast(f, spine(run, [half], near ? [0.8, half] : [half]), { seg: near ? 10 : 5 }),
    guise === 'shorn' ? clipped(br) : woolOf(br, young ? tone(br.wool, 0xffffff, 0.35) : br.wool),
  );
}

/** A sheep of a breed in a guise, at a make. */
export function* sheepArt(breed: number, level: AnimalLevel, guise: SheepGuise = 'fleece'): Steps<AnimalArt> {
  const br = BREEDS[breed % BREEDS.length]!;
  const near = level === 'near';
  const ram = guise === 'ram' || guise === 'ramShorn';
  const kind = guise === 'ram' ? 'fleece' : guise === 'ramShorn' ? 'shorn' : guise;
  const b = kind === 'fleece' ? FLEECE : kind === 'shorn' ? SHORN : LAMB;
  const young = kind === 'lamb';
  const f = yield* stockForms(b, near);
  yield;
  const tall = young ? 0.25 : 0.36;
  // Tight new wool is whiter than its mother's.
  const wool = young ? tone(br.wool, 0xffffff, 0.35) : br.wool;
  const paint = kind === 'shorn' ? clipped(br) : woolOf(br, wool);
  const dress = (h: Hide): Hide => h.wear(kind === 'shorn' ? 'hair' : 'fleece');
  const makeHead = function* (): Steps<Hide> {
    const h = dress(new Hide(tall));
    yield* laying(h, f.neck, paint, undefined, (p) => f.headThere(p[0], p[1], p[2]) < -0.008);
    yield;
    yield* onHead(h, b, topknot(h, br, near, kind === 'shorn' ? tone(br.clip, br.wool, 0.6) : wool, young));
    yield;
    yield* onHead(h, b, paintFace(h, br, near, f, young));
    yield;
    if (ram) yield* onHead(h, b, horn(h, br, near));
    return h;
  };
  if (ram) {
    // A ram is a ewe with another head on, so a flock's bodies and legs stay in the batches they are in.
    const ewe = yield* animalMaking('sheep', breed, level, kind).wait();
    const own = yield* makeHead();
    return { ...ewe, head: own.build() };
  }
  const [body, tail] = [dress(new Hide(tall)), new Hide(tall)];
  const s = young ? 0.62 : 1;
  yield* laying(
    body,
    f.trunk,
    paint,
    undefined,
    (p) => p[2] > b.root[2] && f.neckField(p[0], p[1], p[2]) < -0.022 * s,
  );
  yield;
  tailOf(tail, br, near, b, kind);
  yield;
  const bare = kind === 'shorn';
  const [wooled, legged] = young ? [0.142, 0.096] : bare ? [0.196, 0.15] : [0.17, 0.15];
  const limbs = yield* formedLimbs(level, b.legs, {
    measures: b.measures,
    thigh: bare ? SHORN_THIGH : young ? LAMB_THIGH : undefined,
    shoulder: bare ? [egg([0.048, 0.216, 0.086], [0.0075, 0.03, 0.024], 0.03)] : undefined,
    hip: b.hip,
    blade: b.blade,
    light: f.light,
    // Short wool to the thigh, where a fleece hid it.
    upper: (p, n) =>
      tone(paint(p, n), tone(br.leg, br.deep, 0.12 * bump(n[1], -1, 0.6)), step(wooled, legged, p[1])),
    lower: br.leg,
    hoofPaint: tone(br.leg, 0x1c1716, 0.7),
  });
  const head = yield* makeHead();
  return yield* stockArt(b, { body, head, tail }, limbs);
}
