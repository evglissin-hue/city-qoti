// What people leave where something happened (docs/spec/23-two-at-the-table.md, 2): a ribbon on a bench's
// back, a horseshoe over a well, a paper star that nobody took down. Each is made to hang: its origin is
// the top of the rail it hangs over, the rail runs along x and the piece looks out toward -z. They are a
// good deal larger than life, as a cup on a windowsill is, or nobody would ever find one; and they are
// drawn near by alone, so none has a far level.
//
// `perchesOn` finds where on a piece things can be hung: along the back of a bench from its ends in, or,
// on a well-head, a fire or a lamp that has no rail to it, from small stakes set in the ground beside it.
import type { KeepsakeShape } from '@qoti/content';
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit } from './types';

type V3 = [number, number, number];

const RED = 0xd9573f;
const WINE = 0xa83a30;
const STRAW = 0xf2cf74;
const CREAM = 0xfbeccb;
const BRASS = 0xe2ac3c;
const IRON = 0x6f7690;
const IRON_LIT = 0xa3aabf;
const RIVER = 0x4a94bd;
const SKY = 0x9fd0e8;
const PLUM = 0x8f5f9e;
const NIGHT = 0x46558b;
const CORK = 0xc08a55;
const BARK = 0x6b432b;

/** The loop of cord it hangs by, over the rail and a little way down either side. */
function loop(s: ShapeBuilder, drop: number, hex = STRAW): void {
  beam(s, [-0.006, 0.006, 0.014], [-0.006, 0.006, -0.012], 0.0035, hex);
  beam(s, [-0.006, 0.006, -0.012], [0, -drop, -0.016], 0.003, hex);
  beam(s, [-0.006, 0.006, 0.014], [0.004, -0.03, 0.016], 0.003, hex);
}

/** A flat outline cut from board, both faces and the edge round it: points as [x, y], counterclockwise. */
function cutout(
  s: ShapeBuilder,
  pts: readonly (readonly [number, number])[],
  z: number,
  t: number,
  hex: number,
): void {
  const n = pts.length;
  const cx = pts.reduce((sum, p) => sum + p[0], 0) / n;
  const cy = pts.reduce((sum, p) => sum + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[(i + 1) % n]!;
    s.tri([cx, cy, z - t], [ax, ay, z - t], [bx, by, z - t], hex, [0, 0, -1]);
    s.tri([cx, cy, z + t], [ax, ay, z + t], [bx, by, z + t], hex, [0, 0, 1]);
    const out: V3 = [by - ay, ax - bx, 0];
    s.quad([ax, ay, z - t], [bx, by, z - t], [bx, by, z + t], [ax, ay, z + t], hex, out);
  }
}

/** Points round a ring, from angle a to b (radians, 0 along +x), as [x, y]. */
function arc(cx: number, cy: number, r: number, a: number, b: number, n: number): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a + ((b - a) * i) / n;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });
}

const HEART: readonly (readonly [number, number])[] = [
  [0, -0.021],
  [0.019, -0.002],
  [0.018, 0.011],
  [0.009, 0.014],
  [0, 0.007],
  [-0.009, 0.014],
  [-0.018, 0.011],
  [-0.019, -0.002],
];

type Make = (s: ShapeBuilder, rnd: () => number) => void;

