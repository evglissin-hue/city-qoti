// What villagers wear over the body: skirts, aprons, coats, scarves, hats and what is slung on a back, each a mesh of
// its own in its own color, cut on the figure's forms (figureForm.ts).
import { type V3 } from '../geometry';
import { armMiddle } from '../figureShape';
import { FOLD, HEM, HEM_KIND, SKIRT_BAND, skirtRing } from '../hem';
import { palette } from '../palette';
import {
  type Channel,
  FIGURE,
  HAT_SEAT_AT,
  HEAD_CZ,
  type LatheRow,
  PALM_L,
  type Rig,
  RIG,
  HEM_Y as RIG_HEM_Y,
  RIG_PIVOTS,
  RigBuilder,
} from '../rig';
import { SURFACE } from '../surface';
import { ARM_FULL, armPoint, type ArmPose } from '../walk';
import {
  bodyNormal,
  BRASS,
  bump,
  cloth,
  cross,
  ease,
  fixed,
  form,
  formAt,
  type FormRow,
  formRows,
  HAND_R,
  INK,
  making,
  onBody,
  onRig,
  ringPoint,
  sculpt,
  shaded,
  skin,
  TORSO,
  TORSO_SEG,
} from './figureForm';
import { type ExtraKind, type HatKind, type ResidentDetail, type ResidentLook } from './residents';
import { type BufferGeometry, Matrix4 } from 'three';

// --- Clothes worn on top: each its own instanced mesh in its own color, over the body. ------------
// What wraps the trunk is cut on `TORSO` grown by the garment's own allowance, so nothing dips inside the body or what
// is worn under it: a skirt, and each a little further out a coat, an apron, a shawl. Most of it is sheets of cloth
// (`sheet`), whose columns lie where the folds do. What hangs below the hips is on the hem's group, and the rig lays that
// round the wearer's legs (hem.ts).

/** The trunk's ring at a height, `off` outside it all round: a row of a garment's form. */
function trunkRow(y: number, off: number, n?: number): FormRow {
  const r = formAt(TORSO, Math.min(TORSO.rows[0]![0], Math.max(FIGURE.fork, y)));
  return [y, r[1]! + off, r[2]! + off, r[3]! + off, n ?? r[4]!, r[5]!, r[6]!];
}

/**
 * A garment round the trunk: a lathe with the torso's slices laid on the form through `rows` (top
 * down), `face` by ring and by the face's angle from the front (-pi to pi), `more` a sculpt by place
 * (the folds of a skirt).
 */
function garment(
  b: RigBuilder,
  rows: FormRow[],
  face: (i: number, front: number) => Channel | null,
  more?: (p: V3, a: number) => V3,
  /** More slices round (an apron's front, cut finer for its folds); the far figure keeps six. */
  slices = TORSO_SEG,
): void {
  // The far figure's torso has six slices, a vertex at the front (asked for as twelve: it halves them).
  const far = b.segScale < 1;
  const seg = far ? 6 : slices;
  const f = form(rows);
  b.lathe({
    rows: formRows(f),
    seg: far ? 12 : slices,
    ...(far ? {} : { phase: -Math.PI / slices }),
    warp: sculpt(f, more),
    face: (i, j) => {
      const a = ((j + (far ? 0.5 : 0)) / seg) * Math.PI * 2;
      return face(i, a > Math.PI ? a - Math.PI * 2 : a);
    },
  });
}

/**
 * Says of every vertex of a garment what it is of (`HEM_KIND`, in the fraction of its rig group), and puts what hangs
 * below the hips on the hem's group: the rig lays that round the legs (hem.ts), each kind in its way, and what a garment
 * stands off the skirt's own ring there it keeps, so what is worn over what stays over it. The tailor asks too.
 */
const hung =
  (kind: keyof typeof HEM_KIND) =>
  (p: V3, rig: Rig): Rig => {
    const group = Math.floor(rig + 0.5);
    if (group !== RIG.none && group !== RIG.tail) return rig;
    return ((p[1] < RIG_HEM_Y ? RIG.tail : group) + HEM_KIND[kind] + (rig - group)) as Rig;
  };

/** The band some skirts have at the foot: its own mark in the rig value, for its color goes by the wearer. */
const banded = (ch: Channel): Channel => ({ ...ch, rig: SKIRT_BAND as Rig });

/** Where the light does not reach in a fold: what a hollow's color is times. */
const HOLLOW = 0x8a8098;

/**
 * A sheet of cloth round the body: columns at angles from the front (radians, rising) by rows at heights (top down),
 * each point where `at` lays it. Smooth, its normals the surface's own; `dim` says how deep in a fold a point lies (0
 * to 1), which darkens it there. `inside` turns it over (a lining).
 */
interface Sheet {
  rows: readonly number[];
  cols: readonly number[];
  at: (a: number, y: number) => V3;
  face: (i: number, j: number) => Channel | null;
  dim?: (a: number, y: number) => number;
  inside?: boolean;
  /** Where the cloth ends (its lowest row turns in under it): its light is the fall's down to there. */
  foot?: number;
  /** How far apart down it two places are for its slope, when its rows are not heights. */
  step?: number;
  /** How much of the body's own light it takes at a place (1 where it lies so close that its edges must not show). */
  flush?: (y: number) => number;
}

function sheet(b: RigBuilder, s: Sheet): void {
  const normals = new Map<V3, V3>();
  const dims = new Map<V3, number>();
  const grid = s.rows.map((y) =>
    s.cols.map((a) => {
      const p = s.at(a, y);
      const e = 0.01;
      const h = s.step ?? 0.0004;
      const [u0, u1] = [s.at(a - e, y), s.at(a + e, y)];
      const [v0, v1] = [
        s.at(a, s.foot !== undefined && y >= s.foot ? Math.max(s.foot, y - h) : y - h),
        s.at(a, y + h),
      ];
      const n = cross(
        [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]],
        [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]],
      );
      const out = n[0] * Math.sin(a) + n[2] * Math.cos(a) >= 0 !== !!s.inside ? 1 : -1;
      const l = out * (Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1);
      const own = s.flush?.(y) ?? 0;
      const m = own > 0 ? bodyNormal(p) : ([0, 0, 0] as V3);
      const q = n.map((v, k) => (v / l) * (1 - own) + m[k]! * own);
      const d = Math.sqrt(q[0]! * q[0]! + q[1]! * q[1]! + q[2]! * q[2]!) || 1;
      normals.set(p, [q[0]! / d, q[1]! / d, q[2]! / d]);
      if (s.dim) dims.set(p, s.dim(a, y));
      return p;
    }),
  );
  b.shadeAs((p) => normals.get(p) ?? null);
  b.washAt = (p) => dims.get(p) ?? 0;
  for (let i = 0; i < s.rows.length - 1; i++)
    for (let j = 0; j < s.cols.length - 1; j++) {
      const ch = s.face(i, j);
      if (!ch) continue;
      const [p, q, r, t] = [grid[i]![j]!, grid[i]![j + 1]!, grid[i + 1]![j + 1]!, grid[i + 1]![j]!];
      const mid = (s.cols[j]! + s.cols[j + 1]!) / 2;
      const out = s.inside ? -1 : 1;
      b.quad(p, q, r, t, s.dim ? { ...ch, over: HOLLOW } : ch, [Math.sin(mid) * out, 0, Math.cos(mid) * out]);
    }
  b.washAt = null;
  b.shadeAs(null);
}

/**
 * Folds in hanging cloth. They are uneven: `n` of them round, their phase running faster and slower as it goes, each
 * beginning at a height of its own and deepening to the hem, a broad round crest and a narrow hollow. The columns of a
 * sheet lie on them (a crest, its two flanks, its hollow), so however few there are the folds are whole; and the near
 * level paints them where they are (tailor.ts, by the same numbers: `FOLD` in hem.ts).
 */
const foldPhase = (a: number): number =>
  a + FOLD.two * Math.sin(2 * a + FOLD.twoAt) + FOLD.three * Math.sin(3 * a + FOLD.threeAt);

/** The angle at which the folds' phase is `v` (it only ever rises). */
function foldAngle(v: number): number {
  let lo = v - 0.6;
  let hi = v + 0.6;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (foldPhase(mid) < v) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The columns of a sheet right round, `per` to a fold (4 near: crest, flank, hollow, flank; 2: crest and hollow). */
const foldCols = (per: number, n: number = FOLD.n): number[] =>
  Array.from({ length: n * per + 1 }, (_, k) => foldAngle((k / (n * per)) * Math.PI * 2 - Math.PI));

/** How far out of its ring the cloth stands at an angle, -1 in a hollow to 1 on a crest, and how much it folds there. */
function foldAt(a: number, u: number): [number, number] {
  const v = foldPhase(a) * FOLD.n;
  const c = Math.cos(v);
  const k = (Math.round(v / (Math.PI * 2)) + FOLD.n) % FOLD.n;
  // Each begins somewhere else: some at the hips, some only from the knee.
  const from = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(k * 2.4 + 0.7));
  return [c + 0.22 * (1 - c * c), ease(from, from + 0.62, u) * (0.82 + 0.3 * ease(1.2, 2.4, Math.abs(a)))];
}

/** How far down its fall a height is: 0 at the hips, 1 at the hem. */
const fallen = (y: number): number => (FIGURE.hipY + 0.012 - y) / (FIGURE.hipY + 0.012 - HEM.foot);

/** A skirt's waistband on the waist, close; below it the skirt rounds the hips and falls (`skirtRing`). */
const SKIRT_FORM = form([
  [0.1688, 0.0241, 0.0172, 0.0128, 2.2, 0, 0],
  [0.1602, 0.0245, 0.017, 0.0134, 2.2, 0, 0],
  [0.1535, 0.0268, 0.0171, 0.0162, 2.1, 0, 0],
  ...[0.146, 0.138, 0.124, 0.106, 0.086, 0.062, HEM.foot].map((y): FormRow => [y, ...skirtRing(y), 2, 0, 0]),
]);

/**
 * A ring `off` outside the skirt at a height. What hangs over a skirt (an apron, a coat's skirts) is
 * made of these at the skirt's own heights, so it is a shell on the skirt and nothing comes through.
 */
function overSkirt(y: number, off: number): FormRow {
  const r = formAt(SKIRT_FORM, y);
  return [y, r[1]! + off, r[2]! + off, r[3]! + off, r[4]!, 0, 0];
}

/** A point on the chest (or the back) at x and a height, `lift` outside the trunk. */
function onChest(x: number, y: number, lift: number, back = false): V3 {
  const r = formAt(TORSO, y);
  const rx = r[1]! + lift;
  const rz = (back ? r[3]! : r[2]!) + lift;
  const u = Math.min(0.98, Math.abs(x - r[5]!) / rx);
  return [x, y, r[6]! + (back ? -1 : 1) * rz * (1 - u ** r[4]!) ** (1 / r[4]!)];
}

/**
 * A point on the shoulder's slope over x and z, `lift` outside the trunk: the height at which the
 * trunk's ring (grown by `lift`) passes through there, so it meets `onChest` at a strap's ends.
 */
export function onShoulder(x: number, z: number, lift: number): V3 {
  let lo: number = FIGURE.chest;
  let hi = TORSO.rows[2]![0];
  for (let i = 0; i < 24; i++) {
    const y = (lo + hi) / 2;
    const r = formAt(TORSO, y);
    const n = r[4]!;
    const v = Math.abs(x / (r[1]! + lift)) ** n + Math.abs(z / ((z >= 0 ? r[2]! : r[3]!) + lift)) ** n;
    if (v < 1) lo = y;
    else hi = y;
  }
  return [x, (lo + hi) / 2, z];
}

/** Points along a band lying on the chest or the back from (x0, y0) to (x1, y1): a strap's run. */
export function sash(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  lift: number,
  back = false,
  n = 6,
): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return onChest(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, lift, back);
  });
}

