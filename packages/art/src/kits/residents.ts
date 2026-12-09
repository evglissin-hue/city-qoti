// Residents: the seven woodland folk from one parametric body (docs/spec/17-presentation.md,
// "Residents"). About 0.3 tile tall with storybook proportions: a round body in a little vest, a
// big head, and species parts (ears, snouts, tails, stripes, spines). Fur and clothes are tinted
// per instance (see rig.ts paint channels), so one mesh per species and level of detail serves the
// whole town. Hats, aprons and scarves are separate meshes worn on top, by job and tier.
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
  RigBuilder,
  type Channel,
  type LatheRow,
  type Paint,
  type Rig,
  type SoftPaint,
} from '../rig';
import { SURFACE } from '../surface';
import { lantern as poleLantern, lute as heldLute, recorder, reedPipe } from './instruments';
import type { Kit } from './types';

export type SpeciesId = 'badger' | 'fox' | 'hedgehog' | 'mouse' | 'otter' | 'rabbit' | 'squirrel';
/** P6G: `near` is the full figure at a finer make, with the small things only a close look earns. */
export type ResidentDetail = 'full' | 'near' | 'simple' | 'dot';
export type HatKind =
  'baker' | 'beret' | 'bowler' | 'cap' | 'captain' | 'felt' | 'knit' | 'souwester' | 'straw' | 'top' | 'wide';
/**
 * C4E: story characters' signature pieces (a satchel, a long scarf, goggles, a lute, a shawl) and
 * the sling a parent carries a baby in.
 */
export type ExtraKind =
  | 'apron'
  | 'bouquet'
  | 'bow'
  | 'buttonhole'
  | 'cloak'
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
  /** Body proportions (x, y, z), applied by the instance matrix so clothes fit too. */
  scale: V3;
  /** Fur palettes: [main, light]. A resident's look seed picks one. */
  furs: [number, number][];
  /** Snout length and width factor. */
  snout: [number, number];
  nose: number;
  /** Paws and feet: null for fur colored. */
  socks: number | null;
}

const INK = 0x2a221c;
const PINK = 0xe2a29a;
/** C4P: a catchlight in each eye and a touch of blush, so faces look awake. */
const GLINT = 0xfbf8f0;
const BLUSH = 0xe6a19b;
const NOSE_DARK = 0x3a2c26;

export const SPECIES_ART: Record<SpeciesId, SpeciesArt> = {
  badger: {
    scale: [1.14, 0.96, 1.1],
    furs: [
      [0x8b8783, 0xf2eee8],
      [0x77736f, 0xebe7e0],
      [0x9d978f, 0xf6f2ea],
    ],
    snout: [0.034, 1],
    nose: NOSE_DARK,
    socks: 0x34302d,
  },
  fox: {
    scale: [0.96, 1.04, 0.98],
    furs: [
      [0xc9652d, 0xf4ece0],
      [0xd57b38, 0xf6efe4],
      [0xb85a2b, 0xefe4d4],
      [0xcf9a5e, 0xf5ede0],
    ],
    snout: [0.042, 0.85],
    nose: NOSE_DARK,
    socks: 0x3d2b22,
  },
  hedgehog: {
    scale: [1.06, 0.92, 1.04],
    furs: [
      [0x6e5541, 0xdcc6a6],
      [0x5f4a3a, 0xd3bb98],
      [0x7e6550, 0xe2cfb2],
    ],
    snout: [0.04, 0.8],
    nose: NOSE_DARK,
    socks: null,
  },
  mouse: {
    scale: [0.86, 0.86, 0.86],
    furs: [
      [0xa79a8d, 0xf1e6dc],
      [0x8d7b6a, 0xe9dccf],
      [0xc8b49c, 0xf6eee4],
      [0x9b8f86, 0xece6e0],
    ],
    snout: [0.032, 0.85],
    nose: PINK,
    socks: null,
  },
  otter: {
    scale: [0.94, 1.04, 0.96],
    furs: [
      [0x6f4c35, 0xd6bd9c],
      [0x7d5a3f, 0xe2cba9],
      [0x5d4130, 0xc9ad8b],
    ],
    snout: [0.026, 1.3],
    nose: NOSE_DARK,
    socks: null,
  },
  rabbit: {
    scale: [1, 1, 1],
    furs: [
      [0x9c7a5b, 0xeadfcf],
      [0x8e8a84, 0xe9e5de],
      [0xd8c2a0, 0xf6efe2],
      [0x7a5a43, 0xe0cdb5],
    ],
    snout: [0.022, 1],
    nose: PINK,
    socks: null,
  },
  squirrel: {
    scale: [0.92, 0.95, 0.92],
    furs: [
      [0xa9552c, 0xf0dcc0],
      [0xb8683a, 0xf3e3c8],
      [0x8f8b88, 0xeeeae4],
    ],
    snout: [0.024, 0.95],
    nose: NOSE_DARK,
    socks: null,
  },
};

export function isSpecies(id: string): id is SpeciesId {
  return (SPECIES_IDS as readonly string[]).includes(id);
}

const fur: Channel = { hex: 0xffffff, paint: PAINT.fur };
const furLight: Channel = { hex: 0xffffff, paint: PAINT.furLight };
// V2C: clothes carry the cloth surface id (the resident material reads it later).
const cloth: Channel = { hex: 0xffffff, paint: PAINT.cloth, surface: SURFACE.cloth };
const fixed = (hex: number, rig?: Rig): Channel => ({ hex, ...(rig !== undefined ? { rig } : {}) });
const onRig = (ch: Channel, rig: Rig): Channel => ({ ...ch, rig });

// Shared body numbers (figure space: feet at y 0, facing +z). P4F: a head about 37% of the figure's
// height on a short neck, a torso that narrows at the waist, short legs, tapered arms with mitten hands.
const HEAD_C: V3 = [0, 0.215, 0.004];
const HEAD_R: V3 = [0.058, 0.052, 0.054];

