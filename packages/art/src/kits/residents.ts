// Residents: the villagers, people from one parametric body (docs/spec/17-presentation.md,
// "Residents on screen"). P9E: a storybook miniature of a person, about 0.27 tall and five heads
// high: a head with hair, a neck, shoulders and a waist, arms that bend at the elbow and end in
// mitten hands, legs that bend at the knee and stand in shoes. Skin, hair and clothes are tinted per
// instance (see rig.ts paint channels), so one body and six heads of hair serve the whole town at
// each level of detail. Hats, aprons, coats and scarves are separate meshes worn on top, by job,
// tier and weather. Who looks like what is `personLook` (people.ts).
import type { BufferGeometry } from 'three';
import { seeded, type V3 } from '../geometry';
import { palette } from '../palette';
import {
  GROW,
  JOINTS,
  jointRing,
  PAINT,
  refine,
  RIG,
  RIG_PIVOTS,
  RigBuilder,
  type Channel,
  type LatheRow,
  type Rig,
} from '../rig';
import { SURFACE } from '../surface';
import { lantern as poleLantern, lute as heldLute, recorder, reedPipe } from './instruments';
import { FOLK_COLORS, personLook, type Beard, type Build, type HairStyle } from './people';
import type { Kit } from './types';

export type SpeciesId = 'badger' | 'fox' | 'hedgehog' | 'mouse' | 'otter' | 'rabbit' | 'squirrel';
/** P6G: `near` is the full figure at a finer make, with the small things only a close look earns. */
export type ResidentDetail = 'full' | 'near' | 'simple' | 'dot';
export type HatKind =
  'baker' | 'beret' | 'bowler' | 'cap' | 'captain' | 'felt' | 'knit' | 'souwester' | 'straw' | 'top' | 'wide';
/**
 * C4E: story characters' signature pieces (a satchel, a long scarf, goggles, a lute, a shawl) and
 * the sling a parent carries a baby in. P9E: a coat's skirts (the body wears its sleeves).
 */
export type ExtraKind =
  | 'apron'
  | 'bouquet'
  | 'bow'
  | 'buttonhole'
  | 'cloak'
  | 'coat'
  | 'crown'
  | 'goggles'
  | 'hood'
  | 'kerchief'
  | 'lantern'
  | 'longscarf'
  | 'lute'
  | 'overalls'
  | 'pole'
  | 'sack'
  | 'satchel'
  | 'scarf'
  | 'shawl'
  | 'skirt'
  | 'sling'
  | 'staff'
  | `hat:${HatKind}`;

/**
 * The sim's seven species ids. P9 (owner, 2026-12-09): the villagers are people and the ids name
 * the seven folk (Hillfolk, Marketfolk, ...); a folk shows only as a neckerchief in its color.
 */
export const SPECIES_IDS: readonly SpeciesId[] = [
  'badger',
  'fox',
  'hedgehog',
  'mouse',
  'otter',
  'rabbit',
  'squirrel',
];
export const HAT_KINDS: readonly HatKind[] = [
  'baker',
  'beret',
  'bowler',
  'cap',
  'captain',
  'felt',
  'knit',
  'souwester',
  'straw',
  'top',
  'wide',
];
export const EXTRA_KINDS: readonly ExtraKind[] = [
  'apron',
  'bouquet',
  'bow',
  'buttonhole',
  'cloak',
  'coat',
  'crown',
  'goggles',
  'hood',
  'kerchief',
  'lantern',
  'longscarf',
  'lute',
  'overalls',
  'pole',
  'sack',
  'satchel',
  'scarf',
  'shawl',
  'skirt',
  'sling',
  'staff',
  ...HAT_KINDS.map((h) => `hat:${h}` as const),
];

interface SpeciesArt {
  /** The folk's color (people.ts FOLK_COLORS): the neckerchief or scarf one of them wears. */
  folk: number;
  /** The head of hair and the beard of the whole figure `residentGeometry` gives this id (stills, tests). */
  style: HairStyle;
  beard: Beard;
}

const INK = 0x2a221c;

/**
 * P9E: what is left of the species tables: each folk's color, and a head for the whole figure that
 * `residentGeometry(id)` returns, so the seven ids between them show every head of hair.
 */
export const SPECIES_ART: Record<SpeciesId, SpeciesArt> = {
  badger: { folk: FOLK_COLORS.badger!, style: 'part', beard: 'beard' },
  fox: { folk: FOLK_COLORS.fox!, style: 'bob', beard: 'none' },
  hedgehog: { folk: FOLK_COLORS.hedgehog!, style: 'curls', beard: 'none' },
  mouse: { folk: FOLK_COLORS.mouse!, style: 'bun', beard: 'none' },
  otter: { folk: FOLK_COLORS.otter!, style: 'crop', beard: 'mustache' },
  rabbit: { folk: FOLK_COLORS.rabbit!, style: 'braid', beard: 'none' },
  squirrel: { folk: FOLK_COLORS.squirrel!, style: 'crop', beard: 'none' },
};

export function isSpecies(id: string): id is SpeciesId {
  return (SPECIES_IDS as readonly string[]).includes(id);
}

// The paints. Skin is the first tint; the second is hair on a head and the legs' cloth on a body.
const skin: Channel = { hex: 0xffffff, paint: PAINT.fur };
const hair: Channel = { hex: 0xffffff, paint: PAINT.furLight };
// V2C: clothes carry the cloth surface id (the resident material reads it later).
const cloth: Channel = { hex: 0xffffff, paint: PAINT.cloth, surface: SURFACE.cloth };
const fixed = (hex: number, rig?: Rig): Channel => ({ hex, ...(rig !== undefined ? { rig } : {}) });
const onRig = (ch: Channel, rig: Rig): Channel => ({ ...ch, rig });
const shaded = (ch: Channel, shade: number): Channel => ({ ...ch, shade: (ch.shade ?? 1) * shade });

const SHOE = 0x4a3627;
const BELT = 0x5a3f2a;
const BRASS = 0xc9a24a;
const BONE = 0xefe6d2;

// ------------------------------------------------------------------------- P9E: the human figure
// Figure space: feet at y 0, facing +z, +x the figure's left. An adult stands 0.27 to the crown (as
// the folk always did, so doors, benches and props keep their fit) and is five heads tall: chin at
// 0.212, shoulders at 0.196, elbows 0.15, wrists 0.114, hips 0.118, knees 0.064. The joints are
// RIG_PIVOTS (rig.ts), which the shader keeps a copy of.

const SHOULDER_X = RIG_PIVOTS[RIG.armL][0];
const HIP_X = RIG_PIVOTS[RIG.legL][0];
/** The crown of the skull (hair and hats sit on it) and the underside of the chin. */
const CROWN_Y = 0.2685;
const CHIN_Y = 0.2122;

/** A lathe's radii at a height (linear between its rings), so pieces can hug it. */
function rowsAt(rows: LatheRow[], y: number): [number, number] {
  if (y >= rows[0]!.y) return [rows[0]!.rx, rows[0]!.rz];
  for (let i = 0; i < rows.length - 1; i++) {
    const hi = rows[i]!;
    const lo = rows[i + 1]!;
    if (y <= hi.y && y >= lo.y) {
      const u = (y - lo.y) / (hi.y - lo.y);
      return [lo.rx + (hi.rx - lo.rx) * u, lo.rz + (hi.rz - lo.rz) * u];
    }
  }
  return [0, 0];
}

const smoother = (rows: LatheRow[]): LatheRow[] =>
  refine(
    rows.map((r) => [r.y, r.rx, r.rz]),
    2,
    [1, 2],
    (r) => r[1] === 0 && r[2] === 0,
  ).map(([y, rx, rz]) => ({ y: y!, rx: rx!, rz: rz! }));

/** The torso's slices, and its rings from under the jaw down: a neck, sloping shoulders, a chest, a waist, hips. */
const TORSO_SEG = 10;
const TORSO_ROWS: LatheRow[] = [
  { y: 0.215, rx: 0.0092, rz: 0.0098 },
  { y: 0.2045, rx: 0.0102, rz: 0.0106 },
  { y: 0.2015, rx: 0.021, rz: 0.0155 },
  { y: 0.1985, rx: 0.035, rz: 0.021 },
  { y: 0.193, rx: 0.0425, rz: 0.0248 },
  { y: 0.182, rx: 0.0422, rz: 0.027 },
  { y: 0.166, rx: 0.038, rz: 0.0256 },
  { y: 0.15, rx: 0.0338, rz: 0.0236 },
  { y: 0.145, rx: 0.0342, rz: 0.024 },
  { y: 0.126, rx: 0.0388, rz: 0.0262 },
  { y: 0.113, rx: 0.035, rz: 0.0185 },
  { y: 0.104, rx: 0, rz: 0 },
];
/** The waist: shirts end and trousers, skirts and aprons begin. */
export const WAIST_Y = 0.15;

/** P6G: the near level's torso, twice the rings on a smooth curve through the full level's. */
const TORSO_ROWS_NEAR = smoother(TORSO_ROWS);
/** P6G: set while a near piece is built, so what wraps the body wraps the smooth one. */
let nearMake = false;

/** The torso's radii at a height (linear between rings), so clothes can wrap it. */
export function torsoAt(y: number): [number, number] {
  return rowsAt(nearMake ? TORSO_ROWS_NEAR : TORSO_ROWS, y);
}

/** Rings that hug the torso between two heights, `off` outside it (a waistcoat, overalls, a shawl). */
function torsoShell(y0: number, y1: number, n: number, off: number, flare = 0): LatheRow[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const y = y0 + (y1 - y0) * u;
    const [rx, rz] = torsoAt(y);
    return { y, rx: rx + off + flare * u, rz: rz + off + flare * u };
  });
}

/**
 * The head: its slices (a vertex at the middle of the face, so the nose has a ridge to sit on), its
 * rings from the crown to the chin, and how far each ring comes forward at the face and draws in at
 * the nape (a jaw and a chin, not an egg).
 */
const HEAD_SEG = 12;
const HEAD_CZ = 0.003;
const HEAD_ROWS: LatheRow[] = [
  { y: CROWN_Y, rx: 0, rz: 0 },
  { y: 0.2645, rx: 0.0138, rz: 0.0152 },
  { y: 0.2565, rx: 0.0214, rz: 0.0236 },
  { y: 0.2485, rx: 0.0242, rz: 0.0264 },
  { y: 0.2405, rx: 0.0247, rz: 0.0268 },
  { y: 0.2315, rx: 0.0232, rz: 0.0256 },
  { y: 0.2235, rx: 0.0195, rz: 0.0232 },
  { y: 0.2165, rx: 0.0135, rz: 0.0182 },
  { y: CHIN_Y, rx: 0, rz: 0 },
];
const HEAD_FRONT = [1, 1, 1, 1, 1, 1.01, 1.05, 1.12, 1];
const HEAD_BACK = [1, 1, 1, 1, 1, 0.97, 0.9, 0.82, 1];
const HEAD_ROWS_NEAR = smoother(HEAD_ROWS);

/** How far a head ring's radius is drawn out at an angle from the front (ring index, may be fractional). */
function headFactor(row: number, ang: number): number {
  const i = Math.min(HEAD_ROWS.length - 2, Math.max(0, Math.floor(row)));
  const u = Math.min(1, Math.max(0, row - i));
  const w = 0.5 + 0.5 * Math.cos(ang);
  const at = (k: number): number => HEAD_BACK[k]! + (HEAD_FRONT[k]! - HEAD_BACK[k]!) * w;
  return at(i) + (at(i + 1) - at(i)) * u;
}

/** The (fractional) ring a height lies on. */
function headRow(y: number): number {
  for (let i = 0; i < HEAD_ROWS.length - 1; i++) {
    const hi = HEAD_ROWS[i]!.y;
    const lo = HEAD_ROWS[i + 1]!.y;
    if (y <= hi && y >= lo) return i + (hi - y) / (hi - lo);
  }
  return y > CROWN_Y ? 0 : HEAD_ROWS.length - 1;
}

/** The angle of a head vertex from the front (-pi to pi). */
const sliceFront = (j: number): number => {
  const a = (j / HEAD_SEG) * Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a;
};

/** The head's radii at a height and an angle from the front. */
function headAt(y: number, ang = 0): [number, number] {
  const [rx, rz] = rowsAt(nearMake ? HEAD_ROWS_NEAR : HEAD_ROWS, y);
  const f = headFactor(headRow(y), ang);
  return [rx * f, rz * f];
}

/**
 * A point on the face at (x, y), `lift` in front of it. It lies on the head as it is made (the flat
 * between two slices, not the round it stands for), so a painted feature hugs the face.
 */
function onHead(x: number, y: number, lift = 0): V3 {
  const [rx, rz] = rowsAt(nearMake ? HEAD_ROWS_NEAR : HEAD_ROWS, y);
  const row = headRow(y);
  const n = HEAD_SEG * (nearMake ? 2 : 1);
  const ax = Math.abs(x);
  let z = rz * headFactor(row, 0);
  for (let j = 0; j < n / 4; j++) {
    const a0 = (j / n) * Math.PI * 2;
    const a1 = ((j + 1) / n) * Math.PI * 2;
    const f0 = headFactor(row, a0);
    const f1 = headFactor(row, a1);
    const x0 = rx * f0 * Math.sin(a0);
    const x1 = rx * f1 * Math.sin(a1);
    if (ax <= x1 || j === n / 4 - 1) {
      const u = Math.min(1, Math.max(0, (ax - x0) / Math.max(x1 - x0, 1e-6)));
      const z0 = rz * f0 * Math.cos(a0);
      z = z0 + (rz * f1 * Math.cos(a1) - z0) * u;
      break;
    }
  }
  return [x, y, HEAD_CZ + z + lift];
}