/** A panel laid on the chest, `half` radians either side of the front, between two heights: a bib. */
function panel(
  b: RigBuilder,
  y0: number,
  y1: number,
  half: number,
  lift: number,
  ch: Channel,
  rows = 3,
): void {
  b.shadeAs(bodyNormal);
  const cols = b.fine > 1 ? 3 : 1;
  for (let i = 0; i < rows; i++) {
    const ya = y0 + ((y1 - y0) * i) / rows;
    const yb = y0 + ((y1 - y0) * (i + 1)) / rows;
    for (const s of [1, -1])
      for (let c = 0; c < cols; c++) {
        const a0 = (s * half * c) / cols;
        const a1 = (s * half * (c + 1)) / cols;
        b.quad(onBody(a0, ya, lift), onBody(a1, ya, lift), onBody(a1, yb, lift), onBody(a0, yb, lift), ch, [
          s * 0.3,
          0,
          1,
        ]);
      }
  }
  b.shadeAs(null);
}

/** A ribbon lying on the chest or the back, down through `pts` (x, y), `w` wide: a scarf's end, a strap. */
function ribbon(
  b: RigBuilder,
  pts: [number, number][],
  w: number,
  lift: number,
  ch: (i: number) => Channel,
  back = false,
): void {
  const at = (k: number, s: number): V3 => onChest(pts[k]![0] + (s * w) / 2, pts[k]![1], lift, back);
  for (let i = 0; i < pts.length - 1; i++)
    b.quad(at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1), ch(i), [0, 0.1, back ? -1 : 1]);
}

/** The neck's foot, where a collar, a kerchief and a scarf's roll lie (`TORSO`'s third ring). */
const NECK_FOOT = TORSO.rows[2]![0];

/** An apron's foot, and how far round it goes. */
const APRON_HEM = 0.071;

/**
 * An apron: a bib on the chest, and from the waist a front that hangs over the thighs or the skirt in a few soft folds,
 * its corners rounded; ties round the waist in a bow behind with two ends, and straps from the bib up to the neck.
 */
function apron(b: RigBuilder): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const edge = shaded(cloth, 0.86);
  const top = 0.2045;
  // The bib lies over a coat's waist when a baker wraps up for winter.
  b.rigAt = hung('apron');
  // (Its sides come in to the blouse, so there is no air behind it from the side.)
  const bib = 0.0048;
  if (far) panel(b, top, 0.1698, 0.52, 0.0036, cloth, 2);
  else
    laid(
      b,
      near ? [top, 0.1965, 0.1885, 0.179, 0.1698] : [top, 0.188, 0.1698],
      near ? [0, 0.07, 0.24, 0.5, 0.76, 0.93, 1] : [0, 0.12, 0.5, 0.88, 1],
      (t) => [(2 * t - 1) * 0.54, t === 0 || t === 1 ? 0.0012 : bib],
      () => cloth,
    );
  const waist = 0.1704;
  // (Its last row on the trunk is over the crease of a sitter's skirt, and the first that is laid with it at once below.)
  const rows = near
    ? [waist, 0.1662, 0.1605, 0.1538, 0.149, 0.139, 0.126, 0.112, 0.099, 0.086, APRON_HEM + 0.0035, APRON_HEM]
    : far
      ? [waist, 0.158, 0.126, APRON_HEM]
      : [waist, 0.1662, 0.1535, 0.13, 0.108, 0.086, APRON_HEM];
  const cols = near ? 12 : far ? 4 : 6;
  // How far it stands off whatever is under it: over a coat's skirts, who wears both.
  const off = (y: number): number => 0.0026 + 0.003 * ease(0.168, 0.12, y);
  sheet(b, {
    rows,
    cols: Array.from({ length: cols + 1 }, (_, k) => -1 + (2 * k) / cols),
    at: (t, y) => {
      const u = ease(0.16, APRON_HEM, y);
      const a = t * (0.94 + 0.2 * u);
      // Three folds, the middle one the shallowest.
      const fold = far ? 0 : 0.0017 * u * (0.5 + 0.5 * Math.cos(7.4 * a + 0.5)) * (0.55 + 0.45 * Math.abs(t));
      const over = y > 0.1688 ? trunkRow(y, 0.0046) : overSkirt(y, off(y) + (far ? 0.0016 : 0));
      const p = ringPoint(over, a, 1, fold);
      // Round at the corners.
      const c = Math.max(0, (Math.abs(t) - 0.62) / 0.38);
      p[1] = y + 0.016 * c * c * c * ease(0.1, APRON_HEM, y);
      return p;
    },
    foot: APRON_HEM,
    face: (i) =>
      i === rows.length - 2 && !far ? (near ? edge : shaded(cloth, 0.95)) : i === 0 && !far ? edge : cloth,
    ...(far
      ? {}
      : {
          dim: (t: number, y: number) =>
            0.4 * ease(0.16, APRON_HEM, y) * Math.max(0, -Math.cos(7.4 * t * 1.1 + 0.5)),
        }),
  });
  // The ties round the waist, over the skirt's band.
  const tie = (a: number, y: number, lift: number): V3 => {
    const p = ringPoint(y > 0.1688 ? trunkRow(y, 0.0036) : overSkirt(y, 0.0021), a, 1, lift);
    p[1] = y;
    return p;
  };
  sheet(b, {
    rows: [0.1704, 0.1662],
    cols: Array.from(
      { length: (near ? 12 : far ? 4 : 6) + 1 },
      (_, k) => 0.9 + ((Math.PI * 2 - 1.8) * k) / (near ? 12 : far ? 4 : 6),
    ),
    at: (a, y) => tie(a, y, 0),
    face: () => edge,
  });
  if (far) return void (b.rigAt = null);
  // The bow: two loops lying flat on the small of the back, a knot, and two ends hanging down the skirt.
  const loop = (side: number, k: number, t: number): V3 => {
    // Round the loop: out along its top, back along its foot.
    const x = side * (0.0012 + 0.0118 * Math.sin(Math.PI * t) ** 0.8);
    const y = 0.1683 + (0.0034 * Math.cos(Math.PI * t) + 0.0012 * Math.sin(Math.PI * t)) * k;
    const p = tie(Math.PI, y, 0.0009 + 0.0014 * Math.sin(Math.PI * t) * k);
    return [x, y - 0.0016 * Math.sin(Math.PI * t), p[2] + Math.abs(x) * 0.16];
  };
  const steps = near ? 6 : 2;
  for (const side of [1, -1]) {
    for (let i = 0; i < steps; i++) {
      const [t0, t1] = [i / steps, (i + 1) / steps];
      b.quad(
        loop(side, 1, t0),
        loop(side, 1, t1),
        loop(side, 0.32, t1),
        loop(side, 0.32, t0),
        edge,
        [0, 0.1, -1],
      );
    }
    ribbon(
      b,
      near
        ? [
            [side * 0.0014, 0.1665],
            [side * 0.0032, 0.162],
            [side * 0.0048, 0.157],
            [side * 0.0056, 0.1516],
          ]
        : [
            [side * 0.0014, 0.1665],
            [side * 0.0054, 0.1516],
          ],
      0.0031,
      0.0034,
      () => edge,
      true,
    );
  }
  b.nub([0, 0.1682, tie(Math.PI, 0.1682, 0.0012)[2]], [0.0019, 0.0022, 0.0015], shaded(cloth, 0.78));
  // The loop round the neck: a strap lying up the chest from each corner of the bib, to where it
  // goes under the neckerchief or the scarf (everyone wears one; nothing pokes through it).
  const corner = onBody(0.5, top, bib)[0];
  for (const side of [1, -1])
    ribbon(
      b,
      [
        [side * 0.0124, 0.2182],
        [side * 0.0134, 0.215],
        [side * 0.0148, 0.211],
        [side * 0.0163, 0.2075],
        [side * (corner - 0.0018), top],
      ],
      0.0032,
      0.0017,
      () => edge,
    );
  b.rigAt = null;
}

/** The angle from the front of a column that runs right round (0 to two turns of pi). */
const about = (a: number): number => (a > Math.PI ? Math.PI * 2 - a : a);

/** What goes round a neck: its top, where its edge lies on the shoulders, how fat it is and how it is wound. */
interface Wound {
  top: number;
  foot: (a: number) => number;
  /** How far it stands out from the neck where it is fattest, and how far up from its foot that is (0 to 1). */
  fat: number;
  belly: number;
  /** Turns seen one over the other (0 a cloth folded once), and how deep the hollows between them are. */
  turns: number;
  deep: number;
  /** How far off the shoulders its lower part lies, if it follows them (a thick wrap only rests on them). */
  lies?: number;
}

/**
 * Cloth round the neck, in one piece from where it leaves the skin to its edge on the shoulders: it stands out soft and
 * round, its turns run aslant as cloth is wound, and below them it lies on the body.
 */
function wound(b: RigBuilder, w: Wound, face: (a: number, v: number) => Channel): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const n = near ? 18 : far ? 6 : 10;
  const neck = formAt(TORSO, 0.2225);
  const wave = (a: number, v: number): number =>
    Math.cos(Math.PI * 2 * w.turns * v + 1.7 * Math.sin(a + 0.5) + 0.8 * Math.sin(2 * a));
  const at = (a: number, v: number): V3 => {
    const low = w.foot(a);
    const y = low + (w.top - 0.0016 * Math.cos(a) - low) * v;
    // (The shoulders are nearly flat up here: what is to lie over them has to clear them upward too.)
    const lie = w.lies !== undefined ? formAt(TORSO, y - w.lies) : null;
    // (Round under its belly and in to the shoulders: with a flat edge there it was a stack of plates.)
    const up = (v - w.belly) / (1 - w.belly);
    const round = v < w.belly ? 0.07 + 0.43 * Math.max(0, v / w.belly) ** 0.7 : 0.5 + 0.47 * up;
    const swell = w.fat * Math.sin(Math.PI * round) ** 0.8;
    const turn = w.turns > 0 && !far ? w.deep * wave(a, v) * ease(0, 0.12, v) : 0;
    const r = [y, 0, 0, 0, 2.1, 0, 0];
    for (const k of [1, 2, 3] as const) {
      const x1 = neck[k]! + 0.0008 + swell + turn;
      const x0 = lie ? lie[k]! + w.lies! : 0;
      r[k] = lie ? (x0 + x1 + Math.sqrt((x0 - x1) ** 2 + 0.0000012)) / 2 : x1;
    }
    const p = ringPoint(r, a);
    p[1] = y;
    return p;
  };
  const rows = near
    ? w.turns > 0
      ? [1, 0.88, 0.74, 0.6, 0.45, 0.3, 0.17, 0.07, 0]
      : [1, 0.86, 0.68, 0.46, 0.22, 0]
    : far
      ? [1, 0.4, 0]
      : [1, 0.72, 0.36, 0];
  sheet(b, {
    rows,
    cols: Array.from({ length: n + 1 }, (_, k) => (k / n) * Math.PI * 2),
    at,
    step: 0.03,
    face: (i, j) => face(((j + 0.5) / n) * Math.PI * 2, (rows[i]! + rows[i + 1]!) / 2),
    ...(far
      ? {}
      : {
          dim: (a: number, v: number) =>
            w.turns > 0 ? 0.55 * Math.max(0, -wave(a, v)) * ease(0, 0.15, v) : 0.5 * ease(0.8, 1, v),
        }),
  });
}

/**
 * The folk's neckerchief: folded round the neck, its point down the back, knotted at the throat with two short ends (the
 * folk's color reads there from afar).
 */