/** The torso's rings from the neck down (y, x radius, z radius): round shoulders, a waist, a rounded seat. */
/** The torso's slices, shared by everything that wraps it. */
const TORSO_SEG = 12;
const TORSO_ROWS: LatheRow[] = [
  { y: 0.17, rx: 0.018, rz: 0.017 },
  { y: 0.16, rx: 0.034, rz: 0.03 },
  { y: 0.151, rx: 0.056, rz: 0.043 },
  { y: 0.14, rx: 0.062, rz: 0.049 },
  { y: 0.108, rx: 0.052, rz: 0.047 },
  { y: 0.093, rx: 0.051, rz: 0.048 },
  { y: 0.079, rx: 0.058, rz: 0.049 },
  { y: 0.064, rx: 0.046, rz: 0.04 },
  { y: 0.058, rx: 0, rz: 0 },
];

/** P6G: the near level's torso, twice the rings on a smooth curve through the full level's. */
const TORSO_ROWS_NEAR: LatheRow[] = refine(
  TORSO_ROWS.map((r) => [r.y, r.rx, r.rz]),
  2,
  [1, 2],
  (r) => r[1] === 0 && r[2] === 0,
).map(([y, rx, rz]) => ({ y: y!, rx: rx!, rz: rz! }));
/** P6G: set while a near piece is built, so what wraps the torso wraps the smooth one. */
let nearMake = false;

/** The torso's radii at a height (linear between rings), so clothes can wrap it. */
export function torsoAt(y: number): [number, number] {
  const r = nearMake ? TORSO_ROWS_NEAR : TORSO_ROWS;
  if (y >= r[0]!.y) return [r[0]!.rx, r[0]!.rz];
  for (let i = 0; i < r.length - 1; i++) {
    const hi = r[i]!;
    const lo = r[i + 1]!;
    if (y <= hi.y && y >= lo.y) {
      const u = (y - lo.y) / (hi.y - lo.y);
      return [lo.rx + (hi.rx - lo.rx) * u, lo.rz + (hi.rz - lo.rz) * u];
    }
  }
  return [0, 0];
}

/** Rings that hug the torso between two heights, `off` outside it (a vest, overalls, a shawl). */
function torsoShell(y0: number, y1: number, n: number, off: number, flare = 0): LatheRow[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const y = y0 + (y1 - y0) * u;
    const [rx, rz] = torsoAt(y);
    return { y, rx: rx + off + flare * u, rz: rz + off + flare * u };
  });
}

const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, c: number, w: number): number => Math.max(0, 1 - ((x - c) / w) ** 2);

/** Soft light-fur markings on the head, from the smooth normal (no stepped facets). */
function headTint(sp: SpeciesId): (n: V3) => SoftPaint {
  return ([nx, ny, nz]) => {
    switch (sp) {
      case 'badger': {
        // A white face with two dark stripes that run up over the eyes and across the crown.
        // P6G: wide enough to show round the eyes, drawing in toward the nose and out toward the ears.
        const stripe =
          ss(0, 0.55, bump(Math.abs(nx), 0.47 + 0.14 * ny, 0.3)) * ss(-0.62, -0.2, ny) * ss(-0.35, 0.15, nz);
        return { t: ss(-0.5, 0.1, nz), shade: 1 - 0.8 * stripe };
      }
      case 'fox':
        return {
          t: Math.max(
            ss(0.3, 0.7, nz) * ss(0.25, -0.25, ny),
            ss(0.4, 0.75, Math.abs(nx)) * ss(0.1, -0.35, ny) * ss(-0.3, 0.2, nz),
          ),
        };
      case 'otter':
        return { t: ss(0.15, 0.55, nz) * ss(0.35, -0.2, ny) };
      case 'hedgehog':
        return { t: ss(-0.05, 0.45, nz) * ss(0.55, -0.1, ny) };
      default:
        return { t: ss(0.45, 0.8, nz) * ss(0.2, -0.4, ny) };
    }
  };
}

/** A point on the head's surface at (x, y), `lift` outside it, so strokes and patches hug it. */
function onHead(x: number, y: number, lift = 0): V3 {
  const u = x / HEAD_R[0];
  const v = (y - HEAD_C[1]) / HEAD_R[1];
  const w = Math.sqrt(Math.max(0.0001, 1 - u * u - v * v));
  return [x, y, HEAD_C[2] + HEAD_R[2] * w + lift];
}

function ellipsoidRows(c: V3, r: V3, rings: number): LatheRow[] {
  return Array.from({ length: rings + 1 }, (_, i) => {
    const t = (i / rings) * Math.PI;
    return { y: c[1] + r[1] * Math.cos(t), rx: r[0] * Math.sin(t), rz: r[2] * Math.sin(t) };
  });
}

/** The head: smooth fur with soft species markings. */
function head(b: RigBuilder, sp: SpeciesId, simple = false): void {
  b.lathe({
    rows: ellipsoidRows(HEAD_C, HEAD_R, simple ? 3 : 7),
    seg: simple ? 7 : 16,
    cz: HEAD_C[2],
    rig: RIG.head,
    ...(simple ? { face: () => ({ ...fur, rig: RIG.head }) } : { tint: headTint(sp) }),
  });
}

/** Where each species' brows sit: inner and outer end height and how far they arch (mood: raised, level, down). */
const BROWS: Record<SpeciesId, { inner: number; outer: number; arch: number; w: number }> = {
  badger: { inner: -0.002, outer: 0.0, arch: 0.001, w: 0.0045 },
  fox: { inner: -0.001, outer: 0.0025, arch: 0.0015, w: 0.0035 },
  hedgehog: { inner: 0.0, outer: 0.0, arch: 0.002, w: 0.0035 },
  mouse: { inner: 0.003, outer: -0.001, arch: 0.002, w: 0.003 },
  otter: { inner: 0.001, outer: 0.001, arch: 0.003, w: 0.0035 },
  rabbit: { inner: 0.003, outer: -0.001, arch: 0.002, w: 0.0033 },
  squirrel: { inner: 0.002, outer: 0.0, arch: 0.003, w: 0.0033 },
};

/** A flat ellipse that hugs the head at (x, y): a painted eye, a catchlight. */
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
      [x * 6, (y - HEAD_C[1]) * 6, 1],
    );
  }
}

