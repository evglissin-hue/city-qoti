// P6G: the parts are smooth skins from the rigged builder (lofts along a spine, lathes for the legs),
// at two makes from the same forms: `far`, and `near` at twice the rings and slices with a face (eyes
// with a catchlight, nostrils, the inside of an ear), so coming close changes the make, not the animal.
// C4E: sheep, cows and ponies, as parts the renderer animates with instance matrices: a body, a
// head that swings about the neck (grazing, looking up), and one leg geometry used four times, each
// swinging about its hip. Facing +z, standing on y 0, in tile units: a sheep is about 0.4 long, a cow
// 0.7, a pony 0.6. Three coats each. The `sheep`, `cow` and `pony` kits assemble them standing still
// for the gallery and picker portraits.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Uint8BufferAttribute } from 'three';
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { PAINT, RigBuilder, type Channel, type LatheRow } from '../rig';
import { quadLeg, type QuadLegs } from '../quadGait';
import { quadLimbs, type QuadLimbs } from './limbs';
import type { AnimalKind, Kit } from './types';

export interface AnimalArt {
  body: BufferGeometry;
  head: BufferGeometry;
  leg: BufferGeometry;
  /** Hip (or shoulder) pivots, front left, front right, back left, back right. */
  hips: V3[];
  /** The neck pivot the head swings about. */
  neck: V3;
  /** Ground covered by one full walk cycle, in tiles. */
  stride: number;
  /** Walking pace in tiles per second. */
  pace: number;
  /** Radius for a soft ground shadow. */
  shadow: number;
  /** P11H: the jointed legs (kits/limbs.ts) on their bones (quadGait.ts), where the animal has them. */
  quad?: { legs: QuadLegs; limbs: QuadLimbs };
}

/** P6G: an animal's two makes: `far` as the camera's opening view sees it, `near` the same forms finer, with a face. */
export type AnimalLevel = 'far' | 'near';

export interface Tints {
  fur: number;
  light: number;
}

export const FUR: Channel = { hex: 0xffffff, paint: PAINT.fur };
export const LIGHT: Channel = { hex: 0xffffff, paint: PAINT.furLight };
export const hexOf = (hex: number): Channel => ({ hex });
const EYE = 0x1e1815;
const GLINT = 0xfbf8f0;
export const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const unit = (v: V3): V3 => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * P6G: one part of an animal from the rigged builder's smooth skins, its coat baked into the vertex
 * colors for the plain kit material. The near make has twice the rings and slices of the builder's
 * own; the far one four fifths of its slices and none of the small things.
 */
export function part(
  level: AnimalLevel,
  tints: Tints,
  make: (b: RigBuilder, near: boolean) => void,
): BufferGeometry {
  const b = new RigBuilder();
  if (level === 'near') b.fine = 2;
  else b.segScale = 0.8;
  make(b, level === 'near');
  return b.build(0.3, { cloth: 0xffffff, fur: tints.fur, furLight: tints.light });
}

/** A leg from the pivot at y 0 down to -len: a soft taper with a knee's hint, and a hoof or paw. */
export function legPart(
  level: AnimalLevel,
  tints: Tints,
  len: number,
  r: number,
  foot: number,
  paw = false,
): BufferGeometry {
  return part(level, tints, (b, near) => {
    // A round haunch up inside the body (so no open top shows as it swings), a slim shank, and a
    // hoof (or a soft paw) a touch wider than it. The far make keeps the haunch, the shank and the foot.
    const profile: [number, number][] = !near
      ? [
          [0.3, 0],
          [0, 1.3],
          [-0.55, 0.86],
          [-0.84, paw ? 0.84 : 0.8],
          [-1, 0.92],
        ]
      : paw
        ? [
            [0.34, 0],
            [0.2, 1.05],
            [0, 1.3],
            [-0.3, 1.06],
            [-0.6, 0.84],
            [-0.84, 0.8],
            [-0.93, 0.98],
            [-1, 0.86],
          ]
        : [
            [0.3, 0],
            [0.18, 1.05],
            [0, 1.3],
            [-0.28, 1.1],
            [-0.52, 0.88],
            [-0.78, 0.76],
            [-0.85, 0.86],
            [-1, 0.92],
          ];
    const rows: LatheRow[] = profile.map(([y, k]) => ({ y: y * len, rx: r * k, rz: r * k }));
    rows.push({ y: -len, rx: 0, rz: 0 });
    const footFrom = near ? 6 : 3;
    // Four to an animal: the near leg takes its roundness from more slices, not the doubled make.
    b.fine = 1;
    b.lathe({ rows, seg: near ? 10 : 6, face: (i) => (i >= footFrom ? hexOf(foot) : undefined) });
  });
}

/** An eye: up close a dark bead with a catchlight (on a paler ring where the face is dark); far off a dot. */
export function eye(b: RigBuilder, near: boolean, c: V3, normal: V3, r: number, ring?: number): void {
  const n = unit(normal);
  if (!near) {
    b.nub(c, [r, r, r], hexOf(ring ?? EYE));
    return;
  }
  const u = unit([n[2], 0, -n[0]]);
  if (ring !== undefined) b.dome(c, n, u, r * 1.45, r * 1.45, r * 0.35, 10, 2, hexOf(ring));
  b.dome(c, n, u, r, r * 1.08, r * 0.55, 10, 3, hexOf(EYE));
  const up: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const hi: V3 = [
    c[0] + (u[0] * 0.3 + up[0] * 0.4) * r + n[0] * r * 0.47,
    c[1] + (u[1] * 0.3 + up[1] * 0.4) * r + n[1] * r * 0.47,
    c[2] + (u[2] * 0.3 + up[2] * 0.4) * r + n[2] * r * 0.47,
  ];
  b.dome(hi, n, u, r * 0.34, r * 0.34, r * 0.1, 6, 1, hexOf(GLINT));
}

