// A villager's body below the head, at every level of detail: one skin from the neck to the fingertips and the trouser
// hems, and two shoes. The trunk is a grid laid on `TORSO`, left open at two armholes and at the fork; an arm's rings
// start as the armhole's own corners and a leg's as the trunk's last ring, so the shirt runs into its sleeves and the
// seat into the thighs. About a shoulder and a hip every corner turns with its limb by a share of its own
// (`limbValue`, rig.ts), a little more from ring to ring, so a raised arm carries its shoulder and a seated thigh
// rounds the seat.
import { type V3 } from '../geometry';
import {
  type Channel,
  FIGURE,
  HEAD_CZ,
  jointRing,
  JOINTS,
  limbShare,
  limbValue,
  PAINT,
  type Rig,
  RIG,
  RIG_PIVOTS,
  rigGroup,
  SHOE_COLLAR,
  type RigBuilder,
} from '../rig';
import { SURFACE } from '../surface';
import { farHand, nearHand } from './figureHand';
import {
  ARM_FORM,
  armLine,
  BELT,
  BONE,
  BRASS,
  bump,
  CHILD_HEAD,
  CHILD_HEAD_ROUND,
  cloth,
  coarse,
  CUFF_END,
  ease,
  fixed,
  formAt,
  hair,
  HAND_TURN,
  hairTint,
  HEEL,
  HIP_X,
  LEG_FORM,
  LEG_HEM,
  type Make,
  onBody,
  onRig,
  ringPoint,
  shaded,
  SHOE,
  SHOE_FORM,
  skin,
  SLEEVE_END,
  SOLE,
  TOE_OUT,
  TORSO,
} from './figureForm';
import { knot, type Knot, OneSkin } from './oneSkin';
import { type HairStyle } from './people';

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const DEG = Math.PI / 180;

// --------------------------------------------------------------------------------- The trunk

/** Columns round the trunk at the near level, 18 degrees apart: column 1 is the middle of the front. The full level has the even ones. */
const COLUMNS = 20;
const columnAngle = (k: number): number => (k - 1) * 18 * DEG;
/** The column as far round the other way. */
const otherSide = (k: number): number => (COLUMNS + 2 - k) % COLUMNS;

/** The belt, top and bottom. */
const BELT_TOP = 0.1667;
const BELT_LOW = 0.1604;

/** The heights of the trunk's rings to the belt; the full level has those marked. */
const RINGS: readonly (readonly [y: number, full: boolean])[] = [
  [0.2305, true],
  [0.2262, false],
  [0.2236, false],
  [0.2235, true],
  [0.2214, false],
  [0.2203, true],
  [0.2195, false],
  [0.2186, true],
  [0.2175, false],
  [0.2162, true],
  [0.2085, false],
  [0.2005, true],
  [0.1945, false],
  [0.188, true],
  [0.182, false],
  [0.176, true],
  [0.1708, false],
  [BELT_TOP, true],
  [BELT_LOW, true],
];
/** Where the full level's shirt front comes to its point over a waistcoat. */
const V_FOOT = 0.188;
/** The rings an armhole lies between, and the columns: three of the full level's. */
const HOLE = { top: 0.2162, mid: 0.2085, low: 0.2005, from: 4, to: 8 } as const;

/**
 * Where the trunk ends and the thighs begin, by column from the middle of the front (1) round to the middle of the back
 * (11): the line of a pair of briefs, high at the hip and in the groin, low under the seat. With it how much of the
 * thigh's turn the corners on it take.
 */
const LEG_LINE: readonly (readonly [y: number, share: number])[] = [
  [0, 0],
  [0.1325, 0],
  [0.1345, 0.16],
  [0.1385, 0.32],
  [0.1405, 0.33],
  [0.142, 0.31],
  [0.1425, 0.3],
  [0.1415, 0.27],
  [0.139, 0.23],
  [0.135, 0.18],
  [0.13, 0.1],
  [0.1275, 0],
];

/** The trunk's own relief on `TORSO`, all of it drawn in and none out, for what is worn lies on that. */
export function trunkPoint(a: number, y: number): V3 {
  // (The shoulder's edge, where the slope of it turns down into the chest and the back, is eased, and its slope runs
  // straight on into the arm's.)
  const [high, low] = [TORSO.rows[3]!, TORSO.rows[4]!];
  const r =
    y < high[0] && y > low[0]
      ? high.map((v, i) => mix(low[i]!, v, (y - low[0]) / (high[0] - low[0])))
      : formAt(TORSO, y);
  const p = ringPoint(r, a, 1, -0.0008 * bump((y - 0.2163) / 0.0024) * Math.cos(a) ** 2);
  p[1] = y;
  const x = p[0];
  if (Math.cos(a) < 0) {
    // The hollow of the spine, and the two halves of the seat.
    const spine = 0.001 * bump(x / 0.0045) * ease(0.16, 0.174, y) * (1 - ease(0.202, 0.213, y));
    const seat = 0.0036 * bump(x / 0.0048) * (1 - ease(0.1455, 0.1575, y));
    p[2] += spine + seat;
  } else {
    // The breastbone, and the front of the fork drawn in between the thighs.
    const chest = 0.0007 * bump(x / 0.0042) * ease(0.18, 0.192, y) * (1 - ease(0.206, 0.214, y));
    const fork = 0.0034 * bump(x / 0.0068) * (1 - ease(0.1315, 0.1445, y));
    p[2] -= chest + fork;
  }
  return p;
}