function face(b: RigBuilder, sp: SpeciesId): void {
  const art = SPECIES_ART[sp];
  const [len, w] = art.snout;
  const H = RIG.head;
  const mz = 0.036 + len * 0.6;
  const mr: V3 = [0.025 * w, 0.019, len * 0.8 + 0.006];
  b.ellipsoid([0, 0.196, mz], mr, 8, 3, () => onRig(furLight, H));
  b.ellipsoid([0, 0.2, mz + mr[2] * 0.97], [0.0066, 0.0058, 0.0056], 6, 3, () => fixed(art.nose, H));
  // A tiny smile under the muzzle.
  const my = 0.1845;
  const mouth = (x: number, y: number): V3 => {
    const k = Math.sqrt(Math.max(0.05, 1 - (x / mr[0]) ** 2 - ((y - 0.196) / mr[1]) ** 2));
    return [x, y, mz + mr[2] * k + 0.0012];
  };
  for (const [x0, y0, x1, y1] of [
    [-0.0075, my + 0.0012, 0, my - 0.0006],
    [0, my - 0.0006, 0.0075, my + 0.0012],
  ] as const)
    b.quad(
      mouth(x0, y0 + 0.0009),
      mouth(x1, y1 + 0.0009),
      mouth(x1, y1 - 0.0009),
      mouth(x0, y0 - 0.0009),
      fixed(INK, H),
      [0, 0, 1],
    );
  const brow = BROWS[sp];
  for (const s of [1, -1]) {
    const pt = (x: number, dy: number, d: number): V3 => onHead(x * s, 0.2455 + dy, 0.0024 + d);
    const p0 = pt(0.012, brow.inner, 0);
    const p1 = pt(0.024, brow.arch + (brow.inner + brow.outer) / 2, 0.0004);
    const p2 = pt(0.036, brow.outer, 0);
    const lift = (p: V3, dy: number): V3 => [p[0], p[1] + dy, p[2]];
    for (const [a, c] of [
      [p0, p1],
      [p1, p2],
    ] as const)
      b.quad(
        lift(a, -brow.w / 2),
        lift(c, -brow.w / 2),
        lift(c, brow.w / 2),
        lift(a, brow.w / 2),
        fixed(INK, H),
        [0, 0, 1],
      );
    // Round painted eyes with a catchlight up and out, as if the sun were over one shoulder.
    disc(b, 0.0245 * s, 0.224, 0.0105, 0.0128, 10, 0.0022, fixed(INK, H));
    disc(b, 0.0275 * s, 0.2292, 0.0036, 0.0036, 5, 0.003, fixed(GLINT, H));
    // Blush: a soft patch on each cheek that hugs the head.
    if (sp !== 'badger' && sp !== 'otter') {
      const [cx, cy] = [0.04 * s, 0.201];
      const hw = 0.0075;
      const hh = 0.0048;
      b.quad(
        onHead(cx - hw * s, cy - hh, 0.0012),
        onHead(cx + hw * s, cy - hh, 0.0012),
        onHead(cx + hw * s, cy + hh, 0.0012),
        onHead(cx - hw * s, cy + hh, 0.0012),
        fixed(BLUSH, H),
        [0.5 * s, 0, 0.8],
      );
    }
  }
}

/**
 * Two arms (a sleeve on the upper arm, a mitten paw at the end) and two legs with shoes. P9E0: at the
 * full and near levels the forearm and paw bend at the elbow and the shin and shoe at the knee; the
 * simple level keeps rigid limbs.
 */
function limbs(b: RigBuilder, sp: SpeciesId, simple = false): void {
  const SHOE = 0x56402f;
  const sock = SPECIES_ART[sp].socks;
  for (const s of [1, -1]) {
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const leg = s > 0 ? RIG.legL : RIG.legR;
    const forearm = simple ? arm : s > 0 ? RIG.forearmL : RIG.forearmR;
    const shin = simple ? leg : s > 0 ? RIG.shinL : RIG.shinR;
    // Paws and lower legs are the fur a shade darker, never black.
    const paw: Channel = { ...fur, shade: 0.78, rig: forearm };
    const legCh: Channel = { ...fur, shade: sock !== null ? 0.62 : 1, rig: leg };
    const shoeCh = fixed(SHOE, shin);
    if (simple) {
      b.lathe({
        rows: [
          { y: 0.158, rx: 0.016, rz: 0.016 },
          { y: 0.07, rx: 0.014, rz: 0.014 },
        ],
        seg: 4,
        cx: 0.071 * s,
        rig: arm,
        face: () => ({ ...cloth, rig: arm }),
      });
      b.lathe({
        rows: [
          { y: 0.07, rx: 0.019, rz: 0.019 },
          { y: 0.012, rx: 0.016, rz: 0.017 },
        ],
        seg: 5,
        cx: 0.03 * s,
        rig: leg,
        face: () => legCh,
      });
      continue;
    }
    // A tapered capsule: rounded shoulder, sleeve, forearm, a round paw. The elbow is the sleeve's
    // end (ELBOW_Y), the knee the leg's middle ring (KNEE_Y).
    b.rigAt = jointRing(s > 0 ? JOINTS.elbowL : JOINTS.elbowR, s > 0 ? JOINTS.kneeL : JOINTS.kneeR);
    b.lathe({
      rows: [
        { y: 0.161, rx: 0, rz: 0 },
        { y: 0.15, rx: 0.0175, rz: 0.0175 },
        { y: 0.128, rx: 0.0165, rz: 0.0165 },
        { y: 0.106, rx: 0.0135, rz: 0.0135 },
        { y: 0.085, rx: 0.0155, rz: 0.0145 },
        { y: 0.073, rx: 0.0118, rz: 0.0112 },
        { y: 0.064, rx: 0, rz: 0 },
      ],
      seg: 7,
      cx: 0.069 * s,
      cz: 0.004,
      rig: arm,
      plainCaps: true,
      face: (i) =>
        i <= 2 ? { ...cloth, shade: i === 2 ? 0.9 : 1, rig: arm } : i <= 4 ? { ...fur, rig: forearm } : paw,
    });
    // The leg and its shoe.
    b.lathe({
      rows: [
        { y: 0.078, rx: 0.0185, rz: 0.0185 },
        { y: 0.05, rx: 0.0175, rz: 0.0175 },
        { y: 0.026, rx: 0.0145, rz: 0.0145 },
      ],
      seg: 6,
      cx: 0.03 * s,
      rig: leg,
      face: (i) => (i === 0 ? legCh : { ...legCh, rig: shin }),
    });
    b.rigAt = null;
    b.ellipsoid([0.03 * s, 0.0127, 0.012], [0.0185, 0.0125, 0.0285], 7, 2, () => shoeCh);
  }
}

