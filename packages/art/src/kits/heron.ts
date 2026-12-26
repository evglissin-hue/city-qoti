// The heron: a gray bird on reeds of legs, how it stands, stalks and strikes, and how it goes off home.
//
// The body runs from a short tail through the breast into the first half of the neck, which is a whip (flex.ts): it
// leaves the breast forward and curls up, as an S begins. The second half is one part with the head and its dagger of
// a bill, hung from the end of the first and turning again at the poll. A pose says where the head is to be and the
// two halves are bent to put it there, the crook of the neck before the breast: so the head can hold still in the air while
// the body walks on under it, which is how a heron walks. The folded wings are painted on the body, the mantle in long
// gray feathers over the slate of the flights; in the air each wing is one part that bends from the shoulder to
// the tip, late behind its beat. The legs are the kinds' shared stick (wildlife.ts).
//
// Tile units, facing +z on y 0, 0.55 tall with the neck up.
import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { newFlex, setJoint, setWhip } from '../flex';
import type { V3 } from '../geometry';
import type { QV } from '../quadGait';
import type { AnimalLevel } from './animals';
import { add, Hide, norm, step, tone, type Paint } from './coat';
import { Form } from './sculpt';
import {
  bendLast,
  clamp,
  drift,
  emit,
  fineCoat,
  frac,
  hump,
  lerp,
  smooth,
  stickM,
  trueSize,
  twoBone,
  type WildFrame,
} from './wildFrame';
import type { WildArt } from './wildlife';

/** The heron's skeleton (body frame, scale 1, standing). */
export const HERON = {
  /** Where the neck leaves the breast, the way it leaves it (rad, from straight ahead up), and its two halves' lengths. */
  neck: { y: 0.334, z: 0.055, way: 0.3, low: 0.084, high: 0.126 },
  /** The left knee (under the belly), the tibia's and the tarsus's lengths, a toe's. */
  knee: [0.02, 0.292, -0.012] as V3,
  tibia: 0.135,
  tarsus: 0.165,
  toe: 0.036,
  /** The left shoulder, and a wing's span from it. */
  shoulder: [0.034, 0.342, 0.026] as V3,
  span: 0.45,
  gray: 0x9aa4ae,
  light: 0xf3f0e9,
  dark: 0x2a2a2e,
  leg: 0x8f8258,
};

const GRAY = 0xa4aeb9;
const MANTLE = 0x8f9aa7;
const SLATE = 0x59616e;
const PALE = 0xf4f1ea;
const BLACK = 0x2b2b32;

/** Its feathers are this much finer than a goose's (`fineCoat`). */
const GRAIN = 1.5;

const N = HERON.neck;
/** A point of the lower neck as it is made, straight out along its way. */
const nape = (u: number, y = 0): V3 => [
  0,
  N.y + Math.sin(N.way) * N.low * u + Math.cos(N.way) * y,
  N.z + Math.cos(N.way) * N.low * u - Math.sin(N.way) * y,
];

const TRUNK = new Form(
  [
    { at: [0, 0.317, -0.02], r: [0.039, 0.0475, 0.082], tilt: -0.24 },
    { at: [0, 0.3, -0.075], to: [0, 0.272, -0.17], r: [0.034, 0.0135], flat: 1.05, soft: 0.03 },
    { at: [0, 0.268, -0.186], r: [0.0165, 0.0075, 0.03], tilt: -0.28, soft: 0.012 },
    { at: [0, 0.324, 0.036], r: [0.0285, 0.0425, 0.036], soft: 0.02 },
    { at: nape(-0.1), to: nape(0.4), r: [0.026, 0.0185], flat: 0.86, soft: 0.02 },
    { at: nape(0.4), to: nape(1), r: [0.0185, 0.0142], flat: 0.86, soft: 0.01 },
  ],
  0.014,
);

/** The upper neck from its crook at the origin up +y, and the head looking +z from the top of it. */
const HEAD = new Form(
  [
    { at: [0, 0, 0], to: [0, 0.052, -0.0045], r: [0.0142, 0.0112], flat: 0.88 },
    { at: [0, 0.052, -0.0045], to: [0, N.high - 0.004, 0.001], r: [0.0112, 0.0108], flat: 0.9, soft: 0.01 },
    { at: [0, N.high + 0.0045, 0.012], r: [0.0128, 0.0128, 0.0205], tilt: 0.1, soft: 0.01 },
    { at: [0, N.high + 0.0025, 0.024], to: [0, N.high + 0.001, 0.0445], r: [0.0098, 0.0062], soft: 0.01 },
  ],
  0.008,
);

