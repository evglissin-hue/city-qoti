// What the things that take two are done with (docs/spec/23-two-at-the-table.md, 8): the small thing left
// lying at each spot while its moment waits, the tackle an act is worked with, and the plate that stands
// there after. All of it is seen from a couple of steps away, so it is made at that size: pegs one can count,
// rope with a lay to it, a board planed for letters. Kit-local, standing at the origin and facing +z; the
// client says where and moves what moves (render/duets/).
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { hang, ropeRun, turnOf } from '../rope';
import { beam, cylX, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit } from './types';

type Rnd = () => number;

/** Timber cut this week, before the weather has had it. */
const FRESH = 0xd3a56c;
const FRESH_END = 0xe6c491;
const PEG = 0xf0dcae;
const OAK = 0x9a7350;
const IRON = palette.metal;

// --- Rope ------------------------------------------------------------------------------------------------

/** Turns of rope lying one on the next about `c`, up its axis by `climb` each. */
function wound(
  s: ShapeBuilder,
  c: V3,
  r: number,
  t: number,
  axis: 'x' | 'y' | 'z',
  turns: number,
  climb: number,
): void {
  ropeRun(s, turnOf(c, r, axis, 0, turns, 1, climb * turns), t);
}

/** A flat coil on the ground, turn inside turn, with an end trailing off it. */
export function ropeCoil(turns = 4, seed = 1): BufferGeometry {
  const rnd = seeded(seed * 31 + 7);
  const s = new ShapeBuilder();
  s.surface(SURFACE.cloth);
  const line: V3[] = [];
  const n = turns * 18;
  for (let k = 0; k <= n; k++) {
    const a = (k / 18) * Math.PI * 2;
    const r = 0.05 + (k / n) * 0.105 + (rnd() - 0.5) * 0.003;
    line.push([Math.cos(a) * r, 0.013 + (Math.floor(k / 18) % 2) * 0.012, Math.sin(a) * r]);
  }
  ropeRun(s, line, 0.0125);
  return s.build();
}

/** A line through these points with its corners eased. */
function smooth(points: readonly V3[], per = 5): V3[] {
  const at = (i: number): V3 => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const out: V3[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (x: number, y: number, z: number, w: number): number =>
        0.5 *
        (2 * y + (z - x) * t + (2 * x - 5 * y + 4 * z - w) * t * t + (3 * y - x - 3 * z + w) * t * t * t);
      out.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1]), f(a[2], b[2], c[2], d[2])]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

// --- The ready mark of the frame: a peg with a rope on either side -------------------------------------------

/** Two ropes coiled over one oak peg, a loose end each, and a mallet somebody has not taken home. */
export function ropePeg(seed = 1): BufferGeometry {
  const rnd = seeded(seed * 17 + 3);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  // The peg, driven in at a lean, its head spread by the mallet.
  beam(s, [0, 0, 0], [0.012, 0.42, -0.01], 0.026, vary(OAK, rnd, 0.4));
  s.cylinder(0.012, -0.01, 0.042, 0.036, 0.41, 0.45, vary(OAK, rnd, 0.3), 8);
  // A cross pin the coils hang from.
  beam(s, [-0.12, 0.36, 0], [0.145, 0.366, 0], 0.013, vary(PEG, rnd, 0.3));
  s.surface(SURFACE.cloth);
  for (const side of [-1, 1] as const) {
    const x = side * 0.082 + 0.008;
    for (let i = 0; i < 5; i++)
      ropeRun(
        s,
        turnOf(
          [x + side * i * 0.0125 - side * 0.02, 0.25 - (i % 3) * 0.008, 0.004 * i],
          0.094 + (i % 2) * 0.01,
          'x',
          0,
          1,
          1.2,
        ),
        0.0115,
      );
    // The gathering turns round the middle of the coil.
    wound(s, [x + side * 0.006, 0.236, 0], 0.042, 0.0105, 'y', 3, 0.02);
    // And the end, down to the grass and off.
    const end: V3[] = [
      [x + side * 0.02, 0.15, 0.03],
      [x + side * 0.05, 0.05, 0.06],
      [x + side * 0.1, 0.011, 0.1],
      [x + side * 0.17, 0.011, 0.085],
      [x + side * 0.2, 0.011, 0.14],
    ];
    ropeRun(s, smooth(end), 0.0115);
  }
  // The mallet, leaning where it was left.
  s.surface(SURFACE.woodGrain);
  beam(s, [-0.02, 0.012, 0.16], [0.02, 0.2, 0.045], 0.011, vary(PEG, rnd, 0.4));
  s.rbox(-0.075, 0, 0.13, 0.04, 0.075, 0.195, vary(OAK, rnd, 0.5), 0.014);
  return s.build();
}