/** The head's outward unit normal near a point on it (the ellipsoid it nearly is). */
function headNormal(p: V3): V3 {
  const x = p[0] / (0.0247 * 0.0247);
  const y = (p[1] - 0.2405) / (0.0285 * 0.0285);
  const z = (p[2] - HEAD_CZ) / (0.0268 * 0.0268);
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / l, y / l, z / l];
}

/** The level direction across a surface whose normal is n (toward +x at the front). */
function across(n: V3): V3 {
  const l = Math.sqrt(n[0] * n[0] + n[2] * n[2]) || 1;
  return [n[2] / l, 0, -n[0] / l];
}

const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const along = (c: V3, u: V3, a: number, v: V3, b: number, n: V3, h: number): V3 => [
  c[0] + u[0] * a + v[0] * b + n[0] * h,
  c[1] + u[1] * a + v[1] * b + n[1] * h,
  c[2] + u[2] * a + v[2] * b + n[2] * h,
];

/** A thin painted stroke through points (x, y) laid on a surface. */
function stroke(
  b: RigBuilder,
  on: (x: number, y: number) => V3,
  pts: [number, number][],
  w: number,
  ch: Channel,
): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const side = (k: number): [number, number] => {
      const a = pts[Math.max(0, k - 1)]!;
      const c = pts[Math.min(pts.length - 1, k + 1)]!;
      const dx = c[0] - a[0];
      const dy = c[1] - a[1];
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      return [(-dy / l) * w * 0.5, (dx / l) * w * 0.5];
    };
    const [ax, ay] = side(i);
    const [bx, by] = side(i + 1);
    b.quad(
      on(x0 - ax, y0 - ay),
      on(x1 - bx, y1 - by),
      on(x1 + bx, y1 + by),
      on(x0 + ax, y0 + ay),
      ch,
      [0, 0, 1],
    );
  }
}

/** A flat ellipse that hugs the face at (x, y): a painted eye. */
function disc(
  b: RigBuilder,
  x: number,
  y: number,
  rx: number,
  ry: number,
  n: number,
  lift: number,
  ch: Channel,
): void {
  const c = onHead(x, y, lift);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = ((k + 1) / n) * Math.PI * 2;
    b.tri(
      c,
      onHead(x + Math.cos(a0) * rx, y + Math.sin(a0) * ry, lift),
      onHead(x + Math.cos(a1) * rx, y + Math.sin(a1) * ry, lift),
      ch,
      [x * 6, 0, 1],
    );
  }
}

/** How a figure is made: at the near level's finer make, and as the game's parts or one whole figure. */
interface Make {
  near: boolean;
  /**
   * The game's body and heads: the legs in the second tint, the switched paints (a sleeve, a
   * waistcoat; a beard, a mustache, the crown's hair). False for one whole figure, whose second tint
   * is its hair: its legs are its shirt's cloth a good deal darker, its sleeves are rolled, and it
   * wears what `beard` and `bald` say.
   */
  parts: boolean;
  beard: Beard;
  bald: boolean;
}

// The face's landmarks (figure units).
const EYE_X = 0.0098;
const EYE_Y = 0.2412;
const BROW_Y = 0.2468;
const MOUTH_Y = 0.2238;
const EAR_Y = 0.2385;

/** The body below the head: a neck, a shirt with sleeves to the elbow, trousers on a belt, shoes, mitten hands. */
function body(b: RigBuilder, mk: Make): void {
  const legs: Channel = mk.parts ? { ...hair, surface: SURFACE.cloth } : { ...cloth, shade: 0.5 };
  const sleeve: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.sleeve } : skin;
  const vest: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.vest, surface: SURFACE.cloth } : cloth;
  b.lathe({
    rows: TORSO_ROWS,
    seg: TORSO_SEG,
    phase: -Math.PI / TORSO_SEG,
    face: (i, j) => {
      const front = j === 0;
      // The neck, and the shirt's open collar below it.
      if (i === 0) return skin;
      if (i <= 2) return front ? shaded(skin, 0.97) : shaded(cloth, i === 1 ? 0.9 : 1);
      // The shirt to the waist; a waistcoat (when worn) covers it but for the shirt front.
      if (i <= 4) return front ? cloth : vest;
      if (i <= 6) return i === 6 ? shaded(vest, 0.94) : vest;
      if (i === 7) return fixed(BELT);
      return legs;
    },
  });
  for (const s of [1, -1]) {
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const leg = s > 0 ? RIG.legL : RIG.legR;
    const forearm = s > 0 ? RIG.forearmL : RIG.forearmR;
    const shin = s > 0 ? RIG.shinL : RIG.shinR;
    b.rigAt = jointRing(s > 0 ? JOINTS.elbowL : JOINTS.elbowR, s > 0 ? JOINTS.kneeL : JOINTS.kneeR);
    // The arm: a round shoulder level with the collarbone, the sleeve to the elbow (ELBOW_Y), the
    // forearm, and a mitten of a hand: narrow at the wrist, broad across the knuckles, flat to the thigh.
    b.lathe({
      rows: [
        { y: 0.1992, rx: 0, rz: 0 },
        { y: 0.1955, rx: 0.0092, rz: 0.0096 },
        { y: 0.187, rx: 0.012, rz: 0.0124 },
        { y: 0.15, rx: 0.0102, rz: 0.0106 },
        { y: 0.131, rx: 0.0092, rz: 0.0096 },
        { y: 0.114, rx: 0.0072, rz: 0.0078 },
        { y: 0.1065, rx: 0.006, rz: 0.009 },
        { y: 0.097, rx: 0.0062, rz: 0.0098 },
        { y: 0.0908, rx: 0.005, rz: 0.0076 },
        { y: 0.0882, rx: 0, rz: 0 },
      ],
      seg: 6,
      cx: SHOULDER_X * s,
      cz: 0.0006,
      rig: arm,
      face: (i) =>
        i <= 2
          ? { ...cloth, shade: i === 2 ? 0.95 : 1, rig: arm }
          : i <= 4
            ? { ...sleeve, rig: forearm }
            : { ...skin, shade: i === 8 ? 0.94 : 1, rig: forearm },
    });
    // The leg: a trouser leg, thigh to the knee (KNEE_Y), shin to the hem over the shoe. Its top is
    // a ring at the hip's own height, as deep as the hips it comes out of, closed over above: the
    // thigh turns in the seat like a ball in a socket, and no swing opens it.
    b.lathe({
      rows: [
        { y: 0.131, rx: 0, rz: 0 },
        { y: 0.118, rx: 0.0195, rz: 0.0238 },
        { y: 0.1, rx: 0.018, rz: 0.019 },
        { y: 0.064, rx: 0.0158, rz: 0.0165 },
        { y: 0.04, rx: 0.0146, rz: 0.015 },
        { y: 0.0185, rx: 0.0136, rz: 0.014 },
      ],
      seg: 6,
      cx: HIP_X * s,
      rig: leg,
      face: (i) =>
        i <= 2
          ? { ...legs, rig: leg }
          : { ...legs, shade: (legs.shade ?? 1) * (i === 4 ? 0.92 : 1), rig: shin },
    });
    b.rigAt = null;
    b.ellipsoid([HIP_X * s, 0.0118, 0.0085], [0.0128, 0.0118, 0.0232], 6, 3, () => fixed(SHOE, shin));
  }
}

/** The cut of each head of hair: its thickness over the skull, and where it ends round the head. */
interface HairCut {
  /** Thickness at the crown, and what is left of it near the hair's edge (as a part of `top`). */
  top: number;
  edge: number;
  /**
   * How many rings down the hair comes on each of the six faces from the front round to the back of
   * the head's left side (15, 45, ... 165 degrees): 2 leaves a brow clear, 7 hangs to the jaw.
   * `right` when the two sides differ.
   */
  cut: number[];
  right?: number[];
  /** Soft lumps (curls). */
  lumps?: number;
  /** Whether a thinning crown can show (the top two rings are the switched crown paint). */
  thins: boolean;
  /**
   * Hair that hangs clear of the head at its edge and covers the ears (a bob). Other cuts lie down
   * onto the skin at the hairline, so no edge floats.
   */
  loose: boolean;
}

const HAIR: Record<HairStyle, HairCut> = {
  crop: { top: 0.003, edge: 0.45, cut: [2, 2, 3, 5, 6, 6], thins: true, loose: false },
  part: {
    top: 0.0052,
    edge: 0.3,
    cut: [2, 3, 3, 5, 6, 6],
    right: [2, 2, 3, 5, 6, 6],
    thins: true,
    loose: false,
  },
  bob: { top: 0.0044, edge: 1.4, cut: [3, 5, 7, 7, 7, 7], thins: false, loose: true },
  bun: { top: 0.0026, edge: 0.45, cut: [2, 2, 3, 5, 5, 5], thins: false, loose: false },
  braid: { top: 0.003, edge: 0.45, cut: [2, 3, 4, 5, 6, 6], thins: false, loose: false },
  curls: { top: 0.0082, edge: 0.6, cut: [2, 3, 4, 5, 6, 6], lumps: 0.1, thins: true, loose: false },
};
/**
 * How much of a ring's hair thickness stands up (the crown) and how much stands out (the sides).
 * Only the crown's ring is raised: a hairline lies on a ring from the second down, and must meet the
 * skin there.
 */
const HAIR_UP = [1, 0.85, 0, 0, 0, 0, 0, 0, 0];
const HAIR_OUT = [0, 0.5, 1, 1, 1, 1, 1, 1, 1];
/** How far hair that lies down at its edge still stands off the skin there. */
const HAIR_SEAM = 0.0003;

/** How far down the hair comes on a face of the head (rings). */
function hairCut(c: HairCut, j: number): number {
  const k = j < HEAD_SEG / 2 ? j : HEAD_SEG - 1 - j;
  return (j >= HEAD_SEG / 2 && c.right ? c.right : c.cut)[k]!;
}

/** The head: the skull and face in skin, the hair as a shell over it, and what grows on a chin. */
function head(b: RigBuilder, style: HairStyle, mk: Make): void {
  const H = RIG.head;
  const cut = HAIR[style];
  const thin = cut.thins && (mk.parts || mk.bald);
  const skinH = onRig(skin, H);
  const hairH = onRig(hair, H);
  // The skull, bare where no hair hides it (and under a crown that can thin, and under loose hair
  // where a look in at its open edge would find it: beside the face and at the nape).
  const side = (j: number): number => (j < HEAD_SEG / 2 ? j : HEAD_SEG - 1 - j);
  b.lathe({
    rows: HEAD_ROWS,
    seg: HEAD_SEG,
    cz: HEAD_CZ,
    rig: H,
    radial: (i, j) => headFactor(i, sliceFront(j)),
    face: (i, j) => {
      if (i >= hairCut(cut, j) || (thin && i < 2)) return skinH;
      return cut.loose && i >= 2 && (side(j) <= 2 || i >= 6) ? skinH : null;
    },
  });
  // The hair: the skull's rings a little way up and out, cut off at each face's length. A vertex's
  // hair ends where the shorter of its two faces does; there it lies down onto the skin.
  const deepest = Math.max(...cut.cut, ...(cut.right ?? []));
  const lump = cut.lumps ?? 0;
  const crown: Channel = mk.parts && cut.thins ? { hex: 0xffffff, paint: PAINT.crown, rig: H } : hairH;
  const endAt = (j: number): number => {
    const a = hairCut(cut, j);
    const c = hairCut(cut, (j + HEAD_SEG - 1) % HEAD_SEG);
    return cut.loose ? Math.max(a, c) : Math.min(a, c);
  };
  const rows = HEAD_ROWS.slice(0, deepest + 1).map((r, i) => ({ ...r, y: r.y + cut.top * HAIR_UP[i]! }));
  b.lathe({
    rows,
    seg: HEAD_SEG,
    cz: HEAD_CZ,
    rig: H,
    radial: (i, j) => {
      if (i === 0) return 1;
      const r = HEAD_ROWS[i]!;
      const mean = (r.rx + r.rz) / 2;
      const f = headFactor(i, sliceFront(j));
      const end = endAt(j);
      // On the skin: the skull's own vertex, and a hair's breadth.
      if (!cut.loose && i >= end) return f + HAIR_SEAM / mean;
      const th = cut.top * (1 + (cut.edge - 1) * Math.min(1, i / end) ** 1.6);
      return f * (1 + (th * HAIR_OUT[i]!) / mean) * (1 + lump * ((i + j) % 2 === 0 ? 1 : -0.35));
    },
    face: (i, j) => {
      const n = hairCut(cut, j);
      if (i >= n) return null;
      if (i < 2) return mk.parts || !mk.bald || !cut.thins ? crown : null;
      // The lowest ring of each face a shade darker, where the hair turns under or meets the skin.
      return i === n - 1 && i >= 3 ? shaded(hairH, 0.88) : hairH;
    },
  });
  if (style === 'bun') {
    // Drawn back to a knot high on the back of the head.
    b.ellipsoid([0, 0.2545, -0.0275], [0.0118, 0.0112, 0.0106], 6, 3, () => shaded(hairH, 0.94));
  } else if (style === 'braid') {
    // One long plait from the nape down between the shoulders, tied near its end. It sways on the
    // head (the ears' old group), hanging a little clear of the back.
    const E = RIG.ears;
    const plait = onRig(hair, E);
    b.tube(
      [
        [0, 0.238, -0.0255],
        [0, 0.222, -0.031],
        [0, 0.202, -0.0348],
        [0, 0.181, -0.0362],
      ],
      [0.0052, 0.0064, 0.0056, 0.0038],
      4,
      (i) => (i % 2 ? shaded(plait, 0.86) : plait),
    );
    b.nub([0, 0.187, -0.0362], [0.0062, 0.0028, 0.0062], fixed(0xd9cdb4, E));
    b.tube(
      [
        [0, 0.181, -0.0362],
        [0, 0.172, -0.0368],
      ],
      [0.0044, 0.0012],
      4,
      plait,
    );
  }
  // Ears, where the hair leaves them out: flat to the head, a little behind its middle.
  if (!cut.loose) {
    for (const s of [1, -1]) {
      const [rx] = headAt(EAR_Y, Math.PI / 2);
      b.ellipsoid([s * (rx + 0.0004), EAR_Y, HEAD_CZ - 0.002], [0.0026, 0.006, 0.0038], 5, 2, () =>
        shaded(skinH, 0.93),
      );
    }
  }
  if (mk.near) faceNear(b);
  else face(b);
  whiskers(b, mk);
}