/** One folded wing, the left: the wrist by the breast, the tips over the tail. */
const WING = new Form(
  [
    { at: [0.0335, 0.33, 0.026], r: [0.0135, 0.0305, 0.034], tilt: -0.3 },
    { at: [0.034, 0.32, -0.01], to: [0.013, 0.272, -0.19], r: [0.0315, 0.0085], flat: 0.42, soft: 0.02 },
  ],
  0.012,
);

function bodyPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.55).wear('feather');
  const paint: Paint = (p, n) => {
    const neck = step(0.045, 0.075, p[2]);
    const under = step(0.15, -0.6, n[1]);
    const trunk = tone(tone(GRAY, MANTLE, 0.6 * step(0.2, 0.9, n[1])), PALE, 0.8 * under);
    // The neck is pale, white before, with the dark streaks that run down the front of it.
    const front = step(0.1, 0.9, n[2] * 0.3 - n[1] * 0.95);
    const pale = tone(0xcfd1d2, PALE, front);
    const streak = near
      ? step(0.0062, 0.0034, Math.abs(Math.abs(p[0]) - 0.0045)) *
        step(0.35, 0.75, Math.sin(p[2] * 420 + p[0] * 300)) *
        step(0.4, 0.8, front)
      : 0;
    return tone(tone(trunk, pale, neck), BLACK, 0.8 * streak * neck);
  };
  TRUNK.skin(h, {
    spine: [
      [0, 0.268, -0.19],
      [0, 0.284, -0.13],
      [0, 0.309, -0.055],
      [0, 0.324, 0.01],
      nape(0.05),
      nape(0.5),
      nape(0.93),
    ],
    rings: near ? 36 : 12,
    seg: near ? 18 : 8,
    round: 0.35,
    paint,
    crowd: near ? [[0.82, 0.35]] : undefined,
  });
  for (const s of [-1, 1]) {
    // The mantle in long gray feathers over the slate of the flights, the black at the wrist.
    const wing = new Hide(0.55).wear('feather');
    WING.skin(wing, {
      spine: [
        [0.033, 0.33, 0.034],
        [0.0325, 0.322, -0.01],
        [0.025, 0.3, -0.085],
        [0.0145, 0.2745, -0.175],
      ],
      rings: near ? 20 : 7,
      seg: near ? 12 : 6,
      paint: (p, n) => {
        const low = 0.33 + (p[2] - 0.03) * 0.27 - p[1];
        const flights = Math.max(step(0.008, 0.02, low) * step(0.0, -0.05, p[2]), step(-0.1, -0.165, p[2]));
        return tone(tone(GRAY, MANTLE, 0.5 * step(0.1, 0.9, n[1])), SLATE, flights);
      },
      // (A slash of black down the bend of the wing.)
      marks: [
        {
          at: (p) => 0.01 - Math.hypot((p[1] - 0.336) * 0.42, p[2] - 0.0475 - 0.35 * (p[1] - 0.336)),
          paint: BLACK,
        },
      ],
      fold: 0.012,
    });
    const g = wing.build();
    if (s < 0) mirror(g);
    h.take(g);
    if (!near) continue;
    // Long pale plumes from the shoulder, laid down the wing.
    h.wear('warm');
    for (const [y, z, len, hex] of [
      [0.345, -0.012, 0.105, tone(GRAY, 0xffffff, 0.42)],
      [0.334, -0.02, 0.118, tone(GRAY, 0xffffff, 0.3)],
      [0.323, -0.03, 0.112, tone(GRAY, 0xffffff, 0.16)],
    ] as const) {
      const from = WING.out([0.03, y - 0.004, z], [1, 0.1, 0]);
      const to = WING.out([0.02, y - 0.004 - len * 0.27, z - len], [1, 0.1, 0]);
      h.lock({
        from: [s * from[0], from[1], from[2]],
        to: [s * (to[0] + 0.0012), to[1], to[2]],
        out: [s, 0.25, 0],
        w: 0.0052,
        belly: 0.0028,
        root: 0.7,
        round: 0.4,
        paint: hex,
      });
    }
  }
  if (near)
    // The breast's hanging plumes.
    for (const [x, len] of [
      [-0.0085, 0.034],
      [0.0085, 0.036],
      [0, 0.044],
    ] as const)
      h.lock({
        from: [x, 0.302, 0.0655],
        to: [x * 1.4, 0.302 - len, 0.052],
        out: [x * 20, 0, 1],
        w: 0.0058,
        belly: 0.006,
        root: 0.7,
        round: 0.5,
        paint: PALE,
        tip: 0xd3d4d4,
      });
  return fineCoat(h.build(), GRAIN);
}

