// The roe deer: how it is made, in its red summer coat and its gray winter one, and how it goes.
//
// A small fine deer: a deep chest and a tucked belly, the rump a little higher than the withers with its white
// patch behind, a slim neck, a short face with big dark eyes and a black nose, ears nearly as long as the face, and
// legs as fine as reeds: a forearm to a flat knee, a thigh and a gaskin to a hock whose point stands out behind,
// then cannon, fetlock, a sloping pastern and two small black claws. It is posed on quadGait.ts's four legs with
// gaits of its own; its back bends with them (flex.ts), its neck and head are one part that turns at the root and
// again at the poll, and each foot turns at its fetlock.
//
// Tile units, facing +z on y 0, 0.44 at the withers.
import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { flexMatrix, setWhip } from '../flex';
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
import { bendLast, emit, fineCoat, keyed, stickM, trueSize, type Keys, type WildFrame } from './wildFrame';
import type { WildArt } from './wildlife';

/** The roe's two coats: she changes in October and again in May. */
export type DeerCoat = 'summer' | 'winter';

export const DEER_COATS = {
  summer: {
    fur: 0xb5704a,
    back: 0x92563e,
    flank: 0xc98d63,
    under: 0xecd0a8,
    rump: 0xf8eedc,
    throat: 0xd9a87c,
    shin: 0xa9683f,
    face: 0xa86a48,
    inner: 0xf0dccb,
    tip: 0x3a2620,
  },
  winter: {
    fur: 0x94826f,
    back: 0x6d5f58,
    flank: 0xa39280,
    under: 0xcabda9,
    rump: 0xfcf8ee,
    throat: 0xf0e7d8,
    shin: 0x7c6c60,
    face: 0x837263,
    inner: 0xe9dfd2,
    tip: 0x3a3230,
  },
} as const;

/** The deer's skeleton (body frame, scale 1). */
export const DEER = {
  /** The neck's root in the chest, and the poll its head turns on. */
  neck: [0, 0.352, 0.09] as V3,
  poll: { at: [0.53, 0.199], way: 0.27, band: 0.026 } as Poll,
  /** The left ear's root on the head, and its length. */
  ear: [0.0138, 0.5688, 0.2135] as V3,
  earLength: 0.066,
  /** The left antler's burr on the head. */
  antler: [0.0135, 0.5775, 0.232] as V3,
  tail: [0, 0.418, -0.206] as V3,
  /** A winter coat (gray-brown), as a tint over the summer's foxy red (r, g, b; past 1 is allowed). */
  winter: [0.78, 1.0, 1.28] as V3,
  antlerColor: 0x7d664c,
};

/** Its coat is this much finer than a cow's (`fineCoat`). */
const GRAIN = 1.5;

const FORE = { upper: 0.15, lower: 0.168, bend: 1 as const, rest: [0.1, -0.05] as [number, number] };
const HIND = { upper: 0.165, lower: 0.178, bend: -1 as const, rest: [-0.44, 0.18] as [number, number] };
export const DEER_LEGS: QuadLegs = [
  quadLeg({ x: 0.032, z: 0.11, ...FORE }),
  quadLeg({ x: -0.032, z: 0.11, ...FORE }),
  quadLeg({ x: 0.034, z: -0.13, ...HIND }),
  quadLeg({ x: -0.034, z: -0.13, ...HIND }),
];

/** The body; `whole` with the haunches on it, for the far make, whose hind legs have none of their own. */
const trunk = (whole: boolean): Form =>
  new Form(
    [
      // The ribs, deep behind the elbows; the loin over the tucked belly; the round of the rump.
      { at: [0, 0.373, 0.042], r: [0.0525, 0.0845, 0.112] },
      { at: [0, 0.401, -0.062], r: [0.0445, 0.0565, 0.09], soft: 0.045 },
      { at: [0, 0.4045, -0.146], r: [0.0445, 0.0605, 0.066], soft: 0.03 },
      { at: [0.029, 0.37, -0.15], r: [0.0245, whole ? 0.072 : 0.045, 0.052], pair: true, soft: 0.026 },
      // The blade of the shoulder, the breast before it, and the withers.
      { at: [0.0285, 0.366, 0.1], r: [0.0225, 0.07, 0.042], tilt: 0.25, pair: true, soft: 0.022 },
      { at: [0, 0.349, 0.122], r: [0.035, 0.05, 0.039], soft: 0.03 },
      { at: [0, 0.443, 0.012], to: [0, 0.418, 0.096], r: [0.016, 0.02], soft: 0.045 },
    ],
    0.02,
  );