/** The brow's line on one side (s is 1 or -1): a low arch, its outer end a little down. */
const browLine = (s: number): [number, number][] => [
  [s * 0.0052, BROW_Y - 0.0006],
  [s * 0.0092, BROW_Y + 0.0006],
  [s * 0.01235, BROW_Y + 0.0004],
  [s * 0.0156, BROW_Y - 0.0009],
];

/** The face at game size: two small dark eyes, brows in the hair's color, a nose that catches the light, a quiet mouth. */
function face(b: RigBuilder): void {
  const H = RIG.head;
  nose(b);
  // The mouth: a short level line, the skin's own color a good deal darker.
  stroke(
    b,
    (x, y) => onHead(x, y, 0.0007),
    [
      [-0.0058, MOUTH_Y + 0.0004],
      [0, MOUTH_Y],
      [0.0058, MOUTH_Y + 0.0004],
    ],
    0.0022,
    { ...skin, shade: 0.5, rig: H },
  );
  for (const s of [1, -1]) {
    disc(b, EYE_X * s, EYE_Y, 0.0025, 0.0028, 6, 0.0008, fixed(INK, H));
    stroke(b, (x, y) => onHead(x, y, 0.0009), browLine(s), 0.0024, { ...hair, shade: 0.62, rig: H });
  }
}

/** The nose: a small wedge from between the brows to its tip, the bridge to the light and the underside in shade. */
function nose(b: RigBuilder): void {
  const H = RIG.head;
  const top = onHead(0, 0.2448, 0.0002);
  const tip: V3 = [0, 0.2358, onHead(0, 0.2358)[2] + 0.0058];
  const l = onHead(0.0034, 0.2346, 0.0002);
  const r = onHead(-0.0034, 0.2346, 0.0002);
  const under = onHead(0, 0.2334, 0.0003);
  b.tri(top, l, tip, { ...skin, shade: 1.03, rig: H }, [1, 0.3, 1]);
  b.tri(top, tip, r, { ...skin, shade: 1.03, rig: H }, [-1, 0.3, 1]);
  b.tri(tip, l, under, { ...skin, shade: 0.8, rig: H }, [0.3, -1, 0.4]);
  b.tri(tip, under, r, { ...skin, shade: 0.8, rig: H }, [-0.3, -1, 0.4]);
}

/**
 * A beard (down the cheeks from the ears, round the jaw and under the mouth, a little below the
 * chin) and a mustache. On the game's heads both are switched paints, there or folded away by the
 * head's instance color.
 */
function whiskers(b: RigBuilder, mk: Make): void {
  const H = RIG.head;
  const beardCh: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.beard, rig: H } : onRig(hair, H);
  const stacheCh: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.mustache, rig: H } : onRig(hair, H);
  if (mk.parts || mk.beard === 'beard') {
    // Rings at the brow's height (where short hair ends before the ear), the eyes, the cheeks, the
    // mouth and the jaw (the head's own), then one under the chin and a point below it.
    const at = [3, 4, 5, 6, 7];
    const out = [0.0004, 0.0009, 0.002, 0.0034, 0.0044];
    const rows: LatheRow[] = at.map((k) => HEAD_ROWS[k]!);
    rows.push({ y: 0.2108, rx: 0.0118, rz: 0.0158 }, { y: 0.2064, rx: 0, rz: 0 });
    b.lathe({
      rows,
      seg: HEAD_SEG,
      cz: HEAD_CZ,
      rig: H,
      radial: (i, j) => {
        if (i >= at.length) return i === at.length ? headFactor(7, sliceFront(j)) : 1;
        const r = rows[i]!;
        return headFactor(at[i]!, sliceFront(j)) * (1 + out[i]! / ((r.rx + r.rz) / 2));
      },
      face: (i, j) => {
        const k = j < HEAD_SEG / 2 ? j : HEAD_SEG - 1 - j;
        // Only the front of the head: a sideburn before the ear, the cheeks, then all round the jaw.
        if (k > 2) return null;
        if (i <= 1) return k === 2 ? beardCh : null;
        if (i === 2) return k >= 1 ? beardCh : null;
        return i >= 4 ? shaded(beardCh, 0.92) : beardCh;
      },
    });
  }
  if (mk.parts || mk.beard !== 'none') {
    const at = (x: number, y: number): V3 => onHead(x, y, 0.0014);
    b.tube([at(-0.0088, 0.2254), at(0, 0.2288), at(0.0088, 0.2254)], [0.0009, 0.0023, 0.0009], 4, stacheCh);
  }
}

/** A point on the (smooth) torso at an angle from the front and a height, `lift` outside it. */
function onTorso(ang: number, y: number, lift = 0): V3 {
  const [rx, rz] = torsoAt(y);
  return [(rx + lift) * Math.sin(ang), y, (rz + lift) * Math.cos(ang)];
}

/** The (smooth) torso's outward normal at a point on or just off it. */
function torsoNormal(p: V3): V3 {
  const [rx, rz] = torsoAt(p[1]);
  const a = Math.atan2(p[0] / Math.max(rx, 1e-4), p[2] / Math.max(rz, 1e-4));
  const e = 0.002;
  const [hx, hz] = torsoAt(p[1] + e);
  const [lx, lz] = torsoAt(p[1] - e);
  // Across the ring and down the profile.
  const du: V3 = [rx * Math.cos(a), 0, -rz * Math.sin(a)];
  const dv: V3 = [(hx - lx) * Math.sin(a), 2 * e, (hz - lz) * Math.cos(a)];
  const n = cross(dv, du);
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return [-n[0] / l, -n[1] / l, -n[2] / l];
}

// ------------------------------------------------------------------------------ P6G: the near level
// The full figure at a finer make (twice the rows and slices on smooth curves through the full
// level's, so the silhouette and the painted regions are the same), with the small things only a
// close look earns: beads for eyes with a lid that blinks, a rounded tip to the nose, the line of
// the lips, a thumb on each hand, and what a tailor would put on a shirt and trousers. Each small
// thing is a `grow` detail: it grows out of the figure as the camera comes in, never a switch.

function faceNear(b: RigBuilder): void {
  const H = RIG.head;
  nose(b);
  // The tip of the nose, rounded off (the wedge's point softened, not a ball on its end).
  const tip: V3 = [0, 0.2356, onHead(0, 0.2356)[2] + 0.0041];
  b.grow([0, 0.2356, onHead(0, 0.2356)[2]]);
  b.ellipsoid(tip, [0.0024, 0.002, 0.002], 6, 3, () => ({ ...skin, shade: 0.95, rig: H }));
  b.grow(null);
  // The mouth: the line of the lips, a touch fuller in the middle, and the lower lip's soft light.
  const lips: [number, number][] = [-1, -0.5, 0, 0.5, 1].map((u) => [u * 0.0056, MOUTH_Y + 0.0005 * u * u]);
  stroke(b, (x, y) => onHead(x, y, 0.0009), lips, 0.0017, { ...skin, shade: 0.55, rig: H });
  b.grow(onHead(0, MOUTH_Y - 0.0016, 0.0004));
  stroke(
    b,
    (x, y) => onHead(x, y, 0.0008),
    [
      [-0.0034, MOUTH_Y - 0.0019],
      [0, MOUTH_Y - 0.0024],
      [0.0034, MOUTH_Y - 0.0019],
    ],
    0.0016,
    { ...skin, shade: 0.9, rig: H },
  );
  b.grow(null);
  for (const s of [1, -1]) {
    // The brow on a smooth arc, in the hair's color.
    const arc: [number, number][] = [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => [
      s * (0.0052 + 0.0104 * u),
      BROW_Y - 0.0006 + 0.0048 * u * (1 - u) - 0.0003 * u,
    ]);
    stroke(b, (x, y) => onHead(x, y, 0.001), arc, 0.0023, { ...hair, shade: 0.62, rig: H });
    // The eye: a small dark bead a little proud of the face, where the full level paints its disc.
    const ec = onHead(EYE_X * s, EYE_Y, 0.0002);
    const n = headNormal(ec);
    const u = across(n);
    const v = cross(n, u);
    const [ru, rv, eh] = [0.0025, 0.0028, 0.001];
    b.dome(ec, n, u, ru, rv, eh, 12, 3, fixed(INK, H));
    const onEye = (a: number, c: number, lift: number): V3 =>
      along(ec, u, ru * a, v, rv * c, n, eh * Math.sqrt(Math.max(0, 1 - a * a - c * c)) + lift);
    // A small soft light in it, up and out, only this close.
    const hi = onEye(0.3 * s, 0.38, 0);
    b.grow(hi);
    b.dome(hi, n, u, 0.0006, 0.00065, 0.0002, 6, 1, fixed(0xb9b2a6, H));
    // The crease of the lid over the bead.
    const rim = (a: number, k: number): V3 =>
      along(ec, u, ru * k * Math.cos(a), v, rv * k * Math.sin(a), n, 0.0006);
    b.grow(rim(Math.PI / 2, 1));
    for (let i = 0; i < 6; i++) {
      const a0 = 0.45 + (i / 6) * (Math.PI - 0.9);
      const a1 = 0.45 + ((i + 1) / 6) * (Math.PI - 0.9);
      b.quad(rim(a0, 1.02), rim(a1, 1.02), rim(a1, 1.3), rim(a0, 1.3), { ...skin, shade: 0.74, rig: H }, n);
    }
    // The lid itself: folded on the upper rim, it closes over the bead on a blink.
    const lid: Channel = { ...skin, shade: 0.92, rig: RIG.lid };
    const folded = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const lidAt = (i: number, j: number): V3 => {
      const a = -1 + (2 * i) / 6;
      const top = Math.sqrt(Math.max(0, 1 - a * a));
      const c = top * (1 - (2 * j) / 3);
      const k = 1.12;
      const p = along(
        ec,
        u,
        ru * k * a,
        v,
        rv * k * c,
        n,
        eh * 1.25 * Math.sqrt(Math.max(0, 1 - a * a - c * c)) + 0.0003,
      );
      folded.set(key(p), along(ec, u, ru * k * a, v, rv * k * top, n, 0.0003));
      return p;
    };
    b.grow((p) => folded.get(key(p)) ?? p, GROW.blink);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++)
        b.quad(lidAt(i, j), lidAt(i + 1, j), lidAt(i + 1, j + 1), lidAt(i, j + 1), lid, n);
    b.grow(null);
  }
}

/** What a tailor would put on: a collar, a placket with buttons, a buckle, a cuff where the sleeve is rolled, a thumb, soles. */
function tailoring(b: RigBuilder): void {
  const trim: Channel = { ...cloth, shade: 0.82 };
  for (const s of [1, -1]) {
    // A leaf of collar lying on each side of the open neck.
    b.grow(onTorso(s * 0.5, 0.2));
    b.shadeAs(torsoNormal);
    const N = 6;
    for (let i = 0; i < N; i++) {
      const row = (u: number): [V3, V3] => {
        const a = s * (0.3 + 0.75 * u);
        const wide = Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08));
        return [
          onTorso(a, 0.2035 - 0.001 * u, 0.0022),
          onTorso(a - s * 0.06 * u, 0.2035 - 0.0075 * wide, 0.0026),
        ];
      };
      const [i0, o0] = row(i / N);
      const [i1, o1] = row((i + 1) / N);
      b.quad(i0, i1, o1, o0, trim, [0, 0.3, 1]);
    }
    b.shadeAs(null);
    b.grow(null);
    // The sleeve's turned cuff, on the elbow (P9E0: it bends half as far as the forearm).
    const elbow = s > 0 ? RIG.elbowL : RIG.elbowR;
    const forearm = s > 0 ? RIG.forearmL : RIG.forearmR;
    const shin = s > 0 ? RIG.shinL : RIG.shinR;
    b.grow([SHOULDER_X * s, 0.152, 0]);
    b.lathe({
      rows: [
        { y: 0.1565, rx: 0.0109, rz: 0.0111 },
        { y: 0.154, rx: 0.012, rz: 0.0122 },
        { y: 0.15, rx: 0.0119, rz: 0.0121 },
        { y: 0.1478, rx: 0.0102, rz: 0.0104 },
      ],
      seg: 6,
      cx: SHOULDER_X * s,
      rig: elbow,
      face: () => ({ ...trim, rig: elbow }),
    });
    b.grow(null);
    // A thumb on the mitten, to the front and in toward the body.
    b.grow([s * (SHOULDER_X - 0.001), 0.105, 0.007]);
    b.ellipsoid([s * (SHOULDER_X - 0.002), 0.1035, 0.0098], [0.0028, 0.0058, 0.0032], 5, 2, () => ({
      ...skin,
      shade: 0.97,
      rig: forearm,
    }));
    b.grow(null);
    // The shoe's sole and heel.
    b.grow([HIP_X * s, 0.004, 0.0085]);
    b.lathe({
      rows: [
        { y: 0.0048, rx: 0.0128, rz: 0.0236 },
        { y: 0.0006, rx: 0.0124, rz: 0.0232 },
      ],
      seg: 6,
      cx: HIP_X * s,
      cz: 0.0085,
      rig: shin,
      face: () => fixed(0x2f241b, shin),
    });
    b.grow(null);
  }
  // The placket and its buttons.
  b.grow(onTorso(0, 0.17));
  for (const y of [0.191, 0.178, 0.165, 0.1545]) {
    const c = onTorso(0, y, 0.0006);
    b.grow(c);
    b.dome(c, [0, 0.05, 1], [1, 0, 0], 0.0019, 0.0019, 0.0011, 8, 2, (r) => fixed(r === 0 ? BONE : 0xd6c9ad));
  }
  b.grow(null);
  // The belt's buckle.
  const bk = onTorso(0, 0.1475, 0.0008);
  b.grow(bk);
  b.box(
    bk[0] - 0.0042,
    bk[1] - 0.0026,
    bk[2] - 0.0006,
    bk[0] + 0.0042,
    bk[1] + 0.0026,
    bk[2] + 0.0008,
    fixed(BRASS),
  );
  b.grow(null);
}

