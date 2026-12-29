// The fox: how it is made and how it goes.
//
// A long light body in a deep coat, a narrow chest with a white bib, a neck in its ruff, a broad brow running down to
// a fine muzzle, amber eyes set aslant with a dark line to the nose, tall ears black behind, black stockings and
// neat paws, and a brush nearly as long as the rest of it with a white tag. It is posed on quadGait.ts's four legs with
// gaits of its own, its feet set almost in one line; the back bends (flex.ts), the head turns at the neck's root and at the
// poll, each paw at its wrist, and the brush is a whip that follows the hips a moment late.
//
// Tile units, facing +z on y 0, 0.2 at the shoulder.
import { Color, Matrix4, type BufferGeometry } from 'three';
import { flexMatrix, newFlex, setWhip } from '../flex';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import {
  bendBack,
  newQuadPose,
  quadGait,
  quadHeight,
  quadLeg,
  quadRest,
  quadSolve,
  type QuadGaitDef,
  type QuadLegs,
  type QuadPose,
} from '../quadGait';
import type { AnimalLevel } from './animals';
import { add, Hide, norm, step, tone, type Mark, type Paint } from './coat';
import { newQuadMatrices, poseQuad, type Poll, type QuadLimbs } from './limbs';
import { Form, leaf } from './sculpt';
import {
  bendLast,
  emit,
  fineCoat,
  hump,
  keyed,
  lerp,
  smooth,
  trueSize,
  type Keys,
  type WildFrame,
} from './wildFrame';
import type { WildArt } from './wildlife';

const RED = 0xcb6b34;
const RUST = 0xa04c2a;
const PALE = 0xdb8d55;
const CREAM = 0xfaf2e4;
const SOOT = 0x322724;

/** The fox's skeleton (body frame, scale 1). */
export const FOX = {
  /** The neck's root in the chest, and the poll its head turns on. */
  neck: [0, 0.165, 0.07] as V3,
  poll: { at: [0.206, 0.112], way: 0.2, band: 0.018 } as Poll,
  /** The brush's root, and its length. */
  tail: [0, 0.163, -0.1] as V3,
  brush: 0.2,
  fur: RED,
  light: CREAM,
};

/** Its coat is this much finer than a cow's (`fineCoat`). */
const GRAIN = 2.6;

// Legs a little flexed at rest, so a trot sweeps a fox's long reach.
const FORE = { upper: 0.06, lower: 0.068, bend: 1 as const, rest: [0.3, -0.25] as [number, number] };
const HIND = { upper: 0.07, lower: 0.072, bend: -1 as const, rest: [-0.5, 0.3] as [number, number] };
export const FOX_LEGS: QuadLegs = [
  quadLeg({ x: 0.0205, z: 0.064, ...FORE }),
  quadLeg({ x: -0.0205, z: 0.064, ...FORE }),
  quadLeg({ x: 0.0215, z: -0.066, ...HIND }),
  quadLeg({ x: -0.0215, z: -0.066, ...HIND }),
];

const TRUNK = new Form(
  [
    // A narrow deep chest, a tucked loin, the round of the hips; the back all but level.
    { at: [0, 0.147, 0.036], r: [0.0285, 0.0475, 0.057] },
    { at: [0, 0.1575, -0.026], r: [0.0255, 0.0355, 0.057], soft: 0.03 },
    { at: [0, 0.1565, -0.074], r: [0.0265, 0.0375, 0.037], soft: 0.02 },
    // The thigh and the shoulder, each round the top of its leg.
    { at: [0.0165, 0.139, -0.074], r: [0.0135, 0.038, 0.0285], tilt: -0.3, pair: true, soft: 0.016 },
    { at: [0.0155, 0.142, 0.054], r: [0.0125, 0.039, 0.024], tilt: 0.25, pair: true, soft: 0.014 },
    // The breast in its ruff, and up into the neck.
    { at: [0, 0.145, 0.076], r: [0.0225, 0.0395, 0.0245], soft: 0.018 },
    { at: [0, 0.166, 0.05], to: [0, 0.182, 0.081], r: [0.027, 0.022], soft: 0.02 },
  ],
  0.014,
);

