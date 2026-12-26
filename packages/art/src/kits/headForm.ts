// The near head's skin as one piece: a brow, sockets with an eye's round in them, a nose that grows out of the
// face, lips, a chin, cheeks, all on the skull the full level has (kits/residents.ts, `SKULL`). Its vertices stand
// close where a face has much to say (the eyes, the nose, the mouth) and far apart round the back, and its rows
// follow the lips, so that they meet along one line: a strip a hair high lies there, which stretches to an open mouth
// when the jaw goes down (expressions.ts). What has no thickness (an iris, a lash, the color of a lip, a brow) is
// paint (facePaint.ts), by the same landmarks.
//
// Lengths in this file are in thousandths of a figure unit: the head is 41.5 of them high.
import type { V3 } from '../geometry';

/**
 * Where a face has its features, for the skin (here), the paint (facePaint.ts) and what moves them
 * (expressions.ts): across from the middle and up from the ground.
 */
export const FEATURES = {
  /** The eye's middle, half its width, and how far the lids stand open above and below when it is wide awake. */
  eyeX: 6.15,
  eyeY: 247,
  eyeW: 3.15,
  lidUp: 1.95,
  lidLow: 1.08,
  /** The brow: where it begins, how long it is, and its height at the nose. */
  browX: 2.5,
  browLong: 8.3,
  browY: 250.6,
  /** The nose: its root, its tip and its foot, and its wings. */
  noseTop: 249.3,
  noseTip: 240.8,
  noseFoot: 239,
  wingX: 2.4,
  /** The mouth: the line between the lips, half its width, and how full the two lips are. */
  mouthY: 235,
  mouthW: 4.7,
  lipUp: 1.5,
  lipLow: 1.95,
  chinY: 229.3,
} as const;
const F = FEATURES;

/**
 * How hair lies under a hat: flat. What of it is above the hat's band goes in to a round a little larger than the
 * skull's own (its middle and its half sizes, figure units), from `from` up and all of it by `full`.
 */
export const UNDER_HAT = {
  mid: [0, 0.2478, 0.001],
  half: [0.0152, 0.0207, 0.018],
  most: 1.06,
  from: 0.2535,
  full: 0.2565,
} as const;
/** Where a hat leaves a hair of the head (the shader has the same sum: facePaint.ts, `HATTED`). */
export function underHat(p: Readonly<V3>): V3 {
  const { mid, half, most, from, full } = UNDER_HAT;
  const d: V3 = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]];
  const k = Math.hypot(d[0] / half[0], d[1] / half[1], d[2] / half[2]);
  const f = 1 + (Math.min(1, most / k) - 1) * ease(from, full, p[1]);
  return [mid[0] + d[0] * f, mid[1] + d[1] * f, mid[2] + d[2] * f];
}

/** What of the head's skin lies below this height, but for the chin, lies on the neck. */
export const NECK_TOP = 229.5;
/** Half the height of the strip between the lips, shut. */
export const LIP_GAP = 0.04;

const bump = (d: number): number => Math.exp(-d * d);
const ease = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
/** A smooth curve through points (from high to low), level past its ends. */
function curve(points: readonly (readonly [number, number])[]): (y: number) => number {
  return (y) => {
    if (y >= points[0]![0]) return points[0]![1];
    for (let i = 0; i < points.length - 1; i++) {
      const [y1, v1] = points[i + 1]!;
      if (y < y1) continue;
      const [y0, v0] = points[i]!;
      const slope = (k: number): number => {
        const a = points[Math.max(0, k - 1)]!;
        const b = points[Math.min(points.length - 1, k + 1)]!;
        return (b[1] - a[1]) / (b[0] - a[0]);
      };
      const h = y1 - y0;
      const t = (y - y0) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        v0 * (2 * t3 - 3 * t2 + 1) +
        slope(i) * h * (t3 - 2 * t2 + t) +
        v1 * (3 * t2 - 2 * t3) +
        slope(i + 1) * h * (t3 - t2)
      );
    }
    return points[points.length - 1]![1];
  };
}

/** How far the ridge of the nose stands out of the face, and how broad it is, by height. */
const noseOut = curve([
  [249.6, 0],
  [248.6, 0.2],
  [247, 0.95],
  [245, 2],
  [243, 3.1],
  [241.8, 3.65],
  [240.9, 3.95],
  [240.1, 3.65],
  [239.5, 2.65],
  [239, 1.25],
  [238.4, 0.25],
  [238, 0],
]);
const noseWide = curve([
  [249, 1.5],
  [246.5, 1.35],
  [244, 1.6],
  [242, 1.9],
  [240.8, 2],
  [239, 1.7],
]);

/**
 * The lips' edges, over and under the line between them, at a place across the mouth. (That line is level at rest: the
 * strip between the lips is told by its height alone. The shader gives it its bow: facePaint.ts.)
 */
