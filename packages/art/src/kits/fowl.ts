// The yard's birds: hens in four plumages, their cock, chicks in spring, and geese. Small, so a few big
// shapes each: the hen a boat with her tail up and her neck up, the cock all sickles and gold hackle, the goose
// a long neck over a white barge. Two legs, so a rig of their own: a body, a head on its neck (which
// keeps still while the body walks up to it, as a hen's does), and one leg used twice. `poseFowl` writes
// the matrices. Facing +z, standing on y 0, tile units: a hen stands 0.13 at the comb, a goose 0.27.
import { Matrix4, type BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import type { AnimalLevel } from './animals';
import { add, blots, Hide, step, tone, type Paint, type Ring } from './coat';

export type FowlKind = 'chick' | 'cock' | 'goose' | 'gosling' | 'hen';

export interface FowlArt {
  body: BufferGeometry;
  /** The neck and head, turning about `neck`. */
  head: BufferGeometry;
  /** One leg with its foot, hanging from the hip at its origin, `length` long. */
  leg: BufferGeometry;
  neck: V3;
  /** The left hip (the right mirrors it). */
  hip: V3;
  length: number;
  /** Ground covered by two steps, and a stroll's pace (tiles a second). */
  stride: number;
  pace: number;
  /** The head's pitch about `neck` (+ down) that puts the bill on the ground. */
  peck: number;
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
}

export function newFowlPose(): FowlPose {
  return { phase: 0, move: 0, down: 0, yaw: 0, stretch: 0, sit: 0, roll: 0 };
}

export interface FowlMatrices {
  body: Matrix4;
  head: Matrix4;
  legs: [Matrix4, Matrix4];
}

export function newFowlMatrices(): FowlMatrices {
  return { body: new Matrix4(), head: new Matrix4(), legs: [new Matrix4(), new Matrix4()] };
}

const mA = new Matrix4();
const mB = new Matrix4();

/** Writes a pose's matrices on top of `base` (the bird's place on the ground, facing its heading). */
export function poseFowl(a: FowlArt, pose: FowlPose, base: Matrix4, out: FowlMatrices): FowlMatrices {
  const ph = pose.phase - Math.floor(pose.phase);
  const L = a.length;
  // Each foot is planted for three fifths of the cycle, its leg swept back at the ground's speed, then swung over.
  const duty = 0.6;
  const reach = Math.min(0.62, ((a.stride * duty) / 2 / L) * pose.move);
  const leg = (k: number): number => {
    const u = (ph + k * 0.5) % 1;
    if (u < duty) return reach * (1 - (2 * u) / duty);
    const v = (u - duty) / (1 - duty);
    return reach * (-1 + 2 * v * v * (3 - 2 * v));
  };
  const swing = [leg(0), leg(1)];
  // The body rides the planted leg, and rolls over it a little.
  const plant = Math.min(Math.abs(swing[0]!), Math.abs(swing[1]!));
  const low = L * (1 - Math.cos(plant));
  const sway = Math.sin(ph * Math.PI * 2) * 0.07 * pose.move;
  const pitch = 0.5 * pose.down + 0.05 * pose.move - 0.35 * Math.max(0, pose.stretch);
  const [, hy, hz] = a.hip;
  out.body
    .copy(base)
    .multiply(mA.makeTranslation(0, hy - low - pose.sit * L * 0.86, hz))
    .multiply(mA.makeRotationZ(sway + pose.roll))
    .multiply(mA.makeRotationX(pitch))
    .multiply(mA.makeTranslation(0, -hy, -hz));
  // The head holds still over the ground while the body comes up to it, then darts on: twice a cycle.
  const u = (ph * 2) % 1;
  const dart = (u < 0.68 ? 0.5 - u / 0.68 : -0.5 + (u - 0.68) / 0.32) * a.stride * 0.26 * pose.move;
  const [nx, ny, nz] = a.neck;
  out.head
    .copy(out.body)
    .multiply(mA.makeTranslation(nx, ny + 0.012 * Math.max(0, pose.stretch), nz + dart))
    .multiply(mA.makeRotationY(pose.yaw))
    .multiply(
      mA.makeRotationX(
        pose.down * a.peck -
          pitch * (1 - pose.down) -
          0.5 * Math.max(0, pose.stretch) -
          0.9 * Math.min(0, pose.stretch),
      ),
    )
    .multiply(mA.makeTranslation(-nx, -ny, -nz));
  for (const i of [0, 1] as const) {
    const s = i === 0 ? 1 : -1;
    const lift = swing[i]! * (1 - pose.sit) + pose.sit * 1.35;
    out.legs[i]
      .copy(base)
      .multiply(mA.makeTranslation(s * a.hip[0], hy - low - pose.sit * L * 0.86, hz))
      .multiply(mB.makeRotationX(-lift));
  }
  return out;
}

interface Plumage {
  body: number;
  /** The breast and what turns down. */
  breast: number;
  hackle: number;
  wing: number;
  tail: number;
  /** A second color for barred or spangled feathers. */
  fleck?: number;
}

const HENS: readonly Plumage[] = [
  { body: 0xb0653a, breast: 0xc98452, hackle: 0xc9793f, wing: 0x94502f, tail: 0x4a2f2a },
  { body: 0xf6efe0, breast: 0xe9dccb, hackle: 0xfaf5ea, wing: 0xe6dac8, tail: 0xf1e8d8 },
  { body: 0x6d6670, breast: 0x8c8488, hackle: 0xcfc6bf, wing: 0x575060, tail: 0x3f3a45, fleck: 0xd9d1c8 },
  { body: 0xdba355, breast: 0xe9bf80, hackle: 0xe6b265, wing: 0xc98d46, tail: 0x8a5a35 },
];
const COCK: Plumage = { body: 0xa2482c, breast: 0x3b3a3c, hackle: 0xe39a35, wing: 0x8d3f2a, tail: 0x24463f };
/** How many plumages a hen comes in. */
export const HEN_COATS = HENS.length;

const COMB = 0xd8432f;
const BILL = 0xe0a63c;
const SHANK = 0xd9a040;

/** A leg: a thigh's end, a thin shank and three toes. */
function legOf(near: boolean, len: number, r: number, hex: number, web = false): BufferGeometry {
  const h = new Hide(0.2, len);
  h.bar(
    [
      [0, 0.006, 0],
      [0, -len * 0.45, -len * 0.1],
      [0, -len + r, 0],
    ],
    [r * 1.5, r, r * 1.05],
    3,
    hex,
  );
  const y = -len + r * 0.35;
  const toes = web ? [-0.62, 0.62] : near ? [-0.6, 0, 0.6] : [0];
  const reach = r * (web ? 8 : 6.5);
  if (web) {
    const [a, b] = toes.map((t) => [Math.sin(t) * reach, y, Math.cos(t) * reach] as V3);
    h.tri([0, y + r * 0.8, -r], a!, b!, hex, [0, 1, 0]);
    h.tri([0, y, -r], a!, b!, hex, [0, -1, 0]);
  } else
    for (const t of toes) {
      const tip: V3 = [Math.sin(t) * reach, y, Math.cos(t) * reach];
      const w = r * (near ? 1 : 2.4);
      const [p, q]: [V3, V3] = [
        [Math.cos(t) * w, y + r * 0.7, -Math.sin(t) * w],
        [-Math.cos(t) * w, y + r * 0.7, Math.sin(t) * w],
      ];
      h.tri(p, q, tip, hex, [0, 1, 0]);
    }
  return h.build();
}

/** A boat of a body along z from stern to breast, its back dished between tail and neck. */
function hull(h: Hide, rings: Ring[], seg: number, paint: Paint): void {
  h.skin({ rings, seg, paint });
}

/** A wing folded along a side: a flat pod from the shoulder to the tips of its flights, lying close. */
function wing(
  h: Hide,
  near: boolean,
  s: number,
  from: V3,
  to: V3,
  w: number,
  thick: number,
  paint: number,
  tip: number,
): void {
  const at = (t: number, out: number, drop: number): V3 => [
    from[0] + (to[0] - from[0]) * t + s * out,
    from[1] + (to[1] - from[1]) * t - drop,
    from[2] + (to[2] - from[2]) * t,
  ];
  h.skin({
    rings: [
      { p: at(0, 0, 0), rx: 0, ry: 0 },
      { p: at(0.22, thick * 0.35, w * 0.1), rx: thick, ry: w * 0.85 },
      ...(near ? [{ p: at(0.58, thick * 0.2, w * 0.22), rx: thick * 0.9, ry: w }] : []),
      { p: at(1, 0, 0), rx: 0, ry: 0 },
    ],
    seg: near ? 6 : 4,
    // Its feathers darken to the tips.
    paint: (p) => tone(paint, tip, step(0.45, 0.95, (p[2] - from[2]) / (to[2] - from[2])) * 0.85),
  });
}

function hen(coat: number, near: boolean, cock: boolean): FowlArt {
  const c = cock ? COCK : HENS[coat % HENS.length]!;
  const k = cock ? 1.24 : 1;
  const body = new Hide(0.13);
  const head = new Hide(0.13);
  const spot = blots(coat + 3, 160);
  const paint: Paint = (p, n) => {
    const base = tone(
      c.body,
      c.breast,
      Math.max(step(0.2, -0.6, n[1]), step(0.018, 0.04, p[2]) * step(0.6, 0, n[1])),
    );
    return c.fleck !== undefined && spot(p) > 0.25 ? tone(base, c.fleck, 0.55) : base;
  };
  const lean = cock ? 0.006 : 0;
  const rings: Ring[] = [
    { p: [0, 0.074, -0.056], rx: 0, ry: 0 },
    { p: [0, 0.07, -0.045], rx: 0.016, ry: 0.017 },
    { p: [0, 0.06 + lean * 0.5, -0.02], rx: 0.0275, ry: 0.0285 },
    { p: [0, 0.057 + lean, 0.008], rx: 0.0295, ry: 0.0315 },
    { p: [0, 0.063 + lean * 1.6, 0.032], rx: 0.0215, ry: 0.027 },
    { p: [0, 0.074 + lean * 2, 0.046], rx: 0, ry: 0 },
  ];
  body.within(k, [0, 0, 0], [0, 0, 0], () => {
    hull(body, near ? rings : rings.filter((_, i) => i !== 1), near ? 9 : 5, paint);
    // The wings, folded along her sides.
    for (const s of [-1, 1]) {
      wing(
        body,
        near,
        s,
        [s * 0.021, 0.071 + lean, 0.031],
        [s * 0.017, 0.067, -0.05],
        0.0185,
        0.0085,
        c.wing,
        c.tail,
      );
      // The down at the top of the thigh.
      if (near)
        body.ball([s * 0.014, 0.039, 0.0], [0.0125, 0.0135, 0.0155], 5, 3, tone(c.body, c.breast, 0.7));
    }
    // The tail: a fan held up; the cock's, sickles that arch over and hang.
    const root: V3 = [0, 0.075, -0.042];
    if (cock)
      for (const [x, up, back, drop, w] of (near
        ? [
            [0, 0.058, -0.046, -0.022, 0.0085],
            [-0.006, 0.05, -0.054, -0.038, 0.008],
            [0.006, 0.052, -0.05, -0.034, 0.008],
            [-0.011, 0.036, -0.05, -0.036, 0.0075],
            [0.011, 0.034, -0.052, -0.032, 0.0075],
          ]
        : [[0, 0.054, -0.05, -0.03, 0.018]]) as [number, number, number, number, number][]) {
        // Up from the root to the arch, then over and down.
        const top: V3 = [x * 1.6, root[1] + up, root[2] + back * 0.55];
        const tip: V3 = [x * 2.4, top[1] + drop, root[2] + back * 1.25];
        const side = Math.sign(x) || 1;
        for (const o of [side, -side]) {
          body.lock({
            from: [x * 0.4, root[1] - 0.006, root[2] + 0.004],
            to: top,
            out: [o, 0.1, 0.4],
            w,
            belly: 0.004,
            root: 0.8,
            paint: c.tail,
            tip: tone(c.tail, 0x6fae9a, 0.35),
          });
          body.lock({
            from: top,
            to: tip,
            out: [o, 0.5, -0.4],
            w: w * 0.85,
            belly: 0.008,
            root: 1,
            paint: tone(c.tail, 0x6fae9a, 0.35),
            tip: c.tail,
          });
        }
      }
    else
      for (const [x, a] of (near
        ? [
            [0, 0.95],
            [-0.0085, 0.8],
            [0.0085, 0.8],
            [0, 0.55],
          ]
        : [[0, 0.8]]) as [number, number][])
        for (const o of [1, -1])
          body.lock({
            from: [x * 0.4, 0.068, -0.036],
            to: [x * 1.7, 0.072 + Math.sin(a) * 0.044, -0.04 - Math.cos(a) * 0.05],
            out: [o, 0.1, 0],
            w: near ? 0.0095 : 0.014,
            belly: 0.0035,
            root: 0.7,
            paint: tone(c.body, c.tail, 0.75),
            tip: c.tail,
          });
  });
  const neckAt: V3 = [0, (0.072 + lean * 1.6) * k, 0.03 * k];
  head.within(k, [0, 0, 0], [0, 0, 0], () => {
    const y = lean * 1.6;
    // The neck in its hackle, wide at the shoulder.
    head.skin({
      rings: [
        { p: [0, 0.066 + y, 0.026], rx: 0.0215, ry: 0.022 },
        { p: [0, 0.084 + y, 0.0355], rx: 0.0155, ry: 0.0155 },
        { p: [0, 0.104 + y, 0.0415], rx: 0.0092, ry: 0.0098 },
        ...(near ? [] : [{ p: [0, 0.121 + y, 0.046] as V3, rx: 0, ry: 0 }]),
      ],
      seg: near ? 7 : 4,
      paint: (p, n) =>
        tone(c.hackle, c.body, 0.4 * step(0.098 + y, 0.068 + y, p[1]) + 0.3 * step(0, -0.8, n[1])),
    });
    if (near) {
      if (cock)
        // The hackle's long feathers lie down over the shoulder.
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const d: V3 = [Math.sin(a), 0, Math.cos(a)];
          head.lock({
            from: add([0, 0.1 + y, 0.039], d, 0.0085),
            to: add([0, 0.066 + y, 0.027], d, 0.0275),
            out: [d[0], 0.6, d[2]],
            w: 0.0085,
            belly: 0.004,
            paint: c.hackle,
            tip: tone(c.hackle, 0x8a3f22, 0.6),
          });
        }
      head.ball([0, 0.1085 + y, 0.0445], [0.0102, 0.0112, 0.0125], 7, 4, c.hackle);
    }
    // The comb in points, wattles, a bill.
    const big = cock ? 1.75 : 1;
    const points = near ? 3 : 1;
    for (let i = 0; i < points; i++) {
      const z = 0.052 - i * 0.0068;
      const top = (near ? [0.0065, 0.0095, 0.007][i]! : 0.0095) * big;
      for (const o of [1, -1])
        head.tri3(
          [0, 0.1165 + y - (near ? 0 : 0.006), z + 0.0035],
          [o, 0, 0],
          [0, 0.1165 + y - (near ? 0 : 0.004), z - (near ? 0.0035 : 0.013)],
          [o, 0, 0],
          [0, 0.118 + y + top, z - 0.0025],
          [o, 0.3, 0],
          COMB,
        );
    }
    head.bar(
      [
        [0, 0.1085 + y, near ? 0.0535 : 0.043],
        [0, 0.1055 + y, 0.066],
      ],
      [0.0042, 0],
      near ? 4 : 3,
      BILL,
    );
    if (near)
      for (const s of [-1, 1]) {
        head.spot([s * 0.0088, 0.1115 + y, 0.0485], [s, 0.15, 0.35], 0.0024, 0.0008, 5, 0x1d1513);
        head.lock({
          from: [s * 0.0035, 0.104 + y, 0.0545],
          to: [s * 0.0042, 0.104 - 0.0085 * big + y, 0.0545],
          out: [s * 0.5, 0, 1],
          w: 0.0026 * big,
          belly: 0.0012,
          root: 0.8,
          paint: COMB,
          both: true,
        });
      }
  });
  const length = 0.04 * k;
  return {
    body: body.build(),
    head: head.build(),
    leg: legOf(near, length, 0.0034 * k, SHANK),
    neck: neckAt,
    hip: [0.0125 * k, length, 0.002],
    length,
    stride: 0.085 * k,
    pace: 0.11,
    peck: 1.62,
    shadow: 0.062 * k,
  };
}

