// What villagers wear over the body: skirts, aprons, coats, scarves, hats and what is slung on a back, each a mesh of
// its own in its own color, cut on the figure's forms (figureForm.ts).
import { type V3 } from '../geometry';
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
  cloth,
  ease,
  fixed,
  type Form,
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
// What wraps the trunk is a lathe with the torso's own slices (a face square to the front; the far
// figure's six), its rings laid on `TORSO` grown by the garment's own allowance, so a shell never
// dips inside the body or the shell under it: the body, then, each a little further out, a skirt, a
// coat, an apron or a bib, a shawl. A hem hangs on the tail group, which sways it with the walk.

const FRONTED = -Math.PI / TORSO_SEG;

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
 * Broad folds in hanging cloth, `n` round, as geometry at the near level: the cloth swells and
 * draws in by `amp` of its reach at a height (0 where it is gathered). The full level shades them
 * instead (`foldShade`); far folk go without.
 */
const folds =
  (b: RigBuilder, n: number, amp: (y: number) => number) =>
  (p: V3, a: number): V3 => {
    if (b.fine < 2) return p;
    const k = 1 + amp(p[1]) * Math.cos(n * a);
    return [p[0] * k, p[1], p[2] * k];
  };

/** The full level's folds: every other slice a shade darker, below the gathers. */
const foldShade = (b: RigBuilder, ch: Channel, front: number): Channel =>
  b.fine === 1 && b.segScale >= 1 && Math.round((front * TORSO_SEG) / (Math.PI * 2)) % 2 !== 0
    ? shaded(ch, 0.92)
    : ch;

/** Below this a hem hangs free of the hips: the tail group sways it (rig.ts, the shader's line). */
const hemRig = (p: V3, rig: Rig): Rig => (rig === RIG.none && p[1] < RIG_HEM_Y ? RIG.tail : rig);

/**
 * A skirt's form: a waistband on the waist, close over the hips (the hands hang just outside them),
 * then full from the thigh to the ankle and turned in at the hem. `SKIRT_BAND` is the band's rings.
 */
const SKIRT_ROWS: FormRow[] = [
  [0.168, 0.0247, 0.0168, 0.0132, 2.2, 0, 0],
  [0.1625, 0.0254, 0.0174, 0.0142, 2.2, 0, 0],
  [0.159, 0.0254, 0.0172, 0.0146, 2.2, 0, 0],
  [0.148, 0.0275, 0.0184, 0.0188, 2.2, 0, 0],
  [0.138, 0.0289, 0.0198, 0.0212, 2.1, 0, 0],
  [0.122, 0.0303, 0.0224, 0.0238, 2.05, 0, 0],
  [0.104, 0.0323, 0.025, 0.0262, 2, 0, 0],
  [0.08, 0.0347, 0.0278, 0.0286, 2, 0, 0],
  [0.037, 0.0378, 0.0314, 0.0316, 2, 0, 0],
  [0.0362, 0.0354, 0.029, 0.0292, 2, 0, 0],
];

const SKIRT_FORM = form(SKIRT_ROWS);

/** Where a skirt's folds begin: they deepen from the hips to the knee. */
/**
 * A skirt's own folds, five round so each has four vertices at the near level (seven aliased
 * into ripples too fine to read): broad and deep from the hip down.
 */
const SKIRT_FOLDS = 5;

const skirtFoldDepth = (y: number): number => 0.12 * (1 - ease(0.06, 0.15, y));

/**
 * The skirt's folds in shade too: its ten slices fall alternately on a fold's crest and in its
 * hollow (five folds), so every other slice is a shade darker from the band down; at the near
 * level that lays the shadow in the hollows the geometry makes, at the full level it is the folds.
 */
function skirtFoldShade(b: RigBuilder, a: number): Channel {
  if (b.segScale < 1 || Math.round((a * TORSO_SEG) / (Math.PI * 2)) % 2 === 0) return cloth;
  return shaded(cloth, 0.89);
}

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

