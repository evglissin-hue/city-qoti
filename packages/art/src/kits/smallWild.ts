// The small wild ones that keep to themselves. The badger, a low gray wedge behind a striped face, on jointed legs
// (quadGait.ts) with a trundle of its own. And three that are a shape apiece for each thing they do, drawn whole in one
// piece each: the hedgehog (about its business, or a ball), the squirrel (sitting up with a nut, or going) and the
// otter (swimming, its back and rudder showing, or on its back with a fish). One piece is not one stiff thing: each
// carries a bend (flex.ts), so a hedgehog waddles, a squirrel bounds by folding in the middle and flicks its tail as
// it sits, and an otter goes through the water as a wave does.
//
// Tile units, facing +z; standing on y 0, or for the otter with the water's face at y 0.
import { Matrix4, type BufferGeometry } from 'three';
import { newFlex, setBack, setJoint } from '../flex';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { quadLeg, type QuadGaitDef, type QuadLegs, type QuadPose } from '../quadGait';
import type { AnimalLevel } from './animals';
import { add, Hide, norm, step, tone, type Mark, type Paint } from './coat';
import { newQuadMatrices, poseQuad, type Poll, type QuadLimbs } from './limbs';
import { Form, leaf } from './sculpt';
import { bendLast, emit, fineCoat, hump, trueSize, type WildFrame } from './wildFrame';
import type { WildArt } from './wildlife';

// ---------------------------------------------------------------- the badger

const GRAY = 0xa29c97;
const SILVER = 0xcfc9c1;
const DARK = 0x37312f;
const WHITE = 0xf8f3e8;

const FORE = { upper: 0.044, lower: 0.04, bend: 1 as const, rest: [0.2, -0.12] as [number, number] };
const HIND = { upper: 0.05, lower: 0.04, bend: -1 as const, rest: [-0.4, 0.24] as [number, number] };
const BADGER_LEGS: QuadLegs = [
  quadLeg({ x: 0.034, z: 0.07, ...FORE }),
  quadLeg({ x: -0.034, z: 0.07, ...FORE }),
  quadLeg({ x: 0.039, z: -0.088, ...HIND }),
  quadLeg({ x: -0.039, z: -0.088, ...HIND }),
];

/** The badger's skeleton: the neck's root, and the poll its head turns on. */
const BADGER = {
  neck: [0, 0.1, 0.066] as V3,
  poll: { at: [0.106, 0.108], way: -0.15, band: 0.016 } as Poll,
};

/** Its trundle: the weight thrown from side to side over short legs, the head low and swinging. */
export const BADGER_WALK: QuadGaitDef = {
  strike: [0.25, 0.75, 0, 0.5],
  duty: [0.64, 0.64],
  lift: [0.24, 0.18],
  freq: 1.6,
  rise: [0.03, 0.12, 2],
  pitch: [0.02, 0.02, 2],
  roll: [-0.075, 0.45, 1],
  sway: [0.12, 0.45, 1],
  nod: [0.05, 0.28, 2],
  hindAhead: 0,
  hindOut: 0,
  pace: 1.8,
  arch: [0.05, 0.1, 2],
  side: [0.13, 0.2, 1],
  twist: [0.12, 0.32, 1],
  fold: [0.9, 0.7],
};

const BADGER_TRUNK = new Form(
  [
    // A wedge: broad across the hips, the back a long low bow, narrowing into the shoulders and a thick neck.
    { at: [0, 0.105, -0.05], r: [0.064, 0.056, 0.098] },
    { at: [0, 0.107, -0.106], r: [0.056, 0.051, 0.05], soft: 0.03 },
    { at: [0, 0.1, 0.042], r: [0.0485, 0.0475, 0.062], soft: 0.04 },
    { at: [0, 0.1, 0.055], to: [0, 0.104, 0.104], r: [0.0395, 0.0315], soft: 0.03 },
    { at: [0.038, 0.082, -0.1], r: [0.0265, 0.043, 0.041], pair: true, soft: 0.022 },
    { at: [0.0355, 0.0815, 0.063], r: [0.0225, 0.0385, 0.0335], pair: true, soft: 0.02 },
    // The tail, a broad pale tuft.
    { at: [0, 0.112, -0.15], to: [0, 0.098, -0.192], r: [0.0155, 0.0095], flat: 1.25, soft: 0.016 },
  ],
  0.02,
);

const BADGER_HEAD = new Form(
  [
    { at: [0, 0.099, 0.058], to: [0, 0.106, 0.108], r: [0.036, 0.0275] },
    { at: [0, 0.107, 0.124], r: [0.0262, 0.0245, 0.031], soft: 0.016 },
    { at: [0.0125, 0.1, 0.126], r: [0.0158, 0.0175, 0.0215], pair: true, soft: 0.012 },
    { at: [0, 0.102, 0.14], to: [0, 0.0885, 0.2], r: [0.0205, 0.0104], soft: 0.014 },
    { at: [0, 0.0925, 0.14], to: [0, 0.0835, 0.193], r: [0.0145, 0.0072], soft: 0.008 },
    { at: [0.0205, 0.1215, 0.116], r: [0.0068, 0.0068, 0.0062], pair: true, soft: 0.006 },
  ],
  0.012,
);