/** What a shirt does over a belt: it blouses a hair over it and is drawn in under it. */
const blouse = (y: number): number =>
  0.0004 * bump((y - 0.1712) / 0.0026) - 0.0004 * bump((y - BELT_TOP) / 0.0016);

/** The shirt's collar up close: a band round the neck, open in front, and its fall on the shoulders, a hair thick. */
const collar = (a: number, y: number): number =>
  y > 0.22355 || y < 0.219
    ? 0
    : 0.0012 *
      ease(0.2188, 0.2212, y) *
      (0.35 + 0.65 * ease(0.5, 0.95, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))));

interface Trunk {
  /** The rings' corners by near column (at the full level every other one is missing). */
  rows: (Knot | undefined)[][];
  heights: number[];
}

function trunkGrid(near: boolean): Trunk {
  const rows: (Knot | undefined)[][] = [];
  const heights: number[] = [];
  const columns = Array.from({ length: COLUMNS }, (_, k) => k);
  const ring = (make: (k: number) => Knot): void => {
    rows.push(columns.map((k) => (near || k % 2 === 0 ? make(k) : undefined)));
  };
  for (const [y, full] of RINGS) {
    if (!near && !full) continue;
    heights.push(y);
    ring((k) => {
      const a = columnAngle(k);
      const p = trunkPoint(a, y);
      if (near && (y < 0.18 || y > 0.219)) {
        const out = blouse(y) + collar(a, y);
        p[0] += Math.sin(a) * out;
        p[2] += Math.cos(a) * out;
      }
      // An armhole goes some of the way with its arm, as a shoulder blade does, and what is round it a little of that.
      const side = k <= 10 ? 1 : -1;
      const from = side > 0 ? k : otherSide(k);
      const share =
        from >= HOLE.from && from <= HOLE.to && y <= HOLE.top && y >= HOLE.low
          ? shoulderShare(holeSlot(from, y), 0)
          : from > 2
            ? (ROUND_THE_ARM.find((r) => r[0] === y)?.[from - 2] ?? 0)
            : 0;
      return knot(p, share > 0.004 ? limbValue(side > 0 ? RIG.armL : RIG.armR, share) : RIG.none);
    });
  }
  // From the belt to the legs, each ring a step nearer the legs' own line.
  for (const f of near ? [0.25, 0.5, 0.75, 1] : [0.5, 1]) {
    heights.push(mix(BELT_LOW, 0.142, f));
    ring((k) => {
      const side = k >= 1 && k <= 11 ? 1 : -1;
      const [line, most] = LEG_LINE[side > 0 ? k : otherSide(k)]!;
      const share = most * f * f;
      const p = trunkPoint(columnAngle(k), mix(BELT_LOW, line, f));
      return knot(p, share > 0.004 ? limbValue(side > 0 ? RIG.legL : RIG.legR, share) : RIG.none);
    });
  }
  return { rows, heights };
}

// ----------------------------------------------------------------------------- The shoulders

/**
 * An arm's corners round it, by twelfths from the front: 3 is outermost, 6 behind, 9 against the ribs. The near level
 * has them all, the full level the odd ones. On an armhole they are its corners from the front over the top.
 */
const ARM_SLOTS = 12;
const holeSlot = (k: number, y: number): number =>
  y === HOLE.top ? k - 3 : y === HOLE.low ? 15 - k : k === 4 ? 0 : 6;

/** How the skin leaves the armhole, by twelfths (figure units, as a curve's tangent), and how it comes down into the arm. */
const SHOULDER: readonly (readonly [way: V3, into: number])[] = [
  [[0.012, -0.001, -0.004], 0.008],
  [[0.018, -0.0045, 0.001], 0.013],
  [[0.021, -0.0055, 0.0008], 0.015],
  [[0.022, -0.006, 0], 0.0155],
  [[0.021, -0.0055, -0.0008], 0.015],
  [[0.018, -0.0045, -0.001], 0.013],
  [[0.012, -0.001, 0.004], 0.008],
  [[0.007, 0.003, 0.0055], 0.005],
  [[0.002, 0.007, 0.002], 0.006],
  [[0, 0.009, 0], 0.008],
  [[0.002, 0.007, -0.002], 0.006],
  [[0.007, 0.003, -0.0055], 0.005],
];
/**
 * How much of the arm's turn each corner of the shoulder takes, a row a ring from the armhole down to the arm. Solved for
 * the least creasing over the poses folk strike (hanging, a stride, hands on the hips, a wave, a hand to the hat, both
 * arms over the head), the corners the full level has never more than a third from the next.
 */