export function lipEdges(x: number): { line: number; top: number; low: number } {
  const c = Math.min(1, Math.abs(x) / F.mouthW);
  const line = F.mouthY;
  const top = line + F.lipUp * (1 - c * c) ** 0.85 - 0.3 * bump(x / 0.75) * (1 - c);
  const low = line - F.lipLow * (1 - c * c) ** 0.75;
  return { line, top, low };
}

/** The relief of a face at a place on the skull's front: how far each point is drawn out of it (or in). */
function relief(x: number, y: number): number {
  const ax = Math.abs(x);
  // The brow's ridge, the sockets under it (deepest by the nose), and the round of the eye in them.
  let out = 0.45 * bump((y - 251) / 2.4) * bump(ax / 11.5);
  out -= 1.35 * bump((ax - 5.7) / 4.2) * bump((y - 247.1) / 3);
  out -= 0.6 * bump((ax - 3.1) / 1.5) * bump((y - 247.4) / 2.3);
  out -= 0.5 * bump((y - 248.6) / 1.9) * bump(ax / 2.6);
  const eye = ((ax - F.eyeX) / 3.5) ** 2 + ((y - F.eyeY - 0.15) / 2.75) ** 2;
  if (eye < 1) out += 1.3 * (1 - eye) ** 0.85;
  // Cheekbones, the apple of the cheek, and the hollow under them.
  out += 0.75 * bump((ax - 9.8) / 3.8) * bump((y - 242.4) / 3.2);
  out += 0.55 * bump((ax - 7) / 3) * bump((y - 239.6) / 3);
  out -= 0.35 * bump((ax - 9.4) / 2.6) * bump((y - 235.2) / 2.8);
  // The nose: its ridge, its ball and its wings.
  const n = noseOut(y);
  if (n > 0) {
    const t = ax / noseWide(y);
    out += n / (1 + t * t * t * t * 0.9 + t * t * 0.55);
  }
  out += 1.75 * bump((ax - F.wingX) / 1) * bump((y - 240.3) / 1.1);
  // The swell about the mouth, the lips on it, and the corners tucked in.
  out += 0.95 * bump(ax / 5.6) * bump((y - 235.4) / 4.2);
  const { line, top, low } = lipEdges(x);
  const c = Math.min(1, ax / F.mouthW);
  const full = 1 - c * c;
  if (full > 0) {
    const up = Math.max(0.01, top - line);
    const down = Math.max(0.01, line - low);
    if (y >= line) out += 0.5 * full * bump((y - line - up * 0.6) / (up * 0.75));
    else out += 0.62 * full * bump((line - y - down * 0.5) / (down * 0.6));
    out -= 0.3 * full * bump((y - line) / 0.4);
  }
  out -= 0.5 * bump((ax - F.mouthW - 0.2) / 1.2) * bump((y - F.mouthY) / 1.3);
  // The groove from the nose to the lip, the fold under the lower lip, the chin.
  out -= 0.22 * bump(ax / 0.8) * bump((y - 237.6) / 1);
  out -= 0.7 * bump(ax / 4.4) * bump((y - 232) / 0.95);
  out += 1.5 * bump(ax / 4.8) * bump((y - F.chinY) / 2.3);
  // The temples.
  out -= 0.45 * bump((ax - 13) / 2.6) * bump((y - 250) / 3.6);
  return out;
}

/** The rows from the crown to under the chin that go all the way round. */
const ROUND = [268.5, 267.5, 266.2, 264, 261.2, 258.6, 255.8, 253.4, 251.2, 249, 246.6, 244, 241.2, 238];
/** The rows between them that only the face has, each beside the one it falls in with at the sides. */
const FACE_ROWS: readonly (readonly [y: number, side: number])[] = [
  ...ROUND.slice(0, 8).map((y) => [y, y] as const),
  [251.4, 251.2],
  [250.2, 251.2],
  [249.1, 249],
  [248.2, 249],
  [247.4, 246.6],
  [246.6, 246.6],
  [245.7, 246.6],
  [244.8, 244],
  [243.7, 244],
  [242.6, 241.2],
  [241.6, 241.2],
  [240.8, 241.2],
  [240.1, 241.2],
  [239.5, 238],
  [239, 238],
  [238.4, 238],
  [237.5, 238],
];
/** And under the lips. */
const CHIN_ROWS: readonly (readonly [y: number, side: number])[] = [
  [232.2, 231.6],
  [231.2, 231.6],
  [230.1, 229.6],
  [229, 229.6],
  [228, 227.9],
  [227.3, 227.4],
];

/** The columns round the head from the middle of the face to the back: where each lies across the face's front. */
const COLUMNS = [0, 1, 1.9, 2.8, 3.75, 4.7, 5.9, 7.2, 8.6, 10.1, 11.7, 13.2];
/** And then by angle, degrees. */
const BACK = [75, 90, 105, 120, 135, 150, 165, 180];
/** Past this column every other row and, over the forehead, every other column falls in with its neighbor. */
const SIDE_FROM = 9;