/**
 * An apron: a bib on the chest, a skirt that hangs from the waist over the thighs or the skirt in a
 * few soft folds, ties round the waist in a bow behind, and a loop round the neck.
 */
function apron(b: RigBuilder): void {
  const edge = shaded(cloth, 0.88);
  const top = 0.2045;
  // The bib lies over a coat's waist (0.0026 off the body) when a baker wraps up for winter.
  panel(b, top, 0.1735, 0.52, 0.0029, cloth, 4);
  b.rigAt = hemRig;
  const ys = [0.174, 0.166, 0.159, 0.148, 0.138, 0.122, 0.104, 0.086, 0.076];
  // Cut finer round than the trunk (twenty slices) so its front carries three soft folds at the
  // near level (and their shade at the full), and its lower corners round up off the hem.
  // Its folds only stand out from where it hangs (never in toward a coat under it).
  const depth = (y: number): number => 0.09 * (1 - ease(0.08, 0.15, y));
  const rounded = (p: V3, a: number): V3 => {
    const k = b.fine > 1 ? 1 + depth(p[1]) * 0.5 * (1 + Math.cos(9 * a)) : 1;
    const q: V3 = [p[0] * k, p[1], p[2] * k];
    const t = Math.max(0, Math.min(1, (Math.abs(a) - 0.5) / 0.6));
    return [q[0], q[1] + 0.013 * t * t * (1 - ease(0.076, 0.1, q[1])), q[2]];
  };
  garment(
    b,
    // Outside a coat's skirts by a fold's depth, so a baker in a winter coat keeps it under: the coat
    // stands forward toward its hem (`coat`), so the apron does too, a little more.
    ys.map((y, i) => {
      const r = overSkirt(y, 0.0038);
      r[2] = r[2]! + [0, 0, 0, 0.0002, 0.001, 0.003, 0.0044, 0.004, 0.0034][i]!;
      return r;
    }),
    (i, a) => (Math.abs(a) < 1.1 ? (i === ys.length - 2 ? edge : foldShade(b, cloth, a)) : null),
    rounded,
    20,
  );
  b.rigAt = null;
  // The ties round the waist, with their bow at the back and its two ends hanging.
  garment(b, [trunkRow(0.1676, 0.0022), trunkRow(0.1638, 0.0022)], (_i, a) =>
    Math.abs(a) < 1.05 ? null : edge,
  );
  const back = formAt(TORSO, 0.1655)[3]! + 0.0042;
  for (const s of [1, -1]) b.nub([s * 0.0042, 0.1662, -back], [0.0042, 0.0024, 0.0017], edge);
  b.nub([0, 0.1658, -back - 0.0004], [0.0018, 0.0021, 0.0016], shaded(cloth, 0.8));
  if (b.segScale >= 1)
    for (const s of [1, -1])
      ribbon(
        b,
        [
          [s * 0.0012, 0.1645],
          [s * 0.0036, 0.156],
          [s * 0.0052, 0.1505],
        ],
        0.0026,
        0.0024,
        () => edge,
        true,
      );
  // The loop round the neck: a strap lying up the chest from each corner of the bib, to where it
  // goes under the neckerchief or the scarf (everyone wears one; nothing pokes through it). Far folk
  // go without: the bib and the skirt are the apron from there.
  if (b.segScale < 1) return;
  const corner = onBody(0.52, top, 0.0029)[0];
  for (const s of [1, -1])
    ribbon(
      b,
      [
        [s * 0.0118, 0.2192],
        [s * 0.0128, 0.2165],
        [s * 0.0146, 0.2115],
        [s * 0.0168, 0.2075],
        [s * (corner - 0.0018), top],
      ],
      0.0032,
      0.0017,
      () => edge,
    );
}

