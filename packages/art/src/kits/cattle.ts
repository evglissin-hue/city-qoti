// The cattle. A cow is a wedge hung on bones: the hooks and pins of her hips with a hollow flank before them, a level
// back, a deep barrel, an udder; a brisket between the forelegs; a long mild face with a broad poll, a wet nose, ears
// out level under short horns; a bell. A herd is of one breed: the red pied, the black pied, both with maps the coat's
// own shader lays on them (coatPaint.ts), so no two that graze together are alike; and the fawn, dark at her ends with
// a pale ring round the nose. Calves in spring: all legs, knees and ears. Tile units, facing +z on y 0.
import { neckRun } from '../flex';
import type { V3 } from '../geometry';
import { quadLeg, type QuadLegs } from '../quadGait';
import { grazePose, type AnimalArt, type AnimalLevel } from './animals';
import { add, bump, Hide, norm, step, tone, type Mark, type Paint } from './coat';
import { brushLine, curved, hollowEar, mildEye } from './faces';
import {
  both,
  carve,
  cast,
  egg,
  form,
  lay,
  limb,
  once,
  softly,
  spine,
  touch,
  type Field,
  type Mass,
  type Skin,
} from './form';
import { formedLimbs, legMasses, type LegMeasures } from './limbs';

interface Breed {
  base: number;
  /** The islands on it, or the dark of a self-colored cow's ends. */
  patch: number;
  /** The base in shade: what turns to the ground. */
  under: number;
  face: number;
  blaze: number;
  nose: number;
  leg: number;
  /** What the leg is from the knee down. */
  shin: number;
  switch: number;
  hoof: number;
  pied: boolean;
}

const BREEDS: readonly Breed[] = [
  {
    base: 0xf7f0e2,
    patch: 0xa9562f,
    under: 0xd9c6b8,
    face: 0xa9562f,
    blaze: 0xf7f0e2,
    nose: 0xe2a99d,
    leg: 0xf1e8d8,
    shin: 0xf1e8d8,
    switch: 0xf3ebdc,
    hoof: 0x5a463a,
    pied: true,
  },
  {
    base: 0xf5f1ea,
    patch: 0x37313a,
    under: 0xd2c6c6,
    face: 0x37313a,
    blaze: 0xf5f1ea,
    nose: 0xb98f92,
    leg: 0xeee8df,
    shin: 0xeee8df,
    switch: 0xf5f1ea,
    hoof: 0x3b3336,
    pied: true,
  },
  {
    base: 0xd39a5c,
    patch: 0x8a5836,
    under: 0xe9c896,
    face: 0xb27a45,
    blaze: 0xf0dcb8,
    nose: 0x3a302f,
    leg: 0xc88f56,
    shin: 0x6b4a36,
    switch: 0x4a342b,
    hoof: 0x3a302b,
    pied: false,
  },
];

/** How many breeds of cattle there are. */
export const COW_BREEDS = BREEDS.length;


const PI = Math.PI;

/** A cow's build, or a calf's, which is no small cow: her masses, her bones and where her parts hang. */
interface Build {
  young: boolean;
  /** `haunch`: with the thigh's full shape in the trunk too (far, where the leg has none). */
  trunk: (haunch: boolean) => Mass[];
  thigh: Mass[];
  shoulder: Mass[];
  neckMasses: Mass[];
  headMasses: Mass[];
  /** A head is made at a cow's size and place, and set on at this size with the first point on the second. */
  headSet: { k: number; from: V3; to: V3 };
  /** Where the hip and the blade stay on the trunk. */
  hip: [number, number];
  blade: [number, number];
  legs: QuadLegs;
  measures: LegMeasures;
  /** The spines the trunk and the neck are cast from, near and far. */
  spines: Record<'far' | 'near', { trunk: V3[]; neck: V3[] }>;
  /** The neck's root and its run to the poll. */
  neck: V3;
  run: { length: number; way: number };
  tail: { root: V3; length: number; thick: number };
  stride: number;
  pace: number;
  shadow: number;
}

const cowLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.19, lower: 0.118, bend: -1, rest: [-0.36, 0.12], slide: 0.22 })
    : quadLeg({ x, z, upper: 0.165, lower: 0.126, bend: 1, rest: [0.1, -0.05], slide: 0.36 });

