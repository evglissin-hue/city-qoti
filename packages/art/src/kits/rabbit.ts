// The rabbit, and the hare on the rabbit's bones: how they are made, how they lie, sit and wash, and how they go.
//
// A rabbit is a round back over big haunches. Everything it does it does by bending and stretching that back, so
// the body is one skin on a bend of its own (flex.ts, `setBack`), and the neck, the hips, the shoulders and the
// scut are carried where the bend puts them. Behind, three bones a side as in life: the thigh in its haunch from
// the hip to the knee, the shank back to the hock, the long foot forward to the toes (the shank and the foot are
// one part that turns at the hock). In front an arm half lost in the breast, a forearm and a small paw (one part,
// turning at the wrist). The neck and the head are one part that turns at its root and again at the poll; the ears
// are whips that lag behind the head.
//
// Tile units, facing +z on y 0, the crouched rabbit 0.17 long. One is made of a body, a head, two ears, two
// haunches (and the scut, a small one), two hind legs, two forelegs, and near two arms.
import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { flexMatrix, flexPoint, newFlex, setBack, setJoint, setWhip } from '../flex';
import type { V3 } from '../geometry';
import type { QV } from '../quadGait';
import type { AnimalLevel } from './animals';
import { add, Hide, norm, step, tone, type Paint } from './coat';
import { Form } from './sculpt';
import {
  alongM,
  boneM,
  clamp,
  drift,
  emit,
  bendLast,
  fineCoat,
  hump,
  keyed,
  lerp,
  smooth,
  stickM,
  trueSize,
  turnAtEnd,
  twoBone,
  type Keys,
  type WildFrame,
} from './wildFrame';
import type { WildArt } from './wildlife';

/** The rabbit's skeleton (body frame, scale 1, as it lies): the left side's, mirrored for the right. */
export const RABBIT = {
  /** The back bends about a line at this height, this far along, and this far either way of it (flex.ts). */
  back: { y: 0.039, z: 0, half: 0.05 },
  /** The neck's root in the breast, and the poll the head turns on. */
  neck: [0, 0.06, 0.03] as V3,
  poll: { at: [0.081, 0.0475] as [number, number], way: -0.35, band: 0.012 },
  /** An ear's root on the head, and its length. */
  ear: [0.0064, 0.0985, 0.05] as V3,
  earLength: 0.048,
  shoulder: [0.0155, 0.05, 0.0275] as V3,
  arm: 0.026,
  forearm: 0.03,
  /** The wrist's height with the paw flat, and the paw's length from it. */
  wrist: 0.0052,
  paw: 0.012,
  hip: [0.0142, 0.057, -0.0375] as V3,
  thigh: 0.044,
  shank: 0.05,
  /** The foot from the hock to the toes' pads, and the hock's height with the foot flat. */
  foot: 0.043,
  heel: 0.0058,
  tail: [0, 0.05, -0.0695] as V3,
  /** Where the forepaw (its wrist) and the hind toes rest, lying. */
  rest: { paw: [0.0125, 0.0052, 0.034] as V3, toe: [0.0245, 0.0058, -0.004] as V3 },
  /** What it sits back on to sit up. */
  seat: [0, 0.012, -0.045] as V3,
};

export interface LagomorphCoat {
  fur: number;
  back: number;
  flank: number;
  belly: number;
  nape: number;
  /** The inside of the ear, its back, and its tip. */
  inner: number;
  ear: number;
  tip: number;
  /** The feet, and round the eye. */
  foot: number;
  eye: number;
}

export const LAGOMORPHS = {
  rabbit: {
    fur: 0xb2997c,
    back: 0x87735d,
    flank: 0xc8b093,
    belly: 0xf7f0e4,
    nape: 0xb98e66,
    inner: 0xdcb6a0,
    ear: 0xa88d72,
    tip: 0x5e4c40,
    foot: 0xc8b192,
    eye: 0x2a1c17,
  },
  hare: {
    fur: 0xb88a5a,
    back: 0x866446,
    flank: 0xcda270,
    belly: 0xfaf3e6,
    nape: 0xb98a5c,
    inner: 0xe0bc96,
    ear: 0xb98a5a,
    tip: 0x221a18,
    foot: 0xdcb888,
    eye: 0xa86a28,
  },
} as const satisfies Record<string, LagomorphCoat>;

/** The rabbit's three wild coats, as tints on its parts (agouti, a grayer one, a sandy one). */
export const RABBIT_COATS: readonly number[] = [0xffffff, 0xe4e6ee, 0xfff2dc];

/** Its hair is this much finer than a cow's (`fineCoat`). */
const GRAIN = 3.6;

const SKULL = (hare: boolean): Form => {
  const l = hare ? 0.006 : 0;
  const w = hare ? 0.9 : 1;
  return new Form(
    [
      { at: [0, 0.0865, 0.058], r: [0.0162 * w, 0.0162, 0.019] },
      // Cheeks, the deep jaw, and the muzzle running down to a blunt end.
      { at: [0.0074 * w, 0.0775, 0.0635], r: [0.0102, 0.0132, 0.015], pair: true, soft: 0.01 },
      { at: [0, 0.0815, 0.071], to: [0, 0.0725, 0.0855 + l], r: [0.0128 * w, 0.0092 * w], soft: 0.012 },
      { at: [0.0034, 0.071, 0.089 + l], r: [0.0058, 0.0058, 0.0054], pair: true, soft: 0.005 },
      { at: [0, 0.0662, 0.0805 + l], r: [0.0064, 0.0048, 0.0095], soft: 0.006 },
      // The fur the ears stand in, and the brow over each eye.
      { at: [0.0068 * w, 0.0995, 0.0505], r: [0.0058, 0.0058, 0.0062], pair: true, soft: 0.006 },
      { at: [0.0112 * w, 0.0925, 0.0635], r: [0.0052, 0.0042, 0.0088], pair: true, soft: 0.006 },
      // The neck, back into the breast.
      { at: [0, 0.052, 0.0205], to: [0, 0.0795, 0.046], r: [0.0245, 0.0162], soft: 0.014 },
    ],
    0.008,
  );
};

const TRUNK = (hare: boolean): Form => {
  const lean = hare ? 0.9 : 1;
  return new Form(
    [
      // An egg, its big end behind: the rump and the loins (the top of the back is over the hips), the belly.
      { at: [0, 0.056, -0.0355], r: [0.0305 * lean, 0.0452 * lean, 0.0368] },
      { at: [0, 0.0535, -0.009], r: [0.0285 * lean, 0.0395 * lean, 0.043], soft: 0.02 },
      { at: [0, 0.0485, 0.0175], r: [0.0262 * lean, 0.0325 * lean, 0.033], soft: 0.022 },
      // The deep soft breast, the shoulder under its fur, and up into the neck.
      { at: [0, 0.046, 0.0335], r: [0.0215 * lean, 0.0265, 0.0185], soft: 0.016 },
      { at: [0.0142 * lean, 0.0475, 0.0245], r: [0.0112, 0.0235, 0.016], pair: true, soft: 0.01 },
      { at: [0, 0.058, 0.02], to: [0, 0.0735, 0.0375], r: [0.025, 0.0158], soft: 0.016 },
    ],
    0.016,
  );
};

