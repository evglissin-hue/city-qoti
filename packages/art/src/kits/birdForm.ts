// The brushes every bird of the valley is drawn with (kits/fowl.ts, birdPaint.ts), over those of kits/pelt.ts: a plump
// body in one smooth form, a wing folded on it that follows its roundness and lets its long feathers cross over the tail, a
// wing spread with an arched arm, coverts that lie over the roots of its flight feathers and a hand of long ones, a fan of a
// tail, a bill, an eye like a bead, a leg with its hock. The feathers in rows on it all are the material's (coatPaint.ts).
//
// Facing +z. A bird in the air is one piece, body and both wings, the wings out along x with their line at z 0: they
// beat by bending (flex.ts `setWings`).
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { add, cross, lerp3, norm, step, sub, tone, type Mark, type Paint } from './coat';
import { along, onForm, read, type Pelt, type Plumb, type Section } from './pelt';

export const UP: V3 = [0, 1, 0];

/** A row of a body: how far along (z), its top, its floor, the height of its widest place and half its width. */
export type BirdRow = readonly [z: number, top: number, low: number, mid: number, w: number];

export const birdRows = (rows: readonly BirdRow[], k = 1, up = 0): Section[] =>
  rows.map(([z, top, low, mid, w]) => ({
    z: z * k,
    y: mid * k + up,
    w: w * k,
    up: (top - mid) * k,
    down: (mid - low) * k,
  }));

export interface FoldedWing {
  /** Which sections of the body it runs over, from the shoulder to where its long feathers leave the body. */
  from: number;
  to: number;
  /** Its upper and lower edges round the body (rad from the ridge), at even steps along it. */
  top: readonly number[];
  low: readonly number[];
  /** How far it stands off the body. */
  lift: number;
  paint: Paint;
  marks?: readonly Mark[];
  /** The long feathers that show past its end: how long, how wide, their paint and how many. */
  tips?: { long: number; w: number; paint: Paint; n: number; drop?: number };
  plumb?: Plumb;
}

/** Both wings folded on a body: shells that lie along its sides, thick at the shoulder and in the middle, thin at every edge. */
export function* foldedWings(h: Pelt, body: readonly Section[], near: boolean, w: FoldedWing): Steps<void> {
  const [rows, cols] = near ? [6, 5] : [3, 2];
  const n = body.length - 1;
  for (const s of [-1, 1]) {
    yield;
    const at = (u: number, v: number): V3 => {
      const [a, b] = [read(w.top, u), read(w.low, u)];
      // (Its lower edge in the round ends of its feathers.)
      const scallop = near && v === 1 && u > 0.2 ? 0.05 * Math.sin(u * 19) : 0;
      // (Its edges are let into the body, so no light shows under them.)
      const off =
        w.lift * (1.22 * Math.sin(Math.PI * (0.06 + 0.88 * v)) ** 0.8 - 0.55) * Math.min(1, 6 * u + 0.15) +
        w.lift * 0.3 * Math.sin(Math.PI * v);
      return onForm(
        body,
        Math.min(n, w.from + (w.to - w.from) * u),
        s * (a + (b - a) * v + scallop),
        off,
        w.plumb,
      ).p;
    };
    const rowsOf = Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: cols + 1 }, (_, j) => at(i / rows, j / cols)),
    );
    h.net(rowsOf, {
      paint: w.paint,
      marks: w.marks,
      open: true,
      out: (p) => [p[0] || s, 0.12 * s * p[0], 0],
    });
    if (!w.tips) continue;
    yield;
    const { long, w: wide, paint, n: count, drop = 0 } = w.tips;
    for (let i = 0; i < count; i++) {
      // From under the shell's end, one over another, in toward the tail.
      const root = at(0.72, 0.22 + 0.3 * (i / count));
      const end = at(1, 0.2 + 0.26 * (i / count));
      const run = norm([-0.16 * s, end[1] - root[1] - drop, end[2] - root[2]]);
      const l = long * (1 - 0.2 * i);
      const out = norm([s, 0.35, 0.1]);
      const up = norm(cross(run, out));
      h.leaf({
        line: [add(root, out, -0.1 * wide), add(end, out, 0.12 * wide), add(end, run, l)],
        wide: [wide * 0.6, wide, wide * 0.12],
        side: up,
        out,
        cuts: [near ? 2 : 1, 2],
        cup: 0,
        thick: wide * 0.1,
        outer: paint,
      });
    }
  }
}