/** The whole body and head at the full level or the near one. */
function buildFigure(b: RigBuilder, style: HairStyle | null, mk: Make, withBody = true): void {
  if (withBody) {
    body(b, mk);
    if (mk.near) tailoring(b);
  }
  if (style) head(b, style, mk);
}

/** Hair that hangs below the ears, for the far figure's two heads. */
export function longHair(style: HairStyle): boolean {
  return style === 'bob' || style === 'braid';
}

/**
 * The far figure: a person in a few dozen triangles, rigid limbs. A head with hair over the top and
 * back, a body in its clothes' color, arms that end in hands, legs a good deal darker, shoes.
 */
function buildSimple(b: RigBuilder, long: boolean): void {
  const legs: Channel = { ...cloth, shade: 0.5 };
  b.lathe({
    rows: [
      { y: 0.208, rx: 0.011, rz: 0.011 },
      { y: 0.194, rx: 0.042, rz: 0.025 },
      { y: 0.15, rx: 0.034, rz: 0.024 },
      { y: 0.124, rx: 0.039, rz: 0.028 },
      { y: 0.106, rx: 0, rz: 0 },
    ],
    seg: 6,
    face: (i) => (i <= 1 ? cloth : legs),
  });
  for (const s of [1, -1]) {
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const leg = s > 0 ? RIG.legL : RIG.legR;
    b.lathe({
      rows: [
        { y: 0.2, rx: 0.012, rz: 0.012 },
        { y: 0.126, rx: 0.0098, rz: 0.0098 },
        { y: 0.09, rx: 0.0075, rz: 0.0085 },
      ],
      seg: 4,
      cx: SHOULDER_X * s,
      rig: arm,
      face: (i) => (i === 0 ? { ...cloth, rig: arm } : { ...skin, rig: arm }),
    });
    b.lathe({
      rows: [
        { y: 0.126, rx: 0.018, rz: 0.019 },
        { y: 0.02, rx: 0.012, rz: 0.0125 },
      ],
      seg: 4,
      cx: HIP_X * s,
      rig: leg,
      face: () => ({ ...legs, rig: leg }),
    });
    b.nub([HIP_X * s, 0.011, 0.008], [0.0128, 0.011, 0.0228], fixed(SHOE, leg));
  }
  // The head: skin at the face, hair over the top and the back.
  const hc: V3 = [0, 0.2405, HEAD_CZ];
  b.ellipsoid(hc, [0.0252, 0.0292, 0.0272], 6, 3, (_x, ny, nz) =>
    ny > 0.45 || nz < (long ? 0.35 : -0.05) ? onRig(hair, RIG.head) : onRig(skin, RIG.head),
  );
  if (long)
    b.ellipsoid([0, 0.222, -0.012], [0.024, 0.02, 0.02], 5, 2, (_x, _y, nz) =>
      nz < 0.2 ? onRig(hair, RIG.head) : null,
    );
}

/** A small soft dot for far folk: a head's worth of skin over cloth over legs, 16 triangles, never scaled up with distance. */
function buildDot(b: RigBuilder): void {
  b.lathe({
    rows: [
      { y: 0.3, rx: 0, rz: 0 },
      { y: 0.215, rx: 0.045, rz: 0.045 },
      { y: 0.12, rx: 0.07, rz: 0.07 },
      { y: 0.0, rx: 0, rz: 0 },
    ],
    seg: 4,
    face: (i) => (i === 0 ? skin : i === 1 ? cloth : { ...cloth, shade: 0.5 }),
  });
}

function builder(detail: ResidentDetail): RigBuilder {
  const b = new RigBuilder();
  if (detail === 'near') b.fine = 2;
  return b;
}

/** Tints to bake into a still figure (see RigBuilder.build). */
type Tints = { cloth: number; fur: number; furLight: number };

function made(detail: ResidentDetail, make: (b: RigBuilder) => void, tints?: Tints): BufferGeometry {
  const b = builder(detail);
  nearMake = detail === 'near';
  try {
    make(b);
  } finally {
    nearMake = false;
  }
  return b.build(0.3, tints);
}

/**
 * P9E: the body the game draws under a head: at the full and near levels the figure below the chin
 * (its second tint the legs' cloth, its sleeve and waistcoat switched, see PAINT); at the simple
 * level and as a dot the whole far figure (`long` for hair below the ears), whose second tint is hair.
 */
export function bodyGeometry(detail: ResidentDetail = 'full', long = false): BufferGeometry {
  if (detail === 'dot') return made(detail, buildDot);
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, long));
  return made(detail, (b) =>
    buildFigure(b, null, { near: detail === 'near', parts: true, beard: 'none', bald: false }),
  );
}

/**
 * P9E: a head with its hair for the game (rig group head, so it turns and nods on the body's neck).
 * Its tints are skin and hair; its instance color switches the beard (r), the mustache (g) and the
 * crown's hair (b) on at 1 and off at 0 (see `headSwitches`).
 */
export function headGeometry(style: HairStyle, detail: 'full' | 'near' = 'full'): BufferGeometry {
  return made(detail, (b) =>
    buildFigure(b, style, { near: detail === 'near', parts: true, beard: 'none', bald: false }, false),
  );
}

/** P9E: a head's instance color for a beard and a thinning crown (r, g, b as `headGeometry` reads them). */
export function headSwitches(beard: Beard, bald: boolean): V3 {
  return [beard === 'beard' ? 1 : 0, beard === 'none' ? 0 : 1, bald ? 0 : 1];
}

/**
 * P9E: one whole figure with a head of hair, for stills, the gallery and tests: tints skin and hair,
 * the instance color its shirt, its trousers that cloth a good deal darker, sleeves rolled. With
 * `tints` they are baked in, for a figure drawn with a plain material.
 */
export function figureGeometry(
  style: HairStyle,
  detail: ResidentDetail = 'full',
  opts: { beard?: Beard; bald?: boolean; tints?: Tints } = {},
): BufferGeometry {
  if (detail === 'dot') return made(detail, buildDot, opts.tints);
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, longHair(style)), opts.tints);
  return made(
    detail,
    (b) =>
      buildFigure(b, style, {
        near: detail === 'near',
        parts: false,
        beard: opts.beard ?? 'none',
        bald: opts.bald ?? false,
      }),
    opts.tints,
  );
}

/**
 * Geometry for a whole figure by the sim's species id (a folk), with `paint` and `rig` attributes for
 * the resident material. P9E: every id is a person; the id picks one of the heads of hair (see
 * SPECIES_ART), so old callers keep a whole figure. The game draws `bodyGeometry` and `headGeometry`.
 */
export function residentGeometry(species: string, detail: ResidentDetail = 'full'): BufferGeometry {
  const art = SPECIES_ART[isSpecies(species) ? species : 'rabbit'];
  return figureGeometry(art.style, detail, { beard: art.beard });
}

// --- Clothes worn on top: aprons, scarves and hats. All cloth-tinted, rigid. --------------------

function apron(b: RigBuilder): void {
  // A bib and skirt hugging the torso's front, flaring below the waist, bound to the torso.
  const wrap = (y: number, add: number): LatheRow => {
    const [rx, rz] = torsoAt(y);
    return { y, rx: rx + add, rz: rz + add };
  };
  const flare = (y: number): number => 0.0035 + 0.036 * Math.pow(Math.max(0, (0.1 - y) / 0.064), 1.5);
  const rows = [0.15, 0.128, 0.1, 0.087, 0.074, 0.062, 0.05, 0.04, 0.036].map((y) => wrap(y, flare(y)));
  b.lathe({
    rows,
    seg: TORSO_SEG,
    face: (i, _j, a) => (Math.abs(a) > (i < 2 ? 0.5 : 0.95) ? null : cloth),
  });
  // The waist tie's bow at the back.
  b.nub([0, 0.098, -0.056], [0.016, 0.008, 0.006], cloth);
}

function scarf(b: RigBuilder): void {
  b.lathe({
    rows: [
      { y: 0.176, rx: 0.03, rz: 0.028 },
      { y: 0.166, rx: 0.046, rz: 0.041 },
      { y: 0.154, rx: 0.062, rz: 0.05 },
    ],
    seg: TORSO_SEG,
    face: (i) => (i === 1 ? { ...cloth, shade: 0.9 } : cloth),
  });
  if (nearMake) {
    // P6G: the hanging end as soft cloth, a little wider toward its fringe.
    b.loft({
      rings: [
        { p: [0.03, 0.16, 0.044], rx: 0.011, ry: 0.006 },
        { p: [0.03, 0.135, 0.05], rx: 0.0125, ry: 0.0062 },
        { p: [0.03, 0.108, 0.05], rx: 0.0135, ry: 0.0058 },
        { p: [0.03, 0.097, 0.049], rx: 0.014, ry: 0.0052 },
      ],
      seg: 6,
      face: (i) => (i === 2 ? fixed(0xf7f4ec) : cloth),
    });
    return;
  }
  b.box(0.018, 0.098, 0.04, 0.042, 0.158, 0.054, cloth);
  b.box(0.016, 0.096, 0.04, 0.044, 0.106, 0.056, fixed(0xf7f4ec));
}

/**
 * C5E: the raiders' storybook cloak, a cape from the shoulders to the knees, open at the front.
 */
function cloak(b: RigBuilder): void {
  // A cape behind the shoulders, clear of the arms, open at the front.
  b.lathe({
    rows: [
      { y: 0.16, rx: 0.056, rz: 0.046 },
      { y: 0.14, rx: 0.082, rz: 0.07 },
      { y: 0.1, rx: 0.092, rz: 0.08 },
      { y: 0.06, rx: 0.1, rz: 0.088 },
      { y: 0.034, rx: 0.104, rz: 0.092 },
    ],
    seg: 12,
    cz: -0.012,
    face: (i, _j, ang) => (Math.abs(ang) < 2.0 ? null : i === 3 ? { ...cloth, shade: 0.8 } : cloth),
  });
  b.nub([0.044, 0.16, 0.03], [0.009, 0.009, 0.006], fixed(BRASS));
  b.nub([-0.044, 0.16, 0.03], [0.009, 0.009, 0.006], fixed(BRASS));
}

/** C5E: a deep hood, pulled forward so the face shows under its rim. */
function hood(b: RigBuilder): void {
  b.ellipsoid([0, 0.245, -0.022], [0.078, 0.072, 0.074], 10, 3, () => cloth, Math.PI / 10, 0, 2.0);
  b.tube(
    [
      [0, 0.29, -0.06],
      [0, 0.27, -0.1],
      [0, 0.23, -0.12],
    ],
    [0.018, 0.012, 0],
    4,
    cloth,
  );
}

/** C5E: a lumpy burlap sack of loot over the shoulder, tied at the neck. */
function sack(b: RigBuilder): void {
  const burlap: Channel = { ...fixed(0xb89c6c), surface: SURFACE.cloth };
  b.ellipsoid([0.03, 0.17, -0.085], [0.055, 0.065, 0.048], 8, 3, () => burlap);
  b.ellipsoid([0.05, 0.14, -0.09], [0.035, 0.035, 0.035], 6, 2, () => burlap);
  b.nub([0.02, 0.235, -0.07], [0.016, 0.012, 0.012], fixed(0x8a7048));
  b.tube(
    [
      [0.02, 0.235, -0.07],
      [0.045, 0.2, 0.0],
      [0.05, 0.17, 0.04],
    ],
    [0.005, 0.005, 0.005],
    3,
    fixed(0x8a7048),
  );
}

/** C5E: the Watch's lantern, held out at the side on a short hook, its glass warm. */
function lantern(b: RigBuilder): void {
  // Hangs from the right hand (bound to that forearm, so it swings and bends with it).
  const arm = RIG.forearmR;
  const iron: Channel = { ...fixed(0x3b3229, arm), surface: SURFACE.wroughtIron };
  b.tube(
    [
      [-0.072, 0.094, 0.012],
      [-0.074, 0.082, 0.02],
    ],
    [0.004, 0.004],
    3,
    iron,
  );
  b.box(-0.092, 0.056, 0.012, -0.058, 0.062, 0.042, iron);
  b.ellipsoid([-0.075, 0.078, 0.027], [0.016, 0.018, 0.016], 6, 2, () => fixed(0xffe08a, arm));
  b.box(-0.087, 0.094, 0.019, -0.063, 0.1, 0.035, iron);
}