function kerchief(b: RigBuilder): void {
  const near = b.fine > 1;
  b.rigAt = hung('other');
  wound(
    b,
    {
      top: 0.2262,
      // A point down the back, short on the shoulders, and in under the knot before.
      foot: (a) =>
        0.2219 -
        0.0175 * Math.max(0, 1 - (Math.PI - about(a)) / 0.95) ** 1.05 -
        0.0038 * bump(about(a) / 0.62),
      fat: 0.0036,
      belly: 0.42,
      turns: 0,
      deep: 0,
      lies: 0.0014,
    },
    (_a, v) => (v > 0.85 ? shaded(cloth, 0.84) : cloth),
  );
  // The knot at the throat, and the ends of it, one over the other.
  const y0 = 0.2176;
  for (const [side, x, len, lift] of [
    [1, 0.0056, 0.0122, 0.0028],
    [-1, -0.0038, 0.0142, 0.0034],
  ] as const) {
    const at = (t: number, k: number): V3 => {
      const w = 0.0012 + 0.0032 * Math.sin(Math.PI * Math.min(1, t * 0.62 + 0.06));
      return onChest(
        0.0006 + (x - 0.0006) * t + k * w,
        y0 - len * t - 0.0009 * k * side * t,
        lift - 0.0007 * t,
      );
    };
    const n = near ? 4 : 1;
    b.shadeAs(bodyNormal);
    for (let i = 0; i < n; i++)
      b.quad(
        at(i / n, -1),
        at(i / n, 1),
        at((i + 1) / n, 1),
        at((i + 1) / n, -1),
        shaded(cloth, side > 0 ? 0.9 : 1),
        [0, 0.1, 1],
      );
    b.shadeAs(null);
  }
  b.nub(onChest(0.0006, y0 + 0.0004, 0.0033), [0.0028, 0.0023, 0.0017], shaded(cloth, 0.92));
  b.rigAt = null;
}

/** The wrap of a winter scarf: wound twice about the neck, up to the chin and down on the shoulders. */
function scarfRoll(b: RigBuilder): void {
  wound(
    b,
    {
      top: 0.2292,
      foot: (a) => 0.2211 - 0.0026 * bump(about(a) / 0.9),
      fat: 0.0092,
      belly: 0.3,
      turns: 1.7,
      deep: 0.0013,
    },
    (_a, v) => (v > 0.9 ? shaded(cloth, 0.8) : cloth),
  );
}

/**
 * A scarf's end, hanging from under the wrap down the chest (or the back): `x0` to `x1` across as it goes down to
 * `foot`, a little waved, striped near its end or not, and fringed. It is on the hem's group, which swings it.
 */
function scarfEnd(
  b: RigBuilder,
  o: { x0: number; x1: number; foot: number; wide: number; lift: number; back?: boolean; stripe?: Channel },
): void {
  const near = b.fine > 1;
  const end = onRig(cloth, RIG.tail);
  const top = NECK_FOOT - 0.0008;
  const n = near ? 8 : 3;
  const at = (t: number, k: number, lift = o.lift): V3 => {
    const x = o.x0 + (o.x1 - o.x0) * ease(0, 0.7, t);
    const w = (o.wide / 2) * (0.82 + 0.18 * ease(0, 0.3, t));
    const wave = near ? 0.0007 * Math.sin(t * 9 + k) : 0;
    return onChest(x + k * w, top + (o.foot - top) * t, lift + wave + (k === 0 ? 0.0006 : 0), o.back);
  };
  const out: V3 = [0, 0.1, o.back ? -1 : 1];
  b.shadeAs(bodyNormal);
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const ch = o.stripe && (i === n - 1 || i === n - 3) ? o.stripe : shaded(end, i === n - 1 ? 0.94 : 1);
    for (const k of [-1, 0])
      b.quad(at(t0, k), at(t0, k + 1), at(t1, k + 1), at(t1, k), k < 0 ? ch : shaded(ch, 0.95), out);
    // It is thick, from either edge in to what it lies on: high enough to go over an apron's bib, it stood in the air
    // before a chest that has none.
    if (near)
      for (const k of [-1, 1])
        b.quad(at(t0, k), at(t1, k), at(t1, k, 0.0008), at(t0, k, 0.0008), shaded(ch, 0.72), [k, 0, 0]);
  }
  if (b.segScale >= 1) {
    const m = near ? 5 : 3;
    for (let j = 0; j < m; j++) {
      const [k0, k1] = [-1 + (2 * j) / m, -1 + (2 * (j + 1)) / m];
      const [p, q] = [at(1, k0), at(1, k1)];
      b.tri(p, q, [(p[0] + q[0]) / 2, p[1] - 0.0042, (p[2] + q[2]) / 2], shaded(end, 0.8), out);
    }
  }
  b.shadeAs(null);
}

/** A scarf: wound round the neck, one end down the chest (it stirs, and swings on a walk). */
function scarf(b: RigBuilder): void {
  b.rigAt = hung('other');
  scarfRoll(b);
  scarfEnd(b, { x0: 0.006, x1: 0.0096, foot: 0.1915, wide: 0.0088, lift: 0.0056 });
  b.rigAt = null;
}

/** A long knitted scarf: wound at the neck, one long end in front and one thrown over the shoulder, striped at the ends. */
function longScarf(b: RigBuilder): void {
  b.rigAt = hung('other');
  scarfRoll(b);
  const stripe: Channel = { ...fixed(0xf1ead8, RIG.tail), surface: SURFACE.cloth };
  scarfEnd(b, { x0: 0.006, x1: 0.0102, foot: 0.166, wide: 0.0092, lift: 0.0056, stripe });
  scarfEnd(b, { x0: -0.0075, x1: -0.0108, foot: 0.1645, wide: 0.0092, lift: 0.004, back: true, stripe });
  b.rigAt = null;
}

/**
 * The shoulders' allowance: a mantle's rings from the neck's foot over the slope and the arms' caps
 * (the caps stand out to 0.039 from the middle), so a shawl or a cloak falls from them.
 */
const MANTLE: FormRow[] = [
  // (Outside a neckerchief's turn, which comes up out of it.)
  [NECK_FOOT + 0.0014, 0.0142, 0.0122, 0.0153, 2, 0, 0],
  [NECK_FOOT - 0.0004, 0.019, 0.0138, 0.0164, 2.1, 0, 0],
  [0.2186, 0.0262, 0.0158, 0.0174, 2.2, 0, 0],
  [0.2168, 0.0338, 0.0176, 0.0172, 2.3, 0, 0],
  [0.2132, 0.0405, 0.0204, 0.019, 2.3, 0, 0],
  [0.207, 0.0428, 0.0226, 0.02, 2.2, 0, 0],
];

/** What falls from the shoulders below the mantle. */
const FALL = form([
  ...MANTLE,
  [0.197, 0.0432, 0.0238, 0.0208, 2.15, 0, 0],
  [0.186, 0.0434, 0.0244, 0.0214, 2.1, 0, 0],
  [0.172, 0.0434, 0.0248, 0.0222, 2.1, 0, 0],
]);

/**
 * A knitted shawl: over the shoulders, its two ends crossed on the breast and pinned, its point down the back, soft
 * folds running from the shoulder to the pin and a fringe all along its edge.
 */
function shawl(b: RigBuilder): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const n = near ? 24 : far ? 8 : 12;
  b.rigAt = hung('other');
  const top = NECK_FOOT + 0.0012;
  // Where its edge is: a point behind, short over the arms, and down to the pin before.
  const foot = (a: number): number =>
    0.191 -
    0.0245 * bump((Math.PI - about(a)) / 0.52) -
    0.0065 * bump((Math.PI - about(a)) / 1.1) -
    0.0085 * bump(about(a) / 0.62);
  const at = (a: number, v: number): V3 => {
    const y = foot(a) + (top - foot(a)) * v;
    const u = 1 - v;
    const fold = far
      ? 0
      : 0.0011 *
        Math.sin(u * 9 + 2.4 * Math.cos(a)) *
        ease(0.15, 0.5, u) *
        ease(0, 0.12, v) *
        ease(0.3, 0.9, Math.abs(Math.sin(a)));
    const r = formAt(FALL, y);
    // It comes in to the body before and behind, below the shoulders.
    const lay = ease(0.2, 0.185, y) * (1 - ease(0.35, 0.8, Math.abs(Math.sin(a))));
    const p = ringPoint(r, a, 1, fold);
    if (lay > 0) {
      const q = onBody(a, y, 0.0034);
      for (const k of [0, 2] as const) p[k] += (q[k] - p[k]) * lay;
    }
    p[1] = y;
    return p;
  };
  const rows = near
    ? [1, 0.9, 0.78, 0.64, 0.48, 0.3, 0.1, 0]
    : far
      ? [1, 0.72, 0.4, 0]
      : [1, 0.8, 0.56, 0.26, 0];
  sheet(b, {
    rows,
    cols: Array.from({ length: n + 1 }, (_, k) => (k / n) * Math.PI * 2),
    at,
    step: 0.03,
    face: (i) => shaded(cloth, i === rows.length - 2 ? 0.82 : i === 0 ? 0.92 : 1),
    dim: (a, v) =>
      far ? 0 : 0.35 * ease(0.2, 0.6, 1 - v) * Math.max(0, -Math.sin((1 - v) * 9 + 2.4 * Math.cos(a))),
  });
  if (near) {
    // The fringe: strands in twos from the edge, longer at the point. (Each has a corner of the shawl's own mesh, so an
    // arm that goes up and draws the shawl out of shape takes them all along.)
    const m = 2 * n;
    for (let k = 0; k < m; k++) {
      const a = ((k + 0.5) / m) * Math.PI * 2;
      const [p, q] = [at((k / m) * Math.PI * 2, 0), at(((k + 1) / m) * Math.PI * 2, 0)];
      const long = 0.0042 + 0.0022 * bump((Math.PI - about(a)) / 0.5);
      const t: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - long, (p[2] + q[2]) / 2];
      b.tri(p, q, t, shaded(cloth, k % 2 ? 0.86 : 0.76), [Math.sin(a), 0, Math.cos(a)]);
    }
  }
  b.nub(onChest(0, 0.1868, 0.0044), [0.0024, 0.0024, 0.0014], fixed(palette.mustard));
  b.rigAt = null;
}

/** The cloak's foot, and from which angle round it goes on down. */
const CLOAK_HEM = 0.066;
const CLOAK_OPEN = 1.32;

/**
 * The raiders' storybook cloak: a mantle over the shoulders and a cape behind them to the knee, in deep folds, clear of
 * the arms and open before. Its fall is laid behind the legs by the rig (hem.ts).
 */
function cloak(b: RigBuilder): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const rows: FormRow[] = [
    ...MANTLE,
    [0.19, 0.0434, 0.0238, 0.0214, 2.15, 0, -0.0006],
    [0.15, 0.044, 0.0262, 0.028, 2.1, 0, -0.0012],
    [0.11, 0.0446, 0.0288, 0.0344, 2, 0, -0.0014],
    [CLOAK_HEM, 0.0466, 0.03, 0.0396, 2, 0, -0.0014],
  ];
  const f = form(rows);
  const at =
    (lift: number) =>
    (a: number, y: number): V3 => {
      const u = ease(0.205, CLOAK_HEM, y);
      const fold = far
        ? 0
        : 0.0032 *
          u *
          Math.cos(9 * (a - Math.PI) + 0.6 * Math.sin(2 * a)) *
          ease(CLOAK_OPEN - 0.2, 1.9, about(a));
      // (The fall begins a little way up under the mantle's edge.)
      const p = ringPoint(formAt(f, y), a, 1, lift + fold);
      p[1] = y;
      return p;
    };
  const n = near ? 24 : far ? 8 : 12;
  b.rigAt = hung('cloak');
  // The mantle, right round.
  sheet(b, {
    rows: near
      ? [MANTLE[0]![0], 0.2198, 0.2172, 0.213, 0.206, 0.199]
      : far
        ? [0.2205, 0.213, 0.199]
        : [MANTLE[0]![0], 0.218, 0.2125, 0.199],
    cols: Array.from({ length: n + 1 }, (_, k) => (k / n) * Math.PI * 2),
    at: at(0),
    face: () => cloth,
  });
  // The fall behind, and its lining, seen from before past the arms.
  const m = near ? 20 : far ? 4 : 8;
  const cols = Array.from({ length: m + 1 }, (_, k) => CLOAK_OPEN + ((Math.PI * 2 - 2 * CLOAK_OPEN) * k) / m);
  const down = near
    ? [0.2035, 0.184, 0.165, 0.1482, 0.13, 0.11, 0.088, CLOAK_HEM]
    : far
      ? [0.2035, 0.14, CLOAK_HEM]
      : [0.2035, 0.174, 0.1482, 0.11, CLOAK_HEM];
  sheet(b, {
    rows: down,
    cols,
    at: (a, y) => at(-0.0009 * ease(0.193, 0.2, y))(a, y),
    foot: CLOAK_HEM,
    face: (i) => (i === down.length - 2 && near ? shaded(cloth, 0.94) : cloth),
    ...(far
      ? {}
      : {
          dim: (a: number, y: number) =>
            0.55 *
            ease(0.2, CLOAK_HEM, y) *
            Math.max(0, 0.1 - Math.cos(9 * (a - Math.PI) + 0.6 * Math.sin(2 * a))),
        }),
  });
  if (!far)
    sheet(b, {
      rows: near ? [0.199, 0.17, 0.1482, 0.115, CLOAK_HEM] : [0.199, 0.1482, CLOAK_HEM],
      cols: cols.filter((_, k) => k % 2 === 0),
      at: at(-0.0016),
      face: () => shaded(cloth, 0.5),
      inside: true,
    });
  b.rigAt = null;
  b.nub(onChest(0, 0.2165, 0.004), [0.0026, 0.0026, 0.0016], fixed(BRASS));
}