export function* badgerArt(level: AnimalLevel): Steps<WildArt> {
  const near = level === 'near';
  const grain = 2.3;
  const body = new Hide(0.17).wear('fur');
  yield* BADGER_TRUNK.skinning(body, {
    spine: [
      [0, 0.104, -0.175],
      [0, 0.106, -0.13],
      [0, 0.105, -0.05],
      [0, 0.101, 0.04],
      [0, 0.103, 0.09],
    ],
    rings: near ? 24 : 10,
    seg: near ? 20 : 9,
    paint: (p, n) => {
      // Grizzled gray combed back, paler down the sides, black below where it goes to ground.
      const top = tone(GRAY, 0x7d7674, 0.55 * step(0.45, 1, n[1]));
      const side = tone(top, SILVER, 0.75 * step(0.35, -0.15, n[1]));
      const tail = step(-0.14, -0.155, p[2]);
      return tone(
        tone(side, SILVER, tail),
        DARK,
        step(-0.24, -0.6, n[1]) * (1 - tail) * step(0.115, 0.09, p[1]),
      );
    },
    fold: 0.03,
  });
  const head = new Hide(0.17).wear('hair');
  // White, with a black band from beside the nose through the eye to the ear, and black under the throat.
  const band: Mark = {
    at: (p) => {
      if (p[2] < 0.108 || p[2] > 0.198) return -1;
      // How far round from the top of the head a point is, about the line down the middle of it.
      const line = 0.103 - 0.235 * Math.max(0, p[2] - 0.13);
      const round = Math.atan2(Math.abs(p[0]), p[1] - line);
      const [from, to] = [0.4 + 0.1 * step(0.15, 0.19, p[2]), 1.3 - 0.25 * step(0.15, 0.19, p[2])];
      return Math.min(round - from, to - round) * 0.02;
    },
    paint: DARK,
  };
  yield;
  yield* BADGER_HEAD.skinning(head, {
    spine: [
      [0, 0.099, 0.068],
      [0, 0.105, 0.1],
      [0, 0.105, 0.13],
      [0, 0.0955, 0.163],
      [0, 0.087, 0.196],
    ],
    rings: near ? 22 : 9,
    seg: near ? 18 : 9,
    round: 0.35,
    paint: (p, n) => {
      const neck = step(0.115, 0.1, p[2]);
      const nape = tone(tone(GRAY, SILVER, 0.5 * step(0.3, -0.2, n[1])), DARK, step(0.05, -0.35, n[1]));
      return tone(tone(WHITE, DARK, step(-0.72, -0.9, n[1]) * step(0.16, 0.14, p[2])), nape, neck);
    },
    marks: [band],
    fold: 0.014,
  });
  head.wear('warm');
  head.ball([0, 0.0895, 0.2075], [0.0072, 0.0058, 0.0052], near ? 9 : 5, near ? 6 : 3, 0x241c1b);
  for (const s of [-1, 1]) {
    leaf(head, {
      long: 0.0125,
      wide: 0.0082,
      foot: 0.95,
      widest: 0.2,
      blunt: 3,
      furl: [0.9, 0.7],
      lean: 0,
      thick: near ? 0.0018 : 0.0004,
      rows: near ? 5 : 2,
      cols: near ? 5 : 2,
      rim: near ? WHITE : undefined,
      paint: (u, v, hollow) =>
        tone(hollow ? 0x6b5a54 : DARK, WHITE, 0.95 * step(0.6, 0.85, Math.max(u, Math.abs(v) * 0.9))),
      put: new Matrix4()
        .makeTranslation(s * 0.0212, 0.1225, 0.1155)
        .multiply(new Matrix4().makeRotationZ(-s * 0.55))
        .multiply(new Matrix4().makeRotationY(s * 0.4)),
    });
    if (!near) continue;
    const out = norm([s * 0.8, 0.5, 0.45]);
    const at = BADGER_HEAD.out([0, 0.1035, 0.156], out);
    head.ball(add(at, out, -0.0008), [0.0028, 0.003, 0.0034], 9, 6, 0x120e0d);
    head.spot(add(at, norm([s * 0.6, 0.7, 0.5]), 0.0022), out, 0.0007, 0.0002, 6, 0xfdf8ec);
  }
  const limb = function* (
    form: Form,
    spine: V3[],
    ground: number,
    rings: number,
    seg: number,
  ): Steps<BufferGeometry> {
    yield;
    const h = new Hide(0.17, ground).wear('hair');
    yield* form.skinning(h, { spine, rings, seg, paint: DARK, shade: 0.3, round: 0.4 });
    if (form === BADGER_SHANK && near) {
      // The claws it digs with.
      h.wear('warm');
      for (const [x, z] of [
        [-0.0088, 0.0165],
        [-0.003, 0.0188],
        [0.003, 0.0188],
        [0.0088, 0.0165],
      ] as const)
        h.bar(
          [
            [x, -0.0335, z],
            [x * 1.06, -0.0355, z + 0.006],
            [x * 1.08, -0.0392, z + 0.0095],
          ],
          [0.0021, 0.0016, 0],
          5,
          0xb9ab97,
        );
    }
    return fineCoat(h.build(), grain);
  };
  const upper = yield* limb(
    BADGER_ARM,
    [
      [0, 0.006, 0],
      [0, -0.02, 0],
      [0, -FORE.upper, 0],
    ],
    0.08,
    near ? 9 : 4,
    near ? 11 : 6,
  );
  const lower = yield* limb(
    BADGER_SHANK,
    [
      [0, 0, 0],
      [0, -0.02, 0],
      [0, -0.032, 0.004],
      [0, -0.034, 0.0125],
    ],
    FORE.lower,
    near ? 11 : 5,
    near ? 11 : 6,
  );
  const limbs: QuadLimbs = {
    upperFore: upper,
    upperHind: upper,
    lower,
    whole: upper,
    built: { upperFore: FORE.upper, upperHind: FORE.upper, lower: FORE.lower, whole: 0.08 },
    fetlock: { up: 0.013, band: 0.007 },
  };
  yield;
  const parts = { body: fineCoat(body.build(), grain), head: fineCoat(head.build(), grain), upper, lower };
  yield;
  return {
    body: parts.body,
    head: parts.head,
    hips: BADGER_LEGS.map((l) => [...l.pivot] as V3),
    neck: BADGER.neck,
    shoulder: [0, 0, 0],
    stride: 0.15,
    shadow: 0.09,
    parts,
    legs: BADGER_LEGS,
    limbs,
    near,
  };
}

