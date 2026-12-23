// What the town's customs leave in the street (docs/spec/23-two-at-the-table.md, 5): one small thing for
// every petition ever settled, and the board they are nailed to. Each piece is one idea told a size larger
// than life, since it is looked at from over the roofs: a slate with chalk on it, a gate off its hinges, a
// heap of clothes on a river bank. Kit-local, standing at the origin and facing +z; the client says where
// (render/customs.ts). No piece knows of any rule.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, panel } from '../shapes';
import { washingGlow } from '../homeCodes';
import { hen } from './details';

type Rnd = () => number;
type Draw = (s: ShapeBuilder, rnd: Rnd) => void;

const PINE = 0xd0a566;
const WICKER = 0xb98d52;
const BRASS = 0xe0b84a;
const SLATE = 0x3f4a52;
const CHALK = 0xf1efe6;
const ROPE = 0xd8c79f;
const SKIN = 0xe6b894;

/** Lines of writing on something flat facing +z: rows of short strokes, the last one shorter. */
function writing(s: ShapeBuilder, x0: number, x1: number, y: number, z: number, rows: number, hex: number) {
  for (let i = 0; i < rows; i++) {
    const end = i === rows - 1 ? x0 + (x1 - x0) * 0.6 : x1;
    const yy = y - i * 0.042;
    s.box(x0, yy - 0.006, z, end, yy + 0.006, z + 0.002, hex);
  }
}

// --- The board by the hall ---------------------------------------------------------------------------

/** How a sheet hangs: straight, or by one corner once it has lost. */
function sheet(s: ShapeBuilder, x: number, turn: number, hex: number, seal: boolean): void {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const top = 0.8;
  /** A point of the sheet, `u` across from its nail and `v` down from it. */
  const at = (u: number, v: number, z: number): V3 => [x + u * c + v * n, top + u * n - v * c, z];
  const z = 0.052;
  s.quad(at(-0.15, 0.36, z), at(0.15, 0.36, z), at(0.15, -0.02, z), at(-0.15, -0.02, z), hex, [0, 0, 1]);
  const ink = 0x5a5068;
  for (let i = 0; i < 5; i++) {
    const v = 0.07 + i * 0.046;
    const to = i === 0 ? 0.03 : i === 4 ? 0.02 : 0.115;
    s.quad(
      at(-0.115, v + 0.007, z + 0.002),
      at(to, v + 0.007, z + 0.002),
      at(to, v - 0.007, z + 0.002),
      at(-0.115, v - 0.007, z + 0.002),
      i === 0 ? 0x3b3229 : ink,
      [0, 0, 1],
    );
  }
  s.blob(x, top, z + 0.012, 0.017, 0.017, 0.014, palette.metal, 0);
  if (seal) {
    const p = at(0.09, 0.31, z);
    s.blob(p[0], p[1], p[2], 0.042, 0.042, 0.012, 0xc9392c, 1);
    s.blob(p[0], p[1], p[2] + 0.009, 0.022, 0.022, 0.008, 0xa82c22, 0);
  }
}

/** Which papers are on it: none yet this season, both, or both with one of them sealed. */
export type BoardPapers = 'none' | 'up' | 'sealed-0' | 'sealed-1';

function board(papers: BoardPapers): Draw {
  return (s, rnd) => {
    for (const x of [-0.46, 0.46]) {
      s.rbox(x - 0.035, 0, -0.035, x + 0.035, 1.0, 0.035, palette.timber, 0.01);
      s.rbox(x - 0.055, 0, -0.055, x + 0.055, 0.05, 0.055, palette.stone, 0.012);
    }
    // Boards behind, a frame round them, and a roof of shingles to keep the rain off an argument.
    for (let i = 0; i < 4; i++) {
      const y = 0.36 + i * 0.125;
      s.box(-0.43, y, 0, 0.43, y + 0.12, 0.03, vary(PINE, rnd, 0.6));
    }
    const dark = palette.darkWood;
    s.box(-0.47, 0.32, -0.01, 0.47, 0.365, 0.05, dark);
    s.box(-0.47, 0.85, -0.01, 0.47, 0.895, 0.05, dark);
    s.box(-0.47, 0.32, -0.01, -0.425, 0.895, 0.05, dark);
    s.box(0.425, 0.32, -0.01, 0.47, 0.895, 0.05, dark);
    s.gable(-0.56, -0.13, 0.56, 0.17, 0.96, 1.16, vary(palette.roofTerracotta, rnd, 0.4), true);
    if (papers === 'none') {
      // Old nails, and a corner somebody left when they took theirs down.
      for (const [x, y] of [
        [-0.2, 0.79],
        [0.2, 0.79],
        [-0.27, 0.6],
        [0.3, 0.52],
      ] as const)
        s.blob(x, y, 0.034, 0.009, 0.009, 0.007, palette.metal, 0);
      s.tri([-0.24, 0.8, 0.034], [-0.15, 0.8, 0.034], [-0.2, 0.71, 0.034], palette.paper, [0, 0, 1]);
      return;
    }
    const lost0 = papers === 'sealed-1';
    const lost1 = papers === 'sealed-0';
    sheet(s, -0.2, lost0 ? 0.42 : 0.03, lost0 ? palette.paperShade : palette.white, papers === 'sealed-0');
    sheet(s, 0.2, lost1 ? -0.42 : -0.035, lost1 ? palette.paperShade : palette.white, papers === 'sealed-1');
  };
}