const SHOULDER_SHARE: readonly (readonly number[])[] = [
  [0.27, 0.19, 0.28, 0.31, 0.27, 0.21, 0.29, 0.3, 0.27, 0.22, 0.3, 0.32],
  [0.38, 0.34, 0.44, 0.5, 0.45, 0.39, 0.43, 0.36, 0.38, 0.36, 0.41, 0.4],
  [0.52, 0.49, 0.57, 0.63, 0.59, 0.52, 0.59, 0.48, 0.52, 0.52, 0.51, 0.52],
  [0.67, 0.63, 0.73, 0.79, 0.74, 0.67, 0.74, 0.62, 0.66, 0.69, 0.66, 0.66],
  [0.83, 0.82, 0.88, 0.91, 0.88, 0.82, 0.85, 0.75, 0.78, 0.85, 0.86, 0.8],
  [0.94, 0.95, 0.97, 0.98, 0.96, 0.92, 0.93, 0.86, 0.89, 0.95, 0.95, 0.91],
  [1, 1, 1, 1, 1, 0.99, 0.98, 0.94, 0.96, 0.99, 1, 0.97],
];
/** And the trunk's own about the armhole: a ring's height, then its columns from the third to the ninth. */
const ROUND_THE_ARM: readonly (readonly number[])[] = [
  [0.2186, 0.01, 0.03, 0.05, 0.05, 0.03, 0.02, 0.01],
  [0.2175, 0.03, 0.09, 0.13, 0.14, 0.1, 0.05, 0.02],
  [0.2162, 0.06, 0, 0, 0, 0, 0, 0.05],
  [0.2085, 0.11, 0, 0, 0, 0, 0, 0.13],
  [0.2005, 0.08, 0, 0, 0, 0, 0, 0.1],
  [0.1945, 0.01, 0.05, 0.08, 0.09, 0.09, 0.07, 0.02],
  [0.188, 0, 0, 0.01, 0.02, 0.02, 0.01, 0],
];
/** A ring's share at a slot, `t` of the way from the armhole (0) to the arm (1). */
const shoulderShare = (slot: number, t: number): number => SHOULDER_SHARE[Math.round(t * 6)]![slot]!;

/** A point of the shoulder between the armhole (`t` 0) and the arm's first ring (1): the deltoid over the top, a pit under it. */
function shoulderPoint(slot: number, from: Readonly<V3>, t: number): V3 {
  const [way, into] = SHOULDER[slot]!;
  const to = armPoint(slot, ARM_FORM.rows[0]![0], 1);
  const [t2, t3] = [t * t, t * t * t];
  const [a, b, c, d] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
  return [0, 1, 2].map((i) => a * from[i]! + b * way[i]! + c * to[i]! + (i === 1 ? -d * into : 0)) as V3;
}

/** A point of the left arm below the shoulder. The forearm turns toward the hand's own way (`HAND_TURN`). */
function armPoint(slot: number, y: number, thick: number): V3 {
  const r = formAt(ARM_FORM, y);
  const p = ringPoint(r, slot * 30 * DEG, thick);
  const turn = HAND_TURN * (1 - ease(FIGURE.wrist + 0.001, SLEEVE_END - 0.004, y));
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [x, z] = [p[0] - r[5]!, p[2] - r[6]!];
  return [r[5]! + x * c - z * s, y, r[6]! + x * s + z * c];
}

const mirror = (p: V3, side: number): V3 => (side > 0 ? p : [-p[0], p[1], p[2]]);

/** The heights of the arm's rings under the shoulder, near and full. */
const ARM_RINGS = {
  near: [
    0.197,
    0.1905,
    0.184,
    0.1785,
    0.175,
    0.172,
    0.1695,
    SLEEVE_END,
    0.1655,
    0.159,
    0.152,
    0.145,
    0.139,
    0.1362,
    CUFF_END,
    FIGURE.wrist,
  ],
  full: [0.192, 0.177, 0.172, SLEEVE_END, 0.157, 0.146, FIGURE.wrist],
} as const;

// ---------------------------------------------------------------------------------- The legs

/** A leg's corners round it, by twelfths: 1 is the front, 4 outermost, 7 behind, 10 inside. The full level has the even ones. */
const legAngle = (slot: number): number => (slot - 1) * 30 * DEG;
/** The fork's middle, where the skin runs from the front to the back between the thighs. */
const FORK: Readonly<Record<'front' | 'mid' | 'back', V3>> = {
  front: [0, 0.1288, 0.009],
  mid: [0, 0.1262, 0],
  back: [0, 0.1256, -0.0096],
};
/** Where a thigh has all of its turn. */
const THIGH_WHOLE = 0.1025;

const LEG_RINGS = {
  near: [0.095, 0.088, 0.0825, 0.078, 0.074, 0.07, 0.0655, 0.06, 0.0535, 0.047, 0.04, 0.033, 0.0265, 0.0215],
  full: [0.081, 0.074, 0.067, 0.051, 0.033],
} as const;

function legPoint(slot: number, y: number, thick: number): V3 {
  const p = ringPoint(formAt(LEG_FORM, y), legAngle(slot), thick);
  p[1] = y;
  return p;
}