/** Her trunk: ribs, belly and brisket, the withers, the shelf of the loin, hips and pins with a hollow before them. */
const cowTrunk = (haunch: boolean): Mass[] => [
    egg([0, 0.353, 0.012], [0.13, 0.126, 0.178], 0),
    egg([0, 0.338, -0.085], [0.141, 0.122, 0.16], 0.07),
    egg([0, 0.34, 0.134], [0.09, 0.114, 0.104], 0.06),
    egg([0, 0.262, 0.178], [0.038, 0.042, 0.06], 0.06),
    limb([0, 0.444, 0.02], [0, 0.45, 0.092], 0.027, 0.029, 0.05, 0.9),
    limb([0, 0.45, 0.092], [0, 0.434, 0.2], 0.029, 0.012, 0.04, 0.9),
    limb([0, 0.446, 0.02], [0, 0.45, -0.2], 0.03, 0.032, 0.05, 2),
    both(egg([0.076, 0.376, 0.138], [0.036, 0.092, 0.056], 0.05, -0.22)),
    both(limb([0.066, 0.324, 0.182], [0.073, 0.296, 0.142], 0.036, 0.034, 0.045, 0.82)),
    egg([0, 0.4, -0.225], [0.083, 0.078, 0.096], 0.05),
    both(egg([0.083, 0.458, -0.198], [0.018, 0.02, 0.028], 0.036, 0.1, -0.3)),
    both(egg([0.036, 0.448, -0.326], [0.015, 0.018, 0.017], 0.03)),
    limb([0, 0.462, -0.2], [0, 0.462, -0.318], 0.021, 0.014, 0.045),
    both(
      haunch
        ? egg([0.062, 0.335, -0.232], [0.047, 0.105, 0.092], 0.06, 0.1)
        : egg([0.056, 0.338, -0.232], [0.044, 0.098, 0.086], 0.06, 0.1),
    ),
    carve(both(egg([0.15, 0.424, -0.132], [0.05, 0.046, 0.042], 0.05))),
  ];

const THIGH: Mass[] = [
  // From the hip down to the stifle, and the long muscle behind it from the pin to the gaskin.
  egg([0.066, 0.335, -0.226], [0.045, 0.098, 0.08], 0.03, 0.14),
  limb([0.068, 0.4, -0.215], [0.076, 0.285, -0.178], 0.05, 0.046, 0.05, 0.72),
  limb([0.056, 0.36, -0.285], [0.072, 0.25, -0.238], 0.036, 0.03, 0.05, 0.8),
];

const NECK: Mass[] = [
  limb([0, 0.37, 0.115], [0, 0.419, 0.278], 0.1, 0.05, 0, 0.7),
  limb([0, 0.427, 0.1], [0, 0.436, 0.2], 0.034, 0.03, 0.05, 0.9),
  limb([0, 0.436, 0.2], [0, 0.438, 0.284], 0.03, 0.022, 0.04, 0.9),
  // The dewlap: a fold that hangs from the throat to the brisket.
  limb([0, 0.372, 0.29], [0, 0.292, 0.212], 0.028, 0.056, 0.05, 0.36),
];

const HEAD: Mass[] = [
  egg([0, 0.43, 0.335], [0.05, 0.047, 0.052], 0, 0.55),
  egg([0, 0.458, 0.313], [0.047, 0.026, 0.03], 0.03),
  limb([0, 0.424, 0.352], [0, 0.372, 0.448], 0.036, 0.0265, 0.03, 0.98),
  both(egg([0.027, 0.4, 0.348], [0.022, 0.043, 0.042], 0.035, 0.5)),
  limb([0, 0.388, 0.36], [0, 0.345, 0.45], 0.026, 0.021, 0.03, 1.1),
  egg([0, 0.359, 0.468], [0.0425, 0.031, 0.034], 0.03, 0.5),
  both(egg([0.042, 0.441, 0.349], [0.015, 0.0125, 0.02], 0.022, 0.5)),
  // A dip between the brow and the nose, and the hollow of the cheek.
  carve(both(egg([0.058, 0.392, 0.408], [0.018, 0.02, 0.038], 0.03, 0.5))),
];

/** Along the face from the poll (0) to the lip (1); a calf's is shorter. */
const alongFace =
  (young: boolean) =>
  (p: V3): number =>
    ((p[2] - 0.298) * 0.87 - (p[1] - 0.462) * 0.49) / (young ? 0.204 : 0.226);