/**
 * The folk's neckerchief: a rolled band low on the neck, lying on the collarbones, its point down the
 * chest under a knot at the throat (the folk's color reads there from afar), its back on the upper back.
 */
function kerchief(b: RigBuilder): void {
  garment(
    b,
    [trunkRow(0.2234, 0.0013), trunkRow(0.2216, 0.0021), trunkRow(NECK_FOOT - 0.0004, 0.0016)],
    (i) => (i === 1 ? shaded(cloth, 0.93) : cloth),
  );
  // Its point down the back, and the one in front over the collar's leaves, each laid on the body in strips
  // (one flat triangle over a round back came through it in teeth).
  b.shadeAs(bodyNormal);
  const n = b.fine > 1 ? 5 : 1;
  const point = (back: boolean, half: number, top: number, tip: V3, lift: number): void => {
    const out: V3 = [0, 0.2, back ? -1 : 1];
    const at = (t: number, k: number): V3 => {
      const x = tip[0] * t + k * half * (1 - t);
      const y = top - 0.0006 * k * k + (tip[1] - top) * t;
      return onChest(x, y, lift, back);
    };
    for (let i = 0; i < n; i++)
      for (const s of [1, -1]) {
        const [t0, t1] = [i / n, (i + 1) / n];
        const ch = shaded(cloth, back ? 0.9 : s > 0 ? 1 : 0.94);
        b.quad(at(t0, 0), at(t0, s * 0.5), at(t1, s * 0.5), at(t1, 0), ch, out);
        b.quad(at(t0, s * 0.5), at(t0, s), at(t1, s), at(t1, s * 0.5), ch, out);
      }
  };
  point(true, 0.0128, NECK_FOOT - 0.0009, [0, 0.2085, 0], 0.0022);
  point(false, 0.0118, NECK_FOOT - 0.0009, [0.0006, 0.2062, 0], 0.0028);
  b.shadeAs(null);
  b.nub(onChest(0.0012, NECK_FOOT - 0.0019, 0.0036), [0.0026, 0.0022, 0.0018], shaded(cloth, 0.86));
}

/** The roll of a scarf wound round the neck, low on it and down onto the collarbones. */
function scarfRoll(b: RigBuilder): void {
  garment(
    b,
    [
      trunkRow(0.2244, 0.0016),
      trunkRow(0.2232, 0.0036),
      trunkRow(0.2214, 0.0044),
      trunkRow(NECK_FOOT - 0.0002, 0.0034),
      trunkRow(NECK_FOOT - 0.0014, 0.0013),
    ],
    (i) => (i === 2 ? shaded(cloth, 0.9) : i === 0 ? shaded(cloth, 0.95) : cloth),
  );
}

/** A scarf: wound round the neck, one end down the chest (on the tail group, so it stirs). */
function scarf(b: RigBuilder): void {
  scarfRoll(b);
  const end = onRig(cloth, RIG.tail);
  ribbon(
    b,
    [
      [0.0072, NECK_FOOT - 0.0016],
      [0.0082, 0.212],
      [0.0086, 0.2015],
      [0.0086, 0.1965],
      [0.0086, 0.1935],
    ],
    0.0078,
    0.0036,
    (i) => (i === 3 ? shaded(end, 0.82) : end),
  );
}

/** A long knitted scarf: wound at the neck, one long end in front and one thrown over the shoulder, striped at the ends. */
function longScarf(b: RigBuilder): void {
  scarfRoll(b);
  const end = onRig(cloth, RIG.tail);
  const stripe: Channel = { ...fixed(0xf1ead8, RIG.tail), surface: SURFACE.cloth };
  ribbon(
    b,
    [
      [0.0072, NECK_FOOT - 0.0016],
      [0.0082, 0.212],
      [0.009, 0.195],
      [0.0094, 0.178],
      [0.0094, 0.1725],
      [0.0094, 0.167],
      [0.0094, 0.1615],
    ],
    0.0084,
    0.0036,
    (i) => (i === 3 || i === 5 ? stripe : end),
  );
  ribbon(
    b,
    [
      [-0.0085, NECK_FOOT - 0.0012],
      [-0.0094, 0.2125],
      [-0.0102, 0.195],
      [-0.0106, 0.177],
      [-0.0106, 0.1715],
      [-0.0106, 0.166],
      [-0.0106, 0.1605],
    ],
    0.0084,
    0.0034,
    (i) => (i === 3 || i === 5 ? stripe : end),
    true,
  );
}