const TRUNK = trunk(false);

const HEAD = new Form(
  [
    // The neck, deep at the breast and slim at the throat.
    { at: [0, 0.352, 0.074], to: [0, 0.443, 0.149], r: [0.066, 0.0425], flat: 0.7 },
    { at: [0, 0.443, 0.149], to: [0, 0.536, 0.206], r: [0.0425, 0.0285], flat: 0.76, soft: 0.02 },
    // The skull, the cheeks, the short muzzle and the jaw under it.
    { at: [0, 0.5575, 0.224], r: [0.023, 0.0238, 0.0315], tilt: 0.4, soft: 0.02 },
    { at: [0.0098, 0.5415, 0.2345], r: [0.0118, 0.0185, 0.0235], tilt: 0.4, pair: true, soft: 0.014 },
    { at: [0, 0.5465, 0.25], to: [0, 0.519, 0.2985], r: [0.0195, 0.0122], flat: 0.9, soft: 0.016 },
    { at: [0, 0.5155, 0.3055], r: [0.0106, 0.011, 0.0112], soft: 0.008 },
    { at: [0, 0.5165, 0.3125], r: [0.0072, 0.0066, 0.0066], soft: 0.006 },
    { at: [0, 0.5325, 0.238], to: [0, 0.5075, 0.2945], r: [0.0145, 0.0082], flat: 0.86, soft: 0.01 },
    { at: [0.0172, 0.562, 0.2445], r: [0.0066, 0.006, 0.0115], tilt: 0.4, pair: true, soft: 0.008 },
    { at: [0.0165, 0.5725, 0.2145], r: [0.0085, 0.0088, 0.0088], pair: true, soft: 0.01 },
  ],
  0.012,
);

/** The arm: the shoulder's muscle, the elbow behind, the forearm to a flat broad knee. */
const ARM = new Form(
  [
    { at: [0, -0.01, -0.003], r: [0.02, 0.046, 0.033] },
    { at: [0, -0.052, -0.013], r: [0.0122, 0.0205, 0.016], soft: 0.016 },
    { at: [0, -0.045, -0.002], to: [0, -0.141, 0.0008], r: [0.0185, 0.0088], flat: 0.86, soft: 0.02 },
    { at: [0, -0.15, 0.0016], r: [0.0096, 0.0145, 0.0104], soft: 0.01 },
  ],
  0.012,
);

/**
 * The hindquarter: from the croup to the stifle in front and the buttock behind (near round about the hip, so its turning
 * is lost in the body), the gaskin to the hock, its point standing out behind.
 */
const THIGH = new Form(
  [
    { at: [0, 0.008, -0.02], r: [0.0262, 0.074, 0.073] },
    { at: [0, -0.046, 0.036], r: [0.0178, 0.036, 0.0275], soft: 0.034 },
    { at: [0, -0.058, 0.014], to: [0, -0.151, 0.0004], r: [0.034, 0.0088], flat: 0.62, soft: 0.028 },
    { at: [0, -0.1635, -0.002], r: [0.0092, 0.0165, 0.0108], soft: 0.01 },
    { at: [0, -0.1535, -0.0105], r: [0.0052, 0.0125, 0.0056], soft: 0.008 },
  ],
  0.014,
);
/** Where the white patch round the tail reaches over the hindquarter, in its own frame. */
const PATCH: V3 = [0, 0.03, -0.104];

/** From the knee or the hock down: the cannon and its tendon, the fetlock, the pastern forward to the hoof. */
const SHANK = new Form(
  [
    { at: [0, 0, 0], r: [0.0092, 0.013, 0.0102] },
    { at: [0, -0.008, 0.0004], to: [0, -0.128, 0.0004], r: [0.0074, 0.0062], flat: 0.86, soft: 0.01 },
    { at: [0, -0.024, -0.0042], to: [0, -0.126, -0.0038], r: [0.0038, 0.0036], soft: 0.004 },
    { at: [0, -0.1325, -0.0008], r: [0.0074, 0.0095, 0.0088], soft: 0.008 },
    { at: [0, -0.137, 0.0002], to: [0, -0.153, 0.0046], r: [0.0064, 0.0066], soft: 0.006 },
  ],
  0.008,
);
/** How high over its sole a foot turns. */
const FETLOCK = { up: 0.034, band: 0.011 };