const COW: Build = {
  young: false,
  trunk: cowTrunk,
  thigh: THIGH,
  shoulder: [egg([0.062, 0.322, 0.15], [0.026, 0.05, 0.04], 0.04)],
  neckMasses: NECK,
  headMasses: HEAD,
  headSet: { k: 1, from: [0, 0, 0], to: [0, 0, 0] },
  hip: [0.425, -0.226],
  blade: [0.385, 0.14],
  legs: [
    cowLeg(0.078, 0.158, false),
    cowLeg(-0.078, 0.158, false),
    cowLeg(0.076, -0.192, true),
    cowLeg(-0.076, -0.192, true),
  ],
  measures: {
    arm: 0.0385,
    knee: 0.0212,
    shank: 0.0152,
    gaskin: 0.044,
    hock: 0.0245,
    hoof: 0.0215,
    fetlock: 0.0415,
    cloven: true,
  },
  spines: {
    near: {
      trunk: [
        [0, 0.4, -0.246],
        [0, 0.392, -0.216],
        [0, 0.384, -0.186],
        [0, 0.374, -0.156],
        [0, 0.364, -0.124],
        [0, 0.356, -0.09],
        [0, 0.352, -0.05],
        [0, 0.35, -0.01],
        [0, 0.35, 0.032],
        [0, 0.352, 0.07],
        [0, 0.354, 0.104],
        [0, 0.354, 0.136],
        [0, 0.35, 0.166],
      ],
      neck: [
        [0, 0.37, 0.12],
        [0, 0.381, 0.155],
        [0, 0.392, 0.19],
        [0, 0.403, 0.222],
        [0, 0.413, 0.252],
        [0, 0.422, 0.278],
        [0, 0.428, 0.296],
      ],
    },
    far: {
      trunk: [
        [0, 0.4, -0.24],
        [0, 0.375, -0.16],
        [0, 0.355, -0.08],
        [0, 0.35, 0.01],
        [0, 0.353, 0.09],
        [0, 0.35, 0.16],
      ],
      neck: [
        [0, 0.374, 0.14],
        [0, 0.4, 0.22],
        [0, 0.428, 0.294],
      ],
    },
  },
  neck: [0, 0.374, 0.165],
  run: { length: 0.155, way: 0.42 },
  tail: { root: [0, 0.466, -0.322], length: 0.362, thick: 1 },
  stride: 0.22,
  pace: 0.15,
  shadow: 0.34,
};

const calfLeg = (x: number, z: number, hind: boolean): QuadLegs[number] =>
  hind
    ? quadLeg({ x, z, upper: 0.128, lower: 0.09, bend: -1, rest: [-0.38, 0.14], slide: 0.22 })
    : quadLeg({ x, z, upper: 0.113, lower: 0.094, bend: 1, rest: [0.1, -0.05], slide: 0.34 });