/** A part turned over to its other side (x), its faces still looking out. */
function mirror(g: BufferGeometry): void {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  for (const name of ['position', 'normal', 'color', 'glow', 'surface']) {
    const a = g.getAttribute(name);
    const k = a.itemSize;
    for (let i = 0; i < a.count; i += 3)
      for (let c = 0; c < k; c++) {
        const v = a.array[(i + 1) * k + c]!;
        a.array[(i + 1) * k + c] = a.array[(i + 2) * k + c]!;
        a.array[(i + 2) * k + c] = v;
      }
  }
}

function headPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.55, 0.42).wear('feather');
  const top = N.high;
  HEAD.skin(h, {
    spine: [
      [0, -0.006, 0],
      [0, 0.05, -0.0042],
      [0, top - 0.006, -0.0005],
      [0, top + 0.004, 0.01],
      [0, top + 0.002, 0.04],
    ],
    rings: near ? 30 : 10,
    seg: near ? 14 : 6,
    round: 0.3,
    paint: (p, n) => {
      const streak = near
        ? step(0.0056, 0.0028, Math.abs(Math.abs(p[0]) - 0.0038)) *
          step(0.35, 0.75, Math.sin(p[1] * 420 + p[0] * 300)) *
          step(0.4, 0.85, n[2]) *
          step(top - 0.01, top - 0.022, p[1])
        : 0;
      return tone(
        tone(0xd2d4d5, PALE, Math.max(step(-0.3, 0.5, n[2]), step(top - 0.015, top, p[1]))),
        BLACK,
        0.85 * streak,
      );
    },
    marks: [
      // Black from over the eye back into the crest, the crown between left white.
      {
        at: (p) =>
          Math.min(
            p[1] - (top + 0.0088) - 0.1 * Math.abs(p[2] - 0.006),
            Math.abs(p[0]) - 0.0036,
            0.031 - p[2],
          ),
        paint: BLACK,
      },
    ],
    crowd: near ? [[0.8, 0.4]] : undefined,
    fold: 0.01,
  });
  h.wear('warm');
  // The dagger, orange at its root.
  h.bar(
    [
      [0, top + 0.0022, 0.037],
      [0, top + 0.0016, 0.06],
      [0, top + 0.0002, 0.089],
      [0, top - 0.0016, 0.124],
    ],
    [0.0066, 0.0054, 0.0034, 0],
    near ? 7 : 4,
    (p) => tone(0xe39a3a, 0xd9b04c, step(0.05, 0.1, p[2])),
  );
  if (near)
    // Where the bill opens.
    for (const s of [-1, 1])
      h.stroke(
        [s * 0.0062, top + 0.0014, 0.03],
        [s * 0.0022, top + 0.0002, 0.1],
        [s, 0, 0.1],
        0.0008,
        0,
        0x8a5f2c,
      );
  // Two long plumes from the back of the crest.
  for (const s of near ? [-1, 1] : [0])
    h.lock({
      from: [s * 0.0062, top + 0.013, -0.002],
      to: [s * 0.0085, top - 0.034, -0.052],
      out: [s * 0.6, 0.6, -0.8],
      w: near ? 0.0028 : 0.006,
      belly: 0.009,
      root: 0.9,
      paint: BLACK,
      both: true,
    });
  if (near)
    for (const s of [-1, 1]) {
      const at = HEAD.out([0, top + 0.0062, 0.0215], norm([s, 0.05, 0.25]));
      h.spot(add(at, [s, 0, 0.2], -0.0004), norm([s, 0.08, 0.3]), 0.0038, 0.0014, 9, 0xe7c03a);
      h.spot(add(at, [s, 0, 0.2], 0.0009), norm([s, 0.08, 0.3]), 0.0021, 0.0006, 8, 0x15110f);
    }
  return fineCoat(h.build(), GRAIN);
}

/**
 * A wing spread, from the shoulder at the origin out along +z, its leading edge to -x: the gray coverts, the slate of
 * the flights behind them a feather at a time, the last five standing apart. Both its faces are the same, so the one
 * serves either side, turned over.
 */