/**
 * A haunch on its bone: the hip at the origin, the knee along +z, the front of the thigh +y; the same from either
 * side. Drawn short and round with the leg folded under it and long and slim with the leg out behind (`HAUNCH_BEND`).
 */
const HAUNCH = new Form(
  [
    { at: [0, -0.0025, 0.0195], r: [0.0188, 0.0305, 0.0335] },
    { at: [0, 0.0015, 0.039], r: [0.0138, 0.0175, 0.0172], soft: 0.018 },
  ],
  0.01,
);
/** The haunch's bend (flex.ts, a back): about its middle, and how long it is with the leg folded and stretched. */
const HAUNCH_BEND = { z: 0.02, half: 0.022, folded: 0.8, out: 1.32 };

/** How far the foot is folded up from square to the shank as it is made (rad): about where it lies in a sitting rabbit. */
const FOLD = 0.62;
/** A point of the foot: `z` along it from the hock and `y` over its sole, as it is folded. */
const sole = (y: number, z: number): V3 => [
  0,
  -0.05 + Math.sin(FOLD) * z + Math.cos(FOLD) * y,
  Math.cos(FOLD) * z - Math.sin(FOLD) * y,
];
/** The shank and the foot: the knee at the origin, the hock down -y, the foot forward from it. */
const HIND = new Form(
  [
    { at: [0, 0, 0], to: [0, -0.047, 0], r: [0.0115, 0.0052] },
    { at: [0, -0.0145, -0.003], r: [0.009, 0.0195, 0.0108], soft: 0.01 },
    { at: sole(0, 0), r: [0.0058, 0.0062, 0.0062], soft: 0.006 },
    { at: sole(0, 0.002), to: sole(-0.0004, 0.031), r: [0.006, 0.0056], flat: 1.2, soft: 0.004 },
    { at: sole(-0.0008, 0.0375), r: [0.0084, 0.005, 0.009], tilt: -FOLD, soft: 0.008 },
  ],
  0.006,
);

/** The forearm and the paw: the elbow at the origin, the wrist down -y, the paw forward from it. */
const FORE = new Form(
  [
    { at: [0, 0.0005, 0], to: [0, -0.028, 0.0005], r: [0.0088, 0.0042] },
    { at: [0, -0.007, -0.001], r: [0.0082, 0.0125, 0.0088], soft: 0.008 },
    { at: [0, -0.0302, 0.001], to: [0, -0.032, 0.0085], r: [0.0045, 0.0048], flat: 1.15, soft: 0.004 },
  ],
  0.005,
);

function bodyPart(level: AnimalLevel, hare: boolean): BufferGeometry {
  const near = level === 'near';
  const c = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const h = new Hide(0.13).wear('hair');
  // Gray-brown over the back, sandier down the flanks, white under; rust at the nape.
  const paint: Paint = (p, n) => {
    const top = tone(c.fur, c.back, 0.85 * step(0.2, 0.95, n[1]) * step(0.05, 0.08, p[1]));
    const side = tone(top, c.flank, 0.8 * step(0.35, -0.35, n[1]));
    const nape = step(0.012, 0.034, p[2]) * step(0.064, 0.08, p[1]);
    return tone(tone(side, c.nape, 0.35 * nape), c.belly, step(-0.3, -0.8, n[1]));
  };
  TRUNK(hare).skin(h, {
    spine: [
      [0, 0.05, -0.05],
      [0, 0.054, -0.018],
      [0, 0.051, 0.012],
      [0, 0.058, 0.03],
    ],
    rings: near ? 22 : 11,
    seg: near ? 22 : 12,
    paint,
  });
  return fineCoat(h.build(), GRAIN);
}

function headPart(level: AnimalLevel, hare: boolean): BufferGeometry {
  const near = level === 'near';
  const c = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const h = new Hide(0.13).wear('hair');
  const l = hare ? 0.006 : 0;
  const form = SKULL(hare);
  const eye: V3 = [0.0158 * (hare ? 0.92 : 1), 0.0868, 0.0685];
  const away = (p: V3, q: V3): number => Math.hypot(Math.abs(p[0]) - q[0], p[1] - q[1], p[2] - q[2]);
  const paint: Paint = (p, n) => {
    const neck = step(0.05, 0.036, p[2]);
    const top = tone(c.fur, c.back, 0.6 * step(0.2, 0.95, n[1]));
    // Rust behind the ears, gray on the cheek, pale about the eye, the lips and under the chin.
    let hex = tone(
      top,
      c.nape,
      0.35 * neck * step(0.064, 0.08, p[1]) + 0.4 * step(0.055, 0.046, p[2]) * step(0.088, 0.096, p[1]),
    );
    hex = tone(hex, c.flank, 0.6 * step(0.083, 0.072, p[1]));
    hex = tone(hex, c.belly, 0.6 * step(0.0125, 0.0075, away(p, eye)));
    hex = tone(hex, c.belly, 0.75 * step(0.078 + l, 0.0895 + l, p[2]) * step(0.078, 0.0725, p[1]));
    return tone(hex, c.belly, step(-0.3, -0.75, n[1]) * step(0.046, 0.058, p[2]));
  };
  form.skin(h, {
    spine: [
      [0, 0.058, 0.026],
      [0, 0.0755, 0.0425],
      [0, 0.0845, 0.057],
      [0, 0.079, 0.074],
      [0, 0.0718, 0.086 + l],
    ],
    rings: near ? 20 : 8,
    seg: near ? 18 : 8,
    round: 0.4,
    paint,
  });
  // The nose: a small soft wedge, more a color than a thing.
  h.wear('warm');
  const nose = form.out([0, 0.0728, 0.0805 + l], norm([0, 0.12, 1]));
  if (near) {
    // The split of the lip: a line one looks for.
    const lip = (y: number): V3 => add(form.out([0, 0.07, 0.082 + l], norm([0, y, 1])), [0, 0, 1], 0.0002);
    h.stroke(lip(-0.02), lip(-0.5), [0, -0.2, 1], 0.0008, 0, 0x8a6a5c);
  }
  h.ball(add(nose, [0, 0.0004, -0.0012]), [0.0034, 0.0021, 0.0022], near ? 7 : 4, near ? 4 : 2, 0x9a6458);
  for (const s of [-1, 1]) {
    const from: V3 = [0, 0.0862, 0.0665];
    const out = norm([s * 0.95, 0.14, 0.2]);
    const at = form.out(from, out);
    if (!near) {
      h.ball(add(at, out, -0.0014), [0.0032, 0.0048, 0.0052], 5, 3, c.eye);
      continue;
    }
    // Big and dark, set in the side of the head under a soft lid.
    const middle = add(at, out, -0.0022);
    h.ball(middle, [0.0044, 0.0052, 0.0058], 14, 9, (p) =>
      tone(c.eye, 0x0f0a09, step(0.0055, 0.0022, Math.hypot(p[1] - at[1], p[2] - at[2]))),
    );
    const glint = norm([s * 0.72, 0.6, 0.42]);
    h.spot(
      add(middle, [glint[0] * 0.0044, glint[1] * 0.0052, glint[2] * 0.0058]),
      glint,
      0.0012,
      0.0002,
      6,
      0xfdf8ec,
    );
  }
  return fineCoat(h.build(), GRAIN);
}