const HEAD = new Form(
  [
    { at: [0, 0.16, 0.062], to: [0, 0.2, 0.108], r: [0.0335, 0.0262], flat: 0.86 },
    // The skull, the broad cheeks with their fur, and a fine muzzle.
    { at: [0, 0.2155, 0.1235], r: [0.0215, 0.0195, 0.0225], soft: 0.014 },
    { at: [0.0135, 0.2055, 0.1225], r: [0.0142, 0.0158, 0.0185], pair: true, soft: 0.012 },
    { at: [0, 0.2085, 0.137], to: [0, 0.1985, 0.1765], r: [0.0142, 0.0062], soft: 0.012 },
    { at: [0, 0.199, 0.131], to: [0, 0.1938, 0.173], r: [0.0115, 0.0046], soft: 0.007 },
    { at: [0.0088, 0.2255, 0.1325], r: [0.0066, 0.0045, 0.0085], pair: true, soft: 0.007 },
    { at: [0.0142, 0.2285, 0.113], r: [0.0085, 0.0085, 0.0075], pair: true, soft: 0.008 },
  ],
  0.01,
);

/** The brush, from its root at the origin back along -z: full past the middle, drawn out to its tag. */
const BRUSH = new Form(
  [
    { at: [0, 0, 0.012], to: [0, 0, -0.045], r: [0.0095, 0.0165] },
    { at: [0, -0.001, -0.095], r: [0.0285, 0.0305, 0.062], soft: 0.03 },
    { at: [0, 0.001, -0.142], r: [0.0235, 0.025, 0.046], soft: 0.02 },
    { at: [0, 0.002, -0.17], to: [0, 0.004, -0.195], r: [0.0115, 0.004], soft: 0.018 },
  ],
  0.014,
);

/** From the wrist or the hock down: the bone, and a neat paw. */
const SHANK = new Form(
  [
    { at: [0, 0, 0], r: [0.0066, 0.0085, 0.0072] },
    { at: [0, 0.0005, -0.0046], r: [0.0036, 0.0074, 0.0046], soft: 0.004 },
    { at: [0, -0.004, 0], to: [0, -0.053, 0], r: [0.0058, 0.0046], soft: 0.006 },
    { at: [0, -0.0605, 0.0055], r: [0.0076, 0.0062, 0.0112], soft: 0.006 },
  ],
  0.005,
);
const WRIST = { up: 0.0145, band: 0.005 };

const BIB: Mark = {
  at: (p, n) =>
    Math.min(
      p[2] - 0.014 - 1.4 * Math.max(0, p[1] - 0.12),
      0.021 - Math.abs(p[0]) + (n[2] > 0.5 ? 0.008 : 0),
      0.185 - p[1],
    ),
  paint: CREAM,
};

function* bodyPart(level: AnimalLevel): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.22).wear('hair');
  const paint: Paint = (_p, n) => {
    const top = tone(RED, RUST, 0.7 * step(0.3, 0.98, n[1]));
    return tone(tone(top, PALE, 0.6 * step(0.3, -0.4, n[1])), CREAM, 0.75 * step(-0.55, -0.95, n[1]));
  };
  yield* TRUNK.skinning(h, {
    spine: [
      [0, 0.157, -0.084],
      [0, 0.159, -0.03],
      [0, 0.153, 0.028],
      [0, 0.156, 0.072],
    ],
    rings: near ? 22 : 8,
    seg: near ? 18 : 9,
    paint,
    marks: [BIB],
    fold: 0.02,
  });
  yield;
  return fineCoat(h.build(), GRAIN);
}

