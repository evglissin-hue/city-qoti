// The yard's birds: hens in four plumages, their cock, chicks in spring, and geese, white or gray. A hen is a boat,
// deep in the breast, her tail a tent held up behind and her wings tucked along her sides; the cock stands up under sickles and
// a cape of gold; a goose is a barge with a long neck. Each is one piece but for its legs: the neck curves out of the
// breast (flex.ts `setNape`), so no seam opens at a peck, and a leg bends at its hock.
//
// `poseFowl` moves any bird that goes on its feet (the crow and the robin of kits/birdPaint.ts too): the feet are planted and
// swung, and the head holds still over the ground while the body flows on under it, then darts ahead. Facing +z,
// standing on y 0, tile units: a hen stands 0.13 at the comb, a goose 0.27.
import { Matrix4, type BufferGeometry } from 'three';
import { flexPoint, newFlex, setJoint, setNape, type Flex } from '../flex';
import type { V3 } from '../geometry';
import { Makings, type Making, type Steps } from '../making';
import type { AnimalLevel } from './animals';
import {
  bead,
  bill,
  birdLeg,
  birdRows,
  foldedWings,
  legForm,
  neckRows,
  plume,
  solveBirdLeg,
  tailFan,
  UP,
  type BirdLeg,
  type BirdRow,
} from './birdForm';
import { blots, norm, step, tone, type Paint } from './coat';
import { onForm, Pelt } from './pelt';

export type FowlKind = 'chick' | 'cock' | 'goose' | 'gosling' | 'hen';

/** A bird on its feet: what it is drawn from, and how it goes. */
export interface FowlArt {
  /** All of it but the legs, its neck curving from `neck`. */
  body: BufferGeometry;
  /** One leg with its foot, hanging from the hip at its origin and bending at the hock; the other is the same. */
  leg: BufferGeometry;
  /** The neck's root (height, place along), how long it is to the head and which way it points (rad from +z up). */
  neck: { y: number; z: number; length: number; way: number };
  /** The left hip (the right mirrors it), its height over the sole, and the leg's bones. */
  hip: V3;
  length: number;
  bones: BirdLeg;
  /** Ground covered by two steps, and a stroll's pace (tiles a second). */
  stride: number;
  pace: number;
  /** The body's tip, the neck's bend and the head's (rad, + down) that put the bill on the ground, and how far it crouches to get there (a share of its leg). */
  peck: readonly [body: number, neck: number, head: number, crouch: number];
  /** How far the head goes ahead of the body and falls behind it in a walk (tiles either way). */
  thrust: number;
  shadow: number;
}

/** How a bird stands this moment. */
export interface FowlPose {
  /** The walk's phase (cycles) and how much of a walk it is (0 to 1). */
  phase: number;
  move: number;
  /** 0 head up, 1 bill to the ground; the head's turn; a stretch of the neck up (crowing, alarm), or out low when below 0. */
  down: number;
  yaw: number;
  stretch: number;
  /** 0 on its feet, 1 sat down on them. */
  sit: number;
  /** The body rolled to a side (a dust bath). */
  roll: number;
  /** Both feet off the ground together, a share of its leg's length (a crow's hop), and the body tipped (+ down, a caw). */
  hop: number;
  tip: number;
}

export function newFowlPose(): FowlPose {
  return { phase: 0, move: 0, down: 0, yaw: 0, stretch: 0, sit: 0, roll: 0, hop: 0, tip: 0 };
}

export interface FowlMatrices {
  body: Matrix4;
  legs: [Matrix4, Matrix4];
  bend: { body: Flex; legs: [Flex, Flex] };
}

export function newFowlMatrices(): FowlMatrices {
  return {
    body: new Matrix4(),
    legs: [new Matrix4(), new Matrix4()],
    bend: { body: newFlex(), legs: [newFlex(), newFlex()] },
  };
}