function wingPart(level: AnimalLevel): BufferGeometry {
  const near = level === 'near';
  const h = new Hide(0.55, 0.34).wear('warm');
  const W = HERON.span;
  // The outline at a share of the span: the leading edge, where the coverts end, the feathers' tips.
  const at = (u: number, table: readonly (readonly [number, number])[]): number => {
    let i = 0;
    while (i < table.length - 2 && table[i + 1]![0] < u) i++;
    const [[a, p], [b, q]] = [table[i]!, table[i + 1]!];
    const t = clamp((u - a) / (b - a), 0, 1);
    return p + (q - p) * t * t * (3 - 2 * t);
  };
  const lead = (u: number): number =>
    at(u, [
      [0, -0.034],
      [0.22, -0.05],
      [0.42, -0.06],
      [0.6, -0.05],
      [0.8, -0.022],
      [1, 0.03],
    ]);
  const tips = (u: number): number =>
    at(u, [
      [0, 0.06],
      [0.15, 0.082],
      [0.45, 0.088],
      [0.7, 0.094],
      [1, 0.08],
    ]);
  const thick = (u: number): number => 0.0035 * (1 - 0.7 * u);
  const [cols, rows] = near ? [12, 3] : [4, 1];
  for (const side of [1, -1]) {
    // The coverts, rounded over the bones of the leading edge.
    const p = (u: number, v: number): V3 => {
      const a = lead(u);
      const b = lerp(a, tips(u), 0.5);
      return [
        a + (b - a) * v,
        side * thick(u) * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.05)))),
        u * W * 0.86,
      ];
    };
    const n = (v: number): V3 => norm([-0.9 * (1 - v) * (1 - v), side, 0]);
    const hex = (u: number, v: number): number =>
      tone(
        tone(GRAY, MANTLE, 0.7 * v),
        v < 0.3 && u > 0.34 && u < 0.52 ? PALE : SLATE,
        v < 0.3 && u > 0.34 && u < 0.52 ? 0.85 : 0.75 * step(0.5, 0.75, u),
      );
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const [u0, u1, v0, v1] = [i / cols, (i + 1) / cols, j / rows, (j + 1) / rows];
        const c = [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ].map(([u, v]) => ({ p: p(u!, v!), n: n(v!), hex: hex(u!, v!) })) as [Dot, Dot, Dot, Dot];
        h.two(c[0].p, c[0].n, c[0].hex, c[1].p, c[1].n, c[1].hex, c[2].p, c[2].n, c[2].hex);
        h.two(c[0].p, c[0].n, c[0].hex, c[2].p, c[2].n, c[2].hex, c[3].p, c[3].n, c[3].hex);
      }
    // The flights: each from under the coverts to its own round tip, the outer ones fanned and apart.
    const count = near ? 17 : 6;
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5) / count;
      const hand = step(0.62, 1, u);
      const root: V3 = [lerp(lead(u * 0.96), tips(u), lerp(0.36, 0.1, hand)), 0, u * W * 0.84];
      // Square to the arm along it, turning out along the span at the hand.
      const way = norm([1, 0, 0.12 + 2.6 * hand * hand]);
      const long = lerp(0.082, 0.114, hand) * (near ? 1 : 1.05);
      const half = (W * 0.86) / count / 2 + 0.0042 + 0.001 * hand;
      const across: V3 = [-way[2], 0, way[0]];
      const y = side * (0.0008 + 0.0003 * (k % 2));
      const q = (a: number, b: number): V3 => [
        root[0] + way[0] * long * a + across[0] * half * b,
        y,
        root[2] + way[2] * long * a + across[2] * half * b,
      ];
      const dark = tone(k % 2 ? SLATE : 0x4a515d, BLACK, 0.55 * hand);
      const up: V3 = [0, side, 0];
      for (const [a, b, c] of [
        [q(0, -1), q(0, 1), q(0.88, 0.92)],
        [q(0, -1), q(0.88, 0.92), q(0.88, -0.92)],
        [q(0.88, -0.92), q(0.88, 0.92), q(1, 0.1)],
      ] as const)
        h.tri3(a, up, b, up, c, up, dark);
    }
  }
  return h.build();
}
interface Dot {
  p: V3;
  n: V3;
  hex: number;
}

export function heronArt(level: AnimalLevel, stick: BufferGeometry): WildArt {
  const H = HERON;
  const body = bodyPart(level);
  const head = headPart(level);
  const wing = wingPart(level);
  return {
    body,
    head,
    wing,
    hips: [
      [H.knee[0], H.knee[1], H.knee[2]],
      [-H.knee[0], H.knee[1], H.knee[2]],
    ],
    neck: [0, N.y, N.z],
    shoulder: H.shoulder,
    stride: 0.16,
    shadow: 0.12,
    parts: { body, head, wing, stick },
    near: level === 'near',
  };
}