// --- A tree in the lane --------------------------------------------------------------------------------

/** Flat stones round the foot of a tree, the right height for sitting on. */
const stoneRing: Draw = (s, rnd) => {
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.12;
    const r = 0.4 + rnd() * 0.03;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.085 + rnd() * 0.02;
    s.cylinder(x, z, 0.105 + rnd() * 0.02, 0.095 + rnd() * 0.015, -0.02, h, vary(palette.stone, rnd, 1.2), 7);
    if (rnd() < 0.4) s.blob(x + 0.05, h, z, 0.03, 0.012, 0.026, 0x8fa35f, 0);
  }
};

/** What is left of it: a stump cut level and sanded, with its years on the top. */
const stump: Draw = (s, rnd) => {
  s.cylinder(0, 0, 0.2, 0.16, 0, 0.15, palette.bark, 9);
  s.cylinder(0, 0, 0.158, 0.158, 0.15, 0.158, 0xe7c893, 12);
  s.cylinder(0, 0, 0.11, 0.11, 0.158, 0.161, 0xd4ad72, 12);
  s.cylinder(0, 0, 0.07, 0.07, 0.161, 0.164, 0xe7c893, 10);
  s.cylinder(0, 0, 0.03, 0.03, 0.164, 0.167, 0xc79a5c, 8);
  // Somebody's cup, put down while they talked.
  s.cylinder(0.08, 0.05, 0.022, 0.026, 0.158, 0.2, palette.navy, 7);
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    s.blob(Math.cos(a) * 0.23, 0.012, Math.sin(a) * 0.23, 0.035, 0.012, 0.028, 0xe2c08a, 0);
  }
};

// --- Hens ---------------------------------------------------------------------------------------------

/** Half sizes of the wattle run, for whoever puts hens in it. */
export const WATTLE_RUN: readonly [x: number, z: number] = [0.52, 0.34];

/** Hurdles of woven wattle round a yard, a little house with a ramp, and the gap everybody knows about. */
const wattleRun: Draw = (s, rnd) => {
  const [hx, hz] = WATTLE_RUN;
  const side = (ax: number, az: number, bx: number, bz: number, gap = false): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 0.13);
    const at = (t: number): [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t];
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(i / n);
      beam(s, [x, 0, z], [x, 0.21 + rnd() * 0.03, z], 0.011, palette.bark);
    }
    for (let r = 0; r < 4; r++) {
      const y = 0.045 + r * 0.045;
      const to = gap && r < 3 ? 0.76 : 1;
      const [x0, z0] = at(0);
      const [x1, z1] = at(to);
      beam(s, [x0, y, z0], [x1, y + (rnd() - 0.5) * 0.012, z1], 0.014, vary(WICKER, rnd, 1.1));
    }
  };
  side(-hx, hz, hx, hz, true);
  side(-hx, -hz, hx, -hz);
  side(-hx, -hz, -hx, hz);
  side(hx, -hz, hx, hz);
  s.rbox(-hx + 0.06, 0.07, -hz + 0.05, -hx + 0.32, 0.22, -hz + 0.25, palette.wood, 0.01);
  s.gable(-hx + 0.03, -hz + 0.02, -hx + 0.35, -hz + 0.28, 0.22, 0.32, palette.roofThatch, true);
  s.box(-hx + 0.15, 0.09, -hz + 0.25, -hx + 0.23, 0.18, -hz + 0.253, 0x4a3526);
  panel(
    s,
    [-hx + 0.15, 0.08, -hz + 0.25],
    [-hx + 0.23, 0.08, -hz + 0.25],
    [-hx + 0.23, 0.0, -hz + 0.42],
    [-hx + 0.15, 0.0, -hz + 0.42],
    palette.wood,
  );
  // One has her head over the front already.
  hen(s, 0.12, hz - 0.09, -Math.PI / 2 + 0.5, rnd);
};

// --- Bread --------------------------------------------------------------------------------------------

/** A loaf and a number, painted on a board over the door: the same at every baker's. */
const priceBoard: Draw = (s) => {
  s.rbox(-0.2, -0.1, 0, 0.2, 0.1, 0.03, palette.teal, 0.012);
  s.rbox(-0.18, -0.08, 0.03, 0.18, 0.08, 0.036, palette.plasterCream, 0.008);
  s.blob(-0.085, -0.008, 0.045, 0.066, 0.042, 0.018, 0xc98a45, 1);
  for (const x of [-0.115, -0.085, -0.055])
    beam(s, [x - 0.012, -0.02, 0.064], [x + 0.012, 0.024, 0.064], 0.005, 0x8c5a26);
  // A two, with a foot you can stand on.
  const z = 0.04;
  for (const [a, b] of [
    [
      [0.045, 0.04, z],
      [0.105, 0.045, z],
    ],
    [
      [0.105, 0.045, z],
      [0.11, 0.008, z],
    ],
    [
      [0.11, 0.008, z],
      [0.045, -0.045, z],
    ],
    [
      [0.045, -0.045, z],
      [0.12, -0.045, z],
    ],
  ] as [V3, V3][])
    beam(s, a, b, 0.011, 0x7c2f27);
};