const CALF: Build = {
  young: true,
  trunk: (haunch) => [
    egg([0, 0.246, 0.012], [0.06, 0.06, 0.112], 0),
    egg([0, 0.242, -0.058], [0.061, 0.058, 0.092], 0.05),
    egg([0, 0.242, 0.082], [0.048, 0.057, 0.058], 0.05),
    egg([0, 0.206, 0.105], [0.022, 0.024, 0.034], 0.035),
    limb([0, 0.287, -0.01], [0, 0.291, 0.05], 0.013, 0.0145, 0.035, 0.9),
    limb([0, 0.291, 0.05], [0, 0.284, 0.112], 0.0145, 0.007, 0.03, 0.9),
    limb([0, 0.286, -0.01], [0, 0.286, -0.12], 0.015, 0.018, 0.03, 1.8),
    both(egg([0.041, 0.252, 0.078], [0.02, 0.05, 0.032], 0.032, -0.2)),
    both(limb([0.036, 0.228, 0.108], [0.041, 0.206, 0.082], 0.02, 0.02, 0.03, 0.84)),
    egg([0, 0.26, -0.136], [0.045, 0.042, 0.056], 0.032),
    both(egg([0.043, 0.288, -0.12], [0.011, 0.012, 0.017], 0.022, 0.1, -0.3)),
    both(egg([0.021, 0.281, -0.194], [0.0095, 0.011, 0.011], 0.02)),
    limb([0, 0.291, -0.12], [0, 0.29, -0.188], 0.012, 0.009, 0.028),
    both(egg([0.032, 0.226, -0.14], haunch ? [0.028, 0.06, 0.05] : [0.024, 0.056, 0.046], 0.035, 0.1)),
    carve(both(egg([0.079, 0.266, -0.078], [0.026, 0.026, 0.025], 0.03))),
  ],
  thigh: [
    egg([0.036, 0.228, -0.138], [0.027, 0.057, 0.045], 0.02, 0.14),
    limb([0.038, 0.262, -0.132], [0.042, 0.2, -0.112], 0.029, 0.027, 0.03, 0.72),
    limb([0.031, 0.24, -0.172], [0.04, 0.178, -0.144], 0.02, 0.017, 0.03, 0.8),
  ],
  shoulder: [egg([0.036, 0.222, 0.082], [0.015, 0.03, 0.022], 0.025)],
  neckMasses: [
    limb([0, 0.25, 0.066], [0, 0.302, 0.142], 0.053, 0.034, 0, 0.72),
    limb([0, 0.282, 0.05], [0, 0.312, 0.13], 0.019, 0.016, 0.03, 0.9),
    limb([0, 0.282, 0.146], [0, 0.23, 0.112], 0.017, 0.026, 0.03, 0.5),
  ],
  // A short face under a round brow.
  headMasses: [
    egg([0, 0.432, 0.334], [0.052, 0.05, 0.053], 0, 0.5),
    egg([0, 0.456, 0.322], [0.046, 0.033, 0.037], 0.03),
    limb([0, 0.424, 0.352], [0, 0.383, 0.424], 0.038, 0.0275, 0.03, 0.98),
    both(egg([0.027, 0.405, 0.346], [0.022, 0.039, 0.038], 0.035, 0.5)),
    limb([0, 0.394, 0.36], [0, 0.359, 0.428], 0.026, 0.021, 0.03, 1.1),
    egg([0, 0.37, 0.446], [0.041, 0.031, 0.033], 0.03, 0.5),
    both(egg([0.0425, 0.441, 0.349], [0.016, 0.014, 0.021], 0.022, 0.5)),
    carve(both(egg([0.058, 0.4, 0.398], [0.018, 0.018, 0.03], 0.028, 0.5))),
  ],
  headSet: { k: 0.68, from: [0, 0.442, 0.312], to: [0, 0.314, 0.158] },
  hip: [0.272, -0.138],
  blade: [0.256, 0.078],
  legs: [
    calfLeg(0.042, 0.088, false),
    calfLeg(-0.042, 0.088, false),
    calfLeg(0.042, -0.118, true),
    calfLeg(-0.042, -0.118, true),
  ],
  measures: {
    arm: 0.0212,
    knee: 0.0152,
    shank: 0.0098,
    gaskin: 0.0255,
    hock: 0.0172,
    hoof: 0.0142,
    fetlock: 0.029,
    cloven: true,
  },
  spines: {
    near: {
      trunk: [
        [0, 0.258, -0.146],
        [0, 0.254, -0.124],
        [0, 0.249, -0.1],
        [0, 0.246, -0.074],
        [0, 0.244, -0.045],
        [0, 0.243, -0.014],
        [0, 0.243, 0.018],
        [0, 0.244, 0.048],
        [0, 0.244, 0.074],
        [0, 0.242, 0.096],
      ],
      neck: [
        [0, 0.248, 0.062],
        [0, 0.26, 0.082],
        [0, 0.273, 0.102],
        [0, 0.286, 0.121],
        [0, 0.297, 0.137],
        [0, 0.304, 0.148],
      ],
    },
    far: {
      trunk: [
        [0, 0.258, -0.142],
        [0, 0.249, -0.09],
        [0, 0.244, -0.03],
        [0, 0.244, 0.03],
        [0, 0.242, 0.09],
      ],
      neck: [
        [0, 0.252, 0.07],
        [0, 0.28, 0.112],
        [0, 0.304, 0.148],
      ],
    },
  },
  neck: [0, 0.252, 0.09],
  run: { length: 0.092, way: 0.72 },
  tail: { root: [0, 0.292, -0.19], length: 0.2, thick: 0.62 },
  stride: 0.17,
  pace: 0.2,
  shadow: 0.21,
};

interface Forms {
  trunk: Skin;
  neck: Skin;
  head: Skin;
  light: Field;
  bodyField: Field;
  neckField: Field;
  /** In the place the head is made in, and in the beast's. */
  headField: Field;
  headThere: Field;
}

