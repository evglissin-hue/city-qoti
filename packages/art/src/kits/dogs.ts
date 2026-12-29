// The dogs and the wolf: their skeletons, their measures and how their parts are put together. The skins, the faces and
// the hair are in kits/dogCoat.ts, dogFaces.ts and dogLimbs.ts, how they move in dogMotion.ts.
//
// Every canine is drawn as a breeder would draw it, from the side: where its joints are, the line of its back and of
// its belly, how its neck is set on and what its head is like. The four village breeds (two coats each):
//
//   terrier  small and square, a wire coat with a beard and brows, button ears, a carrot of a tail
//   collie   long in the body and low in the neck, a ruff and feathering, white collar and blaze, tipped ears, a full brush
//   spaniel  deep and close to the ground, a domed head with a marked stop, long feathered ears, skirts, a flag of a tail
//   hound    leggy and deep, tucked up, a short coat, thin ears set low, a sabre of a tail with a white tip
//
// The wolf is the same build leaner and longer in the leg, the head big and carried low, upright ears and a brush that hangs.
//
// Facing +z, standing on y 0, tiles. A dog's parts: the body, whose back bends; the head with its neck, which curves from
// the chest and turns at the poll; the ears (near make only; at the far make they are part of the head); the
// tail, which whips from its root; and for each leg an upper part (bending at the elbow or the stifle) and a lower one from
// the wrist or the hock (bending at the toes). `poseDog` finds the legs' bones (dogMotion.ts) and writes every part's
// matrix and bend from a pose and a look.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, Uint8BufferAttribute } from 'three';
import { flexMatrix, flexPoint, newFlex, setJoint, setNape, setWhip, type Flex } from '../flex';
import type { V3 } from '../geometry';
import { Makings, type Making, type Steps } from '../making';
import { quadCenter, quadPivot, restFoot, type QV } from '../quadGait';
import {
  dogLeg,
  dogLookFor,
  dogRest,
  dogSolve,
  newDogLook,
  newDogPose,
  type DogLegs,
  type DogLook,
  type DogPose,
} from '../dogMotion';
import { canineBody, canineTail } from './dogCoat';
import { canineEars, canineHead } from './dogFaces';
import { canineLimbs, type DogLimbs } from './dogLimbs';
import { newQuadMatrices, type QuadMatrices } from './limbs';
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
  quad: { legs: DogLegs; limbs: DogLimbs };
  /** The neck from its root to the poll: how long, and which way it points (rad in the yz plane, from +z up). */
  neckLine: { length: number; way: number };
  /** How the ears hang from their root, and the tail from its: a length and a way. */
  earWhip: { length: number; way: number };
  tailWhip: { length: number; way: number };
  /** How it carries itself on the move: the neck's droop at a trot, and the tail's lift. */
  carriage: { neck: number; tail: number };
}

type Ears = 'semi' | 'button' | 'drop' | 'hound' | 'wolf';
type Tail = 'brush' | 'carrot' | 'feather' | 'sabre' | 'wolf';
type Joint = readonly [height: number, along: number];
/** A row of a trunk or a head: how far along, its top, its floor, the height of its widest place, half its width, and how keeled and how square (a trunk) or how square (a head). */
type Row = readonly [number, number, number, number, number, number?, number?];

export interface CanineBreed {
  /** Withers height, tiles. Everything below is in withers' heights, but for the head's rows, in head lengths. */
  H: number;
  /** Shoulder joint, elbow, wrist, toes; hip, stifle, hock, toes; and how far the sole's middle is ahead of the toes' joint. */
  fore: readonly [Joint, Joint, Joint, Joint];
  hind: readonly [Joint, Joint, Joint, Joint];
  ahead: number;
  /** Half the stance's width, fore and hind. */
  stance: readonly [number, number];
  /** The trunk from the buttocks to the breast. */
  trunk: readonly Row[];
  /** The neck from inside the chest to the poll, and its sections: how far along it, half its width, its crest and its throat. */
  neck: readonly [root: Joint, poll: Joint];
  collar: readonly (readonly [at: number, w: number, crest: number, throat: number])[];
  /** The head: its length, its tilt (rad, + nose down) and its rows from the occiput to the nose. */
  head: number;
  tilt: number;
  face: readonly Row[];
  /** The eye's place (along, up, out), its size, and how far it looks ahead (0 to the side, 1 ahead). */
  eye: readonly [number, number, number, number, number];
  ears: Ears;
  tail: Tail;
  /** The tail's length and where it is set on. */
  tailLen: number;
  tailSet: Joint;
  /** How thick a leg is at the forearm, the wrist and the pastern, and its paw's half width. */
  bone: readonly [forearm: number, wrist: number, pastern: number, paw: number];
  /** How it wears its coat: wire, feathered (a ruff, skirts, fringes), or neither. */
  wire: boolean;
  feather: number;
  carriage: { neck: number; tail: number };
  /** The coats: [coat, light, dark]. */
  coats: [number, number, number][];
}