/** C5E: a walking staff (or a sling's pole) in the right hand. */
function staff(b: RigBuilder): void {
  // Held in the left hand and bound to that forearm.
  b.tube(
    [
      [0.072, 0.0, 0.012],
      [0.074, 0.16, 0.014],
      [0.076, 0.34, 0.016],
    ],
    [0.007, 0.007, 0.009],
    5,
    { ...fixed(0x8a5a3a, RIG.forearmL), surface: SURFACE.woodGrain },
  );
}

/**
 * R3F: the lamplighter's pole (docs/spec/17-presentation.md, Residents on screen), in a frame of its
 * own: the grip (his right hand) at the origin, the pole along +y. The agents layer places it from
 * the hand (`POLE_GRIP`) and tips it forward (`POLE_CARRY`) or up to the lamp (`POLE_REACH`), and
 * draws the small light at `POLE_TIP` itself, so lighting a lamp is a matrix, not a pose of the rig.
 * A long ash pole with a brass hook and a little wick cup at the top.
 */
function pole(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0x9a7448), surface: SURFACE.woodGrain };
  const brass: Channel = { ...fixed(0xc9a24a), surface: SURFACE.wroughtIron };
  b.tube(
    [
      [0, -0.11, 0],
      [0, 0.12, 0],
      [0, POLE_TIP[1] - 0.03, 0],
    ],
    [0.0085, 0.0078, 0.0065],
    4,
    wood,
  );
  // The brass ferrule and cup that holds the wick, and the hook beside it for the lamp's door.
  b.tube(
    [
      [0, POLE_TIP[1] - 0.035, 0],
      [0, POLE_TIP[1] - 0.01, 0],
    ],
    [0.0075, 0.009],
    5,
    brass,
  );
  b.tube(
    [
      [0, POLE_TIP[1] - 0.02, 0],
      [0, POLE_TIP[1] + 0.025, 0.012],
      [0, POLE_TIP[1] + 0.03, 0.03],
      [0, POLE_TIP[1] + 0.015, 0.035],
    ],
    [0.003, 0.003, 0.003, 0.0025],
    3,
    brass,
  );
}

/** R3F: where the lamplighter's hand holds the pole, in the figure's frame. */
export const POLE_GRIP: V3 = [0.085, 0.13, 0.05];
/** R3F: the pole's light, in the pole's frame (above the grip along +y). */
export const POLE_TIP: V3 = [0, 0.41, 0];
/** R3F: how far the pole tips forward (radians about x) as he walks his round, and as he lights a lamp. */
export const POLE_CARRY = 0.62;
export const POLE_REACH = 0.22;
/** R3F: how far his hand rises (figure units) as he reaches the pole up to a lamp. */
export const POLE_LIFT = 0.07;