const BADGER_ARM = new Form(
  [
    { at: [0, -0.008, 0], r: [0.0158, 0.024, 0.0185] },
    { at: [0, -0.014, 0], to: [0, -0.044, 0], r: [0.0162, 0.0135], soft: 0.012 },
  ],
  0.01,
);
const BADGER_SHANK = new Form(
  [
    { at: [0, 0.002, 0], to: [0, -0.028, 0], r: [0.0138, 0.0112] },
    { at: [0, -0.033, 0.0068], r: [0.0142, 0.0076, 0.0148], soft: 0.008 },
  ],
  0.008,
);

const qm = newQuadMatrices();

/** What a badger does with its head: down from its carriage at the neck's root and at the poll (rad), and to its left. */
export interface BadgerLook {
  neck: number;
  poll: number;
  yaw: number;
}

/** Writes a badger into `frame` from a quadGait.ts pose. */
export function poseBadger(
  art: WildArt,
  q: QuadPose,
  base: Matrix4,
  look: BadgerLook,
  frame: WildFrame,
): void {
  const start = frame.n;
  const { neck, poll } = BADGER;
  poseQuad(
    art.legs!,
    art.limbs!,
    q,
    base,
    qm,
    neck,
    look.neck,
    look.yaw * 0.5,
    poll,
    look.poll,
    look.yaw * 0.5,
  );
  emit(frame, art.parts.body).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, art.parts.head).copy(qm.head);
  bendLast(frame, qm.bend.head);
  for (let i = 0; i < 4; i++) {
    emit(frame, art.parts.upper).copy(qm.upper[i]!);
    emit(frame, art.parts.lower).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
  trueSize(frame, start);
}

// ---------------------------------------------------------------- the hedgehog

/** The hedgehog: a dome of spines with a pointed face in front, 0.12 long, or rolled into a ball. */
export function* hedgehogPiece(level: AnimalLevel, ball: boolean): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.06);
  const FUR = 0xb8997b;
  const ROOT = 0x4b3a31;
  const BAND = 0x6e5444;
  const TIP = 0xe9dcc4;
  const c: V3 = ball ? [0, 0.0315, 0] : [0, 0.0285, -0.0045];
  const r: V3 = ball ? [0.0345, 0.0315, 0.0345] : [0.0325, 0.032, 0.0445];
  h.wear('fur');
  if (ball) h.ball(c, r, near ? 12 : 8, near ? 8 : 6, near ? ROOT : 0x64503f);
  else {
    const body = new Form(
      [
        { at: c, r: [r[0] * 0.97, r[1] * 0.97, r[2] * 0.97] },
        // The brow running into a pointed snout, the soft skirt of fur under the spines.
        { at: [0, 0.0262, 0.033], r: [0.0182, 0.0178, 0.0155], soft: 0.012 },
        { at: [0, 0.0245, 0.043], to: [0, 0.0208, 0.0605], r: [0.0118, 0.0052], soft: 0.01 },
        { at: [0, 0.017, -0.004], r: [0.0322, 0.0148, 0.0425], soft: 0.012 },
      ],
      0.01,
    );
    yield* body.skinning(h, {
      spine: [
        [0, 0.026, -0.035],
        [0, 0.027, 0],
        [0, 0.026, 0.032],
        [0, 0.0225, 0.053],
      ],
      rings: near ? 20 : 9,
      seg: near ? 16 : 9,
      paint: (p, n) => {
        const face = step(0.026, 0.035, p[2] + 0.3 * (0.03 - p[1]));
        const skirt = step(0.0205, 0.014, p[1]);
        const fur = tone(0xd8c0a1, FUR, 0.8 * step(0.0, 0.8, n[1]) + 0.35 * step(0.05, 0.043, p[2]));
        return tone(tone(near ? ROOT : 0x64503f, FUR, skirt), fur, face);
      },
      fold: 0.012,
    });
  }
  // The spines, brown with a pale tip, laid back over the dome as thick as they will go.
  h.wear('warm');
  const count = near ? (ball ? 340 : 400) : ball ? 130 : 170;
  for (let i = 0; i < count; i++) {
    if (i % 20 === 0) yield;
    // Even over the whole: a turn of the golden angle for each.
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * 2.39996;
    const k = Math.sqrt(1 - y * y);
    const d: V3 = [Math.cos(a) * k, y, Math.sin(a) * k];
    const at: V3 = [c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]];
    // None below the skirt, nor on the brow under its fringe.
    if (at[1] < (ball ? 0.006 : 0.0195)) continue;
    if (!ball && at[2] > 0.0325 - 0.55 * Math.max(0, 0.047 - at[1])) continue;
    const jog = ((i * 7919) % 97) / 97 - 0.5;
    const cross = ((i * 104729) % 89) / 89 - 0.5;
    const lean: V3 = ball
      ? [jog * 0.9, 0.3 + cross * 0.5, cross * 0.7]
      : [jog * 0.7, 0.05 + cross * 0.4, -1.15];
    const way = norm(add(d, lean, 0.95));
    const long = (near ? 0.0135 : 0.0165) * (1 + 0.3 * jog);
    const w = near ? 0.00125 : 0.0024;
    const root = add(at, d, -0.0012);
    h.bar(
      near ? [root, add(at, way, long * 0.6), add(at, way, long)] : [root, add(at, way, long)],
      near ? [w, w * 0.9, 0] : [w, 0],
      3,
      (p) => {
        const u = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) / long;
        return u < 0.3 ? (i % 3 ? BAND : 0x8a6d58) : near && u < 0.75 ? tone(BAND, TIP, 0.75) : TIP;
      },
    );
  }
  yield;
  if (ball) return fineCoat(h.build(), 3);
  h.ball([0, 0.0212, 0.0652], [0.0034, 0.003, 0.003], near ? 8 : 4, near ? 5 : 2, 0x1f1716);
  for (const s of [-1, 1]) {
    h.ball(
      [s * (near ? 0.0096 : 0.0104), 0.0284, 0.0476],
      [0.0027, 0.0032, 0.0032],
      near ? 9 : 4,
      near ? 6 : 2,
      0x140f0e,
    );
    if (near) {
      h.ball([s * 0.0148, 0.037, 0.0338], [0.0056, 0.0062, 0.0026], 8, 4, 0x9a7b66);
      h.spot([s * 0.0117, 0.0301, 0.049], norm([s * 0.8, 0.45, 0.45]), 0.0008, 0.0002, 6, 0xfdf8ec);
    }
    for (const z of [0.022, -0.028])
      h.ball([s * 0.0172, 0.0035, z + 0.004], [0.0062, 0.0036, 0.0085], near ? 7 : 4, near ? 4 : 2, 0x8d6e5b);
  }
  return fineCoat(h.build(), 3);
}