/** An ear from its root at the origin up +y: a leaf furled at the foot and open above, its hollow to the front. */
function earPart(level: AnimalLevel, hare: boolean): BufferGeometry {
  const near = level === 'near';
  const c = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const h = new Hide(0.13, 0.09);
  const long = RABBIT.earLength * (hare ? 1.42 : 1);
  const rows = near ? 11 : 4;
  const cols = near ? 6 : 2;
  const wide = hare ? 0.0086 : 0.0092;
  const wrapAt = (u: number): number => lerp(1.2, hare ? 0.75 : 0.9, step(0, 0.5, u));
  // Across it at a height, `v` -1 to 1 from edge to edge; `d` how far the face stands off the middle of the leaf.
  const at = (u: number, v: number, d: number): V3 => {
    const w =
      wide * Math.pow(Math.min(1, Math.max(0, 1 - Math.pow(u, 3.2))), 0.5) * (0.58 + 0.42 * step(0, 0.42, u));
    const wrap = lerp(1.9, hare ? 0.75 : 0.95, step(0, 0.5, u));
    const r = w / Math.sin(Math.min(wrap, Math.PI / 2));
    const a = v * wrap;
    return [
      Math.sin(a) * (r + d),
      u * long - 0.002,
      (1 - Math.cos(a)) * r - Math.cos(a) * d - 0.004 * u * u - 0.0012,
    ];
  };
  const corner = (u: number, v: number, side: number): { p: V3; n: V3 } => {
    const thick = near ? 0.0007 : 0.0002;
    const p = at(u, v, side * thick);
    const e = 0.02;
    const [a, b] = [at(Math.min(1, u + e), v, 0), at(Math.max(0, u - e), v, 0)];
    const [q, r] = [at(u, v + e, 0), at(u, v - e, 0)];
    const n = norm([
      (a[1] - b[1]) * (q[2] - r[2]) - (a[2] - b[2]) * (q[1] - r[1]),
      (a[2] - b[2]) * (q[0] - r[0]) - (a[0] - b[0]) * (q[2] - r[2]),
      (a[0] - b[0]) * (q[1] - r[1]) - (a[1] - b[1]) * (q[0] - r[0]),
    ]);
    // (The back of the leaf looks away from the hollow, which is toward +z.)
    const a1 = v * wrapAt(u);
    const k = (n[0] * Math.sin(a1) - n[2] * Math.cos(a1) < 0 ? -1 : 1) * side;
    return { p, n: [n[0] * k, n[1] * k, n[2] * k] };
  };
  const dark = hare ? 0.72 : 0.9;
  if (near)
    // The leaf's edge, between its two faces.
    for (const v of [-1, 1])
      for (let i = 0; i < rows; i++) {
        const [u0, u1] = [i, i + 1].map((k) => Math.sin(((k / rows) * Math.PI) / 2) * 0.998) as [
          number,
          number,
        ];
        const [a, b, c1, d] = [at(u0, v, 0.0007), at(u1, v, 0.0007), at(u1, v, -0.0007), at(u0, v, -0.0007)];
        const out = norm([v, 0, 0.6]);
        h.tri3(a, out, b, out, c1, out, tone(c.ear, c.belly, 0.45));
        h.tri3(a, out, c1, out, d, out, tone(c.ear, c.belly, 0.45));
      }
  for (const side of [1, -1]) {
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const cell = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ].map(([a, b]) => {
          // (Closer together toward the tip, which is round.)
          const [u, v] = [Math.sin(((a! / rows) * Math.PI) / 2) * 0.998, (b! / cols) * 2 - 1];
          const q = corner(u, v, side);
          const rim = Math.max(step(0.7, 1, Math.abs(v)), step(0.86, 1, u));
          const hex =
            side > 0
              ? tone(
                  tone(c.ear, c.nape, 0.7 * step(0.3, 0, u)),
                  c.tip,
                  step(dark - 0.14, dark + 0.06, u) * (hare ? 1 : 0.8),
                )
              : tone(
                  tone(tone(c.inner, 0xb98474, 0.45 * step(0.75, 0.1, u)), c.belly, 0.5 * rim),
                  c.tip,
                  step(dark, 1, u) * (hare ? 1 : 0.6),
                );
          return { ...q, hex };
        });
        for (const [a, b, d] of [
          [0, 1, 2],
          [0, 2, 3],
        ] as const)
          h.two(
            cell[a]!.p,
            cell[a]!.n,
            cell[a]!.hex,
            cell[b]!.p,
            cell[b]!.n,
            cell[b]!.hex,
            cell[d]!.p,
            cell[d]!.n,
            cell[d]!.hex,
          );
      }
  }
  return fineCoat(h.build(), GRAIN);
}