const SHAPES: Record<KeepsakeShape, Make> = {
  // A slip of new wood let into the back of the seat, with a heart cut in it.
  initials(s, rnd) {
    s.surface(SURFACE.woodGrain);
    const wood = vary(0xd7a46a, rnd, 0.3);
    s.rbox(-0.056, -0.078, -0.012, 0.056, -0.004, 0.016, wood, 0.008);
    s.surface(SURFACE.plain);
    const lift = HEART.map(([x, y]): [number, number] => [x * 1.35, y * 1.35 - 0.041]);
    for (const z of [-0.0135, 0.0175]) cutout(s, lift, z, 0.0015, BARK);
    for (const [x, y] of [
      [-0.046, -0.014],
      [0.046, -0.068],
    ] as const)
      s.rbox(x - 0.004, y - 0.004, -0.015, x + 0.004, y + 0.004, 0.019, BARK, 0.002);
  },

  // Under glass in a brass rim: a violet, more or less flat.
  flower(s) {
    loop(s, 0.012);
    const z = -0.02;
    s.rbox(-0.046, -0.118, z - 0.007, 0.046, -0.012, z + 0.007, BRASS, 0.006);
    s.rbox(-0.036, -0.108, z - 0.0085, 0.036, -0.022, z + 0.0085, CREAM, 0.003);
    for (const f of [-1, 1]) {
      const at = z + f * 0.0105;
      beam(s, [0.002, -0.1, at], [-0.002, -0.06, at], 0.0024, 0x4d8248);
      panel(s, [0, -0.09, at], [0.02, -0.082, at], [0.024, -0.07, at], [0.006, -0.076, at], 0x7fb255);
      for (let k = 0; k < 5; k++) {
        const a = Math.PI / 2 + (k * Math.PI * 2) / 5;
        const [px, py] = [Math.cos(a), Math.sin(a)];
        const [qx, qy] = [-py * 0.009, px * 0.009];
        panel(
          s,
          [-0.002, -0.052, at],
          [px * 0.012 + qx, -0.052 + py * 0.012 + qy, at],
          [px * 0.022, -0.052 + py * 0.022, at],
          [px * 0.012 - qx, -0.052 + py * 0.012 - qy, at],
          PLUM,
        );
      }
      s.rbox(-0.006, -0.056, at - 0.002, 0.003, -0.047, at + 0.002, BRASS, 0.002);
    }
  },

  // Tied round the end of the back in a bow, its tails cut like a swallow's.
  ribbon(s) {
    s.surface(SURFACE.cloth);
    s.rbox(-0.014, -0.03, -0.02, 0.014, 0.008, 0.022, RED, 0.005);
    for (const f of [-1, 1]) {
      const ear: [number, number][] = [
        [f * 0.008, -0.004],
        [f * 0.036, 0.022],
        [f * 0.062, 0.016],
        [f * 0.064, -0.012],
        [f * 0.04, -0.022],
      ];
      cutout(s, f > 0 ? [...ear].reverse() : ear, -0.02, 0.009, RED);
      const eye: [number, number][] = [
        [f * 0.022, -0.002],
        [f * 0.038, 0.011],
        [f * 0.052, 0.007],
        [f * 0.05, -0.008],
      ];
      for (const z of [-0.0305, -0.0095]) cutout(s, f > 0 ? [...eye].reverse() : eye, z, 0.001, WINE);
      const tail = f < 0 ? RED : 0xef8a6d;
      const [x, w] = [f * 0.012, f * 0.03];
      panel(
        s,
        [x - 0.008, -0.02, -0.024],
        [x + 0.01, -0.02, -0.024],
        [w + 0.014, -0.09, -0.032],
        [w - 0.012, -0.1, -0.032],
        tail,
      );
    }
    s.rbox(-0.013, -0.02, -0.034, 0.013, 0.006, -0.012, 0xef8a6d, 0.005);
  },

  // Seven turns of two colors, and a tassel.
  braid(s) {
    const ring = arc(0, -0.044, 0.04, Math.PI / 2, Math.PI * 2.5, 14);
    for (let i = 0; i < 14; i++) {
      const [a, b] = [ring[i]!, ring[i + 1]!];
      beam(s, [a[0], a[1], -0.016], [b[0], b[1], -0.016], 0.0075, i % 2 === 0 ? RED : STRAW);
    }
    beam(s, [0, 0, -0.016], [0, 0.004, 0.016], 0.006, RED);
    s.rbox(-0.01, -0.096, -0.026, 0.01, -0.076, -0.006, RIVER, 0.004);
    for (const x of [-0.009, 0, 0.009]) beam(s, [x * 0.5, -0.096, -0.016], [x, -0.124, -0.016], 0.0035, RED);
  },

  // On top of the rail, where a hand would leave it: a house by the water, from memory.
  pebble(s, rnd) {
    const stone = vary(0xc3bec9, rnd, 0.3);
    s.cylinder(0, 0.004, 0.026, 0.037, 0, 0.012, RIVER, 12);
    s.cylinder(0, 0.004, 0.037, 0.034, 0.012, 0.024, stone, 12);
    s.cylinder(0, 0.004, 0.034, 0.018, 0.024, 0.036, stone, 12);
    for (const f of [-1, 1]) {
      s.rbox(
        -0.01,
        0.012,
        0.004 + f * 0.036 - 0.003,
        0.01,
        0.026,
        0.004 + f * 0.036 + 0.003,
        0xef8a6d,
        0.001,
      );
      s.rbox(-0.003, 0.014, 0.004 + f * 0.039 - 0.002, 0.003, 0.021, 0.004 + f * 0.039 + 0.002, BRASS, 0.001);
    }
  },

  // Over the end of the back, as it was hung up the last time.
  cap(s, rnd) {
    s.surface(SURFACE.cloth);
    const wool = vary(IRON, rnd, 0.4);
    s.cylinder(0, 0, 0.044, 0.046, -0.012, 0.006, NIGHT, 12);
    s.cylinder(0, 0, 0.043, 0.036, 0.006, 0.026, wool, 12);
    s.cylinder(0, 0, 0.036, 0.012, 0.026, 0.04, wool, 12);
    s.surface(SURFACE.plain);
    s.rbox(-0.005, 0.038, -0.005, 0.005, 0.046, 0.005, IRON_LIT, 0.002);
    cutout(
      s,
      [
        [-0.034, 0.002],
        [-0.03, -0.012],
        [0.03, -0.012],
        [0.034, 0.002],
      ],
      -0.052,
      0.02,
      NIGHT,
    );
  },

  // Under a bent nail, with something written on it.
  paper(s) {
    const z = -0.012;
    s.rbox(-0.036, -0.098, z - 0.002, 0.034, -0.012, z + 0.002, CREAM, 0.001);
    panel(
      s,
      [0.016, -0.098, z - 0.004],
      [0.034, -0.098, z - 0.004],
      [0.034, -0.08, z - 0.012],
      [0.02, -0.084, z - 0.012],
      STRAW,
    );
    for (const [k, w] of [0.05, 0.046, 0.03, 0.022].entries())
      s.rbox(
        -0.026,
        -0.036 - k * 0.014,
        z - 0.004,
        -0.026 + w,
        -0.032 - k * 0.014,
        z - 0.0015,
        0x5b4a66,
        0.0005,
      );
    beam(s, [0, -0.02, 0.004], [0, -0.016, -0.026], 0.0035, IRON);
    beam(s, [0, -0.016, -0.026], [0.006, -0.004, -0.03], 0.0035, IRON);
  },

  // Ends up, so the luck stays in it.
  horseshoe(s) {
    const cy = -0.05;
    const from = Math.PI * 0.72;
    const to = Math.PI * 2.28;
    const outer = arc(0, cy, 0.056, from, to, 14);
    const inner = arc(0, cy, 0.034, from, to, 14);
    const z = -0.02;
    const t = 0.007;
    for (let i = 0; i < 14; i++) {
      const [a, b, c, d] = [outer[i]!, outer[i + 1]!, inner[i + 1]!, inner[i]!];
      s.quad(
        [a[0], a[1], z - t],
        [b[0], b[1], z - t],
        [c[0], c[1], z - t],
        [d[0], d[1], z - t],
        IRON_LIT,
        [0, 0, -1],
      );
      s.quad(
        [a[0], a[1], z + t],
        [b[0], b[1], z + t],
        [c[0], c[1], z + t],
        [d[0], d[1], z + t],
        IRON,
        [0, 0, 1],
      );
      s.quad([a[0], a[1], z - t], [b[0], b[1], z - t], [b[0], b[1], z + t], [a[0], a[1], z + t], IRON, [
        a[0],
        a[1] - cy,
        0,
      ]);
      s.quad([d[0], d[1], z - t], [c[0], c[1], z - t], [c[0], c[1], z + t], [d[0], d[1], z + t], IRON, [
        -d[0],
        cy - d[1],
        0,
      ]);
    }
    for (const a of [outer[0]!, outer[14]!])
      s.rbox(a[0] - 0.012, a[1] - 0.008, z - t, a[0] + 0.012, a[1] + 0.006, z + t, IRON, 0.003);
    for (const i of [2, 4, 10, 12]) {
      const [x, y] = [(outer[i]![0] + inner[i]![0]) / 2, (outer[i]![1] + inner[i]![1]) / 2];
      s.rbox(x - 0.003, y - 0.003, z - t - 0.002, x + 0.003, y + 0.003, z - t, 0x35293f, 0.001);
    }
    beam(s, [0, cy - 0.045, z + 0.02], [0, cy - 0.045, z - 0.012], 0.005, BRASS);
  },

  // The end of a rope with a very good knot in it.
  rope(s) {
    s.surface(SURFACE.thatch);
    beam(s, [0.004, 0.008, 0.016], [0, 0.008, -0.014], 0.008, STRAW);
    beam(s, [0, 0.008, -0.014], [-0.004, -0.05, -0.02], 0.008, STRAW);
    s.rbox(-0.026, -0.078, -0.034, 0.016, -0.05, -0.006, 0xe0b95c, 0.01);
    beam(s, [-0.026, -0.052, -0.03], [0.018, -0.076, -0.034], 0.008, STRAW);
    beam(s, [-0.004, -0.076, -0.02], [0.004, -0.116, -0.02], 0.008, STRAW);
    s.surface(SURFACE.plain);
    s.rbox(-0.007, -0.112, -0.03, 0.013, -0.102, -0.01, RED, 0.002);
    for (const x of [-0.006, 0.004, 0.014])
      beam(s, [x * 0.7, -0.116, -0.02], [x, -0.136, -0.02], 0.003, 0xe0b95c);
  },

  // On its string, still a little wine at the end of it.
  cork(s) {
    loop(s, 0.034, CREAM);
    s.cylinder(0, -0.018, 0.019, 0.022, -0.086, -0.036, CORK, 9);
    s.cylinder(0, -0.018, 0.017, 0.0195, -0.094, -0.085, WINE, 9);
    s.cylinder(0, -0.018, 0.022, 0.02, -0.036, -0.032, STRAW, 9);
    for (const [x, y] of [
      [-0.008, -0.05],
      [0.007, -0.062],
      [-0.004, -0.074],
    ] as const)
      s.rbox(x - 0.004, y - 0.002, -0.041, x + 0.004, y + 0.002, -0.037, BARK, 0.001);
  },

  spoon(s) {
    loop(s, 0.01);
    beam(s, [0, -0.012, -0.018], [0.003, -0.076, -0.018], 0.0048, IRON_LIT);
    s.rbox(-0.008, -0.02, -0.022, 0.008, -0.008, -0.014, IRON_LIT, 0.003);
    const bowl = arc(0.004, -0.098, 0.022, 0, Math.PI * 2, 10)
      .slice(0, 10)
      .map(([x, y]): [number, number] => [x, (y + 0.098) * 1.25 - 0.098]);
    cutout(s, bowl, -0.018, 0.005, IRON_LIT);
    const hollow = bowl.map(([x, y]): [number, number] => [
      (x - 0.004) * 0.68 + 0.004,
      (y + 0.098) * 0.68 - 0.098,
    ]);
    for (const z of [-0.0245, -0.0115]) cutout(s, hollow, z, 0.001, IRON);
  },

  // Folded, five points, and hung where it can turn.
  star(s) {
    loop(s, 0.02);
    const c: [number, number] = [0, -0.066];
    const [R, r] = [0.052, 0.021];
    const z = -0.018;
    for (let k = 0; k < 10; k++) {
      const a0 = Math.PI / 2 + (k * Math.PI) / 5;
      const a1 = a0 + Math.PI / 5;
      const [r0, r1] = k % 2 === 0 ? [R, r] : [r, R];
      const p: V3 = [c[0] + r0 * Math.cos(a0), c[1] + r0 * Math.sin(a0), z];
      const q: V3 = [c[0] + r1 * Math.cos(a1), c[1] + r1 * Math.sin(a1), z];
      const hex = k % 2 === 0 ? BRASS : STRAW;
      s.tri([c[0], c[1], z - 0.014], p, q, hex, [0, 0, -1]);
      s.tri([c[0], c[1], z + 0.014], p, q, hex, [0, 0, 1]);
    }
  },

  // In a crack of the rail, leaning with the wind.
  feather(s) {
    const spine = (t: number): V3 => [0.012 + 0.05 * t * t, -0.01 + 0.13 * t, 0];
    beam(s, [0.006, -0.016, 0], spine(0.3), 0.0032, CREAM);
    const W = [0.004, 0.02, 0.026, 0.024, 0.016, 0.002];
    for (let i = 0; i < 5; i++) {
      const [a, b] = [spine(0.24 + i * 0.152), spine(0.24 + (i + 1) * 0.152)];
      const [wa, wb] = [W[i]!, W[i + 1]!];
      panel(
        s,
        [a[0] - wa, a[1], 0.004],
        [a[0], a[1], 0],
        [b[0], b[1], 0],
        [b[0] - wb, b[1], 0.004],
        i % 2 === 0 ? SKY : 0xb9dff0,
      );
      panel(
        s,
        [a[0], a[1], 0],
        [a[0] + wa * 0.8, a[1], -0.004],
        [b[0] + wb * 0.8, b[1], -0.004],
        [b[0], b[1], 0],
        i % 2 === 0 ? RIVER : 0x3a7ea6,
      );
    }
  },

  // How high the water came: a slate with the line on it.
  chalk(s) {
    loop(s, 0.012);
    const z = -0.018;
    s.rbox(-0.056, -0.09, z - 0.005, 0.056, -0.012, z + 0.005, NIGHT, 0.003);
    for (const f of [-1, 1]) {
      const at = z + f * 0.0062;
      const wave: [number, number][] = [-0.044, -0.022, 0, 0.022, 0.044].map((x, i) => [
        x,
        i % 2 === 0 ? -0.05 : -0.038,
      ]);
      for (let i = 0; i < 4; i++) beam(s, [...wave[i]!, at], [...wave[i + 1]!, at], 0.003, palette.white);
      for (let k = 0; k < 3; k++)
        beam(s, [-0.04 + k * 0.01, -0.076, at], [-0.04 + k * 0.01, -0.064, at], 0.0018, palette.white);
    }
    s.rbox(0.018, -0.096, z - 0.016, 0.044, -0.088, z - 0.006, palette.white, 0.002);
  },
};