function* limbs(level: AnimalLevel, coat: DeerCoat): Steps<QuadLimbs> {
  const near = level === 'near';
  const c = DEER_COATS[coat];
  const tall = DEER_LEGS[0].pivot[1];
  const legPaint =
    (y0: number) =>
    (p: V3, n: V3): number => {
      // Paler behind and inside, darker down the front of the shin.
      const base = tone(c.fur, c.shin, step(y0, y0 - 0.09, p[1]));
      return tone(tone(base, c.under, 0.5 * step(0.3, 0.95, -n[2])), c.back, 0.3 * step(0.4, 0.95, n[2]));
    };
  const upper = function* (
    form: Form,
    spine: V3[],
    rings: number,
    seg: number,
    paint: Paint,
    marks?: Mark[],
  ): Steps<BufferGeometry> {
    const h = new Hide(0.5, tall).wear('hair');
    yield* form.skinning(h, { spine, rings, seg, paint, marks, shade: 0.25, first: true, round: 0.4 });
    yield;
    return fineCoat(h.build(), GRAIN);
  };
  const low = new Hide(0.5, FORE.lower).wear('hide');
  yield* SHANK.skinning(low, {
    spine: [
      [0, 0.004, 0],
      [0, -0.06, 0],
      [0, -0.125, 0],
      [0, -0.139, 0.0008],
      [0, -0.1505, 0.0044],
    ],
    rings: near ? 11 : 5,
    seg: near ? 8 : 4,
    round: 0.3,
    paint: (_p, n) =>
      tone(tone(c.shin, c.under, 0.4 * step(0.3, 0.95, -n[2])), c.back, 0.35 * step(0.4, 0.95, n[2])),
    shade: 0.2,
    fold: 0.008,
    crowd: near ? [[0.86, 0.5]] : undefined,
  });
  low.wear('warm');
  const sole = -FORE.lower;
  const hoof = (x: number, r: number): void => {
    low.skin({
      rings: [
        { p: [x, sole + 0.0168, 0.0044] as V3, rx: r * 0.82, ry: r * 0.95 },
        { p: [x, sole + 0.009, 0.0066] as V3, rx: r * 0.96, ry: r * 1.2 },
        { p: [x, sole, 0.0088] as V3, rx: r, ry: r * 1.35 },
        { p: [x, sole, 0.0088] as V3, rx: 0, ry: 0 },
      ].filter((_, i) => near || i % 2 === 0),
      seg: near ? 6 : 4,
      up: [0, 0, 1],
      paint: 0x2b2321,
    });
  };
  if (near) for (const s of [-1, 1]) hoof(s * 0.0042, 0.0049);
  else hoof(0, 0.0082);
  const whole = new Hide(0.5, tall).wear('hide');
  whole.skin({
    rings: [
      { p: [0, 0.02, 0], rx: 0.018, ry: 0.024 },
      { p: [0, -tall * 0.5, 0.01], rx: 0.009, ry: 0.01 },
      { p: [0, -tall, 0.006], rx: 0.0085, ry: 0.0095 },
    ],
    seg: 3,
    up: [0, 0, 1],
    paint: c.fur,
  });
  yield;
  const upperFore = yield* upper(
    ARM,
    [
      [0, -0.004, 0],
      [0, -0.06, -0.004],
      [0, -0.112, -0.001],
      [0, -FORE.upper, 0],
    ],
    near ? 12 : 5,
    near ? 10 : 5,
    legPaint(-0.06),
  );
  const flank: Paint = (p, n) =>
    tone(legPaint(-0.09)(p, n), c.back, 0.5 * step(0.02, 0.08, p[1]) * step(0.2, 0.9, n[1]));
  return {
    upperFore,
    // (Far, one upper serves all four, a draw fewer: the haunch there is the body's.)
    upperHind: near
      ? yield* upper(
          THIGH,
          [
            [0, 0.04, -0.018],
            [0, 0, -0.012],
            [0, -0.06, 0.014],
            [0, -0.115, 0.008],
            [0, -HIND.upper, 0],
          ],
          13,
          12,
          flank,
          [{ at: (p) => 0.031 - Math.hypot(p[1] - PATCH[1], p[2] - PATCH[2]), paint: c.rump }],
        )
      : upperFore,
    lower: fineCoat(low.build(), GRAIN),
    whole: whole.build(),
    built: {
      upperFore: FORE.upper,
      upperHind: near ? HIND.upper : FORE.upper,
      lower: FORE.lower,
      whole: tall,
    },
    fetlock: FETLOCK,
  };
}

