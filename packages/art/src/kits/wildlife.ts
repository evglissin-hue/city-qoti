// The wild ones remade, each a few parts posed every frame by kits/wildMotion.ts.
// Before it: one piece each, or a body with rigid legs swung from the hip.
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
// The bodies are painted in wildPaint.ts. One shape is shared between kinds, so it is one instanced draw however
// many use it: `stick` (a limb bone, unit length down -y, radius 1, a bulb at its foot; scaled and
// tinted per instance).
import type { BufferGeometry } from 'three';
import { ShapeBuilder, type V3 } from '../geometry';
import { RigBuilder, type Channel } from '../rig';
import { quadLeg, type QuadLegs } from '../quadGait';
import type { AnimalArt, AnimalLevel, Tints } from './animals';
import { Hide, step, tone } from './coat';
import type { QuadLimbs } from './limbs';
import { badgerArt, hedgehogPiece, otterPiece, squirrelPiece } from './smallWild';
import {
  DEER_COATS,
  deerParts,
  foxParts,
  heronParts,
  LAGOMORPHS,
  rabbitParts,
  type DeerCoat,
} from './wildPaint';

export const WILD_KINDS = [
  'deer',
  'rabbit',
  'fox',
  'heron',
  'starling',
  'hare',
  'badger',
  'hedgehog',
  'otter',
  'squirrel',
] as const;
export type WildKind = (typeof WILD_KINDS)[number];

/** The named parts of a wild animal (`stick` and `ear` are shared between kinds). */
export type WildPart =
  | 'body'
  | 'head'
  | 'ear'
  | 'foot'
  | 'brush'
  | 'wing'
  | 'stick'
  | 'upper'
  | 'upperHind'
  | 'lower'
  /** The other thing one drawn whole does: a hedgehog's ball, a squirrel's run, an otter's float. */
  | 'other';

export interface WildArt {
  /** The body (for the starling, everything). */
  body: BufferGeometry;
  /** The head (deer with its neck), turning about `neck`. */
  head?: BufferGeometry;
  /** P6E's one-piece leg (no longer used: legs are jointed now). */
  leg?: BufferGeometry;
  /** The heron's wing panel (the arm and the hand both, see `parts.wing`). */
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
  /** Every part by name, for kits/wildMotion.ts. */
  parts: Partial<Record<WildPart, BufferGeometry>>;
  /** A beast built as the farm's are (the badger): posed by `poseStock`. */
  stock?: AnimalArt;
  /** The deer's legs (quadGait.ts) and their parts (kits/limbs.ts). */
  legs?: QuadLegs;
  limbs?: QuadLimbs;
  /** The coat its sticks and ears take (a rabbit's, a hare's), and how long its ears are to a rabbit's. */
  fur?: number;
  ears?: number;
  /** The near make (small things, a heron's toes, a fawn's spots, are drawn only up close). */
  near?: boolean;
}

const WHITE: Channel = { hex: 0xffffff };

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
  // A limb with mass: full through its top third (the muscle), tapering to a slim lower third (a pastern, a shank)
  // and a small ball at the end. (Its far make is 9 triangles, its near one 60.)
  const rows: [number, number][] =
    level === 'near'
      ? [
          [0.065, 0],
          [0, 0.93],
          [-0.2, 0.98],
          [-0.52, 0.66],
          [-0.86, 0.43],
          [-0.99, 0.47],
          [-1.065, 0],
        ]
      : [
          // (Open at the top, which the body hides.)
          [0.02, 1.02],
          [-0.74, 0.54],
          [-1.05, 0],
        ];
  const h = new Hide(0.3, 0.32);
  h.skin({
    rings: rows.map(([y, r]) => ({ p: [0, y, 0] as V3, rx: r, ry: r })),
    seg: level === 'near' ? 6 : 3,
    up: [0, 0, 1],
    paint: 0xffffff,
  });
  return h.build();
}

/**
 * An ear: from its root at the origin up +y about 0.043 to the tip, a long leaf a little curved back, cupped with
 * its opening forward (+z): the coat behind, pale inside, the tip dark. A kind has its own, in its own colors.
 */
function ear(fur: number, inner: number, tip: number): BufferGeometry {
  const h = new Hide(0.3, 0.3);
  const end: V3 = [0, 0.0435, -0.0052];
  h.lock({
    from: [0, -0.002, 0.0002],
    to: end,
    out: [0, 0.1, -1],
    w: 0.0082,
    belly: 0.0026,
    root: 0.5,
    paint: fur,
    tip,
  });
  h.lock({
    from: [0, -0.002, 0.0006],
    to: end,
    out: [0, 0, 1],
    w: 0.0078,
    belly: 0.0002,
    root: 0.5,
    paint: inner,
    tip,
  });
  // The black at the end, over both faces.
  for (const z of [1, -1])
    h.lock({
      from: [0, 0.032, z > 0 ? 0.0021 : -0.0044],
      to: [0, 0.0445, -0.0053],
      out: [0, 0.1, z],
      w: 0.0062,
      belly: 0.0006,
      root: 0.95,
      paint: tip,
    });
  return h.build();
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

/** The shared stick at a make (one geometry for every kind, so one draw). */
export function wildStick(level: AnimalLevel): BufferGeometry {
  return once(`stick:${level}`, () => stick(level));
}

/** A rabbit's ear at a make (each kind has its own, in its art's `parts.ear`). */
export function wildEar(_level: AnimalLevel): BufferGeometry {
  return earOf(LAGOMORPHS.rabbit.fur, LAGOMORPHS.rabbit.inner, LAGOMORPHS.rabbit.tip);
}

/** A kind's ear, in its coat (one make: an ear is two leaves). */
function earOf(fur: number, inner: number, tip: number): BufferGeometry {
  return once(`ear:${fur}:${inner}:${tip}`, () => ear(fur, inner, tip));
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
  /** A wild rabbit's gray-buff, and its pale belly. */
  fur: LAGOMORPHS.rabbit.fur,
  light: LAGOMORPHS.rabbit.belly,
};

/** The rabbit's three wild coats, as tints on its parts (agouti, a grayer one, a sandy one). */
export const RABBIT_COATS: readonly number[] = [0xffffff, 0xe4e6ee, 0xfff2dc];

/** A long flat furred foot from the hock (the heel, at the origin) forward to the toes, its sole pale. */
function footPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.14, 0.02);
  h.skin({
    rings: [
      { p: [0, 0.001, -0.0075], rx: 0, ry: 0 },
      { p: [0, 0.0008, -0.0035], rx: 0.0074, ry: 0.0068 },
      ...(near ? [{ p: [0, -0.0002, 0.015] as V3, rx: 0.0095, ry: 0.0054 }] : []),
      { p: [0, -0.0008, 0.036], rx: 0.0108, ry: 0.0042 },
      { p: [0, -0.0012, 0.051], rx: 0, ry: 0 },
    ],
    seg: near ? 7 : 3,
    paint: (p) => tone(0xf2ece2, 0xffffff, step(0.02, 0.05, p[2])),
  });
  return h.build();
}