/** A chick or a gosling: a ball of down with a bill, on legs too fine to see from any distance. */
function fluff(near: boolean, goose: boolean): FowlArt {
  const k = goose ? 1.35 : 1;
  const down = goose ? 0xd9cf8a : 0xf3d36a;
  const back = goose ? 0x9a9660 : 0xe3b956;
  const body = new Hide(0.06);
  const head = new Hide(0.06);
  const paint: Paint = (_p, n) => tone(down, back, 0.8 * step(0.35, 0.95, n[1]));
  body.ball([0, 0.021 * k, -0.002], [0.0128 * k, 0.0125 * k, 0.0165 * k], near ? 7 : 4, near ? 5 : 3, paint);
  head.ball(
    [0, 0.0375 * k, 0.012 * k],
    [0.0088 * k, 0.0088 * k, 0.0095 * k],
    near ? 6 : 4,
    near ? 4 : 2,
    paint,
  );
  if (goose)
    head.bar(
      [
        [0, 0.022 * k, 0.006],
        [0, 0.036 * k, 0.012 * k],
      ],
      [0.007 * k, 0.006 * k],
      near ? 5 : 3,
      down,
    );
  head.bar(
    [
      [0, 0.037 * k, 0.02 * k],
      [0, 0.0358 * k, 0.0262 * k],
    ],
    [0.0027 * k, 0],
    3,
    goose ? 0x8b6d5c : 0xe79a3c,
  );
  if (near)
    for (const s of [-1, 1])
      head.dab([s * 0.0083 * k, 0.039 * k, 0.0155 * k], [s, 0.2, 0.5], 0.0016 * k, 4, 0x1d1513);
  const length = 0.012 * k;
  return {
    body: body.build(),
    head: head.build(),
    leg: legOf(false, length, 0.0018 * k, goose ? 0x7a7050 : 0xe0a24a),
    neck: [0, 0.028 * k, 0.008 * k],
    hip: [0.006 * k, length, 0],
    length,
    stride: 0.034 * k,
    pace: 0.12,
    peck: 1.1,
    shadow: 0.024 * k,
  };
}