/** A slate on legs with this morning's price on it, and yesterday's not quite rubbed out. */
const slate: Draw = (s, rnd) => {
  const lean = 0.09;
  const face = (x: number, y: number, z = 0): V3 => [x, y, lean - (y / 0.42) * lean + z];
  for (const x of [-0.13, 0.13]) {
    beam(s, [x, 0, lean], [x, 0.43, 0], 0.014, palette.wood);
    beam(s, [x, 0, -0.12], [x, 0.4, 0], 0.011, palette.wood);
  }
  s.quad(face(-0.13, 0.09), face(0.13, 0.09), face(0.13, 0.4), face(-0.13, 0.4), SLATE, [0, 0.2, 1]);
  s.quad(face(-0.13, 0.09), face(0.13, 0.09), face(0.13, 0.4), face(-0.13, 0.4), SLATE, [0, -0.2, -1]);
  const line = (x0: number, y0: number, x1: number, y1: number, hex = CHALK, t = 0.007): void =>
    beam(s, face(x0, y0, 0.006), face(x1, y1, 0.006), t, hex);
  // The loaf in outline, a price struck through, and the one that stands.
  line(-0.085, 0.31, -0.06, 0.345);
  line(-0.06, 0.345, 0.0, 0.345);
  line(0.0, 0.345, 0.02, 0.31);
  line(0.02, 0.31, -0.085, 0.31);
  line(0.05, 0.345, 0.05, 0.305, 0x9aa3a5);
  line(0.075, 0.345, 0.075, 0.305, 0x9aa3a5);
  line(0.035, 0.31, 0.095, 0.34);
  line(-0.06, 0.24, -0.02, 0.24, CHALK, 0.01);
  line(-0.02, 0.24, -0.055, 0.17, CHALK, 0.01);
  line(-0.055, 0.17, -0.015, 0.17, CHALK, 0.01);
  // A coin, for anybody in doubt.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = ((i + 1) / 8) * Math.PI * 2;
    line(
      0.05 + Math.cos(a) * 0.032,
      0.205 + Math.sin(a) * 0.032,
      0.05 + Math.cos(b) * 0.032,
      0.205 + Math.sin(b) * 0.032,
      CHALK,
      0.008,
    );
  }
  s.blob(0.1, 0.012, lean + 0.04, 0.02, 0.012, 0.012, vary(CHALK, rnd, 0.4), 0);
};

// --- Washing across the street -------------------------------------------------------------------------

/** How high the pegs are over the piece's own foot, which is what the wind reads (render/homes.ts). */
export const STREET_LINE_TOP = 0.56;

/**
 * A line across a street, `span` long from the origin along +x at the height of its pegs, sagging, with
 * the whole house's week on it. Its pegs are `STREET_LINE_TOP` over its origin, so lift the piece.
 */
export function streetLine(span: number, seed: number): BufferGeometry {
  const rnd = seeded(seed);
  const s = new ShapeBuilder();
  const n = 10;
  const at = (t: number): V3 => [span * t, STREET_LINE_TOP - 4 * t * (1 - t) * 0.09, 0];
  for (let i = 0; i < n; i++) beam(s, at(i / n), at((i + 1) / n), 0.006, ROPE);
  for (const t of [0.012, 0.988]) {
    const p = at(t);
    s.cylinder(p[0], p[2], 0.022, 0.022, p[1] - 0.02, p[1] + 0.02, palette.metal, 6);
  }
  const cloths = [
    palette.white,
    0x7fa7c4,
    palette.plasterRose,
    palette.mustard,
    0x8fa37a,
    0xd98b7a,
    0xf5efe0,
  ];
  s.glow(washingGlow(Math.floor(rnd() * 4), STREET_LINE_TOP));
  let t = 0.07 + rnd() * 0.03;
  let k = Math.floor(rnd() * cloths.length);
  while (t < 0.9) {
    // A sheet, a shirt, a row of socks: never two alike together.
    const kind = Math.floor(rnd() * 4);
    const w = kind === 0 ? 0.34 : kind === 1 ? 0.2 : kind === 2 ? 0.13 : 0.24;
    const hang = kind === 0 ? 0.34 : kind === 1 ? 0.22 : kind === 2 ? 0.16 : 0.27;
    const t1 = Math.min(0.94, t + w / span);
    const a = at(t);
    const b = at(t1);
    const hex = cloths[k % cloths.length]!;
    k += 1 + Math.floor(rnd() * 2);
    a[1] -= 0.008;
    b[1] -= 0.008;
    panel(
      s,
      a,
      b,
      [b[0] - 0.01, b[1] - hang, b[2] + 0.012],
      [a[0] + 0.01, a[1] - hang, a[2] - 0.012],
      hex,
      vary(hex, rnd, 0.8),
    );
    if (kind === 1) {
      // Sleeves, held out as if somebody were in them.
      const m = (a[0] + b[0]) / 2;
      const y = a[1] - 0.02;
      panel(
        s,
        [a[0], y, 0],
        [a[0] - 0.07, y - 0.1, 0],
        [a[0] - 0.035, y - 0.13, 0],
        [a[0], y - 0.08, 0],
        hex,
      );
      panel(
        s,
        [b[0], y, 0],
        [b[0] + 0.07, y - 0.1, 0],
        [b[0] + 0.035, y - 0.13, 0],
        [b[0], y - 0.08, 0],
        hex,
      );
      s.box(m - 0.004, y - 0.16, 0.013, m + 0.004, y - 0.02, 0.015, mixHex(hex, palette.ink, 0.3));
    }
    t = t1 + (0.05 + rnd() * 0.05) / span;
  }
  s.glow(0);
  return s.build();
}