const mA = new Matrix4();
const mB = new Matrix4();
const legTurn = { hip: 0, hock: 0 };
const TAU = Math.PI * 2;
const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Writes a pose's matrices and bends on top of `base` (the bird's place on the ground, facing its heading). */
export function poseFowl(a: FowlArt, pose: FowlPose, base: Matrix4, out: FowlMatrices): FowlMatrices {
  const ph = pose.phase - Math.floor(pose.phase);
  const L = a.length;
  const { move, sit, bend } = { move: pose.move, sit: pose.sit, bend: out.bend };
  // Each foot is planted for three fifths of the cycle, going back at the ground's speed, then picked up high and set down ahead.
  const duty = 0.6;
  const reach = ((a.stride * duty) / 2) * move;
  const stand = 1 - sit;
  const foot = (k: number): [z: number, y: number] => {
    const u = (ph + k * 0.5) % 1;
    if (u < duty) return [reach * (1 - (2 * u) / duty), 0];
    const v = (u - duty) / (1 - duty);
    return [
      reach * (2 * smooth(v) - 1) - 0.1 * L * Math.sin(Math.PI * v) * move,
      0.36 * L * Math.sin(Math.PI * v ** 0.8) * move,
    ];
  };
  const [hx, , hz] = a.hip;
  // The body goes over the foot it stands on, a little lower than it stands, and rolls with it.
  const swing = Math.sin(ph * TAU - 0.3) * move;
  const sway = -swing * hx * 0.34 * stand;
  const rise =
    (-0.09 * move +
      0.03 * Math.cos(2 * ph * TAU) * move +
      pose.hop -
      0.8 * sit -
      a.peck[3] * pose.down * (1 - sit)) *
    L;
  const alarm = Math.max(0, pose.stretch);
  const low = Math.max(0, -pose.stretch);
  const pitch = a.peck[0] * pose.down + 0.05 * move - 0.3 * alarm + 0.1 * low + pose.tip;
  out.body
    .copy(base)
    .multiply(mA.makeTranslation(sway, L + rise, hz))
    .multiply(mA.makeRotationY(-0.06 * swing))
    .multiply(mA.makeRotationZ(0.055 * swing + pose.roll))
    .multiply(mA.makeRotationX(pitch))
    .multiply(mA.makeTranslation(0, -L, -hz));
  // Twice a cycle the head waits while the body comes up to it, then darts on: ahead by as much as it fell behind.
  const u = (ph * 2 + 0.1) % 1;
  const dart = u < 0.66 ? 1 - (2 * u) / 0.66 : -1 + 2 * smooth((u - 0.66) / 0.34);
  const { y, z, length, way } = a.neck;
  const throwOut = (2 * dart * a.thrust * move) / (length * Math.max(0.3, Math.sin(way)));
  const down = pose.down;
  const neck = throwOut * (1 - down) + down * a.peck[1] - 0.25 * alarm + 0.95 * low;
  // The head keeps level whatever is under it, but for a peck, and a crow with the bill to the sky.
  const poll =
    (1 - down) * (-pitch - throwOut) + down * a.peck[2] - 0.35 * alarm - 0.75 * low + pose.tip * 0.4;
  setNape(bend.body, y, z, length, way, neck, pose.yaw, poll);
  const [b0, b1] = a.bones.bones;
  const [s0, s1] = a.bones.stand;
  const rest = b0 * Math.sin(s0) + b1 * Math.sin(s1);
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    const [fz, fy] = foot(i);
    const hang = pose.hop > 0 ? 0.22 * L * Math.min(1, pose.hop * 3) : 0;
    solveBirdLeg(a.bones, L + rise - fy - pose.hop * L + hang, rest + fz - hang * 0.8, legTurn);
    out.legs[i]
      .copy(base)
      .multiply(mA.makeTranslation(side * hx + sway * 0.8, L + rise, hz))
      .multiply(mB.makeRotationX(legTurn.hip));
    setJoint(
      bend.legs[i],
      -b0 * Math.cos(s0),
      b0 * Math.sin(s0),
      b1 * 0.16,
      Math.atan2(-Math.cos(s1), Math.sin(s1)),
      legTurn.hock,
    );
  }
  return out;
}

