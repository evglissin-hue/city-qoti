// P11F: the wild ones remade, each a few parts posed every frame by kits/wildMotion.ts.
// P6G/P6E before it: one piece each, or a body with rigid legs swung from the hip.
//
// Facing +z, standing on y 0, in tile units, two makes (`far`, and `near` up close). The parts:
//
// - rabbit (0.17 long crouched): body (the arched back, the round haunches, the scut's root), head
//   (cheeks, a blunt nose, a dark eye high on the side with a pale ring), two ears, two long hind feet,
//   and sticks for the forelegs, the hind shanks and the scut. Three coats by seed (a tint).
// - deer (a roe, 0.42 at the withers): body with the white rump, head on its neck, two ears, jointed
//   legs from kits/limbs.ts on quadGait.ts's gaits; a buck's antlers and a fawn's spots are sticks.
// - fox: body, head (ears, white cheeks), brush, and sticks for the legs (black stockings).
// - heron (0.55 tall): body with the folded wings, head with its dagger bill and plume, and sticks
//   for the S of the neck, the legs that bend backward at the heel and the toes; in flight a wing of
//   two panels a side, the arm and the hand (one shape, the hand's tinted dark).
// - starling: the small dark dart it was.
//
// Two shapes are shared between kinds, so each is one instanced draw however many use it: `stick`
// (a limb bone, unit length down -y, radius 1, a bulb at its foot; scaled and tinted per instance)
// and `ear` (a long cupped leaf, white, tinted per instance: the rabbit's and, widened, the deer's).
import { Color, type BufferGeometry } from 'three';
import { ShapeBuilder, type V3 } from '../geometry';
import { PAINT, RigBuilder, type Channel } from '../rig';
import { quadLeg, type QuadLegs } from '../quadGait';
import { eye, FUR, hexOf, LIGHT, ss, type AnimalLevel, type Tints } from './animals';
import { quadLimbs, type QuadLimbs } from './limbs';

export const WILD_KINDS = ['deer', 'rabbit', 'fox', 'heron', 'starling'] as const;
export type WildKind = (typeof WILD_KINDS)[number];

/** P11F: the named parts of a wild animal (`stick` and `ear` are shared between kinds). */
export type WildPart =
  'body' | 'head' | 'ear' | 'foot' | 'brush' | 'wing' | 'stick' | 'upper' | 'upperHind' | 'lower';

export interface WildArt {
  /** The body (for the starling, everything). */
  body: BufferGeometry;
  /** The head (deer with its neck), turning about `neck`. */
  head?: BufferGeometry;
  /** P6E's one-piece leg (no longer used: legs are jointed now). */
  leg?: BufferGeometry;
  /** The heron's wing panel (P11F: the arm and the hand both, see `parts.wing`). */
  wing?: BufferGeometry;
  /** Where the legs meet the body (front left, front right, hind left, hind right). */
  hips: V3[];
  neck: V3;
  /** The heron's right shoulder (mirrored in x for the left). */
  shoulder: V3;
  /** Ground covered by one natural stride, tiles. */
  stride: number;
  /** Radius for a soft ground shadow (0 for none). */
  shadow: number;
  /** P11F: every part by name, for kits/wildMotion.ts. */
  parts: Partial<Record<WildPart, BufferGeometry>>;
  /** P11F: the deer's legs (quadGait.ts) and their parts (kits/limbs.ts). */
  legs?: QuadLegs;
  limbs?: QuadLimbs;
  /** P11F: the near make (small things, a heron's toes, a fawn's spots, are drawn only up close). */
  near?: boolean;
}

const WHITE: Channel = { hex: 0xffffff };
const SOFT: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true };

/**
 * A part as animals.ts's `part`, with its baked shade taken from where it stands (`lift`, its height
 * above the ground in the standing animal) rather than from its own origin: a foot or an ear built
 * about y 0 would otherwise come out as dark as a hoof on the ground.
 */
function wpart(
  level: AnimalLevel,
  tints: Tints,
  make: (b: RigBuilder, near: boolean) => void,
  lift = 0,
  fine?: number,
): BufferGeometry {
  const b = new RigBuilder();
  if (level === 'near') b.fine = fine ?? 2;
  else b.segScale = 0.8;
  make(b, level === 'near');
  const g = b.build(0.3, { cloth: 0xffffff, fur: tints.fur, furLight: tints.light });
  if (lift) {
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const k = (y: number): number => 0.8 + 0.2 * Math.min(1, Math.max(0, y / (0.3 * 0.45)));
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      const f = k(y + lift) / k(y);
      col.setXYZ(v, Math.min(1, col.getX(v) * f), Math.min(1, col.getY(v) * f), Math.min(1, col.getZ(v) * f));
    }
  }
  return g;
}

// ---------------------------------------------------------------- the shared parts

/**
 * The stick: a limb's bone from its top at the origin down to y -1, radius 1 at the top, a little
 * fuller a third of the way down (a muscle), fine below and a bulb at the foot (a paw, a joint), with
 * rounded ends. White: each instance is scaled to its bone and tinted.
 */