// ---------------------------------------------------------------- its poses

/** A heron's pose, the bird facing +z. */
export interface HeronPose {
  /** The body's lift, its shift forward (tiles), its pitch (+ nose down) about the hips. */
  rise: number;
  ahead: number;
  pitch: number;
  /** Where the poll is (y, z; from the body's own place on the ground), and the head's pitch (+ down) and turn there. */
  poll: [number, number];
  /** How far the neck is folded away (0 to 1): the lower half hung down the breast, the upper laid back up it. */
  tuck: number;
  head: number;
  yaw: number;
  /** Each foot's target (from the body), and its toes' curl (0 spread on the ground, 1 closed). */
  feet: [QV, QV];
  curl: [number, number];
  /** The wings: open (0 folded away, 1 out), the beat at the shoulder (rad, + up), the bend from there to the tip (+ up), and how far they are swept back. */
  open: number;
  beat: number;
  bend: number;
  sweep: number;
}

export function newHeronPose(): HeronPose {
  const p: HeronPose = {
    rise: 0,
    ahead: 0,
    pitch: 0,
    poll: [0.5, 0.09],
    tuck: 0,
    head: 0.1,
    yaw: 0,
    feet: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    curl: [0, 0],
    open: 0,
    beat: 0,
    bend: 0,
    sweep: 0,
  };
  footing(p);
  return p;
}

/** Where the poll is in each of its postures. */
const POLL = {
  hunched: [0.402, 0.006],
  alert: [0.532, 0.062],
  stalk: [0.484, 0.146],
  coil: [0.43, 0.085],
  strike: [0.105, 0.19],
  fly: [0.383, 0.004],
} as const satisfies Record<string, readonly [number, number]>;

function setPoll(p: HeronPose, a: readonly [number, number], b: readonly [number, number] = a, w = 0): void {
  p.poll[0] = lerp(a[0], b[0], w);
  p.poll[1] = lerp(a[1], b[1], w);
}

/** Both feet flat under it, the wings folded. */
function footing(p: HeronPose): void {
  const H = HERON;
  p.rise = p.ahead = p.yaw = p.open = p.beat = p.bend = p.sweep = p.tuck = 0;
  for (const s of [0, 1]) {
    const f = p.feet[s]!;
    f[0] = (s === 0 ? 1 : -1) * H.knee[0];
    f[1] = 0;
    f[2] = H.knee[2] + 0.014;
    p.curl[s] = 0;
  }
}

/** Standing: `alert` 0 hunched (the head sunk on the shoulders) to 1 tall; breathing on `t` (seconds). */
export function heronStand(
  alert: number,
  t: number,
  seed: number,
  out: HeronPose = newHeronPose(),
): HeronPose {
  footing(out);
  out.rise = Math.sin(t * 1.3 + seed) * 0.0008;
  out.pitch = lerp(-0.3, -0.36, alert);
  setPoll(out, POLL.hunched, POLL.alert, alert);
  out.tuck = 1 - smooth(0, 0.5, alert);
  out.poll[0] += out.rise + 0.004 * drift(t, seed, 0.3) * alert;
  out.poll[1] += 0.006 * drift(t, seed + 1, 0.24) * alert;
  out.head = lerp(0.2, 0.02, alert) + 0.05 * drift(t, seed + 2, 0.4);
  // A look to one side and the other, held.
  const look = drift(t, seed + 5, 0.5);
  out.yaw = lerp(0.12, 0.7, alert) * Math.sign(look) * smooth(0.25, 0.4, Math.abs(look));
  if (alert < 0.5) {
    // One foot drawn up under it, as they sleep.
    const f = out.feet[seed % 2 ? 1 : 0]!;
    const up = 1 - alert * 2;
    f[1] = 0.299 * up;
    f[2] += 0.031 * up;
    out.curl[seed % 2 ? 1 : 0] = up;
  }
  return out;
}

const ease = (u: number): number => u * u * (3 - 2 * u);
const part = (x: number, a: number, b: number): number => ease(clamp((x - a) / (b - a), 0, 1));

/**
 * Stalking: two slow steps a cycle (`ph` 0 to 1, covering `len` tiles), each a lift of the foot with the heel
 * folding back and the toes shut, a reach and a careful plant, then a stillness. The head does not walk with it: it holds
 * where it is over the water while the body comes on under it, and is put forward at the end of each step.
 */