/** The paint that is `hex` once it is tinted `tint` (a part two kinds share is white where it is its tint). */
function under(hex: number, tint: number): number {
  const c = (at: number): number =>
    Math.min(255, Math.round((255 * ((hex >> at) & 255)) / ((tint >> at) & 255)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
/** The coat where a haunch and the top of a leg wear it: some of the way from the back's to the flank's. */
const hipOf = (c: LagomorphCoat): number => tone(c.fur, c.flank, 0.4);
const LEG = under(hipOf(LAGOMORPHS.rabbit), LAGOMORPHS.rabbit.foot);
const HIP = under(LAGOMORPHS.rabbit.fur, hipOf(LAGOMORPHS.rabbit));

const shared = new Map<string, BufferGeometry>();
function once(key: string, make: () => BufferGeometry): BufferGeometry {
  let g = shared.get(key);
  if (!g) shared.set(key, (g = make()));
  return g;
}

/** The haunch at a make (the hare's and the rabbit's, tinted), and small and white the scut. */
function haunchPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  return once(`haunch:${level}`, () => {
    const h = new Hide(0.13, 0.055).wear('fur');
    HAUNCH.skin(h, {
      spine: [
        [0, -0.001, 0],
        [0, -0.001, 0.0185],
        [0, 0, 0.038],
      ],
      rings: near ? 14 : 5,
      seg: near ? 16 : 7,
      paint: (p) => tone(0xffffff, HIP, step(-0.012, 0.012, p[1])),
      shade: 0,
    });
    return fineCoat(h.build(), GRAIN);
  });
}

function hindPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  return once(`hind:${level}`, () => {
    const h = new Hide(0.05, 0.056).wear('hair');
    HIND.skin(h, {
      spine: [
        [0, -0.004, 0],
        [0, -0.024, -0.0005],
        [0, -0.0445, -0.0002],
        sole(0.0004, 0.004),
        sole(0, 0.018),
        sole(-0.0004, 0.039),
      ],
      rings: near ? 20 : 8,
      seg: near ? 10 : 5,
      round: 0.35,
      first: true,
      // (More of them round the heel.)
      crowd: [[0.5, 0.62]],
      // (The foot's paler than the shank.)
      paint: (p) => tone(LEG, 0xffffff, step(0.004, 0.016, p[2])),
      shade: 0.2,
    });
    return fineCoat(h.build(), GRAIN);
  });
}

function forePart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  return once(`fore:${level}`, () => {
    const h = new Hide(0.05, 0.035).wear('hair');
    FORE.skin(h, {
      spine: [
        [0, -0.002, 0],
        [0, -0.014, 0],
        [0, -0.0255, 0.0002],
        [0, -0.0296, 0.0022],
        [0, -0.031, 0.0085],
      ],
      rings: near ? 13 : 5,
      seg: near ? 9 : 5,
      round: 0.35,
      paint: (p) => tone(0xffffff, LEG, step(-0.027, -0.012, p[1])),
      shade: 0.3,
    });
    return fineCoat(h.build(), GRAIN);
  });
}