/** The neck's bend that puts a bill's tip on the ground, the body tipped by `body` and the head by `head` on top. */
export function peckOf(
  neck: FowlArt['neck'],
  hip: readonly [y: number, z: number],
  tip: V3,
  body: number,
  head: number,
  crouch: number,
): FowlArt['peck'] {
  const x = newFlex();
  const p: V3 = [0, 0, 0];
  const height = (n: number): number => {
    setNape(x, neck.y, neck.z, neck.length, neck.way, n, 0, head);
    flexPoint(x, tip, p);
    return hip[0] * (1 - crouch) + (p[1] - hip[0]) * Math.cos(body) - (p[2] - hip[1]) * Math.sin(body);
  };
  // (Down it goes until it is there: a bend too far would bring it under itself.)
  let n = 0;
  while (n < 2.4 && height(n) > 0.003) n += 0.02;
  return [body, n, head, crouch];
}

interface Plumage {
  body: number;
  /** The breast and what turns down. */
  breast: number;
  hackle: number;
  wing: number;
  /** The long feathers of the wing, and the tail. */
  flight: number;
  tail: number;
  /** A second color for barred feathers. */
  fleck?: number;
}

const HENS: readonly Plumage[] = [
  { body: 0xb0653a, breast: 0xcf8d5a, hackle: 0xcb7c40, wing: 0x9c5631, flight: 0x7a4029, tail: 0x4a2f2a },
  { body: 0xf6efe0, breast: 0xefe4d2, hackle: 0xfcf7ec, wing: 0xefe5d4, flight: 0xddcfba, tail: 0xf1e8d8 },
  {
    body: 0x77707a,
    breast: 0x918a90,
    hackle: 0xcfc6bf,
    wing: 0x6a636e,
    flight: 0x524b58,
    tail: 0x45404b,
    fleck: 0xd9d1c8,
  },
  { body: 0xdba355, breast: 0xecc588, hackle: 0xe8b668, wing: 0xcf944c, flight: 0xa86f3a, tail: 0x8a5a35 },
];
const COCK: Plumage = {
  body: 0xa2482c,
  breast: 0x3b3a3c,
  hackle: 0xe39a35,
  wing: 0x8d3f2a,
  flight: 0x5e2c22,
  tail: 0x24463f,
};
/** How many plumages a hen comes in. */
export const HEN_COATS = HENS.length;

const COMB = 0xd8432f;
const BILL = 0xe0a63c;
const SHANK = 0xd9a040;
const EYE = 0x1d1513;

const HEN_BODY: readonly BirdRow[] = [
  [-0.05, 0.084, 0.063, 0.074, 0.0125],
  [-0.039, 0.0845, 0.047, 0.067, 0.0225],
  [-0.021, 0.082, 0.0345, 0.061, 0.0305],
  [-0.002, 0.081, 0.028, 0.058, 0.0335],
  [0.017, 0.084, 0.0275, 0.0575, 0.033],
  [0.033, 0.0885, 0.034, 0.06, 0.028],
  [0.0445, 0.087, 0.046, 0.0655, 0.0185],
];
const COCK_BODY: readonly BirdRow[] = [
  [-0.05, 0.089, 0.068, 0.079, 0.0125],
  [-0.037, 0.09, 0.0505, 0.071, 0.0225],
  [-0.019, 0.089, 0.0375, 0.065, 0.0295],
  [0, 0.0895, 0.0315, 0.0625, 0.032],
  [0.019, 0.094, 0.033, 0.064, 0.0315],
  [0.035, 0.0995, 0.042, 0.068, 0.026],
  [0.046, 0.098, 0.056, 0.0755, 0.0175],
];

/** A hen or her cock. */
/** The ground a hen covers in a step of each foot (tiles). */
export const HEN_STRIDE = 0.068;