/** A post for a line that has no window to go to. */
const linePost: Draw = (s) => {
  s.cylinder(0, 0, 0.034, 0.026, 0, 0.94, palette.timber, 6);
  beam(s, [-0.09, 0.88, 0], [0.09, 0.88, 0], 0.014, palette.timber);
  s.blob(0, 0.95, 0, 0.03, 0.022, 0.03, palette.darkWood, 0);
};

/** A window box under a sill, spilling over: where a line used to end. */
const windowBox: Draw = (s, rnd) => {
  s.rbox(-0.14, -0.1, 0.0, 0.14, -0.02, 0.085, palette.wood, 0.01);
  for (const x of [-0.1, 0.1]) beam(s, [x, -0.13, 0.005], [x, -0.06, 0.07], 0.008, palette.timber);
  for (let i = 0; i < 7; i++) {
    const x = -0.115 + i * 0.038;
    s.blob(x, -0.005 + rnd() * 0.012, 0.05, 0.026, 0.026, 0.028, palette.leaf, 0);
  }
  const petals = [palette.flowerGeranium, palette.flowerA, palette.flowerD];
  for (let i = 0; i < 9; i++) {
    const x = -0.125 + i * 0.031;
    s.blob(
      x,
      0.018 + rnd() * 0.02,
      0.045 + rnd() * 0.035,
      0.0165,
      0.0165,
      0.0165,
      petals[Math.floor(rnd() * 3)]!,
      0,
    );
  }
  for (const x of [-0.09, 0.02, 0.105])
    s.blob(x, -0.05, 0.095, 0.02, 0.035, 0.012, vary(palette.leaf, rnd, 1), 0);
};

// --- The sixth day --------------------------------------------------------------------------------------

/** A sheet tied down over a stall `w` wide and `h` high: nothing to buy, and no peeping. */
export function stallSheet(w: number, h: number, seed: number): BufferGeometry {
  const rnd = seeded(seed);
  const s = new ShapeBuilder();
  const canvas = 0xe9dfc4;
  const n = Math.max(3, Math.round(w / 0.16));
  // Canvas in folds from the front edge of the awning to the ground, gathered at the foot.
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n;
    const x1 = -w / 2 + (w * (i + 1)) / n;
    const m = (x0 + x1) / 2;
    const out = 0.05 + rnd() * 0.025;
    const hex = vary(canvas, rnd, 0.8);
    panel(
      s,
      [x0, 0.01, 0.045],
      [m, 0.01, 0.045 + out],
      [m, h, 0.02],
      [x0, h, 0],
      hex,
      mixHex(hex, palette.ink, 0.12),
    );
    panel(
      s,
      [m, 0.01, 0.045 + out],
      [x1, 0.01, 0.045],
      [x1, h, 0],
      [m, h, 0.02],
      mixHex(hex, palette.ink, 0.07),
      hex,
    );
  }
  // A rope round it, with a bow somebody took trouble over.
  cylX(s, -w / 2 - 0.01, w / 2 + 0.01, h * 0.55, 0.075, 0.009, ROPE);
  for (const d of [-1, 1]) s.blob(d * 0.035, h * 0.55 + 0.012, 0.092, 0.032, 0.02, 0.01, 0xbb5a48, 0);
  beam(s, [0, h * 0.55, 0.092], [-0.035, h * 0.55 - 0.09, 0.098], 0.008, 0xbb5a48);
  beam(s, [0, h * 0.55, 0.092], [0.03, h * 0.55 - 0.075, 0.098], 0.008, 0xbb5a48);
  return s.build();
}

/** A sign stood on the doorstep of a shop that is shut: a teacup, and no hours given. */
const closedSign: Draw = (s) => {
  for (const x of [-0.1, 0.1]) {
    beam(s, [x, 0, 0.06], [x, 0.3, 0], 0.012, palette.timber);
    beam(s, [x, 0, -0.08], [x, 0.3, 0], 0.01, palette.timber);
  }
  const f = (x: number, y: number, z = 0): V3 => [x, y, 0.06 - (y / 0.3) * 0.06 + z];
  s.quad(
    f(-0.13, 0.08, 0.004),
    f(0.13, 0.08, 0.004),
    f(0.13, 0.29, 0.004),
    f(-0.13, 0.29, 0.004),
    0xf3e6c4,
    [0, 0.2, 1],
  );
  s.quad(f(-0.13, 0.08), f(0.13, 0.08), f(0.13, 0.29), f(-0.13, 0.29), 0xd9c596, [0, -0.2, -1]);
  const c = 0xa8473b;
  s.quad(
    f(-0.055, 0.135, 0.01),
    f(0.035, 0.135, 0.01),
    f(0.05, 0.205, 0.01),
    f(-0.07, 0.205, 0.01),
    c,
    [0, 0.2, 1],
  );
  beam(s, f(0.045, 0.19, 0.01), f(0.08, 0.18, 0.01), 0.008, c);
  beam(s, f(0.08, 0.18, 0.01), f(0.04, 0.155, 0.01), 0.008, c);
  beam(s, f(-0.085, 0.12, 0.01), f(0.065, 0.12, 0.01), 0.007, c);
  for (const x of [-0.035, 0.01]) beam(s, f(x, 0.225, 0.01), f(x + 0.012, 0.26, 0.01), 0.005, 0x9a8f7a);
};