/** Every shape there is, in the order the gallery stands them in. */
export const KEEPSAKE_SHAPES = Object.keys(SHAPES) as readonly KeepsakeShape[];

export const keepsakeKitId = (shape: KeepsakeShape): string => `keepsake-${shape}`;

/** As a kit each stands on y 0 like any other, with its hook this far above: whoever hangs it lowers it by that. */
export const HOOK = 0.15;

const kit = (shape: KeepsakeShape): Kit => ({
  id: keepsakeKitId(shape),
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder('high');
    SHAPES[shape](s, seeded(opts?.seed ?? 701));
    // No shade baked by height: what hangs below its own origin is not in the ground's shadow.
    return s.build(false).translate(0, HOOK, 0);
  },
});

/** What a keepsake hangs from where there is no rail: a forked stick, its crook this far above the ground... */
export const STAKE = 0.19;
/** ...when it is driven in by this much. As a kit it stands on y 0 too, not driven in yet. */
export const STAKE_SUNK = 0.03;

export const keepsakeStake: Kit = {
  id: 'keepsake-stake',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 709);
    const s = new ShapeBuilder('high');
    s.surface(SURFACE.woodGrain);
    const wood = vary(palette.wood, rnd, 0.4);
    beam(s, [0.003, 0, 0.012], [-0.002, 0.18, 0.012], 0.0085, wood);
    beam(s, [-0.002, 0.18, 0.012], [-0.05, 0.245, 0.012], 0.007, wood);
    beam(s, [-0.002, 0.18, 0.012], [0.05, 0.24, 0.012], 0.007, wood);
    beam(s, [-0.052, 0.214, 0.004], [0.052, 0.214, 0.004], 0.006, vary(wood, rnd, 0.3));
    return s.build();
  },
};