/** A leaf of an ear out to the side: from its root to its tip, flat, a pink inside up close. */
export function leafEar(
  b: RigBuilder,
  near: boolean,
  root: V3,
  mid: V3,
  tip: V3,
  w: number,
  t: number,
  ch: Channel,
  inner?: number,
): void {
  b.loft({
    rings: [
      { p: root, rx: w * 0.55, ry: t },
      { p: mid, rx: w, ry: t },
      { p: tip, rx: 0, ry: 0 },
    ],
    seg: 6,
    side: [0, 0, 1],
    face: () => ch,
  });
  if (near && inner !== undefined) {
    const f = (a: V3, k: number): V3 => [a[0], a[1] - t * 0.2, a[2] + w * k];
    b.loft({
      rings: [
        { p: f(root, 0.25), rx: w * 0.3, ry: t * 0.9 },
        { p: f(mid, 0.3), rx: w * 0.62, ry: t * 0.9 },
        {
          p: [tip[0] * 0.9 + mid[0] * 0.1, tip[1] * 0.9 + mid[1] * 0.1 - t * 0.2, tip[2] + w * 0.2],
          rx: 0,
          ry: 0,
        },
      ],
      seg: 6,
      side: [0, 0, 1],
      face: () => hexOf(inner),
    });
  }
}

const SHEEP_COATS: [wool: number, face: number][] = [
  [0xf1ebdc, 0x3b3229],
  [0xe6dccb, 0x2e2722],
  [0x6b5e50, 0x2a2420],
];
const COW_COATS: [base: number, patch: number, nose: number][] = [
  [0xf3ecdc, 0x8a4f2e, 0xdcb4a8],
  [0xf3ecdc, 0x2e2a28, 0xd6b2a8],
  [0xc28a54, 0xa06a3c, 0xe2c8b4],
];
const PONY_COATS: [coat: number, mane: number][] = [
  [0x8a5a3a, 0x3b2a20],
  [0xd9c8a8, 0x8a7a64],
  [0x5a4636, 0x2a2420],
];

/** A fleece's lumps at a place on the barrel: along it (0 to 1) and round it, -1 to 1. */
function fleece(u: number, a: number): number {
  // A few broad soft lumps, as felted wool: three or so along the back and round each side.
  return (
    0.7 * Math.cos(u * 10.5 + 0.6) * Math.cos(a * 3 + 0.4) + 0.3 * Math.cos(u * 6 + 2) * Math.cos(a * 2 + 1.3)
  );
}

function sheep(variant: number, level: AnimalLevel): AnimalArt {
  const [wool, face] = SHEEP_COATS[variant % SHEEP_COATS.length]!;
  // The dark face and legs are the coat; the wool is its light.
  const tints: Tints = { fur: face, light: wool };
  const body = part(level, tints, (b, near) => {
    // The barrel in curly fleece: soft lumps all over, a shade deeper in the folds between them.
    const lumps = near ? 0.1 : 0.085;
    b.loft({
      rings: [
        { p: [0, 0.205, -0.2], rx: 0, ry: 0 },
        { p: [0, 0.205, -0.172], rx: 0.085, ry: 0.078 },
        { p: [0, 0.207, -0.1], rx: 0.135, ry: 0.116 },
        { p: [0, 0.202, 0.0], rx: 0.146, ry: 0.122 },
        { p: [0, 0.207, 0.09], rx: 0.136, ry: 0.116 },
        { p: [0, 0.216, 0.158], rx: 0.096, ry: 0.092 },
        { p: [0, 0.222, 0.192], rx: 0, ry: 0 },
      ],
      seg: 10,
      radial: (u, a) => 1 + lumps * fleece(u, a),
      tint: (_n, p) => {
        const u = (p[2] + 0.2) / 0.392;
        const a = Math.atan2(p[0], p[1] - 0.205);
        return { t: 1, shade: 0.9 + 0.1 * ss(-0.6, 0.5, fleece(u, a)) };
      },
    });
    // A dab of a tail.
    b.ellipsoid([0, 0.2, -0.2], [0.03, 0.04, 0.032], 6, 3, () => LIGHT);
  });
  const head = part(level, tints, (b, near) => {
    // The dark face: a soft wedge from the wool to a rounded muzzle, a little paler at its end.
    b.loft({
      rings: [
        { p: [0, 0.238, 0.14], rx: 0.046, ry: 0.052 },
        { p: [0, 0.238, 0.205], rx: 0.052, ry: 0.058 },
        { p: [0, 0.228, 0.258], rx: 0.043, ry: 0.047 },
        { p: [0, 0.217, 0.296], rx: 0.033, ry: 0.035 },
        { p: [0, 0.212, 0.316], rx: 0, ry: 0 },
      ],
      seg: 8,
      tint: (_n, p) => ({ t: 0.16 * ss(0.27, 0.315, p[2]) }),
    });
    // A cap of wool between the ears.
    b.ellipsoid([0, 0.279, 0.196], [0.056, 0.036, 0.056], 8, 3, () => LIGHT);
    for (const s of [-1, 1]) {
      leafEar(
        b,
        near,
        [s * 0.04, 0.256, 0.2],
        [s * 0.078, 0.25, 0.196],
        [s * 0.108, 0.238, 0.192],
        0.02,
        0.008,
        FUR,
        0x8a6a62,
      );
      eye(b, near, [s * 0.0405, 0.247, 0.245], [s * 0.82, 0.25, 0.5], 0.0078, 0x8a7a66);
      if (near)
        b.dome(
          [s * 0.011, 0.221, 0.309],
          unit([s * 0.3, 0.2, 1]),
          [1, 0, 0],
          0.0042,
          0.0028,
          0.0012,
          6,
          1,
          hexOf(0x1c1613),
        );
    }
  });
  // P11H: fine legs under the fleece, the forelegs nearly straight, the hind in a shallow Z.
  const fore = { upper: 0.058, lower: 0.06, bend: 1 as const, rest: [0.2, -0.1] as [number, number] };
  const hind = { upper: 0.062, lower: 0.058, bend: -1 as const, rest: [-0.32, 0.2] as [number, number] };
  const legs: QuadLegs = [
    quadLeg({ x: 0.056, z: 0.1, ...fore }),
    quadLeg({ x: -0.056, z: 0.1, ...fore }),
    quadLeg({ x: 0.056, z: -0.1, ...hind }),
    quadLeg({ x: -0.056, z: -0.1, ...hind }),
  ];
  const hoof = 0x1e1a17;
  const limbs = quadLimbs(
    level,
    tints,
    legs,
    { top: 0.017, joint: 0.0112, shank: 0.0074, foot: 'cloven', footColor: hoof, footR: 0.0106, light: 0.42 },
    {
      top: 0.022,
      depth: 1.35,
      joint: 0.012,
      shank: 0.0074,
      foot: 'cloven',
      footColor: hoof,
      footR: 0.0106,
      light: 0.5,
    },
  );
  return {
    body,
    head,
    quad: { legs, limbs },
    leg: legPart(level, tints, 0.1, 0.019, 0x1e1a17),
    hips: [
      [0.06, 0.1, 0.1],
      [-0.06, 0.1, 0.1],
      [0.06, 0.1, -0.1],
      [-0.06, 0.1, -0.1],
    ],
    neck: [0, 0.22, 0.16],
    stride: 0.22,
    pace: 0.2,
    shadow: 0.22,
  };
}