function torso(b: RigBuilder, sp: SpeciesId, simple = false): void {
  const lightFront = sp !== 'badger';
  if (simple) {
    // Coarse rings: the vest as one band over the fur, no markings.
    const rows: LatheRow[] = [
      { y: 0.16, rx: 0.036, rz: 0.03 },
      { y: 0.14, rx: 0.062, rz: 0.049 },
      { y: 0.1, rx: 0.054, rz: 0.048 },
      { y: 0.068, rx: 0.052, rz: 0.044 },
      { y: 0.058, rx: 0, rz: 0 },
    ];
    b.lathe({ rows, seg: 6, face: (i) => (i <= 1 ? cloth : fur) });
    return;
  }
  b.lathe({
    rows: TORSO_ROWS,
    seg: TORSO_SEG,
    face: (i, _j, ang) => {
      // A vest from the shoulders to the waist with a V of light chest fur at the neck; below it
      // the round tummy in fur, a hem band between them.
      if (i === 0 || i >= 7) return undefined;
      const front = Math.abs(ang) < 0.35;
      if (i <= 2 && front && lightFront) return furLight;
      if (i === 6) return { ...cloth, shade: 0.8 };
      return cloth;
    },
    tint: ([, , nz]) => ({ t: lightFront ? ss(0.3, 0.85, nz) : 0 }),
  });
}

function ears(b: RigBuilder, sp: SpeciesId, simple: boolean): void {
  const e = RIG.ears;
  const seg = simple ? 4 : 6;
  for (const s of [1, -1]) {
    switch (sp) {
      case 'rabbit':
        b.ellipsoid([0.025 * s, 0.322, -0.006], [0.019, 0.072, 0.011], seg, simple ? 2 : 4, () =>
          onRig(fur, e),
        );
        if (!simple)
          b.ellipsoid([0.025 * s, 0.318, 0.0], [0.011, 0.054, 0.007], 4, 2, (_x, _y, nz) =>
            nz > 0 ? fixed(PINK, e) : null,
          );
        break;
      case 'mouse':
        b.ellipsoid([0.049 * s, 0.272, -0.008], [0.037, 0.037, 0.011], seg, simple ? 2 : 4, () =>
          onRig(fur, e),
        );
        if (!simple)
          b.ellipsoid([0.049 * s, 0.27, -0.002], [0.025, 0.025, 0.007], 6, 2, (_x, _y, nz) =>
            nz > 0 ? fixed(PINK, e) : null,
          );
        break;
      case 'fox':
        b.tube(
          [
            [0.033 * s, 0.25, 0],
            [0.043 * s, 0.295, -0.003],
            [0.05 * s, 0.33, -0.006],
          ],
          [0.026, 0.016, 0],
          simple ? 3 : 5,
          (i) => (i === 1 ? fixed(INK, e) : onRig(fur, e)),
        );
        break;
      case 'squirrel':
        b.tube(
          [
            [0.035 * s, 0.25, -0.004],
            [0.045 * s, 0.31, -0.008],
          ],
          [0.02, 0],
          simple ? 3 : 5,
          onRig(fur, e),
        );
        if (!simple) b.nub([0.046 * s, 0.315, -0.008], [0.008, 0.016, 0.008], fixed(0x5a3422, e));
        break;
      case 'badger':
        b.ellipsoid([0.049 * s, 0.258, -0.008], [0.017, 0.017, 0.011], seg, 2, () => fixed(0x3a3532, e));
        break;
      case 'otter':
        b.ellipsoid([0.052 * s, 0.248, -0.006], [0.012, 0.012, 0.008], seg, 2, () => onRig(fur, e));
        break;
      case 'hedgehog':
        b.ellipsoid([0.049 * s, 0.25, 0.012], [0.013, 0.013, 0.008], seg, 2, () => onRig(furLight, e));
        break;
    }
  }
}

function tail(b: RigBuilder, sp: SpeciesId, simple: boolean): void {
  const t = RIG.tail;
  const n = simple ? 3 : 6;
  switch (sp) {
    case 'rabbit':
      b.ellipsoid([0, 0.07, -0.062], [0.028, 0.026, 0.024], simple ? 4 : 6, 3, () => onRig(furLight, t));
      break;
    case 'badger':
      b.ellipsoid([0, 0.06, -0.06], [0.022, 0.018, 0.03], 6, 3, () => onRig(fur, t));
      break;
    case 'hedgehog':
      b.ellipsoid([0, 0.05, -0.062], [0.012, 0.01, 0.016], 5, 2, () => onRig(fur, t));
      break;
    case 'otter':
      b.tube(
        [
          [0, 0.06, -0.045],
          [0, 0.035, -0.12],
          [0, 0.02, -0.18],
          [0, 0.016, -0.22],
        ],
        [0.034, 0.026, 0.016, 0],
        n,
        onRig(fur, t),
      );
      break;
    case 'fox':
      b.tube(
        [
          [0, 0.065, -0.045],
          [0, 0.07, -0.1],
          [0, 0.062, -0.16],
          [0, 0.05, -0.205],
          [0, 0.044, -0.225],
        ],
        [0.022, 0.044, 0.044, 0.028, 0],
        n,
        (i) => (i >= 3 ? onRig(furLight, t) : onRig(fur, t)),
      );
      break;
    case 'mouse':
      b.tube(
        [
          [0, 0.04, -0.045],
          [0, 0.02, -0.12],
          [0.03, 0.025, -0.18],
          [0.05, 0.06, -0.2],
        ],
        [0.008, 0.007, 0.005, 0.002],
        4,
        fixed(PINK, t),
      );
      break;
    case 'squirrel':
      // The big curl: up the back, over the top and a little forward.
      b.tube(
        [
          [0, 0.05, -0.05],
          [0, 0.1, -0.115],
          [0, 0.18, -0.13],
          [0, 0.255, -0.105],
          [0, 0.3, -0.055],
          [0, 0.305, -0.02],
        ],
        [0.024, 0.044, 0.05, 0.046, 0.034, 0],
        n,
        (i) => (i === 3 ? onRig(furLight, t) : onRig(fur, t)),
      );
      break;
  }
}