/**
 * A hood, as a hood is cut: two sides sewn together over the crown and down the back, where the seam stands up a little, an
 * edge turned in round the face, and the fullness of it falling in folds from the crown to the neck. It has room for a
 * knot of hair.
 */
function hood(b: RigBuilder): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  // From the brow down to the throat: the edge by the face, the middle of a side, and the seam (over, behind, and down).
  const EDGE: V3[] = [
    [0, 0.2705, 0.0148],
    [0.0104, 0.268, 0.0148],
    [0.0161, 0.2606, 0.013],
    [0.0185, 0.2512, 0.01],
    [0.0182, 0.242, 0.0082],
    [0.016, 0.234, 0.0078],
    [0.0134, 0.227, 0.0086],
    [0.0116, 0.2178, 0.0098],
  ];
  const SIDE: V3[] = [
    [0, 0.2705, 0.0148],
    [0.0088, 0.274, 0.005],
    [0.0169, 0.2674, -0.0034],
    [0.0199, 0.2586, -0.0078],
    [0.0205, 0.249, -0.0096],
    [0.0197, 0.2395, -0.0088],
    [0.0187, 0.23, -0.0076],
    [0.02, 0.2172, -0.005],
  ];
  const SEAM: V3[] = [
    [0, 0.2705, 0.0148],
    [0, 0.2757, 0.0056],
    [0, 0.2776, -0.0056],
    [0, 0.2746, -0.0176],
    [0, 0.2665, -0.0264],
    [0, 0.2528, -0.0288],
    [0, 0.2385, -0.0268],
    [0, 0.2172, -0.0242],
  ];
  const rows = near ? [0, 1, 2, 3, 4, 5, 6, 7] : far ? [0, 2, 4, 7] : [0, 1, 2, 4, 5, 7];
  // (Near, its columns lie on the slopes of the folds, where the light tells one from the next.)
  const cols = near ? [0, 0.08, 0.24, 0.4, 0.56, 0.72, 0.88, 0.95, 1] : [0, 0.5, 1];
  const [FOLDS, WELT] = [0.0012, 0.0006];
  for (const side of [1, -1] as const) {
    const at = (u: number, k: number): V3 => {
      const row = Math.min(rows.length - 1, Math.max(0, k));
      const [i0, i1] = [rows[Math.floor(row)]!, rows[Math.ceil(row)]!];
      const t = row - Math.floor(row);
      const [e, m, c] = [(1 - u) * (1 - 2 * u), 4 * u * (1 - u), u * (2 * u - 1)];
      const p = [0, 1, 2].map((d) => {
        const on = (i: number): number => e * EDGE[i]![d]! + m * SIDE[i]![d]! + c * SEAM[i]![d]!;
        return on(i0) + (on(i1) - on(i0)) * t;
      });
      if (!near) return [side * p[0]!, p[1]!, p[2]!];
      // Three folds a side, deeper the lower, and the seam's own welt between two dips.
      const low = ease(0.5, 6, i0 + (i1 - i0) * t);
      const out =
        low * FOLDS * Math.cos((u * Math.PI) / 0.16) +
        WELT * (bump((u - 1) / 0.045) - 0.6 * bump((u - 0.92) / 0.05));
      const [cx, cz] = [p[0]!, p[2]! + 0.004];
      const l = Math.sqrt(cx * cx + cz * cz) || 1;
      return [side * (p[0]! + (cx / l) * out), p[1]!, p[2]! + (cz / l) * out];
    };
    const grid = rows.map((_, k) => cols.map((u) => at(u, k)));
    const normals = new Map<V3, V3>();
    grid.forEach((line, k) =>
      line.forEach((p, j) => {
        const u = cols[j]!;
        const [a0, a1] = [
          at(Math.max(0, u - 0.05), Math.max(0.3, k)),
          at(Math.min(1, u + 0.05), Math.max(0.3, k)),
        ];
        const [c0, c1] = [at(u, k - 0.5), at(u, k + 0.5)];
        const n = cross(
          [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]],
          [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]],
        );
        const l = -side * (Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1);
        // (On the seam both sides have the light of the back between them.)
        normals.set(p, [u === 1 ? 0 : n[0] / l, n[1] / l, n[2] / l]);
      }),
    );
    b.shadeAs((p) => normals.get(p) ?? null);
    for (let k = 0; k < rows.length - 1; k++)
      for (let j = 0; j < cols.length - 1; j++) {
        const [p, q, r, t] = [grid[k]![j]!, grid[k]![j + 1]!, grid[k + 1]![j + 1]!, grid[k + 1]![j]!];
        const out: V3 = [p[0] + r[0], (p[1] + r[1]) / 2 - 0.25, p[2] + r[2]];
        b.quad(p, q, r, t, near && j === 0 ? shaded(cloth, 0.92) : cloth, out);
      }
    b.shadeAs(null);
    // Its inside, all the way back (past a cheek one sees right into it), in its own shade: deeper the further in.
    if (!far) {
      const inner = grid.map((line) =>
        line.map((p, j): V3 => (j === 0 ? p : [p[0] * 0.95, p[1] - 0.0012, p[2] + 0.001 * cols[j]!])),
      );
      for (let k = 0; k < rows.length - 1; k++)
        for (let j = 0; j < cols.length - 1; j++) {
          const [p, q, r, t] = [inner[k]![j]!, inner[k]![j + 1]!, inner[k + 1]![j + 1]!, inner[k + 1]![j]!];
          const into: V3 = [-p[0] - r[0], 0.25 - (p[1] + r[1]) / 2, -p[2] - r[2]];
          b.quad(p, q, r, t, shaded(cloth, 0.46 - 0.16 * cols[j]!), into);
        }
    }
  }
  // What is left of it lies round the neck.
  wound(
    b,
    {
      top: 0.227,
      foot: (a) => 0.2206 - 0.0034 * bump(about(a) / 1.1) - 0.0016 * bump((Math.PI - about(a)) / 1.2),
      fat: 0.0058,
      belly: 0.36,
      turns: 0.9,
      deep: 0.0009,
    },
    () => cloth,
  );
}

/** A lumpy burlap sack of loot on the back, its neck tied, a rope over the shoulder. */
function sack(b: RigBuilder): void {
  const burlap: Channel = { ...fixed(0xb89c6c), surface: SURFACE.cloth };
  const rope = fixed(0x8a7048);
  const back = (y: number): number => formAt(TORSO, y)[3]!;
  b.ellipsoid([0.006, 0.188, -back(0.188) - 0.0175], [0.02, 0.024, 0.0165], 8, 3, () => burlap);
  b.ellipsoid([0.014, 0.17, -back(0.17) - 0.0152], [0.014, 0.014, 0.013], 6, 2, () => burlap);
  const neck: V3 = [0.007, 0.2125, -back(0.2125) - 0.0102];
  b.nub(neck, [0.0045, 0.004, 0.004], rope);
  const over = onShoulder(0.02, 0, 0.0022);
  b.tube(
    [
      neck,
      onChest(0.0175, 0.211, 0.0024, true),
      [over[0], over[1] + 0.0002, 0],
      onShoulder(0.0196, 0.0075, 0.0026),
      onChest(0.019, 0.207, 0.0022),
    ],
    [0.0016, 0.0016, 0.0016, 0.0016, 0.0016],
    3,
    rope,
  );
}

/** The Watch's lantern, hanging from the right hand (bound to that forearm), its glass warm. */
function lantern(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const iron: Channel = { ...fixed(0x3b3229, arm), surface: SURFACE.wroughtIron };
  const x = HAND_R[0] - 0.003;
  const y = HAND_R[1];
  const z = HAND_R[2] + 0.001;
  b.tube(
    [
      [x, y - 0.006, z],
      [x, y - 0.021, z],
    ],
    [0.0016, 0.0016],
    3,
    iron,
  );
  b.box(x - 0.0092, y - 0.0245, z - 0.0092, x + 0.0092, y - 0.0205, z + 0.0092, iron);
  b.ellipsoid([x, y - 0.0365, z], [0.0078, 0.0125, 0.0078], 6, 2, () => fixed(0xffe08a, arm));
  b.box(x - 0.0092, y - 0.0525, z - 0.0092, x + 0.0092, y - 0.0485, z + 0.0092, iron);
}

/** A walking staff in the left hand (bound to that forearm), a head taller than its bearer. */
function staff(b: RigBuilder): void {
  const x = -HAND_R[0] + 0.001;
  const z = HAND_R[2] + 0.002;
  b.tube(
    [
      [x, 0.004, z],
      [x, 0.15, z],
      [x, 0.305, z],
    ],
    [0.004, 0.0042, 0.005],
    5,
    { ...fixed(0x8a5a3a, RIG.forearmL), surface: SURFACE.woodGrain },
  );
}

/**
 * The lamplighter's pole (docs/spec/17-presentation.md, Residents on screen), in a frame of its
 * own: the grip (his left hand) at the origin, the pole along +y. The agents layer places it from
 * the hand (`POLE_GRIP`) and tips it forward (`POLE_CARRY`) or up to the lamp (`POLE_REACH`), and
 * draws the small light at `POLE_TIP` itself, so lighting a lamp is a matrix, not a pose of the rig.
 * A long ash pole with a brass hook and a little wick cup at the top.
 */
function pole(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0x9a7448), surface: SURFACE.woodGrain };
  const brass: Channel = { ...fixed(0xc9a24a), surface: SURFACE.wroughtIron };
  b.tube(
    [
      [0, -0.095, 0],
      [0, 0.12, 0],
      [0, POLE_TIP[1] - 0.03, 0],
    ],
    [0.0052, 0.0048, 0.0042],
    4,
    wood,
  );
  // The brass ferrule and cup that holds the wick, and the hook beside it for the lamp's door.
  b.tube(
    [
      [0, POLE_TIP[1] - 0.035, 0],
      [0, POLE_TIP[1] - 0.01, 0],
    ],
    [0.005, 0.0064],
    5,
    brass,
  );
  b.tube(
    [
      [0, POLE_TIP[1] - 0.02, 0],
      [0, POLE_TIP[1] + 0.02, 0.01],
      [0, POLE_TIP[1] + 0.025, 0.024],
      [0, POLE_TIP[1] + 0.013, 0.028],
    ],
    [0.0024, 0.0024, 0.0024, 0.002],
    3,
    brass,
  );
}