function stick(level: AnimalLevel): BufferGeometry {
  // (Its far make is 32 triangles, its near one 160.)
  return wpart(
    level,
    { fur: 0xffffff, light: 0xffffff },
    (b, near) => {
      b.fine = 1;
      // P11F round two: a limb with mass, full through its top third (the muscle), tapering to a
      // slim lower third (a pastern, a shank) and a small ball at the end.
      const rows: [number, number][] = near
        ? [
            [0.07, 0],
            [0.045, 0.6],
            [0, 0.93],
            [-0.12, 1.0],
            [-0.3, 0.9],
            [-0.5, 0.68],
            [-0.7, 0.5],
            [-0.86, 0.43],
            [-0.95, 0.48],
            [-1.01, 0.44],
            [-1.05, 0.26],
            [-1.065, 0],
          ]
        : [
            [0.06, 0],
            [0, 0.95],
            [-0.3, 0.86],
            [-0.72, 0.47],
            [-0.96, 0.48],
            [-1.05, 0],
          ];
      b.lathe({ rows: rows.map(([y, r]) => ({ y, rx: r, rz: r })), seg: near ? 8 : 5, face: () => WHITE });
    },
    0.12,
  );
}

/**
 * P11F round two: the ear's back is built a mid gray (`EAR_BACK`) and its inside white, so an ear
 * tinted with its animal's coat times `EAR_LIFT` has its coat's color behind and a pale inside.
 */
const EAR_BACK = 0xbababa;
export const EAR_LIFT = 1 / new Color(EAR_BACK).r;

/**
 * The ear: from its root at the origin up +y about 0.043 to the tip, a long leaf a little curved back,
 * cupped with its opening forward (+z), the inside paler and the tip's rim dark. Tinted (see EAR_LIFT).
 */
function ear(level: AnimalLevel): BufferGeometry {
  return wpart(
    level,
    { fur: 0xffffff, light: 0xffffff },
    (b) => {
      const rim = hexOf(0x1c1916);
      const back = hexOf(EAR_BACK);
      const rings = [
        { p: [0, -0.002, 0] as V3, rx: 0.0042, ry: 0.0034 },
        { p: [0, 0.008, -0.0002] as V3, rx: 0.0066, ry: 0.003 },
        { p: [0, 0.02, -0.001] as V3, rx: 0.0078, ry: 0.0027 },
        { p: [0, 0.031, -0.0025] as V3, rx: 0.0072, ry: 0.0024 },
        { p: [0, 0.0385, -0.0042] as V3, rx: 0.0048, ry: 0.002 },
        { p: [0, 0.043, -0.0056] as V3, rx: 0, ry: 0 },
      ];
      b.loft({
        rings,
        seg: 5,
        side: [1, 0, 0],
        // The dark rim round the tip (the last two rings' faces at the edge and behind).
        face: (i, _j, ang) => (i >= 3 && Math.abs(Math.sin(ang)) > 0.55 ? rim : i >= 4 ? rim : back),
      });
      // The inside of the cup, a paler leaf just in front of the back.
      const inner = hexOf(0xf2f0fa);
      b.loft({
        rings: [
          { p: [0, 0.003, 0.0016], rx: 0.0026, ry: 0.0013 },
          { p: [0, 0.018, 0.0012], rx: 0.0057, ry: 0.0013 },
          { p: [0, 0.031, -0.0006], rx: 0.0048, ry: 0.0011 },
          { p: [0, 0.0375, -0.0024], rx: 0, ry: 0 },
        ],
        seg: 4,
        side: [1, 0, 0],
        face: () => inner,
      });
    },
    0.1,
  );
}

const shared = new Map<string, BufferGeometry>();
function once(key: string, make: () => BufferGeometry): BufferGeometry {
  let g = shared.get(key);
  if (!g) {
    g = make();
    shared.set(key, g);
  }
  return g;
}

/**
 * P11F round two: a wild animal's eye: dark, a thin rim of `rim` round it and a small catchlight up
 * close; far away a dark nub. (animals.ts's `eye` rings it wide, a farm animal's mild look.)
 */
function wildEye(b: RigBuilder, near: boolean, c: V3, normal: V3, r: number, rim: number): void {
  const l = Math.hypot(normal[0], normal[1], normal[2]);
  const n: V3 = [normal[0] / l, normal[1] / l, normal[2] / l];
  if (!near) {
    b.nub(c, [r * 0.8, r * 0.8, r * 0.8], hexOf(EYE_DARK));
    return;
  }
  const ul = Math.hypot(n[2], n[0]) || 1;
  const u: V3 = [n[2] / ul, 0, -n[0] / ul];
  b.dome(c, n, u, r * 1.16, r * 1.18, r * 0.32, 8, 1, hexOf(rim));
  b.dome(c, n, u, r, r * 1.04, r * 0.56, 8, 2, hexOf(EYE_DARK));
  const up: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const hi: V3 = [
    c[0] + (u[0] * 0.32 + up[0] * 0.38) * r + n[0] * r * 0.5,
    c[1] + (u[1] * 0.32 + up[1] * 0.38) * r + n[1] * r * 0.5,
    c[2] + (u[2] * 0.32 + up[2] * 0.38) * r + n[2] * r * 0.5,
  ];
  b.dome(hi, n, u, r * 0.2, r * 0.2, r * 0.06, 6, 1, hexOf(0xfbf8f0));
}
const EYE_DARK = 0x18120f;

/** P11F: the shared stick at a make (one geometry for every kind, so one draw). */
export function wildStick(level: AnimalLevel): BufferGeometry {
  return once(`stick:${level}`, () => stick(level));
}

/** P11F: the shared ear at a make. */
export function wildEar(level: AnimalLevel): BufferGeometry {
  return once(`ear:${level}`, () => ear(level));
}

// ---------------------------------------------------------------- the rabbit