/** One long feather, seen from both sides: from its root to its tip, `wide` across, its face to `out`, hollow to one side by `bend`. */
export function plume(
  h: Pelt,
  line: readonly V3[],
  wide: number,
  out: V3,
  paint: Paint,
  under: Paint = paint,
  o: { cuts?: number; root?: number; tip?: number } = {},
): void {
  const n = o.cuts ?? 3;
  const [root, tip] = [o.root ?? 0.55, o.tip ?? 0.35];
  const back: V3 = [-out[0], -out[1], -out[2]];
  const row = (u: number): [V3, V3] => {
    const p = along(line, u);
    const run = norm(sub(along(line, Math.min(1, u + 0.04)), along(line, Math.max(0, u - 0.04))));
    const side = norm(cross(run, out));
    // Wide from a third of the way on, round at its end.
    const k = wide * (root + (1 - root) * step(0, 0.4, u)) * (1 - (1 - tip) * step(0.7, 1, u));
    return [add(p, side, k), add(p, side, -k)];
  };
  for (let i = 0; i < n; i++) {
    const [[a, b], [d, c]] = [row(i / n), row((i + 1) / n)];
    h.tri3(a, out, b, out, c, out, paint);
    h.tri3(a, out, c, out, d, out, paint);
    h.tri3(a, back, b, back, c, back, under);
    h.tri3(a, back, c, back, d, back, under);
  }
  const [a, b] = row(1);
  const end = add(along(line, 1), norm(sub(along(line, 1), along(line, 0.9))), wide * 0.45);
  h.tri3(a, out, b, out, end, out, paint);
  h.tri3(a, back, b, back, end, back, under);
}

export interface SpreadWing {
  /** Where it leaves the body: how far to the side and how high. */
  root: readonly [x: number, y: number];
  /** Stations out along it from the root to the end of the hand's bones: how far out, its leading edge, its trailing edge (z) and how much higher than the root. */
  arm: readonly (readonly [out: number, lead: number, trail: number, up: number])[];
  /** Which station is the wrist, where the hand's feathers fan from. */
  wrist: number;
  /** The tip of the longest feather: how far out, and its z. */
  tip: readonly [out: number, z: number];
  /** How many feathers the arm has and the hand, and how far these stand apart like fingers (0 not at all). */
  feathers: readonly [arm: number, hand: number];
  fingers: number;
  /** How thick it is at the leading edge, and what share of its breadth the coverts take. */
  thick: number;
  coverts?: number;
  paint: { coverts: Paint; flight: Paint; under: Paint; underFlight?: Paint; ends?: Paint };
}

/**
 * Both wings spread, left and right of the body, each in one with the other's mirror: a cambered arm in its coverts,
 * and the flight feathers from under them, those of the arm straight back and those of the hand fanned round to the tip.
 */