function hat(b: RigBuilder, kind: HatKind): void {
  const y = 0.262;
  const band = fixed(palette.accentRed);
  switch (kind) {
    case 'knit':
      // C5E: a knitted winter hat with a turned-up band and a bobble.
      b.ellipsoid([0, y - 0.01, 0.0], [0.064, 0.05, 0.062], 8, 2, () => cloth, Math.PI / 8, 0, Math.PI / 2);
      b.ellipsoid([0, y - 0.012, 0.0], [0.067, 0.014, 0.065], 8, 1, () => cloth, Math.PI / 8, 1.3, 1.85);
      b.nub([0, y + 0.045, -0.004], [0.02, 0.02, 0.02], fixed(0xf7f4ec));
      break;
    case 'cap':
      b.ellipsoid(
        [0, y - 0.004, 0.004],
        [0.066, 0.032, 0.064],
        8,
        2,
        () => cloth,
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      b.ellipsoid([0, y - 0.002, 0.058], [0.044, 0.007, 0.03], 6, 2, () => cloth, Math.PI / 6, 0, Math.PI);
      break;
    case 'straw':
      b.ellipsoid([0, y, 0.004], [0.11, 0.009, 0.11], 10, 2, () => cloth);
      b.ellipsoid(
        [0, y + 0.006, 0.004],
        [0.048, 0.04, 0.048],
        8,
        2,
        () => cloth,
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      b.ellipsoid([0, y + 0.012, 0.004], [0.0495, 0.012, 0.0495], 8, 1, () => band, Math.PI / 8, 1.3, 1.62);
      break;
    case 'souwester':
      b.ellipsoid([0, y - 0.004, -0.008], [0.09, 0.022, 0.096], 10, 2, () => cloth);
      b.ellipsoid([0, y + 0.004, 0], [0.06, 0.046, 0.06], 8, 2, () => cloth, Math.PI / 8, 0, Math.PI / 2);
      break;
    case 'felt':
      b.ellipsoid([0, y, 0.004], [0.085, 0.008, 0.085], 8, 2, () => cloth);
      b.tube(
        [
          [0, y, 0.004],
          [0, y + 0.05, -0.002],
          [0, y + 0.072, -0.008],
        ],
        [0.05, 0.036, 0],
        6,
        cloth,
      );
      b.nub([0.042, y + 0.03, -0.02], [0.006, 0.03, 0.006], fixed(palette.accentRed));
      break;
    case 'bowler':
      b.ellipsoid([0, y, 0.004], [0.074, 0.007, 0.074], 8, 2, () => cloth);
      b.ellipsoid(
        [0, y + 0.002, 0.004],
        [0.052, 0.05, 0.052],
        8,
        2,
        () => cloth,
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      break;
    case 'top':
      b.ellipsoid([0, y, 0.004], [0.074, 0.007, 0.074], 8, 2, () => cloth);
      b.tube(
        [
          [0, y, 0.004],
          [0, y + 0.08, 0.004],
        ],
        [0.042, 0.047],
        8,
        cloth,
      );
      b.ellipsoid(
        [0, y + 0.08, 0.004],
        [0.047, 0.004, 0.047],
        8,
        2,
        () => cloth,
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      b.tube(
        [
          [0, y + 0.006, 0.004],
          [0, y + 0.02, 0.004],
        ],
        [0.0435, 0.0445],
        8,
        fixed(INK),
      );
      break;
    case 'wide':
      // A wide-brimmed traveling hat with a pheasant feather in the band.
      b.ellipsoid([0, y + 0.002, 0.004], [0.12, 0.008, 0.12], 12, 2, () => cloth);
      b.ellipsoid(
        [0, y + 0.006, 0.004],
        [0.055, 0.048, 0.055],
        8,
        2,
        () => cloth,
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      b.ellipsoid(
        [0, y + 0.012, 0.004],
        [0.0565, 0.012, 0.0565],
        8,
        1,
        () => fixed(INK),
        Math.PI / 8,
        1.3,
        1.62,
      );
      b.tube(
        [
          [0.05, y + 0.02, -0.01],
          [0.08, y + 0.07, -0.05],
          [0.095, y + 0.1, -0.1],
        ],
        [0.008, 0.01, 0.0],
        4,
        fixed(0xb8693a),
      );
      break;
    case 'beret':
      b.ellipsoid([0.012, y + 0.008, 0.0], [0.075, 0.022, 0.07], 10, 2, () => cloth);
      b.nub([0.012, y + 0.03, 0.0], [0.008, 0.012, 0.008], cloth);
      break;
    case 'captain':
      b.tube(
        [
          [0, y - 0.004, 0.004],
          [0, y + 0.028, 0.004],
        ],
        [0.058, 0.064],
        8,
        cloth,
      );
      b.ellipsoid(
        [0, y + 0.03, 0.004],
        [0.066, 0.012, 0.066],
        8,
        2,
        () => fixed(0xf7f4ec),
        Math.PI / 8,
        0,
        Math.PI / 2,
      );
      b.ellipsoid([0, y - 0.002, 0.06], [0.05, 0.006, 0.03], 6, 2, () => fixed(INK), Math.PI / 6, 0, Math.PI);
      b.nub([0, y + 0.014, 0.066], [0.01, 0.008, 0.004], fixed(palette.mustard));
      break;
    case 'baker':
      b.tube(
        [
          [0, y - 0.004, 0.004],
          [0, y + 0.03, 0.004],
        ],
        [0.056, 0.058],
        8,
        cloth,
      );
      b.ellipsoid([0, y + 0.05, 0.004], [0.066, 0.04, 0.066], 8, 3, () => cloth);
      break;
  }
}

const LEATHER_DARK = 0x6b4a30;

/** A bag on a strap across the body: the strap from the left shoulder, the bag at the right hip. */
function satchel(b: RigBuilder): void {
  b.tube(
    [
      [0.05, 0.17, 0.045],
      [0.0, 0.12, 0.068],
      [-0.055, 0.07, 0.05],
    ],
    [0.008, 0.008, 0.008],
    4,
    fixed(LEATHER_DARK),
  );
  b.tube(
    [
      [0.05, 0.17, -0.04],
      [0.0, 0.12, -0.064],
      [-0.055, 0.07, -0.045],
    ],
    [0.007, 0.007, 0.007],
    4,
    fixed(LEATHER_DARK),
  );
  b.box(-0.085, 0.035, -0.035, -0.06, 0.09, 0.04, cloth);
  b.box(-0.088, 0.065, -0.037, -0.058, 0.092, 0.042, fixed(LEATHER_DARK));
  b.box(-0.09, 0.07, 0.0, -0.087, 0.08, 0.008, fixed(BRASS));
}

/** A long knitted scarf: wound at the neck, its tails flying out behind. */
function longScarf(b: RigBuilder): void {
  scarf(b);
  b.tube(
    [
      [0.03, 0.17, -0.05],
      [0.04, 0.15, -0.09],
      [0.05, 0.12, -0.13],
    ],
    [0.014, 0.013, 0.011],
    4,
    cloth,
  );
  b.tube(
    [
      [0.02, 0.165, 0.055],
      [0.03, 0.12, 0.07],
      [0.03, 0.08, 0.068],
    ],
    [0.013, 0.012, 0.012],
    4,
    cloth,
  );
  for (const y of [0.1, 0.12]) b.box(0.018, y, 0.064, 0.044, y + 0.006, 0.08, fixed(0xf7f4ec));
}

/** Brass goggles pushed up on the forehead, an inventor's badge of office. */
function goggles(b: RigBuilder): void {
  b.ellipsoid([0, 0.235, 0.006], [0.068, 0.012, 0.064], 10, 1, () => fixed(LEATHER_DARK), 0, 1.2, 1.94);
  for (const sx of [-1, 1]) {
    b.tube(
      [
        [sx * 0.026, 0.245, 0.058],
        [sx * 0.026, 0.245, 0.072],
      ],
      [0.02, 0.019],
      8,
      fixed(BRASS),
    );
    b.ellipsoid([sx * 0.026, 0.245, 0.073], [0.015, 0.015, 0.003], 8, 1, () => fixed(0x9fd0d8));
  }
}

/** A lute slung on the back, neck up over the shoulder. */
function lute(b: RigBuilder): void {
  b.ellipsoid([0.01, 0.1, -0.085], [0.045, 0.06, 0.022], 8, 3, () => ({
    ...fixed(0xb98a5a),
    surface: SURFACE.woodGrain,
  }));
  b.ellipsoid([0.01, 0.1, -0.063], [0.012, 0.012, 0.002], 6, 1, () => fixed(INK));
  b.tube(
    [
      [0.01, 0.15, -0.08],
      [0.035, 0.24, -0.075],
      [0.045, 0.27, -0.08],
    ],
    [0.008, 0.007, 0.01],
    4,
    { ...fixed(0x8a5a3a), surface: SURFACE.woodGrain },
  );
  b.tube(
    [
      [0.055, 0.17, 0.04],
      [0.0, 0.13, 0.066],
      [-0.05, 0.09, 0.05],
    ],
    [0.005, 0.005, 0.005],
    3,
    cloth,
  );
}

/** A knitted shawl round the shoulders, fringed in front. */
function shawl(b: RigBuilder): void {
  b.lathe({
    rows: torsoShell(0.162, 0.122, 3, 0.006),
    seg: TORSO_SEG,
    face: (i) => (i === 2 ? { ...cloth, shade: 0.88 } : cloth),
  });
  b.nub([0, 0.118, torsoAt(0.122)[1] + 0.008], [0.02, 0.02, 0.008], fixed(palette.mustard));
}

/** A sling across the chest with a baby snug inside, peeking out. */
function sling(b: RigBuilder): void {
  b.tube(
    [
      [0.055, 0.17, -0.04],
      [0.06, 0.15, 0.03],
      [0.0, 0.08, 0.075],
      [-0.06, 0.07, 0.03],
    ],
    [0.012, 0.012, 0.03, 0.012],
    6,
    cloth,
  );
  b.ellipsoid([0.0, 0.1, 0.085], [0.032, 0.028, 0.026], 6, 3, () => fixed(0xf3ead8));
  b.ellipsoid([0.0, 0.128, 0.088], [0.022, 0.02, 0.02], 6, 3, () => fixed(0xd8c2a0));
  for (const sx of [-1, 1]) b.nub([sx * 0.014, 0.15, 0.084], [0.006, 0.012, 0.005], fixed(0xd8c2a0));
  b.nub([0, 0.126, 0.107], [0.004, 0.004, 0.003], fixed(INK));
}

/** C4P: a skirt flaring from the waist, so a vest becomes a dress. */
function skirt(b: RigBuilder): void {
  // A smooth flare from the waist to a round hem, 16 slices so the hem reads round.
  const [rx, rz] = torsoAt(0.094);
  const rows = [0.094, 0.082, 0.07, 0.058, 0.046, 0.038, 0.034].map((y) => {
    const u = (0.094 - y) / 0.06;
    const k = Math.pow(u, 1.4);
    return { y, rx: rx + 0.003 + (0.094 - rx - 0.003) * k, rz: rz + 0.003 + (0.086 - rz - 0.003) * k };
  });
  b.lathe({ rows, seg: 16, face: () => cloth });
}

/** C4P: overalls: trousers over the tummy, a bib in front and straps over the shoulders. */
function overalls(b: RigBuilder): void {
  // Trousers over the seat and a bib on the torso, trouser legs on the legs, straps over the shoulders.
  b.lathe({
    rows: [...torsoShell(0.104, 0.066, 2, 0.0025), { y: 0.059, rx: 0, rz: 0 }],
    seg: TORSO_SEG,
    face: () => cloth,
  });
  b.lathe({
    rows: torsoShell(0.14, 0.104, 2, 0.003),
    seg: TORSO_SEG,
    face: (_i, _j, ang) => (Math.abs(ang) < 0.45 ? cloth : null),
  });
  for (const s of [1, -1]) {
    const leg = s > 0 ? RIG.legL : RIG.legR;
    // P9E0: the trouser leg bends at the knee with the leg inside it (the simple level stays rigid).
    const shin = s > 0 ? RIG.shinL : RIG.shinR;
    b.rigAt = jointRing(s > 0 ? JOINTS.kneeL : JOINTS.kneeR);
    b.lathe({
      rows: [
        { y: 0.082, rx: 0.0215, rz: 0.0215 },
        { y: 0.05, rx: 0.0208, rz: 0.0208 },
        { y: 0.03, rx: 0.0185, rz: 0.0185 },
      ],
      seg: 6,
      cx: 0.03 * s,
      rig: leg,
      face: (i) => (i === 1 ? { ...cloth, shade: 0.82, rig: shin } : cloth),
    });
    b.rigAt = null;
    b.tube(
      [
        [0.027 * s, 0.134, 0.053],
        [0.044 * s, 0.157, 0.03],
        [0.048 * s, 0.162, -0.006],
        [0.042 * s, 0.14, -0.05],
      ],
      [0.0062, 0.0062, 0.0062, 0.0062],
      4,
      cloth,
    );
    b.nub([0.026 * s, 0.13, 0.054], [0.0055, 0.0055, 0.003], fixed(palette.mustard));
  }
}

/** C4P: a neckerchief knotted at the throat, its point down the chest. */
function kerchief(b: RigBuilder): void {
  b.lathe({
    rows: [
      { y: 0.172, rx: 0.028, rz: 0.026 },
      { y: 0.165, rx: 0.04, rz: 0.036 },
      { y: 0.157, rx: 0.056, rz: 0.046 },
    ],
    seg: TORSO_SEG,
    face: () => cloth,
  });
  b.tri([-0.03, 0.158, 0.047], [0.03, 0.158, 0.047], [0, 0.126, 0.054], cloth, [0, 0.2, 1]);
  b.nub([0, 0.158, 0.05], [0.008, 0.007, 0.005], cloth);
}

/** C4P: a hair bow worn to one side, between the ears. */
function bow(b: RigBuilder): void {
  const c: V3 = [-0.03, 0.262, 0.03];
  for (const s of [1, -1]) b.nub([c[0] + 0.013 * s, c[1], c[2]], [0.013, 0.0095, 0.006], cloth);
  b.nub(c, [0.006, 0.0065, 0.0065], cloth);
}

/** P5G: the wedding's flowers, in their own colors (never the cloth's tint). */
const BRIDAL = [0xf7f1e6, 0xf2b8c6, 0xf6d36b, 0xe98fa6, 0xffffff];
const flower = (i: number, rig?: Rig): Channel => ({
  ...fixed(BRIDAL[i % BRIDAL.length]!, rig),
  surface: SURFACE.flowers,
});
const sprig = (rig?: Rig): Channel => ({ ...fixed(0x6f9a4a, rig), surface: SURFACE.leaf });

/** P5G: a crown of little flowers and leaves round the head, between the ears. */
function crown(b: RigBuilder): void {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c: V3 = [Math.sin(a) * 0.05, 0.255 + Math.cos(a) * 0.006, 0.004 + Math.cos(a) * 0.048];
    if (i % 3 === 2) b.nub(c, [0.009, 0.006, 0.009], sprig());
    else b.nub(c, [0.012, 0.01, 0.012], flower(i));
  }
}

/** P5G: a posy held in the right hand: a cone of stems and a dome of flowers. */
function bouquet(b: RigBuilder): void {
  const arm = RIG.forearmR;
  b.tube(
    [
      [-0.07, 0.06, 0.035],
      [-0.068, 0.09, 0.045],
    ],
    [0.006, 0.012],
    5,
    sprig(arm),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.nub(
      [-0.068 + Math.sin(a) * 0.014, 0.098, 0.047 + Math.cos(a) * 0.014],
      [0.011, 0.009, 0.011],
      flower(i, arm),
    );
  }
  b.nub([-0.068, 0.104, 0.047], [0.012, 0.01, 0.012], flower(1, arm));
}

/** P5G: a flower in the buttonhole, high on the left of the chest. */
function buttonhole(b: RigBuilder): void {
  b.nub([0.03, 0.148, 0.05], [0.012, 0.012, 0.009], flower(3));
  b.nub([0.022, 0.138, 0.052], [0.008, 0.005, 0.005], sprig());
}

/**
 * P9E: whether something is worn on the head (a hat, a bow, goggles, a hood, a crown of flowers). It
 * turns with the head, and it is drawn with the head's matrix (`ResidentLook.headScale`), so it sits
 * on a child's bigger head as it does on a grown one.
 */
export function ridesHead(kind: ExtraKind): boolean {
  return (
    kind.startsWith('hat:') || kind === 'bow' || kind === 'goggles' || kind === 'hood' || kind === 'crown'
  );
}

/** Geometry for something worn on top of the body (an apron, a scarf, a hat, a satchel...). */
export function extraGeometry(kind: ExtraKind, detail: ResidentDetail = 'full'): BufferGeometry {
  const b = new RigBuilder();
  // P4F: hats, goggles, bows and hoods ride the head and turn with it.
  if (ridesHead(kind)) b.baseRig = RIG.head;
  // The simple level of detail (far folk) keeps the silhouette with half the slices.
  if (detail === 'near') {
    // P6G: the near level's make, wrapping the near torso.
    b.fine = 2;
    if (kind.startsWith('hat:') || kind === 'hood') b.segMin = 12;
    nearMake = true;
  } else if (detail !== 'full') {
    b.segScale = 0.5;
    // P9E0: far folk have rigid limbs, so what they hold or wear on a forearm or shin rides the whole limb.
    b.rigidJoints = true;
  } else if (kind.startsWith('hat:') || kind === 'hood') b.segMin = 12;
  try {
    wear(b, kind);
  } finally {
    nearMake = false;
  }
  return b.build(0.3);
}

function wear(b: RigBuilder, kind: ExtraKind): void {
  if (kind === 'apron') apron(b);
  else if (kind === 'bow') bow(b);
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

/**
 * C4E: the signature outfit of a story character by species (docs/spec/11-residents.md, Story
 * characters), so they can be picked out of a crowd: Pippa Quill the inventor (mouse) in goggles
 * with a satchel of tools, Odette Fenwick the merchant (fox) in a wide hat with a ledger bag,
 * Juniper Reed the musician (rabbit) in a beret and a long scarf with a lute, and the later cast.
 */
export function storyOutfit(species: string, arc?: string): { kind: ExtraKind; color: number }[] {
  // P7H: two characters share a species with an earlier one, so their arcs dress them: Ansel Pendle
  // the clockmaker (a mouse, as Pippa is) in a bowler, a bow tie and a workbench apron, and Myrtle
  // Applewhite the beekeeper (a squirrel) in a straw hat, a pale smock apron and a honey kerchief.
  if (arc === 'clockmaker')
    return [
      { kind: 'hat:bowler', color: 0x2f2b2a },
      { kind: 'bow', color: palette.accentRed },
      { kind: 'apron', color: 0x7a5a3c },
    ];
  if (arc === 'beekeeper')
    return [
      { kind: 'hat:straw', color: 0xd9b96a },
      { kind: 'apron', color: 0xf3ead8 },
      { kind: 'kerchief', color: 0xd9952b },
    ];
  switch (species) {
    case 'mouse':
      return [
        { kind: 'hat:cap', color: palette.teal },
        { kind: 'goggles', color: BRASS },
        { kind: 'satchel', color: 0x9a6b43 },
      ];
    case 'fox':
      return [
        { kind: 'hat:wide', color: palette.roofPlum },
        { kind: 'longscarf', color: palette.mustard },
        { kind: 'satchel', color: 0x34506b },
      ];
    case 'rabbit':
      return [
        { kind: 'hat:beret', color: palette.accentRed },
        { kind: 'longscarf', color: 0x7fa7c4 },
        { kind: 'lute', color: 0x6e8a5a },
      ];
    case 'otter':
      return [
        { kind: 'hat:captain', color: palette.navy },
        { kind: 'longscarf', color: palette.accentRed },
      ];
    case 'hedgehog':
      return [
        { kind: 'shawl', color: 0x8fa37a },
        { kind: 'satchel', color: 0x6e8a5a },
      ];
    default:
      return [
        { kind: 'hat:wide', color: 0x6b4f3a },
        { kind: 'longscarf', color: palette.teal },
        { kind: 'satchel', color: 0x9a6b43 },
      ];
  }
}

// --- Looks: who they are (people.ts) and what they wear, from the look seed, job and tier. --------

/** Cozy clothing colors, picked by the look seed: the shirt, blouse or dress. */
export const CLOTH_COLORS: readonly number[] = [
  palette.teal,
  palette.accentRed,
  palette.mustard,
  palette.navy,
  0x8fa37a, // sage green
  0xd48a86, // dusty rose
  palette.roofPlum,
  0x7fa7c4, // sky
  0xb8693a, // rust
  0x9f8fc4, // lilac
  palette.roofMoss,
  0x5f8fb0, // cornflower
];

const STRAW = 0xd9b96a;
const CREAM = 0xf3ead8;
const LEATHER = 0x8a5a3a;
/** P9E: trousers as a weaver and a dyer make them: browns, greys, a dark blue, an olive. */
const TROUSERS = [0x5b4a3a, 0x6e5a44, 0x4a4f5c, 0x3d475a, 0x5d6048, 0x7b6a54, 0x4d4038] as const;
/** P9E: what shows under a skirt's hem: cream stockings, grey wool, dark wool. */
const STOCKINGS = [0xe6dccb, 0x8a8480, 0x4d4a52] as const;

export interface ResidentLookInput {
  species: string;
  look: number;
  /** Life stage: children are smaller, elders a little shorter and grey. */
  stage?: string;
  /** Tier id: craftsfolk and up wear a little more. */
  tier?: string;
  /** Building def id of the workplace, for work clothes. */
  job?: string;
  /** C4E: a story character, dressed in their signature outfit. P7H: their arc id, when it is known. */
  story?: boolean | string;
  /**
   * P9E: who they are (the resident's id, the household's family name, their given name), so kin look
   * alike and a name is dressed as itself (`personLook`). Without them the look seed stands in.
   */
  id?: number;
  family?: string;
  given?: string;
}

export interface ResidentLook {
  /** The folk (the sim's species id). */
  species: SpeciesId;
  /** P9E: skin, the first tint (named from the days of fur). The same as `skin`. */
  fur: number;
  /** P9E: hair, the second tint of a head or of a whole figure. The same as `hair`. */
  furLight: number;
  /** The shirt, blouse or dress: the body's cloth (a coat's color when one is worn over it). */
  cloth: number;
  /** The body's scale: its build across and deep, its height (a child's 0.7). */
  scale: V3;
  extras: { kind: ExtraKind; color: number }[];
  /** P4F: the work motion for their trade (see `workMotion`). */
  work: WorkMotion;
  /** P9E: who they look like (`personLook`). */
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  beard: Beard;
  bald: boolean;
  build: Build;
  woman: boolean;
  /** P9E: trousers, or the stockings under a skirt: the body's second tint. */
  legs: number;
  /** P9E: sleeves to the wrist (else rolled to the elbow). */
  sleeves: boolean;
  /** P9E: a waistcoat cut from the trousers' cloth, over the shirt. */
  vest: boolean;
  /**
   * P9E: the head's scale against the body's, about the neck (RIG_PIVOTS[RIG.head]): a child's head
   * is bigger for its body and a little rounder; a stout body does not widen the head as far.
   */
  headScale: V3;
  /** P9E: the folk's color, worn as a neckerchief or a scarf. */
  folk: number;
}

/** P4F: how a working resident moves: 0 hammer or chop, 1 dig or rake, 2 stir or knead, 3 sweep or tidy. */
export type WorkMotion = 0 | 1 | 2 | 3;

/** P4F: the work motion for a workplace (a building def id), so the trades do not all chop alike. */
export function workMotion(job?: string): WorkMotion {
  if (!job) return 3;
  if (/(yard|quarry|saw|wood|forest|smith|hall|mason|stone)/.test(job)) return 0;
  if (/(farm|field|plot|garden|orchard|clay|herb|pasture|pen|vegetable)/.test(job)) return 1;
  if (/(bak|dairy|mill|kitchen|granary|brew|cheese)/.test(job)) return 2;
  return 3;
}

/** A child's body against an adult's, and its head against that body (so it stands about four heads tall). */
const CHILD_SCALE = 0.7;
const CHILD_HEAD = 1.234;
/** An elder's height against an adult's. */
const ELDER_HEIGHT = 0.96;
/** A build's width and depth against the middling one. */
const BUILD_SCALE: Record<Build, readonly [number, number]> = {
  slight: [0.92, 0.93],
  middling: [1, 1],
  stout: [1.12, 1.17],
};

const DENIMS = [0x4f6d8f, 0x5d7a99, 0x7a5a3e] as const;
const BOWS = [palette.accentRed, 0xd48a86, palette.mustard, 0xf7f4ec] as const;
/** Workplaces whose hands mostly wear overalls (fields, pens and yards). */
const OVERALLS_JOBS: ReadonlySet<string> = new Set([
  'builders-yard',
  'clay-pit',
  'dairy',
  'farmhouse',
  'farmstead',
  'herb-garden',
  'orchard',
  'sheep-pasture',
  'vegetable-plot',
]);

const frac = (x: number): number => x - Math.floor(x);
const isNeckwear = (k: ExtraKind): boolean =>
  k === 'kerchief' || k === 'scarf' || k === 'longscarf' || k === 'shawl';

/**
 * Who a resident looks like and what they wear, the same every time for the same input. The person
 * (skin, hair, build, a beard) is `personLook`; the clothes come from the look seed: a shirt or a
 * blouse, trousers or a skirt, a waistcoat for some, and work clothes by the job: bakers in white
 * aprons and toques, farmers in straw hats, fishers in sou'westers. Everyone wears their folk's color
 * at the neck, as a neckerchief or a scarf.
 */
export function residentLook(input: ResidentLookInput): ResidentLook {
  const sp: SpeciesId = isSpecies(input.species) ? input.species : 'rabbit';
  const folk = SPECIES_ART[sp].folk;
  const stage = input.stage ?? 'adult';
  const child = stage === 'child';
  const person = personLook(
    input.id ?? input.look,
    input.family ?? `${sp} ${input.look % 9}`,
    stage,
    input.given,
  );
  const rnd = seeded(input.look * 7919 + 13);
  // The first roll once picked a fur; it now picks among the smaller things below, and the rolls
  // after it stay where they were, so the shirt and the work clothes are what they were for a seed.
  const spare = rnd();
  const cloth = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  const other =
    CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 3 + Math.floor(rnd() * 6)) % CLOTH_COLORS.length]!;
  const extras: { kind: ExtraKind; color: number }[] = [];
  const roll = rnd();
  const outfit = rnd();
  const accent = rnd();
  let second = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  if (second === cloth) second = CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 5) % CLOTH_COLORS.length]!;
  if (!child) {
    switch (input.job) {
      case 'bakery':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:baker', color: 0xfbf8f2 });
        break;
      case 'farmhouse':
      case 'vegetable-plot':
        extras.push({ kind: 'hat:straw', color: STRAW });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'fishers-hut':
        extras.push({ kind: 'hat:souwester', color: palette.mustard });
        break;
      case 'foresters-lodge':
      case 'woodcutter':
        extras.push({ kind: 'hat:felt', color: roll < 0.5 ? 0x4f6a3e : 0x6b4f3a });
        break;
      case 'quarry':
      case 'sawpit':
        extras.push({ kind: 'apron', color: LEATHER }, { kind: 'hat:cap', color: other });
        break;
      case 'builders-yard':
      case 'town-hall':
        extras.push({ kind: 'hat:cap', color: other });
        if (roll < 0.4) extras.push({ kind: 'apron', color: LEATHER });
        break;
      case 'windmill':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:cap', color: 0xe9e1d2 });
        break;
      case 'market-stall':
        extras.push({ kind: 'apron', color: 0xe9eef2 });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'storehouse':
        extras.push(roll < 0.5 ? { kind: 'hat:cap', color: other } : { kind: 'scarf', color: folk });
        break;
      default:
        if (roll < 0.3) extras.push({ kind: 'scarf', color: folk });
        else if (roll < 0.45) extras.push({ kind: 'hat:cap', color: other });
    }
    // Tier details: the better off dress up a little.
    const hasHat = extras.some((e) => e.kind.startsWith('hat:'));
    if (input.tier === 'merchant' && !hasHat) extras.push({ kind: 'hat:bowler', color: 0x3b3229 });
    if (input.tier === 'patron') {
      for (let i = extras.length - 1; i >= 0; i--)
        if (extras[i]!.kind.startsWith('hat:')) extras.splice(i, 1);
      extras.push({ kind: 'hat:top', color: 0x2f2a33 });
    }
    if (input.tier === 'craftsfolk' && !extras.some((e) => e.kind === 'scarf') && roll > 0.5)
      extras.push({ kind: 'scarf', color: folk });
  } else if (roll < 0.35) {
    extras.push({ kind: 'scarf', color: folk });
  }
  // C4E: a story character wears their signature outfit instead (a child is not one yet).
  const story = !!input.story && !child;
  if (story) {
    extras.length = 0;
    extras.push(...storyOutfit(sp, typeof input.story === 'string' ? input.story : undefined));
  }
  const has = (k: (kind: ExtraKind) => boolean): boolean => extras.some((e) => k(e.kind));
  const hat = has((k) => k.startsWith('hat:'));
  // Below the waist: trousers; overalls for field and yard hands; a skirt for most women and girls
  // (a dress when it is cut from the blouse's cloth), over stockings.
  let legs: number = TROUSERS[Math.floor(outfit * 997) % TROUSERS.length]!;
  const fieldHand = !!input.job && OVERALLS_JOBS.has(input.job);
  const inOveralls =
    !story &&
    !child &&
    !has((k) => k === 'apron') &&
    (fieldHand ? outfit < 0.65 : outfit >= 0.32 && outfit < 0.42);
  const inSkirt = !inOveralls && person.woman && spare < (child ? 0.82 : 0.88);
  if (inOveralls) {
    legs = DENIMS[Math.floor(outfit * 997) % DENIMS.length]!;
    extras.push({ kind: 'overalls', color: legs });
  } else if (inSkirt) {
    legs = STOCKINGS[Math.floor(frac(spare * 31) * STOCKINGS.length)]!;
    extras.push({ kind: 'skirt', color: frac(spare * 7) < 0.35 ? cloth : second });
  }
  if (person.woman && !hat && !story && accent > (child ? 0.72 : 0.88))
    extras.push({ kind: 'bow', color: BOWS[Math.floor(outfit * 97) % BOWS.length]! });
  // A waistcoat from the trousers' cloth, more often on those who have come up in the world.
  const dressy = input.tier === 'craftsfolk' || input.tier === 'merchant' || input.tier === 'patron';
  const vest = !inOveralls && !inSkirt && frac(spare * 13) < (child ? 0.15 : dressy ? 0.7 : 0.38);
  const sleeves =
    stage === 'elder' ||
    input.tier === 'merchant' ||
    input.tier === 'patron' ||
    frac(spare * 17) < (child ? 0.4 : 0.3);
  // The folk's color at the neck: whatever is worn there takes it, and a neckerchief if nothing is.
  for (const e of extras) if (isNeckwear(e.kind)) e.color = folk;
  if (!has(isNeckwear)) extras.push({ kind: 'kerchief', color: folk });
  const [wide, deep] = BUILD_SCALE[person.build];
  const k = child ? CHILD_SCALE : 1;
  const scale: V3 = [k * wide, k * person.height * (stage === 'elder' ? ELDER_HEIGHT : 1), k * deep];
  const hk = CHILD_SCALE * CHILD_HEAD;
  const headWorld: V3 = child ? [hk * 1.04, hk, hk * 1.04] : [wide ** 0.3, 1, deep ** 0.3];
  return {
    species: sp,
    fur: person.skin,
    furLight: person.hair,
    cloth,
    scale,
    extras,
    work: workMotion(input.job),
    skin: person.skin,
    hair: person.hair,
    hairStyle: person.style,
    beard: person.beard,
    bald: person.bald,
    build: person.build,
    woman: person.woman,
    legs,
    sleeves,
    vest,
    headScale: [headWorld[0] / scale[0], headWorld[1] / scale[1], headWorld[2] / scale[2]],
    folk,
  };
}

/**
 * The `resident` kit (content species name it in `art.kit`): one figure with its tints baked in,
 * for the gallery and anything that wants a single still resident. Params: species, look.
 */
export const resident: Kit = {
  id: 'resident',
  kind: 'decor',
  build(opts) {
    const species = String(opts?.params?.species ?? 'rabbit');
    const lookSeed = Number(opts?.params?.look ?? opts?.seed ?? 1);
    const look = residentLook({ species, look: lookSeed });
    // P6G: `params.level: 'near'` gives the near figure, its small things all there (a carter up close).
    const detail: ResidentDetail =
      opts?.lod === 'low' ? 'simple' : opts?.params?.level === 'near' ? 'near' : 'full';
    const g = figureGeometry(look.hairStyle, detail, {
      beard: look.beard,
      bald: look.bald,
      tints: { cloth: look.cloth, fur: look.skin, furLight: look.hair },
    });
    return g.scale(look.scale[0], look.scale[1], look.scale[2]);
  },
};

// ------------------------------------------------------------------------------------ P5E: props

/**
 * P5E: what folk hold and use in their doings by the hour (docs/spec/17-presentation.md, A living
 * village), drawn by the agents layer with the resident material. Held props sit in the figure's
 * frame (feet at y 0, facing +z) and are bound to the arm that holds them, so they swing with it:
 * a broom, a watering can, a pipe and a snowball in the right hand; a newspaper, laundry, a ball and
 * an umbrella held still in front (their poses keep the hands there). Free props stand in the world
 * on their own: a ball or a snowball in flight, a skipping rope turning, a chalked hopscotch grid,
 * a snowman.
 */
export type PropKind =
  | 'ball'
  | 'basket'
  | 'broom'
  | 'can'
  | 'chalk'
  | 'hammer'
  | 'lantern'
  | 'laundry'
  | 'lute'
  | 'paper'
  | 'pipe'
  | 'plank'
  | 'recorder'
  | 'reedpipe'
  | 'rope'
  | 'snowball'
  | 'snowman'
  | 'umbrella';

export const PROP_KINDS: readonly PropKind[] = [
  'ball',
  'basket',
  'broom',
  'can',
  'chalk',
  'hammer',
  'lantern',
  'laundry',
  'lute',
  'paper',
  'pipe',
  'plank',
  'recorder',
  'reedpipe',
  'rope',
  'snowball',
  'snowman',
  'umbrella',
];

/** P5E: where the right hand holds things at rest, in the figure's frame (the right arm's paw). */
export const HAND_R: V3 = [-0.069, 0.07, 0.008];
/** P5E: the skipping rope's loop: its ends at x -0.5 and 0.5 and its belly a unit below, in its own frame. */
export const ROPE_SPAN = 1;

/** P5E: a besom broom in the right hand, its handle down and forward to the bristles. */
function broom(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const wood: Channel = { ...fixed(0x9a7448, arm), surface: SURFACE.woodGrain };
  const [hx, hy, hz] = HAND_R;
  // At rest the arm hangs, so the handle runs straight down from above the hand; the sweep raises
  // the arm about 50 degrees forward, which lays it down at the ground ahead.
  b.tube(
    [
      [hx + 0.004, hy + 0.035, hz],
      [hx + 0.006, hy - 0.06, hz],
      [hx + 0.008, hy - 0.15, hz],
    ],
    [0.0055, 0.0055, 0.006],
    4,
    wood,
  );
  b.tube(
    [
      [hx + 0.008, hy - 0.145, hz],
      [hx + 0.008, hy - 0.2, hz],
      [hx + 0.008, hy - 0.215, hz],
    ],
    [0.017, 0.026, 0.02],
    6,
    fixed(0xc9a45c, arm),
  );
  b.nub([hx + 0.008, hy - 0.145, hz], [0.012, 0.006, 0.012], fixed(0x6b4a30, arm));
}

/** P5E: a green tin watering can in the right hand, its spout forward and down. */
function can(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const tin = fixed(0x5f8a6a, arm);
  const [hx, hy, hz] = HAND_R;
  b.ellipsoid([hx, hy - 0.035, hz + 0.01], [0.026, 0.028, 0.03], 8, 3, () => tin);
  b.tube(
    [
      [hx, hy - 0.035, hz + 0.035],
      [hx, hy - 0.02, hz + 0.07],
      [hx, hy - 0.01, hz + 0.085],
    ],
    [0.006, 0.005, 0.008],
    5,
    tin,
  );
  b.tube(
    [
      [hx, hy - 0.012, hz - 0.012],
      [hx, hy + 0.008, hz + 0.008],
      [hx, hy - 0.012, hz + 0.028],
    ],
    [0.003, 0.003, 0.003],
    3,
    fixed(0x4a6e55, arm),
  );
}

/** P5E: a briar pipe in the right hand, the bowl up, the stem toward the mouth. */
function pipe(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  b.tube(
    [
      [hx + 0.004, hy + 0.004, hz + 0.004],
      [hx + 0.02, hy + 0.012, hz + 0.01],
      [hx + 0.034, hy + 0.024, hz + 0.012],
    ],
    [0.0028, 0.0028, 0.0026],
    4,
    fixed(0x3b2a20, arm),
  );
  b.tube(
    [
      [hx - 0.004, hy - 0.006, hz + 0.002],
      [hx - 0.004, hy + 0.012, hz + 0.002],
    ],
    [0.0085, 0.0095],
    6,
    fixed(0x7a4a2c, arm),
  );
  b.nub([hx - 0.004, hy + 0.012, hz + 0.002], [0.007, 0.002, 0.007], fixed(0xe0783a, arm));
}

/**
 * P7I: a carpenter's hammer in the right hand, the shaft forward from the fist and the iron head at
 * its end (a raised arm swings it up and over, as the work motion does for a chop).
 */
function hammer(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  const wood: Channel = { ...fixed(0xa5784a, arm), surface: SURFACE.woodGrain };
  b.tube(
    [
      [hx, hy - 0.004, hz - 0.012],
      [hx, hy - 0.002, hz + 0.04],
      [hx, hy, hz + 0.088],
    ],
    [0.0042, 0.0038, 0.0034],
    4,
    wood,
  );
  const iron = fixed(0x55595f, arm);
  b.box(hx - 0.012, hy - 0.012, hz + 0.08, hx + 0.012, hy + 0.012, hz + 0.1, iron);
  // The claw, a little tail of iron behind the head.
  b.nub([hx, hy + 0.004, hz + 0.076], [0.005, 0.006, 0.012], iron);
}

/** P7I: a plank carried in both hands in front of the chest (the hands forward), bare pale wood. */
function plank(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0xdcb682), surface: SURFACE.woodGrain };
  const end = fixed(0xb98a58);
  b.box(-0.2, 0.125, 0.085, 0.2, 0.142, 0.135, wood);
  // A second board under it, shorter, so it reads as timber and not a ruler.
  b.box(-0.17, 0.108, 0.088, 0.17, 0.125, 0.132, { ...wood, shade: 0.9 });
  b.box(-0.202, 0.108, 0.088, -0.2, 0.142, 0.135, end);
  b.box(0.2, 0.108, 0.088, 0.202, 0.142, 0.135, end);
}