// --- The frame -------------------------------------------------------------------------------------------

/** A frame lying ready to go up, as it stands once it is up: feet on the ground, square to +z. */
export interface Bent {
  w: number;
  h: number;
  /** Where the two ropes are tied, the left one first as the haulers see it. */
  ties: [V3, V3];
  /** Its highest point: where a green bough goes when it is done. */
  peak: V3;
}

export type BentKind = 'barn' | 'mast' | 'posts' | 'truss';

const BENTS: Record<BentKind, Bent> = {
  // The great barn's first bent, gambrel and all.
  barn: {
    w: 2.3,
    h: 2.5,
    ties: [
      [-0.72, 1.98, 0],
      [0.72, 1.98, 0],
    ],
    peak: [0, 2.52, 0],
  },
  // The beacon's mast, stayed on a pair of legs, with its iron basket.
  mast: {
    w: 1.1,
    h: 1.72,
    ties: [
      [-0.16, 1.26, 0],
      [0.16, 1.26, 0],
    ],
    peak: [0, 1.74, 0],
  },
  // The sign's two posts and what holds them apart.
  posts: {
    w: 1.32,
    h: 1.12,
    ties: [
      [-0.62, 0.98, 0],
      [0.62, 0.98, 0],
    ],
    peak: [0, 1.1, 0],
  },
  // The bandstand's front truss.
  truss: {
    w: 2.3,
    h: 1.78,
    ties: [
      [-0.86, 1.2, 0],
      [0.86, 1.2, 0],
    ],
    peak: [0, 1.8, 0],
  },
};

/** Which frame a building goes up by. */
export function bentKind(building: string): BentKind {
  return building === 'village-sign'
    ? 'posts'
    : building === 'great-barn'
      ? 'barn'
      : building === 'beacon'
        ? 'mast'
        : 'truss';
}

export const bentOf = (kind: BentKind): Bent => BENTS[kind];

/** A squared timber between two points of the frame, with its pegs and pale sawn ends. */
function timber(s: ShapeBuilder, a: V3, b: V3, t: number, rnd: Rnd): void {
  s.surface(SURFACE.woodGrain);
  beam(s, a, b, t, vary(FRESH, rnd, 0.45));
}

/** Two pegs through a joint, standing a little proud on the side people see. */
function pegs(s: ShapeBuilder, x: number, y: number, t: number, turn = 0): void {
  s.surface(SURFACE.woodGrain);
  const u = Math.cos(turn) * 0.022;
  const v = Math.sin(turn) * 0.022;
  for (const k of [-1, 1]) cylZ(s, -t - 0.012, t + 0.014, x + k * u, y + k * v, 0.0085, PEG, 6);
}

function posts(s: ShapeBuilder, rnd: Rnd): void {
  const x = 0.66;
  for (const side of [-1, 1]) {
    s.surface(SURFACE.woodGrain);
    s.cylinder(side * x, 0, 0.062, 0.055, 0.0, 1.0, vary(FRESH, rnd, 0.4), 8);
    for (const y of [0.2, 0.46, 0.92])
      s.cylinder(side * x, 0, 0.073, 0.073, y, y + 0.025, vary(FRESH_END, rnd, 0.3), 8);
    s.box(side * x - 0.085, 1.0, -0.085, side * x + 0.085, 1.05, 0.085, vary(FRESH, rnd, 0.5));
    // A knee either side, where the rail comes in.
    timber(s, [side * (x - 0.05), 0.68, 0], [side * (x - 0.27), 0.9, 0], 0.02, rnd);
    pegs(s, side * x, 0.93, 0.055, 0.8);
    pegs(s, side * x, 0.48, 0.055, 0.8);
  }
  timber(s, [-x, 0.93, 0], [x, 0.93, 0], 0.036, rnd);
  timber(s, [-x, 0.48, 0], [x, 0.48, 0], 0.028, rnd);
  // The ridge the little roof will sit on.
  timber(s, [-0.02, 0.95, 0], [-0.02, 1.08, 0], 0.024, rnd);
}