function* bodyPart(level: AnimalLevel, coat: DeerCoat): Steps<BufferGeometry> {
  const near = level === 'near';
  const c = DEER_COATS[coat];
  const winter = coat === 'winter';
  const h = new Hide(0.5).wear('hair');
  const paint: Paint = (p, n) => {
    const top = tone(c.fur, c.back, 0.75 * step(0.25, 0.95, n[1]));
    const side = tone(top, c.flank, 0.75 * step(0.35, -0.3, n[1]));
    return tone(side, c.under, step(-0.35, -0.85, n[1]) + 0.35 * step(0.36, 0.3, p[1]) * step(0, -0.1, p[2]));
  };
  // The target: a white patch round the tail with a clean edge that a herd follows through a wood.
  const target: Mark = {
    at: (p) => {
      const [x, y, z] = [p[0] / 0.047, (p[1] - 0.398) / 0.046, (p[2] + 0.214) / (winter ? 0.047 : 0.039)];
      return 1 - Math.sqrt(x * x + y * y + z * z) - (y > 0.5 ? 0.16 * Math.abs(x) : 0);
    },
    paint: c.rump,
  };
  yield* (near ? TRUNK : trunk(true)).skinning(h, {
    spine: [
      [0, 0.402, -0.17],
      [0, 0.4, -0.085],
      [0, 0.383, 0.02],
      [0, 0.37, 0.115],
    ],
    rings: near ? 22 : 10,
    seg: near ? 18 : 9,
    paint,
    marks: [target],
    fold: 0.035,
  });
  // The scut, no more than a tuft.
  h.wear('fur').ball([0, 0.418, -0.209], [0.0105, 0.0175, 0.0085], near ? 7 : 4, near ? 5 : 2, c.rump);
  yield;
  return fineCoat(h.build(), GRAIN);
}

function* headPart(level: AnimalLevel, coat: DeerCoat): Steps<BufferGeometry> {
  const near = level === 'near';
  const c = DEER_COATS[coat];
  const winter = coat === 'winter';
  const h = new Hide(0.5).wear('hair');
  // How far along the face, from the poll to the nose, and how far under its line.
  const ahead = (p: V3): number => (p[2] - 0.2) * 0.927 - (p[1] - 0.56) * 0.375;
  const under = (p: V3): number => (0.56 - p[1]) * 0.927 - (p[2] - 0.2) * 0.375;
  const eye: V3 = [0.0212, 0.5535, 0.2495];
  const paint: Paint = (p, n) => {
    const face = step(-0.01, 0.02, ahead(p));
    const neck = tone(c.fur, c.back, 0.5 * step(0.3, 0.95, n[1] - n[2] * 0.4));
    let hex = tone(neck, c.throat, 0.55 * step(0.25, 0.9, n[2] - n[1] * 0.4) * (1 - face));
    hex = tone(hex, c.face, 0.6 * face * step(0.1, 0.8, n[1]));
    // Pale about the eye and under the jaw, white at the lip and the chin, gray behind the nose.
    hex = tone(
      hex,
      c.under,
      0.5 * step(0.0185, 0.0105, Math.hypot(Math.abs(p[0]) - eye[0], p[1] - eye[1], p[2] - eye[2])),
    );
    hex = tone(hex, c.under, 0.6 * face * step(-0.2, -0.8, n[1]));
    if (winter)
      hex = tone(
        hex,
        c.throat,
        0.9 * step(0.024, 0.014, Math.hypot(p[0], (p[1] - 0.485) * 0.8)) * step(0.2, 0.6, n[2]),
      );
    return tone(hex, 0xf8f1e6, 0.95 * step(0.08, 0.09, ahead(p)) * step(0.0065, 0.0125, under(p)));
  };
  yield* HEAD.skinning(h, {
    spine: [
      [0, 0.363, 0.075],
      [0, 0.418, 0.127],
      [0, 0.482, 0.174],
      [0, 0.5385, 0.2085],
      [0, 0.547, 0.243],
      [0, 0.5205, 0.294],
    ],
    rings: near ? 26 : 11,
    seg: near ? 16 : 7,
    round: 0.3,
    paint,
    // The nose is black, and wet.
    marks: [{ at: (p) => Math.min(ahead(p) - 0.1182 + under(p) * 0.5, p[2] - 0.28), paint: 0x231a1a }],
    crowd: near ? [[0.95, 0.55]] : undefined,
    fold: 0.02,
  });
  h.wear('warm');
  yield;
  for (const s of [-1, 1]) {
    const from: V3 = [0, 0.5545, 0.2465];
    const out = norm([s * 0.95, 0.1, 0.22]);
    const at = HEAD.out(from, out);
    if (!near) {
      h.ball(add(at, out, -0.0016), [0.0038, 0.0062, 0.0068], 5, 3, 0x1d1413);
      // Far, the ears are the head's own.
      leaf(h, {
        long: 0.07,
        wide: 0.0185,
        foot: 0.5,
        widest: 0.45,
        blunt: 2.2,
        furl: [1.2, 0.6],
        lean: 0,
        thick: 0.0004,
        rows: 3,
        cols: 2,
        paint: (u, v, hollow) =>
          hollow
            ? tone(c.inner, c.tip, step(0.6, 1, Math.max(u, Math.abs(v))))
            : tone(c.fur, c.tip, step(0.75, 1, u)),
        put: earAt(new Matrix4(), s, 0.5, 0),
      });
      continue;
    }
    const middle = add(at, out, -0.003);
    // The dark rim of the lids, and the eye in it.
    h.spot(add(at, out, -0.0012), out, 0.0088, 0.0012, 12, 0x3a2620, 1.22, s * 0.35);
    h.ball(middle, [0.006, 0.0082, 0.0096], 10, 6, (p) =>
      tone(0x33201a, 0x100b0a, step(0.0098, 0.0045, Math.hypot(p[1] - middle[1], p[2] - middle[2]))),
    );
    const glint = norm([s * 0.82, 0.32, 0.5]);
    h.spot(
      add(middle, [glint[0] * 0.0055, glint[1] * 0.0072, glint[2] * 0.0082]),
      glint,
      0.0016,
      0.0002,
      8,
      0xfdf8ee,
    );
  }
  yield;
  return fineCoat(h.build(), GRAIN);
}