function formsOf(b: Build, near: boolean): Forms {
  return once(`cow:${b.young}:${near}`, () => {
    const half = PI / 2;
    const bodyField = form(b.trunk(!near));
    const neckField = form(b.neckMasses);
    const headField = form(b.headMasses);
    const { k, from, to } = b.headSet;
    const headThere: Field = (x, y, z) =>
      headField(x / k, (y - to[1]) / k + from[1], (z - to[2]) / k + from[2]) * k;
    const whole = form([...b.trunk(true), ...b.neckMasses.map((m, i) => (i ? m : { ...m, k: b.young ? 0.03 : 0.045 }))]);
    const legs = form(legMasses(b.legs, b.measures));
    const light: Field = (x, y, z) => Math.min(whole(x, y, z), legs(x, y, z));
    // The head and the neck's end are one form to the light, in either's place.
    const joined = form([
      { d: neckField, k: 0 },
      { d: headThere, k: 0.03 },
    ]);
    const neckLight: Field = (x, y, z) => Math.min(light(x, y, z), joined(x, y, z));
    const headLight: Field = (x, y, z) =>
      joined(x * k, (y - from[1]) * k + to[1], (z - from[2]) * k + to[2]) / k;
    const paths = b.spines[near ? 'near' : 'far'];
    const tilt = b.young ? 0.86 : 1;
    const face: V3[] = near
      ? [
          [0, 0.442, 0.318],
          [0, 0.434, 0.334],
          [0, 0.425, 0.352],
          [0, 0.414, 0.372],
          [0, 0.403, 0.392],
          [0, 0.392, 0.412],
          [0, 0.382, 0.43],
          [0, 0.372, 0.448],
          [0, 0.364, 0.462],
        ]
      : [
          [0, 0.438, 0.324],
          [0, 0.412, 0.374],
          [0, 0.38, 0.434],
          [0, 0.364, 0.46],
        ];
    return {
      bodyField,
      neckField,
      headField,
      headThere,
      light,
      trunk: cast(
        bodyField,
        spine(
          paths.trunk,
          near ? [0.32, 0.64, 0.96, 1.26, half] : [0.6, 1.1, half],
          near ? [0.35, 0.7, 1.05, half] : [0.7, half],
        ),
        { seg: near ? 22 : 12, light },
      ),
      neck: cast(neckField, spine(paths.neck, [], near ? [0.6] : []), { seg: near ? 18 : 9, light: neckLight }),
      head: cast(
        headField,
        spine(
          face.map((p) => [0, 0.442 + (p[1] - 0.442) * tilt, 0.318 + (p[2] - 0.318) * tilt]),
          near ? [0.45, 0.95, half] : [0.8, half],
          near ? [0.4, 0.8, 1.2, half] : [0.7, half],
        ),
        { seg: near ? 18 : 8, light: headLight },
      ),
    };
  });
}