/** P5E: a newspaper held open in front of the chest (sitting or standing with both hands forward). */
function paper(b: RigBuilder): void {
  const page = fixed(0xf1ead8);
  const print = fixed(0xbdb5a4);
  const y0 = 0.115;
  const y1 = 0.205;
  const z = 0.095;
  // Two leaves meeting at the fold, angled toward the reader.
  b.quad([-0.075, y0, z - 0.02], [0, y0, z], [0, y1, z + 0.01], [-0.075, y1, z - 0.01], page, [0, 0.2, 1]);
  b.quad([0, y0, z], [0.075, y0, z - 0.02], [0.075, y1, z - 0.01], [0, y1, z + 0.01], page, [0, 0.2, 1]);
  // A headline and columns, a shade darker, just off the page.
  b.quad(
    [-0.065, 0.185, z - 0.012],
    [-0.01, 0.185, z + 0.003],
    [-0.01, 0.196, z + 0.008],
    [-0.065, 0.196, z - 0.007],
    fixed(0x4a4038),
    [0, 0.2, 1],
  );
  for (const x of [-0.06, 0.012]) {
    const x1 = x + 0.05;
    const zz = (xx: number): number => z - (Math.abs(xx) / 0.075) * 0.02 + 0.0015;
    b.quad(
      [x, 0.125, zz(x)],
      [x1, 0.125, zz(x1)],
      [x1, 0.175, zz(x1) + 0.006],
      [x, 0.175, zz(x) + 0.006],
      print,
      [0, 0.2, 1],
    );
  }
}