/** Geese: white, or gray with a pale breast; a gander's knob on the bill. */
const GEESE = [
  { body: 0xf8f3e8, back: 0xf1eadc, edge: 0xdcd2c4, neck: 0xfaf6ec, bill: 0xe98a35 },
  { body: 0xb9aea6, back: 0x958a86, edge: 0x6f6668, neck: 0xa79b94, bill: 0xe08a4a },
] as const;

function goose(coat: number, near: boolean): FowlArt {
  const c = GEESE[coat % GEESE.length]!;
  const body = new Hide(0.27);
  const head = new Hide(0.27);
  const rings: Ring[] = [
    { p: [0, 0.125, -0.125], rx: 0, ry: 0 },
    { p: [0, 0.119, -0.104], rx: 0.024, ry: 0.016 },
    { p: [0, 0.109, -0.062], rx: 0.045, ry: 0.036 },
    { p: [0, 0.102, -0.01], rx: 0.053, ry: 0.047 },
    { p: [0, 0.108, 0.038], rx: 0.044, ry: 0.044 },
    { p: [0, 0.122, 0.068], rx: 0.026, ry: 0.03 },
    { p: [0, 0.13, 0.08], rx: 0, ry: 0 },
  ];
  const paint: Paint = (p, n) =>
    tone(
      tone(c.body, c.back, step(0.1, 0.7, n[1])),
      0xfdfaf2,
      0.8 * step(-0.05, -0.1, p[2]) * step(0.2, -0.5, n[1]),
    );
  hull(body, near ? rings : rings.filter((_, i) => i !== 1 && i !== 5), near ? 10 : 6, paint);
  for (const s of [-1, 1]) {
    wing(body, near, s, [s * 0.036, 0.132, 0.045], [s * 0.012, 0.134, -0.128], 0.033, 0.0125, c.back, c.edge);
    // The flights' ends, one over another.
    if (near)
      for (const i of [0, 1])
        body.lock({
          from: [s * (0.042 - 0.004 * i), 0.119 - 0.013 * i, -0.022 + 0.014 * i],
          to: [s * (0.027 + 0.006 * i), 0.124 - 0.016 * i, -0.103 + 0.022 * i],
          out: [s, 0.12, -0.15],
          w: 0.0105,
          belly: 0.0065,
          root: 0.5,
          paint: tone(c.back, c.edge, 0.45),
          tip: c.edge,
        });
  }
  // The tail, short and square, a little up.
  for (const o of [1, -1])
    body.lock({
      from: [0, 0.121, -0.1],
      to: [0, 0.135, -0.148],
      out: [0, o, 0.3],
      w: 0.021,
      belly: 0.002,
      root: 0.8,
      paint: c.body,
      tip: 0xfdfaf2,
    });
  // The neck: up out of the breast in an S to a wedge of a head and an orange bill.
  const spine: [V3, number][] = [
    [[0, 0.112, 0.046], 0.0305],
    [[0, 0.148, 0.074], 0.0205],
    [[0, 0.19, 0.082], 0.0152],
    [[0, 0.226, 0.078], 0.0142],
    [[0, 0.247, 0.086], 0.0162],
    [[0, 0.254, 0.106], 0.0132],
  ];
  const use = near ? spine : [spine[0]!, spine[2]!, spine[4]!];
  head.skin({
    rings: [
      ...use.map(([p, r]) => ({ p, rx: r, ry: r })),
      { p: near ? [0, 0.254, 0.118] : [0, 0.256, 0.112], rx: 0, ry: 0 } as Ring,
    ],
    seg: near ? 8 : 4,
    paint: (_p, n) => tone(c.neck, c.edge, 0.4 * step(0, -0.9, n[1])),
  });
  head.skin({
    rings: [
      { p: [0, 0.253, 0.108], rx: 0.0098, ry: 0.0112 },
      { p: [0, 0.248, 0.13], rx: 0.0085, ry: 0.0066 },
      { p: [0, 0.2445, 0.144], rx: near ? 0.0066 : 0, ry: near ? 0.0036 : 0 },
      ...(near ? [{ p: [0, 0.243, 0.15] as V3, rx: 0, ry: 0 }] : []),
    ],
    seg: near ? 6 : 3,
    paint: c.bill,
  });
  if (near)
    for (const s of [-1, 1]) {
      head.spot([s * 0.0142, 0.2535, 0.094], [s, 0.12, 0.25], 0.0036, 0.0011, 6, 0x1d1719);
      head.spot([s * 0.0085, 0.2525, 0.1185], [s, 0.4, 0.2], 0.0014, 0.0003, 4, 0x8a4a22);
    }
  const length = 0.066;
  return {
    body: body.build(),
    head: head.build(),
    leg: legOf(near, length, 0.0055, 0xe08a35, true),
    neck: [0, 0.122, 0.052],
    hip: [0.02, length, -0.004],
    length,
    stride: 0.12,
    pace: 0.13,
    peck: 1.2,
    shadow: 0.11,
  };
}

const built = new Map<string, FowlArt>();

/** A bird of the yard at a make, built once: `coat` picks a hen's plumage (0 to 3) or a goose's (0 white, 1 gray). */
export function fowlArt(kind: FowlKind, coat = 0, level: AnimalLevel = 'far'): FowlArt {
  const c = kind === 'hen' ? coat % HENS.length : kind === 'goose' ? coat % GEESE.length : 0;
  const key = `${kind}:${c}:${level}`;
  let a = built.get(key);
  if (!a) {
    const near = level === 'near';
    a =
      kind === 'goose'
        ? goose(c, near)
        : kind === 'chick' || kind === 'gosling'
          ? fluff(near, kind === 'gosling')
          : hen(c, near, kind === 'cock');
    built.set(key, a);
  }
  return a;
}