function* headPart(level: AnimalLevel): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.22).wear('hair');
  const paint: Paint = (p, n) => {
    const neck = step(0.108, 0.09, p[2]);
    const top = tone(RED, RUST, 0.45 * step(0.4, 1, n[1]));
    const hex = tone(top, PALE, 0.45 * step(0.3, -0.4, n[1]) * (1 - neck));
    // The dark line from the eye's corner down beside the nose.
    const [x, y, z] = [Math.abs(p[0]), p[1], p[2]];
    const t = Math.min(1, Math.max(0, (z - 0.146) / 0.022));
    const line = Math.hypot(
      x - lerp(0.0105, 0.006, t),
      y - lerp(0.2128, 0.2035, t),
      (z - lerp(0.146, 0.168, t)) * 0.6,
    );
    return tone(hex, SOOT, 0.55 * step(0.0036, 0.0012, line) * (near ? 1 : 0));
  };
  yield* HEAD.skinning(h, {
    spine: [
      [0, 0.166, 0.069],
      [0, 0.1875, 0.095],
      [0, 0.209, 0.119],
      [0, 0.2075, 0.14],
      [0, 0.1978, 0.171],
    ],
    rings: near ? 22 : 8,
    seg: near ? 18 : 8,
    round: 0.35,
    paint,
    marks: [
      // White from the lip back along the cheek to a point under the ear, down the throat into the bib.
      {
        at: (p, n) =>
          p[2] > 0.1
            ? Math.max(0.2055 - p[1] + (p[2] - 0.135) * -0.27, 0) +
              Math.min(0, 0.2055 - p[1] + (p[2] - 0.135) * -0.27)
            : Math.min(-n[1] + 0.12, 0.0235 - Math.abs(p[0]) + 0.1 * (p[2] - 0.08)),
        paint: CREAM,
      },
    ],
    fold: 0.014,
  });
  h.wear('warm');
  h.ball([0, 0.1998, 0.181], [0.0046, 0.0038, 0.0042], near ? 8 : 4, near ? 5 : 2, 0x1f1817);
  for (const s of [-1, 1]) {
    yield;
    // Tall ears, black velvet behind and pale within.
    leaf(h, {
      long: 0.045,
      wide: 0.0158,
      foot: 0.82,
      widest: 0.2,
      blunt: 1.5,
      tip: 0.8,
      furl: [1.15, 0.7],
      lean: 0.002,
      thick: near ? 0.0016 : 0.0004,
      rows: near ? 8 : 3,
      cols: near ? 6 : 2,
      rim: near ? 0x5a3a2c : undefined,
      back: 'hide',
      paint: (u, v, hollow) =>
        hollow
          ? tone(
              tone(0xe9cdb6, 0xb98a72, 0.5 * step(0.5, 0.05, u)),
              RED,
              0.6 * step(0.7, 1, Math.max(Math.abs(v), u)),
            )
          : tone(SOOT, RED, 0.75 * step(0.24, 0.05, u)),
      put: new Matrix4()
        .makeTranslation(s * 0.0142, 0.2282, 0.1125)
        .multiply(new Matrix4().makeRotationZ(-s * 0.2))
        .multiply(new Matrix4().makeRotationX(-0.06))
        .multiply(new Matrix4().makeRotationY(s * 0.28)),
    });
    const from: V3 = [0, 0.2165, 0.134];
    const out = norm([s * 0.8, 0.12, 0.6]);
    const at = HEAD.out(from, out);
    if (!near) {
      h.ball(add(at, out, -0.0008), [0.0026, 0.0026, 0.0034], 4, 2, 0x2a1a12);
      continue;
    }
    // An almond of dark with the amber in it, set aslant.
    const middle = add(at, out, -0.0014);
    h.spot(middle, out, 0.0046, 0.0022, 10, SOOT, 1.5, s * 0.42);
    h.spot(add(middle, out, 0.0009), out, 0.0034, 0.0018, 10, 0xd9942f, 1.15, 0);
    h.spot(add(middle, out, 0.0024), out, 0.0017, 0.0004, 8, 0x140d0b, 0.7, 0);
    h.spot(add(middle, norm([s * 0.6, 0.5, 0.62]), 0.0036), out, 0.0008, 0.0002, 6, 0xfff9ec);
    // The heavy upper lid, which is what makes it look mild.
    h.stroke(
      add(middle, [s * 0.004, 0.0032, -0.0048]),
      add(middle, [s * -0.0026, 0.0008, 0.0062]),
      [s * 0.7, 0.55, 0.5],
      0.0022,
      s * -0.0016,
      0x6e3a22,
    );
  }
  yield;
  return fineCoat(h.build(), GRAIN);
}