function truss(s: ShapeBuilder, rnd: Rnd): void {
  const x = 1.1;
  const eave = 1.06;
  for (const side of [-1, 1]) {
    timber(s, [side * x, 0, 0], [side * x, eave, 0], 0.044, rnd);
    timber(s, [side * x, eave * 0.62, 0], [side * (x - 0.36), eave - 0.03, 0], 0.024, rnd);
    timber(s, [side * (x + 0.14), eave - 0.05, 0], [0, 1.72, 0], 0.036, rnd);
    timber(s, [side * 0.52, eave + 0.02, 0], [side * 0.5, 1.36, 0], 0.024, rnd);
    pegs(s, side * x, eave, 0.044, 0.7);
    pegs(s, side * (x - 0.3), eave, 0.034, 0);
    pegs(s, side * 0.51, eave + 0.02, 0.034, 1.5);
  }
  timber(s, [-x - 0.08, eave, 0], [x + 0.08, eave, 0], 0.044, rnd);
  timber(s, [0, eave, 0], [0, 1.76, 0], 0.036, rnd);
  timber(s, [-x, 0.34, 0], [x, 0.34, 0], 0.026, rnd);
  pegs(s, 0, 1.64, 0.04, 0);
  pegs(s, 0, eave, 0.044, 1.5);
}

function barn(s: ShapeBuilder, rnd: Rnd): void {
  const x = 1.1;
  const eave = 1.36;
  const kx = 0.72;
  const ky = 1.98;
  for (const side of [-1, 1]) {
    timber(s, [side * x, 0, 0], [side * x, eave, 0], 0.058, rnd);
    timber(s, [side * 0.4, 0, 0], [side * 0.4, eave, 0], 0.044, rnd);
    timber(s, [side * x, 0.86, 0], [side * 0.72, eave - 0.03, 0], 0.03, rnd);
    timber(s, [side * 0.4, 0.94, 0], [side * 0.7, eave - 0.03, 0], 0.026, rnd);
    // The gambrel's two pitches, and the short post under the break of it.
    timber(s, [side * (x + 0.12), eave - 0.06, 0], [side * kx, ky, 0], 0.044, rnd);
    timber(s, [side * kx, ky, 0], [0, 2.46, 0], 0.04, rnd);
    timber(s, [side * kx, eave, 0], [side * kx, ky, 0], 0.036, rnd);
    pegs(s, side * x, eave, 0.058, 0.7);
    pegs(s, side * 0.4, eave, 0.05, 0.7);
    pegs(s, side * kx, ky, 0.044, 0.4);
  }
  timber(s, [-x - 0.1, eave, 0], [x + 0.1, eave, 0], 0.058, rnd);
  timber(s, [-kx, ky, 0], [kx, ky, 0], 0.04, rnd);
  timber(s, [0, ky, 0], [0, 2.5, 0], 0.036, rnd);
  timber(s, [-x, 0.3, 0], [x, 0.3, 0], 0.034, rnd);
  pegs(s, 0, 2.38, 0.042, 0);
}

function mast(s: ShapeBuilder, rnd: Rnd): void {
  for (const side of [-1, 1]) {
    timber(s, [side * 0.52, 0, 0], [side * 0.035, 1.34, 0], 0.036, rnd);
    timber(s, [side * 0.34, 0.5, 0], [0, 0.78, 0], 0.022, rnd);
    pegs(s, side * 0.05, 1.26, 0.04, 0.9);
  }
  timber(s, [0, 0, 0], [0, 1.44, 0], 0.044, rnd);
  timber(s, [-0.37, 0.42, 0], [0.37, 0.42, 0], 0.028, rnd);
  // The iron basket, empty and pleased with itself.
  s.surface(SURFACE.wroughtIron);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    beam(
      s,
      [Math.cos(a) * 0.07, 1.44, Math.sin(a) * 0.07],
      [Math.cos(a) * 0.15, 1.7, Math.sin(a) * 0.15],
      0.008,
      IRON,
    );
  }
  for (const [y, r] of [
    [1.45, 0.072],
    [1.57, 0.112],
    [1.7, 0.152],
  ] as const) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const b = ((k + 1) / 10) * Math.PI * 2;
      beam(s, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], 0.008, IRON);
    }
  }
}

const DRAW: Record<BentKind, (s: ShapeBuilder, rnd: Rnd) => void> = { barn, mast, posts, truss };