/**
 * P5E: a washing line on two props in front of the figure, a sheet being pegged out in the middle
 * (the hands up at it, MOTION.reach) and a shirt and a pair of socks already hung beside it.
 */
function laundry(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0x8a6a48), surface: SURFACE.woodGrain };
  const lineY = 0.222;
  const z = 0.082;
  for (const x of [-0.3, 0.3])
    b.tube(
      [
        [x, 0, z],
        [x, lineY + 0.02, z],
      ],
      [0.006, 0.005],
      4,
      wood,
    );
  b.tube(
    [
      [-0.3, lineY, z],
      [0, lineY - 0.008, z],
      [0.3, lineY, z],
    ],
    [0.0018, 0.0018, 0.0018],
    3,
    fixed(0xe8e0d0),
  );
  // Cloth hanging from the line, both faces, gently rippled.
  const hang = (x0: number, x1: number, drop: number, hex: number, cols: number): void => {
    for (let i = 0; i < cols; i++) {
      const xa = x0 + ((x1 - x0) * i) / cols;
      const xb = x0 + ((x1 - x0) * (i + 1)) / cols;
      const za = z + Math.sin(i * 1.7) * 0.005;
      const zb = z + Math.sin((i + 1) * 1.7) * 0.005;
      const top = lineY - 0.004;
      const ch = fixed(hex);
      b.quad([xa, top - drop, za], [xb, top - drop, zb], [xb, top, zb], [xa, top, za], ch, [0, 0, 1]);
      b.quad([xb, top - drop, zb], [xa, top - drop, za], [xa, top, za], [xb, top, zb], ch, [0, 0, -1]);
    }
  };
  hang(-0.085, 0.085, 0.1, 0xf6f2e8, 6);
  hang(-0.085, 0.085, 0.008, 0x7fa7c4, 1);
  // A shirt: a body and two short sleeves.
  hang(0.14, 0.215, 0.075, 0xd48a86, 2);
  hang(0.12, 0.235, 0.022, 0xd48a86, 2);
  // A pair of socks.
  hang(-0.215, -0.2, 0.045, 0x5f8a6a, 1);
  hang(-0.185, -0.17, 0.045, 0x5f8a6a, 1);
  for (const x of [-0.07, 0.07, 0.15, 0.2, -0.207, -0.177])
    b.box(x - 0.003, lineY - 0.008, z - 0.003, x + 0.003, lineY + 0.006, z + 0.003, wood);
}

/** P5E: a wicker laundry basket on the ground beside the figure. */
function basket(b: RigBuilder): void {
  const wicker: Channel = { ...fixed(0xb88a50), surface: SURFACE.woodGrain };
  b.lathe({
    rows: [
      { y: 0.0, rx: 0.035, rz: 0.028 },
      { y: 0.035, rx: 0.045, rz: 0.035 },
      { y: 0.042, rx: 0.047, rz: 0.037 },
    ],
    seg: 10,
    cx: 0.11,
    cz: 0.04,
    face: () => wicker,
  });
  b.ellipsoid(
    [0.11, 0.04, 0.04],
    [0.04, 0.012, 0.03],
    8,
    2,
    () => fixed(0xece6d8),
    Math.PI / 8,
    0,
    Math.PI / 2,
  );
}

/** P5E: a ball, a unit across (scaled where it is drawn): red with a cream band. */
function ball(b: RigBuilder): void {
  b.ellipsoid([0, 0, 0], [0.5, 0.5, 0.5], 10, 5, (_x, y) =>
    Math.abs(y) < 0.3 ? fixed(0xf0e2c0) : fixed(0xc0523e),
  );
}

/** P5E: a snowball, a unit across. */
function snowball(b: RigBuilder): void {
  b.ellipsoid([0, 0, 0], [0.5, 0.47, 0.5], 8, 4, () => fixed(0xf4f6f8));
}

/** P5E: a skipping rope's loop (ROPE_SPAN): the ends at x -0.5 and 0.5, the belly at y -1. */
function rope(b: RigBuilder): void {
  const pts: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    pts.push([u - 0.5, -Math.sin(u * Math.PI), 0]);
  }
  b.tube(
    pts,
    pts.map(() => 0.045),
    4,
    fixed(0xf0dca8),
  );
}

/** P5E: a hopscotch grid chalked on the ground, about 0.9 tiles long along +z, from z 0. */
function chalk(b: RigBuilder): void {
  const white = fixed(0xe9e6de);
  const w = 0.007;
  const y = 0.004;
  const line = (x0: number, z0: number, x1: number, z1: number): void => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w;
    const nz = (dx / l) * w;
    b.quad(
      [x0 - nx, y, z0 - nz],
      [x1 - nx, y, z1 - nz],
      [x1 + nx, y, z1 + nz],
      [x0 + nx, y, z0 + nz],
      white,
      [0, 1, 0],
    );
  };
  const s = 0.15;
  // One, one, two, one, two, and the round home at the top.
  const rows: number[] = [1, 1, 2, 1, 2];
  rows.forEach((n, i) => {
    const z0 = i * s;
    const z1 = z0 + s;
    const half = (n * s) / 2;
    line(-half, z0, half, z0);
    line(-half, z1, half, z1);
    line(-half, z0, -half, z1);
    line(half, z0, half, z1);
    if (n === 2) line(0, z0, 0, z1);
  });
  const top = rows.length * s;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI;
    const a1 = ((i + 1) / 8) * Math.PI;
    line(
      Math.cos(a0) * s * 0.75,
      top + Math.sin(a0) * s * 0.75,
      Math.cos(a1) * s * 0.75,
      top + Math.sin(a1) * s * 0.75,
    );
  }
}

/** P5E: a snowman about 0.32 tall: three balls, coal eyes, a carrot nose, twig arms and a knitted hat. */
function snowman(b: RigBuilder): void {
  const snow = fixed(0xf4f6f8);
  b.ellipsoid([0, 0.07, 0], [0.085, 0.075, 0.085], 10, 5, () => snow);
  b.ellipsoid([0, 0.175, 0], [0.062, 0.058, 0.062], 10, 5, () => snow);
  b.ellipsoid([0, 0.26, 0], [0.045, 0.045, 0.045], 10, 5, () => snow);
  const coal = fixed(0x2a221c);
  for (const s of [-1, 1]) b.nub([s * 0.016, 0.27, 0.04], [0.0065, 0.0065, 0.004], coal);
  for (const y of [0.15, 0.175, 0.2]) b.nub([0, y, 0.06], [0.006, 0.006, 0.004], coal);
  b.tube(
    [
      [0, 0.258, 0.04],
      [0, 0.256, 0.075],
    ],
    [0.008, 0.001],
    5,
    fixed(0xe0783a),
  );
  const twig = fixed(0x6b4a30);
  for (const s of [-1, 1])
    b.tube(
      [
        [s * 0.05, 0.19, 0],
        [s * 0.1, 0.22, 0.01],
        [s * 0.13, 0.25, 0.0],
      ],
      [0.005, 0.004, 0.003],
      3,
      twig,
    );
  b.lathe({
    rows: [
      { y: 0.285, rx: 0.044, rz: 0.044 },
      { y: 0.3, rx: 0.042, rz: 0.042 },
      { y: 0.318, rx: 0.026, rz: 0.026 },
      { y: 0.326, rx: 0, rz: 0 },
    ],
    seg: 10,
    face: () => fixed(0xc0523e),
  });
  b.nub([0, 0.33, 0], [0.012, 0.012, 0.012], fixed(0xf2ead8));
}

/** P5E: an umbrella held up over the head (the arm in HOLD_UP), its canopy in the instance color. */
function umbrella(b: RigBuilder): void {
  const top: V3 = [-0.012, 0.395, 0.035];
  b.tube([[-0.04, 0.17, 0.085], [-0.026, 0.28, 0.06], top], [0.0035, 0.0035, 0.003], 4, fixed(0x3b3229));
  b.tube(
    [
      [-0.044, 0.182, 0.088],
      [-0.048, 0.164, 0.09],
      [-0.04, 0.158, 0.096],
    ],
    [0.004, 0.004, 0.004],
    3,
    fixed(0x8a5a3a),
  );
  // Eight panels from the crown down to a scalloped rim, a little domed.
  const n = 8;
  const r = 0.125;
  const rim = top[1] - 0.06;
  const mid = top[1] - 0.025;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p = (a: number, rr: number, y: number): V3 => [
      top[0] + Math.sin(a) * rr,
      y,
      top[2] + Math.cos(a) * rr,
    ];
    const ch = i % 2 ? cloth : { ...cloth, shade: 0.8 };
    b.tri(top, p(a0, r * 0.6, mid), p(a1, r * 0.6, mid), ch, [Math.sin(am), 1, Math.cos(am)]);
    b.quad(p(a0, r * 0.6, mid), p(a0, r, rim), p(a1, r, rim), p(a1, r * 0.6, mid), ch, [
      Math.sin(am),
      0.6,
      Math.cos(am),
    ]);
    // The underside, darker, so it is not see-through from below.
    b.quad(
      p(a1, r * 0.6, mid - 0.002),
      p(a1, r, rim - 0.002),
      p(a0, r, rim - 0.002),
      p(a0, r * 0.6, mid - 0.002),
      { ...cloth, shade: 0.55 },
      [0, -1, 0],
    );
    b.tri(
      top,
      p(a1, r * 0.6, mid - 0.002),
      p(a0, r * 0.6, mid - 0.002),
      { ...cloth, shade: 0.55 },
      [0, -1, 0],
    );
  }
  b.nub([top[0], top[1] + 0.006, top[2]], [0.005, 0.008, 0.005], fixed(0x3b3229));
}

/** P5E: geometry for a prop (PropKind). Free props come out at a unit or their own size; see each. */
export function propGeometry(kind: PropKind, near = false): BufferGeometry {
  const b = new RigBuilder();
  // P6G: the near level's make for what is held up close.
  if (near) b.fine = 2;
  if (kind === 'ball') ball(b);
  else if (kind === 'basket') basket(b);
  else if (kind === 'broom') broom(b);
  else if (kind === 'can') can(b);
  else if (kind === 'chalk') chalk(b);
  else if (kind === 'hammer') hammer(b);
  else if (kind === 'lantern') poleLantern(b);
  else if (kind === 'laundry') laundry(b);
  else if (kind === 'lute') heldLute(b);
  else if (kind === 'paper') paper(b);
  else if (kind === 'pipe') pipe(b);
  else if (kind === 'plank') plank(b);
  else if (kind === 'recorder') recorder(b);
  else if (kind === 'reedpipe') reedPipe(b);
  else if (kind === 'rope') rope(b);
  else if (kind === 'snowball') snowball(b);
  else if (kind === 'snowman') snowman(b);
  else umbrella(b);
  return b.build(0.3);
}