function* hen(coat: number, near: boolean, cock: boolean): Steps<FowlArt> {
  const c = cock ? COCK : HENS[coat % HENS.length]!;
  const k = cock ? 1.22 : 1;
  const h = new Pelt(0.13 * k);
  const up = cock ? 0.004 : 0;
  const body = birdRows(cock ? COCK_BODY : HEN_BODY, k);
  const spot = blots(coat + 3, 150);
  const barred = (own: number, p: V3): number =>
    c.fleck !== undefined && Math.sin((p[2] * 0.8 - p[1] * 0.6) * 520) + 0.8 * spot(p) > 0.35
      ? tone(own, c.fleck, 0.5)
      : own;
  const paint: Paint = (p, n) =>
    barred(
      tone(
        c.body,
        c.breast,
        Math.max(step(0.3, -0.5, n[1]), step(0.016 * k, 0.036 * k, p[2]) * step(0.75, 0, n[1])),
      ),
      p,
    );
  h.wear('feather');
  yield* h.forming(body, {
    rings: near ? 7 : 4,
    // (His cape and his tail lie over most of him.)
    seg: near ? (cock ? 9 : 10) : 6,
    ends: [0.007 * k, 0.0085 * k],
    bands: 1,
    plumb: UP,
    paint,
  });
  yield;
  yield* foldedWings(h, body, near, {
    from: 5.1,
    to: 1.0,
    top: [0.95, 0.7, 0.62, 0.62, 0.72],
    low: [1.25, 1.72, 1.86, 1.74, 1.15],
    lift: 0.0056 * k,
    plumb: UP,
    paint: (p) => barred(tone(c.wing, c.flight, step(0, -0.03 * k, p[2])), p),
    tips: near ? { long: 0.017 * k, w: 0.0062 * k, n: 2, paint: c.flight } : undefined,
  });
  // The tail: a tent of feathers held up behind, and the cock's sickles arched over it.
  const root: V3 = [0, (0.074 + up) * k, -0.041 * k];
  yield;
  for (const s of near ? [-1, 1] : [1])
    tailFan(h, near, {
      root: [near ? s * 0.0042 * k : 0, root[1], root[2]],
      way: cock ? [s * 0.1, 0.74, -0.66] : [s * 0.12, 0.66, -0.74],
      out: [s, near ? 0.16 : 0, 0.05],
      long: (cock ? 0.052 : 0.05) * k,
      narrow: 0.0085 * k,
      wide: 0.0245 * k,
      round: 0.26,
      // (Under a cock's sickles three do.)
      feathers: cock ? 3 : 4,
      paint: near
        ? (p) => tone(tone(c.body, c.tail, cock ? 1 : 0.7), c.tail, step(root[1], root[1] + 0.03 * k, p[1]))
        : c.tail,
    });
  if (cock) {
    const sheen = tone(c.tail, 0x6fae9a, 0.4);
    for (const [x, high, back, fall] of (near
      ? [
          [0.001, 0.069, -0.05, -0.03],
          [-0.005, 0.06, -0.058, -0.048],
          [0.005, 0.063, -0.054, -0.042],
          [-0.009, 0.044, -0.056, -0.05],
          [0.009, 0.046, -0.052, -0.046],
        ]
      : [
          [-0.003, 0.064, -0.054, -0.042],
          [0.003, 0.05, -0.058, -0.048],
        ]) as [number, number, number, number][]) {
      const s = Math.sign(x) || 1;
      plume(
        h,
        [
          [x * 0.5 * k, root[1] - 0.004 * k, root[2] + 0.004 * k],
          [x * k, root[1] + high * 0.72 * k, root[2] + back * 0.3 * k],
          [x * 1.5 * k, root[1] + high * k, root[2] + back * 0.85 * k],
          [x * 2 * k, root[1] + (high + fall * 0.5) * k, root[2] + back * 1.35 * k],
          [x * 2.4 * k, root[1] + (high + fall) * k, root[2] + back * 1.5 * k],
        ],
        (near ? 0.0085 : 0.013) * k,
        norm([s, 0.12, 0.1]),
        (p) => tone(c.tail, sheen, step(root[1] + high * 0.5 * k, root[1] + high * k, p[1])),
        c.tail,
        { cuts: near ? 5 : 3, root: 0.7, tip: 0.4 },
      );
    }
  }
  // The neck in its hackle, wide at the shoulder, and the head on it.
  h.wear('feather');
  const neck = neckRows(
    [
      [0.063 + up, 0.0175, 0.0262, 0.026, 0.026],
      [0.079 + up, 0.0285, 0.0208, 0.0205, 0.0215],
      [0.094 + up * 1.6, 0.0368, 0.0146, 0.0145, 0.0155],
      [0.107 + up * 2.4, 0.0425, 0.0108, 0.011, 0.0115],
      ...(near ? [] : [[0.1125 + up * 2.6, 0.0485, 0.0106, 0.0098, 0.0118] as const]),
    ],
    k,
  );
  const [hy, hz] = [(0.1125 + up * 2.6) * k, 0.0466 * k];
  yield;
  yield* h.forming(neck, {
    // (Far off, the head is the end of it.)
    rings: near ? 5 : [0, 1.6, 2.6, 4],
    seg: near ? 9 : 5,
    ends: [0, near ? 0.008 * k : 0.01 * k],
    bands: 1,
    paint: (p, n) => {
      const own = tone(c.hackle, c.body, 0.55 * step(0.1 * k, 0.07 * k, p[1]) + 0.25 * step(0, -0.8, n[1]));
      return cock ? own : barred(own, p);
    },
  });
  if (near)
    h.ball(
      [0, hy, hz],
      [0.0108 * k, 0.0112 * k, 0.0132 * k],
      cock ? 7 : 8,
      5,
      cock ? tone(c.hackle, 0xc9602c, 0.25) : c.hackle,
    );
  if (near && cock)
    // The cape: its long feathers lie down over the shoulders.
    h.locks(
      Array.from({ length: 11 }, (_, i) => {
        const q = onForm(neck, 1.75 + 0.3 * (i % 2), ((i + 0.5) / 11) * TAU, 0.001);
        return { ...q, way: [-q.way[0], -q.way[1], -q.way[2]] as V3 };
      }),
      {
        long: 0.031 * k,
        w: 0.0072 * k,
        lift: 0.0045 * k,
        paint: c.hackle,
        tip: (q) => tone(q, 0x8a3f22, 0.55),
        salt: 9,
      },
    );
  h.wear('warm');
  // The comb in points, wattles, the bare red of a cock's cheek, a bill.
  const big = cock ? 1.7 : 1;
  const points = near ? 4 : 1;
  for (let i = 0; i < points; i++) {
    const cz = near ? hz + (0.0085 - i * 0.0054) * k : hz - 0.001 * k;
    const w = (near ? 0.0056 : 0.0105) * k;
    const top = hy + (0.0092 + (near ? [0.0042, 0.0066, 0.0062, 0.0038][i]! : 0.0062) * big) * k;
    const foot = hy + (near ? 0.0068 : 0.003) * k;
    for (const o of [1, -1])
      h.tri3(
        [o * 0.0008, foot, cz + w],
        [o, 0, 0],
        [o * 0.0008, foot, cz - w],
        [o, 0, 0],
        [0, top, cz - 0.0018 * k],
        [o, 0.3, 0],
        COMB,
      );
  }
  yield;
  bill(
    h,
    near,
    near
      ? [
          [0, hy - 0.0006 * k, hz + 0.0105 * k],
          [0, hy - 0.0014 * k, hz + 0.0168 * k],
          [0, hy - 0.0042 * k, hz + 0.0222 * k],
        ]
      : [
          [0, hy - 0.001 * k, hz + 0.006 * k],
          [0, hy - 0.004 * k, hz + 0.0215 * k],
        ],
    near ? [0.0042 * k, 0.0032 * k, 0.0006 * k] : [0.0045 * k, 0.0008 * k],
    near ? [0.0038 * k, 0.0025 * k, 0.0005 * k] : [0.004 * k, 0.0006 * k],
    BILL,
    near ? tone(BILL, 0x8a5a2a, 0.35) : undefined,
  );
  if (near)
    for (const s of [-1, 1]) {
      if (cock)
        h.spot(
          [s * 0.0092 * k, hy + 0.0004 * k, hz + 0.0042 * k],
          [s, 0.05, 0.3],
          0.0062 * k,
          0.0012 * k,
          7,
          COMB,
        );
      else
        h.spot(
          [s * 0.0093 * k, hy - 0.0004 * k, hz + 0.0046 * k],
          [s, 0.05, 0.4],
          0.0048 * k,
          0.0009 * k,
          6,
          tone(c.hackle, COMB, 0.6),
        );
      bead(h, [s * 0.0102 * k, hy + 0.002 * k, hz + 0.0046 * k], [s, 0.15, 0.3], 0.0026 * k, undefined, EYE);
      h.locks(
        [
          {
            p: [s * 0.0032 * k, hy - 0.0058 * k, hz + 0.0098 * k],
            n: norm([s, 0, 0.5]),
            way: [0, -1, -0.12],
          },
        ],
        {
          long: 0.0088 * big * k,
          w: 0.0032 * big * k,
          paint: COMB,
          both: true,
          shape: [0.7, 1, 0.8],
          curl: 0,
          salt: 3,
        },
      );
    }
  // The down at the top of her legs is part of her, not of the leg: so one leg does for hens of every coat.
  h.wear('feather');
  yield;
  for (const s of near ? [-1, 1] : [])
    h.ball(
      [s * 0.0142 * k, 0.0355 * k, 0.0005],
      [0.0122 * k, 0.0145 * k, 0.0158 * k],
      cock ? 5 : 6,
      4,
      tone(c.body, c.breast, cock ? 0.4 : 0.7),
    );
  const length = (cock ? 0.0445 : 0.04) * k;
  const bones = birdLeg(length, length * 0.52, 0.0065 * k, 0.0015 * k);
  const leg = new Pelt(0.13 * k, length);
  yield;
  legForm(leg, near, bones, {
    r: 0.0027 * k,
    thigh: [0, 0, 0],
    feather: SHANK,
    skin: SHANK,
    toes: 0.0175 * k,
  });
  const at = { y: 0.071 * k, z: 0.0235 * k };
  const [py, pz] = [(0.107 + up * 2.4) * k, 0.0425 * k];
  const line = { ...at, length: Math.hypot(py - at.y, pz - at.z), way: Math.atan2(py - at.y, pz - at.z) };
  const hip: V3 = [0.0135 * k, length, 0.0005];
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: line,
    hip,
    length,
    bones,
    stride: HEN_STRIDE * k,
    pace: 0.11,
    peck: peckOf(line, [length, hip[2]], [0, hy - 0.0042 * k, hz + 0.0225 * k], 0.86, 0.1, 0.2),
    thrust: 0.0095 * k,
    shadow: 0.062 * k,
  };
}