function cow(variant: number, level: AnimalLevel): AnimalArt {
  const [base, patch, nose] = COW_COATS[variant % COW_COATS.length]!;
  const tints: Tints = { fur: base, light: patch };
  const rnd = seeded(variant * 43 + 11);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  // Patches: a few soft-edged islands over the back and flanks, their own on each cow.
  const patches = (p: V3): number => {
    const f =
      Math.sin(p[2] * 13 + ph[0]!) +
      Math.sin(p[1] * 21 + p[0] * 8 + ph[1]!) +
      Math.sin((p[2] - p[0]) * 9 + ph[2]!) * 0.8 +
      Math.sin(p[0] * 15 + ph[3]!) * 0.5;
    return ss(0.55, 0.85, f);
  };
  const HORN = 0xe8dcc0;
  const body = part(level, tints, (b, near) => {
    b.loft({
      rings: [
        { p: [0, 0.335, -0.295], rx: 0, ry: 0 },
        { p: [0, 0.337, -0.265], rx: 0.09, ry: 0.098 },
        { p: [0, 0.332, -0.17], rx: 0.146, ry: 0.132 },
        { p: [0, 0.318, -0.03], rx: 0.157, ry: 0.138 },
        { p: [0, 0.326, 0.1], rx: 0.15, ry: 0.132 },
        { p: [0, 0.336, 0.2], rx: 0.13, ry: 0.126 },
        { p: [0, 0.346, 0.268], rx: 0.086, ry: 0.1 },
        { p: [0, 0.352, 0.3], rx: 0, ry: 0 },
      ],
      seg: 10,
      // A level back and a round belly.
      radial: (_u, a) => 1 - 0.05 * Math.max(0, Math.cos(a)) ** 2,
      tint: (_n, p) => ({ t: patches(p) }),
    });
    b.ellipsoid([0, 0.2, -0.1], [0.052, 0.04, 0.056], 7, 3, () => hexOf(nose));
    // The tail, hanging to a switch.
    b.tube(
      [
        [0, 0.41, -0.275],
        [0, 0.36, -0.315],
        [0, 0.27, -0.312],
        [0, 0.19, -0.305],
      ],
      [0.013, 0.011, 0.0085, 0.008],
      5,
      FUR,
    );
    b.loft({
      rings: [
        { p: [0, 0.2, -0.305], rx: 0.009, ry: 0.009 },
        { p: [0, 0.165, -0.303], rx: 0.02, ry: 0.02 },
        { p: [0, 0.125, -0.3], rx: 0.016, ry: 0.016 },
        { p: [0, 0.098, -0.298], rx: 0, ry: 0 },
      ],
      seg: 6,
      radial: near ? (u, a) => 1 + 0.12 * Math.cos(a * 3) * u : undefined,
      face: () => LIGHT,
    });
  });
  const head = part(level, tints, (b, near) => {
    // The neck, forward from the shoulders.
    b.loft({
      rings: [
        { p: [0, 0.352, 0.2], rx: 0.08, ry: 0.098 },
        { p: [0, 0.37, 0.265], rx: 0.07, ry: 0.084 },
        { p: [0, 0.385, 0.325], rx: 0.062, ry: 0.07 },
      ],
      seg: 9,
      tint: (_n, p) => ({ t: patches(p) }),
    });
    // The long face, a patch over one eye, down to a broad pink muzzle.
    b.loft({
      rings: [
        { p: [0, 0.4, 0.268], rx: 0, ry: 0 },
        { p: [0, 0.4, 0.292], rx: 0.062, ry: 0.066 },
        { p: [0, 0.392, 0.34], rx: 0.07, ry: 0.073 },
        { p: [0, 0.37, 0.39], rx: 0.058, ry: 0.058 },
        { p: [0, 0.352, 0.425], rx: 0.05, ry: 0.043 },
        { p: [0, 0.343, 0.45], rx: 0.047, ry: 0.039 },
        { p: [0, 0.336, 0.474], rx: 0, ry: 0 },
      ],
      seg: 10,
      face: (i) => (i >= 4 ? hexOf(nose) : undefined),
      tint: (_n, p) => ({
        t: variant === 2 ? 0 : ss(0.0, 0.03, p[0]) * ss(0.36, 0.38, p[1]) * ss(0.4, 0.37, p[2]),
      }),
    });
    // A tuft on the poll between the horns.
    b.ellipsoid([0, 0.452, 0.315], [0.042, 0.024, 0.036], 7, 2, () => LIGHT);
    for (const s of [-1, 1]) {
      leafEar(
        b,
        near,
        [s * 0.052, 0.428, 0.31],
        [s * 0.1, 0.424, 0.304],
        [s * 0.14, 0.408, 0.298],
        0.026,
        0.011,
        FUR,
        0xd9a59c,
      );
      b.tube(
        [
          [s * 0.036, 0.445, 0.322],
          [s * 0.066, 0.468, 0.327],
          [s * 0.076, 0.502, 0.331],
        ],
        [0.0125, 0.0095, 0],
        5,
        hexOf(HORN),
      );
      eye(b, near, [s * 0.0605, 0.409, 0.366], [s * 0.86, 0.25, 0.44], 0.0095);
      if (near) {
        // A lash line over the eye and a nostril.
        b.dome(
          [s * 0.018, 0.351, 0.4635],
          unit([s * 0.35, 0.3, 1]),
          [1, 0, 0],
          0.0075,
          0.0052,
          0.0016,
          7,
          1,
          hexOf(0x9a6a64),
        );
      }
    }
  });
  return {
    body,
    head,
    leg: legPart(level, tints, 0.2, 0.028, 0x3b3229),
    hips: [
      [0.085, 0.2, 0.17],
      [-0.085, 0.2, 0.17],
      [0.085, 0.2, -0.18],
      [-0.085, 0.2, -0.18],
    ],
    neck: [0, 0.37, 0.24],
    stride: 0.32,
    pace: 0.16,
    shadow: 0.34,
  };
}