function rabbit(level: AnimalLevel, hare = false): WildArt {
  const R = RABBIT;
  const own = hare ? LAGOMORPHS.hare : LAGOMORPHS.rabbit;
  const { body, head } = rabbitParts(level, hare);
  const foot = once(`foot:${level}`, () => footPart(level));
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
    parts: { body, head, foot, ear: earOf(own.fur, own.inner, own.tip), stick: wildStick(level) },
    fur: own.fur,
    ears: hare ? 1.5 : 1,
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
  // The rump a little higher than the withers, the chest deep, the belly tucked.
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

function deer(level: AnimalLevel, coat: DeerCoat = 'summer'): WildArt {
  const D = DEER;
  // Long fine legs: the foreleg's knee forward, the hind's hock high and back.
  const fore = { upper: 0.15, lower: 0.168, bend: 1 as const, rest: [0.1, -0.05] as [number, number] };
  const hind = { upper: 0.165, lower: 0.178, bend: -1 as const, rest: [-0.44, 0.18] as [number, number] };
  const legs: QuadLegs = [
    quadLeg({ x: 0.034, z: 0.11, ...fore }),
    quadLeg({ x: -0.034, z: 0.11, ...fore }),
    quadLeg({ x: 0.036, z: -0.13, ...hind }),
    quadLeg({ x: -0.036, z: -0.13, ...hind }),
  ];
  const { body, head, limbs } = deerParts(level, coat, legs);
  const paint = DEER_COATS[coat];
  const parts: WildArt['parts'] = {
    body,
    head,
    ear: level === 'near' ? earOf(paint.fur, paint.inner, paint.tip) : undefined,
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
    fur: paint.fur,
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
  const { body, head, brush } = foxParts(level, F.headBack);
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
  const { body, head } = heronParts(level);
  const wing = wpart(
    level,
    tints,
    (b, near) => {
      // A wing panel from its root at the origin out along +x, the leading edge forward (+z), the
      // trailing edge's feathers scalloped behind, thin; the far end rounded. White: the hand takes
      // the slate of the flight feathers, and the arm the gray, drawn from the wrist in (mirrored),
      // so the two broad roots meet at the wrist and the arm narrows into the body.
      // Broad through the arm, then rounding to the tip with the primaries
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

/** One drawn whole, in two shapes. */
function whole(body: BufferGeometry, other: BufferGeometry, shadow: number, level: AnimalLevel): WildArt {
  return {
    body,
    hips: [],
    neck: [0, 0, 0],
    shoulder: [0, 0, 0],
    stride: 0.1,
    shadow,
    parts: { body, other },
    near: level === 'near',
  };
}

function badger(level: AnimalLevel): WildArt {
  const a = badgerArt(level);
  return {
    body: a.body,
    head: a.head,
    hips: a.hips,
    neck: a.neck,
    shoulder: [0, 0, 0],
    stride: a.stride,
    shadow: a.shadow * 0.55,
    parts: { body: a.body, head: a.head, upper: a.quad!.limbs.upperFore, lower: a.quad!.limbs.lower },
    legs: a.quad!.legs,
    limbs: a.quad!.limbs,
    stock: a,
    near: level === 'near',
  };
}

const BUILD: Record<WildKind, (level: AnimalLevel, coat: DeerCoat) => WildArt> = {
  deer,
  rabbit: (level) => rabbit(level),
  hare: (level) => rabbit(level, true),
  fox: (level) => fox(level),
  heron: (level) => heron(level),
  starling,
  badger,
  hedgehog: (level) => whole(hedgehogPiece(level, false), hedgehogPiece(level, true), 0.035, level),
  otter: (level) => whole(otterPiece(level, false), otterPiece(level, true), 0, level),
  squirrel: (level) => whole(squirrelPiece(level, false), squirrelPiece(level, true), 0.03, level),
};
const built = new Map<string, WildArt>();

/**
 * The parts of one wild animal at a make (`far`, or `near` up close; the starling has one), a roe in
 * the coat of the season, built once; the layer clones what it instances.
 */
export function wildArt(kind: WildKind, level: AnimalLevel = 'far', coat: DeerCoat = 'summer'): WildArt {
  const key = `${kind}:${kind === 'starling' ? 'far' : level}:${kind === 'deer' ? coat : ''}`;
  let a = built.get(key);
  if (!a) {
    a = BUILD[kind](level, coat);
    built.set(key, a);
  }
  return a;
}