export function* spreadWings(
  h: Pelt,
  near: boolean,
  w: SpreadWing,
  sides: readonly number[] = [-1, 1],
): Steps<void> {
  const [x0, y0] = w.root;
  const share = w.coverts ?? 0.52;
  const { paint } = w;
  const keys = w.arm.map(([x, lead, trail, up]) => [x, lead, trail, up] as const);
  const last = keys.length - 1;
  const col =
    (k: 0 | 1 | 2 | 3) =>
    (u: number): number =>
      read(
        keys.map((r) => r[k]),
        u / last,
      );
  const [X, lead, trail, rise] = [col(0), col(1), col(2), col(3)];
  const wingEnd = X(last);
  for (const s of sides) {
    /** A place on the wing: `u` stations out, `k` across from the leading edge to the trailing one, on its upper face or its lower. */
    const at = (u: number, k: number, face: number): V3 => {
      const [a, b] = [lead(u), trail(u)];
      const camber = 4 * k * (1 - k) * 0.09 * (a - b);
      const thick = w.thick * (1 - 0.6 * (u / last)) * Math.sqrt(Math.max(0, k)) * (1 - k) * 2.2;
      return [s * (x0 + X(u)), y0 + rise(u) + camber + face * thick * (face > 0 ? 1 : 0.6), a + (b - a) * k];
    };
    const outs = near ? Array.from({ length: 6 }, (_, i) => (last * i) / 5) : [0, w.wrist, last];
    const across = near ? [0, 0.12, share] : [0, share];
    yield;
    for (const face of [1, -1] as const)
      h.net(
        outs.map((u) => across.map((k) => at(u, k, face))),
        { paint: face > 0 ? paint.coverts : paint.under, open: true, out: [0, face, 0.2] },
      );
    const underFlight = paint.underFlight ?? paint.under;
    const [arm, hand] = near ? w.feathers : [Math.min(2, w.feathers[0]), Math.min(3, w.feathers[1])];
    const cuts = near ? 2 : 1;
    // The arm's feathers, the coverts' edge scalloped over them.
    for (let i = 0; i < arm; i++) {
      if (i % 3 === 0) yield;
      const u = ((i + 0.5) / arm) * w.wrist;
      const wide = ((X(w.wrist) - X(0)) / arm) * 0.62;
      const [a, b] = [at(u, share * 0.86, 0), at(u, 1, 0)];
      const lean: V3 = norm([s * 0.16, 1, -0.12]);
      plume(h, [a, lerp3(a, b, 0.5), b], wide, lean, paint.flight, underFlight, {
        cuts,
        root: 0.9,
        tip: 0.6,
      });
    }
    // The hand's, from the tip round to where the arm's begin.
    const W = at(w.wrist, share * 0.7, 0);
    const [tx, tz] = w.tip;
    const tip: V3 = [s * (x0 + tx), y0 + rise(last), tz];
    const inner = at(w.wrist, 1.02, 0);
    const [a0, a1] = [
      Math.atan2(tip[2] - W[2], s * (tip[0] - W[0])),
      Math.atan2(inner[2] - W[2], Math.max(1e-4, s * (inner[0] - W[0]) + 0.1 * (tx - wingEnd))),
    ];
    const [l0, l1] = [Math.hypot(tip[2] - W[2], tip[0] - W[0]), Math.hypot(inner[2] - W[2], inner[0] - W[0])];
    for (let i = 0; i < hand; i++) {
      if (i % 3 === 0) yield;
      const u = (i + (i ? 0.3 : 0)) / hand;
      const a = a0 + (a1 - a0) * u;
      const l = l0 + (l1 - l0) * u ** 1.15;
      // It leaves from along the hand's bones, and lies a little under the one before it.
      const root = at(w.wrist + (last - w.wrist) * (1 - u) * 0.8, share * 0.55, 0);
      const end: V3 = [W[0] + s * Math.cos(a) * l, tip[1] - 0.004 * u * tx, W[2] + Math.sin(a) * l];
      const wide = (l0 / hand) * (0.62 - 0.22 * w.fingers) * (0.8 + 0.3 * u);
      const lean: V3 = norm([s * 0.12, 1, 0.1]);
      plume(
        h,
        [root, lerp3(root, end, 0.55), end],
        wide,
        lean,
        paint.ends
          ? (p) => (Math.abs(p[0]) - x0 > tx * 0.78 ? own(paint.ends!, p) : own(paint.flight, p))
          : paint.flight,
        underFlight,
        { cuts, root: 0.8, tip: w.fingers ? 0.3 : 0.5 },
      );
    }
  }
}
const own = (q: Paint, p: V3): number => (typeof q === 'number' ? q : q(p, UP));

export interface TailFan {
  /** Where it grows and the way it points, and which way its flat looks. */
  root: V3;
  way: V3;
  out: V3;
  long: number;
  /** Half its width at the root and at its end, how round its end is, how much its sides hang. */
  narrow: number;
  wide: number;
  round?: number;
  droop?: number;
  feathers: number;
  /** Cuts along each (more, where its paint has bands). */
  cuts?: number;
  paint: Paint;
  under?: Paint;
}