export function heronStalk(ph: number, len: number, out: HeronPose = newHeronPose()): HeronPose {
  const H = HERON;
  const p = frac(ph);
  footing(out);
  const travel = 0.5 * part(p, 0.04, 0.42) + 0.5 * part(p, 0.54, 0.92);
  const head = 0.5 * part(p, 0.27, 0.46) + 0.5 * part(p, 0.77, 0.96);
  out.ahead = len * (travel - p);
  out.rise = -0.004 + 0.005 * (hump(p, 0.05, 0.42) + hump(p, 0.55, 0.92));
  out.pitch = 0.16;
  setPoll(out, POLL.stalk);
  out.poll[1] += len * (head - travel) + len * 0.16;
  out.poll[0] -= 0.006 * (hump(p, 0.27, 0.46) + hump(p, 0.77, 0.96));
  out.head = 0.36;
  const body = len * travel;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    // Left: swings from 0 to its spot half a stride ahead; right: from a half to a full stride ahead.
    const a = s === 0 ? 0 : 0.5;
    const b = a + 0.44;
    const spot = H.knee[2] + 0.014 + (s === 0 ? 0.5 * len : len) - len * 0.25;
    const f = out.feet[s]!;
    let world: number;
    let y = 0;
    if (p < a) world = spot - len;
    else if (p >= b) world = spot;
    else {
      const w = (p - a) / (b - a);
      world = spot - len + len * ease(Math.pow(w, 1.25));
      y = 0.085 * Math.sin(Math.PI * Math.pow(w, 0.75));
      out.curl[s] = Math.sin(Math.PI * Math.pow(w, 0.9));
    }
    f[0] = sx * H.knee[0] * 0.85;
    f[1] = y;
    f[2] = world - body;
  }
  return out;
}

/** The strike, `u` 0 to 1: draw back, the neck shooting out and down, the bill in, and up again with what it has. */
export function heronStrike(u: number, out: HeronPose = newHeronPose()): HeronPose {
  footing(out);
  const coil = part(u, 0, 0.3);
  const shot = smooth(0.32, 0.4, u);
  const back = part(u, 0.6, 0.86);
  setPoll(out, POLL.stalk, POLL.coil, coil);
  out.poll[1] += 0.026 * (1 - coil);
  setPoll(out, [out.poll[0], out.poll[1]], POLL.strike, shot);
  setPoll(out, [out.poll[0], out.poll[1]], POLL.stalk, back);
  // (Out ahead and down, and up again the same way: the straight line between lies through its own breast.)
  out.poll[1] += 0.1 * Math.sin(Math.PI * shot) + 0.05 * Math.sin(Math.PI * back);
  out.pitch = lerp(lerp(0.16, 0.1, coil), 0.62, shot);
  out.pitch = lerp(out.pitch, 0.1, back);
  out.head = lerp(lerp(0.36, 0.42, coil), 1.12, shot);
  // The fish tossed back and swallowed: the bill up, a shake.
  out.head =
    lerp(out.head, -0.3 + 0.12 * Math.sin(u * 90) * hump(u, 0.78, 0.98), back) + 0.66 * part(u, 0.93, 1);
  return out;
}

/**
 * Flying, `t` seconds after it lifted: a crouch and a spring, the wings thrown open; then slow deep beats (`beats` a
 * second) on bowed wings, the tips late behind the arm, the neck drawn into its pouch and the legs trailing.
 */