function pony(variant: number, level: AnimalLevel): AnimalArt {
  const [coat, mane] = PONY_COATS[variant % PONY_COATS.length]!;
  // The coat with a white blaze as its light.
  const tints: Tints = { fur: coat, light: 0xf7f4ec };
  const MANE = hexOf(mane);
  const body = part(level, tints, (b, near) => {
    b.loft({
      rings: [
        { p: [0, 0.335, -0.245], rx: 0, ry: 0 },
        { p: [0, 0.338, -0.218], rx: 0.074, ry: 0.084 },
        { p: [0, 0.328, -0.13], rx: 0.106, ry: 0.106 },
        { p: [0, 0.312, 0.0], rx: 0.106, ry: 0.1 },
        { p: [0, 0.318, 0.12], rx: 0.1, ry: 0.1 },
        { p: [0, 0.332, 0.2], rx: 0.084, ry: 0.094 },
        { p: [0, 0.342, 0.25], rx: 0, ry: 0 },
      ],
      seg: 10,
      radial: (_u, a) => 1 - 0.04 * Math.max(0, Math.cos(a)) ** 2,
    });
    // The harness collar round the base of the neck, leaning forward with it; brass hames on top.
    const at = (a: number): V3 => [
      Math.cos(a) * 0.076,
      0.43 + Math.sin(a) * 0.088,
      0.25 - Math.sin(a) * 0.04,
    ];
    const lean = unit([0, 0.04, 0.088]);
    const [n, sides, thick] = [near ? 20 : 10, near ? 8 : 5, 0.0125];
    const round = new Map<string, V3>();
    const on = (i: number, j: number): V3 => {
      const c = at((i / n) * Math.PI * 2);
      const out = unit([c[0], c[1] - 0.43 - (c[2] - 0.25) * 0, c[2] - 0.25]);
      const t = (j / sides) * Math.PI * 2;
      const d: V3 = [
        out[0] * Math.cos(t) + lean[0] * Math.sin(t),
        out[1] * Math.cos(t) + lean[1] * Math.sin(t),
        out[2] * Math.cos(t) + lean[2] * Math.sin(t),
      ];
      const p: V3 = [c[0] + d[0] * thick, c[1] + d[1] * thick, c[2] + d[2] * thick * 1.5];
      round.set(p.map((v) => v.toFixed(5)).join(','), d);
      return p;
    };
    b.shadeAs((p) => round.get(p.map((v) => v.toFixed(5)).join(',')) ?? null);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < sides; j++) {
        const [p0, p1, p2, p3] = [on(i, j), on(i + 1, j), on(i + 1, j + 1), on(i, j + 1)];
        b.quad(p0, p1, p2, p3, { hex: 0x6b4a30 }, round.get(p0.map((v) => v.toFixed(5)).join(',')));
      }
    b.shadeAs(null);
    b.ellipsoid([0, 0.524, 0.21], [0.014, 0.018, 0.014], 5, 2, () => hexOf(0xd6a73e));
    // A saddle pad over the back.
    b.loft({
      rings: [-0.07, -0.035, 0, 0.035, 0.07].map((z) => ({
        p: [0, 0.316, z] as V3,
        rx: 0.112 - Math.abs(z) * 0.06,
        ry: 0.106 - Math.abs(z) * 0.06,
      })),
      seg: 10,
      face: (_i, _j, ang) => (ang < 1.15 || ang > Math.PI * 2 - 1.15 ? hexOf(0xa8473b) : null),
    });
    // A full tail from the dock.
    b.loft({
      rings: [
        { p: [0, 0.372, -0.225], rx: 0.016, ry: 0.016 },
        { p: [0, 0.35, -0.275], rx: 0.032, ry: 0.03 },
        { p: [0, 0.25, -0.3], rx: 0.04, ry: 0.032 },
        { p: [0, 0.15, -0.292], rx: 0.03, ry: 0.026 },
        { p: [0, 0.09, -0.28], rx: 0, ry: 0 },
      ],
      seg: 7,
      radial: near ? (u, a) => 1 + 0.1 * Math.cos(a * 4) * u : undefined,
      face: () => MANE,
    });
  });
  const head = part(level, tints, (b, near) => {
    // The neck, rising forward in an arch.
    b.loft({
      rings: [
        { p: [0, 0.345, 0.185], rx: 0.07, ry: 0.098 },
        { p: [0, 0.425, 0.24], rx: 0.057, ry: 0.082 },
        { p: [0, 0.505, 0.292], rx: 0.049, ry: 0.066 },
        { p: [0, 0.548, 0.322], rx: 0.04, ry: 0.05 },
      ],
      seg: 9,
    });
    // The head, angled down to a soft dark muzzle, a white blaze down the face.
    b.loft({
      rings: [
        { p: [0, 0.566, 0.292], rx: 0, ry: 0 },
        { p: [0, 0.556, 0.312], rx: 0.045, ry: 0.048 },
        { p: [0, 0.535, 0.356], rx: 0.05, ry: 0.055 },
        { p: [0, 0.505, 0.416], rx: 0.042, ry: 0.047 },
        { p: [0, 0.478, 0.466], rx: 0.038, ry: 0.04 },
        { p: [0, 0.462, 0.498], rx: 0, ry: 0 },
      ],
      seg: 10,
      tint: (n, p) => ({
        t: ss(0.016, 0.009, Math.abs(p[0])) * ss(0.2, 0.6, n[1] + n[2] * 0.6) * ss(0.49, 0.47, p[2]),
        shade: 1 - 0.3 * ss(0.445, 0.48, p[2]),
      }),
    });
    // The mane along the crest, and a forelock between the ears.
    b.loft({
      rings: [
        { p: [0, 0.41, 0.15], rx: 0, ry: 0 },
        { p: [0, 0.455, 0.178], rx: 0.02, ry: 0.03 },
        { p: [0, 0.53, 0.228], rx: 0.022, ry: 0.034 },
        { p: [0, 0.59, 0.278], rx: 0.02, ry: 0.03 },
        { p: [0, 0.607, 0.31], rx: 0, ry: 0 },
      ],
      seg: 6,
      radial: near ? (u, a) => 1 + 0.16 * Math.cos(u * 26) * Math.max(0, Math.cos(a)) : undefined,
      face: () => MANE,
    });
    b.tube(
      [
        [0, 0.598, 0.305],
        [0, 0.588, 0.345],
        [0, 0.556, 0.37],
      ],
      [0.019, 0.015, 0],
      5,
      MANE,
    );
    for (const s of [-1, 1]) {
      b.tube(
        [
          [s * 0.03, 0.572, 0.31],
          [s * 0.036, 0.605, 0.306],
          [s * 0.038, 0.636, 0.302],
        ],
        [0.016, 0.012, 0],
        5,
        FUR,
      );
      eye(b, near, [s * 0.0435, 0.537, 0.372], [s * 0.9, 0.25, 0.35], 0.0085);
      if (near)
        b.dome(
          [s * 0.02, 0.478, 0.487],
          unit([s * 0.6, 0.3, 0.75]),
          [0, 0, 1],
          0.0055,
          0.004,
          0.0012,
          6,
          1,
          hexOf(0x241c18),
        );
    }
  });
  return {
    body,
    head,
    leg: legPart(level, tints, 0.22, 0.023, 0x2a2420),
    hips: [
      [0.065, 0.22, 0.15],
      [-0.065, 0.22, 0.15],
      [0.065, 0.22, -0.16],
      [-0.065, 0.22, -0.16],
    ],
    neck: [0, 0.38, 0.22],
    stride: 0.42,
    pace: 0.6,
    shadow: 0.3,
  };
}