/**
 * Where the lamplighter's hand holds the pole, in the figure's frame. His left hand, where
 * it hangs while he walks with it (the motion keeps that arm still). The rig's own answer for
 * that arm (`ARM_FULL` in walk.ts), so it follows the arm.
 */
export const POLE_GRIP: V3 = armPoint(1, ARM_FULL, PALM_L);

/** The pole's light, in the pole's frame (above the grip along +y). */
export const POLE_TIP: V3 = [0, 0.41, 0];

/** How far the pole tips forward (radians about x) as he walks his round, and as he lights a lamp. */
export const POLE_CARRY = 0.62;

export const POLE_REACH = 0.22;

/** How far his hand rises (figure units) as he reaches the pole up to a lamp. */
export const POLE_LIFT = 0.07;

/** The carry pose's left arm (the rig shader's `carry`), to find where its hands are. */
const CARRY_POSE: ArmPose = { ax: -0.6, ay: -0.72, az: 0, elbow: 0.68 };

const CARRY_HAND = armPoint(1, CARRY_POSE, PALM_L);

/**
 * Where a carried bundle rides in the figure's frame, and its scale against the kit's: its
 * foot on the two hands of the carry pose, its back against the chest. From where the rig puts
 * the hands (about 0.167 up and 0.057 forward on this figure), a hair above and before them as it
 * was. An armful drawn smaller again (from 0.85) for the slimmer figure, so a bundle is as
 * wide as the shoulders and not wider.
 */
export const CARRY_AT: V3 = [0, CARRY_HAND[1] + 0.001, CARRY_HAND[2] + 0.006];

export const CARRY_SCALE = 0.74;

/**
 * Where a hat sits: the middle of its band, at the top of the brow. What is worn on the head is
 * drawn with the head's matrix and scaled about this point by `ResidentLook.hatScale`, so a hat is
 * roomier over a thick head of hair.
 */
export const HAT_SEAT: V3 = HAT_SEAT_AT;

/**
 * Where a hat's band lies on this head: a little under the seat, over the forehead and the
 * tops of the ears, as a hat is worn (a band at the seat sat a hat high), and its radii there: the
 * skull with a short crop of hair on it (0.031 across and 0.036 deep; thicker hair is the look's
 * `hatScale`), the band's middle a hair behind the head's.
 */
const HAT_Y = 0.2565;

const HAT_CZ = HEAD_CZ - 0.001;

const HAT_RX = 0.0162;

const HAT_RZ = 0.0192;