/** The face: a blaze widening over a wet nose, mild eyes with lashes, ears that hang out level, short horns. */
function paintFace(h: Hide, br: Breed, near: boolean, young: boolean, f: Field, skin: Skin): void {
  const along = alongFace(young);
  const pale = tone(br.blaze, br.under, 0.25);
  const mask = (v: number, soft: number): number => step(-soft, soft, v);
  const blaze = (p: V3, n: V3): number => {
    const u = along(p);
    return (
      0.0115 +
      0.021 * step(0.42, 0.85, u) +
      0.013 * bump(u, 0.2, 0.17) +
      0.002 * Math.sin(p[1] * 130) -
      Math.abs(p[0]) -
      (n[1] + n[2] * 0.4 < 0.12 && u < 0.72 ? 1 : 0)
    );
  };
  const nose = (p: V3): number => along(p) - 0.83 + 1.6 * Math.max(0, Math.abs(p[0]) - 0.012);
  const ring = (p: V3): number => along(p) - 0.66 + 1.2 * Math.abs(p[0]);
  const paint: Paint = (p, n) => {
    const u = along(p);
    let c = tone(br.face, 0x6a4a52, 0.34 * step(-0.2, -0.95, n[1]) + 0.1 * step(0.55, 0.15, u));
    c = br.pied ? tone(c, br.blaze, mask(blaze(p, n), 0.0022)) : tone(c, pale, mask(ring(p), 0.06));
    // Darker about the eye, as if it were set there.
    const d = Math.hypot((Math.abs(p[0]) - 0.05) * 0.8, p[1] - 0.436, p[2] - 0.356);
    c = tone(c, 0x4a2c26, 0.42 * step(0.021, 0.009, d) * (br.pied ? 1 : 0.6));
    c = tone(c, br.nose, mask(nose(p), 0.045));
    return tone(c, 0x7c4a48, 0.4 * step(0.9, 1.02, u) * step(0.2, -0.6, n[1]));
  };
  const marks: Mark[] = br.pied
    ? [...softly(blaze, 0.0022, paint), ...softly(nose, 0.045, paint)]
    : [...softly(ring, 0.06, paint), ...softly(nose, 0.045, paint)];
  h.wear('hide');
  lay(h, skin, paint, near ? marks : undefined);
  const inner = 0xd99a8e;
  for (const s of [-1, 1]) {
    const root: V3 = [s * 0.044, 0.447, 0.318];
    const tip: V3 = young ? [s * 0.142, 0.418, 0.312] : [s * 0.136, 0.427, 0.306];
    if (!near) {
      const [up, low]: [V3, V3] = [
        [s * 0.04, 0.46, 0.318],
        [s * 0.04, 0.424, 0.318],
      ];
      const mid: V3 = [s * 0.098, 0.452, 0.312];
      for (const z of [1, -1]) {
        h.tri3(up, [0, 0.5, z], low, [0, 0.1, z], mid, [0, 0.4, z], z > 0 ? inner : br.face);
        h.tri3(low, [0, 0.1, z], mid, [0, 0.4, z], tip, [0, 0.2, z], z > 0 ? inner : br.face);
      }
    } else {
      hollowEar(h, {
        root,
        tip,
        face: [0, 0.16, 1],
        w: 0.026,
        widest: 0.46,
        root0: 0.42,
        cup: 0.62,
        sag: -0.006,
        outer: br.face,
        inner,
        flicks: true,
      });
      h.wear('warm');
      const [at, out] = touch(f, [0, 0.432, 0.354], [s, 0.1, 0.06]);
      mildEye(h, {
        at: add(at, out, -0.0022),
        out: norm([s, 0.2, 0.3]),
        r: young ? 0.0135 : 0.0118,
        iris: 0x241714,
        low: 0x6f4427,
        lid: young ? 0.25 : 0.42,
        lidPaint: tone(br.pied ? br.face : 0x7a5138, 0x2a1a18, 0.38),
        lashes: 5,
        slant: 0.28,
      });
      // Nostrils, wide and wet, and the line of the lip.
      const [my, mz] = young ? [0.371, 0.444] : [0.36, 0.466];
      const [np, nn] = touch(f, [0, my, mz], [s * 0.62, 0.14, 0.86], 0.0004);
      h.spot(np, nn, 0.0064, 0.0004, 8, tone(br.nose, 0x3a1f22, 0.75), 1.5, s * 0.5);
      const lip = [0.05, 0.3, 0.55, 0.8, 1].map((t) =>
        touch(f, [0, my - 0.008 + 0.006 * t, mz - 0.035 * t], [s * (0.12 + t), -0.62 + 0.26 * t, 0.9 - 0.95 * t], 0.0012),
      );
      brushLine(h, lip, (t) => 0.0026 * (1 - 0.5 * t), 0x5e3434);
    }
    if (young) continue;
    // Short horns: out, up and a little forward, dark at the tips.
    h.wear('warm');
    const pts: V3[] = [
      [s * 0.034, 0.458, 0.312],
      [s * 0.064, 0.471, 0.312],
      [s * 0.084, 0.492, 0.32],
      [s * 0.082, 0.52, 0.335],
    ];
    const horn: Paint = (p) =>
      tone(tone(0xe9dfc8, 0xb9a88e, step(0.055, 0.035, Math.abs(p[0]))), 0x54463d, step(0.492, 0.516, p[1]));
    if (near) curved(h, pts, [0.0128, 0.011, 0.0082, 0.0008], 7, 3, horn);
    else h.bar([pts[0]!, pts[2]!, pts[3]!], [0.013, 0.009, 0], 3, horn);
  }
  if (!near) return;
  // The hair of the poll, fallen forward between the horns.
  h.wear('fur');
  const hair = br.pied ? br.blaze : tone(br.patch, br.face, 0.4);
  for (const [x, z, dx, len, w] of [
    [-0.022, 0.312, -0.007, 0.03, 0.011],
    [0.02, 0.31, 0.008, 0.032, 0.011],
    [-0.009, 0.316, -0.003, 0.042, 0.012],
    [0.009, 0.317, 0.005, 0.038, 0.012],
    [0, 0.308, 0.001, 0.034, 0.013],
  ] as const)
    h.lock({
      from: [x, 0.481 - Math.abs(x) * 0.25, z],
      to: [x + dx, 0.4745 - len * 0.42, z + len],
      out: [0, 0.85, 0.5],
      w,
      belly: 0.008,
      root: 0.8,
      paint: tone(hair, br.under, 0.1),
      tip: tone(hair, br.under, 0.5),
      round: 0.6,
    });
}