const bend = newFlex();
const mA = new Matrix4();
const mB = new Matrix4();

/**
 * Writes a hedgehog: a ball, breathing quicker for its fright, or pottering (`step` its paces so far, `going` 0 stood
 * with its nose at work to 1 on its way), `t` seconds.
 */
export function poseHedgehog(
  art: WildArt,
  ball: boolean,
  step: number,
  going: number,
  t: number,
  base: Matrix4,
  frame: WildFrame,
): void {
  const start = frame.n;
  if (ball) {
    const breath = 1 + Math.sin(t * 6) * 0.012;
    emit(frame, art.parts.other)
      .copy(base)
      .multiply(mA.makeScale(breath, breath, breath));
    trueSize(frame, start);
    return;
  }
  // From foot to foot, the rump going one way as the shoulders go the other; standing, the nose up and about.
  const w = step * Math.PI * 2;
  const sniff = 1 - going;
  emit(frame, art.parts.body)
    .copy(base)
    .multiply(mA.makeTranslation(0, (0.0012 + 0.001 * Math.cos(w * 2)) * going, 0))
    .multiply(mA.makeRotationZ(0.085 * Math.sin(w) * going))
    .multiply(
      mB.makeRotationX(
        0.03 * Math.cos(w * 2) * going -
          0.1 * sniff * (0.5 + 0.5 * Math.sin(t * 0.9)) +
          0.02 * Math.sin(t * 13) * sniff,
      ),
    );
  setBack(
    bend,
    0.024,
    -0.004,
    0.03,
    0.04 * Math.cos(w * 2) * going,
    0.16 * Math.sin(w + 0.6) * going + 0.24 * sniff * Math.sin(t * 0.7),
    0.12 * Math.sin(w - 0.7) * going,
    1 + 0.012 * Math.sin(t * 3),
  );
  bendLast(frame, bend);
  trueSize(frame, start);
}

// ---------------------------------------------------------------- the squirrel

const SQ_RED = 0xc4652f;
const SQ_DEEP = 0x8f4122;
const SQ_PALE = 0xdf9558;
const SQ_WHITE = 0xfbf3e4;

/** Where a sitting squirrel's tail leaves it, and where a going one folds. */
const TAIL = { y: 0.014, z: -0.0265 };
const WAIST = { y: 0.037, z: -0.012 };