/** The rabbit's skeleton (body frame, scale 1): where its parts hang, read by wildMotion.ts. */
export const RABBIT = {
  /** The neck the head turns about. */
  neck: [0, 0.064, 0.05] as V3,
  /** The left ear's root on the head (mirrored for the right). */
  ear: [0.0068, 0.0875, 0.059] as V3,
  /** The left shoulder, the arm's and forearm's lengths. */
  shoulder: [0.016, 0.043, 0.031] as V3,
  arm: 0.022,
  forearm: 0.028,
  /** The left knee (inside the haunch), the shank's and the hind foot's lengths, the hock's height when flat. */
  knee: [0.027, 0.026, -0.018] as V3,
  shank: 0.05,
  foot: 0.048,
  heel: 0.0055,
  /** The scut's root. */
  tail: [0, 0.06, -0.072] as V3,
  /** The forepaw's and the hind toe's standing places (left). */
  paw: [0.015, 0.0045, 0.042] as V3,
  toe: [0.03, 0.0055, -0.013] as V3,
  /** Where it sits back to sit up: the haunch's bottom. */
  seat: [0, 0.012, -0.048] as V3,
  /** A wild rabbit's sandy gray-buff, and its pale belly, nape and throat. */
  fur: 0xcab393,
  light: 0xfcf9f3,
};

/** The rabbit's three wild coats, as tints on its parts (agouti, a grayer one, a sandy one). */
export const RABBIT_COATS: readonly number[] = [0xffffff, 0xe4e6ee, 0xfff2dc];