/** A chick or a gosling: a ball of down with a bill, on legs too fine to see from any distance. */
function* fluff(near: boolean, goose: boolean): Steps<FowlArt> {
  const k = goose ? 1.35 : 1;
  const down = goose ? 0xd9cf8a : 0xf3d36a;
  const back = goose ? 0x9a9660 : 0xe3b956;
  const h = new Pelt(0.06);
  const paint: Paint = (_p, n) => tone(down, back, 0.8 * step(0.35, 0.95, n[1]));
  h.wear('fleece');
  yield* h.forming(
    birdRows(
      [
        [-0.015, 0.03, 0.0195, 0.025, 0.0062],
        [-0.007, 0.0335, 0.0115, 0.022, 0.0122],
        [0.003, 0.0345, 0.0095, 0.0215, 0.0134],
        [0.0115, 0.0335, 0.0135, 0.0225, 0.0098],
      ],
      k,
    ),
    { rings: near ? 5 : 3, seg: near ? 9 : 5, ends: [0.004 * k, 0.004 * k], bands: 1, plumb: UP, paint },
  );
  const [hy, hz] = [(goose ? 0.0425 : 0.0395) * k, 0.0128 * k];
  yield;
  yield* h.forming(
    neckRows(
      [
        [0.0265, 0.0072, 0.0086, 0.0086, 0.0086],
        [0.034, 0.0105, goose ? 0.0062 : 0.0078, 0.007, 0.0078],
      ],
      k,
    ),
    { rings: [0, 1], seg: near ? 7 : 4, ends: [0, 0.003 * k], bands: 1, paint },
  );
  yield;
  h.ball([0, hy, hz], [0.0092 * k, 0.009 * k, 0.0102 * k], near ? 8 : 5, near ? 5 : 3, paint);
  yield;
  bill(
    h,
    near,
    [
      [0, hy - 0.0006 * k, hz + 0.0085 * k],
      [0, hy - 0.0018 * k, hz + (goose ? 0.0162 : 0.0142) * k],
    ],
    [0.0024 * k, 0.0009 * k],
    [0.0026 * k, (goose ? 0.0018 : 0.0005) * k],
    goose ? 0x8b6d5c : 0xe79a3c,
  );
  if (near)
    for (const s of [-1, 1])
      bead(h, [s * 0.0086 * k, hy + 0.0016 * k, hz + 0.0034 * k], [s, 0.2, 0.4], 0.0019 * k, undefined, EYE);
  const length = 0.0135 * k;
  const bones = birdLeg(length, length * 0.5, 0.0016 * k);
  const leg = new Pelt(0.06, length);
  yield;
  legForm(leg, false, bones, {
    r: 0.0013 * k,
    thigh: [0, 0, 0],
    feather: down,
    skin: goose ? 0x7a7050 : 0xe0a24a,
    toes: 0.0068 * k,
    web: goose,
  });
  const at = { y: 0.027 * k, z: 0.006 * k };
  const line = { ...at, length: 0.0105 * k, way: 1.05 };
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: line,
    hip: [0.006 * k, length, 0],
    length,
    bones,
    stride: 0.024 * k,
    pace: 0.12,
    peck: peckOf(line, [length, 0], [0, hy - 0.0018 * k, hz + 0.0145 * k], 0.9, 0.15, 0.15),
    thrust: 0.0028 * k,
    shadow: 0.024 * k,
  };
}