/** The rabbit's (or, leaner, the hare's) parts at a make. `stick` is the kinds' shared one (wildlife.ts). */
export function rabbitArt(level: AnimalLevel, stick: BufferGeometry, hare = false): WildArt {
  const R = RABBIT;
  const own = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const body = bodyPart(level, hare);
  const head = headPart(level, hare);
  return {
    body,
    head,
    hips: [
      [R.shoulder[0], R.shoulder[1], R.shoulder[2]],
      [-R.shoulder[0], R.shoulder[1], R.shoulder[2]],
      [R.hip[0], R.hip[1], R.hip[2]],
      [-R.hip[0], R.hip[1], R.hip[2]],
    ],
    neck: R.neck,
    shoulder: [0, 0, 0],
    stride: 0.22,
    shadow: 0.075,
    parts: {
      body,
      head,
      ear: earPart(level, hare),
      haunch: haunchPart(level),
      hind: hindPart(level),
      fore: forePart(level),
      stick,
    },
    fur: hipOf(own),
    foot: own.foot,
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- its poses

export type RabbitDo = 'sit' | 'nibble' | 'up' | 'wash' | 'freeze';

/** A rabbit's pose: the body and its back's bend, the head and ears, the feet's targets. */
export interface RabbitPose {
  /** The body's lift, how far it (and all of it) is ahead of an even pace (tiles), its pitch (rad, + nose down) about `pivot` (y, z). */
  rise: number;
  ahead: number;
  pitch: number;
  pivot: [number, number];
  /** The back: its arch (rad at `RABBIT.back.half` either way, + up in the middle), its bend to the side, its stretch. */
  arch: number;
  side: number;
  stretch: number;
  /** Which way the head looks: down from as it was made (rad, in the world, whatever the body does), to its left, and tilted. */
  head: [number, number, number];
  /** How much of the head's turn the neck makes from its root (the rest is the poll's): 0.45 as a rule. */
  neck: number;
  /** Each ear (left, right): laid back (rad from upright), turned out, splayed out, and its curl (rad to the tip, + back). */
  ears: [number, number, number, number, number, number, number, number];
  /** The wrists' targets on the ground (from the body), on the body, at the face (the head's frame), and the shares there. */
  foreGround: [QV, QV];
  foreBody: [QV, QV];
  foreFace: [QV, QV];
  tuck: number;
  face: number;
  /** Each paw's slope (rad, + its toes down): 0 flat. */
  paw: [number, number];
  /** The hind toes' targets (from the body), and each foot's heel up (rad: 0 flat, half a turn trailing behind). */
  hind: [QV, QV];
  heel: [number, number];
  /** The scut: 0 tucked down, 1 up and flashing white. */
  tail: number;
  /** Which feet bear weight (hind left, hind right, fore left, fore right): those must reach. */
  planted: [boolean, boolean, boolean, boolean];
}

const two = (p: V3): [QV, QV] => [
  [p[0], p[1], p[2]],
  [-p[0], p[1], p[2]],
];

/** Where the forepaws hang when it sits up, on the body. */
const CHEST: V3 = [0.0088, 0.0115, 0.037];
const MUZZLE: V3 = [0.0055, 0.0655, 0.093];

export function newRabbitPose(): RabbitPose {
  const R = RABBIT;
  return {
    rise: 0,
    ahead: 0,
    pitch: 0,
    pivot: [R.seat[1], R.seat[2]],
    arch: 0,
    side: 0,
    stretch: 1,
    head: [0, 0, 0],
    neck: 0.45,
    ears: [0.25, 0.15, 0.08, 0, 0.25, 0.15, 0.08, 0],
    foreGround: two(R.rest.paw),
    foreBody: two(CHEST),
    foreFace: two(MUZZLE),
    tuck: 0,
    face: 0,
    paw: [0, 0],
    hind: two(R.rest.toe),
    heel: [0, 0],
    tail: 0,
    planted: [true, true, true, true],
  };
}

function lying(out: RabbitPose): RabbitPose {
  const R = RABBIT;
  out.rise = out.ahead = out.pitch = 0;
  out.pivot[0] = R.seat[1];
  out.pivot[1] = R.seat[2];
  out.arch = out.side = 0;
  out.stretch = 1;
  out.head.fill(0);
  out.neck = 0.45;
  out.tuck = out.face = out.tail = 0;
  out.paw.fill(0);
  out.heel.fill(0);
  out.planted.fill(true);
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    const put = (to: QV, p: V3): void => {
      to[0] = sx * p[0];
      to[1] = p[1];
      to[2] = p[2];
    };
    put(out.foreGround[s]!, R.rest.paw);
    put(out.foreBody[s]!, CHEST);
    put(out.foreFace[s]!, MUZZLE);
    put(out.hind[s]!, R.rest.toe);
  }
  return out;
}

function setEar(p: RabbitPose, s: number, back: number, turn: number, splay = 0.1, curl = 0): void {
  p.ears[s * 4] = back;
  p.ears[s * 4 + 1] = turn;
  p.ears[s * 4 + 2] = splay;
  p.ears[s * 4 + 3] = curl;
}

/** The nose's work: quick bursts of twitching (a small pitch of the head), a few seconds apart. */
function twitch(t: number, seed: number): number {
  const burst = Math.max(0, Math.sin(t * 0.9 + seed * 2.1));
  return Math.sin(t * 31) * 0.012 * smooth(0.2, 0.6, burst);
}

/**
 * The rabbit at rest doing `what`, `t` seconds in (the breathing, the nose, the ears' turning and the washing run
 * on it), varied by `seed`.
 */
export function rabbitRest(
  what: RabbitDo,
  t: number,
  seed: number,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  const R = RABBIT;
  const p = lying(out);
  const breath = Math.sin(t * 6.9 + seed);
  const look = drift(t, seed);
  const lookB = drift(t, seed + 3.3, 0.27);
  p.rise = breath * 0.0004;
  p.arch = 0.3;
  p.stretch = 0.94 + breath * 0.004;
  // Ears up and turning to listen, each its own way.
  setEar(p, 0, 0.2 + 0.1 * lookB, 0.25 + 0.45 * look, 0.12, 0.12);
  setEar(p, 1, 0.24 - 0.1 * lookB, 0.25 - 0.4 * lookB, 0.12, 0.12);
  p.head[0] = twitch(t, seed);
  p.head[1] = 0.3 * drift(t, seed + 7.1, 0.22);
  if (what === 'nibble') {
    // Down in front, the neck let go and the nose in the grass, the jaw working; the ears back and easy.
    const chew = smooth(-0.2, 0.3, Math.sin(t * 1.3 + seed));
    p.pitch = 0.17;
    p.arch = 0.24;
    p.stretch += 0.03;
    p.head[0] = 1.02 + Math.sin(t * 17) * 0.025 * chew;
    p.head[1] = 0.16 * look;
    p.neck = 0.6;
    setEar(p, 0, 0.7 + 0.1 * lookB, 0.3, 0.16, 0.25);
    setEar(p, 1, 0.82, 0.38, 0.16, 0.25);
    for (const s of [0, 1]) p.foreGround[s]![2] = R.rest.paw[2] + 0.006 - s * 0.005;
  } else if (what === 'up') {
    // Up on the haunches, tall, the forepaws hung at the breast, the ears high, the head level.
    p.pitch = -1.16;
    p.arch = 0.22;
    p.stretch += 0.12;
    p.neck = 0.62;
    p.rise += 0.002;
    p.head[0] = 0.05 + twitch(t, seed);
    p.head[1] = 0.5 * look;
    setEar(p, 0, 0.02 + 0.05 * lookB, 0.15 + 0.5 * look, 0.1, 0.06);
    setEar(p, 1, 0.05, 0.15 - 0.4 * look, 0.1, 0.06);
    p.tuck = 1;
    p.paw.fill(0.95);
  } else if (what === 'wash') {
    // Half up and bowed over, the forepaws to the face in little circles, the head bowing to them.
    const w = t * Math.PI * 3.2;
    p.pitch = -0.86;
    p.arch = 0.42;
    p.stretch += 0.04;
    p.rise += 0.002;
    p.head[0] = 0.5 + 0.2 * Math.sin(w);
    p.head[1] = 0.12 * Math.sin(w * 0.5);
    setEar(p, 0, 0.62 + 0.15 * Math.sin(w * 0.5), 0.35, 0.16, 0.3);
    setEar(p, 1, 0.68 - 0.15 * Math.sin(w * 0.5), 0.35, 0.16, 0.3);
    p.tuck = p.face = 1;
    p.paw.fill(0.7);
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const ph = w + s * 0.6;
      const f = p.foreFace[s]!;
      f[0] = sx * (0.0075 + 0.002 * Math.cos(ph));
      f[1] = MUZZLE[1] + 0.004 + 0.008 * Math.sin(ph);
      f[2] = MUZZLE[2] + 0.004 * Math.cos(ph);
    }
  } else if (what === 'freeze') {
    // Flat and long and still, the head up a touch, one ear turned to the sound, the other back.
    p.arch = -0.08;
    p.stretch += 0.11;
    p.rise = -0.007;
    p.head[0] = -0.05;
    p.head[1] = 0.12;
    setEar(p, 0, 0.1, 1.05, 0.14, 0.05);
    setEar(p, 1, 0.75, 0.1, 0.14, 0.2);
  }
  return p;
}

/** What the body does through a hop, and what the feet do off the ground, by its phase (see `rabbitHop`). */
interface HopKeys {
  rise: Keys;
  pitch: Keys;
  arch: Keys;
  stretch: Keys;
  head: Keys;
  /** The ears laid back, and their curl behind that. */
  ears: Keys;
  curl: Keys;
  /** Behind and above where they left the ground, the hind toes in the air (shares of the way to the next print, tiles). */
  hindGo: Keys;
  hindUp: Keys;
  heel: Keys;
  foreGo: Keys;
  foreUp: Keys;
  paw: Keys;
  /** When the hind feet come down and go up, and the forefeet (the second of each pair a little after). */
  hind: [down: number, up: number, after: number];
  fore: [down: number, up: number, after: number];
  /** How unevenly it covers the ground (0 even), and when it is fastest. */
  surge: number;
  fast: number;
}