export function heronFly(t: number, out: HeronPose = newHeronPose(), beats = 1.7): HeronPose {
  const H = HERON;
  footing(out);
  const T = Math.PI * 2;
  const open = part(t, 0.06, 0.4);
  const trail = part(t, 0.3, 0.95);
  const drawn = part(t, 0.55, 1.5);
  const phase = (t - 0.3) * beats;
  const beat = Math.sin(T * phase + Math.PI / 2);
  const early = 1 + 0.35 * (1 - part(t, 0.5, 1.6));
  out.open = open;
  out.beat = (0.1 + 0.52 * early * beat) * open;
  // Going down (the beat falling) the tips are bent up by the air, coming up they hang.
  const going = Math.cos(T * phase + Math.PI / 2 - 0.35);
  out.bend = (-0.3 - 0.62 * going) * open;
  out.sweep = (0.06 + 0.26 * Math.max(0, going)) * open;
  out.rise = -0.03 * hump(t, -0.1, 0.24) + 0.014 * Math.sin(T * phase - 0.5) * open;
  out.pitch =
    lerp(lerp(0.1, -0.32, part(t, 0.05, 0.3)), -0.06, part(t, 0.4, 1.1)) +
    0.03 * Math.sin(T * phase + 0.6) * open;
  setPoll(out, POLL.alert, POLL.fly, drawn);
  out.tuck = smooth(0.35, 1, drawn);
  out.poll[0] += out.rise;
  out.poll[1] += 0.05 * (1 - drawn) * part(t, 0, 0.3);
  out.head = lerp(0.05, 0.02, open);
  for (const s of [0, 1]) {
    const f = out.feet[s]!;
    const late = part(t, 0.3 + s * 0.1, 0.95 + s * 0.1);
    f[0] = (s === 0 ? 1 : -1) * H.knee[0] * (1 - 0.45 * trail);
    f[1] = lerp(0, H.knee[1] - 0.012 + 0.008 * Math.sin(T * phase + 2), late);
    f[2] = lerp(H.knee[2] + 0.014, H.knee[2] - H.tibia - H.tarsus + 0.004, late);
    out.curl[s] = late;
  }
  return out;
}

// ---------------------------------------------------------------- its matrices

/** How far the lower neck curls to hang down the breast (rad). */
const TUCKED = 3.1;

const mBody = new Matrix4();
const bodyW = new Matrix4();
const mT = new Matrix4();
const mR = new Matrix4();
const mM = new Matrix4();
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();
const kneeV = new Vector3();
const heelV = new Vector3();
const footV = new Vector3();
const sideV = new Vector3();
const headJ = new Vector3();
const flexA = newFlex();
const LEG = new Color(HERON.leg);
const KNEE = new Color(0xa3956a);
const DRAWERS = new Color(0xc3c8cc);