export const keepsakeBraid = kit('braid');
export const keepsakeCap = kit('cap');
export const keepsakeChalk = kit('chalk');
export const keepsakeCork = kit('cork');
export const keepsakeFeather = kit('feather');
export const keepsakeFlower = kit('flower');
export const keepsakeHorseshoe = kit('horseshoe');
export const keepsakeInitials = kit('initials');
export const keepsakePaper = kit('paper');
export const keepsakePebble = kit('pebble');
export const keepsakeRibbon = kit('ribbon');
export const keepsakeRope = kit('rope');
export const keepsakeSpoon = kit('spoon');
export const keepsakeStar = kit('star');

/** Somewhere on a piece a keepsake can hang, in the piece's own space. */
export interface Perch {
  x: number;
  y: number;
  z: number;
  /** It needs a stake: `y` is the ground's. */
  stake: boolean;
}

/** How near the top of a piece still counts as its rail, how long a rail has to be, and how high it may be. */
const RAIL = { depth: 0.035, length: 0.22, high: 0.5 } as const;
/**
 * Along the rail, from the ends in, clear of the posts: the first two are what one sees of a bench from down
 * the street with somebody on it.
 */
const ALONG = [0.16, 0.84, 0.5, 0.33, 0.67] as const;
/** A rail this long has room for five; on a shorter one three hang, and the rest stand at its ends. */
const LONG_RAIL = 0.6;