/** The unhurried hop: gathered high over the hind feet, out long and low, down on the forefeet, gathered again. */
const HOP: HopKeys = {
  rise: [
    [0, 0.012],
    [0.14, 0.01],
    [0.32, 0.016],
    [0.47, 0.008],
    [0.57, 0.003],
    [0.68, 0.011],
    [0.84, 0.016],
  ],
  pitch: [
    [0, -0.2],
    [0.16, -0.26],
    [0.34, -0.05],
    [0.5, 0.16],
    [0.68, 0.2],
    [0.86, -0.06],
  ],
  arch: [
    [0, 0.95],
    [0.15, 0.25],
    [0.32, -0.26],
    [0.46, -0.14],
    [0.62, 0.5],
    [0.82, 1.15],
  ],
  stretch: [
    [0, 0.8],
    [0.18, 1.08],
    [0.34, 1.28],
    [0.48, 1.16],
    [0.66, 0.87],
    [0.84, 0.74],
  ],
  head: [
    [0, 0.02],
    [0.2, -0.12],
    [0.5, 0.08],
    [0.75, 0.1],
  ],
  ears: [
    [0, 0.35],
    [0.18, 0.55],
    [0.38, 0.95],
    [0.55, 0.6],
    [0.68, 0.1],
    [0.82, 0.05],
  ],
  curl: [
    [0.04, 0.0],
    [0.26, 0.55],
    [0.5, 0.35],
    [0.66, -0.35],
    [0.84, -0.3],
  ],
  hindGo: [
    [0, 0],
    [0.25, 0.05],
    [0.5, 0.24],
    [0.75, 0.66],
    [1, 1],
  ],
  hindUp: [
    [0, 0],
    [0.25, 0.02],
    [0.55, 0.026],
    [0.85, 0.009],
    [1, 0],
  ],
  heel: [
    [0, 0],
    [0.1, 0.4],
    [0.2, 1.5],
    [0.32, 2.55],
    [0.46, 2.5],
    [0.58, 1.8],
    [0.68, 0.7],
    [0.76, 0.1],
    [0.84, 0],
  ],
  foreGo: [
    [0, 0],
    [0.18, 0.14],
    [0.4, 0.36],
    [0.6, 0.57],
    [0.8, 0.83],
    [1, 1],
  ],
  foreUp: [
    [0, 0],
    [0.2, 0.006],
    [0.5, 0.012],
    [0.75, 0.026],
    [0.9, 0.018],
    [1, 0],
  ],
  paw: [
    [0, 1.4],
    [0.2, 0.9],
    [0.42, 0.2],
    [0.5, 0],
    [0.7, 0.3],
    [0.8, 1.5],
  ],
  hind: [0.74, 0.24, 0.012],
  fore: [0.46, 0.7, 0.045],
  surge: 0.3,
  fast: 0.36,
};

/** The bolt: longer, lower and quicker, the hind feet thrown far past the fore. */
const BOLT: HopKeys = {
  ...HOP,
  rise: [
    [0, 0.004],
    [0.14, 0.006],
    [0.32, 0.016],
    [0.5, 0.004],
    [0.68, 0.014],
    [0.84, 0.012],
  ],
  pitch: [
    [0, -0.18],
    [0.16, -0.2],
    [0.34, -0.02],
    [0.52, 0.14],
    [0.7, 0.14],
    [0.88, -0.1],
  ],
  arch: [
    [0, 0.8],
    [0.14, 0.1],
    [0.32, -0.34],
    [0.48, -0.16],
    [0.66, 0.8],
    [0.82, 1.2],
  ],
  stretch: [
    [0, 0.84],
    [0.16, 1.14],
    [0.34, 1.32],
    [0.5, 1.18],
    [0.68, 0.84],
    [0.84, 0.74],
  ],
  ears: [
    [0, 1.25],
    [0.35, 1.45],
    [0.7, 1.15],
  ],
  curl: [
    [0.05, 0.1],
    [0.3, 0.3],
    [0.7, -0.15],
  ],
  hind: [0.78, 0.16, 0.03],
  fore: [0.5, 0.62, 0.05],
  surge: 0.2,
};

/** The share of a hop's way the body has covered at a phase: fast in the air, slow in the gather. */
function travelled(g: HopKeys, ph: number): number {
  const T = Math.PI * 2;
  return ph + (g.surge * (Math.sin(T * (ph - g.fast)) + Math.sin(T * g.fast))) / T;
}

const spineF = newFlex();
const probe: V3 = [0, 0, 0];

/** Sets the pose's body for a phase of a hop (all but the feet). */
function hopBody(g: HopKeys, ph: number, full: number, p: RabbitPose): void {
  p.rise = keyed(g.rise, ph) * full;
  p.pitch = keyed(g.pitch, ph) * full;
  p.arch = lerp(0.35, keyed(g.arch, ph), full);
  p.stretch = lerp(0.98, keyed(g.stretch, ph), full);
}

/** How far along (from the body's own place) a point of the bent, pitched body lies in a pose. */
function along(p: RabbitPose, at: V3): number {
  const b = RABBIT.back;
  setBack(spineF, b.y, b.z, b.half, p.arch, 0, 0, p.stretch);
  flexPoint(spineF, at, probe);
  const [py, pz] = p.pivot;
  return (probe[1] - py) * Math.sin(p.pitch) + (probe[2] - pz) * Math.cos(p.pitch) + pz;
}

const ahead = newRabbitPose();

/**
 * The rabbit hopping (`bolt` false: an unhurried hop) or bolting (long low bounds, ears flat, the scut up), at `ph`
 * (0 to 1) of a hop that covers `len` tiles. The body runs ahead of the hop's even travel in flight and falls
 * behind in the gather: `ahead` says by how much (add it along the way), so the planted feet stay put. A cycle:
 * gathered on the hind feet, the back an arch; they push and it goes out long and hollow; down on the forefeet, one
 * and then the other; the back closes over them and the hind feet come through, outside and ahead.
 */
