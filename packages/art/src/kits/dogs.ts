// The dogs and the wolf, remade on a dog's skeleton (moved here from kits/animals.ts, which keeps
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
import { quadLeg, type QuadLegs, type QuadPose } from '../quadGait';
import { dogRest, newDogLook, type DogLook } from '../dogMotion';
import { canineBody, canineEars, canineHead, canineLimbs, canineTail, headPoint } from './dogCoat';
import { newQuadMatrices, poseQuad, type QuadLimbs, type QuadMatrices } from './limbs';
import type { AnimalArt, AnimalLevel } from './animals';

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
 * A dog's parts. Jointed legs (`quad`), the ears as their own part up close, and the
 * old one-piece `leg` kept as the far-off whole leg.
 */
export interface DogArt extends AnimalArt {
  tail: BufferGeometry;
  /** Where the tail joins the body. */
  tailRoot: V3;
  /** Its breed (0 terrier, 1 collie, 2 spaniel, 3 hound; 4 the wolf). */
  breed: number;
  /** The ears at the near make, turned about `earRoot` (on the head); null at the far make, where the head has them. */
  ears: BufferGeometry | null;
  earRoot: V3;
  quad: { legs: QuadLegs; limbs: QuadLimbs };
}

type Ears = 'semi' | 'button' | 'drop' | 'hound' | 'wolf';
type Tail = 'brush' | 'carrot' | 'feather' | 'sabre' | 'wolf';

export interface CanineBreed {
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
const BREEDS: CanineBreed[] = [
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

/** How many dog looks there are (breeds times coats). */
export const DOG_VARIANTS = 8;

/** The canine's measures in the body's frame, shared by every part and the pose. */
export interface CanineFrame {
  br: CanineBreed;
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

function frameOf(breed: number, coat: number): CanineFrame {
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

/** Where the ears turn: midway between their roots. */
function earRootOf(fr: CanineFrame): V3 {
  const [, sh] = fr.br.skull;
  const hang = fr.br.ears === 'drop' || fr.br.ears === 'hound';
  return headPoint(fr, 0.2, sh * (hang ? 0.5 : 0.78));
}

function canine(breed: number, coat: number, level: AnimalLevel): DogArt {
  const fr = frameOf(breed, coat);
  const br = fr.br;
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
  const m = { joint: j, shank: 0.038 * H, footR: 0.056 * H };
  const limbs = canineLimbs(fr, level, legs, m);
  limbs.built.upperHind = near ? legs[2].upper : legs[0].upper;
  const body = canineBody(fr, level);
  const head = canineHead(fr, level, !near);
  const ears = near ? canineEars(fr) : null;
  const tail = canineTail(fr, level);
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
 * The scale each breed is drawn at beside the folk (a grown villager stands 0.46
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

/** A dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level, cached. */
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

/** The number of wolf coats. */
export const WOLF_VARIANTS = 3;

/** A wolf's parts (the dog's skeleton, leaner and longer in the leg), cached. */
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

/** A posed dog's matrices: the legs' (as any jointed animal's), the body, the head, the ears and the tail. */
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
 * Writes a dog's matrices from a pose (dogMotion.ts) and a look on top of `base` (its place on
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

/** A dog standing still, all its parts in one geometry (the gallery and portraits). */
export function standingDog(variant: number, level: AnimalLevel = 'far'): BufferGeometry {
  const a = dogArt(variant, level);
  return merged(a, dogRest(a.quad.legs, 'stand'), newDogLook());
}

/**
 * A wolf from the forest's edge, standing, in one geometry. The wolf on the dog's skeleton
 * (the agents layer lopes it with its parts: `wolfArt`, and `wolfBody` for the body, head and tail in one).
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const a = wolfArt(variant, 'far');
  return merged(a, dogRest(a.quad.legs, 'stand'), newDogLook());
}

const wolfBodies = new Map<number, BufferGeometry>();

/** A wolf's body with its head and tail in place (one piece; the legs are posed on their own). */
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