export interface HeadMesh {
  /** The vertices, a row at a time from the crown down, each row from the middle of the face round by the left. */
  points: V3[][];
  /** Which ring of the skull a row lies on, and which slice a column does (`SKULL`'s own count). */
  rings: number[];
  slices: number[];
}

/**
 * The skin's mesh on a skull. `skull(y, a)` is the skull's own point at a height and an angle from the front
 * (figure units), `ring(y)` its ring there. Vertices that fall in with a neighbor share its place, so the triangles
 * between them are nothing and are left out.
 */
export function headMesh(skull: (y: number, a: number) => V3, ring: (y: number) => number): HeadMesh {
  /** The angle whose point on the skull at the eyes' height lies `x` across. */
  const angleAt = (x: number): number => {
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (skull(0.2466, m)[0] * 1000 < x) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const half = [...COLUMNS.map(angleAt), ...BACK.map((d) => (d * Math.PI) / 180)];
  const n = half.length;
  const seg = 2 * (n - 1);
  const slices = Array.from({ length: seg }, (_, j) => {
    const a = j < n ? half[j]! : 2 * Math.PI - half[seg - j]!;
    return (a / (Math.PI * 2)) * 12;
  });
  type Row = (x: number, side: boolean) => number;
  const level =
    ([y, at]: readonly [number, number]): Row =>
    (_x, side) =>
      side ? at : y;
  const lip =
    (k: number): Row =>
    (x, side) => {
      if (side) return F.mouthY;
      const { line, top, low } = lipEdges(x);
      const c = Math.min(1, Math.abs(x) / F.mouthW);
      if (c >= 1) return line;
      return k > 1
        ? line + (top - line) * (k - 1)
        : k === 1
          ? line + LIP_GAP
          : k === -1
            ? line - LIP_GAP
            : line - (line - low) * (-k - 1);
    };
  const rows: Row[] = [
    ...FACE_ROWS.map(level),
    (x, side) => (side ? F.mouthY : lipEdges(x).top + 0.55),
    lip(2),
    lip(1.5),
    lip(1),
    lip(-1),
    lip(-1.5),
    lip(-2),
    ...CHIN_ROWS.map(level),
    () => 227,
  ];
  const points = rows.map((row, i) =>
    slices.map((_, j) => {
      const k = j < n ? j : seg - j;
      // Over the forehead every other column of the face falls in with the one before it.
      const at = i <= 4 && k < COLUMNS.length && k % 2 === 1 ? k - 1 : k;
      const a = (j < n ? 1 : -1) * half[at]!;
      const x = skull(0.2466, a)[0] * 1000;
      const y = row(x, k >= SIDE_FROM);
      // At the sides and behind, the last of it lies down the neck, so that a bowed head never shows the neck's end.
      if (i > rows.length - 4 && k > NECK_FROM) return neckAt(a, i === rows.length - 3 ? 0 : 1);
      const p = skull(y / 1000, a);
      const front = ease(0.12, 0.62, Math.cos(a));
      const out = front > 0 ? relief(p[0] * 1000, y) * front : 0;
      return [p[0], p[1], p[2] + out / 1000] as V3;
    }),
  );
  const heights = [
    ...FACE_ROWS.map((r) => r[0]),
    236.9,
    236.4,
    235.8,
    235,
    235,
    234,
    233,
    ...CHIN_ROWS.map((r) => r[0]),
    227,
  ];
  return { points, rings: heights.map((y) => ring(y / 1000)), slices };
}

/** The first column that ends on the neck instead of under the chin (`headMesh`), and the slice it lies on. */
const NECK_FROM = COLUMNS.length - 1;
export const NECK_SLICE = 2.2;
/**
 * A point of the skin that goes from the head down the neck, `end` 0 where it meets the neck and 1 at its edge, which
 * sinks into it: far down behind, and hardly at all under the ears. The neck is `TORSO`'s first two rings (residents.ts); the shader
 * keeps it to them whatever the head's own scale (`y` below `NECK_TOP`, facePaint.ts).
 */
function neckAt(a: number, end: number): V3 {
  const behind = ease(1.2, 2.2, Math.abs(a));
  const y = end > 0 ? 228.7 - 3.2 * behind : NECK_TOP - 0.3 - 1.4 * behind;
  const down = (230.5 - y) / 9;
  const off = end > 0 ? -0.35 : 0.35;
  const [across, back] = [7.4 + 0.8 * down + off, (Math.cos(a) > 0 ? 6.2 : 9) + 0.6 * down + off];
  return [(Math.sin(a) * across) / 1000, y / 1000, (Math.cos(a) * back) / 1000];
}

/** The face's surface at a place across and up (figure units), for what lies on it: the relief alone. */
export function faceRelief(x: number, y: number, a: number): number {
  const front = ease(0.12, 0.62, Math.cos(a));
  return front > 0 ? (relief(x * 1000, y * 1000) * front) / 1000 : 0;
}