/**
 * The shoulders' allowance: a mantle's rings from the neck's foot over the slope and the arms' caps
 * (the caps stand out to 0.039 from the middle), so a shawl or a cloak falls from them.
 */
const MANTLE: FormRow[] = [
  [NECK_FOOT - 0.0004, 0.0162, 0.011, 0.0136, 2.1, 0, 0],
  [0.2184, 0.0252, 0.0142, 0.0156, 2.2, 0, 0],
  [0.2166, 0.0334, 0.017, 0.0168, 2.3, 0, 0],
  [0.2136, 0.0393, 0.0196, 0.0182, 2.3, 0, 0],
  [0.2078, 0.0412, 0.0218, 0.019, 2.2, 0, 0],
];

/** A knitted shawl over the shoulders, pinned at the chest, its point down the back. */
function shawl(b: RigBuilder): void {
  const low: FormRow = [0.1885, 0.0416, 0.0236, 0.0202, 2.1, 0, 0];
  garment(b, [...MANTLE, [0.197, 0.0416, 0.023, 0.0198, 2.15, 0, 0], low], (i) =>
    i === 5 ? shaded(cloth, 0.84) : i === 2 ? shaded(cloth, 0.93) : cloth,
  );
  // The point down the back and the crossed ends in front, from the lowest ring.
  const edge = shaded(cloth, 0.84);
  const ring = (a: number): V3 => {
    const p = ringPoint(low, a);
    p[1] = low[0];
    return p;
  };
  const backTip = onChest(0, 0.168, 0.0024, true);
  const frontTip = onChest(0, 0.1795, 0.0034);
  for (const s of [1, -1]) {
    b.tri(ring(Math.PI), ring(Math.PI - s * 0.63), backTip, edge, [s * 0.2, 0, -1]);
    b.tri(ring(0), ring(s * 0.34), frontTip, edge, [s * 0.2, 0, 1]);
  }
  b.nub(onChest(0, 0.1845, 0.0042), [0.0026, 0.0026, 0.0015], fixed(palette.mustard));
}

/**
 * The raiders' storybook cloak: a mantle over the shoulders and a cape behind them to the knee,
 * clear of the arms and open in front. Its hem is on the tail group.
 */
function cloak(b: RigBuilder): void {
  const rows: FormRow[] = [
    ...MANTLE,
    [0.19, 0.0418, 0.0232, 0.0202, 2.15, 0, -0.0008],
    [0.15, 0.0428, 0.0262, 0.0272, 2.1, 0, -0.0015],
    [0.11, 0.0434, 0.0288, 0.0336, 2, 0, -0.0015],
    [0.074, 0.0436, 0.03, 0.0366, 2, 0, -0.0015],
  ];
  const behind = (a: number): boolean => Math.abs(a) > 1.5;
  b.rigAt = hemRig;
  garment(b, rows, (i, a) => (i < 4 || behind(a) ? (i === 6 ? shaded(cloth, 0.86) : cloth) : null));
  // Its lining, seen from the front past the arms.
  if (b.segScale >= 1) {
    const lining = shaded(cloth, 0.55);
    const at = (i: number, j: number): V3 => {
      const p = ringPoint(rows[i]!, (j / TORSO_SEG) * Math.PI * 2 + FRONTED);
      p[1] = rows[i]![0];
      return p;
    };
    for (let i = 4; i < rows.length - 1; i++)
      for (let j = 0; j < TORSO_SEG; j++) {
        const a = (j / TORSO_SEG) * Math.PI * 2;
        if (!behind(a > Math.PI ? a - Math.PI * 2 : a)) continue;
        const mid = at(i, j);
        b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), lining, [-mid[0], 0, -mid[2]]);
      }
  }
  b.rigAt = null;
  b.nub(onChest(0, 0.2165, 0.004), [0.0026, 0.0026, 0.0016], fixed(BRASS));
}