/** The neck with its strap and bell. */
function paintNeck(h: Hide, br: Breed, near: boolean, young: boolean, { neckField: f, neck: skin, headThere }: Forms): void {
  const own = br.pied ? br.patch : br.face;
  const paint: Paint = (_p, n) => tone(own, br.pied ? 0x5a3440 : br.under, (br.pied ? 0.3 : 0.6) * step(0, -0.9, n[1]));
  h.wear('hair');
  lay(h, skin, paint, undefined, (p) => headThere(p[0], p[1], p[2]) < -0.006);
  if (!near || young) return;
  h.wear('warm');
  const strap = 0x7b4a2d;
  const round = (y: number, z: number, lift: number): (readonly [V3, V3])[] =>
    Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * PI * 2;
      return touch(f, [0, y, z], [Math.sin(a), Math.cos(a) * 0.94, -Math.cos(a) * 0.34], lift);
    });
  const [a, b, c] = [round(0.4085, 0.238, 0.0014), round(0.411, 0.2455, 0.0046), round(0.4135, 0.253, 0.0014)];
  for (const [p, q] of [
    [a, b],
    [b, c],
  ] as const)
    for (let i = 0; i < 20; i++) {
      h.tri3(p[i]![0], p[i]![1], p[i + 1]![0], p[i + 1]![1], q[i + 1]![0], q[i + 1]![1], strap);
      h.tri3(p[i]![0], p[i]![1], q[i + 1]![0], q[i + 1]![1], q[i]![0], q[i]![1], strap);
    }
  const [low] = touch(f, [0, 0.411, 0.2455], [0, -0.94, 0.34]);
  const at: V3 = [0, low[1] - 0.02, low[2] + 0.006];
  const bell = (y: number, r: number): { p: V3; rx: number; ry: number } => ({
    p: [at[0], at[1] + y, at[2] + y * -0.3],
    rx: r,
    ry: r * 0.86,
  });
  h.skin({
    rings: [bell(0.019, 0), bell(0.017, 0.009), bell(0.008, 0.0138), bell(-0.012, 0.017), bell(-0.0185, 0.0205), bell(-0.0145, 0.012)],
    seg: 10,
    up: [0, 0, 1],
    paint: (p) => tone(0xe6b651, 0x8f5f28, 0.8 * step(at[1] + 0.012, at[1] - 0.02, p[1])),
  });
  h.ball([0, at[1] - 0.019, at[2] + 0.005], [0.0055, 0.006, 0.0055], 6, 3, 0x5d4024);
}

/** The tail: a rope from between the pins to a switch at the hocks, straight as it hangs (`tailWhip` bends it). */
function tailOf(h: Hide, br: Breed, near: boolean, { root, length, thick }: Build['tail']): void {
  const at = (down: number, back = 0.024): V3 => [0, root[1] - down * length, root[2] - back * thick];
  const ring = (down: number, r: number, back?: number): { p: V3; rx: number; ry: number } => ({
    p: at(down, back),
    rx: r * thick,
    ry: r * thick,
  });
  h.wear('hide');
  h.skin({
    rings: near
      ? [
          ring(-0.01, 0.0165, -0.01),
          ring(0.01, 0.0155, 0.01),
          ring(0.06, 0.0132, 0.02),
          ring(0.16, 0.0105),
          ring(0.3, 0.0085),
          ring(0.46, 0.0072),
          ring(0.62, 0.0066),
          ring(0.74, 0.006),
        ]
      : [ring(-0.01, 0.016, -0.006), ring(0.08, 0.013, 0.022), ring(0.4, 0.0085), ring(0.74, 0.008)],
    seg: near ? 7 : 4,
    paint: (p) =>
      tone(br.pied ? tone(br.base, br.under, 0.25) : br.base, br.switch, 0.7 * step(at(0.5)[1], at(0.74)[1], p[1])),
  });
  h.wear('fur');
  h.skin({
    rings: near
      ? [ring(0.66, 0.005), ring(0.73, 0.0125), ring(0.82, 0.0165), ring(0.92, 0.0125), ring(0.99, 0)]
      : [ring(0.67, 0.006), ring(0.82, 0.0175), ring(1, 0)],
    seg: near ? 7 : 4,
    paint: (p) => tone(br.switch, br.under, 0.55 * step(at(0.74)[1], at(0.99)[1], p[1])),
  });
  if (!near) return;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3;
    const d: V3 = [Math.sin(a), 0, Math.cos(a)];
    h.lock({
      from: add(at(0.725 + 0.017 * (i % 3)), d, 0.0085 * thick),
      to: add(at(1 - (i % 3) * 0.03), d, 0.011 * thick),
      out: d,
      w: 0.0098 * thick,
      belly: 0.0075 * thick,
      root: 0.4,
      paint: tone(br.switch, br.under, 0.12 * (i % 3)),
      tip: tone(br.switch, br.under, 0.6),
      round: 0.7,
    });
  }
}