function* earPart(level: AnimalLevel, coat: DeerCoat): Steps<BufferGeometry> {
  const near = level === 'near';
  const c = DEER_COATS[coat];
  const h = new Hide(0.5, 0.57);
  leaf(h, {
    long: DEER.earLength,
    wide: 0.0172,
    foot: 0.48,
    widest: 0.45,
    blunt: 2.4,
    furl: [1.9, 0.85],
    lean: 0.004,
    thick: 0.0016,
    rows: near ? 8 : 4,
    cols: near ? 5 : 2,
    rim: c.tip,
    back: 'hide',
    paint: (u, v, hollow) => {
      const edge = Math.max(step(0.72, 1, Math.abs(v)), step(0.82, 1, u));
      return hollow
        ? tone(tone(c.inner, 0xffffff, 0.35 * step(0.75, 0.35, Math.abs(v))), c.tip, 0.85 * edge)
        : tone(tone(c.fur, c.back, 0.4 * step(0.3, 0, u)), c.tip, 0.8 * step(0.78, 1, u));
    },
  });
  yield;
  return fineCoat(h.build(), GRAIN);
}

/** A fawn's spots: two broken rows along each side of the back (points on the coat, and the way it faces). */
export const DEER_SPOTS: readonly [V3, V3][] = [-1, 1].flatMap((s) =>
  (
    [
      [0.5, [-0.15, -0.085, -0.02, 0.045]],
      [0.95, [-0.115, -0.05, 0.015]],
    ] as const
  ).flatMap(([a, zs]) =>
    zs.map((z): [V3, V3] => {
      const at = TRUNK.out([0, 0.39, z + s * 0.006], [s * Math.sin(a), Math.cos(a), 0]);
      return [at, TRUNK.normal(at)];
    }),
  ),
);