/**
 * A deep hood (it rides the head): over the hair and down to the shoulders, open at the face
 * under a brow that overhangs it, a soft point at the back.
 */
function hood(b: RigBuilder): void {
  // Deep enough behind for a knot of hair.
  const c: V3 = [0, 0.2488, -0.0016];
  const r: V3 = [0.0198, 0.0236, 0.0236];
  // Its slices as they are made (far folk get half), a face square to the front.
  const n = b.segScale < 1 ? 6 : 12;
  b.ellipsoid(
    c,
    r,
    12,
    4,
    (_x, ny, nz) => (ny < 0.45 && nz > 0.5 ? null : ny < 0.8 && nz > 0.5 ? shaded(cloth, 0.86) : cloth),
    Math.PI / n,
    0,
    2.1,
  );
  // The cowl, from the cheeks down onto the shoulders.
  const y = c[1] + r[1] * Math.cos(2.1);
  const k = Math.sin(2.1);
  b.lathe({
    rows: [
      { y, rx: r[0] * k, rz: r[2] * k },
      { y: 0.2205, rx: 0.0208, rz: 0.0196 },
      { y: 0.2168, rx: 0.0306, rz: 0.0198 },
    ],
    seg: 12,
    cz: c[2],
    phase: -Math.PI / n,
    face: (i, j) => {
      const a = (j / n) * Math.PI * 2;
      return i === 0 && Math.abs(a > Math.PI ? a - Math.PI * 2 : a) < 0.8 ? null : cloth;
    },
  });
  b.tube(
    [
      [0, 0.2675, -0.0145],
      [0, 0.2625, -0.0262],
      [0, 0.2535, -0.0305],
    ],
    [0.0056, 0.0036, 0],
    4,
    cloth,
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

/** A bag on a strap across the body: the strap from the left shoulder, the bag behind the right hip. */
function satchel(b: RigBuilder): void {
  const strap = fixed(LEATHER_DARK);
  const lift = 0.0021;
  const [front, back] = overLeftShoulder(-0.0262, 0.152, -0.017, 0.15, lift);
  const side = trunkRow(0.146, lift + 0.0026);
  front.unshift([-side[1], 0.146, 0.004], [-side[1] + 0.0004, 0.142, -0.008]);
  front.reverse();
  const r = (pts: V3[]): number[] => pts.map(() => 0.0016);
  b.tube(front, r(front), 4, strap);
  b.tube(back, r(back), 4, strap);
  const z = -formAt(TORSO, 0.13)[3]! - 0.0012;
  b.box(-0.031, 0.112, z - 0.0105, -0.0105, 0.14, z, cloth);
  b.box(-0.0318, 0.131, z - 0.0115, -0.0097, 0.1408, z + 0.0004, strap);
  b.nub([-0.0208, 0.1302, z - 0.0118], [0.0019, 0.0019, 0.0009], fixed(BRASS));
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
 * A skirt. It hangs from a waistband on the waist, lies close over the hips and flares
 * from the thigh to the ankle in a few broad folds (geometry at the near level, shade at the full),
 * turned in at the hem. Its wearer's legs take its color (`ResidentLook.legs`), so a knee that
 * comes through the hem on a stride reads as the cloth moving.
 */
function skirt(b: RigBuilder): void {
  b.rigAt = hemRig;
  garment(
    b,
    SKIRT_ROWS,
    (i, a) =>
      i <= 1
        ? shaded(cloth, i === 0 ? 0.9 : 0.84)
        : i >= SKIRT_ROWS.length - 2
          ? shaded(cloth, 0.6)
          : skirtFoldShade(b, a),
    folds(b, SKIRT_FOLDS, skirtFoldDepth),
  );
  b.rigAt = null;
}

/**
 * overalls. The body's own legs are the trousers (their cloth is the legs' tint), so this
 * is what goes over the shirt: a bib with a pocket, a band over the belt, straps that cross behind.
 */
function overalls(b: RigBuilder): void {
  const top = 0.2035;
  const lift = 0.0018;
  panel(b, top, 0.1665, 0.5, lift, cloth, 4);
  // The pocket, in the middle of the bib, of its own cloth a shade darker, its hem a shade more.
  panel(b, 0.1935, 0.1815, 0.24, lift + 0.0006, shaded(cloth, 0.88), 1);
  panel(b, 0.1935, 0.1925, 0.24, lift + 0.0007, shaded(cloth, 0.78), 1);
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
    b.nub(onBody(s * 0.48, top - 0.003, lift + 0.0008), [0.0017, 0.0017, 0.001], fixed(BRASS));
  }
}

/**
 * A coat. The body wears its sleeves and its front (the look gives the body the coat's color
 * and long sleeves); this is the rest of it: skirts from above the belt to the thigh (the hem on
 * the tail group), a stand collar, lapels and three dark buttons. The skirts lie close over the
 * hips (a coat over a skirt is a shell on it) and fall straight to the hem; the lapels open down to
 * the top button.
 */
function coat(b: RigBuilder): void {
  const trim = shaded(cloth, 0.8);
  b.rigAt = hemRig;
  // Out of the body's own front (the shirt is the coat's color) with no lip at its top, close
  // over the waist, then the skirts over the hips to the hem.
  // The skirts stand off more toward the hem, room for a knee coming forward on a stride.
  // [height, off all round, more in front]
  const skirts: [number, number, number][] = [
    [0.148, 0.0016, 0],
    [0.138, 0.0018, 0.001],
    [0.122, 0.0022, 0.003],
    [0.104, 0.0026, 0.0042],
    [0.095, 0.0027, 0.0044],
  ];
  const rows = [
    trunkRow(0.186, 0.0003),
    trunkRow(0.168, 0.0027),
    trunkRow(0.159, 0.0028),
    ...skirts.map(([y, off, fore]): FormRow => {
      const r = overSkirt(y, off);
      r[2] = r[2]! + fore;
      return r;
    }),
  ];
  // The fronts meet down to the waist and part below it in a narrow inverted V (`coatFronts`), so a
  // stride shows a little of the legs and the lining between them and never a knee through the cloth.
  const OPEN = 3;
  const fine = b.segScale >= 1;
  const parted = (i: number, a: number): boolean => fine && i >= OPEN && Math.abs(a) < 0.4;
  garment(b, rows, (i, a) => (parted(i, a) ? null : i === rows.length - 2 ? shaded(cloth, 0.86) : cloth));
  if (fine) {
    const lining = shaded(cloth, 0.5);
    const f = form(rows);
    const at = (i: number, j: number): V3 => {
      const y = rows[i]![0];
      const p = ringPoint(formAt(f, y), (j / TORSO_SEG) * Math.PI * 2 + FRONTED, 1, -0.0003);
      p[1] = y;
      return p;
    };
    // At the full level only the hem's band is lined: that is all of the inside the play camera sees.
    for (let i = b.fine > 1 ? OPEN : rows.length - 2; i < rows.length - 1; i++)
      for (let j = 0; j < TORSO_SEG; j++) {
        const a = (j / TORSO_SEG) * Math.PI * 2;
        if (parted(i, a > Math.PI ? a - Math.PI * 2 : a)) continue;
        const mid = at(i, j);
        b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), lining, [-mid[0], 0, -mid[2]]);
      }
    coatFronts(b, f, rows[OPEN]![0], rows[rows.length - 1]![0], lining);
  }
  b.rigAt = null;
  garment(
    b,
    [trunkRow(0.2238, 0.0021), trunkRow(0.2216, 0.0024), trunkRow(NECK_FOOT - 0.0004, 0.0016)],
    (i, a) => (Math.abs(a) < 0.45 ? null : i === 0 ? shaded(trim, 0.9) : trim),
  );
  b.shadeAs(bodyNormal);
  const lift = 0.0016;
  for (const s of [1, -1]) {
    b.quad(
      onBody(s * 0.2, NECK_FOOT - 0.0012, lift),
      onBody(s * 0.72, 0.2178, lift),
      onBody(s * 0.46, 0.2035, lift),
      onBody(s * 0.1, 0.2025, lift),
      trim,
      [s * 0.3, 0.2, 1],
    );
    b.tri(
      onBody(s * 0.1, 0.2025, lift),
      onBody(s * 0.46, 0.2035, lift),
      onBody(s * 0.06, 0.1875, lift),
      trim,
      [s * 0.3, 0, 1],
    );
  }
  b.shadeAs(null);
  const button = fixed(0x2f2a26);
  for (const y of [0.1855, 0.177]) b.nub(onBody(0, y, 0.0018), [0.0017, 0.0017, 0.001], button);
  const sk = trunkRow(0.163, 0.0028);
  b.nub([0, 0.163, sk[2]! + 0.0006], [0.0017, 0.0017, 0.001], button);
}