/** The four village breeds, two coats each (DOG_VARIANTS in all), and the wolf (three coats) last. */
const BREEDS: CanineBreed[] = [
  // A wiry little terrier, tan with a grizzled saddle, or gray.
  {
    H: 0.1,
    fore: [
      [0.66, 0.355],
      [0.47, 0.2],
      [0.165, 0.21],
      [0.055, 0.235],
    ],
    hind: [
      [0.74, -0.255],
      [0.475, -0.14],
      [0.235, -0.37],
      [0.055, -0.355],
    ],
    ahead: 0.038,
    stance: [0.14, 0.14],
    trunk: [
      [-0.415, 0.89, 0.68, 0.785, 0.09],
      [-0.35, 0.955, 0.58, 0.755, 0.15, 0, 0.4],
      [-0.22, 0.98, 0.53, 0.735, 0.188, 0, 0.45],
      [-0.07, 0.975, 0.51, 0.745, 0.188, 0.08, 0.2],
      [0.07, 0.98, 0.46, 0.735, 0.203, 0.15],
      [0.19, 0.995, 0.43, 0.715, 0.216, 0.18],
      [0.3, 0.99, 0.435, 0.7, 0.21, 0.14],
      [0.4, 0.93, 0.49, 0.7, 0.175, 0.05],
      [0.465, 0.84, 0.58, 0.71, 0.12],
    ],
    neck: [
      [0.76, 0.19],
      [1.11, 0.335],
    ],
    collar: [
      [-0.1, 0.165, 0.17, 0.23],
      [0.24, 0.158, 0.158, 0.205],
      [0.55, 0.142, 0.138, 0.165],
      [0.84, 0.126, 0.104, 0.135],
      [1.02, 0.112, 0.056, 0.11],
    ],
    head: 0.52,
    tilt: 0.08,
    face: [
      [0, 0.1, -0.11, 0, 0.135],
      [0.12, 0.184, -0.155, 0.02, 0.178],
      [0.26, 0.205, -0.18, 0.015, 0.192, 0.2],
      [0.39, 0.192, -0.19, 0.005, 0.18, 0.4],
      [0.49, 0.152, -0.2, -0.02, 0.16, 0.6],
      [0.6, 0.134, -0.215, -0.04, 0.152, 0.7],
      [0.72, 0.126, -0.215, -0.045, 0.144, 0.7],
      [0.81, 0.106, -0.18, -0.04, 0.116, 0.6],
    ],
    eye: [0.385, 0.1, 0.148, 0.047, 0.62],
    ears: 'button',
    tail: 'carrot',
    tailLen: 0.42,
    tailSet: [0.93, -0.36],
    bone: [0.06, 0.052, 0.05, 0.064],
    wire: true,
    feather: 0,
    carriage: { neck: 0.1, tail: 0.05 },
    coats: [
      [0xc49a64, 0xe6d6b8, 0x4e4034],
      [0x8e8982, 0xd4cec4, 0x46423e],
    ],
  },
  // A sheepdog, black and white or red and white.
  {
    H: 0.132,
    fore: [
      [0.67, 0.385],
      [0.48, 0.22],
      [0.17, 0.23],
      [0.05, 0.255],
    ],
    hind: [
      [0.75, -0.3],
      [0.485, -0.17],
      [0.25, -0.435],
      [0.05, -0.42],
    ],
    ahead: 0.034,
    stance: [0.125, 0.125],
    trunk: [
      [-0.485, 0.87, 0.65, 0.765, 0.095],
      [-0.405, 0.935, 0.55, 0.735, 0.16, 0, 0.4],
      [-0.27, 0.96, 0.51, 0.72, 0.192, 0, 0.45],
      [-0.11, 0.96, 0.49, 0.73, 0.188, 0.08, 0.2],
      [0.04, 0.965, 0.44, 0.72, 0.203, 0.15],
      [0.18, 0.985, 0.405, 0.7, 0.217, 0.18],
      [0.31, 0.985, 0.4, 0.69, 0.215, 0.14],
      [0.425, 0.935, 0.45, 0.69, 0.183, 0.05],
      [0.505, 0.84, 0.54, 0.7, 0.128],
    ],
    neck: [
      [0.73, 0.22],
      [1.1, 0.455],
    ],
    collar: [
      [-0.1, 0.2, 0.2, 0.285],
      [0.24, 0.208, 0.198, 0.275],
      [0.54, 0.19, 0.17, 0.225],
      [0.82, 0.156, 0.118, 0.158],
      [1.02, 0.13, 0.06, 0.115],
    ],
    head: 0.55,
    tilt: 0.14,
    face: [
      [0, 0.11, -0.13, 0, 0.145],
      [0.11, 0.2, -0.17, 0.03, 0.2],
      [0.24, 0.236, -0.19, 0.03, 0.222],
      [0.355, 0.228, -0.19, 0.03, 0.212, 0.1],
      [0.45, 0.176, -0.178, 0.01, 0.176, 0.2],
      [0.525, 0.128, -0.174, -0.01, 0.148, 0.4],
      [0.64, 0.116, -0.172, -0.02, 0.131, 0.5],
      [0.77, 0.11, -0.16, -0.02, 0.119, 0.5],
      [0.87, 0.093, -0.128, -0.012, 0.098, 0.4],
    ],
    eye: [0.415, 0.11, 0.163, 0.045, 0.62],
    ears: 'semi',
    tail: 'brush',
    tailLen: 0.66,
    tailSet: [0.86, -0.46],
    bone: [0.054, 0.045, 0.042, 0.058],
    wire: false,
    feather: 1,
    carriage: { neck: 0.42, tail: 0.1 },
    coats: [
      [0x2e2a28, 0xf3ecdc, 0x1e1a18],
      [0x9a5a34, 0xf3ecdc, 0x5a3420],
    ],
  },
  // A spaniel, liver and white or golden.
  {
    H: 0.12,
    fore: [
      [0.64, 0.365],
      [0.45, 0.21],
      [0.16, 0.22],
      [0.05, 0.245],
    ],
    hind: [
      [0.72, -0.28],
      [0.455, -0.155],
      [0.225, -0.405],
      [0.05, -0.39],
    ],
    ahead: 0.036,
    stance: [0.135, 0.135],
    trunk: [
      [-0.455, 0.88, 0.645, 0.765, 0.1],
      [-0.38, 0.94, 0.54, 0.735, 0.17, 0, 0.4],
      [-0.25, 0.965, 0.495, 0.715, 0.202, 0, 0.45],
      [-0.1, 0.965, 0.475, 0.72, 0.197, 0.08, 0.2],
      [0.05, 0.97, 0.425, 0.71, 0.212, 0.14],
      [0.18, 0.985, 0.39, 0.69, 0.226, 0.16],
      [0.3, 0.98, 0.39, 0.68, 0.223, 0.12],
      [0.41, 0.925, 0.44, 0.68, 0.188, 0.05],
      [0.485, 0.83, 0.53, 0.69, 0.132],
    ],
    neck: [
      [0.73, 0.2],
      [1.11, 0.42],
    ],
    collar: [
      [-0.1, 0.178, 0.185, 0.26],
      [0.24, 0.172, 0.172, 0.232],
      [0.55, 0.152, 0.146, 0.184],
      [0.83, 0.134, 0.108, 0.14],
      [1.02, 0.12, 0.056, 0.11],
    ],
    head: 0.56,
    tilt: 0.12,
    face: [
      [0, 0.12, -0.11, 0, 0.14],
      [0.12, 0.215, -0.15, 0.03, 0.185],
      [0.25, 0.252, -0.172, 0.04, 0.203],
      [0.36, 0.234, -0.175, 0.04, 0.192, 0.1],
      [0.44, 0.172, -0.172, 0.01, 0.162, 0.2],
      [0.515, 0.108, -0.18, -0.015, 0.137, 0.5],
      [0.63, 0.094, -0.198, -0.04, 0.128, 0.6],
      [0.77, 0.09, -0.194, -0.04, 0.121, 0.6],
      [0.875, 0.076, -0.152, -0.028, 0.098, 0.5],
    ],
    eye: [0.4, 0.1, 0.155, 0.047, 0.62],
    ears: 'drop',
    tail: 'feather',
    tailLen: 0.46,
    tailSet: [0.885, -0.43],
    bone: [0.06, 0.05, 0.046, 0.062],
    wire: false,
    feather: 1,
    carriage: { neck: 0.3, tail: 0.1 },
    coats: [
      [0x7a4a30, 0xf1e8d8, 0x5a3424],
      [0xd9a860, 0xf3e4c4, 0x9a6a3a],
    ],
  },
  // A long-eared hound, tan with a white chest, or tricolor.
  {
    H: 0.148,
    fore: [
      [0.69, 0.37],
      [0.51, 0.21],
      [0.185, 0.215],
      [0.05, 0.24],
    ],
    hind: [
      [0.77, -0.28],
      [0.515, -0.155],
      [0.265, -0.415],
      [0.05, -0.4],
    ],
    ahead: 0.034,
    stance: [0.118, 0.12],
    trunk: [
      [-0.45, 0.885, 0.69, 0.79, 0.085],
      [-0.375, 0.945, 0.615, 0.77, 0.146, 0, 0.4],
      [-0.25, 0.97, 0.59, 0.76, 0.172, 0, 0.45],
      [-0.09, 0.975, 0.595, 0.78, 0.152, 0.05, 0.12],
      [0.05, 0.97, 0.525, 0.755, 0.172, 0.15],
      [0.18, 0.985, 0.455, 0.725, 0.193, 0.22],
      [0.3, 0.985, 0.435, 0.7, 0.194, 0.18],
      [0.41, 0.93, 0.485, 0.7, 0.163, 0.07],
      [0.485, 0.84, 0.57, 0.71, 0.115],
    ],
    neck: [
      [0.76, 0.21],
      [1.155, 0.45],
    ],
    collar: [
      [-0.1, 0.16, 0.168, 0.232],
      [0.24, 0.147, 0.148, 0.2],
      [0.55, 0.126, 0.122, 0.156],
      [0.83, 0.111, 0.092, 0.126],
      [1.02, 0.1, 0.05, 0.102],
    ],
    head: 0.52,
    tilt: 0.14,
    face: [
      [0, 0.105, -0.115, 0, 0.13],
      [0.12, 0.186, -0.15, 0.02, 0.167],
      [0.26, 0.206, -0.166, 0.02, 0.18],
      [0.38, 0.188, -0.166, 0.01, 0.166, 0.1],
      [0.47, 0.142, -0.164, -0.005, 0.138, 0.3],
      [0.56, 0.104, -0.172, -0.022, 0.122, 0.6],
      [0.7, 0.094, -0.186, -0.04, 0.116, 0.7],
      [0.83, 0.088, -0.176, -0.036, 0.106, 0.7],
      [0.905, 0.073, -0.132, -0.022, 0.083, 0.5],
    ],
    eye: [0.415, 0.094, 0.14, 0.044, 0.55],
    ears: 'hound',
    tail: 'sabre',
    tailLen: 0.54,
    tailSet: [0.905, -0.415],
    bone: [0.053, 0.044, 0.041, 0.055],
    wire: false,
    feather: 0,
    carriage: { neck: 0.22, tail: 0.1 },
    coats: [
      [0xc08a4e, 0xf3ecdc, 0x7a5030],
      [0xb07a46, 0xf3ecdc, 0x2e2a28],
    ],
  },
  // The wolf: gray, gray-brown or dark, pale beneath.
  {
    H: 0.19,
    fore: [
      [0.715, 0.385],
      [0.535, 0.225],
      [0.205, 0.23],
      [0.055, 0.26],
    ],
    hind: [
      [0.785, -0.3],
      [0.545, -0.17],
      [0.29, -0.45],
      [0.055, -0.435],
    ],
    ahead: 0.036,
    stance: [0.105, 0.108],
    trunk: [
      [-0.475, 0.87, 0.665, 0.77, 0.085],
      [-0.4, 0.925, 0.585, 0.75, 0.142, 0, 0.4],
      [-0.27, 0.95, 0.56, 0.74, 0.168, 0, 0.45],
      [-0.11, 0.955, 0.555, 0.76, 0.156, 0.08, 0.15],
      [0.04, 0.97, 0.505, 0.745, 0.172, 0.17],
      [0.18, 0.995, 0.455, 0.725, 0.19, 0.22],
      [0.31, 1, 0.44, 0.71, 0.192, 0.18],
      [0.425, 0.96, 0.485, 0.71, 0.166, 0.07],
      [0.505, 0.87, 0.57, 0.725, 0.118],
    ],
    neck: [
      [0.79, 0.23],
      [1.075, 0.54],
    ],
    collar: [
      [-0.12, 0.195, 0.19, 0.28],
      [0.24, 0.212, 0.195, 0.265],
      [0.56, 0.2, 0.17, 0.23],
      [0.83, 0.17, 0.106, 0.17],
      [1.02, 0.14, 0.05, 0.125],
    ],
    head: 0.53,
    tilt: 0.2,
    face: [
      [0, 0.142, -0.14, 0, 0.17],
      [0.12, 0.208, -0.198, 0.02, 0.236],
      [0.25, 0.224, -0.214, 0.01, 0.25],
      [0.36, 0.208, -0.192, 0.01, 0.216, 0.1],
      [0.45, 0.158, -0.17, 0, 0.17, 0.2],
      [0.535, 0.12, -0.158, -0.01, 0.14, 0.4],
      [0.65, 0.105, -0.15, -0.018, 0.124, 0.5],
      [0.77, 0.096, -0.136, -0.018, 0.111, 0.5],
      [0.86, 0.079, -0.102, -0.01, 0.088, 0.4],
    ],
    eye: [0.41, 0.094, 0.163, 0.037, 0.55],
    ears: 'wolf',
    tail: 'wolf',
    tailLen: 0.6,
    tailSet: [0.865, -0.45],
    bone: [0.051, 0.043, 0.04, 0.058],
    wire: false,
    feather: 0.6,
    carriage: { neck: 0.28, tail: -0.05 },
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
  /** The occiput, the head's forward and up, its length (tiles). */
  o: V3;
  f: V3;
  u: V3;
  hl: number;
  /** The neck's root and the poll (tiles). */
  neckBase: V3;
  neckTop: V3;
}

function frameOf(breed: number, coat: number): CanineFrame {
  const br = BREEDS[breed]!;
  const { H } = br;
  const [root, poll] = br.neck;
  const neckBase: V3 = [0, root[0] * H, root[1] * H];
  const neckTop: V3 = [0, poll[0] * H, poll[1] * H];
  const f: V3 = [0, -Math.sin(br.tilt), Math.cos(br.tilt)];
  const u: V3 = [0, Math.cos(br.tilt), Math.sin(br.tilt)];
  return { br, breed, coat, o: neckTop, f, u, hl: br.head * H, neckBase, neckTop };
}

/** Where the ears turn (midway between their roots), and how they hang or stand from there. */
const EARS: Record<Ears, { at: readonly [along: number, up: number]; length: number; way: number }> = {
  button: { at: [0.18, 0.16], length: 0.2, way: 1.2 },
  semi: { at: [0.15, 0.19], length: 0.26, way: 1.6 },
  drop: { at: [0.22, 0.1], length: 0.62, way: -Math.PI / 2 },
  hound: { at: [0.17, 0.09], length: 0.6, way: -Math.PI / 2 },
  wolf: { at: [0.12, 0.17], length: 0.36, way: 1.7 },
};
/** The way each tail leaves the rump (rad in the yz plane from +z up; past a quarter turn it points back). */
const TAILS: Record<Tail, number> = {
  brush: Math.PI + 1.0,
  carrot: Math.PI / 2 + 0.3,
  feather: Math.PI,
  sabre: Math.PI - 0.55,
  wolf: Math.PI + 1.12,
};

function* canine(breed: number, coat: number, level: AnimalLevel): Steps<DogArt> {
  const fr = frameOf(breed, coat);
  const { br, hl } = fr;
  const { H } = br;
  const near = level === 'near';
  const scaled = (j: CanineBreed['fore']): [Joint, Joint, Joint, Joint] =>
    j.map(([y, z]) => [y * H, z * H] as const) as [Joint, Joint, Joint, Joint];
  const leg = (x: number, hind: boolean): DogLegs[number] =>
    dogLeg({
      x: x * H,
      joints: scaled(hind ? br.hind : br.fore),
      ahead: br.ahead * H,
      knee: hind ? 1 : -1,
      slide: hind ? 0.1 : 0.36,
    });
  const [fx, hx] = br.stance;
  const legs: DogLegs = [leg(fx, false), leg(-fx, false), leg(hx, true), leg(-hx, true)];
  const limbs = yield* canineLimbs(fr, level, legs);
  yield;
  const body = yield* canineBody(fr, level);
  yield;
  const head = yield* canineHead(fr, level, !near);
  yield;
  const ears = near ? yield* canineEars(fr) : null;
  yield;
  const tail = yield* canineTail(fr, level);
  yield;
  const ear = EARS[br.ears];
  const line: V3 = [0, fr.neckTop[1] - fr.neckBase[1], fr.neckTop[2] - fr.neckBase[2]];
  const earRoot: V3 = [
    0,
    fr.o[1] + (fr.f[1] * ear.at[0] + fr.u[1] * ear.at[1]) * hl,
    fr.o[2] + (fr.f[2] * ear.at[0] + fr.u[2] * ear.at[1]) * hl,
  ];
  return {
    body,
    head,
    ears,
    tail,
    leg: limbs.whole,
    hips: legs.map((l) => [...l.pivot] as V3),
    neck: [...fr.neckBase],
    neckLine: { length: Math.hypot(line[1], line[2]), way: Math.atan2(line[1], line[2]) },
    earRoot,
    earWhip: { length: ear.length * hl, way: ear.way },
    tailRoot: [0, br.tailSet[0] * H, br.tailSet[1] * H],
    tailWhip: { length: br.tailLen * H, way: TAILS[br.tail] },
    carriage: br.carriage,
    stride: 2.1 * legs[0].pivot[1],
    pace: 0.5,
    shadow: H * 0.82,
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

const CANINES = new Makings(
  (breed: number, coat: number, level: AnimalLevel) => `${breed}:${coat}:${level}`,
  canine,
);

/** The making of what `dogArt` gives, for whoever has a moment to spare for it. */
export function dogMaking(variant: number, level: AnimalLevel = 'far'): Making<DogArt> {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  return CANINES.of(Math.floor(v / 2), v % 2, level);
}

/** A dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level, cached. */
export const dogArt = (variant: number, level: AnimalLevel = 'far'): DogArt =>
  dogMaking(variant, level).get();

/** The number of wolf coats. */
export const WOLF_VARIANTS = 3;

/** The making of what `wolfArt` gives. */
export const wolfMaking = (variant: number, level: AnimalLevel = 'far'): Making<DogArt> =>
  CANINES.of(WOLF, ((Math.floor(variant) % WOLF_VARIANTS) + WOLF_VARIANTS) % WOLF_VARIANTS, level);

/** A wolf's parts (the dog's build, leaner and longer in the leg), cached. */
export const wolfArt = (variant: number, level: AnimalLevel = 'far'): DogArt =>
  wolfMaking(variant, level).get();

/** A posed dog's matrices and how each part bends: the legs' (as any jointed animal's), the body, the head, the ears and the tail. */
export interface DogMatrices extends QuadMatrices {
  ears: Matrix4;
  tail: Matrix4;
  bend: QuadMatrices['bend'] & { ears: Flex; tail: Flex; upper: [Flex, Flex, Flex, Flex] };
}

export function newDogMatrices(): DogMatrices {
  const m = newQuadMatrices();
  return {
    ...m,
    ears: new Matrix4(),
    tail: new Matrix4(),
    bend: {
      ...m.bend,
      ears: newFlex(),
      tail: newFlex(),
      upper: [newFlex(), newFlex(), newFlex(), newFlex()],
    },
  };
}

const mA = new Matrix4();
const mB = new Matrix4();
const legM = new Matrix4();
const legTurn = new Quaternion();
const piv: QV = [0, 0, 0];
const about = (m: Matrix4, p: Readonly<V3>, turn: () => void): void => {
  m.multiply(mA.makeTranslation(p[0], p[1], p[2]));
  turn();
  m.multiply(mA.makeTranslation(-p[0], -p[1], -p[2]));
};

/** How high the end of a tail that lies on the ground is over it: about its own half thickness (tiles). */
const TAIL_LIES = 0.012;
const tailEnd: V3 = [0, 0, 0];
const TAIL_ROOT: Readonly<V3> = [0, 0, 0];

/**
 * Where a tail would be in the ground (a dog sitting down) it lies along it, out behind. (Not a dog on its side: that has it
 * laid already.)
 */
function layTail(a: DogArt, base: Matrix4, bend: Readonly<Flex>, tail: Matrix4): void {
  const { length, way } = a.tailWhip;
  const [e, t] = [base.elements, tail.elements];
  const size = e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2;
  /** How far a place on the tail is along one of the ground's own ways (4 up, 8 the way the dog faces), from where the dog is. */
  const along = (axis: number, [x, y, z]: Readonly<V3>): number => {
    let sum = 0;
    for (let r = 0; r < 3; r++)
      sum += (t[r]! * x + t[r + 4]! * y + t[r + 8]! * z + t[r + 12]! - e[r + 12]!) * e[axis + r]!;
    return sum / size;
  };
  flexPoint(bend, [0, length * Math.sin(way), length * Math.cos(way)], tailEnd);
  if (along(4, tailEnd) >= TAIL_LIES) return;
  const root = along(4, TAIL_ROOT);
  const [rise, on] = [along(4, tailEnd) - root, along(8, tailEnd) - along(8, TAIL_ROOT)];
  // From the way its end is from its root to the way that puts it on the ground behind.
  const lies = Math.PI + Math.asin(Math.max(-1, Math.min(1, (root - TAIL_LIES) / Math.hypot(rise, on))));
  tail.multiply(mB.makeRotationX(Math.atan2(rise, on) - lies));
}

/** How much of the body's tip the neck takes out again, and the head at the poll the rest: a dog's head rides level over a working back. */
const NECK_SHARE = 0.55;

/**
 * Writes a dog's matrices and bends from a pose (dogMotion.ts; its legs are solved here) and a look on top of `base` (its place
 * on the ground, facing its heading): the hips swung about the shoulders, the legs from the bent back, the neck curving from
 * the chest and the head level at the end of it, the ears about their roots and the tail from its root to its tip.
 */
export function poseDog(
  a: DogArt,
  pose: DogPose,
  look: DogLook,
  base: Matrix4,
  out: DogMatrices,
): DogMatrices {
  const { legs, limbs } = a.quad;
  dogSolve(legs, pose);
  const c = quadCenter(legs);
  const { body, bend } = out;
  body.copy(base);
  if (look.hips) about(body, [0, 0, legs[0].pivot[2]], () => body.multiply(mB.makeRotationY(-look.hips)));
  body.multiply(mA.makeTranslation(pose.sway + c[0], pose.rise + c[1], c[2]));
  body.multiply(mA.makeRotationX(pose.pitch));
  body.multiply(mA.makeRotationZ(pose.roll));
  body.multiply(mA.makeTranslation(-c[0], -c[1], -c[2]));
  copyFlex(pose.flex, bend.body);
  // The neck stands on the bent back. The head keeps its own level: what the body tips, the neck and the poll take out.
  const tip = pose.pitch + (pose.flex.f[0] * (a.neck[2] - pose.flex.at[1])) / (pose.flex.at[2] || 1);
  const neck = look.neck + pose.nod - tip * NECK_SHARE;
  const { length, way } = a.neckLine;
  out.head.copy(body).multiply(flexMatrix(pose.flex, a.neck, mB));
  if (look.headTilt) about(out.head, a.neck, () => out.head.multiply(mB.makeRotationZ(look.headTilt)));
  setNape(
    bend.head,
    a.neck[1],
    a.neck[2],
    length,
    way,
    neck,
    look.headYaw,
    look.headPitch + pose.poll - tip - neck,
  );
  const er = a.earRoot;
  out.ears.copy(out.head).multiply(flexMatrix(bend.head, er, mB));
  about(out.ears, er, () => out.ears.multiply(mB.makeRotationX(0.35 * look.ears)));
  setWhip(bend.ears, er[1], er[2], a.earWhip.length, a.earWhip.way, look.earSwing);
  const [tx, ty, tz] = a.tailRoot;
  out.tail
    .copy(body)
    .multiply(flexMatrix(pose.flex, a.tailRoot, mB))
    .multiply(mA.makeTranslation(tx, ty, tz))
    .multiply(mB.makeRotationY(-look.tailYaw))
    .multiply(mA.makeRotationX(look.tailLift));
  setWhip(bend.tail, 0, 0, a.tailWhip.length, a.tailWhip.way, look.tailCurl, -look.tailWave);
  if (Math.abs(pose.roll) < 0.6) layTail(a, base, bend.tail, out.tail);
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const [U, V, M] = leg.bones;
    const [s0, s1, s2] = leg.stand;
    const [u, m, l] = [pose.upper[i]!, pose.mid[i]!, pose.lower[i]!];
    const p = quadPivot(leg, pose, i, piv);
    legM.copy(body);
    legM.multiply(mA.makeTranslation(p[0], p[1], p[2]));
    legM.multiply(
      pose.set[i]
        ? mA.makeRotationFromQuaternion(legTurn.fromArray(pose.turn[i]!))
        : mA.makeRotationZ(pose.splay[i]!),
    );
    // Every part is built as it stands, so what turns it is how far its bone is from that (a tip swung forward is - about x).
    out.upper[i]!.copy(legM).multiply(mA.makeRotationX(s0 - u));
    setJoint(
      bend.upper[i]!,
      -U * Math.cos(s0),
      U * Math.sin(s0),
      limbs.joint[i < 2 ? 0 : 1],
      (s0 + s1) / 2 - Math.PI / 2,
      u - s0 - (m - s1),
    );
    out.lower[i]!.copy(legM)
      .multiply(mA.makeTranslation(0, -U * Math.cos(u) - V * Math.cos(m), U * Math.sin(u) + V * Math.sin(m)))
      .multiply(mA.makeRotationX(s2 - l));
    // (Far off, one lower part does for all four: drawn out to a hind leg's length, sole and all.)
    const built = limbs.built.lower;
    if (i >= 2 && !limbs.lowerHind)
      out.lower[i]!.multiply(mB.makeScale(1, (M + leg.toe[0]) / (built + leg.toe[0]), 1));
    const drawn = i >= 2 && limbs.lowerHind ? M : built;
    setJoint(
      bend.lower[i]!,
      -drawn * Math.cos(s2),
      drawn * Math.sin(s2),
      limbs.toe,
      s2 - Math.PI / 2 + 0.45,
      pose.hoof[i]!,
    );
    // The whole leg turned rigidly from its standing line to the foot's line now, and as long as it is drawn out.
    const f = restFoot(leg);
    const [rd, rz] = [leg.pivot[1] - f[1], f[2] - leg.pivot[2]];
    const [nd, nz] = [
      U * Math.cos(u) + V * Math.cos(m) + M * Math.cos(l) + leg.toe[0],
      U * Math.sin(u) + V * Math.sin(m) + M * Math.sin(l) + leg.toe[1],
    ];
    out.whole[i]!.copy(legM)
      .multiply(mA.makeRotationX(Math.atan2(rz, rd) - Math.atan2(nz, nd)))
      .multiply(mB.makeScale(1, (Math.hypot(nd, nz) / Math.hypot(rd, rz)) * (p[1] / limbs.built.whole), 1));
  }
  return out;
}

function copyFlex(from: Readonly<Flex>, to: Flex): void {
  for (let k = 0; k < 4; k++) {
    to.f[k] = from.f[k]!;
    to.at[k] = from.at[k]!;
  }
}

/** A part as its bend and its matrix put it, baked (the gallery's stills, portraits, a dog far off). */
export function bent(g: BufferGeometry, m: Matrix4, x?: Readonly<Flex>): BufferGeometry {
  const out = g.clone();
  if (x && x.at[3]) {
    const [p, n] = [out.getAttribute('position'), out.getAttribute('normal')];
    const e = 1e-3;
    for (let i = 0; i < p.count; i++) {
      const at: V3 = [p.getX(i), p.getY(i), p.getZ(i)];
      const nor: V3 = [n.getX(i), n.getY(i), n.getZ(i)];
      const q = flexPoint(x as Flex, at);
      const r = flexPoint(x as Flex, [at[0] + nor[0] * e, at[1] + nor[1] * e, at[2] + nor[2] * e]);
      const d = Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]) || 1;
      p.setXYZ(i, q[0], q[1], q[2]);
      n.setXYZ(i, (r[0] - q[0]) / d, (r[1] - q[1]) / d, (r[2] - q[2]) / d);
    }
  }
  return out.applyMatrix4(m);
}