/** The red squirrel: sitting up with something in its paws, or going, halfway between bunched and stretched. 0.14 long. */
export function* squirrelPiece(level: AnimalLevel, run: boolean): Steps<BufferGeometry> {
  const near = level === 'near';
  const grain = 3.4;
  const h = new Hide(0.12).wear('hair');
  const fur: Paint = (_p, n) =>
    tone(tone(SQ_RED, SQ_DEEP, 0.6 * step(0.35, 1, n[1])), SQ_PALE, 0.5 * step(0.2, -0.5, n[1]));
  const skin = function* (
    form: Form,
    spine: V3[],
    rings: number,
    seg: number,
    paint: Paint,
    marks?: Mark[],
    first = false,
  ): Steps<void> {
    yield* form.skinning(h, {
      spine,
      rings: near ? rings : Math.max(4, Math.round(rings * 0.42)),
      seg: near ? seg : Math.max(5, Math.round(seg * 0.5)),
      paint,
      marks,
      first,
      fold: 0.01,
    });
  };
  const hc: V3 = run ? [0, 0.0475, 0.047] : [0, 0.0785, 0.0165];
  const skull = new Form(
    [
      { at: hc, r: [0.0118, 0.0112, 0.0138] },
      { at: add(hc, [0.0052, -0.003, 0.003]), r: [0.0066, 0.0066, 0.0082], pair: true, soft: 0.006 },
      { at: add(hc, [0, -0.0034, 0.011]), r: [0.0066, 0.0058, 0.0078], soft: 0.007 },
      ...(run ? [] : [{ at: add(hc, [0, -0.012, -0.007]), r: [0.0105, 0.012, 0.0105] as V3, soft: 0.01 }]),
    ],
    0.007,
  );
  const bib: Mark = {
    at: (p, n) =>
      run
        ? -n[1] - 0.45
        : Math.min(
            n[2] * 1.1 - 0.36 - n[1] * 0.3,
            0.0135 + 0.05 * (p[1] - 0.04) - Math.abs(p[0]) - 0.02 * step(0.022, 0.008, p[1]),
          ),
    paint: SQ_WHITE,
  };
  if (run) {
    // As it is halfway through a bound: the legs under it, to be thrown out and drawn in by the bend at its waist.
    const body = new Form(
      [
        { at: [0, 0.034, -0.03], r: [0.0165, 0.0182, 0.0235], tilt: -0.1 },
        { at: [0, 0.036, 0.004], r: [0.0138, 0.0148, 0.03], soft: 0.014 },
        { at: [0, 0.04, 0.026], to: [0, 0.046, 0.042], r: [0.0122, 0.0102], soft: 0.01 },
        // The thighs and the shoulders, round the tops of the legs.
        { at: [0.0118, 0.0285, -0.031], r: [0.0086, 0.014, 0.0155], pair: true, soft: 0.008 },
        { at: [0.0088, 0.034, 0.02], r: [0.007, 0.0105, 0.0095], pair: true, soft: 0.007 },
      ],
      0.008,
    );
    yield* skin(
      body,
      [
        [0, 0.034, -0.045],
        [0, 0.036, -0.012],
        [0, 0.037, 0.018],
        [0, 0.044, 0.04],
      ],
      20,
      14,
      fur,
      [bib],
    );
    for (const s of [-1, 1]) {
      // The shank back to the heel and the long foot forward; the arm straight down to a small paw.
      h.bar(
        [
          [s * 0.0142, 0.0255, -0.0235],
          [s * 0.0148, 0.0135, -0.0325],
          [s * 0.0148, 0.0056, -0.0375],
          [s * 0.0152, 0.0042, -0.026],
          [s * 0.0155, 0.0038, -0.0125],
        ],
        [0.0072, 0.0046, 0.0032, 0.0036, 0.001],
        near ? 7 : 4,
        (p) => tone(SQ_PALE, SQ_RED, step(0.006, 0.018, p[1])),
      );
      h.bar(
        [
          [s * 0.0098, 0.032, 0.0225],
          [s * 0.0104, 0.0185, 0.0245],
          [s * 0.0104, 0.0062, 0.029],
          [s * 0.0104, 0.0034, 0.0375],
        ],
        [0.0062, 0.0042, 0.003, 0.0012],
        near ? 7 : 4,
        (p) => tone(SQ_PALE, SQ_RED, step(0.006, 0.018, p[1])),
      );
    }
  } else {
    const body = new Form(
      [
        // Sat on its haunches with its back rounded, the shoulders over its paws.
        { at: [0, 0.026, -0.003], r: [0.0205, 0.0265, 0.0225], tilt: -0.15 },
        { at: [0, 0.05, 0.006], r: [0.0148, 0.0205, 0.0155], tilt: -0.35, soft: 0.014 },
        { at: [0.0158, 0.0185, 0.003], r: [0.0092, 0.0175, 0.0192], tilt: 0.25, pair: true, soft: 0.006 },
      ],
      0.012,
    );
    yield* skin(
      body,
      [
        [0, 0.012, -0.003],
        [0, 0.03, -0.004],
        [0, 0.05, 0.004],
        [0, 0.064, 0.009],
      ],
      18,
      16,
      fur,
      [bib],
    );
    for (const s of [-1, 1]) {
      // A long hind foot, an arm up to the nut.
      h.bar(
        [
          [s * 0.0158, 0.0052, -0.008],
          [s * 0.0162, 0.0044, 0.008],
          [s * 0.0168, 0.0042, 0.0285],
          [s * 0.0168, 0.0036, 0.033],
        ],
        [0.004, 0.0046, 0.0044, 0.0008],
        near ? 7 : 4,
        SQ_PALE,
      );
      h.bar(
        [
          [s * 0.0108, 0.056, 0.0085],
          [s * 0.0132, 0.0475, 0.017],
          [s * 0.0092, 0.05, 0.025],
          [s * 0.0038, 0.0538, 0.0292],
        ],
        [0.0056, 0.0045, 0.0036, 0.0028],
        near ? 7 : 4,
        SQ_RED,
      );
    }
    h.wear('warm');
    h.ball([0, 0.0548, 0.0318], [0.0052, 0.0056, 0.0051], near ? 9 : 5, near ? 6 : 3, (p) =>
      tone(0x9a6638, 0xc9a26c, step(0.056, 0.0585, p[1])),
    );
    h.wear('hair');
  }
  yield;
  yield* skin(
    skull,
    run
      ? [add(hc, [0, 0, -0.006]), add(hc, [0, 0, 0.003]), add(hc, [0, -0.0032, 0.013])]
      : [
          add(hc, [0, -0.013, -0.007]),
          add(hc, [0, -0.002, -0.002]),
          add(hc, [0, -0.0015, 0.005]),
          add(hc, [0, -0.0034, 0.0135]),
        ],
    14,
    12,
    fur,
    [
      {
        at: (p, n) => Math.min(-n[1] - 0.15 + (p[2] - hc[2] - 0.004) * 60, p[2] - hc[2] + 0.004),
        paint: SQ_WHITE,
      },
    ],
  );
  h.wear('warm');
  h.ball(add(hc, [0, -0.0022, 0.0188]), [0.0017, 0.0014, 0.0013], near ? 6 : 3, near ? 4 : 2, 0x4a2c22);
  for (const s of [-1, 1]) {
    // Tufted ears.
    leaf(h, {
      long: 0.0185,
      wide: 0.0044,
      foot: 0.85,
      widest: 0.2,
      blunt: 1.3,
      furl: [1, 0.6],
      lean: 0.0012,
      thick: near ? 0.0008 : 0.0002,
      rows: near ? 6 : 2,
      cols: near ? 4 : 2,
      rim: near ? SQ_DEEP : undefined,
      paint: (u, _v, hollow) => tone(hollow ? 0xd9a27c : SQ_RED, SQ_DEEP, step(0.35, 0.8, u)),
      put: new Matrix4()
        .makeTranslation(s * 0.0068, hc[1] + 0.008, hc[2] - 0.0035)
        .multiply(new Matrix4().makeRotationZ(-s * 0.2))
        .multiply(new Matrix4().makeRotationX(run ? -0.7 : -0.08))
        .multiply(new Matrix4().makeRotationY(s * 0.5)),
    });
    const out = norm([s, 0.2, 0.3]);
    const at = skull.out(add(hc, [0, 0.0016, 0.003]), out);
    if (near) h.spot(add(at, out, -0.0003), out, 0.0043, 0.0004, 10, 0xf0cfa8, 1.1);
    h.ball(add(at, out, -0.0006), [0.0022, 0.003, 0.0032], near ? 10 : 4, near ? 6 : 2, 0x17100e);
    if (near) h.spot(add(at, norm([s, 0.75, 0.5]), 0.0021), norm([s, 0.6, 0.4]), 0.0008, 0.0002, 6, 0xfdf8ec);
  }
  // The tail: as much squirrel as the rest of it. Up the back and over in an S, or streaming.
  h.wear('fur');
  const line: V3[] = run
    ? [
        [0, 0.036, -0.05],
        [0, 0.042, -0.074],
        [0, 0.045, -0.105],
        [0, 0.042, -0.138],
        [0, 0.036, -0.16],
      ]
    : [
        [0, 0.012, -0.024],
        [0, 0.0165, -0.041],
        [0, 0.037, -0.052],
        [0, 0.0615, -0.0495],
        [0, 0.083, -0.0435],
        [0, 0.0985, -0.0475],
        [0, 0.107, -0.059],
        [0, 0.1085, -0.0705],
      ];
  const fat = run
    ? [0.0075, 0.0135, 0.0165, 0.0145, 0.008]
    : [0.0075, 0.0122, 0.0152, 0.0166, 0.0164, 0.0146, 0.0106, 0.0042];
  const tail = new Form(
    line.slice(1).map((to, i) => ({
      at: line[i]!,
      to,
      r: [fat[i]!, fat[i + 1]!] as [number, number],
      flat: 0.86,
      soft: 0.006,
    })),
    0.006,
  );
  yield;
  yield* skin(
    tail,
    line,
    run ? 18 : 24,
    12,
    (_p, n) => {
      const back = run ? n[1] : -n[2] * 0.8 + n[1] * 0.4;
      return tone(tone(SQ_RED, SQ_PALE, 0.65 * step(0.3, -0.6, back)), SQ_DEEP, 0.45 * step(0.2, 0.95, back));
    },
    undefined,
    true,
  );
  yield;
  return fineCoat(h.build(), grain);
}