function* brushPart(level: AnimalLevel): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.22, 0.15).wear('fur');
  yield* BRUSH.skinning(h, {
    spine: [
      [0, 0, 0.004],
      [0, 0, -0.05],
      [0, 0, -0.11],
      [0, 0.003, -0.19],
    ],
    rings: near ? 18 : 6,
    seg: near ? 14 : 7,
    paint: (p, n) => {
      const top = tone(tone(RED, PALE, 0.4 * step(0.2, -0.6, n[1])), RUST, 0.5 * step(0.2, 1, n[1]));
      return tone(top, SOOT, 0.5 * step(-0.1, -0.142, p[2]));
    },
    marks: [
      {
        at: (p) =>
          -0.151 -
          p[2] +
          0.006 * Math.sin(Math.atan2(p[0], p[1]) * 5) +
          0.003 * Math.sin(Math.atan2(p[0], p[1]) * 9),
        paint: CREAM,
      },
    ],
    shade: 0.2,
  });
  yield;
  return fineCoat(h.build(), GRAIN);
}

function* shankPart(level: AnimalLevel): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.22, FORE.lower).wear('hide');
  yield* SHANK.skinning(h, {
    spine: [
      [0, 0.002, 0],
      [0, -0.028, 0],
      [0, -0.051, 0],
      [0, -0.0585, 0.003],
      [0, -0.0612, 0.011],
    ],
    rings: near ? 12 : 5,
    seg: near ? 8 : 5,
    round: 0.4,
    paint: (p, n) =>
      tone(tone(SOOT, RUST, 0.6 * step(-0.02, 0.004, p[1])), 0x4a3c37, 0.5 * step(0.2, 0.9, n[1])),
    shade: 0.3,
    fold: 0.008,
  });
  if (near)
    for (const [x, z] of [
      [-0.0046, 0.0128],
      [-0.0016, 0.0148],
      [0.0016, 0.0148],
      [0.0046, 0.0128],
    ] as const)
      h.ball([x, -0.0634, z], [0.0023, 0.0036, 0.0042], 5, 3, 0x3a2e2a);
  yield;
  return fineCoat(h.build(), GRAIN);
}

/** The fox's parts at a make. `stick` is the kinds' shared one: the arms and thighs, and far the whole leg. */
export function* foxArt(level: AnimalLevel, stick: BufferGeometry): Steps<WildArt> {
  const body = yield* bodyPart(level);
  yield;
  const head = yield* headPart(level);
  yield;
  const brush = yield* brushPart(level);
  yield;
  const near = level === 'near';
  // (Far, a leg is two sticks.)
  const lower = near ? yield* shankPart(level) : stick;
  const limbs: QuadLimbs = {
    upperFore: stick,
    upperHind: stick,
    lower,
    whole: stick,
    built: { upperFore: 1, upperHind: 1, lower: near ? FORE.lower : 1, whole: 1 },
    fetlock: near ? WRIST : undefined,
  };
  return {
    body,
    head,
    hips: FOX_LEGS.map((l) => [l.pivot[0], l.pivot[1], l.pivot[2]] as V3),
    neck: FOX.neck,
    shoulder: [0, 0, 0],
    stride: 0.26,
    shadow: 0.13,
    parts: { body, head, brush, stick, lower: near ? lower : undefined },
    legs: FOX_LEGS,
    limbs,
    near,
  };
}