/** All of a posed canine in one geometry (the gallery, portraits, the wolf's far piece). */
function merged(a: DogArt, pose: DogPose, look: DogLook, legs = true): BufferGeometry {
  const m = poseDog(a, pose, look, new Matrix4(), newDogMatrices());
  const parts: BufferGeometry[] = [bent(a.body, m.body, m.bend.body), bent(a.head, m.head, m.bend.head)];
  if (a.ears) parts.push(bent(a.ears, m.ears, m.bend.ears));
  parts.push(bent(a.tail, m.tail, m.bend.tail));
  if (legs)
    for (let i = 0; i < 4; i++) {
      const { limbs } = a.quad;
      parts.push(bent(limbs[i < 2 ? 'upperFore' : 'upperHind'], m.upper[i]!, m.bend.upper[i]));
      parts.push(
        bent(i >= 2 && limbs.lowerHind ? limbs.lowerHind : limbs.lower, m.lower[i]!, m.bend.lower[i]),
      );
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
 * A wolf from the forest's edge, standing, in one geometry. The wolf on the dog's build
 * (wolves.ts lopes it with its parts: `wolfArt`, and `wolfBody` for the body, head and tail in one).
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const a = wolfArt(variant, 'far');
  return merged(a, dogRest(a.quad.legs, 'stand'), newDogLook());
}

const trunks = new Map<string, BufferGeometry>();

/** A far-off dog's body with its head and tail in place (one piece; the legs are posed on their own). */
export function dogTrunk(variant: number): BufferGeometry {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  return trunkOf(`${v}`, dogArt(v, 'far'));
}

/** A wolf's body with its head and tail in place (one piece; the legs are posed on their own). */
export function wolfBody(variant: number): BufferGeometry {
  const v = ((Math.floor(variant) % WOLF_VARIANTS) + WOLF_VARIANTS) % WOLF_VARIANTS;
  return trunkOf(`wolf${v}`, wolfArt(v, 'far'));
}

function trunkOf(key: string, a: DogArt): BufferGeometry {
  let g = trunks.get(key);
  if (!g) {
    const pose = dogRest(a.quad.legs, 'stand', 0, newDogPose());
    const look = dogLookFor('walk', 0);
    look.neck = a.carriage.neck * 0.6;
    g = merged(a, pose, look, false);
    trunks.set(key, g);
  }
  return g;
}