/** The udder, pink, forward of the thighs, and its teats up close. */
function udder(h: Hide, br: Breed, near: boolean, { light, bodyField }: Forms): void {
  h.wear('warm');
  const skin = tone(br.nose, 0xf0c0b0, br.pied ? 0.55 : 0.9);
  const bag = form([
    both(egg([0.026, 0.234, -0.158], [0.032, 0.034, 0.058], 0)),
    egg([0, 0.246, -0.168], [0.05, 0.032, 0.07], 0.03),
  ]);
  const path = (near ? [-0.2, -0.175, -0.15, -0.125] : [-0.19, -0.135]).map((z): V3 => [0, 0.24, z]);
  const ends = near ? [0.6, PI / 2] : [PI / 2];
  lay(
    h,
    cast(bag, spine(path, ends, ends), {
      seg: near ? 14 : 6,
      light: (x, y, z) => Math.min(bag(x, y, z), light(x, y, z)),
      shade: 0.8,
    }),
    (_p, n) => tone(skin, 0xb97a72, 0.5 * step(-0.1, -1, n[1])),
    undefined,
    (p) => bodyField(p[0], p[1], p[2]) < -0.004,
  );
  if (!near) return;
  for (const [x, z] of [
    [0.026, -0.13],
    [-0.026, -0.13],
    [0.024, -0.182],
    [-0.024, -0.182],
  ] as const)
    h.bar(
      [
        [x, 0.21, z],
        [x * 1.04, 0.19, z],
        [x * 1.08, 0.178, z],
      ],
      [0.0078, 0.0062, 0.0034],
      6,
      0xd9948a,
    );
}

/** A cow of a breed at a make, or her calf. */
export function cowArt(breed: number, level: AnimalLevel, young = false): AnimalArt {
  const br = BREEDS[breed % BREEDS.length]!;
  const near = level === 'near';
  const b = young ? CALF : COW;
  const f = formsOf(b, near);
  const tall = young ? 0.31 : 0.5;
  const [body, head, tail] = [new Hide(tall), new Hide(tall), new Hide(tall)];
  const s = young ? 0.62 : 1;
  const coat: Paint = (p, n) => {
    const low = 0.8 * step(0.1, -0.85, n[1]);
    if (br.pied) return tone(br.base, br.under, low);
    // The fawn: smoky at the shoulder and the hips, cream beneath.
    const [y, z] = [p[1] / s, p[2] / s];
    const ends = 0.5 * bump(z, 0.21, 0.13) + 0.42 * bump(z, -0.31, 0.12) + 0.2 * step(0.44, 0.48, y);
    return tone(tone(br.base, br.patch, ends * (young ? 0.5 : 1)), br.under, low);
  };
  body.wear('hair', br.pied);
  // (What lies deep in the neck's root is never seen, wherever the neck goes.)
  const { neckField } = f;
  lay(body, f.trunk, coat, undefined, (p) => p[2] > b.neck[2] - 0.03 && neckField(p[0], p[1], p[2]) < -0.02 * s);
  if (!young) udder(body, br, near, f);
  paintNeck(head, br, near, young, f);
  head.within(b.headSet.k, b.headSet.from, b.headSet.to, () => paintFace(head, br, near, young, f.headField, f.head));
  tailOf(tail, br, near, b.tail);
  const limbs = formedLimbs(level, b.legs, {
    measures: b.measures,
    thigh: b.thigh,
    shoulder: b.shoulder,
    hip: b.hip,
    blade: b.blade,
    light: f.light,
    upper: (p, n) => tone(coat(p, n), br.leg, step(0.27 * s, 0.19 * s, p[1])),
    lower:
      br.leg === br.shin
        ? br.leg
        : (p) => tone(br.leg, br.shin, 0.12 + 0.8 * step(-b.measures.knee * 0.6, -b.measures.knee * 2.6, p[1])),
    hoofPaint: br.hoof,
    pied: br.pied,
  });
  const run = neckRun(b.run.length, b.run.way);
  const { k, from, to } = b.headSet;
  const lip: V3 = young ? [0, 0.352, 0.458] : [0, 0.338, 0.482];
  const muzzle: V3 = [0, (lip[1] - from[1]) * k + to[1], (lip[2] - from[2]) * k + to[2]];
  return {
    body: body.build(),
    head: head.build(),
    leg: limbs.whole,
    hips: b.legs.map((l) => [...l.pivot] as V3),
    neck: b.neck,
    stride: b.stride,
    pace: b.pace,
    shadow: b.shadow,
    quad: { legs: b.legs, limbs },
    tail: tail.build(),
    tailRoot: b.tail.root,
    tailWhip: { length: b.tail.length, way: -PI / 2 },
    poll: { at: [0, 0], way: 0, band: 0, run },
    ...grazePose(b.neck, run, muzzle, -0.34),
  };
}