/** The hem's height round the leg: it rests on the instep before and hangs lower over the heel. */
const hemHeight = (slot: number): number => LEG_HEM + 0.0016 * Math.cos(legAngle(slot));
/** What moves the hem: the shin, but over the heel the foot, so that a heel that comes up takes it along and stays under it. */
const hemRig = (slot: number, side: 1 | -1): Rig =>
  slot > 5 && slot < 9 ? (side > 0 ? RIG.shoeL : RIG.shoeR) : side > 0 ? RIG.shinL : RIG.shinR;

/** The body below the head: a neck, a shirt with its sleeves, a belt, trousers, hands and shoes. */
export function body(b: RigBuilder, mk: Make): void {
  const { near } = mk;
  // (Up close its cloth is the tailor's to paint, tailor.ts: the surface's own weave has threads as broad as a hand,
  // which would band it.)
  const surface = near ? SURFACE.plain : SURFACE.cloth;
  const shirt: Channel = { ...cloth, surface };
  const legs: Channel = mk.parts ? { ...hair, surface } : { ...shirt, shade: 0.5 };
  const sleeve: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.sleeve } : skin;
  const vest: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.vest, surface } : shirt;
  const s = new OneSkin();
  const step = near ? 1 : 2;
  // The full level's limbs have six sides, set out to their rounds' thickness (`coarse`).
  const thick = near ? 1 : coarse(6);
  const { rows, heights } = trunkGrid(near);
  const point = knot(trunkPoint(0, V_FOOT), RIG.none);
  const inHole = (i: number, k: number): boolean => {
    const from = k < 10 ? k : otherSide(k + step);
    return heights[i]! <= HOLE.top && heights[i]! > HOLE.low && from >= HOLE.from && from < HOLE.to;
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const [top, low] = [rows[i]!, rows[i + 1]!];
    const y = (heights[i]! + heights[i + 1]!) / 2;
    for (let k = 0; k < COLUMNS; k += step) {
      if (inHole(i, k)) continue;
      const front = k < 2;
      const next = (k + step) % COLUMNS;
      if (!near && front && (heights[i] === HOLE.low || heights[i] === V_FOOT)) {
        // The full level's shirt front comes to a point over the waistcoat, at a corner of its own.
        const above = heights[i] === HOLE.low;
        const [a, b, c, d] = [top[k]!, low[k]!, low[next]!, top[next]!];
        s.tri(a, b, point, vest);
        if (above) s.tri(a, point, d, cloth);
        else s.tri(point, b, c, vest);
        s.tri(point, c, d, vest);
        continue;
      }
      s.quad(top[k]!, low[k]!, low[next]!, top[next]!, trunkPaint(y, front, near, { legs, vest }));
    }
  }
  const last = rows[rows.length - 1]!;
  const fork = {
    front: knot(FORK.front, RIG.none),
    mid: knot(FORK.mid, RIG.none),
    back: knot(FORK.back, RIG.none),
  };
  // Between the legs, before and behind: from the last ring's middle down to the fork.
  if (near) {
    s.tri(last[0]!, fork.front, last[1]!, legs);
    s.tri(last[1]!, fork.front, last[2]!, legs);
    s.tri(last[10]!, fork.back, last[11]!, legs);
    s.tri(last[11]!, fork.back, last[12]!, legs);
  }
  // (The full level has a face there before and one behind, lit as the belly and the seat are: lit as they lie, nearly
  // level, they would be a dark patch at this size.)
  const front = { ...fork.mid };
  if (!near) s.tri(last[0]!, front, last[2]!, legs);
  for (const side of [1, -1] as const) {
    s.mirrored = side < 0;
    const at = (row: readonly (Knot | undefined)[], k: number): Knot => row[side > 0 ? k : otherSide(k)]!;
    arm(s, side, near, thick, rows, heights, at, { cloth: shirt, sleeve });
    leg(s, side, near, thick, last, fork, at, legs);
    s.mirrored = false;
  }
  lightMoved(s);
  // (The fork's own corners lie nearly level: before and behind they are lit as the belly and the seat beside them.)
  front.n = [0, -0.2, 0.98];
  fork.front.n = [0, -0.33, 0.944];
  fork.back.n = [0, -0.4, -0.9165];
  const seam = last[11];
  if (seam) seam.n = [0, -0.28, -0.96];
  s.lay(b);
  if (!near) {
    const behind = new OneSkin();
    behind.tri({ ...last[10]! }, { ...fork.mid, n: [0, -0.2, -0.98] }, { ...last[12]! }, legs);
    behind.lay(b);
  }
  for (const side of [1, -1] as const) {
    hemLining(b, side, near, thick, legs);
    shoe(b, side, near, thick);
  }
}

/** A point turned about x, then z, then y: a limb's turn, as the rig has it (`qRot`, materials.ts). */
function turned([x, y, z]: Readonly<V3>, [ax, ay, az]: Readonly<V3>): V3 {
  let [c, s] = [Math.cos(ax), Math.sin(ax)];
  [y, z] = [y * c - z * s, y * s + z * c];
  [c, s] = [Math.cos(az), Math.sin(az)];
  [x, y] = [x * c - y * s, x * s + y * c];
  [c, s] = [Math.cos(ay), Math.sin(ay)];
  return [x * c + z * s, y, -x * s + z * c];
}