/** Two poles and a string of pennants over an open stall: come and look, whatever day it is. */
const stallFlags: Draw = (s, rnd) => {
  const colors = [0xd94f3d, 0xe9b949, 0x4f8fb8, 0x6fa046, palette.white];
  for (const x of [-0.44, 0.44]) {
    beam(s, [x, 0, 0], [x, 1.16, 0], 0.014, palette.wood);
    s.blob(x, 1.18, 0, 0.026, 0.026, 0.026, BRASS, 0);
    panel(
      s,
      [x, 1.14, 0],
      [x, 1.0, 0],
      [x + 0.2, 1.05, 0.03],
      [x + 0.2, 1.09, 0.03],
      colors[Math.floor(rnd() * 3)]!,
    );
  }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const at = (t: number): V3 => [-0.44 + 0.88 * t, 0.98 - 4 * t * (1 - t) * 0.1, 0];
    const a = at(i / n);
    const b = at((i + 1) / n);
    beam(s, a, b, 0.005, ROPE);
    const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.12, 0.005];
    const hex = colors[i % colors.length]!;
    s.tri(a, b, m, hex, [0, 0, 1]);
    s.tri(a, b, m, hex, [0, 0, -1]);
  }
};

// --- The river ------------------------------------------------------------------------------------------

/** What somebody took off before they went in, more or less folded, with their boots beside it. */
const clothes: Draw = (s, rnd) => {
  const pile = [0xc7604a, 0x476f99, 0xe2b151, 0xf0ead8, 0x6f8f5a, 0x8f6a9c];
  let y = 0;
  const n = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const w = 0.105 - i * 0.012;
    s.rbox(
      -w + (rnd() - 0.5) * 0.03,
      y,
      -w * 0.8 + (rnd() - 0.5) * 0.03,
      w + (rnd() - 0.5) * 0.03,
      y + 0.034,
      w * 0.8,
      pile[Math.floor(rnd() * pile.length)]!,
      0.012,
    );
    y += 0.032;
  }
  if (rnd() < 0.6) {
    // A straw hat on top, so nobody treads on it.
    s.cylinder(0, 0, 0.085, 0.085, y, y + 0.008, 0xe3c67e, 10);
    s.cylinder(0, 0, 0.048, 0.04, y + 0.008, y + 0.05, 0xe3c67e, 9);
    s.cylinder(0, 0, 0.05, 0.05, y + 0.01, y + 0.02, 0xbb5a48, 9);
  }
  for (const d of [0, 0.075]) {
    s.rbox(0.15 + d, 0, -0.05, 0.2 + d, 0.03, 0.05, 0x5b4030, 0.01);
    s.cylinder(0.175 + d, -0.028, 0.024, 0.026, 0.02, 0.085, 0x5b4030, 6);
  }
};

/** Somebody in the water up to the shoulders, and the ring that goes out from them. */
const swimmer: Draw = (s, rnd) => {
  const hair = [0x4a3526, 0x7a4a2a, 0x2e2a28, 0xb98a4a, 0x9a948c][Math.floor(rnd() * 5)]!;
  s.blob(0, 0.0, 0, 0.075, 0.035, 0.05, SKIN, 1);
  s.blob(0, 0.075, 0, 0.044, 0.047, 0.044, SKIN, 1);
  s.blob(0, 0.093, -0.008, 0.047, 0.036, 0.047, hair, 1);
  beam(s, [0.06, 0.005, 0.02], [0.13, 0.0, 0.09], 0.017, SKIN);
  beam(s, [-0.06, 0.005, 0.02], [-0.12, -0.01, 0.1], 0.017, SKIN);
  const ring = 14;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    const b = ((i + 0.72) / ring) * Math.PI * 2;
    for (const [r, w] of [
      [0.17, 0.014],
      [0.26, 0.009],
    ] as const) {
      const p = (t: number, q: number): V3 => [Math.cos(t) * q, 0.006, Math.sin(t) * q];
      s.quad(p(a, r), p(b, r), p(b, r + w), p(a, r + w), palette.foam, [0, 1, 0]);
    }
  }
};

/** How deep one of the bathing steps is, and how far down to the next (tiles). */
export const BATHING_TREAD: readonly [deep: number, down: number] = [0.16, 0.085];

/** How many steps it takes to get down a bank `drop` high, the last of them under water. */
export const bathingTreads = (drop: number): number => Math.max(3, Math.ceil(drop / BATHING_TREAD[1]));

/**
 * Wooden steps from the top of the bank, at the origin, down `drop` into the river, with a rail that goes
 * in with you and six pegs on the bank for your things.
 */