/** Hedgehog spines: a soft bumpy dome over the back and the back of the head, light-tipped. */
function spines(b: RigBuilder, simple: boolean): void {
  const rings = simple ? 2 : 5;
  const seg = simple ? 6 : 10;
  const t1 = Math.PI * 0.72;
  const rows: LatheRow[] = Array.from({ length: rings + 1 }, (_, i) => {
    const t = (t1 * i) / rings;
    return { y: 0.158 + 0.13 * Math.cos(t), rx: 0.086 * Math.sin(t), rz: 0.086 * Math.sin(t) };
  });
  b.lathe({
    rows,
    seg,
    cz: -0.012,
    radial: (i, j) => (i === 0 ? 1 : 1 + ((i + j) % 2 === 0 ? 0.1 : -0.02)),
    // Only the back half (and the crown): the face stays clear.
    face: (i, _j, ang) => (i > 0 && Math.abs(ang) < 1.15 ? null : undefined),
    tint: (_n, p) => ({
      t: 0,
      shade: 0.8 + 0.25 * bump(Math.abs(Math.sin(p[0] * 190 + p[1] * 120)), 1, 0.9),
    }),
  });
}

function buildFull(sp: SpeciesId): RigBuilder {
  const b = new RigBuilder();
  limbs(b, sp);
  torso(b, sp);
  head(b, sp);
  face(b, sp);
  ears(b, sp, false);
  tail(b, sp, false);
  if (sp === 'hedgehog') spines(b, false);
  return b;
}

// ------------------------------------------------------------------------------ P6G: the near level
// The full figure at a finer make (twice the rows and slices on smooth curves through the full
// level's, so the silhouette and the painted regions are the same), with the small things only a
// close look earns: beads for eyes with a catchlight and a lid that blinks, a nose that catches the
// light, round cheeks, the inside of an ear, a thumb, and what a tailor would put on a vest. Each
// small thing is a `grow` detail: it grows out of the figure as the camera comes in, never a switch.

const BONE = 0xefe6d2;
const EAR_PINK = 0xc9968c;

/** The head's outward unit normal at a point on it. */
function headNormal(p: V3): V3 {
  const x = (p[0] - HEAD_C[0]) / (HEAD_R[0] * HEAD_R[0]);
  const y = (p[1] - HEAD_C[1]) / (HEAD_R[1] * HEAD_R[1]);
  const z = (p[2] - HEAD_C[2]) / (HEAD_R[2] * HEAD_R[2]);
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

/** The head's own fur at a place on it (its soft markings), a little darker by `shade`. */
function headFur(sp: SpeciesId, n: V3, shade = 1, rig: Rig = RIG.head): Channel {
  const t = headTint(sp)(n);
  return {
    hex: 0xffffff,
    paint: (PAINT.fur + Math.min(1, Math.max(0, t.t))) as Paint,
    shade: (t.shade ?? 1) * shade,
    rig,
  };
}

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

function faceNear(b: RigBuilder, sp: SpeciesId): void {
  const art = SPECIES_ART[sp];
  const [len, w] = art.snout;
  const H = RIG.head;
  const mz = 0.036 + len * 0.6;
  const mr: V3 = [0.025 * w, 0.019, len * 0.8 + 0.006];
  const mc: V3 = [0, 0.196, mz];
  b.ellipsoid(mc, mr, 8, 3, () => onRig(furLight, H));
  const nc: V3 = [0, 0.2, mz + mr[2] * 0.97];
  const nr: V3 = [0.0066, 0.0058, 0.0056];
  b.ellipsoid(nc, nr, 6, 3, () => fixed(art.nose, H));
  // The wet of the nose: a small soft light up on its bridge.
  const shine = art.nose === PINK ? 0xf6d6cf : 0x8d7f78;
  b.grow([nc[0], nc[1] + nr[1] * 0.5, nc[2] + nr[2] * 0.5]);
  b.dome(
    [0.0012, nc[1] + nr[1] * 0.72, nc[2] + nr[2] * 0.66],
    [0.1, 0.74, 0.66],
    [1, 0, 0],
    0.0024,
    0.0014,
    0.0006,
    8,
    2,
    fixed(shine, H),
  );
  b.grow(null);
  // The mouth: a short line down from the nose and a small smile either side of it.
  const mouth = (x: number, y: number): V3 => {
    const k = Math.sqrt(Math.max(0.05, 1 - (x / mr[0]) ** 2 - ((y - mc[1]) / mr[1]) ** 2));
    return [x, y, mz + mr[2] * k + 0.0012];
  };
  const my = 0.1845;
  const smile = (s: number): [number, number][] =>
    [0, 0.25, 0.5, 0.75, 1].map((u) => [s * 0.0075 * u, my - 0.0006 + 0.0018 * u * u]);
  stroke(b, mouth, smile(1), 0.0016, fixed(INK, H));
  stroke(b, mouth, smile(-1), 0.0016, fixed(INK, H));
  b.grow(mouth(0, my));
  stroke(
    b,
    mouth,
    [
      [0, nc[1] - nr[1] * 0.9],
      [0, my - 0.0006],
    ],
    0.0012,
    fixed(INK, H),
  );
  b.grow(null);
  const brow = BROWS[sp];
  for (const s of [1, -1]) {
    // The brows, as the full level's but on a smooth arc.
    const mid = brow.arch + (brow.inner + brow.outer) / 2;
    const arc: [number, number][] = [0, 0.25, 0.5, 0.75, 1].map((u) => {
      // Through the inner end, the arch and the outer end.
      const y = brow.inner * (1 - u) * (1 - 2 * u) + mid * 4 * u * (1 - u) + brow.outer * u * (2 * u - 1);
      return [s * (0.012 + 0.024 * u), 0.2455 + y];
    });
    stroke(b, (x, y) => onHead(x, y, 0.0026), arc, brow.w, fixed(INK, H));
    // The eye: a dark bead proud of the head, on the full level's painted disc.
    const ec = onHead(0.0245 * s, 0.224, 0.0006);
    const n = headNormal(ec);
    const u = across(n);
    const v = cross(n, u);
    const [ru, rv, eh] = [0.0105, 0.0128, 0.0042];
    b.dome(ec, n, u, ru, rv, eh, 14, 4, fixed(INK, H));
    const onEye = (a: number, c: number, lift: number): V3 =>
      along(ec, u, ru * a, v, rv * c, n, eh * Math.sqrt(Math.max(0, 1 - a * a - c * c)) + lift);
    // The catchlight, up and out as if the sun were over one shoulder, and a dim one across from it.
    const hi = onEye(0.3 * s, 0.4, 0);
    b.dome(hi, headNormal(hi), u, 0.0034, 0.0036, 0.001, 8, 2, fixed(GLINT, H));
    b.grow(onEye(-0.28 * s, -0.42, 0));
    const lo = onEye(-0.28 * s, -0.42, 0);
    b.dome(lo, headNormal(lo), u, 0.0026, 0.0018, 0.0006, 6, 1, fixed(0x5e5148, H));
    // A soft lid line over the bead.
    const rim = (a: number, k: number): V3 =>
      along(ec, u, ru * k * Math.cos(a), v, rv * k * Math.sin(a), n, 0.0009);
    const lidLine = headFur(sp, n, 0.7);
    b.grow(rim(Math.PI / 2, 1));
    for (let i = 0; i < 6; i++) {
      const a0 = 0.5 + (i / 6) * (Math.PI - 1);
      const a1 = 0.5 + ((i + 1) / 6) * (Math.PI - 1);
      b.quad(rim(a0, 0.98), rim(a1, 0.98), rim(a1, 1.13), rim(a0, 1.13), lidLine, n);
    }
    // The lid itself: folded on the upper rim, it closes over the bead on a blink.
    const lid = headFur(sp, n, 0.9, RIG.lid);
    const folded = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const lidAt = (i: number, j: number): V3 => {
      const a = -1 + (2 * i) / 8;
      const top = Math.sqrt(Math.max(0, 1 - a * a));
      const c = top * (1 - (2 * j) / 4);
      const k = 1.1;
      const p = along(
        ec,
        u,
        ru * k * a,
        v,
        rv * k * c,
        n,
        eh * 1.2 * Math.sqrt(Math.max(0, 1 - a * a - c * c)) + 0.0005,
      );
      folded.set(key(p), along(ec, u, ru * k * a, v, rv * k * top, n, 0.0005));
      return p;
    };
    b.grow((p) => folded.get(key(p)) ?? p, GROW.blink);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++)
        b.quad(lidAt(i, j), lidAt(i + 1, j), lidAt(i + 1, j + 1), lidAt(i, j + 1), lid, n);
    b.grow(null);
    // Blush, round this time.
    if (sp !== 'badger' && sp !== 'otter')
      disc(b, 0.04 * s, 0.201, 0.0078, 0.005, 10, 0.0012, fixed(BLUSH, H));
  }
}