/**
 * Lights the skin. Where a limb grows out of the trunk a corner is lit as it is seen with the limb half way through
 * its reach as well as at rest: at rest an armpit and a groin are shut and nobody sees them, and when they open
 * they should be smooth.
 */
function lightMoved(s: OneSkin): void {
  const still = s.facing();
  const pose: Partial<Record<Rig, V3>> = {
    [RIG.armL]: [-0.35, 0, 1.15],
    [RIG.armR]: [-0.35, 0, -1.15],
    [RIG.legL]: [-0.9, 0, 0],
    [RIG.legR]: [-0.9, 0, 0],
  };
  const swing = (k: Knot): V3 | null => {
    const g = rigGroup(k.rig);
    const [a, share] = [pose[g], limbShare(k.rig)];
    return a ? [a[0] * share, a[1] * share, a[2] * share] : null;
  };
  const moved = s.facing((k) => {
    const [a, o] = [swing(k), RIG_PIVOTS[rigGroup(k.rig)]];
    if (!a) return k.p;
    const q = turned([k.p[0] - o[0], k.p[1] - o[1], k.p[2] - o[2]], a);
    return [q[0] + o[0], q[1] + o[1], q[2] + o[2]];
  });
  for (const [k, n] of still) {
    const a = swing(k);
    k.n = n;
    const share = limbShare(k.rig);
    if (!a || share >= 1) continue;
    const m = moved.get(k)!;
    // Back from where the limb had it: the same turns the other way round, about each axis in turn.
    const back = turned(turned(turned(m, [0, -a[1], 0]), [0, 0, -a[2]]), [-a[0], 0, 0]);
    // The more a corner is shut in at rest (it faces the other way then), the more it is lit as it opens.
    const agree = n[0] * back[0] + n[1] * back[1] + n[2] * back[2];
    // (Less and less as it becomes the limb's own, so that the light runs on down the limb without a corner in it.)
    const w = (0.5 + 0.5 * (1 - ease(-0.2, 0.7, agree))) * (1 - ease(0.65, 1, share));
    const sum: V3 = [mix(n[0], back[0], w), mix(n[1], back[1], w), mix(n[2], back[2], w)];
    const l = Math.hypot(...sum) || 1;
    k.n = [sum[0] / l, sum[1] / l, sum[2] / l];
  }
}

/** What a face of the trunk is painted by its height: the neck, the shirt (a waistcoat over it), the belt, the trousers. */
function trunkPaint(y: number, front: boolean, near: boolean, of: { legs: Channel; vest: Channel }): Channel {
  if (y > 0.2235) return skin;
  if (y < BELT_LOW) return of.legs;
  if (y < BELT_TOP) return fixed(BELT);
  // Near, the open collar and the waistcoat's edges are painted on (tailor.ts).
  if (near) return of.vest;
  if (y > 0.2203) return front ? shaded(skin, 0.97) : shaded(cloth, 0.92);
  if (front && y > HOLE.low) return cloth;
  return y < 0.172 ? shaded(of.vest, 0.94) : of.vest;
}

type At = (row: readonly (Knot | undefined)[], k: number) => Knot;

function arm(
  s: OneSkin,
  side: 1 | -1,
  near: boolean,
  thick: number,
  rows: readonly (Knot | undefined)[][],
  heights: readonly number[],
  at: At,
  paint: { cloth: Channel; sleeve: Channel },
): void {
  const limb = side > 0 ? RIG.armL : RIG.armR;
  const joint = jointRing(side > 0 ? JOINTS.elbowL : JOINTS.elbowR);
  const slots = Array.from({ length: near ? ARM_SLOTS : ARM_SLOTS / 2 }, (_, i) => (near ? i : 2 * i + 1));
  const row = (y: number): readonly (Knot | undefined)[] => rows[heights.indexOf(y)]!;
  let ring = slots.map((slot) =>
    slot === 0
      ? at(row(HOLE.mid), HOLE.from)
      : slot === 6
        ? at(row(HOLE.mid), HOLE.to)
        : slot < 6
          ? at(row(HOLE.top), slot + 3)
          : at(row(HOLE.low), 15 - slot),
  );
  const hole = ring.map((k) => mirror(k.p, side));
  const down = (next: Knot[], ch: Channel): void => {
    s.band(ring, next, ch);
    ring = next;
  };
  const shoulder = near ? 6 : 3;
  for (let i = 1; i <= shoulder; i++) {
    const t = i / shoulder;
    down(
      slots.map((slot, j) => {
        const p = shoulderPoint(slot, hole[j]!, t);
        // (A round of six sides is set out to its thickness as it becomes one.)
        const r = formAt(ARM_FORM, Math.min(p[1], ARM_FORM.rows[0]![0]));
        const k = 1 + (thick - 1) * t;
        return knot(
          mirror([r[5]! + (p[0] - r[5]!) * k, p[1], r[6]! + (p[2] - r[6]!) * k], side),
          limbValue(limb, shoulderShare(slot, t)),
        );
      }),
      paint.cloth,
    );
  }
  for (const y of near ? ARM_RINGS.near : ARM_RINGS.full) {
    // (From afar a wrist is as thin as a pixel: the full level's keeps a little more of the forearm.)
    const k = near ? 1 : thick * (1 + 0.1 * (1 - ease(FIGURE.wrist, 0.157, y)));
    down(
      slots.map((slot) => {
        const p = mirror(armPoint(slot, y, k), side);
        return knot(p, joint(p, limb));
      }),
      y >= SLEEVE_END
        ? { ...paint.cloth, shade: y === SLEEVE_END ? 0.95 : 1 }
        : y >= FIGURE.wrist
          ? paint.sleeve
          : skin,
    );
  }
  const forearm = side > 0 ? RIG.forearmL : RIG.forearmR;
  if (near) nearHand(s, ring, side, forearm);
  else farHand(s, ring, side, forearm, thick);
}