// ---------------------------------------------------------------- how it goes

/** Its walk: low and easy, the back swaying. */
export const FOX_WALK: QuadGaitDef = {
  strike: [0.25, 0.75, 0, 0.5],
  duty: [0.62, 0.62],
  lift: [0.2, 0.16],
  freq: 1.7,
  rise: [0.014, 0.12, 2],
  pitch: [0.01, 0.0, 2],
  roll: [-0.02, 0.45, 1],
  sway: [0.05, 0.45, 1],
  nod: [0.04, 0.28, 2],
  hindAhead: 0,
  hindOut: 0,
  pace: 1.8,
  arch: [0.05, 0.1, 2],
  side: [0.12, 0.2, 1],
  twist: [0.07, 0.32, 1],
  fold: [0.9, 0.6],
};

/** Its trot: how a fox crosses a county, quick and level, all of the spring in the back. */
export const FOX_TROT: QuadGaitDef = {
  strike: [0.5, 0, 0, 0.5],
  duty: [0.4, 0.4],
  lift: [0.32, 0.24],
  freq: 2.3,
  rise: [0.035, 0.45, 2],
  pitch: [0.012, 0.2, 2],
  roll: [0.015, 0.0, 1],
  sway: [0.02, 0.0, 1],
  nod: [0.02, 0.25, 2],
  hindAhead: 0,
  hindOut: 0,
  pace: 4,
  arch: [0.075, 0.12, 2],
  side: [0.08, 0.1, 1],
  twist: [0.04, 0.3, 1],
  stretch: [0.02, 0.36, 2],
  fold: [1.1, 0.8],
};

/** The fox going: its feet set nearly in one line, as they are in snow. */
export function foxGo(
  legs: QuadLegs,
  gait: QuadGaitDef,
  ph: number,
  stride: number,
  out: QuadPose = newQuadPose(),
): QuadPose {
  quadGait(legs, gait, ph, stride, out);
  for (const f of out.feet) f[0] *= 0.42;
  return quadSolve(legs, out);
}

export interface FoxLook {
  /** The neck let down from its carriage (rad, + down) and the head's turn on the poll (+ down), and its turn to its left. */
  neck: number;
  poll: number;
  headYaw: number;
  /** The brush raised at its root (rad, + up) and swung (rad, + to its left), and its curve to the tip the same ways. */
  brushLift: number;
  brushSway: number;
  brushCurl: number;
  brushSweep: number;
}

export function newFoxLook(): FoxLook {
  return { neck: 0, poll: 0, headYaw: 0, brushLift: -0.75, brushSway: 0, brushCurl: 0.75, brushSweep: 0 };
}

/** How it carries itself as it goes, by the gait's phase: the head low and level, the brush out behind and a beat late. */
export function foxCarries(look: FoxLook, gait: 'walk' | 'trot', ph: number): FoxLook {
  const T = Math.PI * 2;
  const trot = gait === 'trot';
  look.neck = trot ? 0.42 : 0.3;
  look.poll = trot ? -0.36 : -0.22;
  look.headYaw = 0;
  look.brushLift = (trot ? -0.16 : -0.5) + 0.03 * Math.sin(T * 2 * (ph - 0.1));
  look.brushCurl = (trot ? 0.12 : 0.55) + 0.1 * Math.sin(T * 2 * (ph - 0.3));
  look.brushSway = 0.1 * Math.sin(T * (ph - 0.05));
  look.brushSweep = 0.34 * Math.sin(T * (ph - 0.24));
  return look;
}

/**
 * The fox stopped to look, a forepaw raised (`t` 0 to 1 how far up): its stand with the front left
 * leg folded at the wrist and lifted, the weight on the other three.
 */
