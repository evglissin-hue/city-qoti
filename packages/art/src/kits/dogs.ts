// P11G: the dogs and the wolf, remade on a dog's skeleton (moved here from kits/animals.ts, which keeps
// the farm animals and the shared helpers at its top).
//
// Every canine is the same build with its breed's measures: a barrel with a deep chest and a tucked
// belly, the withers its highest point; a neck into a head with a skull, a stop, a muzzle with a nose
// leather and a mouth line, eyes under a brow; ears and a tail of the breed's kind; and four jointed
// legs on the shared bones (quadGait.ts, kits/limbs.ts): a foreleg from the shoulder through the
// elbow to a joint just above the wrist, a hind leg from the hip through the thigh and stifle to the
// hock, and below both the same pastern and paw with toes. The four village breeds (two coats each):
//
//   terrier  small and square, a wire coat with a beard and brows, button ears, a carrot of a tail
//   collie   long in the body, a ruff and feathering, white collar and blaze, semi-prick ears, a low brush
//   spaniel  a domed head with a marked stop, long feathered ears, skirts, a feathered tail held level
//   hound    leggy and deep, a short coat, long thin ears set low, a sabre of a tail with a white tip
//
// The wolf is the same skeleton leaner and longer in the leg, the head long and carried low, big
// upright ears and a brush that hangs.
//
// Facing +z, standing on y 0, tiles. A dog's parts: the body; the head with its neck (it turns about
// `neck`); the ears (near make only; at the far make they are part of the head), turned about
// `earRoot`; the tail about `tailRoot`; and the legs' parts (`quad.limbs`). `poseDog` writes them all
// from a pose (dogMotion.ts) and a look.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Uint8BufferAttribute } from 'three';
import type { V3 } from '../geometry';
import { PAINT, type Channel, type RigBuilder } from '../rig';
import { quadLeg, type QuadLegs, type QuadPose } from '../quadGait';
import { dogRest, newDogLook, type DogLook } from '../dogMotion';
import { newQuadMatrices, poseQuad, quadLimbs, type QuadLimbs, type QuadMatrices } from './limbs';
import { eye, hexOf, part, ss, unit, type AnimalArt, type AnimalLevel, type Tints } from './animals';