function leg(
  s: OneSkin,
  side: 1 | -1,
  near: boolean,
  thick: number,
  last: readonly (Knot | undefined)[],
  fork: { front: Knot; mid: Knot; back: Knot },
  at: At,
  paint: Channel,
): void {
  const limb = side > 0 ? RIG.legL : RIG.legR;
  const joint = jointRing(side > 0 ? JOINTS.kneeL : JOINTS.kneeR);
  const slots = Array.from({ length: near ? 12 : 6 }, (_, i) => (near ? i : 2 * i));
  let ring = slots.map((slot) =>
    slot < 9 ? at(last, slot + 2) : slot === 9 ? fork.back : slot === 10 ? fork.mid : fork.front,
  );
  const start = ring.map((k) => mirror(k.p, side));
  const down = (next: Knot[]): void => {
    s.band(ring, next, paint);
    ring = next;
  };
  const thigh = near ? 6 : 3;
  for (let i = 1; i <= thigh; i++) {
    const t = i / thigh;
    down(
      slots.map((slot, j) => {
        const from = start[j]!;
        const own = legPoint(slot, from[1], 1);
        const p = legPoint(slot, mix(from[1], THIGH_WHOLE, t), 1 + (thick - 1) * t);
        // It leaves the trunk where the trunk's last ring is, and is the leg's own round soon after.
        const k = (1 - t) * (1 - t);
        const q: V3 = [p[0] + (from[0] - own[0]) * k, p[1], p[2] + (from[2] - own[2]) * k];
        // (Beside the fork, which stays with the trunk, a thigh takes its turn up no faster than the fork's own corners do.)
        const most = slot < 9 ? LEG_LINE[slot + 2]![1] : 0;
        const share = slot > 0 && slot < 8 ? Math.min(1, most + t) : Math.max(most, t);
        return knot(mirror(q, side), limbValue(limb, share));
      }),
    );
  }
  for (const y of near ? LEG_RINGS.near : LEG_RINGS.full)
    down(
      slots.map((slot) => {
        const p = mirror(legPoint(slot, y, thick), side);
        return knot(p, joint(p, limb));
      }),
    );
  down(
    slots.map((slot) => {
      const p = legPoint(slot, LEG_HEM, thick);
      p[1] = hemHeight(slot);
      return knot(mirror(p, side), hemRig(slot, side));
    }),
  );
}

/** The hem's underside, closed in round the shoe: dark, and lit by itself, so the hem's edge is crisp. */
function hemLining(b: RigBuilder, side: 1 | -1, near: boolean, thick: number, legs: Channel): void {
  const s = new OneSkin();
  s.mirrored = side < 0;
  const shin = side > 0 ? RIG.shinL : RIG.shinR;
  const slots = Array.from({ length: near ? 12 : 6 }, (_, i) => (near ? i : 2 * i));
  const rim = slots.map((slot) => {
    const p = legPoint(slot, LEG_HEM, thick);
    p[1] = hemHeight(slot);
    return knot(mirror(p, side), hemRig(slot, side));
  });
  s.cap(rim, knot(mirror([LEG_FORM.rows[LEG_FORM.rows.length - 1]![5], LEG_HEM + 0.002, 0], side), shin), {
    ...legs,
    shade: (legs.shade ?? 1) * 0.45,
  });
  s.light();
  s.lay(b);
}

/**
 * A point of the left shoe at a ring of its form: narrow at the heel, broad at the ball, turned out a little. Its sole
 * is a heel's block behind and thinner before, with an arch between them.
 */
function shoePoint(r: readonly number[], slot: number, thick: number): V3 {
  const p = ringPoint(r, legAngle(slot), thick);
  const low = 1 - ease(0.0028, 0.0106, r[0]!);
  // (The corners at the sides are the arch's end and the front of the heel.)
  const arch = slot === 4 || slot === 10;
  const [x, z] = [p[0] - HIP_X, p[2] + low * (arch ? 0.0024 : slot === 5 || slot === 9 ? 0.0034 : 0)];
  const y = r[0]! > 0 ? r[0]! + low * HEEL.lift * (1 - ease(HEEL.to, HEEL.from, z)) : arch ? 0.0015 : 0;
  const t = Math.min(1, Math.max(0, (z - FIGURE.heelZ) / (FIGURE.ballZ - FIGURE.heelZ)));
  // (The inner side runs straighter than the outer.)
  const wide = 1 + (mix(0.8, 1.03, t) - 1) * (1 - ease(0.012, 0.019, r[0]!));
  const [c, s] = [Math.cos(TOE_OUT), Math.sin(TOE_OUT)];
  const zz = z - FIGURE.ankleZ;
  return [HIP_X + x * wide * c + zz * s, y, FIGURE.ankleZ + zz * c - x * wide * s];
}