export function foxPaw(legs: QuadLegs, t: number, breath: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', breath, out);
  out.sway = -0.003 * t;
  out.roll = -0.03 * t;
  bendBack(legs, out, 0.05 * t, -0.06 * t);
  quadSolve(legs, out);
  const leg = legs[0];
  const a = leg.rest[0] + 0.75 * t;
  out.upper[0] = lerp(out.upper[0], a, t);
  out.lower[0] = lerp(out.lower[0], a - leg.bend * 1.75, t);
  out.hoof[0] = lerp(out.hoof[0], 1.15, t);
  out.planted[0] = t < 0.05;
  return out;
}

const LEAP: Record<'rise' | 'pitch' | 'arch' | 'stretch' | 'fore' | 'foreFold' | 'hind' | 'hindFold', Keys> =
  {
    // Down on its haunches, the leap up and over, the dive.
    rise: [
      [0, 0],
      [0.2, -0.24],
      [0.3, -0.3],
      [0.38, 0.25],
      [0.54, 1.25],
      [0.68, 0.62],
      [0.77, 0.02],
      [0.84, -0.1],
      [0.99, 0],
    ],
    pitch: [
      [0, 0],
      [0.2, -0.04],
      [0.3, -0.24],
      [0.4, -0.62],
      [0.54, 0.05],
      [0.68, 0.78],
      [0.78, 0.7],
      [0.88, 0.22],
      [0.99, 0],
    ],
    arch: [
      [0, 0.05],
      [0.2, 0.32],
      [0.3, 0.42],
      [0.4, -0.22],
      [0.52, 0.4],
      [0.62, 0.55],
      [0.74, 0.1],
      [0.84, 0.35],
      [0.99, 0.05],
    ],
    stretch: [
      [0, 1],
      [0.28, 0.92],
      [0.4, 1.1],
      [0.54, 0.96],
      [0.7, 1.07],
      [0.84, 0.95],
      [0.99, 1],
    ],
    fore: [
      [0.3, 0.5],
      [0.42, 1.0],
      [0.54, 0.75],
      [0.66, 0.95],
      [0.76, 0.8],
    ],
    foreFold: [
      [0.3, 0.9],
      [0.42, 1.5],
      [0.54, 1.7],
      [0.66, 0.25],
      [0.76, 0.1],
    ],
    hind: [
      [0.36, -0.95],
      [0.46, -1.15],
      [0.58, -0.35],
      [0.7, -1.0],
      [0.8, -1.1],
    ],
    hindFold: [
      [0.36, 0.3],
      [0.46, 0.4],
      [0.58, 1.4],
      [0.7, 0.7],
      [0.8, 0.5],
    ],
  };

/**
 * The mouse-pounce, `u` 0 to 1: a crouch with everything gathered under it, a high arcing leap folded over at the top,
 * and down on the forefeet together with the nose after them.
 */
export function foxPounce(legs: QuadLegs, u: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', 0, out);
  const h = quadHeight(legs);
  out.rise = keyed(LEAP.rise, u) * h;
  out.pitch = keyed(LEAP.pitch, u);
  bendBack(legs, out, keyed(LEAP.arch, u), 0, 0, keyed(LEAP.stretch, u));
  out.nod = 0.1 * hump(u, 0.15, 0.4);
  quadSolve(legs, out);
  // Off the ground the legs go where the leap throws them, and are on it again as it comes down.
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const fore = i < 2;
    const [off, down] = fore ? [0.32, 0.77] : [0.37, 0.88];
    const air = smooth(off, off + 0.05, u) * (1 - smooth(down - 0.05, down + 0.03, u));
    out.planted[i] = air < 0.02;
    if (air <= 0) continue;
    const a = keyed(fore ? LEAP.fore : LEAP.hind, u);
    const fold = keyed(fore ? LEAP.foreFold : LEAP.hindFold, u);
    out.upper[i] = lerp(out.upper[i]!, a, air);
    out.lower[i] = lerp(out.lower[i]!, a - leg.bend * fold, air);
    out.splay[i] = out.splay[i]! * (1 - air);
    out.hoof[i] = lerp(out.hoof[i]!, fore ? 0.5 : 0.9, air);
  }
  return out;
}