/** The inside of each ear, grown in. */
function earsNear(b: RigBuilder, sp: SpeciesId): void {
  const e = RIG.ears;
  for (const s of [1, -1]) {
    const inner = (c: V3, r: V3, hex: number): void => {
      b.grow(c);
      b.ellipsoid(c, r, 6, 2, (_x, _y, nz) => (nz > 0 ? fixed(hex, e) : null));
      b.grow(null);
    };
    switch (sp) {
      case 'badger':
        inner([0.049 * s, 0.2575, -0.003], [0.0105, 0.0105, 0.0075], EAR_PINK);
        break;
      case 'otter':
        inner([0.052 * s, 0.248, -0.002], [0.0072, 0.0072, 0.0052], EAR_PINK);
        break;
      case 'hedgehog':
        inner([0.049 * s, 0.25, 0.0155], [0.008, 0.008, 0.0055], PINK);
        break;
      case 'fox':
      case 'squirrel': {
        // A pointed ear's pale inside: the ear's own line, slimmer and a little forward.
        const fox = sp === 'fox';
        const pts: V3[] = fox
          ? [
              [0.034 * s, 0.256, 0.012],
              [0.043 * s, 0.292, 0.006],
              [0.048 * s, 0.316, 0.0],
            ]
          : [
              [0.036 * s, 0.256, 0.006],
              [0.043 * s, 0.296, 0.0],
            ];
        b.grow(pts[0]!);
        b.tube(pts, fox ? [0.015, 0.009, 0] : [0.011, 0], 5, fox ? onRig(furLight, e) : fixed(0xe0b49a, e));
        b.grow(null);
        break;
      }
      default:
        break;
    }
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

/** What a tailor would put on the vest: lapels, a placket with three buttons, a pocket with a square in it, cuffs, and a thumb on each mitten. */
function tailoring(b: RigBuilder, sp: SpeciesId): void {
  const lightFront = sp !== 'badger';
  const trim: Channel = { ...cloth, shade: 0.8 };
  // The collar: the neck's opening drawn to a V by a fold of the vest, and a soft leaf of collar
  // lying on each shoulder beside it.
  for (const s of [1, -1]) {
    const edge = (u: number): [number, number] => [s * (0.5 - 0.42 * u), 0.164 - 0.026 * u];
    b.grow(onTorso(s * 0.3, 0.15));
    b.shadeAs(torsoNormal);
    if (lightFront) {
      for (let i = 0; i < 8; i++) {
        const [a0, y0] = edge(i / 8);
        const [a1, y1] = edge((i + 1) / 8);
        b.quad(
          onTorso(a0, y0, 0.0014),
          onTorso(a1, y1, 0.0014),
          onTorso(s * 0.56, y1, 0.0014),
          onTorso(s * 0.56, y0, 0.0014),
          cloth,
          [0, 0, 1],
        );
      }
    }
    // The lapel: a band of the vest's trim along the V, widest at the chest, down to a point.
    const N = 8;
    for (let i = 0; i < N; i++) {
      const row = (u: number): [V3, V3] => {
        const [ia, iy] = edge(0.12 + u * 0.88);
        const wide = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7;
        return [onTorso(ia, iy, 0.003), onTorso(ia + s * 0.24 * wide, iy - 0.003 * wide, 0.0028)];
      };
      const [i0, o0] = row(i / N);
      const [i1, o1] = row((i + 1) / N);
      b.quad(i0, i1, o1, o0, { ...cloth, shade: 0.72 }, [0, 0.3, 1]);
    }
    b.shadeAs(null);
    b.grow(null);
    // A rolled cuff at the end of each sleeve, on the elbow (P9E0: it bends half as far as the forearm).
    const arm = s > 0 ? RIG.elbowL : RIG.elbowR;
    const forearm = s > 0 ? RIG.forearmL : RIG.forearmR;
    b.grow([0.069 * s, 0.108, 0.004]);
    b.lathe({
      rows: [
        { y: 0.1135, rx: 0.0162, rz: 0.0162 },
        { y: 0.11, rx: 0.0176, rz: 0.0176 },
        { y: 0.105, rx: 0.0172, rz: 0.0172 },
        { y: 0.1025, rx: 0.014, rz: 0.014 },
      ],
      seg: 7,
      cx: 0.069 * s,
      cz: 0.004,
      rig: arm,
      face: () => ({ ...trim, rig: arm }),
    });
    b.grow(null);
    // A thumb on the mitten, to the front and in toward the body.
    const paw: Channel = { ...fur, shade: 0.78, rig: forearm };
    b.grow([0.066 * s, 0.079, 0.01]);
    b.ellipsoid([0.0615 * s, 0.0795, 0.0155], [0.0052, 0.0072, 0.0052], 5, 2, () => paw);
    b.grow(null);
  }
  // The placket and its buttons.
  b.grow(onTorso(0, 0.11));
  stroke(
    b,
    (a, y) => onTorso(a, y, 0.0012),
    [
      [0, 0.138],
      [0, 0.12],
      [0, 0.1],
      [0, 0.081],
    ],
    0.11,
    { ...cloth, shade: 0.93 },
  );
  b.grow(null);
  for (const y of [0.127, 0.11, 0.093]) {
    const c = onTorso(0, y, 0.0014);
    b.grow(c);
    b.dome(c, [0, 0.05, 1], [1, 0, 0], 0.0042, 0.0042, 0.0024, 8, 2, (r) => fixed(r === 0 ? BONE : 0xd6c9ad));
    b.grow(null);
  }
  // A breast pocket on the heart's side, with a pocket square.
  const pk = (a: number, y: number, lift = 0.0016): V3 => onTorso(0.76 + a, y, lift);
  b.grow(pk(0, 0.127));
  stroke(
    b,
    pk,
    [
      [-0.2, 0.1285],
      [0, 0.1275],
      [0.2, 0.1285],
    ],
    0.0026,
    trim,
  );
  b.tri(
    pk(-0.13, 0.129, 0.002),
    pk(0.09, 0.129, 0.002),
    pk(-0.04, 0.1385, 0.003),
    fixed(0xe9dfc8),
    [0.5, 0, 1],
  );
  b.grow(null);
}

/**
 * A hedgehog's spines up close: rows of soft tufts lying down the dome like the layers of a felted
 * coat, each a little paler toward its tip.
 */
function tufts(b: RigBuilder): void {
  const c: V3 = [0, 0.158, -0.012];
  const fine = b.fine;
  b.fine = 1;
  const tip: Channel = { hex: 0xffffff, paint: (PAINT.fur + 0.18) as Paint };
  const rows = [0.14, 0.29, 0.44, 0.58];
  rows.forEach((tf, r) => {
    const t = tf * Math.PI;
    const n = 3 + r;
    for (let k = 0; k < n; k++) {
      // Round the back from one side of the face to the other, each row a half step from the last.
      // Over the back of the head and down the back only: the face, cheeks and ears stay clear.
      const from = 2.2 - 0.08 * r;
      const a = from + ((k + (r % 2 ? 0.5 : 0)) / (n - 0.5)) * (Math.PI * 2 - 2 * from);
      const on = (tt: number, lift: number): V3 => [
        c[0] + Math.sin(tt) * Math.sin(a) * (0.086 + lift),
        c[1] + Math.cos(tt) * (0.13 + lift),
        c[2] + Math.sin(tt) * Math.cos(a) * (0.086 + lift),
      ];
      b.grow(on(t, -0.012));
      b.tube([on(t, -0.012), on(t + 0.2, -0.008), on(t + 0.4, -0.005)], [0.02, 0.0135, 0], 6, (i) =>
        i === 0 ? { ...fur, shade: 0.92 } : tip,
      );
    }
  });
  b.grow(null);
  b.fine = fine;
}

function buildNear(sp: SpeciesId): RigBuilder {
  const b = new RigBuilder();
  b.fine = 2;
  nearMake = true;
  try {
    limbs(b, sp);
    torso(b, sp);
    head(b, sp);
    faceNear(b, sp);
    ears(b, sp, false);
    tail(b, sp, false);
    if (sp === 'hedgehog') {
      spines(b, false);
      tufts(b);
    }
    earsNear(b, sp);
    tailoring(b, sp);
  } finally {
    nearMake = false;
  }
  return b;
}

function buildSimple(sp: SpeciesId): RigBuilder {
  const b = new RigBuilder();
  limbs(b, sp, true);
  torso(b, sp, true);
  head(b, sp, true);
  b.nub([0, 0.196, 0.066], [0.022, 0.017, 0.02], onRig(furLight, RIG.head));
  ears(b, sp, true);
  tail(b, sp, true);
  if (sp === 'hedgehog') spines(b, true);
  return b;
}

/** A small soft dot for far folk: cloth over fur, 12 triangles, never scaled up with distance. */
function buildDot(): RigBuilder {
  const b = new RigBuilder();
  b.lathe({
    rows: [
      { y: 0.3, rx: 0, rz: 0 },
      { y: 0.14, rx: 0.07, rz: 0.07 },
      { y: 0.0, rx: 0, rz: 0 },
    ],
    seg: 6,
    face: (i) => (i === 0 ? cloth : fur),
  });
  return b;
}

/**
 * Geometry for one species at a level of detail, with `paint` and `rig` attributes for the
 * resident material. Full is about 260 triangles, simple about 60 and the dot 8.
 */
export function residentGeometry(species: string, detail: ResidentDetail = 'full'): BufferGeometry {
  const sp: SpeciesId = isSpecies(species) ? species : 'rabbit';
  const b =
    detail === 'dot'
      ? buildDot()
      : detail === 'simple'
        ? buildSimple(sp)
        : detail === 'near'
          ? buildNear(sp)
          : buildFull(sp);
  return b.build(0.3);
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
const BRASS = 0xc9a24a;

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

/** Geometry for something worn on top of the body (an apron, a scarf, a hat, a satchel...). */
export function extraGeometry(kind: ExtraKind, detail: ResidentDetail = 'full'): BufferGeometry {
  const b = new RigBuilder();
  // P4F: hats, goggles, bows and hoods ride the head and turn with it.
  if (kind.startsWith('hat:') || kind === 'bow' || kind === 'goggles' || kind === 'hood' || kind === 'crown')
    b.baseRig = RIG.head;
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

// --- Looks: fur and clothes from the look seed, job and tier. ------------------------------------

/** Cozy clothing colors, picked by the look seed. */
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

export interface ResidentLookInput {
  species: string;
  look: number;
  /** Life stage: children are smaller. */
  stage?: string;
  /** Tier id: craftsfolk and up wear a little more. */
  tier?: string;
  /** Building def id of the workplace, for work clothes. */
  job?: string;
  /** C4E: a story character, dressed in their signature outfit. P7H: their arc id, when it is known. */
  story?: boolean | string;
}

export interface ResidentLook {
  species: SpeciesId;
  fur: number;
  furLight: number;
  /** Vest color. */
  cloth: number;
  /** Overall figure scale (species proportions times the child factor). */
  scale: V3;
  extras: { kind: ExtraKind; color: number }[];
  /** P4F: the work motion for their trade (see `workMotion`). */
  work: WorkMotion;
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

const CHILD_SCALE = 0.7;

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

/**
 * C4P: the everyday outfit over the vest: a skirt (so some wear dresses), overalls for field and
 * yard hands, a neckerchief, a hair bow. Story characters keep their signature outfit.
 */
function dressUp(
  extras: { kind: ExtraKind; color: number }[],
  input: ResidentLookInput,
  outfit: number,
  accent: number,
  second: number,
): void {
  if (input.story && input.stage !== 'child') return;
  const has = (k: (kind: ExtraKind) => boolean): boolean => extras.some((e) => k(e.kind));
  const apron = has((k) => k === 'apron');
  const hat = has((k) => k.startsWith('hat:'));
  const neck = has((k) => k === 'scarf' || k === 'longscarf' || k === 'shawl');
  if (input.stage === 'child') {
    if (outfit < 0.3) extras.push({ kind: 'skirt', color: second });
    if (accent > 0.72 && !hat)
      extras.push({ kind: 'bow', color: BOWS[Math.floor(outfit * 97) % BOWS.length]! });
    return;
  }
  const denim = DENIMS[Math.floor(outfit * 997) % DENIMS.length]!;
  const fieldHand = !!input.job && OVERALLS_JOBS.has(input.job);
  if (!apron && (fieldHand ? outfit < 0.65 : outfit >= 0.32 && outfit < 0.42))
    extras.push({ kind: 'overalls', color: denim });
  else if (outfit < 0.32) extras.push({ kind: 'skirt', color: second });
  if (accent < 0.2 && !neck) extras.push({ kind: 'kerchief', color: second });
  else if (accent > 0.86 && !hat)
    extras.push({ kind: 'bow', color: BOWS[Math.floor(outfit * 97) % BOWS.length]! });
}

/**
 * Fur and clothes for a resident, deterministic from the look seed. Work clothes follow the job:
 * bakers in white aprons and toques, farmers in straw hats, fishers in sou'westers.
 */
export function residentLook(input: ResidentLookInput): ResidentLook {
  const sp: SpeciesId = isSpecies(input.species) ? input.species : 'rabbit';
  const art = SPECIES_ART[sp];
  const rnd = seeded(input.look * 7919 + 13);
  const [f, fl] = art.furs[Math.floor(rnd() * art.furs.length)]!;
  const cloth = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  const other =
    CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 3 + Math.floor(rnd() * 6)) % CLOTH_COLORS.length]!;
  const child = input.stage === 'child';
  const k = child ? CHILD_SCALE : 1;
  const extras: { kind: ExtraKind; color: number }[] = [];
  const roll = rnd();
  // C4P: rolls for the everyday outfit come after the I1 ones, so fur, vest and work clothes stay
  // what they were for every resident.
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
        if (roll < 0.5) extras.push({ kind: 'scarf', color: other });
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
        if (roll < 0.5) extras.push({ kind: 'scarf', color: other });
        break;
      case 'storehouse':
        extras.push({ kind: roll < 0.5 ? 'hat:cap' : 'scarf', color: other });
        break;
      default:
        if (roll < 0.3) extras.push({ kind: 'scarf', color: other });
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
      extras.push({ kind: 'scarf', color: other });
  } else if (roll < 0.35) {
    extras.push({ kind: 'scarf', color: other });
  }
  dressUp(extras, input, outfit, accent, second);
  if (input.story && !child) {
    extras.length = 0;
    extras.push(...storyOutfit(sp, typeof input.story === 'string' ? input.story : undefined));
  }
  return {
    species: sp,
    fur: f,
    furLight: fl,
    cloth,
    scale: [art.scale[0] * k, art.scale[1] * k, art.scale[2] * k],
    extras,
    work: workMotion(input.job),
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
    const b =
      opts?.lod === 'low'
        ? buildSimple(look.species)
        : opts?.params?.level === 'near'
          ? buildNear(look.species)
          : buildFull(look.species);
    const g = b.build(0.3, { cloth: look.cloth, fur: look.fur, furLight: look.furLight });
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