function shoe(b: RigBuilder, side: 1 | -1, near: boolean, thick: number): void {
  const foot = side > 0 ? RIG.shoeL : RIG.shoeR;
  const slots = Array.from({ length: near ? 12 : 6 }, (_, i) => (near ? i : 2 * i));
  const rows = near ? SHOE_FORM.rows : SHOE_FORM.rows.filter((_, i) => ![2, 4, 7].includes(i));
  const s = new OneSkin();
  s.mirrored = side < 0;
  let ring: Knot[] | null = null;
  const lay = (skinOf: OneSkin): void => {
    skinOf.light();
    skinOf.lay(b);
  };
  for (const r of rows) {
    const next = slots.map((slot) =>
      knot(mirror(shoePoint(r, slot, thick), side), r[0] > 0.0185 ? ((foot - SHOE_COLLAR) as Rig) : foot),
    );
    if (ring) s.band(ring, next, fixed(r[0] < 0.0025 ? SOLE : SHOE));
    ring = next;
  }
  lay(s);
  // Its underside, flat.
  const under = new OneSkin();
  under.mirrored = side < 0;
  const rim = ring!.map((k) => knot(k.p, k.rig));
  under.cap(rim, knot(mirror([HIP_X + 0.0008, 0, 0.006], side), foot), fixed(SOLE));
  lay(under);
}

/** A small thing a tailor puts on, up close: a collar, buttons, a buckle. */
export function tailoring(b: RigBuilder): void {
  // The placket's buttons.
  for (const y of [0.2075, 0.196, 0.1845, 0.173]) {
    const c = trunkPoint(0, y);
    c[2] += 0.0003;
    b.grow(c);
    b.dome(c, [0, 0.05, 1], [1, 0, 0], 0.0012, 0.0012, 0.0007, 6, 2, (r) => fixed(r === 0 ? BONE : 0xd6c9ad));
  }
  b.grow(null);
  // The belt's buckle.
  const bk = onBody(0, (BELT_TOP + BELT_LOW) / 2, 0.0006);
  b.grow(bk);
  b.box(
    bk[0] - 0.003,
    bk[1] - 0.0022,
    bk[2] - 0.0006,
    bk[0] + 0.003,
    bk[1] + 0.0022,
    bk[2] + 0.0007,
    fixed(BRASS),
  );
  b.grow(null);
}

/** Hair that hangs below the ears, for the far figure's two heads. */
export function longHair(style: HairStyle): boolean {
  return style === 'bob' || style === 'braid';
}

/** The far figure's hair and legs when its second tint holds both (the game's), see `packFurPair`. */
const hairFar: Channel = { hex: 0xffffff, paint: PAINT.hairFar };

const legsFar: Channel = { hex: 0xffffff, paint: PAINT.legsFar, surface: SURFACE.cloth };

/**
 * The far figure: a person in under two hundred triangles, rigid limbs, a little stouter in the arm
 * and the leg than the close one so they hold at a few pixels. A head with hair over the top and
 * back, a body in its clothes' color, arms that end in hands, legs, shoes. With `pair` (the game's)
 * its second tint is its hair and its legs' cloth together; without (a still, an old caller) it is
 * the hair, and the legs are the shirt's cloth a good deal darker.
 */