/** A tail: feathers side by side from one root, the middle one on top, the outer ones a little under and shorter. */
export function tailFan(h: Pelt, near: boolean, t: TailFan): void {
  const [way, out] = [norm(t.way), norm(t.out)];
  const side = norm(cross(way, out));
  const n = near ? t.feathers : Math.min(3, t.feathers);
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const l = t.long * (1 - (t.round ?? 0.2) * u * u);
    const off = -(t.droop ?? 0) * u * u;
    const a = add(add(t.root, side, t.narrow * u), out, off * t.narrow);
    const b = add(add(add(t.root, way, l), side, t.wide * u), out, off * t.wide);
    const lean = norm(add(out, side, 0.3 * u));
    plume(
      h,
      [a, lerp3(a, b, 0.5), b],
      (t.wide / Math.max(1, n - 1)) * 1.35 + 0.1 * t.narrow,
      lean,
      t.paint,
      t.under,
      {
        cuts: near ? (t.cuts ?? 2) : Math.min(2, t.cuts ?? 1),
        root: 0.6,
        tip: 0.6,
      },
    );
  }
}

/** A bill: from the face to its tip along a line, deep and wide by turns (half measures), two colors if it has two. */
export function bill(
  h: Pelt,
  near: boolean,
  line: readonly V3[],
  deep: readonly number[],
  wide: readonly number[],
  hex: number,
  low?: number,
): void {
  h.wear('warm');
  const rows: Section[] = line.map((p, i) => ({
    y: p[1],
    z: p[2],
    w: wide[i]!,
    up: deep[i]!,
    down: deep[i]!,
  }));
  const last = rows.length - 1;
  h.form(rows, {
    rings: near ? rows.map((_, i) => i) : [0, last],
    seg: near ? 6 : 4,
    ends: [0, deep[last]! * 0.8],
    bands: 1,
    paint:
      low === undefined
        ? hex
        : (p) =>
            p[1] <
            read(
              line.map((q) => q[1]),
              billAt(line, p[2]),
            )
              ? low
              : hex,
  });
}
const billAt = (line: readonly V3[], z: number): number =>
  Math.min(1, Math.max(0, (z - line[0]![2]) / (line[line.length - 1]![2] - line[0]![2] || 1)));

/** An eye as a bird has it: a dark bead with a glint, a ring round it if it has one. */
export function bead(h: Pelt, at: V3, out: V3, r: number, ring?: number, dark = 0x17130f): void {
  const o = norm(out);
  h.wear('warm');
  if (ring !== undefined) h.spot(add(at, o, -r * 0.2), o, r * 1.5, r * 0.3, 8, ring);
  h.spot(at, o, r, r * 0.5, 8, dark);
  h.spot(
    add(at, norm([o[0], o[1] + 0.6, o[2] + 0.5]), r * 0.55),
    norm([o[0], o[1] + 0.5, o[2] + 0.3]),
    r * 0.32,
    r * 0.15,
    4,
    0xf6f1e4,
  );
}

export interface BirdLeg {
  /** The bones from the hip to the hock and from there to the sole, and how each stands (rad from straight down, + its lower end forward). */
  bones: readonly [number, number];
  stand: readonly [number, number];
}

/** A leg from its joints: the hip's height over the ground and how far behind the hip the hock stands, and how high. */
export function birdLeg(hip: number, hock: number, back: number, foot = 0): BirdLeg {
  const [a, b] = [Math.hypot(hip - hock, back), Math.hypot(hock, back + foot)];
  return { bones: [a, b], stand: [-Math.atan2(back, hip - hock), Math.atan2(back + foot, hock)] };
}

/**
 * A bird's leg hanging from its hip at the origin: the feathered top of it (which far off is lost in its body), a thin
 * shank, toes or a web. It bends at the hock.
 */