export function bathingSteps(drop: number, seed = 5): BufferGeometry {
  const rnd = seeded(seed);
  const s = new ShapeBuilder();
  const [deep, down] = BATHING_TREAD;
  const n = bathingTreads(drop);
  const w = 0.27;
  for (let i = 0; i <= n; i++) {
    const z0 = -0.04 + deep * i;
    const y = 0.035 - i * down;
    s.rbox(-w, y - 0.032, z0, w, y, z0 + deep + 0.02, vary(palette.wood, rnd, 0.8), 0.006);
    for (const x of [-w + 0.03, w - 0.03])
      s.box(x - 0.016, y - 0.36, z0 + 0.06, x + 0.016, y - 0.03, z0 + 0.092, palette.darkWood);
  }
  // The rail, on its posts, and the end of it well out where it is wanted.
  const rail = (i: number): V3 => [w + 0.035, 0.42 - i * down, 0.04 + deep * i];
  for (let i = 0; i <= n; i += 2) {
    const p = rail(i);
    beam(s, [p[0], p[1] - 0.46, p[2]], p, 0.015, palette.timber);
  }
  beam(s, rail(0), rail(n + 0.4), 0.017, palette.timber);
  // Six pegs on a board on the bank, and three of them spoken for.
  const x0 = -w - 0.52;
  for (const x of [x0, x0 + 0.4]) s.box(x - 0.016, -0.05, -0.2, x + 0.016, 0.42, -0.168, palette.timber);
  s.box(x0 - 0.03, 0.34, -0.205, x0 + 0.43, 0.4, -0.163, palette.wood);
  const towels = [0x7fa7c4, 0xe9b949, 0xd98b7a];
  for (let i = 0; i < 6; i++) {
    const x = x0 + 0.02 + i * 0.072;
    beam(s, [x, 0.37, -0.163], [x, 0.385, -0.128], 0.007, BRASS);
    if (i % 2 === 0)
      panel(
        s,
        [x - 0.03, 0.375, -0.136],
        [x + 0.03, 0.375, -0.136],
        [x + 0.034, 0.18 + rnd() * 0.04, -0.128],
        [x - 0.034, 0.18 + rnd() * 0.04, -0.128],
        towels[i / 2]!,
      );
  }
  return s.build();
}

// --- Lanes ----------------------------------------------------------------------------------------------

/** A whitewashed stone, set where the wheels are to keep to the far side of it. */
const wayStone: Draw = (s, rnd) => {
  s.blob(0, 0.03, 0, 0.06 + rnd() * 0.012, 0.055, 0.052, 0xf6f2e6, 1);
};

// --- The bell --------------------------------------------------------------------------------------------

/** The bell rope down the front of the hall, tied up out of reach of the tidy-minded in a red ribbon. */
const bellRibbon: Draw = (s) => {
  beam(s, [0, 0.62, 0], [0, 1.6, -0.02], 0.014, ROPE);
  // Looped up on itself, and the bow round the loop.
  beam(s, [0, 0.62, 0], [0.05, 0.46, 0.012], 0.014, ROPE);
  beam(s, [0.05, 0.46, 0.012], [-0.03, 0.44, 0.016], 0.014, ROPE);
  beam(s, [-0.03, 0.44, 0.016], [-0.012, 0.64, 0.018], 0.014, ROPE);
  const red = 0xcf3f33;
  for (const d of [-1, 1]) {
    s.blob(d * 0.08, 0.665, 0.03, 0.075, 0.045, 0.02, red, 1);
    s.blob(d * 0.08, 0.665, 0.046, 0.036, 0.019, 0.008, mixHex(red, palette.ink, 0.35), 0);
    panel(
      s,
      [d * 0.012, 0.65, 0.034],
      [d * 0.055, 0.64, 0.034],
      [d * 0.12, 0.42, 0.045],
      [d * 0.06, 0.4, 0.045],
      red,
      mixHex(red, palette.ink, 0.2),
    );
  }
  s.blob(0, 0.66, 0.042, 0.026, 0.028, 0.02, mixHex(red, palette.white, 0.12), 0);
};

// --- Benches -------------------------------------------------------------------------------------------

/** A brass plate with a number, for the back of a bench. */
const brassPlate: Draw = (s) => {
  s.rbox(-0.045, -0.02, 0, 0.045, 0.02, 0.01, BRASS, 0.004);
  s.box(-0.012, -0.01, 0.01, 0.012, 0.011, 0.012, 0x6d4f16);
};

// --- The orchard -----------------------------------------------------------------------------------------

/** Baskets under the trees, one of them full and none of them anybody's. */
const baskets: Draw = (s, rnd) => {
  const basket = (x: number, z: number, r: number, full: boolean): void => {
    s.cylinder(x, z, r * 0.8, r, 0, r * 1.05, WICKER, 9);
    s.cylinder(x, z, r * 1.07, r * 1.07, r * 0.96, r * 1.1, mixHex(WICKER, palette.darkWood, 0.35), 9);
    s.cylinder(x, z, r * 0.88, r * 0.88, r * 0.98, r * 1.105, 0x6b4a2a, 9);
    if (!full) return;
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI * 2;
      const q = i === 6 ? 0 : r * 0.55;
      s.blob(
        x + Math.cos(a) * q,
        r * 1.16 + (i === 6 ? 0.03 : 0),
        z + Math.sin(a) * q,
        r * 0.32,
        r * 0.32,
        r * 0.32,
        vary(i % 3 === 0 ? 0xd9b13a : palette.apple, rnd, 1),
        0,
      );
    }
  };
  basket(0, 0, 0.12, true);
  basket(0.29, 0.08, 0.1, true);
  basket(-0.22, 0.14, 0.09, false);
  for (const [x, z] of [
    [0.16, 0.19],
    [-0.07, 0.2],
    [0.4, -0.08],
  ] as const)
    s.blob(x, 0.024, z, 0.027, 0.026, 0.027, palette.apple, 0);
};

/** Five bars and a brace, in the gate's own plane. */
function bars(s: ShapeBuilder, at: (u: number, v: number) => V3, w: number, h: number, hex: number): void {
  for (const v of [0.12, 0.42, 0.7, 1]) beam(s, at(0, v * h), at(w, v * h), 0.013, hex);
  for (const u of [0, 0.5, 1]) beam(s, at(u * w, 0.04 * h), at(u * w, 1.06 * h), 0.016, hex);
  beam(s, at(0, 0.12 * h), at(w, h), 0.011, hex);
}