export function rabbitHop(
  ph: number,
  len: number,
  bolt: boolean,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  const R = RABBIT;
  const g = bolt ? BOLT : HOP;
  const u = ph - Math.floor(ph);
  // A short hop is a small one.
  const full = clamp((len - 0.05) / (bolt ? 0.3 : 0.17), 0.35, 1);
  lying(out);
  out.pivot[0] = R.back.y;
  out.pivot[1] = R.back.z;
  hopBody(g, u, full, out);
  const s = (x: number): number => len * travelled(g, x);
  const body = s(u);
  out.ahead = body - len * u;
  out.head[0] = keyed(g.head, u) * full;
  const back = keyed(g.ears, u);
  const curl = keyed(g.curl, u) * full;
  setEar(out, 0, back, 0.18, 0.12, curl);
  setEar(out, 1, back + 0.06, 0.18, 0.12, curl);
  out.tail = bolt ? 1 : 0.4 * hump(u, 0.05, 0.6);

  // How far along a joint is at a phase (tiles, from where the hop began).
  const over = (joint: V3, x: number): number => {
    lying(ahead);
    ahead.pivot[0] = out.pivot[0];
    ahead.pivot[1] = out.pivot[1];
    hopBody(g, x, full, ahead);
    return s(x) + along(ahead, joint);
  };
  // A foot is down while its joint passes over it: until `up`, or as long as the leg can reach (`most` tiles of the
  // way). It is set down where `share` of that way is still to come behind it.
  const stand = (
    joint: V3,
    down: number,
    up: number,
    share: number,
    most: number,
  ): [spot: number, up: number] => {
    const from = over(joint, down);
    let off = over(joint, up);
    if (off - from > most) {
      let [a, b] = [down, up];
      for (let k = 0; k < 8; k++) {
        const m = (a + b) / 2;
        if (over(joint, m) - from > most) b = m;
        else a = m;
      }
      up = a;
      off = over(joint, up);
    }
    return [off - share * (off - from), up];
  };
  const [hd, hu, ha] = g.hind;
  const [fd, fu, fa] = g.fore;
  for (const side of [0, 1]) {
    const sx = side === 0 ? 1 : -1;
    // Hind: down through the turn of the cycle, then trailed, folded and thrown forward.
    {
      const down = hd + side * ha;
      const [next, off] = stand(R.hip, down, hu + side * ha + 1, 0.62, 0.142);
      const [spot, up] = [next - len, off - 1];
      const h = out.hind[side]!;
      const on = u < up || u >= down;
      out.planted[side] = on;
      let z = u < up ? spot : spot + len;
      let y = R.heel;
      if (!on) {
        const w = (u - up) / (down - up);
        z = spot + len * keyedOnce(g.hindGo, w);
        y += keyedOnce(g.hindUp, w) * (0.5 + 0.5 * full);
      }
      h[0] = sx * (R.rest.toe[0] + 0.004 * smooth(0.55, 0.8, u) * (1 - smooth(0.1, 0.3, u)));
      h[1] = y;
      h[2] = z - body;
      out.heel[side] = on && u >= down ? keyed(g.heel, u) * 0.5 : keyed(g.heel, u);
    }
    // Fore: down in the middle of it, one and then the other.
    {
      const down = fd + side * fa;
      const [spot, up] = stand(R.shoulder, down, fu + side * fa, 0.5, 0.066);
      const f = out.foreGround[side]!;
      const on = u >= down && u < up;
      out.planted[2 + side] = on;
      let z = spot;
      let y = R.wrist;
      if (!on) {
        const past = u >= up;
        const w = ((past ? u : u + 1) - up) / (1 - (up - down));
        z = (past ? spot : spot - len) + len * keyedOnce(g.foreGo, w);
        y += keyedOnce(g.foreUp, w) * (0.6 + 0.4 * full);
      }
      f[0] = sx * R.rest.paw[0] * 0.8;
      f[1] = y;
      f[2] = z - body;
      out.paw[side] = keyed(g.paw, u - side * fa);
    }
  }
  return out;
}

/** Reads a curve that runs once from 0 to 1. */
function keyedOnce(keys: Keys, x: number): number {
  const u = clamp(x, 0, 1);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1]![0] < u) i++;
  const [t1, v1] = keys[i]!;
  const [t2, v2] = keys[i + 1]!;
  const [t0, v0] = keys[Math.max(0, i - 1)]!;
  const [t3, v3] = keys[Math.min(keys.length - 1, i + 2)]!;
  const d = t2 - t1;
  const t = (u - t1) / d;
  // Off the ground and onto it with no speed of its own; as fast as its neighbors between.
  const m1 = i === 0 ? 0 : ((v2 - v0) / (t2 - t0)) * d;
  const m2 = i === keys.length - 2 ? 0 : ((v3 - v1) / (t3 - t1)) * d;
  const t4 = t * t;
  const t5 = t4 * t;
  return (2 * t5 - 3 * t4 + 1) * v1 + (t5 - 2 * t4 + t) * m1 + (-2 * t5 + 3 * t4) * v2 + (t5 - t4) * m2;
}

/** `a` blended toward `b` by `w` (0 to 1) into `out` (which may be `a`). */
export function blendRabbit(
  a: RabbitPose,
  b: RabbitPose,
  w: number,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  for (const k of [
    'rise',
    'ahead',
    'pitch',
    'arch',
    'side',
    'stretch',
    'neck',
    'tuck',
    'face',
    'tail',
  ] as const)
    out[k] = lerp(a[k], b[k], w);
  for (const k of ['pivot', 'head', 'ears', 'paw', 'heel'] as const)
    for (let i = 0; i < out[k].length; i++) out[k][i] = lerp(a[k][i]!, b[k][i]!, w);
  for (let i = 0; i < 4; i++) out.planted[i] = w < 0.5 ? a.planted[i]! : b.planted[i]!;
  for (const k of ['foreGround', 'foreBody', 'foreFace', 'hind'] as const)
    for (let s = 0; s < 2; s++)
      for (let c = 0; c < 3; c++) out[k][s]![c] = lerp(a[k][s]![c]!, b[k][s]![c]!, w);
  return out;
}

// ---------------------------------------------------------------- its matrices

const mBase = new Matrix4();
const mBody = new Matrix4();
const mHead = new Matrix4();
const bodyW = new Matrix4();
const mT = new Matrix4();
const mR = new Matrix4();
const mM = new Matrix4();
const headF = newFlex();
const partF = newFlex();
const hipV = new Vector3();
const kneeV = new Vector3();
const hockV = new Vector3();
const toeV = new Vector3();
const shV = new Vector3();
const elV = new Vector3();
const pawV = new Vector3();
const vA = new Vector3();
const vB = new Vector3();
const fwdV = new Vector3();
const sideV = new Vector3();
const furC = new Color();
const footC = new Color();
const whiteC = new Color();
const coatC = new Color();
const pt: V3 = [0, 0, 0];

/** How far the rabbit's planted feet fell short of their spots in its last pose (tiles; a test reads it). */
export const rabbitMiss = { value: 0 };

/** A point of the lying body where the bent and pitched one has it (travel frame). */
function carried(p: V3, sx: number, out: Vector3): Vector3 {
  pt[0] = p[0] * sx;
  pt[1] = p[1];
  pt[2] = p[2];
  flexPoint(spineF, pt, pt);
  return out.set(pt[0], pt[1], pt[2]).applyMatrix4(mBody);
}

/**
 * Writes a rabbit's parts into `frame`: `place` puts it where it is (the world, its heading, its scale), `coat` one of
 * RABBIT_COATS (a tint), the parts from `art` (wildArt('rabbit', level)).
 */