export function legForm(
  h: Pelt,
  near: boolean,
  leg: BirdLeg,
  o: {
    r: number;
    thigh: readonly [w: number, up: number, down: number];
    feather: Paint;
    skin: number;
    toes: number;
    web?: boolean;
  },
): void {
  const [a, b] = leg.bones;
  const [s0, s1] = leg.stand;
  const hock: V3 = [0, -a * Math.cos(s0), a * Math.sin(s0)];
  const sole: V3 = [0, hock[1] - b * Math.cos(s1), hock[2] + b * Math.sin(s1)];
  const { r } = o;
  const [, up, down] = o.thigh;
  const w = near ? o.thigh[0] : 0;
  if (w) {
    h.wear('feather');
    h.form(
      [
        { y: up, z: 0.1 * w, w: w * 0.5, up: w * 0.7, down: w * 0.7 },
        { y: 0, z: 0.1 * w, w, up: w * 1.25, down: w * 1.3 },
        { y: -down * 0.62, z: hock[2] * 0.4, w: w * 0.68, up: w * 0.82, down: w * 0.86 },
        { y: -down, z: hock[2] * 0.8, w: r * 1.25, up: r * 1.3, down: r * 1.3 },
      ],
      {
        rings: [0, 1, 2, 3],
        seg: 6,
        ends: [up * 0.4, r],
        bands: 1,
        plumb: [0, 0, 1],
        paint: o.feather,
      },
    );
  }
  h.wear('warm');
  const from = w ? lerp3([0, 0, 0], hock, Math.min(0.9, down / -hock[1])) : ([0, 0, 0] as V3);
  h.bar([from, hock, [sole[0], sole[1] + r * 0.9, sole[2]]], [r * 1.05, r * 1.18, r], near ? 4 : 3, o.skin);
  const y = sole[1] + r * 0.45;
  const spread = o.web ? [-0.55, 0, 0.55] : near ? [-0.6, 0, 0.6] : [-0.35, 0.35];
  const ends = spread.map((t): V3 => [Math.sin(t) * o.toes, y - r * 0.1, sole[2] + Math.cos(t) * o.toes]);
  const root: V3 = [0, sole[1] + r * 1.1, sole[2] - r * 0.4];
  if (o.web) {
    for (let i = 0; i < 2; i++) {
      h.tri(root, ends[i]!, ends[i + 1]!, o.skin, UP);
      h.tri(root, ends[i]!, ends[i + 1]!, tone(o.skin, 0x000000, 0.2), [0, -1, 0]);
    }
  }
  if (near)
    for (const e of [...ends, ...(o.web ? [] : [[0, y, sole[2] - o.toes * 0.5] as V3])])
      h.bar([root, e], [r * 0.95, r * 0.4], 3, o.skin);
  else if (!o.web)
    for (const e of ends) h.tri(add(root, [r * 1.6, 0, 0]), add(root, [-r * 1.6, 0, 0]), e, o.skin, UP);
}

/** Where a leg has to turn for its sole to be `dy` below its hip and `dz` ahead of it: the whole of it at the hip, and the shank at the hock on top (rad about x, as Three turns). */
export function solveBirdLeg(leg: BirdLeg, dy: number, dz: number, out: { hip: number; hock: number }): void {
  const [a, b] = leg.bones;
  const [s0, s1] = leg.stand;
  const d = Math.min(a + b - 1e-6, Math.max(Math.abs(a - b) * 1.05, Math.hypot(dy, dz)));
  const inner = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
  // The hock points back.
  const upper = Math.atan2(dz, dy) - inner;
  const lower = Math.atan2(
    d * Math.sin(Math.atan2(dz, dy)) - a * Math.sin(upper),
    d * Math.cos(Math.atan2(dz, dy)) - a * Math.cos(upper),
  );
  // (A lower end that goes forward is a turn the other way about x.)
  out.hip = s0 - upper;
  out.hock = s1 - lower - out.hip;
}

/** The rings of a neck and a head in one form, from the body to the brow: [height, along, half width, reach forward or up, reach back or down]. */
export const neckRows = (
  rows: readonly (readonly [number, number, number, number, number])[],
  k = 1,
): Section[] =>
  rows.map(([y, z, w, up, down]) => ({ y: y * k, z: z * k, w: w * k, up: up * k, down: down * k }));