/** What the head and the brush do through the pounce: ears on it, the nose driven down, the brush flung up to balance. */
export function foxPounceLook(look: FoxLook, u: number): FoxLook {
  look.headYaw = 0;
  // (Going up it looks down at the place, the whole way.)
  const going = hump(u, 0.28, 0.54);
  look.neck = 0.45 * hump(u, 0, 0.44) + 0.42 * going + 0.5 * smooth(0.5, 0.68, u) * (1 - smooth(0.9, 1, u));
  look.poll =
    -0.45 * hump(u, 0, 0.36) + 0.5 * going + 0.25 * smooth(0.55, 0.75, u) * (1 - smooth(0.88, 1, u));
  look.brushLift =
    -0.75 + 0.9 * smooth(0.0, 0.16, u) - 0.35 * smooth(0.34, 0.5, u) + 0.75 * hump(u, 0.36, 1.02);
  look.brushCurl = 0.75 - 0.6 * smooth(0.02, 0.2, u) + 0.5 * hump(u, 0.45, 0.9);
  look.brushSway = 0;
  look.brushSweep = 0.35 * Math.sin(u * 46) * hump(u, 0.06, 0.34);
  return look;
}

// ---------------------------------------------------------------- its matrices

const qm = newQuadMatrices();
const mT = new Matrix4();
const mR = new Matrix4();
const mM = new Matrix4();
const whip = newFlex();
const ARM = new Color(RED).lerp(new Color(RUST), 0.25);
const HAM = new Color(RED).lerp(new Color(RUST), 0.5);
const STOCKING = new Color(SOOT);

/** Writes a fox's parts into `frame` from a quadGait.ts pose on `art.legs`. */
export function poseFox(art: WildArt, q: QuadPose, base: Matrix4, look: FoxLook, frame: WildFrame): void {
  const F = FOX;
  const parts = art.parts;
  const start = frame.n;
  const [atRoot, atPoll] = [0.35 * look.headYaw, 0.65 * look.headYaw];
  poseQuad(art.legs!, art.limbs!, q, base, qm, F.neck, look.neck, atRoot, F.poll, look.poll, atPoll);
  emit(frame, parts.body).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, parts.head).copy(qm.head);
  bendLast(frame, qm.bend.head);
  const [tx, ty, tz] = F.tail;
  emit(frame, parts.brush)
    .copy(qm.body)
    .multiply(flexMatrix(q.flex, F.tail, mM))
    .multiply(mT.makeTranslation(tx, ty, tz))
    .multiply(mR.makeRotationY(-look.brushSway))
    .multiply(mR.makeRotationX(look.brushLift));
  bendLast(frame, setWhip(whip, 0, 0, F.brush, Math.PI, look.brushCurl, -look.brushSweep));
  for (let i = 0; i < 4; i++) {
    const hind = i >= 2;
    // The arm and the thigh in the coat, their tops in the body's.
    emit(frame, parts.stick, hind ? HAM : ARM)
      .copy(qm.upper[i]!)
      .multiply(mT.makeScale(hind ? 0.0148 : 0.0122, 1, hind ? 0.0205 : 0.0155));
    if (art.near) {
      emit(frame, parts.lower).copy(qm.lower[i]!);
      bendLast(frame, qm.bend.lower[i]!);
    } else
      emit(frame, parts.stick, STOCKING)
        .copy(qm.lower[i]!)
        .multiply(mT.makeScale(0.0082, 1, 0.009));
  }
  trueSize(frame, start);
}