export function poseRabbit(
  art: WildArt,
  p: RabbitPose,
  place: Matrix4,
  coat: number,
  frame: WildFrame,
): void {
  const R = RABBIT;
  // (The feet are told from the body, so what puts the one ahead puts the other.)
  const base = mBase.copy(place);
  if (p.ahead) base.multiply(mT.makeTranslation(0, 0, p.ahead));
  const parts = art.parts;
  const start = frame.n;
  const b = R.back;
  setBack(spineF, b.y, b.z, b.half, p.arch, p.side, 0, p.stretch);
  mBody.makeTranslation(0, p.rise + p.pivot[0], p.pivot[1]);
  mBody.multiply(mR.makeRotationX(p.pitch)).multiply(mT.makeTranslation(0, -p.pivot[0], -p.pivot[1]));
  bodyW.multiplyMatrices(base, mBody);
  coatC.setHex(coat);
  furC.setHex(art.fur!).multiply(coatC);
  footC.setHex(art.foot!).multiply(coatC);
  emit(frame, parts.body, coatC).copy(bodyW);
  bendLast(frame, spineF);

  // The head looks where the pose says whatever carries it: the neck makes a share of the turn, the poll the rest.
  const carry = p.pitch + (p.arch * (R.neck[2] - b.z)) / b.half;
  const turn = p.head[0] - carry;
  const [nx, ny, nz] = R.neck;
  mHead
    .copy(mBody)
    .multiply(flexMatrix(spineF, R.neck, mM))
    .multiply(mT.makeTranslation(nx, ny, nz))
    .multiply(mR.makeRotationY(p.head[1] * p.neck))
    .multiply(mR.makeRotationX(turn * p.neck))
    .multiply(mT.makeTranslation(-nx, -ny, -nz));
  setJoint(
    headF,
    R.poll.at[0],
    R.poll.at[1],
    R.poll.band,
    R.poll.way,
    turn * (1 - p.neck),
    p.head[1] * (1 - p.neck),
    p.head[2],
  );
  emit(frame, parts.head, coatC).multiplyMatrices(base, mHead);
  bendLast(frame, headF);
  const long = R.earLength;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    const [back, out, splay, curl] = [0, 1, 2, 3].map((k) => p.ears[s * 4 + k]!) as [
      number,
      number,
      number,
      number,
    ];
    pt[0] = sx * R.ear[0];
    pt[1] = R.ear[1];
    pt[2] = R.ear[2];
    emit(frame, parts.ear, coatC)
      .multiplyMatrices(base, mHead)
      .multiply(flexMatrix(headF, pt, mM))
      .multiply(mT.makeTranslation(sx * R.ear[0], R.ear[1], R.ear[2]))
      .multiply(mR.makeRotationZ(-sx * splay))
      .multiply(mR.makeRotationX(-back))
      .multiply(mR.makeRotationY(sx * out));
    bendLast(frame, setWhip(partF, 0, 0, long, Math.PI / 2, -curl));
  }

  sideV.set(1, 0, 0).transformDirection(mBody);
  let miss = 0;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    fwdV.set(0, 0, 1).transformDirection(mBody);
    // Hind: the toes where the pose has them, the heel up as far as it says or as the leg needs to reach.
    carried(R.hip, sx, hipV);
    const h = p.hind[s]!;
    toeV.set(h[0], h[1], h[2]);
    const most = (R.thigh + R.shank) * 0.995;
    const [dy, dz] = [hipV.y - toeV.y, toeV.z - hipV.z];
    const away = Math.hypot(dy, dz) || 1e-6;
    // (Angles about the toes from straight behind them, upward: the hip's, and the hock's.)
    const toHip = Math.atan2(dy, dz);
    const c = (away * away + R.foot * R.foot - most * most) / (2 * away * R.foot);
    let heel = p.heel[s]!;
    if (c > -1) heel = Math.max(heel, toHip - Math.acos(Math.min(1, c)));
    if (p.planted[s]) miss = Math.max(miss, away - most - R.foot);
    hockV.set(toeV.x, toeV.y + Math.sin(heel) * R.foot, toeV.z - Math.cos(heel) * R.foot);
    hockV.y = Math.max(hockV.y, R.heel);
    twoBone(hipV, hockV, R.thigh, R.shank, fwdV, false, kneeV);
    emit(frame, parts.haunch, furC).multiplyMatrices(base, alongM(mM, hipV, kneeV, sideV));
    const reach = hipV.distanceTo(hockV) / (R.thigh + R.shank);
    const long = lerp(HAUNCH_BEND.folded, HAUNCH_BEND.out, smooth(0.5, 0.95, reach));
    bendLast(frame, setBack(partF, 0, HAUNCH_BEND.z, HAUNCH_BEND.half, 0, 0, 0, long));
    emit(frame, parts.hind, footC).multiplyMatrices(base, boneM(mM, kneeV, hockV, sideV));
    vA.subVectors(toeV, hockV).normalize();
    bendLast(
      frame,
      setJoint(partF, -R.shank, 0, 0.0075, FOLD / 2 - Math.PI / 4, turnAtEnd(kneeV, hockV, sideV, vA) + FOLD),
    );

    // Fore: the shoulder, the elbow behind, the wrist on the ground, hung at the breast or at the face.
    carried(R.shoulder, sx, shV);
    const g = p.foreGround[s]!;
    pawV.set(g[0], g[1], g[2]);
    if (p.tuck > 0) pawV.lerp(carried(p.foreBody[s]!, 1, vB), p.tuck);
    if (p.face > 0) {
      const f = p.foreFace[s]!;
      pt[0] = f[0];
      pt[1] = f[1];
      pt[2] = f[2];
      flexPoint(headF, pt, pt);
      pawV.lerp(vB.set(pt[0], pt[1], pt[2]).applyMatrix4(mHead), p.face);
    }
    const short = twoBone(shV, pawV, R.arm, R.forearm, fwdV, true, elV);
    if (short > 0) {
      vA.subVectors(pawV, elV).setLength(R.forearm);
      pawV.copy(elV).add(vA);
    }
    if (p.tuck < 0.5 && p.face < 0.5 && p.planted[2 + s]) miss = Math.max(miss, short);
    if (art.near)
      emit(frame, parts.stick, furC).multiplyMatrices(base, stickM(mM, shV, elV, 0.0098, sideV, 0.0112));
    emit(frame, parts.fore, footC).multiplyMatrices(base, boneM(mM, elV, pawV, sideV));
    const slope = p.paw[s]!;
    vA.set(0, -Math.sin(slope), Math.cos(slope));
    if (p.tuck > 0) vA.lerp(vB.copy(vA).transformDirection(mBody), p.tuck).normalize();
    bendLast(frame, setJoint(partF, -R.forearm, 0, 0.004, -Math.PI / 4, turnAtEnd(elV, pawV, sideV, vA)));
  }
  rabbitMiss.value = miss;

  // The scut: a small haunch turned white, laid against the rump or up.
  const up = p.tail;
  carried(R.tail, 1, vA);
  vB.set(0, lerp(-0.35, 1, up), lerp(-1, -0.55, up))
    .normalize()
    .transformDirection(mBody);
  vB.multiplyScalar(0.02).add(vA);
  whiteC.setHex(0xfffaf0).lerp(furC, 0.18 * (1 - up));
  emit(frame, parts.haunch, whiteC)
    .multiplyMatrices(base, alongM(mM, vA, vB, sideV))
    .multiply(mR.makeRotationZ(Math.PI))
    .multiply(mR.makeScale(0.52, 0.33, 0.36));
  trueSize(frame, start);
}