/** Writes a squirrel sat up at its nut, `t` seconds in: quick at it, then still; the tail flicks as it likes. */
export function poseSquirrelSat(
  art: WildArt,
  t: number,
  seed: number,
  base: Matrix4,
  frame: WildFrame,
): void {
  const start = frame.n;
  const at = Math.sin(t * 0.9 + seed);
  const gnaw = at > -0.2 ? 1 : 0;
  emit(frame, art.parts.body)
    .copy(base)
    .multiply(mA.makeRotationX(0.03 + 0.022 * Math.sin(t * 26) * gnaw - 0.06 * (1 - gnaw)));
  // Two quick flicks, a while apart.
  const beat = (t * 0.55 + seed * 0.37) % 1;
  const flick = hump(beat, 0, 0.07) - 0.5 * hump(beat, 0.05, 0.12) + 0.9 * hump(beat, 0.11, 0.19);
  setJoint(
    bend,
    TAIL.y,
    TAIL.z,
    0.009,
    Math.PI,
    -0.42 * flick + 0.05 * Math.sin(t * 1.7),
    0.09 * Math.sin(t * 1.1),
    0,
  );
  bendLast(frame, bend);
  trueSize(frame, start);
}

/**
 * Writes a squirrel bounding, `ph` 0 to 1 through a bound: bunched at 0 with its hind feet past its fore, out long at a
 * half, the tail following a moment late. `flat` (0 to 1) holds it to the bark of a trunk it is going up.
 */
export function poseSquirrelGoing(art: WildArt, ph: number, base: Matrix4, frame: WildFrame, flat = 0): void {
  const start = frame.n;
  const w = ph * Math.PI * 2;
  const fold = Math.cos(w);
  const k = 1 - 0.55 * flat;
  // Off the ground as it goes out, and as it draws in.
  const up = (0.5 - 0.5 * Math.cos(w * 2 - 0.4)) * 0.017 * (1 - flat) + 0.004 * (1 - flat);
  // Bunched, the hind end is turned under it and the fore end down to meet it: each half has half of the fold.
  const half = 0.5 * (0.42 + 1.05 * fold) * k * 0.86;
  emit(frame, art.parts.other)
    .copy(base)
    .multiply(mA.makeTranslation(0, up + 0.012 * Math.max(0, fold) * (1 - flat), 0))
    .multiply(mA.makeTranslation(0, WAIST.y, WAIST.z))
    .multiply(mB.makeRotationX(half + 0.16 * Math.sin(w) * k))
    .multiply(mB.makeTranslation(0, -WAIST.y, -WAIST.z));
  setJoint(bend, WAIST.y, WAIST.z, 0.032, Math.PI, -2 * half - 0.16 * Math.sin(w - 0.9) * k);
  bendLast(frame, bend);
  trueSize(frame, start);
}