export function* deerArt(level: AnimalLevel, stick: BufferGeometry, coat: DeerCoat): Steps<WildArt> {
  const body = yield* bodyPart(level, coat);
  yield;
  const head = yield* headPart(level, coat);
  yield;
  const l = yield* limbs(level, coat);
  yield;
  const ear = level === 'near' ? yield* earPart(level, coat) : undefined;
  return {
    body,
    head,
    hips: DEER_LEGS.map((x) => [x.pivot[0], x.pivot[1], x.pivot[2]] as V3),
    neck: DEER.neck,
    shoulder: [0, 0, 0],
    stride: 0.36,
    shadow: 0.17,
    parts: {
      body,
      head,
      ear,
      stick,
      upper: l.upperFore,
      upperHind: l.upperHind,
      lower: l.lower,
    },
    legs: DEER_LEGS,
    limbs: l,
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- how it goes

/** Its walk: light and high on the leg, the head going a little with each forefoot. */
export const DEER_WALK: QuadGaitDef = {
  strike: [0.25, 0.75, 0, 0.5],
  duty: [0.62, 0.62],
  lift: [0.24, 0.18],
  freq: 1.45,
  rise: [0.014, 0.12, 2],
  pitch: [0.012, 0.0, 2],
  roll: [-0.022, 0.45, 1],
  sway: [0.03, 0.45, 1],
  nod: [0.055, 0.28, 2],
  hindAhead: 0,
  hindOut: 0,
  pace: 1.8,
  arch: [0.03, 0.1, 2],
  side: [0.055, 0.2, 1],
  twist: [0.05, 0.32, 1],
  poll: [-0.045, 0.33, 2],
  fold: [1.05, 0.7],
};

/** Its trot: up on its toes, a spring between the pairs. */
export const DEER_TROT: QuadGaitDef = {
  strike: [0.5, 0, 0, 0.5],
  duty: [0.36, 0.36],
  lift: [0.38, 0.28],
  freq: 2,
  rise: [0.055, 0.43, 2],
  pitch: [0.012, 0.2, 2],
  roll: [0.012, 0.0, 1],
  sway: [0.01, 0.0, 1],
  nod: [0.03, 0.3, 2],
  hindAhead: 0,
  hindOut: 0,
  pace: 4,
  arch: [0.055, 0.12, 2],
  side: [0.025, 0.1, 1],
  poll: [-0.03, 0.34, 2],
  fold: [1.25, 0.9],
};

const still = [0, 0, 1] as const;
/** Its flight: great bounds, off the hind feet and down on the fore. What the body does through one is `BOUND`. */
export const DEER_BOUND: QuadGaitDef = {
  strike: [0.5, 0.545, 0, 0.03],
  duty: [0.17, 0.17],
  lift: [0.5, 0.42],
  freq: 1.5,
  rise: still,
  pitch: still,
  roll: still,
  sway: still,
  nod: still,
  hindAhead: 0,
  hindOut: 0.15,
  pace: 8,
  fold: [1.5, 1],
};

const BOUND: Record<'rise' | 'pitch' | 'arch' | 'stretch' | 'nod' | 'poll', Keys> = {
  rise: [
    [0, 0.0],
    [0.08, -0.06],
    [0.19, 0.0],
    [0.34, 0.34],
    [0.5, 0.012],
    [0.59, -0.06],
    [0.7, 0.012],
    [0.84, 0.13],
  ],
  pitch: [
    [0, 0.02],
    [0.1, -0.16],
    [0.2, -0.3],
    [0.36, -0.06],
    [0.52, 0.2],
    [0.64, 0.2],
    [0.85, 0.08],
  ],
  arch: [
    [0, 0.42],
    [0.1, 0.2],
    [0.2, -0.14],
    [0.34, -0.24],
    [0.48, -0.1],
    [0.62, 0.24],
    [0.85, 0.52],
  ],
  stretch: [
    [0, 0.93],
    [0.2, 1.06],
    [0.36, 1.1],
    [0.52, 1.03],
    [0.68, 0.95],
    [0.88, 0.9],
  ],
  nod: [
    [0, 0.06],
    [0.2, 0.2],
    [0.36, 0.08],
    [0.55, -0.12],
    [0.75, -0.06],
  ],
  poll: [
    [0.05, 0.02],
    [0.22, 0.08],
    [0.5, -0.06],
    [0.8, -0.04],
  ],
};

/** The deer bounding at `ph` (0 to 1) of a bound that covers `stride`: the hind feet push at 0, the fore land at a half. */
export function deerBound(
  legs: QuadLegs,
  ph: number,
  stride: number,
  out: QuadPose = newQuadPose(),
): QuadPose {
  quadGait(legs, DEER_BOUND, ph, stride, out);
  out.rise = keyed(BOUND.rise, ph) * quadHeight(legs);
  out.pitch = keyed(BOUND.pitch, ph);
  out.nod = keyed(BOUND.nod, ph);
  out.poll = keyed(BOUND.poll, ph);
  bendBack(legs, out, keyed(BOUND.arch, ph), 0, 0, keyed(BOUND.stretch, ph));
  return quadSolve(legs, out);
}

export interface DeerLook {
  /** The neck let down from its carriage (rad, + down), turned at its root, and the head's turn on the poll (+ down). */
  neck: number;
  poll: number;
  headYaw: number;
  /** Each ear's flick (0 at rest, 1 turned back sharp) and how far both are pricked (0 easy, 1 forward). */
  flick: [number, number];
  prick: number;
  /**
   * How far a buck's antlers are grown (0 none, 1 whole) and whether they are still in velvet
   * (`buckAntlers` says when); a fawn wears its spots (spring and summer).
   */
  antlers: number;
  velvet: boolean;
  spots: boolean;
  /** A tint over the coat (white: the coat of the season is in the art itself, `wildArt('deer', level, coat)`). */
  coat: Color;
}

export function newDeerLook(): DeerLook {
  return {
    neck: 0.1,
    poll: 0,
    headYaw: 0,
    flick: [0, 0],
    prick: 0.5,
    antlers: 0,
    velvet: false,
    spots: false,
    coat: new Color(1, 1, 1),
  };
}

/** How a deer carries its neck and its head: `neck` and `poll` of a look, in what it is doing. */
export const DEER_CARRIAGE = {
  alert: [-0.12, -0.02],
  walk: [0.34, -0.26],
  trot: [0.12, -0.12],
  bound: [0.06, -0.12],
  graze: [1.72, -0.76],
} as const satisfies Record<string, readonly [neck: number, poll: number]>;

/** Sets a look's neck some of the way (`w`, 0 to 1) from one carriage to another. */
export function carry(
  look: DeerLook,
  from: keyof typeof DEER_CARRIAGE,
  to: keyof typeof DEER_CARRIAGE = from,
  w = 0,
): DeerLook {
  const [a, b] = [DEER_CARRIAGE[from], DEER_CARRIAGE[to]];
  look.neck = a[0] + (b[0] - a[0]) * w;
  look.poll = a[1] + (b[1] - a[1]) * w;
  return look;
}

/**
 * A roe buck's antlers by the season (0 spring to 3 winter) and the day of it (1 to 6): grown in velvet through
 * the winter, cleaned in spring, whole all summer, cast in late autumn.
 */
export function buckAntlers(season: number, day: number): { grown: number; velvet: boolean } {
  if (season === 0) return { grown: Math.min(1, 0.72 + day * 0.09), velvet: day < 3 };
  if (season === 1) return { grown: 1, velvet: false };
  if (season === 2) return { grown: day < 4 ? 1 : 0, velvet: false };
  return { grown: Math.min(0.75, day * 0.13), velvet: true };
}

/** The roe's coat: red from late spring, gray from the middle of autumn. */
export function deerCoat(season: number, day: number): DeerCoat {
  return season === 1 || (season === 0 && day >= 4) || (season === 2 && day <= 3) ? 'summer' : 'winter';
}

/**
 * The deer grazing (`down` 0 to 1 how far): the forehand let down between the shoulders, one forefoot before the
 * other, the back rounded a little (with the neck's `graze` carriage the muzzle is in the grass).
 */
export function deerGraze(legs: QuadLegs, down: number, t: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', t, out);
  out.pitch = 0.2 * down;
  out.rise -= 0.02 * down;
  out.feet[0][2] += 0.024 * down;
  out.feet[1][2] -= 0.026 * down;
  out.feet[3][2] += 0.02 * down;
  bendBack(legs, out, 0.1 * down);
  return quadSolve(legs, out);
}

// ---------------------------------------------------------------- its matrices

const qm = newQuadMatrices();
const mT = new Matrix4();
const mR = new Matrix4();
const mM = new Matrix4();
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();
const sideV = new Vector3();
const at3: V3 = [0, 0, 0];

/** Where an ear stands on the head (`s` 1 left, -1 right): out to the side and a little back, forward as it listens. */
function earAt(out: Matrix4, s: number, prick: number, flick: number): Matrix4 {
  const [x, y, z] = DEER.ear;
  return out
    .makeTranslation(s * x, y, z)
    .multiply(mR.makeRotationZ(-s * (1.02 - 0.3 * prick + 0.2 * flick)))
    .multiply(mR.makeRotationX(-(0.3 - 0.35 * prick + 0.35 * flick)))
    .multiply(mR.makeRotationY(s * (0.35 - 0.2 * prick + 1.2 * flick)));
}

/** Writes a deer's parts into `frame` from a quadGait.ts pose. */
export function poseDeer(art: WildArt, q: QuadPose, base: Matrix4, look: DeerLook, frame: WildFrame): void {
  const D = DEER;
  const parts = art.parts;
  const start = frame.n;
  const [atRoot, atPoll] = [0.4 * look.headYaw, 0.6 * look.headYaw];
  poseQuad(art.legs!, art.limbs!, q, base, qm, D.neck, look.neck, atRoot, D.poll, look.poll, atPoll);
  emit(frame, parts.body, look.coat).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, parts.head, look.coat).copy(qm.head);
  bendLast(frame, qm.bend.head);
  for (let i = 0; i < 4; i++) {
    emit(frame, i < 2 ? parts.upper : parts.upperHind, look.coat).copy(qm.upper[i]!);
    emit(frame, parts.lower, look.coat).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
  /** Something fixed to the head past the poll: its place on the straight head, where the bent one has it. */
  const onHead = (m: Matrix4): Matrix4 => {
    at3[0] = m.elements[12]!;
    at3[1] = m.elements[13]!;
    at3[2] = m.elements[14]!;
    return flexMatrix(qm.bend.head, at3, mT).multiply(m).premultiply(qm.head);
  };
  for (const s of parts.ear ? [0, 1] : []) {
    const f = look.flick[s]!;
    emit(frame, parts.ear, look.coat).copy(onHead(earAt(mM, s === 0 ? 1 : -1, look.prick, f)));
    bendLast(frame, setWhip(earBend, 0, 0, D.earLength, Math.PI / 2, -0.25 + 0.2 * look.prick - 0.5 * f));
  }
  if (look.antlers > 0)
    antlers(art, look, onHead(mM.identity().setPosition(0, D.antler[1], D.antler[2])), frame);
  if (look.spots && art.near) {
    // White spots in rows along its back: the round ends of sticks stood in the coat, carried by the back's bend.
    sideV.set(1, 0, 0).transformDirection(qm.body);
    for (const [pt, n] of DEER_SPOTS) {
      mM.copy(qm.body).multiply(flexMatrix(q.flex, pt, mT));
      vA.set(pt[0] - n[0] * 0.01, pt[1] - n[1] * 0.01, pt[2] - n[2] * 0.01).applyMatrix4(mM);
      vB.set(pt[0] + n[0] * 0.0012, pt[1] + n[1] * 0.0012, pt[2] + n[2] * 0.0012).applyMatrix4(mM);
      emit(frame, parts.stick, 0xf6efe2).copy(stickM(mR, vA, vB, 0.0135, sideV, 0.0185));
    }
  }
  trueSize(frame, start);
}
const earBend = { f: [0, 0, 0, 0], at: [0, 0, 0, 0] } as Parameters<typeof setWhip>[0];

/**
 * A roe buck's antlers: a rough burr, a beam with a kick back in it, a tine forward and one behind near the top. In
 * velvet they are short, thick and brown; cleaned, slim and dark with pale points. `head` puts the middle of the brow
 * where it is; far away the beam alone is drawn.
 */
function antlers(art: WildArt, look: DeerLook, head: Matrix4, frame: WildFrame): void {
  const stick = art.parts.stick;
  const g = look.antlers;
  const thick = look.velvet ? 1.75 : 1;
  const color = look.velvet ? 0x8d7862 : DEER.antlerColor;
  sideV.set(1, 0, 0).transformDirection(head);
  for (const s of [1, -1]) {
    const at = (v: Vector3, x: number, y: number, z: number): Vector3 =>
      v.set(s * (DEER.antler[0] + x * g), y * g, z * g).applyMatrix4(head);
    at(vA, 0, -0.004, 0);
    at(vB, 0.0085, 0.043, -0.001);
    at(vC, 0.0135, 0.082, -0.014);
    emit(frame, stick, color).copy(stickM(mR, vA, art.near ? vB : vC, 0.0046 * thick, sideV));
    if (!art.near) continue;
    emit(frame, stick, color).copy(stickM(mR, vB, vC, 0.0034 * thick, sideV));
    if (g < 0.6) continue;
    const point = look.velvet ? color : 0xc9b591;
    emit(frame, stick, point).copy(stickM(mR, vB, at(vA, 0.0095, 0.066, 0.022), 0.0028 * thick, sideV));
    at(vB, 0.012, 0.066, -0.008);
    emit(frame, stick, point).copy(stickM(mR, vB, at(vA, 0.0115, 0.08, -0.034), 0.0026 * thick, sideV));
  }
}