export function buildSimple(b: RigBuilder, long: boolean, pair = false, child = false): void {
  const legs: Channel = pair ? legsFar : { ...cloth, shade: 0.5 };
  const hair: Channel = pair ? hairFar : hairTint;
  // One skin here too, in as few strokes as it can be: a trunk of six sides whose last ring is the two legs' first.
  const s = new OneSkin();
  const round = [30, 90, 150, 210, 270, 330];
  const ring = (y: number, rx: number, front: number, behind: number, drop: readonly number[] = []): Knot[] =>
    round.map((a, j) => {
      const [x, z] = [Math.sin(a * DEG), Math.cos(a * DEG)];
      return knot([x * rx, y - (drop[j] ?? 0), z * (z > 0 ? front : behind)], RIG.none);
    });
  const drop = [0.007, 0, 0.012, 0.012, 0, 0.007];
  const trunk = [
    ring(0.2275, 0.008, 0.0075, 0.01),
    ring(0.2172, 0.0268, 0.0155, 0.0165),
    ring(0.2005, 0.0276, 0.0205, 0.0172),
    ring(FIGURE.waist, 0.0232, 0.017, 0.013),
    ring(0.1405, 0.0276, 0.0168, 0.0196, drop),
  ];
  trunk
    .slice(1)
    .forEach((low, i) =>
      s.band(trunk[i]!, low, (j) => (i === 1 && (j < 2 || j === 3 || j === 4) ? null : i < 3 ? cloth : legs)),
    );
  const [top, pit, seat] = [trunk[1]!, trunk[2]!, trunk[4]!];
  const fork = knot([0, 0.1262, 0], RIG.none);
  s.tri(seat[5]!, fork, seat[0]!, legs);
  s.tri(seat[2]!, fork, seat[3]!, legs);
  for (const side of [1, -1] as const) {
    s.mirrored = side < 0;
    /** A corner of the trunk's ring by the left's count, and the right's in its place. */
    const at = (r: readonly Knot[], j: number): Knot => r[side > 0 ? j : 5 - j]!;
    const limb = (rows: readonly (readonly number[])[], rig: Rig): Knot[][] =>
      rows.map(([y, x, z, rx, rz]) =>
        [0, 90, 180, 270].map((a) =>
          knot([side * (x! + Math.sin(a * DEG) * rx!), y!, z! + Math.cos(a * DEG) * rz!], rig),
        ),
      );
    const arm = limb(
      [
        [0.204, armLine(0.204)[0], 0, 0.0076, 0.0088],
        [FIGURE.elbow - 0.003, armLine(0.169)[0], 0, 0.0072, 0.008],
        [FIGURE.wrist, FIGURE.wristX, 0.0009, 0.0054, 0.006],
        [0.108, FIGURE.palmX - 0.001, 0.002, 0.0046, 0.0062],
      ],
      side > 0 ? RIG.armL : RIG.armR,
    );
    s.zip([at(pit, 0), at(top, 0), at(top, 1), at(top, 2), at(pit, 2), at(pit, 1)], arm[0]!, cloth);
    // (Its forearm is a sleeve's when the skin tint is flagged for one, as the close body's is.)
    const forearm: Channel = pair ? { hex: 0xffffff, paint: PAINT.sleeve } : skin;
    arm.slice(1).forEach((low, i) => s.band(arm[i]!, low, [cloth, forearm, skin][i]!));
    const leg = limb(
      [
        [0.104, 0.0145, 0, 0.0126, 0.0142],
        [0.062, 0.0162, -0.0002, 0.0103, 0.0115],
        [LEG_HEM - 0.001, 0.0168, 0, 0.0088, 0.0096],
      ],
      side > 0 ? RIG.legL : RIG.legR,
    );
    [[at(seat, 0), at(seat, 1), at(seat, 2), fork], ...leg].forEach((low, i, all) => {
      if (i > 0) s.band(all[i - 1]!, low, legs);
    });
    // The shoe: a wedge from the ankle to the toe.
    const shoe = fixed(SHOE, side > 0 ? RIG.legL : RIG.legR);
    const x = HIP_X * 1.06;
    const sole = [
      [x + 0.0024, 0.0235],
      [x + 0.0082, 0.006],
      [x - 0.0006, -0.0128],
      [x - 0.0066, 0.006],
    ].map(([sx, z]) => knot([side * sx!, 0.001, z!], shoe.rig!));
    s.cap(sole, knot([side * HIP_X, 0.0225, -0.0015], shoe.rig!), shoe, true);
    s.mirrored = false;
  }
  s.light();
  s.lay(b);
  // The head: skin at the face, hair over the top and the back. A child's is bigger for its body,
  // about the neck, as `residentLook`'s headScale makes the close one.
  const kxz = child ? CHILD_HEAD * CHILD_HEAD_ROUND : 1;
  const ky = child ? CHILD_HEAD : 1;
  const [px, py, pz] = RIG_PIVOTS[RIG.head];
  const at = (c: V3): V3 => [px + (c[0] - px) * kxz, py + (c[1] - py) * ky, pz + (c[2] - pz) * kxz];
  const size = (r: V3): V3 => [r[0] * kxz, r[1] * ky, r[2] * kxz];
  b.ellipsoid(at([0, 0.2478, HEAD_CZ]), size([0.0158, 0.0212, 0.0186]), 6, 3, (_x, ny, nz) =>
    ny > 0.45 || nz < (long ? 0.35 : -0.05) ? onRig(hair, RIG.head) : onRig(skin, RIG.head),
  );
  if (long)
    b.ellipsoid(at([0, 0.2335, -0.0075]), size([0.0152, 0.013, 0.0128]), 5, 2, (_x, _y, nz) =>
      nz < 0.2 ? onRig(hair, RIG.head) : null,
    );
}

/**
 * A small soft dot for far folk: a head over cloth over legs, 16 triangles, never scaled up with
 * distance. The head's front face is skin and its other three are its hair, so from above (where the
 * player looks from) a dot's top is the color the close head's is; a bald head is drawn with its
 * skin for hair.
 */
export function buildDot(b: RigBuilder, pair = false): void {
  const hair: Channel = pair ? hairFar : hairTint;
  b.lathe({
    rows: [
      { y: 0.295, rx: 0, rz: 0 },
      { y: 0.218, rx: 0.038, rz: 0.038 },
      { y: 0.125, rx: 0.054, rz: 0.054 },
      { y: 0.0, rx: 0, rz: 0 },
    ],
    seg: 4,
    // One face square to the front.
    phase: -Math.PI / 4,
    face: (i, j) =>
      i === 0 ? (j === 0 ? skin : hair) : i === 1 ? cloth : pair ? legsFar : { ...cloth, shade: 0.5 },
  });
}