const cache = new Map<string, AnimalArt>();
const turn = new Matrix4();

/** The parts of an animal in one of its coats (variant 0 to 2) at a level (P6G), cached. */
export function animalArt(kind: AnimalKind, variant = 0, level: AnimalLevel = 'far'): AnimalArt {
  const v = variant % 3;
  const key = `${kind}:${v}:${level}`;
  let a = cache.get(key);
  if (!a) {
    a = kind === 'cow' ? cow(v, level) : kind === 'pony' ? pony(v, level) : sheep(v, level);
    cache.set(key, a);
  }
  return a;
}

/** Parts joined in one geometry with the kit attributes (the rig's own are left behind). */
function join(parts: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['glow', 1],
  ] as const) {
    const data: number[] = [];
    for (const p of parts) for (const v of p.getAttribute(name).array) data.push(v);
    g.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  const surface: number[] = [];
  for (const p of parts) for (const v of p.getAttribute('surface').array) surface.push(v);
  g.setAttribute('surface', new Uint8BufferAttribute(Uint8Array.from(surface), 1));
  return g;
}

/** All parts merged standing still, with the head pitched by `graze` radians (down when positive). */
export function standingAnimal(
  kind: AnimalKind,
  variant: number,
  graze = 0,
  level: AnimalLevel = 'far',
): BufferGeometry {
  const a = animalArt(kind, variant, level);
  const [nx, ny, nz] = a.neck;
  const parts: BufferGeometry[] = [a.body.clone()];
  turn
    .makeTranslation(nx, ny, nz)
    .multiply(new Matrix4().makeRotationX(graze))
    .multiply(new Matrix4().makeTranslation(-nx, -ny, -nz));
  parts.push(a.head.clone().applyMatrix4(turn));
  for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function animalKit(id: AnimalKind): Kit {
  return {
    id,
    kind: 'animal',
    // P6G: `lod: 'high'` gives the near make; portraits and far views the far one.
    build: (opts) =>
      standingAnimal(
        id,
        Math.floor(opts?.seed ?? 0),
        id === 'sheep' ? 0.5 : 0,
        opts?.lod === 'high' ? 'near' : 'far',
      ),
  };
}

export const cowKit = animalKit('cow');
export const ponyKit = animalKit('pony');
export const sheepKit = animalKit('sheep');

/**
 * C5E: a wolf from the forest's edge, merged in one geometry (the agents layer trots it with its
 * instance matrix). Storybook, not menacing: a soft grey coat with a pale chest, a rounded muzzle,
 * pointed ears and a full brush of a tail. Facing +z, about 0.5 long, standing on y 0.
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const coats: [coat: number, pale: number, dark: number][] = [
    [0x8a8580, 0xd8d0c2, 0x45403b],
    [0x9a8a78, 0xe0d4c0, 0x4f4337],
    [0x6f6d6c, 0xc8c4bc, 0x34312f],
  ];
  const [coat, pale, dark] = coats[variant % coats.length]!;
  const rnd = seeded(variant * 53 + 5);
  const s = new ShapeBuilder();
  // Body and chest.
  s.blob(0, 0.2, -0.02, 0.085, 0.085, 0.19, coat, 1, rnd, 0.06, vary(coat, rnd, 0.4));
  s.blob(0, 0.2, 0.12, 0.075, 0.08, 0.07, pale, 0);
  // Head and muzzle, a little raised.
  s.blob(0, 0.3, 0.2, 0.06, 0.055, 0.06, coat, 1);
  s.blob(0, 0.28, 0.27, 0.03, 0.026, 0.045, pale, 0);
  s.blob(0, 0.288, 0.312, 0.012, 0.01, 0.009, dark, 0);
  for (const sx of [-1, 1]) {
    // Ears: two small pyramids.
    const bx = sx * 0.032;
    s.tri([bx - 0.016, 0.335, 0.2], [bx + 0.016, 0.335, 0.2], [bx, 0.385, 0.19], coat, [0, 0.2, 1]);
    s.tri([bx + 0.016, 0.335, 0.2], [bx - 0.016, 0.335, 0.2], [bx, 0.385, 0.19], dark, [0, 0.2, -1]);
    // Eyes: small dark dots.
    s.blob(sx * 0.024, 0.31, 0.25, 0.007, 0.008, 0.005, dark, 0);
  }
  // Tail: a full brush held low.
  s.blob(0, 0.17, -0.25, 0.04, 0.04, 0.09, coat, 0, rnd, 0.1);
  s.blob(0, 0.14, -0.32, 0.03, 0.03, 0.04, pale, 0);
  // Legs.
  for (const [x, z] of [
    [0.045, 0.1],
    [-0.045, 0.1],
    [0.045, -0.12],
    [-0.045, -0.12],
  ] as const) {
    s.cylinder(x, z, 0.016, 0.02, 0, 0.17, coat, 5);
    s.cylinder(x, z, 0.018, 0.016, 0, 0.025, dark, 5);
  }
  return s.build(false);
}

/**
 * P5E: a dog's parts, as the farm animals' plus a tail that wags about its root. The pets layer
 * trots, sits, flops and sleeps it with instance matrices: the body (rump down when sitting), the
 * head about the neck, one leg four times about its hip, the tail about `tailRoot`.
 */
export interface DogArt extends AnimalArt {
  tail: BufferGeometry;
  /** Where the tail joins the body. */
  tailRoot: V3;
  /** Its breed (0 terrier, 1 collie, 2 spaniel, 3 hound). */
  breed: number;
}

interface Breed {
  /** Body length, leg length and the body's half height, tiles. */
  len: number;
  leg: number;
  girth: number;
  head: number;
  snout: number;
  ears: 'prick' | 'flop' | 'long';
  tail: 'brush' | 'thin' | 'stub';
  /** Two coats: [coat, light (chest, muzzle), dark (saddle, ears, nose)]. */
  coats: [number, number, number][];
}

/** P5E: four village breeds, two coats each (DOG_VARIANTS in all). */
const BREEDS: Breed[] = [
  // A wiry little terrier, tan with a grizzled saddle, or all gray.
  {
    len: 0.2,
    leg: 0.075,
    girth: 0.042,
    head: 0.042,
    snout: 0.032,
    ears: 'prick',
    tail: 'stub',
    coats: [
      [0xc49a64, 0xe8d6b4, 0x5a4a3c],
      [0x9a948c, 0xd6d0c6, 0x4a4642],
    ],
  },
  // A sheepdog, black and white or red and white, with a full brush of a tail.
  {
    len: 0.27,
    leg: 0.1,
    girth: 0.05,
    head: 0.046,
    snout: 0.04,
    ears: 'prick',
    tail: 'brush',
    coats: [
      [0x2e2a28, 0xf3ecdc, 0x1e1a18],
      [0x9a5a34, 0xf3ecdc, 0x5a3420],
    ],
  },
  // A spaniel, liver and white or golden, ears down.
  {
    len: 0.23,
    leg: 0.085,
    girth: 0.048,
    head: 0.046,
    snout: 0.034,
    ears: 'flop',
    tail: 'thin',
    coats: [
      [0x7a4a30, 0xf1e8d8, 0x5a3424],
      [0xd9a860, 0xf3e4c4, 0x9a6a3a],
    ],
  },
  // A long-eared hound, tan with a white chest, or tricolor.
  {
    len: 0.26,
    leg: 0.105,
    girth: 0.044,
    head: 0.044,
    snout: 0.045,
    ears: 'long',
    tail: 'thin',
    coats: [
      [0xc08a4e, 0xf3ecdc, 0x7a5030],
      [0xb07a46, 0xf3ecdc, 0x2e2a28],
    ],
  },
];

/** P5E: how many dog looks there are (breeds times coats). */
export const DOG_VARIANTS = BREEDS.length * 2;

function dog(variant: number, level: AnimalLevel): DogArt {
  const breedIndex = Math.floor(variant / 2) % BREEDS.length;
  const br = BREEDS[breedIndex]!;
  const [coat, light, dark] = br.coats[variant % 2]!;
  const tints: Tints = { fur: coat, light };
  const DARK = hexOf(dark);
  const { len, leg, girth: g, head: hr, snout } = br;
  const by = leg + g * 0.95;
  const saddle = breedIndex === 0 || breedIndex === 3;
  const collie = breedIndex === 1;
  const body = part(level, tints, (b) => {
    b.loft({
      rings: [
        { p: [0, by + g * 0.1, -len * 0.53], rx: 0, ry: 0 },
        { p: [0, by + g * 0.08, -len * 0.44], rx: g * 0.72, ry: g * 0.78 },
        { p: [0, by, -len * 0.22], rx: g * 0.92, ry: g * 0.92 },
        { p: [0, by + g * 0.1, 0], rx: g * 0.84, ry: g * 0.84 },
        { p: [0, by - g * 0.06, len * 0.27], rx: g * 0.96, ry: g * 1.08 },
        { p: [0, by + g * 0.04, len * 0.44], rx: g * 0.78, ry: g * 0.92 },
        { p: [0, by + g * 0.16, len * 0.55], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => {
        // A pale chest and belly; a sheepdog's white ruff; a terrier's or a hound's darker saddle.
        const chest = ss(len * 0.2, len * 0.42, p[2]) * ss(0.35, -0.3, n[1]);
        const belly = ss(-0.45, -0.85, n[1]);
        const ruff = collie ? ss(len * 0.26, len * 0.36, p[2]) : 0;
        const back = saddle
          ? ss(0.25, 0.7, n[1]) * ss(len * 0.34, len * 0.2, Math.abs(p[2] + len * 0.05))
          : 0;
        return { t: Math.max(chest, belly, ruff), shade: 1 - 0.42 * back };
      },
    });
  });
  const hy = by + g * 1.7;
  const hz = len * 0.5 + hr * 0.45;
  const head = part(level, tints, (b, near) => {
    // The neck, up from the shoulders.
    b.loft({
      rings: [
        { p: [0, by + g * 0.35, len * 0.36], rx: g * 0.7, ry: g * 0.8 },
        { p: [0, by + g * 1.0, len * 0.47], rx: g * 0.6, ry: g * 0.68 },
        { p: [0, hy - hr * 0.2, hz - hr * 0.2], rx: hr * 0.72, ry: hr * 0.7 },
      ],
      seg: 8,
      tint: (n) => ({ t: collie ? 1 : ss(0.3, 0.8, n[2]) * ss(0.4, -0.2, n[1]) }),
    });
    // The skull and the muzzle, pale to the nose.
    b.loft({
      rings: [
        { p: [0, hy, hz - hr * 1.02], rx: 0, ry: 0 },
        { p: [0, hy, hz - hr * 0.72], rx: hr * 0.74, ry: hr * 0.7 },
        { p: [0, hy + hr * 0.02, hz], rx: hr, ry: hr * 0.95 },
        { p: [0, hy - hr * 0.14, hz + hr * 0.7], rx: hr * 0.68, ry: hr * 0.66 },
        { p: [0, hy - hr * 0.3, hz + hr * 0.72 + snout * 0.55], rx: hr * 0.47, ry: hr * 0.42 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.7 + snout], rx: hr * 0.38, ry: hr * 0.34 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.82 + snout], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({
        t: Math.max(
          ss(hz + hr * 0.55, hz + hr * 0.85, p[2]),
          // A sheepdog's blaze up the brow.
          collie ? ss(hr * 0.3, hr * 0.12, Math.abs(p[0])) * ss(0.1, 0.6, n[1] + n[2]) : 0,
        ),
      }),
    });
    const nose: V3 = [0, hy - hr * 0.2, hz + hr * 0.74 + snout];
    b.ellipsoid(nose, [hr * 0.2, hr * 0.17, hr * 0.16], 6, 3, () => hexOf(0x231c18));
    if (near)
      b.dome(
        [nose[0] + hr * 0.03, nose[1] + hr * 0.13, nose[2] + hr * 0.1],
        unit([0.1, 0.8, 0.55]),
        [1, 0, 0],
        hr * 0.08,
        hr * 0.05,
        hr * 0.015,
        6,
        1,
        hexOf(0x857770),
      );
    for (const s of [-1, 1]) {
      eye(b, near, [s * hr * 0.47, hy + hr * 0.24, hz + hr * 0.72], [s * 0.5, 0.3, 0.8], hr * 0.15);
      if (br.ears === 'prick') {
        b.tube(
          [
            [s * hr * 0.55, hy + hr * 0.55, hz - hr * 0.15],
            [s * hr * 0.66, hy + hr * 1.1, hz - hr * 0.2],
            [s * hr * 0.72, hy + hr * 1.5, hz - hr * 0.26],
          ],
          [hr * 0.36, hr * 0.26, 0],
          5,
          DARK,
        );
        if (near)
          b.tube(
            [
              [s * hr * 0.56, hy + hr * 0.68, hz + hr * 0.02],
              [s * hr * 0.68, hy + hr * 1.3, hz - hr * 0.12],
            ],
            [hr * 0.17, 0],
            4,
            hexOf(0xc99b8e),
          );
      } else {
        // An ear that hangs: a soft leaf down the side of the head.
        const long = br.ears === 'long' ? 1.5 : 1;
        b.loft({
          rings: [
            { p: [s * hr * 0.74, hy + hr * 0.6, hz - hr * 0.12], rx: hr * 0.26, ry: hr * 0.1 },
            { p: [s * hr * 1.04, hy + hr * 0.1, hz - hr * 0.1], rx: hr * 0.44, ry: hr * 0.14 },
            { p: [s * hr * 1.02, hy - hr * 0.55 * long, hz - hr * 0.02], rx: hr * 0.4, ry: hr * 0.13 },
            { p: [s * hr * 0.94, hy - hr * 0.98 * long, hz + hr * 0.04], rx: 0, ry: 0 },
          ],
          seg: 6,
          side: [0, 0, 1],
          face: () => DARK,
        });
      }
    }
  });
  const tail = part(level, tints, (b) => {
    if (br.tail === 'brush') {
      b.loft({
        rings: [
          { p: [0, 0, 0.004], rx: 0.011, ry: 0.012 },
          { p: [0, 0.012, -0.05], rx: 0.021, ry: 0.025 },
          { p: [0, -0.004, -0.098], rx: 0.017, ry: 0.019 },
          { p: [0, -0.014, -0.128], rx: 0, ry: 0 },
        ],
        seg: 7,
        tint: (_n, p) => ({ t: ss(-0.078, -0.104, p[2]) }),
      });
    } else if (br.tail === 'thin') {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.05, -0.008],
          [0, 0.092, -0.002],
        ],
        [0.0105, 0.0075, 0.0045],
        5,
        (i) => (breedIndex === 3 && i === 1 ? LIGHT : FUR),
      );
      b.ellipsoid([0, 0.094, -0.002], [0.0055, 0.008, 0.0055], 5, 2, () => (breedIndex === 3 ? LIGHT : FUR));
    } else {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.03, 0],
          [0, 0.05, 0],
        ],
        [0.012, 0.0095, 0],
        5,
        FUR,
      );
    }
  });
  const hipY = leg;
  const hx = g * 0.55;
  const hz2 = len * 0.33;
  return {
    body,
    head,
    leg: legPart(level, tints, leg, 0.011 + g * 0.07, light, true),
    tail,
    hips: [
      [hx, hipY, hz2],
      [-hx, hipY, hz2],
      [hx, hipY, -hz2],
      [-hx, hipY, -hz2],
    ],
    neck: [0, by + g * 0.8, len * 0.42],
    tailRoot: [0, by + g * 0.55, -len * 0.48],
    stride: len * 0.9,
    pace: 0.5,
    shadow: len * 0.6,
    breed: breedIndex,
  };
}

const dogs = new Map<string, DogArt>();

/** P5E: a dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level (P6G), cached. */
export function dogArt(variant: number, level: AnimalLevel = 'far'): DogArt {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  const key = `${v}:${level}`;
  let a = dogs.get(key);
  if (!a) {
    a = dog(v, level);
    dogs.set(key, a);
  }
  return a;
}

/** P6G: a dog standing still, all its parts in one geometry (the gallery and portraits). */
export function standingDog(variant: number, level: AnimalLevel = 'far'): BufferGeometry {
  const a = dogArt(variant, level);
  const parts: BufferGeometry[] = [a.body.clone(), a.head.clone()];
  for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  parts.push(a.tail.clone().translate(a.tailRoot[0], a.tailRoot[1], a.tailRoot[2]));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