/** Geese: white, or gray with a pale breast; a bill the color of a carrot. */
const GEESE = [
  { body: 0xf8f3e8, back: 0xf3ecdf, edge: 0xddd3c5, neck: 0xfaf6ec, bill: 0xe98a35, bars: 0xe6dccd },
  { body: 0xc4b9b0, back: 0x958a86, edge: 0x6f6668, neck: 0xa79b94, bill: 0xe08a4a, bars: 0xd6cbc0 },
] as const;

const GOOSE_BODY: readonly BirdRow[] = [
  [-0.122, 0.137, 0.112, 0.126, 0.018],
  [-0.1, 0.142, 0.087, 0.118, 0.036],
  [-0.062, 0.147, 0.064, 0.109, 0.052],
  [-0.014, 0.149, 0.054, 0.104, 0.059],
  [0.03, 0.15, 0.057, 0.105, 0.054],
  [0.062, 0.151, 0.074, 0.112, 0.039],
  [0.082, 0.144, 0.096, 0.121, 0.021],
];

function* goose(coat: number, near: boolean): Steps<FowlArt> {
  const c = GEESE[coat % GEESE.length]!;
  const gray = coat % GEESE.length === 1;
  const h = new Pelt(0.27);
  const body = birdRows(GOOSE_BODY);
  h.wear('feather');
  yield* h.forming(body, {
    rings: near ? 8 : 4,
    seg: near ? 11 : 6,
    ends: [0.014, 0.013],
    bands: 1,
    plumb: UP,
    // White under the tail, the breast paler than the back.
    paint: (p, n) =>
      tone(
        tone(c.body, c.back, step(0.15, 0.75, n[1])),
        0xfdfaf2,
        0.85 * step(-0.055, -0.1, p[2]) * step(0.3, -0.4, n[1]),
      ),
  });
  yield;
  yield* foldedWings(h, body, near, {
    from: 5.0,
    to: 0.55,
    top: [0.95, 0.62, 0.42, 0.36, 0.42],
    low: [1.3, 1.72, 1.8, 1.62, 0.95],
    lift: 0.0088,
    plumb: UP,
    paint: (p) =>
      gray && Math.sin(p[2] * 210 + p[1] * 90) > 0.45
        ? c.bars
        : tone(c.back, c.edge, 0.75 * step(0.01, -0.075, p[2])),
    tips: near ? { long: 0.042, w: 0.0115, n: 3, paint: c.edge, drop: -0.004 } : undefined,
  });
  // The tail, short and square, a little up.
  h.wear('feather');
  yield;
  tailFan(h, near, {
    root: [0, 0.128, -0.112],
    way: [0, 0.32, -0.95],
    out: [0, 0.95, 0.32],
    long: 0.044,
    narrow: 0.014,
    wide: 0.026,
    round: 0.12,
    droop: 0.35,
    feathers: 5,
    paint: gray ? c.edge : c.body,
    under: 0xfdfaf2,
  });
  // The neck: up out of the breast in an S to a wedge of a head.
  const neck = neckRows([
    [0.112, 0.044, 0.036, 0.034, 0.038],
    [0.145, 0.071, 0.0245, 0.024, 0.0255],
    [0.18, 0.0815, 0.0168, 0.0165, 0.0175],
    [0.214, 0.079, 0.0145, 0.0145, 0.0148],
    [0.239, 0.0825, 0.0158, 0.0155, 0.0162],
    [0.2535, 0.0955, 0.0166, 0.0142, 0.0165],
    [0.2545, 0.112, 0.0126, 0.0108, 0.0128],
  ]);
  // (Its neck is velvet, not tiles.)
  h.wear('hide');
  yield;
  yield* h.forming(neck, {
    rings: near ? 9 : [0, 1.6, 3.6, 6],
    seg: near ? 8 : 5,
    ends: [0, 0.006],
    bands: 1,
    paint: (p, n) => tone(tone(c.neck, c.edge, 0.35 * step(0, -0.9, n[1])), c.body, step(0.17, 0.12, p[1])),
  });
  yield;
  bill(
    h,
    near,
    near
      ? [
          [0, 0.2535, 0.113],
          [0, 0.2505, 0.127],
          [0, 0.2465, 0.141],
          [0, 0.2445, 0.1495],
        ]
      : [
          [0, 0.2535, 0.11],
          [0, 0.245, 0.149],
        ],
    near ? [0.0112, 0.0078, 0.0046, 0.0022] : [0.0105, 0.0032],
    near ? [0.0098, 0.0086, 0.0082, 0.0052] : [0.0098, 0.0062],
    c.bill,
    near ? tone(c.bill, 0x9a4a22, 0.3) : undefined,
  );
  if (near)
    for (const s of [-1, 1]) {
      bead(h, [s * 0.0155, 0.2565, 0.0985], [s, 0.16, 0.25], 0.0036, gray ? c.bill : 0xe6b48a);
      h.dab([s * 0.0088, 0.2532, 0.122], [s, 0.5, 0.1], 0.0015, 4, 0x8a4a22);
    }
  const length = 0.066;
  const bones = birdLeg(length, 0.035, 0.013, 0.002);
  const leg = new Pelt(0.27, length);
  yield;
  legForm(leg, near, bones, {
    r: 0.0052,
    thigh: [0.021, 0.018, 0.024],
    feather: gray ? c.body : 0xfdfaf2,
    skin: 0xe08a35,
    toes: 0.036,
    web: true,
  });
  const at = { y: 0.124, z: 0.055 };
  const line = {
    ...at,
    length: Math.hypot(0.239 - at.y, 0.0825 - at.z),
    way: Math.atan2(0.239 - at.y, 0.0825 - at.z),
  };
  yield;
  return {
    body: h.build(),
    leg: leg.build(),
    neck: line,
    hip: [0.024, length, -0.004],
    length,
    bones,
    stride: 0.12,
    pace: 0.13,
    peck: peckOf(line, [length, -0.004], [0, 0.2445, 0.15], 0.5, -0.6, 0.12),
    thrust: 0.011,
    shadow: 0.11,
  };
}

const FOWL = new Makings(
  (kind: FowlKind, coat: number, level: AnimalLevel) => `${kind}:${coat}:${level}`,
  (kind, coat, level) =>
    kind === 'goose'
      ? goose(coat, level === 'near')
      : kind === 'chick' || kind === 'gosling'
        ? fluff(level === 'near', kind === 'gosling')
        : hen(coat, level === 'near', kind === 'cock'),
);

/** The making of what `fowlArt` gives, for whoever has a moment to spare for it. */
export const fowlMaking = (kind: FowlKind, coat = 0, level: AnimalLevel = 'far'): Making<FowlArt> =>
  FOWL.of(kind, kind === 'hen' ? coat % HENS.length : kind === 'goose' ? coat % GEESE.length : 0, level);

/** A bird of the yard at a make, built once: `coat` picks a hen's plumage (0 to 3) or a goose's (0 white, 1 gray). */
export const fowlArt = (kind: FowlKind, coat = 0, level: AnimalLevel = 'far'): FowlArt =>
  fowlMaking(kind, coat, level).get();