/** Parts joined in one geometry with the kit attributes (the rig's own are left behind). */
export function join(parts: BufferGeometry[]): BufferGeometry {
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

/**
 * P5E: a dog's parts. P11G: jointed legs (`quad`), the ears as their own part up close, and the
 * old one-piece `leg` kept as the far-off whole leg.
 */
export interface DogArt extends AnimalArt {
  tail: BufferGeometry;
  /** Where the tail joins the body. */
  tailRoot: V3;
  /** Its breed (0 terrier, 1 collie, 2 spaniel, 3 hound; 4 the wolf). */
  breed: number;
  /** P11G: the ears at the near make, turned about `earRoot` (on the head); null at the far make, where the head has them. */
  ears: BufferGeometry | null;
  earRoot: V3;
  quad: { legs: QuadLegs; limbs: QuadLimbs };
}

type Ears = 'semi' | 'button' | 'drop' | 'hound' | 'wolf';
type Tail = 'brush' | 'carrot' | 'feather' | 'sabre' | 'wolf';

interface Breed {
  /** Withers height, body length (chest to buttock) and the ribs' half width, tiles. */
  H: number;
  L: number;
  W: number;
  /** The chest's floor and the loin's floor (the tuck), as shares of H. */
  deep: number;
  tuck: number;
  /** The neck's length (share of H), its rise from level (rad) and its thickness (share of W). */
  neck: [len: number, rise: number, thick: number];
  /** The head: its length (tiles), the skull's half width and half height, the stop's drop, the muzzle's half width and depth (shares of the length), and its tilt (rad, + nose down). */
  head: number;
  skull: [w: number, h: number];
  stop: number;
  muzzle: [w: number, d: number];
  tilt: number;
  ears: Ears;
  tail: Tail;
  /** The tail's length (share of H). */
  tailLen: number;
  /** A wire coat (a rough outline, a beard, brows) or feathering (a skirt, fringes, a ruff). */
  wire: boolean;
  feather: number;
  /** The coats: [coat, light, dark]. */
  coats: [number, number, number][];
}

/** The four village breeds, two coats each (DOG_VARIANTS in all), and the wolf (three coats) last. */
const BREEDS: Breed[] = [
  // A wiry little terrier, tan with a grizzled saddle, or gray.
  {
    H: 0.1,
    L: 0.096,
    W: 0.023,
    deep: 0.46,
    tuck: 0.58,
    neck: [0.3, 1.0, 0.86],
    head: 0.038,
    skull: [0.25, 0.2],
    stop: 0.02,
    muzzle: [0.2, 0.19],
    tilt: 0.06,
    ears: 'button',
    tail: 'carrot',
    tailLen: 0.42,
    wire: true,
    feather: 0,
    coats: [
      [0xc49a64, 0xe6d6b8, 0x4e4034],
      [0x8e8982, 0xd4cec4, 0x46423e],
    ],
  },
  // A sheepdog, black and white or red and white.
  {
    H: 0.132,
    L: 0.152,
    W: 0.027,
    deep: 0.47,
    tuck: 0.6,
    neck: [0.38, 0.72, 1.0],
    head: 0.056,
    skull: [0.23, 0.2],
    stop: 0.045,
    muzzle: [0.125, 0.11],
    tilt: 0.16,
    ears: 'semi',
    tail: 'brush',
    tailLen: 0.66,
    wire: false,
    feather: 1,
    coats: [
      [0x2e2a28, 0xf3ecdc, 0x1e1a18],
      [0x9a5a34, 0xf3ecdc, 0x5a3420],
    ],
  },
  // A spaniel, liver and white or golden.
  {
    H: 0.12,
    L: 0.13,
    W: 0.028,
    deep: 0.48,
    tuck: 0.58,
    neck: [0.36, 0.75, 0.95],
    head: 0.054,
    skull: [0.25, 0.24],
    stop: 0.08,
    muzzle: [0.14, 0.13],
    tilt: 0.12,
    ears: 'drop',
    tail: 'feather',
    tailLen: 0.46,
    wire: false,
    feather: 1,
    coats: [
      [0x7a4a30, 0xf1e8d8, 0x5a3424],
      [0xd9a860, 0xf3e4c4, 0x9a6a3a],
    ],
  },
  // A long-eared hound, tan with a white chest, or tricolor.
  {
    H: 0.148,
    L: 0.156,
    W: 0.026,
    deep: 0.46,
    tuck: 0.66,
    neck: [0.4, 0.72, 0.85],
    head: 0.066,
    skull: [0.21, 0.21],
    stop: 0.05,
    muzzle: [0.13, 0.13],
    tilt: 0.14,
    ears: 'hound',
    tail: 'sabre',
    tailLen: 0.5,
    wire: false,
    feather: 0,
    coats: [
      [0xc08a4e, 0xf3ecdc, 0x7a5030],
      [0xb07a46, 0xf3ecdc, 0x2e2a28],
    ],
  },
  // The wolf: gray, gray-brown or dark, pale beneath.
  {
    H: 0.19,
    L: 0.205,
    W: 0.03,
    deep: 0.47,
    tuck: 0.64,
    neck: [0.4, 0.5, 1.1],
    head: 0.088,
    skull: [0.24, 0.2],
    stop: 0.035,
    muzzle: [0.12, 0.115],
    tilt: 0.22,
    ears: 'wolf',
    tail: 'wolf',
    tailLen: 0.6,
    wire: false,
    feather: 0.6,
    coats: [
      [0x8a8580, 0xd8d0c2, 0x45403b],
      [0x9a8a78, 0xe0d4c0, 0x4f4337],
      [0x6f6d6c, 0xc8c4bc, 0x34312f],
    ],
  },
];

const WOLF = 4;

/** P5E: how many dog looks there are (breeds times coats). */
export const DOG_VARIANTS = 8;

const NOSE = 0x231c18;
const MOUTH = 0x1e1614;
const FURC: Channel = { hex: 0xffffff, paint: PAINT.fur };
/** Fur between the coat and the light (a grizzle, a fringe), or the coat darkened. */
const mix = (t: number, shade = 1): Channel => ({
  hex: 0xffffff,
  paint: (PAINT.fur + t) as Channel['paint'],
  shade,
});

/** A deterministic ripple for a rough coat's outline, -1 to 1. */
const ripple = (u: number, a: number): number => Math.sin(u * 41 + a * 5) * Math.sin(u * 23 - a * 7 + 1.3);

/** The canine's measures in the body's frame, shared by every part and the pose. */
interface Frame {
  br: Breed;
  breed: number;
  coat: number;
  /** The occiput, the head's forward and up, its length. */
  o: V3;
  f: V3;
  u: V3;
  hl: number;
  /** The muzzle's middle height (head units) under the forehead, after the stop. */
  cyM: number;
  neckBase: V3;
  neckTop: V3;
}

function frameOf(breed: number, coat: number): Frame {
  const br = BREEDS[breed]!;
  const { H, L } = br;
  const [nl, rise] = br.neck;
  const neckBase: V3 = [0, 0.82 * H, 0.34 * L];
  const neckTop: V3 = [0, neckBase[1] + nl * H * Math.sin(rise), neckBase[2] + nl * H * Math.cos(rise)];
  const hl = br.head;
  const f: V3 = [0, -Math.sin(br.tilt), Math.cos(br.tilt)];
  const u: V3 = [0, Math.cos(br.tilt), Math.sin(br.tilt)];
  const o: V3 = [0, neckTop[1] + 0.1 * hl, neckTop[2] - 0.06 * hl];
  const [, sh] = br.skull;
  const cyM = 0.02 + 0.86 * sh - br.stop - br.muzzle[1];
  return { br, breed, coat, o, f, u, hl, cyM, neckBase, neckTop };
}

/** A point of the head from its own measures: along it from the occiput, up, and to the side (head lengths). */
function hp(fr: Frame, s: number, up: number, x = 0): V3 {
  const { o, f, u, hl } = fr;
  return [x * hl, o[1] + (f[1] * s + u[1] * up) * hl, o[2] + (f[2] * s + u[2] * up) * hl];
}

/** A point's place in the head's measures: [along, up, side]. */
function headCoords(fr: Frame, p: V3): V3 {
  const { o, f, u, hl } = fr;
  const d: V3 = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  return [(d[1] * f[1] + d[2] * f[2]) / hl, (d[1] * u[1] + d[2] * u[2]) / hl, d[0] / hl];
}

/** Where the light and the dark lie on the barrel: `t` (0 coat to 1 light) and a shade. */
function bodyMarks(fr: Frame, n: V3, p: V3): { t: number; shade?: number } {
  const { br, breed, coat } = fr;
  const { L, H } = br;
  const z = p[2] / L;
  const y = p[1] / H;
  const under = ss(-0.25, -0.7, n[1]);
  const chest = ss(0.3, 0.46, z) * ss(0.4, -0.2, n[1]);
  const back = ss(0.2, 0.75, n[1]);
  switch (breed) {
    case 0:
      // Tan or gray, a grizzled saddle down the back, the belly paler.
      return { t: under * 0.7 + chest * 0.4, shade: 1 - 0.62 * back * ss(0.5, 0.25, Math.abs(z + 0.04)) };
    case 1:
      // A white chest and belly running up into the collar.
      return { t: Math.max(under * 0.8, chest * ss(0.78, 0.65, y)) };
    case 2:
      // Liver patches on white (a saddle and the rump), or golden with paler feathering.
      if (coat === 0) {
        const patch = back * ss(0.32, 0.18, Math.abs(z + 0.12)) + ss(-0.42, -0.5, z) * ss(-0.2, 0.3, n[1]);
        return { t: 1 - Math.min(1, patch * 1.2) };
      }
      return { t: under * 0.6 + chest * 0.4 };
    case 3:
      // A white chest, belly and legs; the tricolor's black saddle.
      return {
        t: Math.max(under, chest),
        shade: coat === 1 ? 1 - 0.78 * back * ss(0.36, 0.22, Math.abs(z + 0.1)) : 1,
      };
    default:
      // The wolf: pale beneath, a darker saddle.
      return { t: under * 0.9 + chest * 0.7, shade: 1 - 0.3 * back * ss(0.45, 0.2, Math.abs(z + 0.05)) };
  }
}

/** The barrel: rump to chest, the withers its top, a deep chest, a tucked loin. */
function bodyPart(b: RigBuilder, fr: Frame, near: boolean): void {
  const { br } = fr;
  const { H, L, W, deep, tuck } = br;
  // [z (L), top (H), floor (H), half width (W)]
  const rows: [number, number, number, number][] = [
    [-0.5, 0.88, 0.62, 0.66],
    [-0.38, 0.92, 0.57, 0.86],
    [-0.2, 0.93, tuck + 0.02, 0.74],
    [-0.02, 0.95, (tuck + deep) / 2, 0.86],
    [0.14, 0.98, deep - 0.01, 1],
    [0.3, 1, deep, 0.98],
    [0.42, 0.96, deep + 0.04, 0.9],
    [0.52, 0.86, deep + 0.12, 0.7],
  ];
  const rings = [
    { p: [0, 0.75 * H, -0.56 * L] as V3, rx: 0, ry: 0 },
    ...rows.map(([z, t, f, w]) => ({
      p: [0, ((t + f) / 2) * H, z * L] as V3,
      rx: w * W,
      ry: ((t - f) / 2) * H,
    })),
    { p: [0, (0.86 + deep + 0.12) * 0.5 * H, 0.57 * L] as V3, rx: 0, ry: 0 },
  ];
  b.loft({
    rings,
    seg: 8,
    // A wire coat's rough line; a feathered coat's skirt under the belly.
    radial:
      br.wire || br.feather
        ? (u, a) => {
            const below = ss(0.55, 0.95, -Math.cos(a));
            return (
              1 +
              (br.wire ? 0.09 * ripple(u, a) : 0) +
              br.feather *
                0.16 *
                below *
                ss(0.15, 0.4, u) *
                ss(0.85, 0.6, u) *
                (near ? 1 + 0.25 * ripple(u, a) : 1)
            );
          }
        : undefined,
    // Clamped: a share past the light reads as black.
    tint: (n, p) => {
      const m = bodyMarks(fr, n, p);
      return { ...m, t: Math.min(1, Math.max(0, m.t)) };
    },
  });
}

/** The neck from inside the chest up under the skull, and the head: skull, stop, muzzle, nose, mouth, eyes, brows. */
function headPart(b: RigBuilder, fr: Frame, near: boolean, withEars: boolean): void {
  const { br, breed, coat, hl, cyM, neckBase, neckTop } = fr;
  const { W } = br;
  const [, , thick] = br.neck;
  const [sw, sh] = br.skull;
  const [mw, md] = br.muzzle;
  const collie = breed === 1;
  const ruff = collie ? 1.15 : breed === WOLF ? 1.1 : 1;
  const d: V3 = [neckTop[0] - neckBase[0], neckTop[1] - neckBase[1], neckTop[2] - neckBase[2]];
  const at = (k: number, lift = 0): V3 => [0, neckBase[1] + d[1] * k + lift, neckBase[2] + d[2] * k];
  // The budget's weight goes to the face: the neck and the small parts stay coarse at the near make.
  const fine = b.fine;
  b.fine = 1;
  b.loft({
    rings: [
      { p: at(-0.3), rx: 0, ry: 0 },
      { p: at(-0.15), rx: thick * W * 0.78 * ruff, ry: thick * W * 0.85 * ruff },
      { p: at(0.25), rx: thick * W * 0.78 * ruff, ry: thick * W * 0.9 * ruff },
      { p: at(0.7), rx: thick * W * 0.66 * ruff, ry: thick * W * 0.74 * ruff },
      { p: at(1.0, 0.03 * hl), rx: sw * hl * 0.85, ry: sh * hl * 0.85 },
      { p: at(1.3, 0.1 * hl), rx: sw * hl * 0.6, ry: sh * hl * 0.6 },
      { p: at(1.45, 0.12 * hl), rx: 0, ry: 0 },
    ],
    seg: near ? 10 : 7,
    radial: collie || breed === WOLF ? (u, a) => 1 + 0.06 * ripple(u * 2, a) * ss(0.9, 0.4, u) : undefined,
    tint: (n, p) => {
      // The collar: a collie's all round, the others' a pale throat.
      const front = ss(0.1, 0.7, n[2]) * ss(0.4, -0.3, n[1]);
      if (collie) {
        const k = (p[1] - neckBase[1]) / (d[1] || 1);
        return { t: Math.max(front * 0.9, ss(0.2, 0.32, k) * ss(0.62, 0.5, k)) };
      }
      if (breed === 2 && coat === 0) return { t: front * 0.8 };
      if (breed === 0) return { t: front * 0.5, shade: 1 - 0.3 * ss(0.3, 0.8, n[1]) };
      return { t: front * (breed === WOLF ? 0.9 : 1) };
    },
  });
  // The skull to the stop, then the muzzle a step lower, to the nose.
  const cyS = (0.02 + cyM) / 2;
  b.fine = fine;
  b.loft({
    rings: [
      { p: hp(fr, -0.02, 0.02), rx: 0, ry: 0 },
      { p: hp(fr, 0.05, 0.03), rx: sw * 0.8 * hl, ry: sh * 0.8 * hl },
      { p: hp(fr, 0.24, 0.04), rx: sw * hl, ry: sh * hl },
      { p: hp(fr, 0.42, 0.02), rx: sw * 0.84 * hl, ry: sh * 0.86 * hl },
      { p: hp(fr, 0.52, cyS), rx: ((sw * 0.84 + mw) / 2) * hl, ry: ((sh * 0.86 + md) / 2) * hl },
      { p: hp(fr, 0.61, cyM), rx: mw * hl, ry: md * hl },
      { p: hp(fr, 0.8, cyM - 0.005), rx: mw * 0.95 * hl, ry: md * 0.97 * hl },
      { p: hp(fr, 0.95, cyM), rx: mw * (br.wire ? 0.97 : 0.8) * hl, ry: md * (br.wire ? 0.97 : 0.84) * hl },
      {
        p: hp(fr, br.wire ? 0.99 : 1, cyM + md * 0.15),
        rx: br.wire ? mw * 0.5 * hl : 0,
        ry: br.wire ? md * 0.5 * hl : 0,
      },
      ...(br.wire ? [{ p: hp(fr, 1.0, cyM + md * 0.15), rx: 0, ry: 0 }] : []),
    ],
    seg: 7,
    radial: br.wire ? (u, a) => 1 + 0.08 * ripple(u, a) : undefined,
    tint: (n, p) => {
      const [s, up, x] = headCoords(fr, p);
      const muzzle = ss(0.55, 0.68, s);
      const blaze = ss(0.07, 0.03, Math.abs(x)) * ss(0.25, 0.35, s) * ss(0, 0.4, n[1] + n[2] * 0.5);
      const chin = ss(cyM - md * 0.7, cyM - md * 0.95, up) * ss(0.5, 0.6, s);
      switch (breed) {
        case 0:
          return { t: Math.max(muzzle * 0.6, chin), shade: 1 - 0.25 * ss(0.5, 0.2, s) * ss(0.3, 0.8, n[1]) };
        case 1:
          return { t: Math.max(Math.min(1, muzzle * ss(0.2, -0.4, n[1] - 0.2) * 1.1), blaze, chin) };
        case 2:
          return { t: coat === 0 ? Math.max(muzzle, blaze) : Math.max(muzzle * 0.5, chin * 0.5) };
        case 3:
          return { t: Math.max(muzzle * 0.85, blaze * 0.9, chin) };
        default:
          return { t: Math.max(chin * 0.9, muzzle * ss(0.1, -0.5, n[1])) };
      }
    },
  });
  b.fine = 1;
  // The nose leather, and up close its nostrils and a gleam.
  const nose = hp(fr, 0.985, cyM + md * 0.42);
  b.ellipsoid(nose, [mw * 0.62 * hl, md * 0.5 * hl, 0.06 * hl], near ? 7 : 5, near ? 3 : 2, () =>
    hexOf(NOSE),
  );
  if (near) {
    for (const s of [-1, 1])
      b.dome(
        hp(fr, 1.03, cyM + md * 0.38, s * mw * 0.28),
        unit([s * 0.35, 0.1, 1]),
        [1, 0, 0],
        0.022 * hl,
        0.014 * hl,
        0.006 * hl,
        6,
        1,
        hexOf(0x0e0a08),
      );
    b.dome(
      hp(fr, 0.99, cyM + md * 0.78),
      unit([0, 0.8, 0.6]),
      [1, 0, 0],
      0.03 * hl,
      0.018 * hl,
      0.006 * hl,
      6,
      1,
      hexOf(0x7d706a),
    );
    // The mouth's line along each side of the muzzle, from the corner to the chin.
    for (const s of [-1, 1])
      b.tube(
        [
          hp(fr, 0.58, cyM - md * 0.45, s * mw * 0.93),
          hp(fr, 0.8, cyM - md * 0.6, s * mw * 0.95),
          hp(fr, 0.96, cyM - md * 0.6, s * mw * 0.6),
        ],
        [0.005 * hl, 0.006 * hl, 0.004 * hl],
        4,
        hexOf(MOUTH),
      );
  }
  // The eyes at the stop, under a brow.
  for (const s of [-1, 1]) {
    const e = hp(fr, 0.45, 0.04 + 0.28 * sh, s * sw * 0.66);
    eye(b, near, e, [s * 0.62, 0.18, 0.76], 0.042 * hl, breed === 3 || breed === 2 ? 0x6a4a36 : undefined);
    if (near)
      b.ellipsoid(
        hp(fr, 0.43, 0.04 + 0.28 * sh + 0.055, s * sw * 0.64),
        [
          br.wire ? 0.075 * hl : 0.06 * hl,
          br.wire ? 0.05 * hl : 0.025 * hl,
          br.wire ? 0.065 * hl : 0.05 * hl,
        ],
        6,
        3,
        () => (br.wire ? mix(0.6) : FURC),
      );
  }
  // A terrier's beard and whiskered muzzle.
  if (br.wire) {
    b.ellipsoid(hp(fr, 0.83, cyM - md * 0.55), [mw * 1.04 * hl, md * 0.85 * hl, 0.22 * hl], 7, 3, () =>
      mix(0.75),
    );
    if (near)
      for (const s of [-1, 1])
        b.ellipsoid(hp(fr, 0.8, cyM + md * 0.1, s * mw * 0.75), [0.05 * hl, 0.06 * hl, 0.14 * hl], 6, 3, () =>
          mix(0.6),
        );
  }
  if (withEars) earsPart(b, fr, near);
  b.fine = fine;
}

/** The ears, in the head's frame: their kind's shape, each from its root on the skull. */
function earsPart(b: RigBuilder, fr: Frame, near: boolean): void {
  const { br, breed, coat } = fr;
  const [sw, sh] = br.skull;
  const hl = fr.hl;
  const tricolorTan = breed === 3 && coat === 1;
  const outer: Channel = breed === 2 && coat === 0 ? FURC : breed === 0 ? mix(0, 0.72) : FURC;
  const inner = hexOf(breed === WOLF ? 0xb8aa9c : 0xc99b8e);
  for (const s of [-1, 1]) {
    const P = (a: number, up: number, x: number): V3 => hp(fr, a, up, s * x);
    if (br.ears === 'semi' || br.ears === 'wolf' || br.ears === 'button') {
      // Up from the skull, the flat facing forward; a collie's tip folds forward, a terrier's whole flap.
      const wolf = br.ears === 'wolf';
      const button = br.ears === 'button';
      const root = P(0.2, sh * 0.78, sw * 0.62);
      const mid = button
        ? P(0.22, sh * 1.18, sw * 0.86)
        : P(wolf ? 0.16 : 0.18, sh * (wolf ? 1.75 : 1.6), sw * 0.8);
      const tip = button
        ? P(0.36, sh * 0.85, sw * 0.98)
        : wolf
          ? P(0.12, sh * 2.45, sw * 0.86)
          : P(0.3, sh * 1.95, sw * 0.88);
      const w = (wolf ? 0.17 : button ? 0.15 : 0.14) * hl;
      b.loft({
        rings: [
          { p: root, rx: w, ry: 0.025 * hl },
          { p: mid, rx: w * (button ? 0.8 : 0.55), ry: 0.02 * hl },
          { p: tip, rx: 0, ry: 0 },
        ],
        seg: 5,
        side: [1, 0, 0],
        face: () => outer,
      });
      if (near && !button) {
        const f = (p: V3, k: number): V3 => [p[0] * 0.98, p[1] - 0.005 * hl, p[2] + 0.02 * hl * k];
        b.loft({
          rings: [
            { p: f(root, 1.4), rx: w * 0.6, ry: 0.02 * hl },
            { p: f(mid, 1), rx: w * 0.45, ry: 0.016 * hl },
            {
              p: f(
                [tip[0] * 0.96 + mid[0] * 0.04, tip[1] * 0.9 + mid[1] * 0.1, tip[2] * 0.9 + mid[2] * 0.1],
                0.6,
              ),
              rx: 0,
              ry: 0,
            },
          ],
          seg: 4,
          side: [1, 0, 0],
          face: () => inner,
        });
      }
      continue;
    }
    // Hanging ears: from a root on the skull's side, down past the jaw; the flat facing out.
    const hound = br.ears === 'hound';
    const len = hound ? 0.78 : 0.7;
    const root = P(hound ? 0.2 : 0.22, sh * (hound ? 0.35 : 0.6), sw * 0.85);
    const w = (hound ? 0.17 : 0.2) * hl;
    const ch: Channel = tricolorTan
      ? FURC
      : breed === 2 && coat === 0
        ? FURC
        : breed === 2
          ? mix(0.15, 0.85)
          : FURC;
    b.loft({
      rings: [
        { p: root, rx: w * 0.55, ry: 0.03 * hl },
        { p: P(0.24, sh * 0.2, sw * 1.12), rx: w, ry: 0.04 * hl },
        { p: P(0.27, sh * 0.2 - len * 0.55, sw * 1.15), rx: w * (hound ? 0.85 : 1.15), ry: 0.04 * hl },
        {
          p: P(0.28, sh * 0.2 - len * 0.85, sw * (hound ? 1.02 : 1.12)),
          rx: w * (hound ? 0.6 : 0.95),
          ry: 0.035 * hl,
        },
        { p: P(0.29, sh * 0.2 - len, sw * (hound ? 0.95 : 1.05)), rx: 0, ry: 0 },
      ],
      seg: 4,
      side: fr.f,
      radial: !hound && near ? (u, a) => 1 + 0.12 * ss(0.4, 1, u) * ripple(u * 3, a) : undefined,
      face: () => ch,
    });
  }
}

/** Where the ears turn: midway between their roots. */
function earRootOf(fr: Frame): V3 {
  const [, sh] = fr.br.skull;
  const hang = fr.br.ears === 'drop' || fr.br.ears === 'hound';
  return hp(fr, 0.2, sh * (hang ? 0.5 : 0.78));
}

/** The tail from its root (at the origin) back and in its carriage: a brush, a carrot, a feathered flag, a sabre, a wolf's brush. */
function tailPart(b: RigBuilder, fr: Frame, near: boolean): void {
  const { br, breed } = fr;
  const T = br.tailLen * br.H;
  const tip = breed === 1 || breed === 3 ? 1 : 0;
  // The spine of each kind in tail lengths: [z back (-), y up], and its half width and depth.
  const kinds: Record<Tail, [number, number, number, number][]> = {
    brush: [
      [0, 0, 0.07, 0.08],
      [-0.2, -0.22, 0.11, 0.13],
      [-0.32, -0.5, 0.12, 0.14],
      [-0.28, -0.78, 0.1, 0.11],
      [-0.16, -0.94, 0.06, 0.06],
      [-0.08, -0.99, 0, 0],
    ],
    carrot: [
      [0, 0, 0.11, 0.11],
      [-0.12, 0.32, 0.1, 0.1],
      [-0.14, 0.7, 0.07, 0.07],
      [-0.12, 1, 0, 0],
    ],
    feather: [
      [0, 0, 0.06, 0.07],
      [-0.4, 0.03, 0.06, 0.1],
      [-0.75, 0.02, 0.05, 0.12],
      [-1, -0.02, 0, 0],
    ],
    sabre: [
      [0, 0, 0.06, 0.06],
      [-0.32, 0.2, 0.05, 0.05],
      [-0.58, 0.46, 0.042, 0.042],
      [-0.7, 0.72, 0.032, 0.032],
      [-0.68, 0.86, 0, 0],
    ],
    wolf: [
      [0, 0, 0.07, 0.08],
      [-0.25, -0.3, 0.12, 0.13],
      [-0.33, -0.62, 0.13, 0.14],
      [-0.32, -0.88, 0.09, 0.1],
      [-0.3, -1, 0, 0],
    ],
  };
  const spine = kinds[br.tail];
  b.loft({
    rings: spine.map(([z, y, w, h]) => ({ p: [0, y * T, z * T] as V3, rx: w * T, ry: h * T })),
    seg: near ? (br.tail === 'brush' || br.tail === 'wolf' ? 4 : 5) : 7,
    radial:
      br.tail === 'feather' ? (u, a) => 1 + 0.35 * ss(0.2, 0.6, u) * ss(0.5, 1, -Math.cos(a)) : undefined,
    tint: (_n, p) => {
      const along = Math.hypot(p[1], p[2]) / T;
      return {
        t: tip ? ss(0.78, 0.9, along) : breed === 2 ? 0.4 * ss(0.3, 0.8, along) : 0,
        shade: breed === WOLF ? 1 - 0.5 * ss(0.8, 0.95, along) : breed === 0 ? 0.8 : 1,
      };
    },
  });
}

/** A foreleg's upper part: the arm's top in the chest, the elbow behind, the forearm down to the ball above the wrist. */
function foreUpper(b: RigBuilder, fr: Frame, near: boolean, len: number, j: number): void {
  const { H } = fr.br;
  const rows: [number, number, number][] = [
    [0.16 * H, 0, 0],
    [0.1 * H, 0.08 * H, 0.09 * H],
    [-0.05 * H, 0.074 * H, 0.084 * H],
    [-0.13 * H, 0.06 * H, 0.066 * H],
    [-0.25 * H, 0.05 * H, 0.054 * H],
    [-len + j * 0.2, j * 1.02, j * 1.05],
    [-len - j * 0.6, j * 0.75, j * 0.75],
    [-len - j, 0, 0],
  ];
  b.fine = 1;
  const use = near ? rows : [rows[0]!, rows[1]!, rows[3]!, rows[5]!, rows[7]!];
  b.lathe({ rows: use.map(([y, rx, rz]) => ({ y, rx, rz })), seg: near ? 10 : 5 });
  if (!near) return;
  // The point of the elbow, and a feathered breed's fringe down the back of the forearm.
  b.ellipsoid([0, -0.08 * H, -0.055 * H], [0.045 * H, 0.05 * H, 0.04 * H], 6, 3, () => FURC);
  if (fr.br.feather)
    b.loft({
      rings: [
        { p: [0, -0.06 * H, -0.05 * H], rx: 0.025 * H, ry: 0.015 * H },
        { p: [0, -0.16 * H, -0.08 * H], rx: 0.03 * H, ry: 0.035 * H * fr.br.feather },
        { p: [0, -0.27 * H, -0.065 * H], rx: 0.02 * H, ry: 0.02 * H },
        { p: [0, -0.31 * H, -0.05 * H], rx: 0, ry: 0 },
      ],
      seg: 5,
      face: () => mix(fr.breed === 1 ? 1 : 0.35),
    });
}

/** A hind leg's upper part: the thigh's muscle from the hip, the stifle forward, the gaskin back to the hock's ball. */
function hindUpper(b: RigBuilder, fr: Frame, near: boolean, len: number, j: number): void {
  const { H } = fr.br;
  b.fine = 1;
  // A drumstick: broad from the hip, the stifle forward, the gaskin narrowing back to the hock.
  b.loft({
    rings: [
      { p: [0, 0.16 * H, -0.03 * H], rx: 0, ry: 0 },
      { p: [0, 0.07 * H, -0.015 * H], rx: 0.07 * H, ry: 0.14 * H },
      { p: [0, -0.08 * H, 0.02 * H], rx: 0.075 * H, ry: 0.14 * H },
      { p: [0, -0.2 * H, 0.06 * H], rx: 0.058 * H, ry: 0.085 * H },
      { p: [0, -0.29 * H, 0.04 * H], rx: 0.047 * H, ry: 0.055 * H },
      { p: [0, -len + j * 0.4, j * 0.15], rx: j * 1.02, ry: j * 1.08 },
      { p: [0, -len - j * 0.55, 0], rx: j * 0.75, ry: j * 0.75 },
      { p: [0, -len - j * 0.95, 0], rx: 0, ry: 0 },
    ],
    seg: near ? 10 : 5,
  });
  // The breeches: a feathered breed's fur behind the thigh.
  if (near && fr.br.feather)
    b.ellipsoid([0, -0.13 * H, -0.1 * H], [0.06 * H, 0.15 * H, 0.06 * H * fr.br.feather], 6, 3, () =>
      mix(fr.breed === 1 ? 0.25 : 0.3),
    );
}

/**
 * The near make's lower leg: the ball at the joint, the cannon, the pastern, and one paw shaped as a
 * paw (the heel pad behind, the toes in front as shallow grooves across its top), not a stack of beads.
 */
function nearLower(b: RigBuilder, len: number, j: number, k: number, fr: number, sock: number): void {
  const sole = -len;
  const footTop = sole + fr * 1.05;
  const tint = sock
    ? (_n: V3, p: V3) => ({ t: ss(sole + len * (sock + 0.08), sole + len * (sock - 0.08), p[1]) })
    : undefined;
  const rows: [number, number, number][] = [
    [j, 0, 0],
    [j * 0.7, j * 0.72, j * 0.72],
    [0, j * 1.02, j * 1.06],
    [-len * 0.16, k * 1.18, k * 1.28],
    [-len * 0.34, k, k * 1.1],
    [footTop + fr * 0.2, k * 0.95, k * 1.02],
    [footTop - fr * 0.35, k * 0.9, k * 0.95],
    [footTop - fr * 0.6, 0, 0],
  ];
  b.fine = 1;
  b.lathe({ rows: rows.map(([y, rx, rz]) => ({ y, rx, rz })), seg: 10, tint });
  // The paw, heel to toes: rings across it, each resting on the ground.
  const ring = (z: number, w: number, h: number) => ({ p: [0, sole + h, z] as V3, rx: w, ry: h });
  b.loft({
    rings: [
      { p: [0, sole + fr * 0.45, -fr * 0.55] as V3, rx: 0, ry: 0 },
      ring(-fr * 0.42, fr * 0.6, fr * 0.42),
      ring(-fr * 0.05, fr * 0.9, fr * 0.55),
      ring(fr * 0.45, fr * 0.95, fr * 0.46),
      ring(fr * 0.85, fr * 0.78, fr * 0.32),
      { p: [0, sole + fr * 0.22, fr * 1.02] as V3, rx: 0, ry: 0 },
    ],
    seg: 12,
    // Three grooves between four toes over the front half of the top.
    radial: (u, a) => 1 - 0.14 * ss(0.45, 0.7, u) * Math.max(0, Math.cos(a * 8)),
    tint: sock ? () => ({ t: 1 }) : undefined,
  });
}

/** The far make's pastern and paw in one lathe: the shared lower part's toes are lost at that size. */
function farLower(b: RigBuilder, len: number, j: number, k: number, fr: number, sock: number): void {
  const sole = -len;
  const rows: [number, number, number][] = [
    [j, 0, 0],
    [0, j, j],
    [-len * 0.4, k, k * 1.1],
    [sole + fr * 1.2, k * 1.05, k * 1.1],
    [sole + fr * 0.45, fr * 0.85, fr * 1.05],
    [sole, 0, 0],
  ];
  b.fine = 1;
  b.lathe({
    rows: rows.map(([y, rx, rz]) => ({ y, rx, rz })),
    seg: 5,
    tint: sock
      ? (_n, p) => ({ t: ss(sole + len * (sock + 0.08), sole + len * (sock - 0.08), p[1]) })
      : undefined,
  });
}

function canine(breed: number, coat: number, level: AnimalLevel): DogArt {
  const fr = frameOf(breed, coat);
  const br = fr.br;
  const [c, light] = br.coats[coat]!;
  const tints: Tints = { fur: c, light };
  const { H, L, W } = br;
  const near = level === 'near';
  // The bones: a foreleg straight under the shoulder, a hind leg angled at the hock; the same pastern under both.
  const low = 0.2 * H;
  const pivot = 0.6 * H;
  const foreRest: [number, number] = [0.04, -0.03];
  const hindRest: [number, number] = [-0.34, 0.06];
  const fore = {
    upper: (pivot - low * Math.cos(foreRest[1])) / Math.cos(foreRest[0]),
    lower: low,
    bend: 1 as const,
    rest: foreRest,
    swing: [-1.0, 1.75] as [number, number],
    fold: [-0.04, 2.8] as [number, number],
    slide: 0.5,
  };
  const hind = {
    upper: (pivot - low * Math.cos(hindRest[1])) / Math.cos(hindRest[0]),
    lower: low,
    bend: -1 as const,
    rest: hindRest,
    swing: [-1.45, 2.25] as [number, number],
    fold: [-0.04, 2.8] as [number, number],
    slide: 0.4,
  };
  const fx = 0.6 * W;
  const hx = 0.64 * W;
  const legs: QuadLegs = [
    quadLeg({ x: fx, z: 0.3 * L, ...fore }),
    quadLeg({ x: -fx, z: 0.3 * L, ...fore }),
    quadLeg({ x: hx, z: -0.3 * L, ...hind }),
    quadLeg({ x: -hx, z: -0.3 * L, ...hind }),
  ];
  const j = 0.045 * H;
  // White feet on the collie, the spaniel and the hound; the wolf's pale; the terrier's its coat.
  const pale = breed === 1 || breed === 3 || breed === 2 || breed === WOLF;
  const footColor = pale ? light : c;
  const limbs = quadLimbs(
    level,
    tints,
    legs,
    {
      top: 0.075 * H,
      joint: j,
      shank: 0.038 * H,
      foot: 'paw',
      footColor,
      footR: 0.056 * H,
      sock: breed === 1 || breed === 3 ? 0.9 : breed === 2 && coat === 0 ? 0.9 : breed === WOLF ? 0.5 : 0,
    },
    { top: 0.08 * H, joint: j, shank: 0.038 * H, foot: 'paw', footColor },
  );
  const sockOf =
    breed === 1 || breed === 3 ? 0.9 : breed === 2 && coat === 0 ? 0.9 : breed === WOLF ? 0.5 : 0;
  if (near)
    limbs.lower = part(level, { fur: c, light: pale ? light : c }, (b) =>
      nearLower(b, legs[0].lower, j, 0.038 * H, 0.056 * H, sockOf),
    );
  if (!near) {
    const sock =
      breed === 1 || breed === 3 ? 0.9 : breed === 2 && coat === 0 ? 0.9 : breed === WOLF ? 0.5 : 0;
    limbs.lower = part(level, { fur: c, light: pale ? light : c }, (b) =>
      farLower(b, legs[0].lower, j, 0.038 * H, 0.056 * H, sock),
    );
  }
  limbs.upperFore = part(level, tints, (b, n) => foreUpper(b, fr, n, legs[0].upper, j));
  limbs.upperHind = near
    ? part(level, tints, (b, n) => hindUpper(b, fr, n, legs[2].upper, j))
    : limbs.upperFore;
  limbs.built.upperFore = legs[0].upper;
  limbs.built.upperHind = near ? legs[2].upper : legs[0].upper;
  const body = part(level, tints, (b, n) => bodyPart(b, fr, n));
  const head = part(level, tints, (b, n) => headPart(b, fr, n, !near));
  const ears = near ? part(level, tints, (b, n) => earsPart(b, fr, n)) : null;
  const tail = part(level, tints, (b, n) => tailPart(b, fr, n));
  return {
    body,
    head,
    ears,
    tail,
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck: [...fr.neckBase],
    earRoot: earRootOf(fr),
    tailRoot: [0, 0.84 * H, -0.52 * L],
    stride: 2.4 * legs[0].pivot[1],
    pace: 0.5,
    shadow: L * 0.75,
    breed,
    quad: { legs, limbs },
  };
}

/**
 * P11G round two: the scale each breed is drawn at beside the folk (a grown villager stands 0.46
 * tiles), so at the withers a terrier stands 0.10, a spaniel 0.12, a collie 0.155, a hound 0.16.
 */
const BREED_SCALE = [1, 1.17, 1, 1.08];
/** The wolf's, to about 0.2 at the withers. */
export const WOLF_SCALE = 1.05;

/** The scale a dog's look (0 to DOG_VARIANTS - 1) is drawn at. */
export function dogScale(variant: number): number {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  return BREED_SCALE[Math.floor(v / 2)]!;
}

const dogs = new Map<string, DogArt>();

/** P5E: a dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level (P6G), cached. */
export function dogArt(variant: number, level: AnimalLevel = 'far'): DogArt {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  const key = `${v}:${level}`;
  let a = dogs.get(key);
  if (!a) {
    a = canine(Math.floor(v / 2), v % 2, level);
    dogs.set(key, a);
  }
  return a;
}

/** P11G: the number of wolf coats. */
export const WOLF_VARIANTS = 3;

/** P11G: a wolf's parts (the dog's skeleton, leaner and longer in the leg), cached. */
export function wolfArt(variant: number, level: AnimalLevel = 'far'): DogArt {
  const v = ((Math.floor(variant) % WOLF_VARIANTS) + WOLF_VARIANTS) % WOLF_VARIANTS;
  const key = `wolf${v}:${level}`;
  let a = dogs.get(key);
  if (!a) {
    a = canine(WOLF, v, level);
    dogs.set(key, a);
  }
  return a;
}

/** P11G: a posed dog's matrices: the legs' (as any jointed animal's), the body, the head, the ears and the tail. */
export interface DogMatrices extends QuadMatrices {
  ears: Matrix4;
  tail: Matrix4;
}

export function newDogMatrices(): DogMatrices {
  return { ...newQuadMatrices(), ears: new Matrix4(), tail: new Matrix4() };
}

const hips = new Matrix4();
const mA = new Matrix4();
const mB = new Matrix4();

/**
 * P11G: writes a dog's matrices from a pose (dogMotion.ts) and a look on top of `base` (its place on
 * the ground, facing its heading): the hips swung about the shoulders, the legs, the head about the
 * neck, the ears about their roots and the tail about its root.
 */
export function poseDog(
  a: DogArt,
  pose: QuadPose,
  look: DogLook,
  base: Matrix4,
  out: DogMatrices,
): DogMatrices {
  const zs = a.quad.legs[0].pivot[2];
  hips
    .copy(base)
    .multiply(mA.makeTranslation(0, 0, zs))
    .multiply(mB.makeRotationY(-look.hips))
    .multiply(mA.makeTranslation(0, 0, -zs));
  poseQuad(a.quad.legs, a.quad.limbs, pose, hips, out, a.neck, look.headPitch, look.headYaw);
  const [ex, ey, ez] = a.earRoot;
  out.ears
    .copy(out.head)
    .multiply(mA.makeTranslation(ex, ey, ez))
    .multiply(mB.makeRotationX(0.35 * look.ears))
    .multiply(mA.makeTranslation(-ex, -ey, -ez));
  const [tx, ty, tz] = a.tailRoot;
  out.tail
    .copy(out.body)
    .multiply(mA.makeTranslation(tx, ty, tz))
    .multiply(mB.makeRotationY(-look.tailYaw))
    .multiply(mA.makeRotationX(look.tailLift));
  return out;
}

/** All of a posed canine in one geometry (the gallery, portraits, the wolf's far piece). */
function merged(a: DogArt, pose: QuadPose, look: DogLook, legs = true): BufferGeometry {
  const m = poseDog(a, pose, look, new Matrix4(), newDogMatrices());
  const parts: BufferGeometry[] = [a.body.clone().applyMatrix4(m.body), a.head.clone().applyMatrix4(m.head)];
  if (a.ears) parts.push(a.ears.clone().applyMatrix4(m.ears));
  parts.push(a.tail.clone().applyMatrix4(m.tail));
  if (legs)
    for (let i = 0; i < 4; i++) {
      parts.push(a.quad.limbs[i < 2 ? 'upperFore' : 'upperHind'].clone().applyMatrix4(m.upper[i]!));
      parts.push(a.quad.limbs.lower.clone().applyMatrix4(m.lower[i]!));
    }
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** P6G: a dog standing still, all its parts in one geometry (the gallery and portraits). */
export function standingDog(variant: number, level: AnimalLevel = 'far'): BufferGeometry {
  const a = dogArt(variant, level);
  return merged(a, dogRest(a.quad.legs, 'stand'), newDogLook());
}

/**
 * C5E: a wolf from the forest's edge, standing, in one geometry. P11G: the wolf on the dog's skeleton
 * (the agents layer lopes it with its parts: `wolfArt`, and `wolfBody` for the body, head and tail in one).
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const a = wolfArt(variant, 'far');
  return merged(a, dogRest(a.quad.legs, 'stand'), newDogLook());
}

const wolfBodies = new Map<number, BufferGeometry>();

/** P11G: a wolf's body with its head and tail in place (one piece; the legs are posed on their own). */
export function wolfBody(variant: number): BufferGeometry {
  const v = ((Math.floor(variant) % WOLF_VARIANTS) + WOLF_VARIANTS) % WOLF_VARIANTS;
  let g = wolfBodies.get(v);
  if (!g) {
    const a = wolfArt(v, 'far');
    const pose = dogRest(a.quad.legs, 'stand');
    const look = newDogLook();
    look.headPitch = 0.12;
    g = merged(a, pose, look, false);
    wolfBodies.set(v, g);
  }
  return g;
}