export function bentGeometry(kind: BentKind, seed = 1): BufferGeometry {
  const s = new ShapeBuilder();
  DRAW[kind](s, seeded(seed * 13 + kind.length));
  return s.build();
}

/** What the frame turns on and rests on: a sill with chocks at its feet, and trestles under its head. */
export function bentBed(kind: BentKind, seed = 1): BufferGeometry {
  const { w, h } = BENTS[kind];
  const rnd = seeded(seed * 29 + 5);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  const half = w / 2 + 0.16;
  s.rbox(-half, 0, 0.075, half, 0.06, 0.15, vary(OAK, rnd, 0.4), 0.012);
  for (const x of [-w / 2, w / 2]) {
    // A stake each side of the foot, so it can only go the one way.
    for (const k of [-0.11, 0.11]) beam(s, [x + k, 0, 0.04], [x + k, 0.15, 0.03], 0.017, vary(OAK, rnd, 0.6));
  }
  // Trestles.
  const z = -h * 0.86;
  const top = h * 0.105;
  for (const x of [-w * 0.27, w * 0.27]) {
    beam(s, [x - 0.12, top, z], [x + 0.12, top, z], 0.02, vary(FRESH, rnd, 0.6));
    for (const k of [-1, 1])
      for (const j of [-1, 1])
        beam(s, [x + k * 0.09, top, z], [x + k * 0.12, 0, z + j * 0.07], 0.011, vary(OAK, rnd, 0.7));
  }
  return s.build();
}

/** How high the sheer legs stand for a frame, and how far in front of its feet their head is. */
export function shears(kind: BentKind): { top: number; z: number; blocks: [V3, V3] } {
  const top = Math.max(1.22, BENTS[kind].h * 0.76);
  const z = 0.44;
  return {
    top,
    z,
    blocks: [
      [-0.075, top - 0.13, z + 0.03],
      [0.075, top - 0.13, z + 0.03],
    ],
  };
}

/** Sheer legs: two poles lashed at the head and leaning into the pull, a block hung either side. */
export function shearsGeometry(kind: BentKind, seed = 1): BufferGeometry {
  const { top, z } = shears(kind);
  const rnd = seeded(seed * 37 + 11);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  const foot = 0.3 + top * 0.1;
  for (const side of [-1, 1]) {
    const pole = vary(0xc8a878, rnd, 0.5);
    beam(s, [side * foot, 0, z + 0.2], [-side * 0.05, top + 0.13, z - 0.02], 0.024, pole);
    // A flat stone under each foot.
    s.surface(SURFACE.stone);
    s.rbox(
      side * foot - 0.07,
      0,
      z + 0.13,
      side * foot + 0.07,
      0.03,
      z + 0.28,
      vary(palette.stone, rnd, 0.6),
      0.012,
    );
    s.surface(SURFACE.woodGrain);
  }
  // The lashing.
  s.surface(SURFACE.cloth);
  wound(s, [0, top - 0.03, z], 0.05, 0.0105, 'y', 5, 0.019);
  // The blocks: a cheek either side of a wheel.
  for (const side of [-1, 1]) {
    const x = side * 0.075;
    s.surface(SURFACE.cloth);
    ropeRun(s, hang([side * 0.02, top, z + 0.02], [x, top - 0.08, z + 0.03], 0, 3), 0.009);
    s.surface(SURFACE.woodGrain);
    for (const k of [-1, 1])
      s.rbox(
        x + k * 0.019 - 0.007,
        top - 0.175,
        z - 0.012,
        x + k * 0.019 + 0.007,
        top - 0.08,
        z + 0.07,
        OAK,
        0.006,
      );
    cylX(s, x - 0.012, x + 0.012, top - 0.128, z + 0.03, 0.034, IRON, 10);
  }
  return s.build();
}

/** A green bough for the top of a frame that is up: oak, with a ribbon round it. */
export function boughGeometry(seed = 1): BufferGeometry {
  const rnd = seeded(seed * 41 + 2);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  beam(s, [0, -0.06, 0], [0.01, 0.2, 0], 0.01, palette.bark);
  s.surface(SURFACE.leaf);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const y = 0.05 + (i / 11) * 0.2;
    const r = 0.075 * (1 - i / 16);
    s.blob(Math.cos(a) * r, y, Math.sin(a) * r, 0.052, 0.042, 0.052, vary(palette.oakLeaf, rnd, 1.1), 0);
  }
  s.surface(SURFACE.cloth);
  for (const k of [-1, 1]) beam(s, [0, 0.03, 0.02], [k * 0.07, -0.08, 0.05], 0.009, palette.accentRed);
  s.blob(0, 0.03, 0.022, 0.022, 0.018, 0.016, palette.accentRed, 0);
  return s.build();
}