/** The orchard gate off its hinges, leaned on its own post, with a bindweed getting on well. */
const gateOff: Draw = (s, rnd) => {
  for (const x of [-0.36, 0.36]) {
    s.rbox(x - 0.03, 0, -0.03, x + 0.03, 0.48, 0.03, palette.timber, 0.01);
    s.blob(x, 0.49, 0, 0.034, 0.024, 0.034, palette.darkWood, 0);
  }
  bars(s, (u, v) => [0.42 + u * 0.55, v * 0.96, 0.12 - v * 0.26], 0.56, 0.36, 0xe8e0cb);
  for (let i = 0; i < 6; i++) {
    const u = 0.46 + rnd() * 0.4;
    const y = 0.05 + rnd() * 0.28;
    s.blob(u, y, 0.14 - y * 0.26, 0.032, 0.026, 0.016, vary(palette.leaf, rnd, 1), 0);
    if (i % 2 === 0) s.blob(u + 0.02, y + 0.02, 0.16 - y * 0.26, 0.015, 0.015, 0.01, palette.flowerD, 0);
  }
};

/** The orchard gate, shut, with a latch and a painted board: very polite, and very clear. */
const gateKept: Draw = (s) => {
  for (const x of [-0.36, 0.36]) {
    s.rbox(x - 0.032, 0, -0.032, x + 0.032, 0.52, 0.032, palette.timber, 0.01);
    s.blob(x, 0.54, 0, 0.036, 0.03, 0.036, BRASS, 0);
  }
  bars(s, (u, v) => [-0.32 + u, v, 0], 0.64, 0.38, 0xf0e8d3);
  s.box(0.24, 0.24, 0.012, 0.35, 0.262, 0.03, palette.metal);
  s.rbox(-0.19, 0.17, 0.016, 0.15, 0.36, 0.03, palette.ledger, 0.008);
  s.rbox(-0.175, 0.185, 0.03, 0.135, 0.345, 0.034, 0xf3ead2, 0.006);
  writing(s, -0.145, 0.105, 0.315, 0.034, 3, 0x3e4b3a);
};

// --- The inn --------------------------------------------------------------------------------------------

/** A lamp on an iron arm over the inn's door, bigger than it need be. Its flame is at `INN_LAMP`. */
export const INN_LAMP: V3 = [0, 0.8, 0.3];

const innLamp: Draw = (s) => {
  const iron = 0x363b44;
  const [x, y, z] = INN_LAMP;
  beam(s, [0, 0.98, -0.02], [0, 1.0, z], 0.014, iron);
  beam(s, [0, 0.8, -0.02], [0, 0.98, z * 0.62], 0.01, iron);
  beam(s, [0, 1.0, z], [0, y + 0.12, z], 0.008, iron);
  s.cylinder(x, z, 0.082, 0.012, y + 0.075, y + 0.125, iron, 8);
  s.cylinder(x, z, 0.05, 0.05, y - 0.085, y - 0.07, iron, 8);
  s.glow(2);
  s.cylinder(x, z, 0.048, 0.066, y - 0.07, y + 0.075, palette.lantern, 8);
  s.glow(0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    const c = Math.cos(a);
    const n = Math.sin(a);
    beam(s, [x + c * 0.05, y - 0.07, z + n * 0.05], [x + c * 0.069, y + 0.075, z + n * 0.069], 0.006, iron);
  }
};

// --- Snow ----------------------------------------------------------------------------------------------

/** Three balls of snow, a carrot, and somebody's second-best scarf. */
const snowman: Draw = (s, rnd) => {
  const snow = 0xf6f8fb;
  s.blob(0, 0.11, 0, 0.135, 0.125, 0.135, snow, 1);
  s.blob(0, 0.285, 0, 0.098, 0.095, 0.098, snow, 1);
  s.blob(0, 0.425, 0, 0.07, 0.07, 0.07, snow, 1);
  const scarf = [0xc7604a, 0x476f99, 0x6f8f5a, 0xe2b151][Math.floor(rnd() * 4)]!;
  s.cylinder(0, 0, 0.078, 0.074, 0.35, 0.385, scarf, 10);
  panel(s, [0.03, 0.36, 0.07], [0.075, 0.36, 0.055], [0.085, 0.23, 0.105], [0.04, 0.23, 0.115], scarf);
  beam(s, [0, 0.425, 0.06], [0, 0.42, 0.14], 0.013, 0xe8853a);
  for (const x of [-0.024, 0.024]) s.blob(x, 0.45, 0.064, 0.009, 0.009, 0.007, 0x2c2a2b, 0);
  for (const y of [0.27, 0.31]) s.blob(0, y, 0.096, 0.01, 0.01, 0.007, 0x2c2a2b, 0);
  for (const d of [-1, 1]) {
    beam(s, [d * 0.085, 0.3, 0], [d * 0.21, 0.38, 0.03], 0.009, palette.bark);
    beam(s, [d * 0.17, 0.355, 0.02], [d * 0.2, 0.33, 0.05], 0.006, palette.bark);
  }
  if (rnd() < 0.6) {
    s.cylinder(0, 0, 0.09, 0.09, 0.478, 0.488, 0x38343c, 10);
    s.cylinder(0, 0, 0.056, 0.052, 0.488, 0.57, 0x38343c, 9);
  }
};