/** Writes a heron's parts into `frame`. In flight `p.feet` are on the body (they trail), not the ground. */
export function poseHeron(art: WildArt, p: HeronPose, base: Matrix4, frame: WildFrame, flying = false): void {
  const H = HERON;
  const parts = art.parts;
  const start = frame.n;
  // It pitches about its hips.
  mBody.makeTranslation(0, p.rise + H.knee[1], p.ahead + H.knee[2]);
  mBody.multiply(mR.makeRotationX(p.pitch)).multiply(mT.makeTranslation(0, -H.knee[1], -H.knee[2]));
  bodyW.multiplyMatrices(base, mBody);
  // The neck: from the breast to the poll by way of the crook before it. The lower half leaves the breast at its own angle
  // and curls evenly, so its chord is short of its length and half as far round.
  const { y: ny, z: nz, way, low, high } = H.neck;
  const root = vA.set(0, ny, nz).applyMatrix4(mBody);
  const [toY, toZ] = [p.poll[0] - root.y, p.poll[1] + p.ahead - root.z];
  const chordOf = (c: number): number => (Math.abs(c) < 1e-3 ? low : (low * Math.sin(c / 2)) / (c / 2));
  /** How far past the upper half's length the poll is from the crook, with the lower curled so. */
  const past = (c: number): number => {
    const [r, a] = [chordOf(c), way - p.pitch - c / 2];
    return Math.hypot(toY - Math.sin(a) * r, toZ - Math.cos(a) * r) - high;
  };
  // Curled straight at the poll the crook is as near it as it comes; from there on, with the crook ahead and below, it
  // is farther and farther off, and in between just far enough.
  let curl = clamp(2 * (way - p.pitch - Math.atan2(toY, toZ)), -2.4, 2.4);
  if (past(curl) < 0) {
    let far = 2.6;
    for (let k = 0; k < 18; k++) {
      const m = (curl + far) / 2;
      if (past(m) < 0) curl = m;
      else far = m;
    }
  }
  if (p.tuck > 0) {
    curl = lerp(curl, TUCKED, p.tuck);
  }
  const chord = chordOf(curl);
  // (In the air the folded wings are not on it: it is the slimmer.)
  const slim = 1 - 0.2 * p.open;
  emit(frame, parts.body)
    .copy(bodyW)
    .multiply(mT.makeScale(slim, 1, 1));
  bendLast(frame, setWhip(flexA, ny, nz, low, way, curl));
  const along = way - p.pitch - curl / 2;
  vB.set(0, root.y + Math.sin(along) * chord, root.z + Math.cos(along) * chord);
  const reach = Math.atan2(p.poll[0] - vB.y, p.poll[1] + p.ahead - vB.z);
  headJ.set(0, vB.y + Math.sin(reach) * high, vB.z + Math.cos(reach) * high);
  // The upper half stands up +y as it is made: turned from there to its line, half the head's look with it.
  const lean = Math.PI / 2 - reach;
  emit(frame, parts.head)
    .copy(base)
    .multiply(mT.makeTranslation(vB.x, vB.y, vB.z))
    .multiply(mR.makeRotationX(lean))
    .multiply(mR.makeRotationY(p.yaw * 0.4));
  bendLast(frame, setJoint(flexA, high - 0.002, 0.002, 0.011, 0.75, p.head - lean, p.yaw * 0.6));

  // The legs: knee (under the belly), the heel bending back, the foot; the toes on the ground.
  sideV.set(1, 0, 0).transformDirection(mBody);
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    kneeV.set(sx * H.knee[0], H.knee[1], H.knee[2]).applyMatrix4(mBody);
    const f = p.feet[s]!;
    footV.set(f[0], f[1], f[2] + (flying ? 0 : p.ahead));
    if (flying) footV.applyMatrix4(mBody);
    const short = twoBone(kneeV, footV, H.tibia, H.tarsus, sideV, true, heelV);
    if (short > 0) {
      vC.subVectors(footV, heelV).setLength(H.tarsus);
      footV.copy(heelV).add(vC);
    }
    // The feathered thigh, the bare shin, the tarsus with its knot of a heel.
    vC.lerpVectors(kneeV, heelV, 0.5);
    emit(frame, parts.stick, DRAWERS).multiplyMatrices(base, stickM(mM, kneeV, vC, 0.0118, sideV, 0.0135));
    emit(frame, parts.stick, KNEE).multiplyMatrices(base, stickM(mM, kneeV, heelV, 0.0085, sideV));
    emit(frame, parts.stick, LEG).multiplyMatrices(base, stickM(mM, heelV, footV, 0.0066, sideV));
    // Three toes forward and splayed, one back; shut as the foot lifts. Up close only.
    if (!art.near) continue;
    const shut = p.curl[s]!;
    for (const [yaw, len] of [
      [0.5, 1],
      [0, 1.15],
      [-0.5, 1],
      [Math.PI, 0.65],
    ] as const) {
      const l = H.toe * len;
      if (flying || shut > 0.75) {
        // Trailing or drawn up: closed along the line of the leg.
        vC.subVectors(footV, heelV).normalize();
        vB.copy(footV).addScaledVector(vC, l * (yaw === Math.PI ? 0.35 : 0.85));
        vB.x += Math.sin(yaw) * l * 0.18 * sx;
      } else
        vB.set(
          footV.x + Math.sin(yaw) * l * (1 - 0.75 * shut) * sx,
          footV.y - l * 0.75 * shut + 0.002,
          footV.z + Math.cos(yaw) * l * (1 - 0.6 * shut),
        );
      emit(frame, parts.stick, LEG).multiplyMatrices(base, stickM(mM, footV, vB, 0.0036, sideV, 0.003));
    }
  }

  // The wings, in flight: out from the shoulder, bent to the tip, swept back as they open and close.
  if (p.open > 0.04 && parts.wing) {
    const folded = 1 - p.open;
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      emit(frame, parts.wing)
        .copy(bodyW)
        .multiply(mT.makeTranslation(sx * H.shoulder[0], H.shoulder[1], H.shoulder[2]))
        .multiply(mR.makeRotationY(sx * (1.25 * folded + p.sweep * 0.5)))
        .multiply(mR.makeRotationZ(sx * p.beat))
        // The wing as it is made runs along +z with its leading edge to -x: a quarter turn puts it out to the left, and
        // for the right it is turned over as well.
        .multiply(mR.makeRotationY((sx * Math.PI) / 2));
      if (sx < 0) frame.m[frame.n - 1]!.multiply(mR.makeRotationZ(Math.PI));
      frame.m[frame.n - 1]!.multiply(mT.makeScale(0.75 + 0.25 * p.open, 1, 0.35 + 0.65 * p.open));
      // (Turned over, up is the other way for it, and so is back.)
      bendLast(frame, setWhip(flexA, 0, 0, H.span, 0, -sx * p.bend, p.sweep));
    }
  }
  trueSize(frame, start);
}

/** For tests: the poll in the last heron pose, where its neck put it (from the bird's own place). */
export function heronHeadJoint(): V3 {
  return [headJ.x, headJ.y, headJ.z];
}