/** Half the ground a tree or a drift of flowers takes: nothing in it is made, so there is no shape to measure. */
const STEM = 0.12;

/** Five places to hang things on a piece: along its top rail, or on stakes at its ends or round its front. */
export function perchesOn(geo: BufferGeometry): Perch[] {
  const p = geo.getAttribute('position');
  let top = -Infinity;
  const box = [Infinity, -Infinity, Infinity, -Infinity] as [number, number, number, number];
  for (let i = 0; i < p.count; i++) {
    top = Math.max(top, p.getY(i));
    box[0] = Math.min(box[0], p.getX(i));
    box[1] = Math.max(box[1], p.getX(i));
    box[2] = Math.min(box[2], p.getZ(i));
    box[3] = Math.max(box[3], p.getZ(i));
  }
  if (p.count === 0) box.splice(0, 4, -STEM, STEM, -STEM, STEM);
  let [x0, x1, z0] = [Infinity, -Infinity, Infinity];
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < top - RAIL.depth) continue;
    x0 = Math.min(x0, p.getX(i));
    x1 = Math.max(x1, p.getX(i));
    z0 = Math.min(z0, p.getZ(i));
  }
  // A rail has square ends; the top of a round thing only looks like one from its extents.
  const at = (x: number) => {
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) >= top - RAIL.depth && Math.abs(p.getX(i) - x) < 0.03 && Math.abs(p.getZ(i) - z0) < 0.05)
        return true;
    return false;
  };
  if (top <= RAIL.high && x1 - x0 >= RAIL.length && at(x0) && at(x1)) {
    const along = ALONG.map((t) => ({ x: x0 + (x1 - x0) * t, y: top, z: z0, stake: false }));
    if (x1 - x0 >= LONG_RAIL) return along;
    const ends = [box[0] - 0.06, box[1] + 0.06].map((x) => ({ x, y: 0, z: z0, stake: true }));
    return [...along.slice(0, 3), ...ends];
  }
  const [cx, front] = [(box[0] + box[1]) / 2, box[2] - 0.05];
  const half = (box[1] - box[0]) / 2 + 0.05;
  return [
    { x: cx - half, y: 0, z: front, stake: true },
    { x: cx + half, y: 0, z: front, stake: true },
    { x: cx - half - 0.02, y: 0, z: front + 0.17, stake: true },
    { x: cx + half + 0.02, y: 0, z: front + 0.17, stake: true },
    { x: cx, y: 0, z: front - 0.06, stake: true },
  ];
}