/**
 * A coat's two fronts below the waist, over the slice the skirts leave open: each from under
 * the cloth beside it to an edge that crosses the middle a little at the top (the wearer's left over
 * the right) and stands off it at the hem, so the parting is a narrow inverted V with the lining
 * just showing, and the hem stays level.
 */
function coatFronts(b: RigBuilder, f: Form, top: number, hem: number, lining: Channel): void {
  const rowsN = b.fine > 1 ? 6 : 2;
  const cols = b.fine > 1 ? 3 : 2;
  const under = Math.PI / TORSO_SEG + 0.06;
  for (const s of [1, -1] as const) {
    const lift = s > 0 ? 0.0004 : 0.0001;
    const inner = lining;
    const at = (i: number, k: number, inside: boolean): V3 => {
      const u = i / rowsN;
      const y = top + (hem - top) * u;
      const edge = s * (-0.05 + 0.2 * u);
      const v = k / cols;
      const a = s * under + (edge - s * under) * v;
      const l = inside ? lift * v - 0.0003 : -0.0002 + (lift + 0.0002) * v;
      const p = ringPoint(formAt(f, y), a, 1, l);
      p[1] = y;
      return p;
    };
    for (let i = 0; i < rowsN; i++)
      for (let k = 0; k < cols; k++) {
        const out = at(i, k, false);
        const face = i === rowsN - 1 ? shaded(cloth, 0.86) : cloth;
        b.quad(at(i, k, false), at(i, k + 1, false), at(i + 1, k + 1, false), at(i + 1, k, false), face, [
          out[0],
          0,
          out[2],
        ]);
        b.quad(at(i, k, true), at(i, k + 1, true), at(i + 1, k + 1, true), at(i + 1, k, true), inner, [
          -out[0],
          0,
          -out[2],
        ]);
      }
    // The front's edge, a sliver of lining turned to the middle.
    for (let i = 0; i < rowsN; i++) {
      const o0 = at(i, cols, false);
      const o1 = at(i + 1, cols, false);
      const n0 = at(i, cols, true);
      const n1 = at(i + 1, cols, true);
      b.quad(o0, o1, n1, n0, inner, [-s, 0, 0.3]);
    }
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