// --- The plates ------------------------------------------------------------------------------------------

/** Where a plate's words are cut: the middle of its face, its size, and how far it leans back (radians). */
export interface PlaqueFace {
  at: V3;
  w: number;
  h: number;
  lean: number;
}

export const PLAQUE_FACES: Readonly<Record<string, PlaqueFace>> = {
  'plaque-frame': { at: [0, 0.32, 0.0535], w: 0.5, h: 0.3, lean: 0.26 },
};

/** The raising's: an offcut of the frame itself, planed on one side, on a post with a turn of rope left on it. */
export const plaqueFrame: Kit = {
  id: 'plaque-frame',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const s = new ShapeBuilder();
    s.surface(SURFACE.woodGrain);
    // Two short posts, the tops cut to a slope to shed the rain.
    for (const x of [-0.2, 0.2]) {
      s.rbox(x - 0.032, 0, -0.032, x + 0.032, 0.4, 0.03, vary(OAK, rnd, 0.4), 0.008);
    }
    // The board leans back a little, thick as the timber it was cut from.
    const face = PLAQUE_FACES['plaque-frame']!;
    const c = Math.cos(face.lean);
    const n = Math.sin(face.lean);
    const hw = face.w / 2 + 0.035;
    const hh = face.h / 2 + 0.03;
    const p = (x: number, v: number, o: number): V3 => [
      x,
      face.at[1] + v * c + o * n,
      face.at[2] - 0.0035 - v * n + o * c,
    ];
    const slab = (x0: number, v0: number, x1: number, v1: number, o0: number, o1: number, hex: number) => {
      const q = (x: number, v: number, o: number) => p(x, v, o);
      s.quad(q(x0, v0, o1), q(x1, v0, o1), q(x1, v1, o1), q(x0, v1, o1), hex, [0, n, c]);
      s.quad(q(x0, v0, o0), q(x1, v0, o0), q(x1, v1, o0), q(x0, v1, o0), hex, [0, -n, -c]);
      s.quad(q(x0, v1, o0), q(x1, v1, o0), q(x1, v1, o1), q(x0, v1, o1), hex, [0, c, -n]);
      s.quad(q(x0, v0, o0), q(x1, v0, o0), q(x1, v0, o1), q(x0, v0, o1), hex, [0, -c, n]);
      s.quad(q(x0, v0, o0), q(x0, v1, o0), q(x0, v1, o1), q(x0, v0, o1), FRESH_END, [-1, 0, 0]);
      s.quad(q(x1, v0, o0), q(x1, v1, o0), q(x1, v1, o1), q(x1, v0, o1), FRESH_END, [1, 0, 0]);
    };
    slab(-hw, -hh, hw, hh, -0.05, 0, 0xddb67f);
    // A dark line run round the edge with a hot iron.
    s.surface(SURFACE.plain);
    for (const v of [-hh + 0.014, hh - 0.014])
      slab(-hw + 0.014, v - 0.0025, hw - 0.014, v + 0.0025, 0, 0.0012, 0x6b4527);
    for (const x of [-hw + 0.014, hw - 0.014])
      slab(x - 0.0025, -hh + 0.014, x + 0.0025, hh - 0.014, 0, 0.0012, 0x6b4527);
    // What is left of one of the ropes, a turn round the post and its end tucked in.
    s.surface(SURFACE.cloth);
    wound(s, [-0.2, 0.05, 0], 0.05, 0.0108, 'y', 4, 0.021);
    ropeRun(
      s,
      smooth([
        [-0.15, 0.052, 0],
        [-0.14, 0.03, 0.05],
        [-0.1, 0.012, 0.085],
        [-0.03, 0.012, 0.08],
      ]),
      0.0105,
    );
    // Grass has come up round the feet.
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 9; i++) {
      const x = (i < 5 ? -0.2 : 0.2) + (rnd() - 0.5) * 0.12;
      const z = (rnd() - 0.35) * 0.12;
      beam(
        s,
        [x, 0, z],
        [x + (rnd() - 0.5) * 0.04, 0.05 + rnd() * 0.05, z + 0.01],
        0.005,
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
};