/** A shovel stood in the bank beside the hall's door, one of nine. */
const shovel: Draw = (s) => {
  for (const [x, lean] of [
    [-0.12, -0.03],
    [0, 0.02],
    [0.12, -0.02],
  ] as const) {
    beam(s, [x, 0.12, 0.02], [x + lean, 0.52, -0.05], 0.011, palette.wood);
    beam(s, [x + lean - 0.035, 0.525, -0.05], [x + lean + 0.035, 0.525, -0.05], 0.01, palette.wood);
    s.rbox(x - 0.05, 0, 0.015, x + 0.05, 0.15, 0.035, palette.metal, 0.008);
  }
};

// --- Lamps ---------------------------------------------------------------------------------------------

/** The lamplighter's ladder, left leaning where it is always needed. Its head leans toward -z. */
const ladder: Draw = (s) => {
  const top = 0.74;
  const foot = 0.2;
  for (const x of [-0.065, 0.065]) beam(s, [x, 0, foot], [x * 0.8, top, 0.03], 0.013, palette.wood);
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    const x = 0.065 * (1 - 0.2 * t);
    const y = top * t;
    const z = foot + (0.03 - foot) * t;
    beam(s, [-x, y, z], [x, y, z], 0.009, palette.wood);
  }
  s.cylinder(0.17, 0.12, 0.045, 0.055, 0, 0.09, 0x5b6470, 8);
  beam(s, [0.125, 0.09, 0.12], [0.215, 0.09, 0.12], 0.006, 0x3a3f48);
};

// --- The gate ------------------------------------------------------------------------------------------

/** A pot of geraniums stood where it would be a pity to shut a gate. */
const geraniums: Draw = (s, rnd) => {
  s.cylinder(0, 0, 0.085, 0.115, 0, 0.15, 0xc4714e, 10);
  s.cylinder(0, 0, 0.125, 0.125, 0.14, 0.17, 0xb5623f, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.blob(
      Math.cos(a) * 0.075,
      0.2 + rnd() * 0.03,
      Math.sin(a) * 0.075,
      0.055,
      0.045,
      0.055,
      vary(palette.leaf, rnd, 1),
      0,
    );
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = i % 3 === 0 ? 0.03 : 0.085;
    s.blob(
      Math.cos(a) * r,
      0.27 + rnd() * 0.05,
      Math.sin(a) * r,
      0.036,
      0.03,
      0.036,
      palette.flowerGeranium,
      0,
    );
  }
};

/** A stool, a lantern, and a tin with a slot in it. Its flame is at `TOLL_LAMP`. */
export const TOLL_LAMP: V3 = [0.2, 0.13, 0.02];

const toll: Draw = (s) => {
  s.cylinder(0, 0, 0.092, 0.092, 0.15, 0.178, palette.wood, 10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    beam(
      s,
      [Math.cos(a) * 0.055, 0.15, Math.sin(a) * 0.055],
      [Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09],
      0.012,
      palette.darkWood,
    );
  }
  // The tin, on a barrel head, at the height of a hand with a penny in it.
  s.cylinder(-0.27, 0.02, 0.1, 0.09, 0, 0.25, 0x9a6b41, 10);
  for (const y of [0.05, 0.2]) s.cylinder(-0.27, 0.02, 0.106, 0.106, y, y + 0.02, palette.metal, 10);
  s.cylinder(-0.27, 0.02, 0.056, 0.056, 0.25, 0.345, 0xc2503e, 10);
  s.cylinder(-0.27, 0.02, 0.059, 0.059, 0.345, 0.357, BRASS, 10);
  s.box(-0.3, 0.357, 0.013, -0.24, 0.36, 0.027, 0x2f2620);
  // The lantern.
  const [x, y, z] = TOLL_LAMP;
  s.box(x - 0.045, 0, z - 0.045, x + 0.045, 0.02, z + 0.045, 0x363b44);
  s.glow(2);
  s.box(x - 0.034, 0.02, z - 0.034, x + 0.034, y + 0.02, z + 0.034, palette.lantern);
  s.glow(0);
  for (const dx of [-0.038, 0.038])
    for (const dz of [-0.038, 0.038])
      s.box(x + dx - 0.006, 0.02, z + dz - 0.006, x + dx + 0.006, y + 0.02, z + dz + 0.006, 0x363b44);
  s.cylinder(x, z, 0.058, 0.014, y + 0.02, y + 0.065, 0x363b44, 8);
};

// --- The shelf of them ---------------------------------------------------------------------------------

/** The pieces that come in one size, by name. */
const PIECES = {
  baskets,
  bellRibbon,
  boardNone: board('none'),
  boardUp: board('up'),
  boardSealed0: board('sealed-0'),
  boardSealed1: board('sealed-1'),
  brassPlate,
  closedSign,
  clothes,
  gateKept,
  gateOff,
  geraniums,
  innLamp,
  ladder,
  linePost,
  priceBoard,
  shovel,
  slate,
  snowman,
  stallFlags,
  stoneRing,
  stump,
  swimmer,
  toll,
  wattleRun,
  wayStone,
  windowBox,
} satisfies Record<string, Draw>;

export type CustomPiece = keyof typeof PIECES;

export const CUSTOM_PIECES = Object.keys(PIECES).sort() as readonly CustomPiece[];

/** One of them, built; `seed` turns what differs between two of a kind (colors, a hat, a crooked rail). */
export function customPiece(id: CustomPiece, seed = 1): BufferGeometry {
  const s = new ShapeBuilder();
  PIECES[id](s, seeded(seed));
  return s.build();
}