function hat(b: RigBuilder, kind: HatKind): void {
  const y = HAT_Y;
  const cz = HAT_CZ;
  const far = b.segScale < 1;
  /** A crown that is the top half of a ball on the band, `ry` high. */
  const dome = (ry: number, ch: Channel, grow = 0, at = y, dz = 0): void => {
    b.ellipsoid(
      [0, at, cz + dz],
      [HAT_RX + grow, ry, HAT_RZ + grow],
      12,
      3,
      () => ch,
      Math.PI / 12,
      0,
      Math.PI / 2,
    );
  };
  /**
   * A brim out to (rx, rz), its edge `droop` below the band (a negative droop turns it up), with a
   * thickness at the edge (`edge`) and an underside, for a look up from the street (far folk are
   * only seen from above, and their brim is a single sheet).
   */
  const brim = (rx: number, rz: number, ch: Channel, droop = 0, dz = 0, edge = 0.0011): void => {
    const inner = { rx: HAT_RX - 0.0004, rz: HAT_RZ - 0.0004 };
    const rows: LatheRow[] = [
      { y: y + 0.0012, ...inner },
      { y: y - droop + edge * 0.5, rx, rz },
    ];
    if (!far) rows.push({ y: y - droop - edge * 0.5, rx, rz }, { y: y - 0.0006 - droop * 0.35, ...inner });
    b.lathe({ rows, seg: 12, cz: cz + dz, face: (i) => (i === 0 ? ch : shaded(ch, i === 1 ? 0.82 : 0.66)) });
  };
  /** A ribbon round a dome crown `ry` high, just above the brim. */
  const band = (ry: number, ch: Channel): void => {
    b.ellipsoid(
      [0, y, cz],
      [HAT_RX + 0.0005, ry + 0.0004, HAT_RZ + 0.0005],
      12,
      1,
      () => ch,
      Math.PI / 12,
      1.2,
      1.5,
    );
  };
  /** Straight sides from the band up to `top`, the rings a little wider by `flare`, closed flat. */
  const drum = (top: number, flare: number, ch: Channel, lid: Channel = ch, from = y): void => {
    b.lathe({
      rows: [
        { y: top, rx: 0, rz: 0 },
        { y: top, rx: HAT_RX + flare, rz: HAT_RZ + flare },
        { y: from, rx: HAT_RX, rz: HAT_RZ },
      ],
      seg: 12,
      cz,
      plainCaps: true,
      face: (i) => (i === 0 ? lid : ch),
    });
  };
  /** A feather in the band at the side, up and back. */
  const feather = (len: number, ch: Channel): void => {
    b.tube(
      [
        [HAT_RX * 0.94, y + 0.0032, cz - 0.0052],
        [HAT_RX + 0.0042 * len, y + 0.0125 * len, cz - 0.0105 * len],
        [HAT_RX + 0.0062 * len, y + 0.0205 * len, cz - 0.0165 * len],
      ],
      [0.0017, 0.0022, 0],
      4,
      ch,
    );
  };
  const red = fixed(palette.accentRed);
  switch (kind) {
    case 'knit': {
      // A knitted winter hat pulled down over the ears' tops, a turned-up band and a bobble.
      dome(0.0176, cloth, 0.0005, y - 0.002);
      b.lathe({
        rows: [
          { y: y + 0.0024, rx: HAT_RX + 0.0013, rz: HAT_RZ + 0.0013 },
          { y: y - 0.0036, rx: HAT_RX + 0.0016, rz: HAT_RZ + 0.0016 },
          { y: y - 0.0043, rx: HAT_RX + 0.0003, rz: HAT_RZ + 0.0003 },
        ],
        seg: 12,
        cz,
        face: () => shaded(cloth, 0.86),
      });
      b.nub([0, y + 0.0172, cz - 0.0008], [0.0041, 0.0041, 0.0041], fixed(0xf7f4ec));
      break;
    }
    case 'cap':
      // A flat cap: a low soft crown that falls forward over the peak, and a short stiff peak.
      dome(0.0148, cloth, 0.0007, y, 0.0012);
      b.ellipsoid([0, y + 0.0006, cz + 0.0204], [0.0128, 0.0017, 0.0096], 8, 2, () => shaded(cloth, 0.8));
      b.nub([0, y + 0.0148, cz + 0.0012], [0.0015, 0.0009, 0.0015], shaded(cloth, 0.9));
      break;
    case 'straw':
      brim(0.0355, 0.0365, cloth, 0.0011);
      dome(0.0158, cloth);
      band(0.0158, red);
      break;
    case 'souwester':
      // A fisher's oilskin hat: the brim slopes, short over the brow and long over the nape.
      brim(0.0252, 0.0296, cloth, 0.0042, -0.0048);
      dome(0.0164, cloth);
      break;
    case 'felt':
      // A forester's felt hat: a soft crown drawn up to a blunt top with a dent down the middle of
      // it, a feather at the side.
      brim(0.0262, 0.0278, cloth, 0.0005);
      b.lathe({
        rows: [
          { y: y + 0.0168, rx: 0, rz: 0 },
          { y: y + 0.0184, rx: 0.0046, rz: 0.0074 },
          { y: y + 0.0166, rx: 0.0098, rz: 0.0118 },
          { y: y + 0.009, rx: 0.0148, rz: 0.0172 },
          { y, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: (i) => (i === 0 ? shaded(cloth, 0.8) : cloth),
      });
      band(0.0062, shaded(cloth, 0.7));
      feather(1, red);
      break;
    case 'boater': {
      // A stiff straw hat of the Age of Steam: a flat brim, a low flat crown, a dark ribbon round it.
      brim(0.0282, 0.0298, cloth, 0, 0, 0.0015);
      drum(y + 0.0142, 0.0003, cloth);
      b.lathe({
        rows: [
          { y: y + 0.0062, rx: HAT_RX + 0.0008, rz: HAT_RZ + 0.0008 },
          { y: y + 0.0014, rx: HAT_RX + 0.0006, rz: HAT_RZ + 0.0006 },
        ],
        seg: 12,
        cz,
        face: () => fixed(BOATER_RIBBON),
      });
      break;
    }
    case 'bonnet': {
      // A cloth bonnet: a soft crown over the back of the head, a brim turned up round the face,
      // a ribbon over the crown and its bow at the nape.
      const ribbon = shaded(cloth, 0.7);
      brim(0.0214, 0.0258, cloth, -0.0024, 0.0056, 0.0012);
      dome(0.0172, cloth, 0.0009, y - 0.0018, -0.0018);
      band(0.0172, ribbon);
      if (!far) {
        for (const sx of [-1, 1])
          b.nub([sx * 0.0034, y - 0.0012, cz - HAT_RZ - 0.0022], [0.0034, 0.0022, 0.0014], ribbon);
      }
      break;
    }
    case 'bowler':
      // A round hard crown down to the brows, the brim curled up at the sides.
      brim(0.0228, 0.0252, cloth, -0.0012, 0, 0.0014);
      dome(0.0168, cloth);
      band(0.0168, fixed(INK));
      break;
    case 'top':
      brim(0.0232, 0.0256, cloth, -0.0008, 0, 0.0013);
      drum(y + 0.0275, 0.0012, cloth);
      b.lathe({
        rows: [
          { y: y + 0.0066, rx: HAT_RX + 0.0009, rz: HAT_RZ + 0.0009 },
          { y: y + 0.0014, rx: HAT_RX + 0.0006, rz: HAT_RZ + 0.0006 },
        ],
        seg: 12,
        cz,
        face: () => fixed(INK),
      });
      break;
    case 'wide':
      // A wide-brimmed traveling hat with a pheasant feather in the band.
      brim(0.0385, 0.0385, cloth, 0.0013);
      dome(0.0158, cloth);
      band(0.0158, fixed(INK));
      feather(1.5, fixed(0xb8693a));
      break;
    case 'beret':
      // A band at the brow and a soft crown gathered into it, slouched to one side, a stalk on top.
      b.lathe({
        rows: [
          { y: y + 0.0036, rx: HAT_RX + 0.0005, rz: HAT_RZ + 0.0005 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: () => shaded(cloth, 0.9),
      });
      b.lathe({
        rows: [
          { y: y + 0.0162, rx: 0, rz: 0 },
          { y: y + 0.0154, rx: 0.0118, rz: 0.0124 },
          { y: y + 0.0122, rx: 0.0218, rz: 0.0228 },
          { y: y + 0.0086, rx: 0.0208, rz: 0.0218 },
          { y: y + 0.0032, rx: HAT_RX - 0.0006, rz: HAT_RZ - 0.0006 },
        ],
        seg: 12,
        cx: 0.0032,
        cz: cz - 0.0006,
        face: (i) => (i === 3 ? shaded(cloth, 0.84) : cloth),
      });
      b.nub([0.0032, y + 0.0168, cz - 0.0006], [0.0014, 0.0018, 0.0014], cloth);
      break;
    case 'captain': {
      // A peaked cap: a dark band, a white top wider than the band, a black peak and a badge.
      const white = fixed(0xf7f4ec);
      b.lathe({
        rows: [
          { y: y + 0.0162, rx: 0, rz: 0 },
          { y: y + 0.0152, rx: 0.0194, rz: 0.0214 },
          { y: y + 0.0128, rx: 0.0204, rz: 0.0226 },
          { y: y + 0.0078, rx: HAT_RX + 0.0003, rz: HAT_RZ + 0.0003 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        plainCaps: true,
        face: (i) => (i === 3 ? cloth : white),
      });
      b.ellipsoid([0, y + 0.0003, cz + 0.0198], [0.0126, 0.0014, 0.0079], 8, 2, () => fixed(INK));
      b.nub([0, y + 0.0042, cz + HAT_RZ + 0.0006], [0.0027, 0.0024, 0.001], fixed(palette.mustard));
      break;
    }
    case 'baker':
      // A toque: a band, and a soft puff gathered into the top of it, a head's height and no more.
      b.lathe({
        rows: [
          { y: y + 0.0228, rx: 0, rz: 0 },
          { y: y + 0.0214, rx: 0.0118, rz: 0.0128 },
          { y: y + 0.0172, rx: 0.0192, rz: 0.021 },
          { y: y + 0.0122, rx: 0.0196, rz: 0.0216 },
          { y: y + 0.0084, rx: HAT_RX + 0.0008, rz: HAT_RZ + 0.0008 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: (i) => (i === 4 ? shaded(cloth, 0.94) : cloth),
      });
      break;
  }
}

const LEATHER_DARK = 0x6b4a30;

/** The ribbon round a boater's crown: navy. */
const BOATER_RIBBON = 0x34435a;

/**
 * A band across the body from the left shoulder: up the chest from (x, y) and down the back to
 * (bx, by), over the shoulder's slope, as points `lift` off the body (a strap's or a sling's line).
 */
function overLeftShoulder(x: number, y: number, bx: number, by: number, lift: number, n = 4): [V3[], V3[]] {
  const top = onShoulder(0.0215, 0, lift);
  const front = sash(x, y, 0.02, top[1] - 0.0034, lift, false, n);
  const back = sash(0.02, top[1] - 0.0034, bx, by, lift, true, n);
  front.push(top);
  return [front, [top, ...back]];
}

/**
 * A bag on a strap across the body: the strap from the left shoulder down the chest and the back, round the waist to the
 * bag, which lies on the right hip a little behind, turned as the hip is, its flap buckled over it.
 */
function satchel(b: RigBuilder): void {
  const strap = fixed(LEATHER_DARK);
  const lift = 0.0026;
  const at = 0.66;
  const mid = 0.1315;
  // On the hip over whatever is worn there: out along the hip's own way, and across it.
  const r = skirtRing(0.134);
  const n: V3 = [-Math.sin(at), 0, -Math.cos(at)];
  const u: V3 = [Math.cos(at), 0, -Math.sin(at)];
  const c: V3 = [-Math.sin(at) * (r[0] + 0.0012), mid, -Math.cos(at) * (r[2] + 0.0012)];
  const on = (x: number, y: number, z: number): V3 => [
    c[0] + u[0] * x + n[0] * z,
    c[1] + y,
    c[2] + u[2] * x + n[2] * z,
  ];
  const block = (
    w: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    belly: number,
    ch: Channel,
  ): void => {
    // A box a little rounder before than a box is.
    const col = (x: number): [V3, V3] => [
      on(x, y0, z1 + belly * (1 - (x / w) ** 2)),
      on(x, y1, z1 + belly * 0.7 * (1 - (x / w) ** 2)),
    ];
    const m = b.fine > 1 ? 4 : 2;
    for (let i = 0; i < m; i++) {
      const [x0, x1] = [-w + (2 * w * i) / m, -w + (2 * w * (i + 1)) / m];
      const [p, q] = [col(x0), col(x1)];
      b.quad(p[1], q[1], q[0], p[0], ch, n);
      b.quad(p[1], q[1], on(x1, y1, z0), on(x0, y1, z0), ch, [0, 1, 0]);
      b.quad(p[0], q[0], on(x1, y0, z0), on(x0, y0, z0), shaded(ch, 0.8), [0, -1, 0]);
    }
    for (const s of [1, -1]) {
      const p = col(s * w);
      b.quad(p[1], p[0], on(s * w, y0, z0), on(s * w, y1, z0), shaded(ch, 0.9), [u[0] * s, 0, u[2] * s]);
    }
  };
  block(0.0108, -0.0135, 0.0125, -0.001, 0.007, 0.0016, cloth);
  block(0.0113, 0.001, 0.0134, -0.0012, 0.0078, 0.0017, shaded(cloth, 0.84));
  b.nub(on(0, 0.0012, 0.0098), [0.0019, 0.0019, 0.0011], fixed(BRASS));
  // The strap: a flat band up the chest and down the back, and round the waist at either end to the bag's top.
  const [front, back] = overLeftShoulder(-0.0252, 0.1575, -0.0045, 0.1575, lift);
  const waist = (a: number, y: number): V3 => {
    const p = ringPoint(overSkirt(y, 0.0012), a);
    p[1] = y;
    return p;
  };
  front.unshift(on(-0.0098, 0.013, 0.003), waist(-2.0, 0.1475), waist(-1.62, 0.1525));
  front.reverse();
  back.push(on(0.0098, 0.013, 0.003));
  const thick = (pts: V3[]): number[] => pts.map(() => 0.0014);
  b.tube(front, thick(front), 4, strap);
  b.tube(back, thick(back), 4, strap);
}

/** Brass goggles pushed up on a cap, an inventor's badge of office (they ride the head). */
function goggles(b: RigBuilder): void {
  const y = HAT_Y + 0.0058;
  const cz = HAT_CZ + 0.0012;
  // The strap round the cap's crown, and two brass cups with pale glass on its front.
  b.lathe({
    rows: [
      { y: y + 0.0018, rx: 0.0156, rz: 0.0184 },
      { y: y - 0.0018, rx: 0.0167, rz: 0.0196 },
    ],
    seg: 12,
    cz,
    face: () => fixed(LEATHER_DARK),
  });
  for (const s of [-1, 1]) {
    const x = s * 0.0061;
    const z = cz + 0.0182;
    b.tube(
      [
        [x, y, z],
        [x, y + 0.0008, z + 0.0038],
      ],
      [0.0045, 0.0042],
      8,
      fixed(BRASS),
    );
    b.ellipsoid([x, y + 0.0009, z + 0.004], [0.0034, 0.0034, 0.0008], 8, 1, () => fixed(0x9fd0d8));
  }
}

/** A lute slung on the back, its neck up past the left shoulder, on a strap across the chest. */
function lute(b: RigBuilder): void {
  const bz = -formAt(TORSO, 0.18)[3]! - 0.0094;
  b.ellipsoid([0.002, 0.18, bz], [0.0165, 0.0222, 0.0086], 8, 3, () => ({
    ...fixed(0xb98a5a),
    surface: SURFACE.woodGrain,
  }));
  b.ellipsoid([0.002, 0.18, bz - 0.0085], [0.0046, 0.0046, 0.0008], 6, 1, () => fixed(INK));
  b.tube(
    [
      [0.005, 0.2, bz + 0.0005],
      [0.0205, 0.2345, bz + 0.0012],
      [0.0245, 0.2445, bz - 0.0022],
    ],
    [0.003, 0.0026, 0.0034],
    4,
    { ...fixed(0x8a5a3a), surface: SURFACE.woodGrain },
  );
  const [front] = overLeftShoulder(-0.0262, 0.152, 0, 0, 0.0021);
  b.tube(
    front,
    front.map(() => 0.0015),
    3,
    cloth,
  );
}

/**
 * A sling across the chest with a baby snug in it: a band over the left shoulder and round under the
 * right arm, a pouch in front, and a small head in a bonnet (the carrier's own skin: it is theirs).
 */
function sling(b: RigBuilder): void {
  const lift = 0.0036;
  const [front, back] = overLeftShoulder(0.0105, 0.1905, -0.0215, 0.158, lift);
  const side = trunkRow(0.158, lift + 0.0012);
  const under: V3[] = [
    back[back.length - 1]!,
    [-side[1], 0.158, -0.003],
    ...sash(-0.0235, 0.1625, -0.0135, 0.1745, lift, false, 3),
  ];
  for (const pts of [front, back, under])
    b.tube(
      pts,
      pts.map(() => 0.0032),
      4,
      cloth,
    );
  const pz = formAt(TORSO, 0.181)[2]! + 0.0118;
  b.ellipsoid([-0.002, 0.181, pz], [0.0165, 0.0135, 0.0112], 8, 3, () => cloth);
  // The small head, out of the top of the pouch against the chest: a face under a cream bonnet.
  const hc: V3 = [0.0062, 0.1968, formAt(TORSO, 0.1968)[2]! + 0.0098];
  const hr = 0.0082;
  b.ellipsoid(hc, [hr, hr, hr], 8, 4, (_x, ny, nz) => (ny > 0.5 || nz < 0.2 ? fixed(0xf3ead8) : skin));
  // Two eyes shut in sleep: a line each (a little box this close, which grows out of the face).
  for (const s of [1, -1]) {
    const p: V3 = [hc[0] + s * 0.0029, hc[1] - 0.0006, hc[2] + hr * 0.93];
    if (making.near) {
      b.grow(p);
      b.box(
        p[0] - 0.001,
        p[1] - 0.0003,
        p[2] - 0.0004,
        p[0] + 0.001,
        p[1] + 0.0003,
        p[2] + 0.0005,
        fixed(INK),
      );
      b.grow(null);
    } else if (b.segScale >= 1) {
      b.quad(
        [p[0] - 0.0011, p[1] + 0.0004, p[2]],
        [p[0] + 0.0011, p[1] + 0.0004, p[2]],
        [p[0] + 0.0011, p[1] - 0.0004, p[2]],
        [p[0] - 0.0011, p[1] - 0.0004, p[2]],
        fixed(INK),
        [0, 0, 1],
      );
    }
  }
}

/**
 * A skirt. It hangs from a waistband on the waist, rounds the hips and falls to the shin in uneven folds that deepen to
 * a hem a little waved by them, turned in at its edge. The rig lays it round the legs as they go (hem.ts), and is told
 * how long this wearer's is; the legs under it are in stockings (`FigureShape.skirt`).
 */
function skirt(b: RigBuilder): void {
  b.rigAt = hung('skirt');
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const rows = near
    ? [
        0.1688,
        0.1645,
        0.1602,
        0.1505,
        0.139,
        0.124,
        0.107,
        0.09,
        0.079,
        0.068,
        0.0535,
        HEM.foot,
        HEM.foot - 0.0005,
      ]
    : far
      ? [0.1688, 0.158, 0.138, 0.1, 0.0535, HEM.foot]
      : [0.1688, 0.1602, 0.1425, 0.1265, 0.104, 0.08, 0.0535, HEM.foot];
  const cols = far
    ? Array.from({ length: 9 }, (_, k) => (k / 8) * Math.PI * 2 - Math.PI)
    : foldCols(near ? 4 : 2);
  const lip = HEM.foot - 0.0002;
  const at = (a: number, y: number): V3 => {
    const u = fallen(y);
    const [out, much] = far ? [0, 0] : foldAt(a, u);
    // (The far figure's hips are stouter than the close one's.)
    const in1 = far ? 0.0021 * ease(0.06, 0.12, y) : y < lip ? -0.0026 : 0;
    const p = ringPoint(formAt(SKIRT_FORM, Math.max(y, HEM.foot)), a, 1, out * much * FOLD.deep + in1);
    // The hem dips where the cloth stands out and rises in the hollows.
    p[1] = y - 0.0011 * out * much * ease(0.55, 1, u);
    return p;
  };
  sheet(b, {
    rows,
    cols,
    at,
    foot: HEM.foot,
    face: (i) => {
      const y = rows[i]!;
      if (y > 0.161) return shaded(cloth, near && i === 1 ? 0.88 : 0.9);
      if (y <= HEM.foot) return shaded(cloth, 0.55);
      return y < 0.054 ? banded(cloth) : cloth;
    },
    ...(far ? {} : { dim: (a: number, y: number) => hollow(foldAt(a, fallen(y))) }),
  });
  b.rigAt = null;
}

/** How dark a fold is at a place: all of it in the hollow, none on the crest. */
const hollow = ([out, much]: readonly [number, number]): number => 0.75 * much * Math.max(0, 0.35 - out);

/**
 * overalls. The body's own legs are the trousers (their cloth is the legs' tint), so this
 * is what goes over the shirt: a bib with a pocket, a band over the belt, straps that cross behind.
 */
function overalls(b: RigBuilder): void {
  const top = 0.2035;
  const lift = 0.0018;
  panel(b, top, 0.1665, 0.5, lift, cloth, 4);
  // The pocket, in the middle of the bib, of its own cloth a shade darker, its hem a shade more.
  panel(b, 0.1935, 0.1815, 0.24, lift + 0.0003, shaded(cloth, 0.88), 1);
  panel(b, 0.1935, 0.1925, 0.24, lift + 0.0004, shaded(cloth, 0.78), 1);
  garment(b, [trunkRow(0.1676, 0.0022), trunkRow(0.1588, 0.0022)], () => shaded(cloth, 0.9));
  // The straps: up the chest from the bib's corners, over the shoulders and crossed down the back
  // to the waistband. They lie on the body all the way (a straight run would cut through the chest
  // and show only its two ends), one a hair's breadth over the other where they cross.
  const corner = onBody(0.5, top, lift)[0];
  const over = onShoulder(0.0198, 0, lift)[1];
  for (const s of [1, -1]) {
    const backLift = 0.0016 + (s > 0 ? 0 : 0.0006);
    const ys = [over - 0.0026, over - 0.0068, over - 0.0112];
    ribbon(
      b,
      [
        [s * 0.0198, ys[0]!],
        [s * 0.0196, ys[1]!],
        [s * 0.0188, ys[2]!],
        [s * (corner - 0.0012), top],
      ],
      0.0036,
      lift,
      () => cloth,
    );
    // Closer on the back than on the chest: seen from the side, a strap that stands off shows air.
    ribbon(
      b,
      [
        [s * 0.0198, ys[0]!],
        [s * 0.0192, ys[1]!],
        [s * 0.017, 0.205],
        [s * 0.0086, 0.19],
        [s * 0.001, 0.178],
        [-s * 0.0078, 0.166],
      ],
      0.0036,
      backLift,
      () => cloth,
      true,
    );
    // Over the shoulder, from the one to the other: flat on the slope (a round strap stood up off
    // it like a horn either side of the neck).
    const at = (k: number, e: number): V3 => {
      const t = k / 3;
      const x = s * 0.0198 + e * 0.0018;
      const zf = onChest(x, ys[0]!, lift)[2];
      const zb = onChest(x, ys[0]!, backLift, true)[2];
      return onShoulder(x, zf + (zb - zf) * t, lift + (backLift - lift) * t);
    };
    for (let k = 0; k < 3; k++) b.quad(at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1), cloth, [0, 1, 0]);
    b.nub(onBody(s * 0.48, top - 0.003, lift + 0.0003), [0.0016, 0.0016, 0.0007], fixed(BRASS));
  }
}

/** A coat's hem, a hand over the knee, and where its lapels end in the first button. */
const COAT_HEM = 0.08;
const COAT_FRONT = 0.1885;

/** The coat from its waist down: out of the body's own front at the seam, over what is under it, and flared. */
const COAT_FORM = form([
  // (Closer at the sides than over the shirt's buttons: its upper edge must not show there.)
  ...(
    [
      [0.187, 0.0003],
      [0.178, 0.0008],
    ] as const
  ).map(([y, side]): FormRow => {
    const r = trunkRow(y, 0.0015);
    return [y, r[1]! - 0.0015 + side, r[2]!, r[3]!, r[4]!, r[5]!, r[6]!];
  }),
  ...(
    [
      [0.1688, 0.0009],
      [0.1645, 0.0011],
      [0.157, 0.0015],
      [0.1495, 0.002],
      [0.139, 0.0028],
      [0.126, 0.0038],
      [0.112, 0.0048],
      [0.097, 0.0057],
      [COAT_HEM, 0.0064],
    ] as const
  ).map(([y, off]): FormRow => {
    // (It flares at the sides and behind; before, an apron goes over it.)
    const r = overSkirt(y, off);
    return [y, r[1]!, r[2]! - Math.max(0, off - 0.0036), r[3]!, r[4]!, r[5]!, r[6]!];
  }),
]);

/** The coat's shell at an angle and a height; two flutes a side open behind, under the half belt. */
function coatAt(a: number, y: number, lift = 0): V3 {
  const u = ease(0.15, COAT_HEM, y);
  const flute = 0.0019 * u * ease(1.5, 2.5, Math.abs(a)) * Math.cos(6 * (Math.PI - Math.abs(a)) - 1.2);
  const p = ringPoint(formAt(COAT_FORM, Math.max(COAT_HEM, y)), a, 1, lift + flute);
  p[1] = y;
  return p;
}

/** Something flat laid on the chest or the back: `t` across it and `y` down it, by the angle each edge has. */
function laid(
  b: RigBuilder,
  rows: readonly number[],
  cols: readonly number[],
  at: (t: number, y: number) => readonly [a: number, lift: number],
  face: (i: number, j: number) => Channel,
  on: ((a: number, y: number, lift: number) => V3) | null = null,
  /** Whether it takes the body's own light, for lying so close that its edges are not to show. */
  flush = !on,
): void {
  // (Its columns run from 0 to 1, so which way it faces is asked of the place and not of the column.)
  const mid = at(0.5, rows[Math.floor(rows.length / 2)]!)[0];
  sheet(b, {
    rows,
    cols: cols.map((t) => mid + (t - 0.5) * 0.01),
    at: (q, y) => {
      const [a, lift] = at((q - mid) / 0.01 + 0.5, y);
      return (on ?? onBody)(a, y, lift);
    },
    face,
    ...(flush ? { flush: () => 1 } : {}),
  });
}

/**
 * A coat. The body wears its color and its sleeves, so the shoulders are the body's; the rest is a tailor's: a linen
 * shirt in the opening, lapels rolled back to the first button, a collar turned down over the neckerchief, a seam at the
 * waist with a half belt buttoned over it behind, skirts that flare from it with two flutes a side and part at a vent
 * behind and before (each side goes with its own leg, hem.ts), pocket flaps, and cuffs.
 */
function coat(b: RigBuilder): void {
  const near = b.fine > 1;
  const far = b.segScale < 1;
  const trim = shaded(cloth, 0.84);
  const lining = shaded(cloth, 0.46);
  b.rigAt = hung('coat');
  const rows = near
    ? [0.187, 0.178, 0.1688, 0.158, 0.1485, 0.139, 0.126, 0.112, 0.097, COAT_HEM, COAT_HEM - 0.0008]
    : far
      ? [0.1738, 0.157, 0.126, COAT_HEM]
      : [0.187, 0.1688, 0.1485, 0.126, 0.102, COAT_HEM];
  const n = near ? 12 : far ? 4 : 6;
  // From the front's edge round to the vent. The left front lies over the right at the waist, and below it they part.
  const edge = (side: number, y: number): number =>
    side > 0 ? -0.12 + 0.3 * ease(0.166, COAT_HEM, y) : -0.02 - 0.16 * ease(0.166, COAT_HEM, y);
  // (The two edges of the vent meet when it is shut, each a breath on its own side of the middle: the rig asks which.)
  const VENT = Math.PI - 1e-6;
  for (const side of [1, -1] as const) {
    const angle = (t: number, y: number): number => {
      const e = side > 0 ? edge(1, y) : -edge(-1, y);
      return side * (e + (VENT - e) * t);
    };
    const at =
      (lift: number) =>
      (q: number, y: number): V3 =>
        coatAt(
          angle((side * q) / Math.PI, y),
          y,
          lift - (y < COAT_HEM ? 0.0016 : 0) + (side > 0 ? 0.0003 : 0) * ease(0.6, 0.3, q),
        );
    const cols = Array.from({ length: n + 1 }, (_, k) => (side * k * Math.PI) / n);
    sheet(b, {
      rows,
      cols,
      at: at(0),
      foot: COAT_HEM,
      flush: (y) => ease(0.158, 0.1688, y),
      face: (i) => (rows[i]! <= COAT_HEM ? lining : cloth),
      dim: (q, y) => {
        const a = Math.abs(angle((side * q) / Math.PI, y));
        const c = Math.cos(6 * (Math.PI - a) - 1.2);
        return 0.5 * ease(0.15, COAT_HEM, y) * ease(1.5, 2.5, a) * Math.max(0, 0.2 - c);
      },
    });
    if (far) continue;
    // The lining, all round inside, coarser than the cloth it is in: it shows where the coat opens and under a sitter's.
    sheet(b, {
      rows: near ? [0.1485, 0.126, 0.102, COAT_HEM] : [0.1485, 0.11, COAT_HEM],
      cols: cols.filter((_, k) => k % 2 === 0),
      at: at(-0.0005),
      face: () => lining,
      inside: true,
    });
    // The pocket's flap, a little aslant.
    laid(
      b,
      [0.1535, 0.146],
      near ? [0, 0.33, 0.67, 1] : [0, 1],
      (t) => [side * (0.7 + 0.58 * t), 0.0009],
      () => trim,
      (a, y, lift) => coatAt(a, y - 0.0016 * (Math.abs(a) - 0.7), lift),
    );
  }
  // Above that it is the body's own chest and back in the coat's color, and what lies on them, all so close that it takes
  // the body's light. Near, a back and two sides over the shirt that is painted there: the coat has seams of its own
  // (tailor.ts).
  const SIDE = 1.85;
  if (near)
    laid(
      b,
      [0.2192, 0.2145, 0.207, 0.1985, 0.1865],
      [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1],
      (t, y) => {
        const k = 2 * t - 1;
        return [
          Math.PI + k * (Math.PI - SIDE),
          (0.0014 + 0.001 * ease(0.2, 0.208, y)) * (1 - k ** 6) + 0.0002,
        ];
      },
      () => cloth,
    );
  if (!far) {
    // The half belt behind, over the seam of the waist, a button at each end.
    const mid = 0.1682;
    laid(
      b,
      near ? [mid + 0.0033, mid, mid - 0.0033] : [mid + 0.0033, mid - 0.0033],
      near ? [0, 0.06, 0.25, 0.5, 0.75, 0.94, 1] : [0, 0.33, 0.67, 1],
      (t) => [Math.PI + (2 * t - 1) * 1.02, 0.0009],
      () => shaded(cloth, 0.78),
      (a, y, lift) => {
        const k = (Math.abs(a) - Math.PI) / 1.02;
        return coatAt(a, mid + (y - mid) * Math.sqrt(Math.max(0.12, 1 - k ** 8)), lift);
      },
    );
  }
  const button = fixed(0x33291f);
  const stud = (p: V3, out: V3): void => {
    if (near)
      b.dome(p, out, [out[2], 0, -out[0]], 0.0016, 0.0016, 0.0009, 6, 2, (r) =>
        r === 0 ? shaded(button, 1) : fixed(0x221a13),
      );
    else if (!far) b.nub(p, [0.0016, 0.0016, 0.0009], button);
  };
  if (near)
    for (const k of [1, -1])
      stud(coatAt(Math.PI + 0.84 * k, 0.1682, 0.0004), [-Math.sin(0.84 * k), 0, -Math.cos(0.84 * k)]);
  // The shirt in the opening, the two fronts over it, and the lapels rolled back from it on them.
  const roll = (y: number): number => 0.045 + 0.37 * ease(COAT_FRONT, 0.2165, y);
  const across = near ? SIDE - 0.02 : 0.74;
  // (They lie as high as at their edge to past where an apron's straps go up under them.)
  const front = (side: number, a: number): number =>
    (side > 0 ? 0.0023 : 0.002) * (1 - ease(1, 1.5, a)) + 0.0003;
  if (!far)
    laid(
      b,
      near ? [0.2195, 0.2185, 0.2161, 0.208, 0.1985, COAT_FRONT] : [0.2192, 0.2162, 0.203, COAT_FRONT],
      near ? [0, 0.25, 0.5, 0.75, 1] : [0, 1],
      (t, y) => [
        (2 * t - 1) * (roll(y) + 0.035 * ease(0.19, 0.2, y)),
        near ? 0.0008 + 0.0004 * ease(0.207, 0.2155, y) : 0.0014,
      ],
      () => ({ ...fixed(0xf0e7d6), surface: SURFACE.cloth }),
    );
  for (const side of [1, -1] as const) {
    if (far) continue;
    const brim = (y: number): number =>
      roll(y) + 0.5 * ease(COAT_FRONT, 0.2085, y) * (1 - 0.25 * ease(0.2085, 0.2145, y));
    laid(
      b,
      near ? [0.2145, 0.2105, 0.205, 0.199, 0.193, COAT_FRONT] : [0.2145, 0.206, COAT_FRONT],
      near ? [0, 0.5, 1, 1.1] : [0, 1],
      (t, y) => {
        const a = roll(y) + (brim(y) - roll(y)) * Math.min(1, t) + Math.max(0, t - 1) * 0.42;
        return [side * a, front(side, a) + (t > 1 ? 0.0002 : 0.0007)];
      },
      (_i, j) => (j === 2 ? shaded(cloth, 0.45) : trim),
    );
  }
  if (!far)
    for (const side of [1, -1] as const)
      // The left front lies over the right below the lapels, its edge a little past the middle.
      laid(
        b,
        near
          ? [0.2184, 0.216, 0.2075, 0.198, COAT_FRONT + 0.0009, COAT_FRONT, 0.1862]
          : [0.2165, 0.203, COAT_FRONT, 0.1862],
        near ? [0, 0.15, 0.36, 0.64, 1] : [0, 0.6, 1],
        (t, y) => {
          const from = y > COAT_FRONT + 0.0001 ? roll(y) - 0.02 : side > 0 ? -0.12 : 0.02;
          const a = from + (across - from) * t;
          return [side * a, front(side, a)];
        },
        () => cloth,
      );
  for (const y of far ? [] : near ? [0.1865, 0.1787, 0.1706] : [0.1862, 0.1765])
    stud(coatAt(0.01, y, 0.0004 + 0.001 * ease(0.186, 0.1864, y)), [0, 0.05, 1]);
  // The collar: up from the neck, folded over and down close round it, open before and pointed there. (It ends on the
  // shoulders' slope well short of their corners: any wider and its edge stood in the air.)
  const COLLAR = form([
    [0.2262, 0.0116, 0.0098, 0.0132, 2, 0, 0],
    [0.2249, 0.0137, 0.0116, 0.0152, 2, 0, 0],
    ...[0.2232, 0.222, 0.2208, 0.2196, 0.2184, 0.2169, 0.215, 0.21, 0.205].map((y): FormRow => {
      const r = trunkRow(y - 0.0008, 0.0017);
      return [y, Math.max(0.0154, r[1]!), Math.max(0.0126, r[2]!), Math.max(0.0162, r[3]!), r[4]!, 0, 0];
    }),
  ]);
  if (!far) {
    const top = 0.2262;
    const n = near ? 14 : 8;
    const rows = near ? [1, 0.74, 0.46, 0.2, 0, -0.09] : [1, 0.45, 0];
    sheet(b, {
      rows,
      cols: Array.from({ length: n + 1 }, (_, k) => 0.44 + ((Math.PI * 2 - 0.88) * k) / n),
      at: (a, v) => {
        // How far down it falls: over the blades behind, short on the shoulder, and to a point before.
        const from = Math.min(a, Math.PI * 2 - a);
        const low = 0.2203 - 0.0036 * ease(1.8, 2.6, from) - 0.0089 * bump((from - 0.58) / 0.72);
        const y = low + (top - low) * v;
        // (Behind it lies over the coat's back, before on the lapels. Under its edge, the last of it, it turns in and down
        // to the coat: a line of shade there, and no air.)
        const lift = 0.0016 * ease(2, 2.5, from) + 0.0018 * ease(1.3, 1, from) * ease(0.2212, 0.217, y);
        if (v < 0) return onBody(a, y - 0.0007, 0.0013 + lift);
        const p = ringPoint(formAt(COLLAR, y), a, 1, lift);
        p[1] = y;
        return p;
      },
      step: 0.04,
      foot: 0,
      face: (i) => (rows[i]! <= 0 ? shaded(cloth, 0.5) : trim),
    });
  }
  b.rigAt = null;
  if (!far)
    for (const side of [1, -1] as const) {
      // A cuff turned back at each wrist, round whatever sleeve is under it.
      const fine = b.fine;
      b.fine = 1;
      const rows: [number, number, number][] = [
        [0.1462, 0.0056, 0.0059],
        [0.1452, 0.0065, 0.0068],
        [0.1366, 0.0063, 0.0066],
        [0.1354, 0.0049, 0.0052],
      ];
      b.lathe({
        rows: rows.slice(near ? 0 : 1).map(([y, rx, rz]) => ({ y, rx, rz })),
        seg: near ? 10 : 5,
        rig: side > 0 ? RIG.forearmL : RIG.forearmR,
        warp: (p) => [p[0] + side * armMiddle(p[1]), p[1], p[2] + 0.0009],
        face: () => trim,
      });
      b.fine = fine;
    }
}

/** A ribbon tied in the hair, above the brow and a little to one side (it rides the head). */
function bow(b: RigBuilder): void {
  const c: V3 = [-0.0104, 0.2632, 0.0066];
  for (const s of [1, -1])
    b.nub([c[0] + 0.0037 * s, c[1] + 0.0008 - 0.0007 * s, c[2]], [0.0037, 0.0028, 0.0021], cloth);
  b.nub(c, [0.0017, 0.002, 0.0023], shaded(cloth, 0.85));
}

/** The wedding's flowers, in their own colors (never the cloth's tint). */
const BRIDAL = [0xf7f1e6, 0xf2b8c6, 0xf6d36b, 0xe98fa6, 0xffffff];

const flower = (i: number, rig?: Rig): Channel => ({
  ...fixed(BRIDAL[i % BRIDAL.length]!, rig),
  surface: SURFACE.flowers,
});

const sprig = (rig?: Rig): Channel => ({ ...fixed(0x6f9a4a, rig), surface: SURFACE.leaf });

/** A crown of little flowers and leaves round the head, at the hat's band. */
export function crown(b: RigBuilder): void {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c: V3 = [
      Math.sin(a) * (HAT_RX + 0.0008),
      HAT_Y + 0.0012 + Math.cos(a) * 0.0014,
      HAT_CZ + Math.cos(a) * (HAT_RZ + 0.0008),
    ];
    if (i % 3 === 2) b.nub(c, [0.0031, 0.002, 0.0031], sprig());
    else b.nub(c, [0.0039, 0.0032, 0.0039], flower(i));
  }
}

/** A posy held in the right hand: a twist of stems out of the fist and a dome of flowers. */
function bouquet(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  const top: V3 = [hx + 0.001, hy + 0.012, hz + 0.026];
  b.tube([[hx, hy - 0.004, hz - 0.002], top], [0.003, 0.0058], 5, sprig(arm));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.nub(
      [
        top[0] + Math.sin(a) * 0.0075,
        top[1] + 0.003 + Math.cos(a) * 0.004,
        top[2] + 0.003 - Math.cos(a) * 0.004,
      ],
      [0.0058, 0.005, 0.0058],
      flower(i, arm),
    );
  }
  b.nub([top[0], top[1] + 0.0062, top[2] + 0.0052], [0.0062, 0.0054, 0.0062], flower(1, arm));
}

/** A flower in the buttonhole, high on the left of the chest. */
function buttonhole(b: RigBuilder): void {
  b.nub(onBody(0.56, 0.2035, 0.0032), [0.0034, 0.0034, 0.0024], flower(3));
  b.nub(onBody(0.5, 0.1995, 0.0026), [0.0022, 0.0015, 0.0014], sprig());
}

/**
 * Whether something is worn on the head (a hat, a bow, goggles, a hood, a crown of flowers). It
 * turns with the head, and it is drawn with the head's matrix (`ResidentLook.headScale`, then
 * `hatScale` about `HAT_SEAT`), so it sits on a child's bigger head as it does on a grown one.
 */
export function ridesHead(kind: ExtraKind): boolean {
  return (
    kind.startsWith('hat:') || kind === 'bow' || kind === 'goggles' || kind === 'hood' || kind === 'crown'
  );
}

/**
 * A look's head in its body's frame, written to `out`: the head's own scale about the neck
 * (`RIG_PIVOTS[RIG.head]`). The game draws a head with the body's matrix times this.
 */
export function headMatrix(look: Pick<ResidentLook, 'headScale'>, out = new Matrix4()): Matrix4 {
  const [px, py, pz] = RIG_PIVOTS[RIG.head];
  const [sx, sy, sz] = look.headScale;
  // T(p) S T(-p), written out.
  return out.set(sx, 0, 0, px - sx * px, 0, sy, 0, py - sy * py, 0, 0, sz, pz - sz * pz, 0, 0, 0, 1);
}

/**
 * What a look wears on its head (`ridesHead`) in its body's frame, written to `out`: the head's
 * matrix, and the hat's room over the hair about `HAT_SEAT`.
 */
export function hatMatrix(look: Pick<ResidentLook, 'headScale' | 'hatScale'>, out = new Matrix4()): Matrix4 {
  const [hx, hy, hz] = HAT_SEAT;
  const [sx, sy, sz] = look.hatScale;
  headMatrix(look, out);
  return out.multiply(
    HAT_ROOM_AT.set(sx, 0, 0, hx - sx * hx, 0, sy, 0, hy - sy * hy, 0, 0, sz, hz - sz * hz, 0, 0, 0, 1),
  );
}

const HAT_ROOM_AT = new Matrix4();

/** Geometry for something worn on top of the body (an apron, a scarf, a hat, a satchel...). */
export function extraGeometry(kind: ExtraKind, detail: ResidentDetail = 'full'): BufferGeometry {
  const b = new RigBuilder();
  // Hats, goggles, bows and hoods ride the head and turn with it.
  if (ridesHead(kind)) b.baseRig = RIG.head;
  // The simple level of detail (far folk) keeps the silhouette with half the slices.
  if (detail === 'near') {
    // The near level's make, wrapping the near torso.
    b.fine = 2;
    making.near = true;
  } else if (detail !== 'full') {
    b.segScale = 0.5;
    // P9E0: far folk have rigid limbs, so what they hold or wear on a forearm or shin rides the whole limb.
    b.rigidJoints = true;
  }
  try {
    wear(b, kind);
  } finally {
    making.near = false;
  }
  return b.build(0.3);
}

function wear(b: RigBuilder, kind: ExtraKind): void {
  if (kind === 'apron') apron(b);
  else if (kind === 'bow') bow(b);
  else if (kind === 'coat') coat(b);
  else if (kind === 'kerchief') kerchief(b);
  else if (kind === 'overalls') overalls(b);
  else if (kind === 'skirt') skirt(b);
  else if (kind === 'scarf') scarf(b);
  else if (kind === 'satchel') satchel(b);
  else if (kind === 'longscarf') longScarf(b);
  else if (kind === 'goggles') goggles(b);
  else if (kind === 'lute') lute(b);
  else if (kind === 'shawl') shawl(b);
  else if (kind === 'sling') sling(b);
  else if (kind === 'cloak') cloak(b);
  else if (kind === 'hood') hood(b);
  else if (kind === 'sack') sack(b);
  else if (kind === 'lantern') lantern(b);
  else if (kind === 'staff') staff(b);
  else if (kind === 'pole') pole(b);
  else if (kind === 'crown') crown(b);
  else if (kind === 'bouquet') bouquet(b);
  else if (kind === 'buttonhole') buttonhole(b);
  else hat(b, kind.slice(4) as HatKind);
}