// ---------------------------------------------------------------- the otter

const BROWN = 0x745340;
const WET = 0x4b362c;
const CREAM = 0xdcc6a8;

/** An otter's head, broad and flat with a blunt whiskered muzzle, at `at`; `chin` lifts it (on its back it looks at its toes). */
function* otterHead(h: Hide, at: V3, near: boolean, chin: number): Steps<void> {
  const p = (x: number, y: number, z: number): V3 => {
    const [c, s] = [Math.cos(chin), Math.sin(chin)];
    return add(at, [x, y * c + z * s, z * c - y * s]);
  };
  const skull = new Form(
    [
      { at: p(0, 0.0005, 0), r: [0.0222, 0.0168, 0.0235], tilt: -chin },
      { at: p(0.0095, -0.0035, 0.0145), r: [0.0112, 0.0098, 0.0125], tilt: -chin, pair: true, soft: 0.01 },
      { at: p(0, -0.0015, 0.0215), r: [0.0132, 0.0092, 0.0125], tilt: -chin, soft: 0.01 },
      { at: p(0, -0.004, -0.024), r: [0.0205, 0.0185, 0.02], tilt: -chin, soft: 0.014 },
      { at: p(0.0186, 0.0088, -0.0075), r: [0.0042, 0.0046, 0.0034], pair: true, soft: 0.004 },
    ],
    0.01,
  );
  const axis = (q: V3): [number, number] => {
    const [y, z] = [q[1] - at[1], q[2] - at[2]];
    const [c, s] = [Math.cos(chin), Math.sin(chin)];
    return [y * c - z * s, y * s + z * c];
  };
  yield* skull.skinning(h, {
    spine: [p(0, -0.004, -0.03), p(0, -0.002, -0.012), p(0, 0, 0.006), p(0, -0.0018, 0.026)],
    rings: near ? 18 : 7,
    seg: near ? 14 : 7,
    paint: (q) => {
      const [y, z] = axis(q);
      return tone(
        tone(BROWN, WET, 0.6 * step(0.004, 0.014, y)),
        CREAM,
        0.9 * step(0.002, -0.005, y + 0.18 * (0.012 - z)),
      );
    },
    fold: 0.01,
  });
  h.wear('warm');
  h.ball(p(0, 0.0032, 0.0338), [0.0052, 0.0036, 0.003], near ? 8 : 4, near ? 5 : 2, 0x241a18);
  for (const s of [-1, 1]) {
    const out = norm([
      s * 0.62,
      0.62 * Math.cos(chin) + 0.45 * Math.sin(chin),
      0.45 * Math.cos(chin) - 0.62 * Math.sin(chin),
    ]);
    const e = skull.out(p(0, 0.001, 0.0095), out);
    h.ball(add(e, out, -0.0006), [0.0029, 0.0029, 0.0032], near ? 9 : 4, near ? 6 : 2, 0x15100e);
    if (!near) continue;
    h.spot(add(e, norm(add(out, [0, 1, 0], 0.5)), 0.0022), out, 0.0008, 0.0002, 6, 0xfdf8ec);
    for (const k of [0, 1, 2])
      h.stroke(
        p(s * 0.0125, -0.003 - k * 0.0016, 0.0265),
        p(s * (0.034 - k * 0.002), -0.0035 - k * 0.0055, 0.0275 - k * 0.003),
        [0, 0.6, 1],
        0.0009,
        0.001,
        0xe9dfd0,
      );
  }
  h.wear('hair');
}