function rabbit(level: AnimalLevel): WildArt {
  const R = RABBIT;
  const tints: Tints = { fur: R.fur, light: R.light };
  const body = wpart(level, tints, (b) => {
    // The arched back high over the loins, the round haunch, the chest smaller and lower.
    // P11F round two: shorter and rounder, a compact loaf with the arch highest over the hips.
    b.loft({
      rings: [
        { p: [0, 0.05, -0.079], rx: 0, ry: 0 },
        { p: [0, 0.051, -0.0745], rx: 0.019, ry: 0.024 },
        { p: [0, 0.051, -0.063], rx: 0.03, ry: 0.037 },
        { p: [0, 0.051, -0.043], rx: 0.034, ry: 0.042 },
        { p: [0, 0.05, -0.019], rx: 0.0315, ry: 0.0385 },
        { p: [0, 0.048, 0.005], rx: 0.0275, ry: 0.034 },
        { p: [0, 0.047, 0.027], rx: 0.0235, ry: 0.03 },
        { p: [0, 0.053, 0.045], rx: 0.017, ry: 0.022 },
        { p: [0, 0.059, 0.057], rx: 0.012, ry: 0.016 },
        { p: [0, 0.062, 0.064], rx: 0, ry: 0 },
      ],
      seg: 10,
      // The thighs swell the haunch's lower sides (in the skin, so no seam), the knee up by the flank.
      radial: (u, a) => {
        const aa = Math.abs(a > Math.PI ? a - Math.PI * 2 : a);
        const thigh = ss(0.04, 0.2, u) * ss(0.5, 0.3, u) * ss(0.9, 1.6, aa) * ss(2.75, 2.1, aa);
        return 1 - 0.1 * ss(2.4, 3.14, aa) + 0.17 * thigh;
      },
      tint: (n, p) => ({
        // A pale belly and chest, the nape behind the head pale too.
        t: Math.max(
          ss(-0.3, -0.75, n[1]),
          ss(0.4, 0.85, n[2]) * ss(0.3, -0.2, n[1]) * 0.7,
          ss(0.036, 0.05, p[2]) * ss(0.2, 0.7, n[1]) * 0.8,
        ),
        shade: 1 - 0.1 * ss(0.4, 0.95, n[1]),
      }),
    });
  });
  const head = wpart(level, tints, (b, near) => {
    // The skull along its line from the back of the head to the nose, a little nose-down.
    const back: V3 = [0, 0.084, 0.045];
    const nose: V3 = [0, 0.0615, 0.101];
    const at = (u: number, dy = 0): V3 => [
      0,
      back[1] + (nose[1] - back[1]) * u + dy,
      back[2] + (nose[2] - back[2]) * u,
    ];
    b.loft({
      rings: [
        { p: at(0), rx: 0, ry: 0 },
        { p: at(0.08), rx: 0.0112, ry: 0.0122 },
        { p: at(0.3), rx: 0.0162, ry: 0.0172 },
        { p: at(0.55, -0.001), rx: 0.0152, ry: 0.0152 },
        { p: at(0.78, -0.0015), rx: 0.011, ry: 0.0116 },
        { p: at(0.93, -0.001), rx: 0.0072, ry: 0.0076 },
        { p: at(1, -0.0005), rx: 0, ry: 0 },
      ],
      seg: near ? 8 : 9,
      tint: (n) => ({ t: ss(-0.25, -0.75, n[1]) * 0.85 }),
    });
    // Full cheeks below the eyes, the whisker pads either side of the split lip, the nose.
    for (const s of [-1, 1]) {
      b.ellipsoid([s * 0.0085, 0.0695, 0.071], [0.0085, 0.0095, 0.012], 6, 3, () => SOFT);
      if (near) b.ellipsoid([s * 0.0046, 0.0628, 0.0925], [0.0056, 0.005, 0.0058], 5, 2, () => LIGHT);
      wildEye(b, near, [s * 0.0147, 0.0778, 0.0712], [s * 0.85, 0.36, 0.28], 0.0052, 0xc9b28c);
    }
    b.ellipsoid([0, 0.0652, 0.0995], [0.0034, 0.0026, 0.0022], 5, 2, () => hexOf(0x6e4c46));
    // The nape's pale patch where the ears join.
    b.ellipsoid([0, 0.0835, 0.053], [0.0095, 0.0065, 0.0085], 5, 2, () => LIGHT);
  });
  const foot = wpart(
    level,
    tints,
    (b, near) => {
      // From the hock (the heel, at the origin) forward to the toes, the sole flat and pale.
      b.loft({
        // P11F round two: a long flat furred paw, wide at the toes, pale underneath and at the toes.
        rings: [
          { p: [0, 0.001, -0.0075], rx: 0, ry: 0 },
          { p: [0, 0.001, -0.0045], rx: 0.0068, ry: 0.0068 },
          { p: [0, 0.0002, 0.008], rx: 0.0088, ry: 0.006 },
          { p: [0, -0.0006, 0.026], rx: 0.0108, ry: 0.0046 },
          { p: [0, -0.001, 0.039], rx: 0.0106, ry: 0.0039 },
          { p: [0, -0.0012, 0.047], rx: 0.0072, ry: 0.0031 },
          { p: [0, -0.0013, 0.051], rx: 0, ry: 0 },
        ],
        seg: near ? 10 : 6,
        radial: (_u, a) => 1 - 0.25 * ss(2.0, 3.14, Math.abs(a > Math.PI ? a - Math.PI * 2 : a)),
        tint: (n, p) => ({ t: Math.max(ss(0.1, -0.5, n[1]), 0.75 * ss(0.034, 0.048, p[2])) }),
      });
    },
    0.005,
    1,
  );
  return {
    body,
    head,
    hips: [
      [R.shoulder[0], R.shoulder[1], R.shoulder[2]],
      [-R.shoulder[0], R.shoulder[1], R.shoulder[2]],
      [R.knee[0], R.knee[1], R.knee[2]],
      [-R.knee[0], R.knee[1], R.knee[2]],
    ],
    neck: R.neck,
    shoulder: [0, 0, 0],
    stride: 0.22,
    shadow: 0.08,
    parts: { body, head, foot, ear: wildEar(level), stick: wildStick(level) },
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- the deer

/** The deer's skeleton (body frame, scale 1). */
export const DEER = {
  neck: [0, 0.36, 0.075] as V3,
  /** The left ear's root on the head. */
  ear: [0.021, 0.557, 0.234] as V3,
  /** The left antler's burr on the head. */
  antler: [0.014, 0.57, 0.252] as V3,
  tail: [0, 0.418, -0.206] as V3,
  fur: 0xa5633c,
  light: 0xf1e8da,
  /** A winter coat (gray-brown), as a tint over the summer's foxy red (r, g, b; past 1 is allowed). */
  winter: [0.78, 1.0, 1.28] as V3,
  antlerColor: 0x8a7258,
};

/** The deer's barrel, rump to chest. */
const DEER_BARREL = [
  // P11F round two: the rump a little higher than the withers, the chest deep, the belly tucked.
  { p: [0, 0.41, -0.214] as V3, rx: 0, ry: 0 },
  { p: [0, 0.41, -0.2] as V3, rx: 0.038, ry: 0.046 },
  { p: [0, 0.398, -0.17] as V3, rx: 0.055, ry: 0.07 },
  { p: [0, 0.39, -0.115] as V3, rx: 0.056, ry: 0.07 },
  { p: [0, 0.38, -0.03] as V3, rx: 0.057, ry: 0.079 },
  { p: [0, 0.368, 0.06] as V3, rx: 0.056, ry: 0.09 },
  { p: [0, 0.372, 0.125] as V3, rx: 0.047, ry: 0.078 },
  { p: [0, 0.385, 0.163] as V3, rx: 0.035, ry: 0.06 },
  { p: [0, 0.395, 0.185] as V3, rx: 0, ry: 0 },
];

/** A point on the barrel at `z` and the angle `a` round it from the top (+ to the left), with its normal. */
function onBarrel(z: number, a: number): [V3, V3] {
  let i = 1;
  while (i < DEER_BARREL.length - 2 && DEER_BARREL[i + 1]!.p[2] < z) i++;
  const r0 = DEER_BARREL[i]!;
  const r1 = DEER_BARREL[i + 1]!;
  const t = Math.min(1, Math.max(0, (z - r0.p[2]) / (r1.p[2] - r0.p[2])));
  const y = r0.p[1] + (r1.p[1] - r0.p[1]) * t;
  const rx = r0.rx + (r1.rx - r0.rx) * t;
  const ry = r0.ry + (r1.ry - r0.ry) * t;
  const n: V3 = [Math.sin(a) / Math.max(rx, 1e-3), Math.cos(a) / Math.max(ry, 1e-3), 0];
  const l = Math.hypot(n[0], n[1]);
  return [
    [Math.sin(a) * rx, y + Math.cos(a) * ry, z],
    [n[0] / l, n[1] / l, 0],
  ];
}

/** A fawn's spots: two broken rows along each side of the back (points on the barrel, normals). */
export const DEER_SPOTS: [V3, V3][] = (() => {
  const out: [V3, V3][] = [];
  for (const s of [-1, 1])
    for (const [a, zs] of [
      [0.42, [-0.15, -0.08, -0.01, 0.06]],
      [0.8, [-0.07]],
    ] as const)
      for (const z of zs) out.push(onBarrel(z + (s > 0 ? 0 : 0.012), s * a));
  return out;
})();

function deer(level: AnimalLevel): WildArt {
  const D = DEER;
  const tints: Tints = { fur: D.fur, light: D.light };
  const dark = 0x2a221c;
  const body = wpart(level, tints, (b) => {
    // A slim deep barrel, the withers a touch above the croup; the white rump patch (the target).
    b.loft({
      rings: DEER_BARREL,
      seg: 10,
      radial: (u, a) => {
        // A tucked-up flank behind the ribs, the belly's line rising to the loins; the haunch and
        // the shoulder swelling the sides above the legs.
        const aa = Math.abs(a > Math.PI ? a - Math.PI * 2 : a);
        const bottom = ss(2.2, 3.14, aa);
        const side = ss(0.6, 1.3, aa) * ss(2.5, 1.8, aa);
        const haunch = ss(0.06, 0.16, u) * ss(0.36, 0.22, u);
        const shoulder = ss(0.6, 0.7, u) * ss(0.88, 0.76, u);
        return 1 - bottom * 0.24 * ss(0.12, 0.24, u) * ss(0.55, 0.36, u) + 0.09 * side * (haunch + shoulder);
      },
      tint: (n, p) => ({
        t: Math.max(ss(-0.5, -0.88, n[1]), ss(-0.15, -0.2, p[2]) * ss(0.15, -0.35, n[1] - n[2] * 0.7 - 0.45)),
        shade: 1 - 0.14 * ss(0.5, 0.92, n[1]),
      }),
    });
    // The scut of a tail on the rump.
    b.ellipsoid([0, 0.416, -0.213], [0.012, 0.016, 0.01], 6, 3, () => LIGHT);
  });
  const head = wpart(level, tints, (b, near) => {
    // The neck up and forward from the shoulders (its base inside the body), then the head: the
    // forehead, a fine muzzle with the white chin and black nose and lip line.
    b.loft({
      rings: [
        { p: [0, 0.345, 0.07], rx: 0.05, ry: 0.095 },
        { p: [0, 0.395, 0.13], rx: 0.043, ry: 0.07 },
        { p: [0, 0.442, 0.17], rx: 0.035, ry: 0.051 },
        { p: [0, 0.484, 0.197], rx: 0.03, ry: 0.04 },
        { p: [0, 0.53, 0.214], rx: 0.026, ry: 0.033 },
      ],
      seg: 7,
      tint: (n) => ({ t: 0.75 * ss(0.3, 0.8, n[2] - n[1] * 0.5) }),
    });
    b.loft({
      rings: [
        { p: [0, 0.555, 0.197], rx: 0, ry: 0 },
        { p: [0, 0.552, 0.207], rx: 0.024, ry: 0.025 },
        { p: [0, 0.544, 0.236], rx: 0.03, ry: 0.031 },
        { p: [0, 0.528, 0.272], rx: 0.0205, ry: 0.022 },
        { p: [0, 0.514, 0.298], rx: 0.0135, ry: 0.0145 },
        { p: [0, 0.509, 0.31], rx: 0.0095, ry: 0.0095 },
        { p: [0, 0.508, 0.316], rx: 0, ry: 0 },
      ],
      seg: 8,
      tint: (n, p) => ({ t: ss(0.29, 0.306, p[2]) * ss(0.2, -0.4, n[1]) }),
    });
    b.ellipsoid([0, 0.5105, 0.3115], [0.0092, 0.0082, 0.0062], 6, 3, () => hexOf(dark));
    for (const s of [-1, 1]) {
      wildEye(b, near, [s * 0.0262, 0.543, 0.254], [s * 0.88, 0.25, 0.4], 0.0072, 0xb89a78);
      // The dark brow stripe from the eye to the nose (a roe's muzzle band), up close.
      if (near) b.ellipsoid([s * 0.0135, 0.522, 0.288], [0.0055, 0.006, 0.012], 5, 3, () => hexOf(0x5a3a28));
    }
  });
  // Long fine legs: the foreleg's knee forward, the hind's hock high and back.
  const fore = { upper: 0.15, lower: 0.168, bend: 1 as const, rest: [0.1, -0.05] as [number, number] };
  const hind = { upper: 0.165, lower: 0.178, bend: -1 as const, rest: [-0.44, 0.18] as [number, number] };
  const legs: QuadLegs = [
    quadLeg({ x: 0.034, z: 0.11, ...fore }),
    quadLeg({ x: -0.034, z: 0.11, ...fore }),
    quadLeg({ x: 0.036, z: -0.13, ...hind }),
    quadLeg({ x: -0.036, z: -0.13, ...hind }),
  ];
  const hoof = 0x221c18;
  const limbs = quadLimbs(
    level,
    tints,
    legs,
    // P11F round two: a muscled shoulder and forearm, a thigh and gaskin; fine below knee and hock.
    { top: 0.024, depth: 1.3, joint: 0.0098, shank: 0.0058, foot: 'cloven', footColor: hoof, footR: 0.0078 },
    { top: 0.032, depth: 1.55, joint: 0.0108, shank: 0.0062, foot: 'cloven', footColor: hoof, footR: 0.0078 },
  );
  const parts: WildArt['parts'] = {
    body,
    head,
    ear: wildEar(level),
    stick: wildStick(level),
    upper: limbs.upperFore,
    upperHind: limbs.upperHind,
    lower: limbs.lower,
  };
  return {
    body,
    head,
    hips: legs.map((l) => [l.pivot[0], l.pivot[1], l.pivot[2]] as V3),
    neck: D.neck,
    shoulder: [0, 0, 0],
    stride: 0.36,
    shadow: 0.2,
    parts,
    legs,
    limbs,
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- the fox

/** The fox's skeleton (body frame, scale 1). */
export const FOX = {
  neck: [0, 0.17, 0.085] as V3,
  /** The brush's root. */
  tail: [0, 0.157, -0.098] as V3,
  /** Its legs: pivots (left), and the bones. */
  fore: [0.027, 0.12, 0.066] as V3,
  hind: [0.029, 0.125, -0.064] as V3,
  foreBones: [0.06, 0.068] as [number, number],
  hindBones: [0.07, 0.072] as [number, number],
  fur: 0xc8642c,
  light: 0xf1e6d4,
  /** The legs' black stockings and the upper legs' darker red. */
  stocking: 0x2e2420,
  thigh: 0xb4582a,
  /** How far the head's shapes were moved back (P11F round two shortened the fox). */
  headBack: 0.035,
};

function fox(level: AnimalLevel): WildArt {
  const F = FOX;
  const tints: Tints = { fur: F.fur, light: F.light };
  const dark = 0x2c2220;
  const body = wpart(level, tints, (b) => {
    // P11F round two: a body about one and a half times its legs' height, the chest deep and
    // narrow, a waist, the haunch and the shoulders swelling the sides; a white throat and chest.
    b.loft({
      rings: [
        { p: [0, 0.156, -0.108], rx: 0, ry: 0 },
        { p: [0, 0.156, -0.098], rx: 0.024, ry: 0.029 },
        { p: [0, 0.155, -0.077], rx: 0.033, ry: 0.04 },
        { p: [0, 0.158, -0.047], rx: 0.028, ry: 0.034 },
        { p: [0, 0.153, -0.012], rx: 0.029, ry: 0.043 },
        { p: [0, 0.147, 0.026], rx: 0.031, ry: 0.053 },
        { p: [0, 0.152, 0.057], rx: 0.03, ry: 0.051 },
        { p: [0, 0.166, 0.084], rx: 0.025, ry: 0.04 },
        { p: [0, 0.184, 0.1], rx: 0.018, ry: 0.028 },
        { p: [0, 0.195, 0.108], rx: 0, ry: 0 },
      ],
      seg: 10,
      radial: (u, a) => {
        const aa = Math.abs(a > Math.PI ? a - Math.PI * 2 : a);
        const side = ss(0.7, 1.4, aa) * ss(2.6, 1.9, aa);
        const haunch = ss(0.05, 0.18, u) * ss(0.38, 0.24, u);
        const shoulder = ss(0.52, 0.64, u) * ss(0.84, 0.7, u);
        return 1 + 0.14 * side * (haunch + shoulder);
      },
      tint: (n, p) => ({
        t: Math.max(ss(-0.55, -0.9, n[1]) * 0.8, ss(0.03, 0.08, p[2]) * ss(0.2, -0.45, n[1])),
        shade: 1 - 0.12 * ss(0.5, 0.95, n[1]),
      }),
    });
  });
  const head = wpart(level, tints, (b, near) => {
    // A broad skull, a fine pointed muzzle, white cheeks and lip, tall ears with black backs.
    b.loft({
      rings: [
        { p: [0, 0.213, 0.128], rx: 0, ry: 0 },
        { p: [0, 0.214, 0.136], rx: 0.026, ry: 0.026 },
        { p: [0, 0.212, 0.158], rx: 0.036, ry: 0.032 },
        { p: [0, 0.205, 0.186], rx: 0.029, ry: 0.026 },
        { p: [0, 0.197, 0.214], rx: 0.016, ry: 0.016 },
        { p: [0, 0.193, 0.238], rx: 0.0095, ry: 0.0095 },
        { p: [0, 0.192, 0.249], rx: 0, ry: 0 },
      ],
      seg: near ? 8 : 10,
      tint: (n, p) => ({
        t: Math.max(
          ss(0.16, 0.19, p[2]) * ss(0.25, -0.25, n[1]),
          ss(-0.35, -0.75, n[1]) * ss(0.15, 0.17, p[2]),
        ),
      }),
    });
    // The neck's join, under the head and back into the body.
    // With a ruff: fuller where the neck leaves the shoulders, white below.
    b.loft({
      rings: [
        { p: [0, 0.158, 0.098], rx: 0.03, ry: 0.038 },
        { p: [0, 0.178, 0.12], rx: 0.033, ry: 0.038 },
        { p: [0, 0.196, 0.143], rx: 0.027, ry: 0.029 },
        { p: [0, 0.206, 0.162], rx: 0.02, ry: 0.021 },
      ],
      seg: 6,
      tint: (n) => ({ t: ss(0.1, -0.45, n[1]) }),
    });
    b.ellipsoid([0, 0.194, 0.2465], [0.0072, 0.0064, 0.006], 6, 3, () => hexOf(dark));
    for (const s of [-1, 1]) {
      const bx = s * 0.02;
      b.loft({
        rings: [
          { p: [bx, 0.226, 0.15], rx: 0.0145, ry: 0.006 },
          { p: [bx * 1.2, 0.248, 0.147], rx: 0.011, ry: 0.005 },
          { p: [bx * 1.32, 0.27, 0.144], rx: 0.006, ry: 0.0035 },
          { p: [bx * 1.38, 0.283, 0.142], rx: 0, ry: 0 },
        ],
        seg: 6,
        side: [1, 0, 0],
        // Black behind, red in front, the tip dark.
        face: (i, _j, ang) => (i >= 2 || Math.cos(ang) < -0.2 ? hexOf(dark) : FUR),
      });
      if (near) b.ellipsoid([bx * 1.2, 0.244, 0.1515], [0.0075, 0.011, 0.002], 5, 3, () => hexOf(0xeadccc));
      wildEye(b, near, [s * 0.019, 0.217, 0.186], [s * 0.6, 0.35, 0.72], 0.0047, 0xc89048);
    }
  });
  head.translate(0, 0, -F.headBack);
  const brush = wpart(
    level,
    tints,
    (b) => {
      // From its root at the origin back along -z: full, a little drooping, the tip white.
      b.loft({
        rings: [
          { p: [0, 0.002, 0.006], rx: 0, ry: 0 },
          { p: [0, 0, 0], rx: 0.014, ry: 0.015 },
          { p: [0, -0.008, -0.05], rx: 0.03, ry: 0.032 },
          { p: [0, -0.018, -0.105], rx: 0.034, ry: 0.034 },
          { p: [0, -0.028, -0.15], rx: 0.026, ry: 0.026 },
          { p: [0, -0.034, -0.178], rx: 0.012, ry: 0.012 },
          { p: [0, -0.036, -0.19], rx: 0, ry: 0 },
        ],
        seg: 7,
        tint: (_n, p) => ({ t: ss(-0.148, -0.165, p[2]), shade: 1 - 0.12 * ss(-0.08, -0.13, p[2]) }),
      });
    },
    0.15,
  );
  // Legs a little flexed at rest, so a trot sweeps a fox's long reach.
  const fore = {
    upper: F.foreBones[0],
    lower: F.foreBones[1],
    bend: 1 as const,
    rest: [0.3, -0.25] as [number, number],
  };
  const hind = {
    upper: F.hindBones[0],
    lower: F.hindBones[1],
    bend: -1 as const,
    rest: [-0.5, 0.3] as [number, number],
  };
  const legs: QuadLegs = [
    quadLeg({ x: F.fore[0], z: F.fore[2], ...fore }),
    quadLeg({ x: -F.fore[0], z: F.fore[2], ...fore }),
    quadLeg({ x: F.hind[0], z: F.hind[2], ...hind }),
    quadLeg({ x: -F.hind[0], z: F.hind[2], ...hind }),
  ];
  return {
    body,
    head,
    hips: legs.map((l) => [l.pivot[0], l.pivot[1], l.pivot[2]] as V3),
    neck: F.neck,
    shoulder: [0, 0, 0],
    stride: 0.26,
    shadow: 0.14,
    parts: { body, head, brush, stick: wildStick(level) },
    legs,
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- the heron

/** The heron's skeleton (body frame, scale 1, standing). */
export const HERON = {
  /** The neck's base on the breast, and its three bones' lengths (to the head's joint). */
  neckBase: [0, 0.338, 0.05] as V3,
  neckBones: [0.07, 0.07, 0.066] as [number, number, number],
  /** The head's joint (the top of the neck) and the head's length to the bill's tip. */
  head: [0, 0.49, 0.062] as V3,
  /** The left knee (under the belly), the tibia's and the tarsus's lengths, a toe's. */
  knee: [0.022, 0.29, -0.01] as V3,
  tibia: 0.135,
  tarsus: 0.165,
  toe: 0.036,
  /** The left shoulder, the arm's and the hand's spans. */
  shoulder: [0.04, 0.34, 0.01] as V3,
  arm: 0.2,
  hand: 0.24,
  gray: 0x9aa0a6,
  light: 0xe8e6e0,
  dark: 0x2a2a2e,
  leg: 0x8f8258,
  neckColor: 0xdcdad4,
};

function heron(level: AnimalLevel): WildArt {
  const H = HERON;
  const tints: Tints = { fur: H.gray, light: H.light };
  const dark = H.dark;
  const body = wpart(level, tints, (b) => {
    // A long hunched body, the folded wings over the back and flanks, the gray mantle, the pale
    // breast's plumes hanging, the tail short under the wingtips.
    b.loft({
      rings: [
        { p: [0, 0.262, -0.205], rx: 0, ry: 0 },
        { p: [0, 0.27, -0.18], rx: 0.022, ry: 0.016 },
        { p: [0, 0.282, -0.12], rx: 0.043, ry: 0.036 },
        { p: [0, 0.3, -0.04], rx: 0.056, ry: 0.058 },
        { p: [0, 0.318, 0.02], rx: 0.05, ry: 0.058 },
        { p: [0, 0.335, 0.06], rx: 0.034, ry: 0.044 },
        { p: [0, 0.345, 0.082], rx: 0, ry: 0 },
      ],
      seg: 10,
      tint: (n, p) => ({
        t: 0.85 * ss(-0.01, 0.06, p[2]) * ss(0.35, -0.35, n[1]),
        shade: 1 - 0.16 * ss(-0.08, -0.17, p[2]),
      }),
    });
    // The folded wings' dark primaries lying along the back to the tail.
    for (const s of [-1, 1])
      b.loft({
        rings: [
          { p: [s * 0.036, 0.312, -0.06], rx: 0, ry: 0 },
          { p: [s * 0.036, 0.302, -0.1], rx: 0.012, ry: 0.016 },
          { p: [s * 0.026, 0.284, -0.17], rx: 0.009, ry: 0.011 },
          { p: [s * 0.014, 0.27, -0.22], rx: 0, ry: 0 },
        ],
        seg: 6,
        side: [1, 0, 0],
        face: () => hexOf(0x4a4c52),
      });
    // The breast's hanging plumes.
    b.loft({
      rings: [
        { p: [0, 0.33, 0.055], rx: 0.02, ry: 0.012 },
        { p: [0, 0.305, 0.058], rx: 0.024, ry: 0.012 },
        { p: [0, 0.27, 0.048], rx: 0.014, ry: 0.008 },
        { p: [0, 0.255, 0.04], rx: 0, ry: 0 },
      ],
      seg: 6,
      side: [1, 0, 0],
      face: () => LIGHT,
    });
  });
  const head = wpart(
    level,
    tints,
    (b, near) => {
      // In the head's own frame (the top of the neck at the origin, looking +z): the throat, a
      // narrow head with the black crown stripe and plume, and the long yellow dagger of a bill.
      b.loft({
        rings: [
          { p: [0, -0.012, -0.006], rx: 0.0125, ry: 0.012 },
          { p: [0, 0.002, 0.002], rx: 0.0135, ry: 0.0135 },
          { p: [0, 0.008, 0.014], rx: 0.0145, ry: 0.014 },
          { p: [0, 0.008, 0.03], rx: 0.0115, ry: 0.0115 },
          { p: [0, 0.006, 0.041], rx: 0.0075, ry: 0.0085 },
          { p: [0, 0.006, 0.046], rx: 0, ry: 0 },
        ],
        seg: 8,
        tint: () => ({ t: 1 }),
        face: (i, _j, ang) =>
          i >= 1 &&
          i <= 3 &&
          Math.abs(ang - Math.PI / 2) > 1.05 &&
          Math.abs(ang - Math.PI * 1.5) > 1.05 &&
          Math.cos(ang) > 0.55
            ? hexOf(dark)
            : undefined,
      });
      b.tube(
        [
          [0, 0.005, 0.038],
          [0, 0.0035, 0.07],
          [0, 0.001, 0.1],
          [0, -0.001, 0.118],
        ],
        [0.0062, 0.0045, 0.0026, 0],
        near ? 6 : 4,
        hexOf(0xd8a838),
      );
      b.tube(
        [
          [0, 0.017, 0.008],
          [0, 0.017, -0.018],
          [0, 0.008, -0.045],
          [0, 0.0, -0.06],
        ],
        [0.0045, 0.004, 0.0028, 0],
        4,
        hexOf(dark),
      );
      for (const s of [-1, 1])
        eye(b, near, [s * 0.0118, 0.007, 0.026], [s * 0.9, 0.15, 0.4], 0.0036, near ? 0xe8c040 : undefined);
    },
    0.49,
  );
  const wing = wpart(
    level,
    tints,
    (b, near) => {
      // A wing panel from its root at the origin out along +x, the leading edge forward (+z), the
      // trailing edge's feathers scalloped behind, thin; the far end rounded. White: the hand takes
      // the slate of the flight feathers, and the arm the gray, drawn from the wrist in (mirrored),
      // so the two broad roots meet at the wrist and the arm narrows into the body.
      // P11F round two: broad through the arm, then rounding to the tip with the primaries
      // stepping out one past another (a sawtooth on the trailing edge), the leading edge sweeping back.
      const n = near ? 7 : 4;
      const chord = (x: number): number => (x < 0.45 ? 1 : 1 - 0.6 * Math.pow((x - 0.45) / 0.55, 1.4));
      const lead = (x: number): number => (x < 0.62 ? 0 : -0.22 * Math.pow((x - 0.62) / 0.38, 2));
      for (let i = 0; i < n; i++) {
        const x0 = i / n;
        const x1 = (i + 1) / n;
        const xm = (x0 + x1) / 2;
        const hand = xm > 0.5;
        // Each feather's tip at the step's outer corner, the edge drawn in between.
        const back = (x: number, dip: number): number => lead(x) - chord(x) - dip;
        const a: V3 = [x0, 0, lead(x0)];
        const bb: V3 = [x1, 0, lead(x1)];
        const c: V3 = [x1, 0, back(x1, hand ? -0.015 : 0.02)];
        const m: V3 = [xm, 0, back(xm, hand ? 0.04 : 0.09) + (hand ? 0.035 : 0)];
        const d: V3 = [x0, 0, back(x0, hand ? 0 : 0.02) + (hand ? 0.07 : 0)];
        for (const [up, ny] of [
          [0.012, 1],
          [-0.012, -1],
        ] as const) {
          const l = (p: V3): V3 => [p[0], up * (1 - Math.min(1, -p[2] * 1.4)), p[2]];
          b.quad(l(a), l(bb), l(c), l(m), WHITE, [0, ny, 0]);
          b.tri(l(a), l(m), l(d), WHITE, [0, ny, 0]);
        }
      }
    },
    0.34,
  );
  const hips: V3[] = [
    [H.knee[0], H.knee[1], H.knee[2]],
    [-H.knee[0], H.knee[1], H.knee[2]],
  ];
  return {
    body,
    head,
    wing,
    hips,
    neck: H.head,
    shoulder: H.shoulder,
    stride: 0.16,
    shadow: 0.12,
    parts: { body, head, wing, stick: wildStick(level) },
    near: level === 'near',
  };
}

function starling(): WildArt {
  const s = new ShapeBuilder();
  const hex = 0x26262c;
  // A dart: swept wings and a short body, seen from below or afar.
  s.tri([0, 0, 0.08], [0.12, 0, -0.03], [0, 0, -0.02], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [-0.12, 0, -0.03], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [0.12, 0, -0.03], hex, [0, -1, 0]);
  s.tri([0, 0, 0.08], [-0.12, 0, -0.03], [0, 0, -0.02], hex, [0, -1, 0]);
  s.tri([0.025, 0, -0.02], [-0.025, 0, -0.02], [0, 0, -0.08], hex, [0, 1, 0]);
  const body = s.build(false);
  return { body, hips: [], neck: [0, 0, 0], shoulder: [0, 0, 0], stride: 1, shadow: 0, parts: { body } };
}

const BUILD: Record<WildKind, (level: AnimalLevel) => WildArt> = { deer, rabbit, fox, heron, starling };
const built = new Map<string, WildArt>();

/**
 * The parts of one wild animal at a make (P6G: `far`, or `near` up close; the starling has one),
 * built once; the layer clones what it instances.
 */
export function wildArt(kind: WildKind, level: AnimalLevel = 'far'): WildArt {
  const key = `${kind}:${kind === 'starling' ? 'far' : level}`;
  let a = built.get(key);
  if (!a) {
    a = BUILD[kind](level);
    built.set(key, a);
  }
  return a;
}