/** The otter in the river, the water's face at y 0: swimming, or on its back with a fish on its chest. 0.37 long. */
export function* otterPiece(level: AnimalLevel, float: boolean): Steps<BufferGeometry> {
  const near = level === 'near';
  const h = new Hide(0.1, 0.1).wear('hair');
  const [rings, seg] = near ? [26, 16] : [10, 8];
  if (!float) {
    // Low in the water: a long wet back, the hips behind it, the head up and a rudder drawn out to a point.
    const body = new Form(
      [
        // The shoulders, the round of the hips with a hollow between, the rudder low behind.
        { at: [0, -0.0125, 0.038], r: [0.0268, 0.027, 0.05] },
        { at: [0, -0.0105, -0.052], r: [0.0295, 0.0295, 0.05], soft: 0.026 },
        { at: [0, -0.011, -0.092], to: [0, -0.0125, -0.198], r: [0.0175, 0.0038], flat: 1.15, soft: 0.02 },
        { at: [0, -0.004, 0.07], to: [0, 0.012, 0.098], r: [0.0225, 0.0192], soft: 0.014 },
      ],
      0.02,
    );
    yield* body.skinning(h, {
      spine: [
        [0, -0.0123, -0.19],
        [0, -0.0115, -0.115],
        [0, -0.0105, -0.05],
        [0, -0.0115, 0.03],
        [0, 0.007, 0.09],
      ],
      rings,
      seg,
      paint: (_p, n) =>
        tone(tone(BROWN, WET, 0.7 * step(0.2, 0.9, n[1])), CREAM, 0.5 * step(-0.4, -0.9, n[1])),
    });
    yield;
    yield* otterHead(h, [0, 0.0175, 0.108], near, 0.05);
    yield;
    return fineCoat(h.build(), 2);
  }
  const body = new Form(
    [
      { at: [0, -0.004, 0.02], r: [0.0305, 0.0275, 0.066] },
      { at: [0, -0.005, -0.055], r: [0.0325, 0.0265, 0.055], soft: 0.03 },
      { at: [0, -0.002, -0.095], to: [0, 0.007, -0.2], r: [0.0185, 0.0045], flat: 1.15, soft: 0.022 },
      { at: [0, 0.002, 0.06], to: [0, 0.014, 0.092], r: [0.0235, 0.0195], soft: 0.016 },
    ],
    0.02,
  );
  yield* body.skinning(h, {
    spine: [
      [0, 0.0055, -0.192],
      [0, -0.001, -0.12],
      [0, -0.004, -0.045],
      [0, -0.002, 0.03],
      [0, 0.011, 0.086],
    ],
    rings,
    seg,
    paint: (p, n) => {
      const belly = step(0.35, 0.8, n[1]) * step(-0.125, -0.085, p[2]);
      return tone(tone(BROWN, WET, 0.6 * step(0, -0.8, n[1])), CREAM, 0.85 * belly);
    },
  });
  for (const s of [-1, 1]) {
    // The arms folded over its chest, the hind feet up with their webs spread.
    h.bar(
      [
        [s * 0.0215, 0.008, 0.05],
        [s * 0.0245, 0.024, 0.044],
        [s * 0.0175, 0.0335, 0.039],
        [s * 0.0065, 0.0365, 0.038],
      ],
      [0.0088, 0.0072, 0.0056, 0.0044],
      near ? 9 : 5,
      WET,
    );
    h.bar(
      [
        [s * 0.019, 0.006, -0.08],
        [s * 0.0235, 0.0175, -0.0925],
        [s * 0.0265, 0.0275, -0.1],
      ],
      [0.0118, 0.0092, 0.0062],
      near ? 9 : 5,
      BROWN,
    );
    h.ball([s * 0.0275, 0.0325, -0.1035], [0.0108, 0.0088, 0.0036], near ? 9 : 5, near ? 5 : 3, WET);
  }
  yield;
  yield* otterHead(h, [0, 0.0235, 0.104], near, 0.3);
  yield;
  h.wear('warm');
  const FISH = 0x8ea9b4;
  h.skin({
    rings: [
      { p: [-0.044, 0.0425, 0.038], rx: 0, ry: 0 },
      { p: [-0.034, 0.0435, 0.038], rx: 0.0046, ry: 0.0074 },
      { p: [-0.016, 0.044, 0.038], rx: 0.0066, ry: 0.0106 },
      { p: [0.006, 0.0435, 0.038], rx: 0.0062, ry: 0.0098 },
      { p: [0.026, 0.043, 0.038], rx: 0.0034, ry: 0.0048 },
      { p: [0.034, 0.043, 0.038], rx: 0.0022, ry: 0.0034 },
    ],
    seg: near ? 10 : 5,
    side: [0, 0, 1],
    paint: (_p, n) => tone(0xeef1ec, FISH, step(-0.3, 0.6, n[1])),
  });
  for (const z of [1, -1])
    h.tri3(
      [0.032, 0.043, 0.038],
      [0, 0.4, z],
      [0.052, 0.055, 0.038],
      [0, 0.4, z],
      [0.049, 0.032, 0.038],
      [0, 0.4, z],
      FISH,
    );
  if (near) h.spot([-0.0365, 0.0452, 0.0422], [-0.2, 0.3, 1], 0.0014, 0.0003, 6, 0x20262a);
  return fineCoat(h.build(), 2);
}

/** Writes an otter swimming, `t` seconds in: a slow wave from its head to its rudder; `dive` (0 to 1) rounds it over and under. */
export function poseOtterSwim(art: WildArt, t: number, dive: number, base: Matrix4, frame: WildFrame): void {
  const start = frame.n;
  const w = t * 5.2;
  emit(frame, art.parts.body)
    .copy(base)
    .multiply(mA.makeRotationX(0.03 * Math.sin(w * 0.8) + 0.5 * dive))
    .multiply(mB.makeRotationY(0.06 * Math.sin(w)));
  setBack(
    bend,
    -0.008,
    -0.01,
    0.085,
    0.09 * Math.sin(w * 0.8 + 1.2) + 0.62 * dive * (1 - 0.35 * dive),
    0.2 * Math.sin(w - 0.9),
    0.06 * Math.sin(w),
    1,
  );
  bendLast(frame, bend);
  trueSize(frame, start);
}

/** Writes an otter on its back, `t` seconds in: rocked by the water, now and then a curl up to its fish. */
export function poseOtterFloat(art: WildArt, t: number, base: Matrix4, frame: WildFrame): void {
  const start = frame.n;
  const bite = hump((t * 0.22) % 1, 0.1, 0.45);
  emit(frame, art.parts.other)
    .copy(base)
    .multiply(mA.makeRotationZ(0.11 * Math.sin(t * 1.3)))
    .multiply(mB.makeRotationX(0.02 * Math.sin(t * 1.7)));
  // (On its back, a hollow back is a curl.)
  setBack(bend, -0.004, 0, 0.09, -0.02 - 0.12 * bite, 0.07 * Math.sin(t * 0.9), 0, 1);
  bendLast(frame, bend);
  trueSize(frame, start);
}
