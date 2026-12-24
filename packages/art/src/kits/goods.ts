// Goods on screen: bundles that porters carry, and stock piles for yards, building sites and stall
// counters. Bundles are figure-space pieces for the resident material (held in front of the chest);
// piles go into building geometry through the plain ShapeBuilder.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { churn, roundLog, sheaf } from './cargo';
import { along, bar, block, globe, lathe, off, rod, tone } from './handwork';
import { handBarrow } from './homes';
import { basket as withyBasket, loaf } from './laid';
import { hungFish } from './props';
import { cask, crate, heap, sack as standingSack, type InCrate, type Lay, type Load } from './stores';
import { RigBuilder, type Channel } from '../rig';
import { cylX, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import type { Kit } from './types';

export const GOOD_COLORS = {
  bark: 0x6b4a30,
  logEnd: 0xd9b98a,
  plank: 0xd8ae78,
  plankDark: 0xb98d5a,
  stone: 0xb9b1a3,
  wheat: 0xe0bd5c,
  wheatDark: 0xc49a3c,
  sack: 0xece4d2,
  sackTie: 0x9a7a52,
  bread: 0xc98a45,
  breadTop: 0xe0a95e,
  wicker: 0xa8794a,
  cabbage: 0x7fae4e,
  carrot: 0xe2803a,
  beet: 0x9c3a4f,
  fish: 0x9fb4bd,
  fishBelly: 0xe6ecee,
  rope: 0xbfa27a,
  crate: 0xa77b4f,
  // I2 goods.
  clay: 0xc27a4a,
  clayDark: 0xa25f38,
  brick: 0xb5654b,
  brickDark: 0x9a4f3a,
  wool: 0xf1ebdc,
  woolShade: 0xd9cfba,
  yarnA: 0xc75b52,
  yarnB: 0x5f8fb0,
  yarnC: 0xd6a73e,
  cloth: 0x7f9bb5,
  clothB: 0xc98a7e,
  milk: 0xf7f4ec,
  pail: 0xb9bdc0,
  cheese: 0xf0c75a,
  cheeseRind: 0xd9a53c,
  apple: 0xc7432f,
  appleGreen: 0x9cbf4a,
  cider: 0xb68c64,
  jug: 0xb98a5a,
  herb: 0x6f9a4a,
  lavender: 0x9f86c8,
  chamomile: 0xf3ecc8,
  iron: 0x5c6168,
  handle: 0xb68c64,
  // R1E goods.
  candle: 0xf3ecdc,
  candleWick: 0x4a3a2c,
  honey: 0xe0a02c,
  honeyDark: 0xc07f1e,
  chair: 0xa67445,
} as const;

const C = GOOD_COLORS;
const ch = (hex: number): Channel => ({ hex });

/** Ids of goods with their own bundle; anything else is carried as a little crate. */
export const BUNDLE_GOODS = [
  'apples',
  'bread',
  'bricks',
  'cheese',
  'cider',
  'clay',
  'cloth',
  'firewood',
  'fish',
  'flour',
  'herbs',
  'logs',
  'milk',
  'planks',
  'stone',
  'tools',
  'vegetables',
  'wheat',
  'wool',
  'yarn',
] as const;

function logBundle(b: RigBuilder): void {
  for (const [y, z] of [
    [0.02, -0.018],
    [0.02, 0.018],
    [0.05, 0],
  ] as const) {
    b.tube(
      [
        [-0.07, y, z],
        [0.07, y, z],
      ],
      [0.019, 0.019],
      6,
      ch(C.bark),
    );
    for (const x of [-0.07, 0.07]) b.ellipsoid([x, y, z], [0.002, 0.017, 0.017], 6, 1, () => ch(C.logEnd));
  }
  b.ellipsoid([0, 0.036, 0], [0.006, 0.036, 0.04], 6, 2, () => ch(C.rope));
}

function plankBundle(b: RigBuilder): void {
  for (let i = 0; i < 3; i++) {
    const y = i * 0.016;
    const dx = (i % 2) * 0.012 - 0.006;
    b.box(-0.08 + dx, y, -0.03, 0.08 + dx, y + 0.014, 0.03, ch(i % 2 ? C.plankDark : C.plank));
  }
}

function stoneBundle(b: RigBuilder): void {
  b.box(-0.045, 0, -0.035, 0.045, 0.055, 0.035, ch(C.stone));
  b.box(-0.04, 0.055, -0.03, 0.01, 0.07, 0.03, ch(0xa9a193));
}

function wheatBundle(b: RigBuilder): void {
  b.tube(
    [
      [-0.07, 0.036, 0],
      [0.02, 0.036, 0],
    ],
    [0.022, 0.026],
    6,
    ch(C.wheatDark),
  );
  b.ellipsoid([0.05, 0.036, 0], [0.04, 0.034, 0.034], 6, 3, () => ch(C.wheat));
  b.ellipsoid([-0.02, 0.036, 0], [0.006, 0.03, 0.03], 6, 1, () => ch(C.rope));
}

function sack(b: RigBuilder, x: number, y: number, z: number, k = 1): void {
  b.ellipsoid([x, y + 0.04 * k, z], [0.045 * k, 0.04 * k, 0.035 * k], 6, 3, () => ch(C.sack));
  b.ellipsoid([x, y + 0.087 * k, z], [0.014 * k, 0.012 * k, 0.012 * k], 4, 2, () => ch(C.sackTie));
}

function basket(b: RigBuilder, fill: (b: RigBuilder) => void): void {
  b.ellipsoid([0, 0.03, 0], [0.06, 0.03, 0.045], 8, 2, () => ch(C.wicker), Math.PI / 8, Math.PI / 2, Math.PI);
  b.tube(
    [
      [0, 0.03, 0],
      [0, 0.04, 0],
    ],
    [0.062, 0.062],
    8,
    ch(0x8c6238),
  );
  fill(b);
}

function breadBundle(b: RigBuilder): void {
  basket(b, (bb) => {
    bb.ellipsoid([-0.02, 0.045, 0], [0.03, 0.018, 0.022], 6, 2, () => ch(C.bread));
    bb.ellipsoid([0.022, 0.048, 0.006], [0.026, 0.02, 0.02], 6, 2, () => ch(C.breadTop));
  });
}

function vegBundle(b: RigBuilder): void {
  basket(b, (bb) => {
    bb.ellipsoid([-0.02, 0.048, 0], [0.024, 0.022, 0.024], 6, 2, () => ch(C.cabbage));
    bb.ellipsoid([0.02, 0.046, 0.01], [0.016, 0.016, 0.016], 5, 2, () => ch(C.beet));
    bb.tube(
      [
        [0.01, 0.05, -0.02],
        [0.05, 0.06, -0.02],
      ],
      [0.008, 0],
      4,
      ch(C.carrot),
    );
  });
}

function fishBundle(b: RigBuilder): void {
  b.tube(
    [
      [-0.06, 0.09, 0],
      [0.06, 0.09, 0],
    ],
    [0.004, 0.004],
    3,
    ch(C.bark),
  );
  for (const x of [-0.03, 0.0, 0.03]) {
    b.ellipsoid([x, 0.045, 0], [0.012, 0.03, 0.008], 5, 3, (_nx, ny) => ch(ny < -0.3 ? C.fishBelly : C.fish));
    b.tri([x, 0.015, 0], [x - 0.012, 0.0, 0], [x + 0.012, 0.0, 0], ch(C.fish), [0, 0, 1]);
    b.tri([x, 0.015, 0], [x - 0.012, 0.0, 0], [x + 0.012, 0.0, 0], ch(C.fish), [0, 0, -1]);
  }
}

// --- I2 bundles ---------------------------------------------------------------------------

function clayBundle(b: RigBuilder): void {
  // A wet block of clay wrapped in a damp cloth, slumping a little.
  b.ellipsoid([0, 0.032, 0], [0.05, 0.032, 0.038], 7, 3, (_x, ny) => ch(ny > 0.5 ? C.clay : C.clayDark));
  b.box(-0.052, 0.018, -0.006, 0.052, 0.03, 0.006, ch(C.sack));
}

function brickBundle(b: RigBuilder): void {
  // A brick hod: three bricks on a little wooden tray.
  b.box(-0.06, 0, -0.03, 0.06, 0.008, 0.03, ch(C.plankDark));
  for (let i = 0; i < 3; i++) {
    const y = 0.008 + i * 0.022;
    const dx = (i % 2) * 0.01 - 0.005;
    b.box(-0.05 + dx, y, -0.024, 0.05 + dx, y + 0.02, 0.024, ch(i % 2 ? C.brickDark : C.brick));
  }
}

function woolBundle(b: RigBuilder): void {
  // A rolled fleece, fluffy and lumpy, tied with twine.
  for (const [x, y, k] of [
    [-0.03, 0.04, 1],
    [0.03, 0.042, 0.95],
    [0, 0.07, 0.8],
  ] as const)
    b.ellipsoid([x, y, 0], [0.04 * k, 0.036 * k, 0.04 * k], 6, 3, (_x, ny) =>
      ch(ny > 0 ? C.wool : C.woolShade),
    );
  b.ellipsoid([0, 0.045, 0], [0.006, 0.04, 0.044], 6, 1, () => ch(C.sackTie));
}

function yarnBundle(b: RigBuilder): void {
  basket(b, (bb) => {
    bb.ellipsoid([-0.024, 0.05, 0], [0.022, 0.022, 0.022], 6, 3, () => ch(C.yarnA));
    bb.ellipsoid([0.02, 0.05, 0.01], [0.02, 0.02, 0.02], 6, 3, () => ch(C.yarnB));
    bb.ellipsoid([0.006, 0.058, -0.02], [0.017, 0.017, 0.017], 6, 3, () => ch(C.yarnC));
  });
}

function clothBundle(b: RigBuilder): void {
  // A bolt of cloth on the shoulder: a long roll with a lighter folded edge.
  b.tube(
    [
      [-0.075, 0.03, 0],
      [0.075, 0.03, 0],
    ],
    [0.03, 0.03],
    8,
    ch(C.cloth),
  );
  for (const x of [-0.075, 0.075]) b.ellipsoid([x, 0.03, 0], [0.003, 0.028, 0.028], 8, 1, () => ch(C.clothB));
}

function milkBundle(b: RigBuilder): void {
  // A pail of milk with a bail handle.
  b.tube(
    [
      [0, 0, 0],
      [0, 0.07, 0],
    ],
    [0.034, 0.042],
    8,
    ch(C.pail),
  );
  b.ellipsoid([0, 0.066, 0], [0.038, 0.004, 0.038], 8, 1, () => ch(C.milk));
  b.tube(
    [
      [-0.04, 0.07, 0],
      [0, 0.105, 0],
      [0.04, 0.07, 0],
    ],
    [0.003, 0.003, 0.003],
    3,
    ch(0x6f7479),
  );
}

function cheeseBundle(b: RigBuilder): void {
  // Two cheese wheels stacked, one cut.
  b.tube(
    [
      [0, 0, 0],
      [0, 0.04, 0],
    ],
    [0.05, 0.05],
    10,
    ch(C.cheeseRind),
  );
  b.ellipsoid([0, 0.04, 0], [0.05, 0.004, 0.05], 10, 1, () => ch(C.cheese));
  b.tube(
    [
      [0.005, 0.044, 0],
      [0.005, 0.074, 0],
    ],
    [0.036, 0.036],
    8,
    ch(C.cheeseRind),
  );
  b.ellipsoid([0.005, 0.074, 0], [0.036, 0.003, 0.036], 8, 1, () => ch(C.cheese));
}

function appleBundle(b: RigBuilder): void {
  basket(b, (bb) => {
    for (const [x, z, c] of [
      [-0.028, -0.01, C.apple],
      [0.012, 0.012, C.apple],
      [0.03, -0.016, C.appleGreen],
      [-0.006, -0.022, C.apple],
      [0.0, 0.0, C.apple],
    ] as const) {
      bb.nub([x, 0.05 + (x === 0 ? 0.012 : 0), z], [0.016, 0.015, 0.016], ch(c));
    }
  });
}

function ciderBundle(b: RigBuilder): void {
  // A little cask on the shoulder, hoops and all.
  b.tube(
    [
      [-0.055, 0.04, 0],
      [0, 0.04, 0],
      [0.055, 0.04, 0],
    ],
    [0.03, 0.037, 0.03],
    8,
    ch(C.cider),
  );
  for (const x of [-0.035, 0.035])
    b.tube(
      [
        [x - 0.004, 0.04, 0],
        [x + 0.004, 0.04, 0],
      ],
      [0.036, 0.036],
      8,
      ch(0x55595e),
    );
}

function firewoodBundle(b: RigBuilder): void {
  // An armful of split wood: wedges with pale split faces.
  for (const [y, z, r] of [
    [0.018, -0.02, 0.018],
    [0.018, 0.018, 0.017],
    [0.045, 0, 0.018],
    [0.045, -0.034, 0.014],
  ] as const) {
    b.tube(
      [
        [-0.065, y, z],
        [0.065, y, z],
      ],
      [r, r],
      3,
      ch(C.bark),
    );
    for (const x of [-0.065, 0.065])
      b.ellipsoid([x, y, z], [0.002, r * 0.9, r * 0.9], 3, 1, () => ch(C.logEnd));
  }
}

function herbBundle(b: RigBuilder): void {
  // Bunches tied at the stems, heads of sage, lavender and chamomile.
  b.tube(
    [
      [-0.06, 0.03, 0],
      [0.0, 0.03, 0],
    ],
    [0.008, 0.012],
    4,
    ch(0x5c7f3a),
  );
  b.ellipsoid([0.03, 0.034, -0.012], [0.04, 0.022, 0.02], 6, 2, () => ch(C.herb));
  b.ellipsoid([0.035, 0.045, 0.012], [0.035, 0.014, 0.012], 5, 2, () => ch(C.lavender));
  b.ellipsoid([0.03, 0.02, 0.016], [0.022, 0.012, 0.012], 5, 2, () => ch(C.chamomile));
  b.ellipsoid([-0.024, 0.03, 0], [0.004, 0.012, 0.012], 4, 1, () => ch(C.rope));
}

function toolsBundle(b: RigBuilder): void {
  // A wooden tool tray with a hammer and a saw handle poking out.
  b.box(-0.06, 0, -0.03, 0.06, 0.035, 0.03, ch(C.crate));
  b.box(-0.004, 0.035, -0.003, 0.004, 0.08, 0.003, ch(C.plankDark));
  b.tube(
    [
      [-0.04, 0.045, -0.012],
      [0.03, 0.06, -0.012],
    ],
    [0.005, 0.005],
    4,
    ch(C.handle),
  );
  b.box(0.025, 0.05, -0.022, 0.045, 0.074, -0.002, ch(C.iron));
  b.box(-0.05, 0.035, 0.008, 0.02, 0.06, 0.012, ch(0xa8adb3));
}

/**
 * The zones-first goods (docs/spec/13-ledger.md, Goods) drawn with the shape of the good they
 * replaced: grain as sheaves of wheat, fruit as apples, timber as sawn planks, brick as bricks.
 */
export const GOOD_SHAPES: Readonly<Record<string, string>> = {
  brick: 'bricks',
  fruit: 'apples',
  grain: 'wheat',
  timber: 'planks',
};

function shapeOf(good: string): string {
  return GOOD_SHAPES[good] ?? good;
}

/**
 * A carried bundle for a good id, in figure space with its base at y 0, about 0.15 wide along x,
 * for the resident material. Unknown goods travel as a little crate.
 */
export function bundleGeometry(good: string): BufferGeometry {
  const b = new RigBuilder();
  switch (shapeOf(good)) {
    case 'logs':
      logBundle(b);
      break;
    case 'planks':
      plankBundle(b);
      break;
    case 'stone':
      stoneBundle(b);
      break;
    case 'wheat':
      wheatBundle(b);
      break;
    case 'flour':
      sack(b, 0, 0, 0, 1.1);
      break;
    case 'bread':
      breadBundle(b);
      break;
    case 'vegetables':
      vegBundle(b);
      break;
    case 'fish':
      fishBundle(b);
      break;
    case 'clay':
      clayBundle(b);
      break;
    case 'bricks':
      brickBundle(b);
      break;
    case 'wool':
      woolBundle(b);
      break;
    case 'yarn':
      yarnBundle(b);
      break;
    case 'cloth':
      clothBundle(b);
      break;
    case 'milk':
      milkBundle(b);
      break;
    case 'cheese':
      cheeseBundle(b);
      break;
    case 'apples':
      appleBundle(b);
      break;
    case 'cider':
      ciderBundle(b);
      break;
    case 'firewood':
      firewoodBundle(b);
      break;
    case 'herbs':
      herbBundle(b);
      break;
    case 'tools':
      toolsBundle(b);
      break;
    default:
      b.box(-0.045, 0, -0.035, 0.045, 0.06, 0.035, ch(C.crate));
  }
  return b.build(0.3);
}

// --- Stock piles in building geometry ------------------------------------------------------------

/**
 * Adds a stock pile of `good` at (x, z) (the pile's center on the ground at height y) to a kit.
 * `level` 1 to 4 grows the pile; 0 adds nothing. Footprint about 0.6 x 0.5, along x.
 */
export function pileOf(
  s: ShapeBuilder,
  good: string,
  level: number,
  x: number,
  y: number,
  z: number,
  rnd: () => number,
): void {
  if (level <= 0) return;
  // Far off, a pile is a block of its size and color.
  s.proxy((b) => pileNear(b, good, level, x, y, z, rnd));
}

function pileNear(
  s: ShapeBuilder,
  good: string,
  level: number,
  x: number,
  y: number,
  z: number,
  rnd: () => number,
): void {
  const lv = Math.min(4, Math.round(level));
  switch (shapeOf(good)) {
    case 'logs': {
      // A log stack between two stakes, rows shrinking toward the top, no two cut to a length.
      const rows = lv === 1 ? 1 : lv === 2 ? 2 : 3;
      const r = 0.055;
      s.surface(SURFACE.timber);
      for (let row = 0; row < rows; row++) {
        const n = (lv >= 4 ? 5 : 4) - row;
        for (let i = 0; i < n; i++) {
          const zz = z + (i - (n - 1) / 2) * r * 2;
          const yy = y + r + row * r * 1.75;
          const slip = (rnd() - 0.5) * 0.05;
          roundLog(
            s,
            [x - 0.28 + slip, yy, zz],
            [x + 0.28 + slip, yy, zz],
            r * (0.92 + rnd() * 0.1),
            vary(0x7d5a40, rnd, 1.4),
            7,
          );
        }
      }
      for (const px of [-0.2, 0.2])
        for (const k of [-1, 1]) {
          const w = ((lv >= 4 ? 5 : 4) / 2) * r * 2 + 0.014;
          rod(
            s,
            [
              [x + px, y, z + k * w],
              [x + px, y + 0.1 + rows * 0.06, z + k * w],
            ],
            0.0135,
            palette.timber,
            { sides: 5, caps: true, taper: 0.85 },
          );
        }
      s.surface(SURFACE.plain);
      break;
    }
    case 'planks': {
      // Stacked on two bearers with laths between, the way they dry.
      s.surface(SURFACE.woodGrain);
      for (const px of [-0.2, 0.2])
        bar(s, [x + px, y + 0.018, z - 0.19], [x + px, y + 0.018, z + 0.19], palette.darkWood, {
          w: 0.05,
          h: 0.036,
          soft: 0,
        });
      const rows = lv * 2 + 1;
      for (let row = 0; row < rows; row++) {
        const yy = y + 0.048 + row * 0.03;
        for (let i = 0; i < 3; i++) {
          if (row === rows - 1 && i === 2 && lv < 4) continue;
          const own = vary((row + i) % 2 ? C.plankDark : C.plank, rnd, 1.1);
          const slip = (rnd() - 0.5) * 0.035;
          const zz = z + (i - 1) * 0.108;
          bar(s, [x - 0.3 + slip, yy, zz], [x + 0.3 + slip, yy, zz], own, {
            w: 0.103,
            h: 0.022,
            wear: 0.28,
            soft: 0.2,
            end: mixHex(own, 0xf2d3a0, 0.45),
            noBase: true,
          });
        }
        if (row < rows - 1)
          for (const px of [-0.2, 0.2])
            s.box(
              x + px - 0.01,
              yy + 0.011,
              z - 0.158,
              x + px + 0.01,
              yy + 0.019,
              z + 0.158,
              palette.darkWood,
              'tb',
            );
      }
      s.surface(SURFACE.plain);
      break;
    }
    case 'stone': {
      // Dressed blocks as the mason left them, none square to the next.
      const blocks: [number, number, number][] = [
        [-0.14, 0, -0.08],
        [0.14, 0, -0.08],
        [0, 0, 0.12],
        [-0.17, 0, 0.12],
        [0.18, 0, 0.12],
        [-0.07, 1, -0.02],
        [0.1, 1, 0.03],
        [0, 2, 0],
      ];
      const count = [0, 2, 4, 6, 8][lv]!;
      for (let i = 0; i < count; i++) {
        const [bx, by, bz] = blocks[i]!;
        block(
          s,
          [x + bx, y + (by + 0.5) * 0.1, z + bz],
          [0.094 + rnd() * 0.02, 0.0495, 0.076 + rnd() * 0.014],
          vary(0xc2b8a6, rnd, 1.5),
          rnd,
          { soft: 0.013, rough: 0.005, turn: (rnd() - 0.5) * 0.22, wear: 0.2 },
        );
      }
      break;
    }
    case 'wheat': {
      // Stooks: sheaves leaning together.
      for (let i = 0; i < lv; i++)
        sheaf(
          s,
          x + (i - (lv - 1) / 2) * 0.15,
          y,
          z + (i % 2 ? 0.05 : -0.04),
          0.29 + rnd() * 0.03,
          vary(C.wheat, rnd, 0.7),
          rnd,
        );
      break;
    }
    case 'flour': {
      const spots: [number, number, number][] = [
        [-0.13, 0, -0.06],
        [0.13, 0, -0.06],
        [0, 0, 0.1],
        [-0.14, 0, 0.1],
        [0.14, 0, 0.1],
        [0, 1, 0],
        [-0.12, 1, 0.05],
      ];
      const count = [0, 2, 3, 5, 7][lv]!;
      for (let i = 0; i < count; i++) {
        const [sx, sy, sz] = spots[i]!;
        standingSack(s, x + sx, y + sy * 0.112, z + sz, 0.064, 0.15, vary(C.sack, rnd, 1), rnd);
      }
      break;
    }
    case 'bread':
    case 'vegetables':
    case 'fish': {
      const count = Math.min(4, lv);
      const spots: [number, number, number][] = [
        [-0.13, 0, -0.07],
        [0.13, 0, -0.07],
        [0, 0, 0.11],
        [0, 1, -0.02],
      ];
      for (let i = 0; i < count; i++) {
        const [cx, cy, cz] = spots[i]!;
        crateOf(s, good, x + cx, y + cy * 0.13, z + cz, rnd);
      }
      break;
    }
    default:
      if (villagePile(s, good, lv, x, y, z, rnd)) break;
      for (let i = 0; i < lv; i++) crateOf(s, '', x + (i - (lv - 1) / 2) * 0.2, y, z, rnd);
  }
}

/** Spots for up to eight small items in a pile about 0.6 x 0.45: a bottom row, then on top. */
const SPOTS: [number, number, number][] = [
  [-0.17, 0, -0.08],
  [0.0, 0, -0.08],
  [0.17, 0, -0.08],
  [-0.09, 0, 0.1],
  [0.09, 0, 0.1],
  [-0.08, 1, -0.02],
  [0.08, 1, 0.0],
  [0.0, 2, -0.01],
];

/** A cheese wheel (or a cut one) lying flat. */
export function cheeseWheel(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  rnd: () => number,
): void {
  s.cylinder(x, z, r, r, y, y + r * 0.75, vary(C.cheeseRind, rnd, 0.6), 10);
  s.cylinder(x, z, r * 0.94, r * 0.94, y + r * 0.75, y + r * 0.78, vary(C.cheese, rnd, 0.4), 10);
}

/** A wound skein of yarn, hanging or lying, about 0.1 long. */
export function skein(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  hex: number,
  rnd: () => number,
): void {
  s.blob(x, y, z, 0.045, 0.03, 0.03, vary(hex, rnd, 0.5), 1);
  s.blob(x, y, z, 0.012, 0.032, 0.032, vary(hex, rnd, 1.6), 0);
}

const YARNS = [C.yarnA, C.yarnB, C.yarnC, C.wool, 0x8fa37a];
const CLOTHS = [C.cloth, C.clothB, 0x8fa37a, 0xd6c49a, 0x9f8fc4];

/** Goods: piles for clay, bricks, wool, yarn, cloth, milk, cheese, apples, cider, firewood, herbs, tools. */
function villagePile(
  s: ShapeBuilder,
  good: string,
  lv: number,
  x: number,
  y: number,
  z: number,
  rnd: () => number,
): boolean {
  const count = [0, 2, 4, 6, 8][lv]!;
  switch (shapeOf(good)) {
    case 'clay': {
      // A heap of dug clay with a few cut blocks drying beside it.
      s.blob(
        x - 0.06,
        y,
        z,
        0.2 + lv * 0.03,
        0.06 + lv * 0.03,
        0.17,
        vary(C.clay, rnd, 0.6),
        1,
        rnd,
        0.12,
        C.clay,
      );
      for (let i = 0; i < Math.min(4, lv); i++)
        s.rbox(
          x + 0.14,
          y + i * 0.05,
          z - 0.14 + (i % 2) * 0.12,
          x + 0.26,
          y + 0.05 + i * 0.05,
          z - 0.04 + (i % 2) * 0.12,
          vary(C.clayDark, rnd, 0.6),
          0.008,
        );
      return true;
    }
    case 'bricks': {
      // Hacks of bricks on a pallet, stacked crosswise.
      s.box(x - 0.26, y, z - 0.18, x + 0.26, y + 0.04, z + 0.18, palette.darkWood);
      const layers = lv * 2;
      for (let l = 0; l < layers; l++) {
        const yy = y + 0.04 + l * 0.034;
        const along = l % 2 === 0;
        for (let i = 0; i < 4; i++) {
          const o = -0.18 + i * 0.12;
          const hex = vary(i % 2 ? C.brick : C.brickDark, rnd, 0.8);
          if (along) s.box(x - 0.22, yy, z + o - 0.05, x + 0.22, yy + 0.03, z + o + 0.05, hex);
          else s.box(x + o - 0.05, yy, z - 0.15, x + o + 0.05, yy + 0.03, z + 0.15, hex);
        }
      }
      return true;
    }
    case 'wool': {
      // Woolsacks: tall, soft and tied at the top.
      for (let i = 0; i < count; i++) {
        const [sx, sy, sz] = SPOTS[i]!;
        s.blob(
          x + sx,
          y + sy * 0.13 + 0.07,
          z + sz,
          0.085,
          0.08,
          0.08,
          vary(i % 3 ? C.wool : C.woolShade, rnd, 0.4),
          1,
          rnd,
          0.08,
        );
      }
      return true;
    }
    case 'yarn': {
      for (let i = 0; i < count; i++) {
        const [sx, sy, sz] = SPOTS[i]!;
        skein(s, x + sx, y + 0.03 + sy * 0.06, z + sz, YARNS[i % YARNS.length]!, rnd);
      }
      return true;
    }
    case 'cloth': {
      // Bolts of cloth on a low trestle, each its own color.
      s.box(x - 0.26, y, z - 0.16, x + 0.26, y + 0.1, z + 0.16, vary(palette.wood, rnd, 0.5));
      for (let i = 0; i < Math.min(6, lv + 2); i++) {
        const row = Math.floor(i / 3);
        const zz = z - 0.1 + (i % 3) * 0.1;
        cylX(
          s,
          x - 0.22,
          x + 0.22,
          y + 0.14 + row * 0.08,
          zz,
          0.042,
          vary(CLOTHS[i % CLOTHS.length]!, rnd, 0.4),
          8,
        );
      }
      return true;
    }
    case 'milk': {
      for (let i = 0; i < Math.min(6, count); i++) {
        const [sx, , sz] = SPOTS[i]!;
        churn(s, x + sx, y, z + sz, vary(0xbcc1c4, rnd, 0.8), 0.76);
      }
      return true;
    }
    case 'cheese': {
      // A cheese board on trestles with wheels stacked in towers.
      s.box(x - 0.26, y + 0.08, z - 0.14, x + 0.26, y + 0.1, z + 0.14, vary(palette.wood, rnd, 0.5));
      for (const dx of [-0.22, 0.22])
        s.box(x + dx - 0.02, y, z - 0.12, x + dx + 0.02, y + 0.08, z + 0.12, palette.timber);
      for (let i = 0; i < count; i++) {
        const col = i % 4;
        const h = Math.floor(i / 4);
        cheeseWheel(s, x - 0.18 + col * 0.12, y + 0.1 + h * 0.06, z + (col % 2) * 0.05 - 0.02, 0.06, rnd);
      }
      return true;
    }
    case 'apples': {
      for (let i = 0; i < Math.min(5, count); i++) {
        const [cx, cy, cz] = SPOTS[i]!;
        crateOf(s, 'apples', x + cx * 0.75, y + cy * 0.13, z + cz, rnd);
      }
      return true;
    }
    case 'cider': {
      // Casks on a rack, lying down, bungs up.
      s.surface(SURFACE.timber);
      for (const dz of [-0.1, 0.1])
        bar(s, [x - 0.27, y + 0.016, z + dz], [x + 0.27, y + 0.016, z + dz], palette.darkWood, {
          w: 0.05,
          h: 0.032,
          wear: 0.3,
        });
      s.surface(SURFACE.plain);
      const n = Math.min(6, lv + 2);
      for (let i = 0; i < n; i++) {
        const row = i < 3 ? 0 : 1;
        if (row === 1 && i % 3 === 2) continue;
        const xx = x - 0.17 + (i % 3) * 0.17 + row * 0.085;
        cask(s, [xx, y + 0.108 + row * 0.148, z - 0.13], 0.082, 0.26, vary(C.cider, rnd, 0.8), rnd, {
          axis: [0, 0, 1],
          staves: 9,
          hoops: 2,
          bung: row === 1,
        });
      }
      return true;
    }
    case 'furniture': {
      // A small table with chairs pulled up to it, more chairs as the pile grows.
      const wood = vary(0xb98a5a, rnd, 0.4);
      s.box(x + 0.02, 0.2 + y, z - 0.09, x + 0.26, 0.225 + y, z + 0.09, wood);
      for (const [dx, dz] of [
        [0.04, -0.07],
        [0.24, -0.07],
        [0.04, 0.07],
        [0.24, 0.07],
      ] as const)
        s.box(x + dx - 0.012, y, z + dz - 0.012, x + dx + 0.012, y + 0.2, z + dz + 0.012, wood);
      const spots: [number, number][] = [
        [-0.12, 0.0],
        [-0.04, 0.17],
        [0.15, 0.2],
        [-0.04, -0.17],
      ];
      for (let i = 0; i < Math.min(4, lv + 1); i++) {
        const [cx, cz] = spots[i]!;
        const w = vary(C.chair, rnd, 0.5);
        const bx = x + cx;
        const bz = z + cz;
        s.box(bx - 0.06, y + 0.1, bz - 0.06, bx + 0.06, y + 0.115, bz + 0.06, w);
        for (const [dx, dz] of [
          [-0.05, -0.05],
          [0.04, -0.05],
          [-0.05, 0.04],
          [0.04, 0.04],
        ] as const)
          s.box(bx + dx, y, bz + dz, bx + dx + 0.012, y + 0.1, bz + dz + 0.012, w);
        s.box(bx - 0.06, y + 0.115, bz - 0.06, bx + 0.06, y + 0.24, bz - 0.048, w);
      }
      return true;
    }
    case 'candles': {
      // Bundles of cream candles standing in a board rack, tied with string.
      s.box(x - 0.27, y, z - 0.12, x + 0.27, y + 0.025, z + 0.12, vary(palette.wood, rnd, 0.5));
      for (let i = 0; i < Math.min(6, count); i++) {
        const [bx, , bz] = SPOTS[i]!;
        const bb = i < 3 ? bz * 0.6 : 0.05;
        const cx = x + bx * 1.2;
        for (const [dx, dz] of [
          [-0.018, -0.012],
          [0.018, -0.012],
          [0, 0.02],
        ] as const)
          s.cylinder(cx + dx, z + bb + dz, 0.014, 0.012, y + 0.025, y + 0.17, vary(C.candle, rnd, 0.3), 5);
        s.cylinder(cx, z + bb, 0.036, 0.036, y + 0.07, y + 0.085, C.sackTie, 5);
      }
      return true;
    }
    case 'honey': {
      // Honey pots with cloth lids, golden and a shade darker.
      for (let i = 0; i < Math.min(8, count); i++) {
        const [px, py, pz] = SPOTS[i]!;
        const yy = y + py * 0.09;
        const col = vary(i % 2 ? C.honey : C.honeyDark, rnd, 0.5);
        s.cylinder(x + px, z + pz, 0.05, 0.055, yy, yy + 0.06, col, 7);
        s.cylinder(x + px, z + pz, 0.04, 0.05, yy + 0.06, yy + 0.085, col, 7);
        s.cylinder(x + px, z + pz, 0.038, 0.038, yy + 0.085, yy + 0.1, vary(C.candle, rnd, 0.3), 7);
      }
      return true;
    }
    case 'firewood': {
      // A neat woodstack between end posts, rising with the pile.
      const rows = lv + 1;
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < 7; i++) {
          const zz = z - 0.18 + i * 0.06 + (row % 2) * 0.03;
          const yy = y + 0.03 + row * 0.052;
          cylX(s, x - 0.22, x + 0.22, yy, zz, 0.03, vary(C.bark, rnd, 0.8), 3, vary(C.logEnd, rnd, 0.6));
        }
      }
      for (const dx of [-0.24, 0.24])
        s.box(x + dx - 0.015, y, z - 0.22, x + dx + 0.015, y + 0.06 + rows * 0.055, z - 0.19, palette.timber);
      return true;
    }
    case 'herbs': {
      // Withy baskets of cut herbs: sage, lavender and chamomile.
      const tops = [C.herb, C.lavender, C.chamomile, 0x7fae4e];
      for (let i = 0; i < Math.min(5, count); i++) {
        const [bx, , bz] = SPOTS[i]!;
        const c = vary(tops[i % tops.length]!, rnd, 0.6);
        s.surface(SURFACE.thatch);
        withyBasket(s, [x + bx, y, z + bz], 0.078, 0.07, 0.07, vary(C.wicker, rnd, 0.7), { handle: false });
        s.surface(SURFACE.leaf);
        s.blob(x + bx, y + 0.076, z + bz, 0.066, 0.036, 0.058, c, 0, rnd, 0.2, tone(c, 0.3));
        s.surface(SURFACE.plain);
        for (let j = 0; j < 7; j++) {
          const [a, h] = [j * 0.9 + rnd(), 0.05 + rnd() * 0.04];
          const p: V3 = [x + bx + Math.cos(a) * 0.036, y + 0.08, z + bz + Math.sin(a) * 0.032];
          const q: V3 = [p[0] + Math.cos(a) * 0.036, p[1] + h, p[2] + Math.sin(a) * 0.036];
          for (const k of [-1, 1])
            s.tri(p, off(p, [Math.sin(a), 0, -Math.cos(a)], 0.013), q, tone(c, k > 0 ? 0.24 : -0.05), [
              Math.cos(a) * k,
              0.6,
              Math.sin(a) * k,
            ]);
        }
      }
      return true;
    }
    case 'tools': {
      for (let i = 0; i < Math.min(5, count); i++) {
        const [cx, cy, cz] = SPOTS[i]!;
        crateOf(s, 'tools', x + cx * 0.75, y + cy * 0.13, z + cz, rnd);
      }
      return true;
    }
  }
  return false;
}

/** What lies in the top of a crate of each good, over straw or the crate's own dark. */
const IN_CRATE: Readonly<Record<string, (s: ShapeBuilder, rnd: () => number) => Lay | Load>> = {
  bread: (s, rnd) => (at, w, d, y) => {
    for (const [u, v, k] of [
      [-0.5, 0.06, 1],
      [0.5, -0.06, 0.96],
      [0.02, 0.0, 1.05],
    ] as const) {
      const lift = u === 0.02 ? 0.034 : 0.014;
      loaf(
        s,
        at(u * w - 0.012, y + lift, v * d - d * 0.86 * k),
        at(u * w + 0.012, y + lift, v * d + d * 0.86 * k),
        0.032,
        vary(C.bread, rnd, 0.8),
      );
    }
  },
  vegetables: (s, rnd) => (at, w, d, y) => {
    const put = (u: number, v: number, h: number, r: number, k: number, hex: number, top: number): void => {
      const p = at(u * w, y + h, v * d);
      globe(s, p[0], p[1], p[2], r, k, vary(hex, rnd, 0.9), top, 8);
    };
    for (const [u, v] of [
      [-0.6, -0.4],
      [-0.52, 0.5],
      [0.0, -0.44],
    ] as const)
      put(u, v, 0.02, 0.042, 0.86, C.cabbage, 0xcfe0a4);
    for (const [u, v] of [
      [0.2, 0.46],
      [0.0, 0.2],
    ] as const)
      put(u, v, 0.024, 0.03, 0.95, C.beet, 0xc4697a);
    s.surface(SURFACE.plain);
    for (const [u, t] of [
      [0.42, 0.2],
      [0.62, -0.1],
      [0.82, 0.12],
    ] as const) {
      const [a, b] = [at(u * w, y + 0.03, -d * 0.72), at((u + t * 0.2) * w, y + 0.022, d * 0.72)];
      rod(s, [a, b], 0.0145, vary(C.carrot, rnd, 0.8), { sides: 5, taper: 0.25 });
      for (const k of [-1, 0, 1])
        s.tri(
          a,
          off(a, [0.008, 0, 0], 1),
          [a[0] + k * 0.014, a[1] + 0.02, a[2] - 0.045],
          0x7fae4e,
          [0, 1, 0],
        );
    }
  },
  fish: (s, rnd) => (at, w, d, y) => {
    s.quad(
      at(-w, y + 0.004, -d),
      at(w, y + 0.004, -d),
      at(w, y + 0.004, d),
      at(-w, y + 0.004, d),
      0x5f8a4c,
      [0, 1, 0],
    );
    for (let i = 0; i < 5; i++) {
      const u = -0.78 + i * 0.39;
      const k = i % 2 ? 1 : -1;
      const c = vary([0x9fb4bd, 0xb4c0c0, 0x8aa3b2][i % 3]!, rnd, 0.9);
      const [nose, tail] = [at(u * w, y + 0.02, k * d * 0.92), at(u * w + 0.004, y + 0.016, -k * d * 0.96)];
      const g = (t: number, e: number, h: number): V3 => {
        const q: V3 = [
          nose[0] + (tail[0] - nose[0]) * t,
          nose[1] + (tail[1] - nose[1]) * t + h,
          nose[2] + (tail[2] - nose[2]) * t,
        ];
        return [q[0] + e, q[1], q[2]];
      };
      for (const e of [-1, 1]) {
        s.tri(nose, g(0.32, e * 0.018, -0.006), g(0.32, 0, 0.011), c, [e, 1.2, 0]);
        s.quad(
          g(0.32, e * 0.018, -0.006),
          g(0.82, e * 0.005, -0.002),
          g(0.82, 0, 0.004),
          g(0.32, 0, 0.011),
          e > 0 ? tone(c, 0.36) : c,
          [e, 1.2, 0],
        );
        s.tri(g(0.8, 0, 0.002), g(1, e * 0.016, 0.003), g(0.95, 0, 0.002), tone(c, -0.15), [0, 1, 0]);
      }
    }
  },
  wheat: () => 'straw',
  apples: () => 'apples',
  cheese: (s, rnd) => (at, w, d, y) => {
    for (const [u, v, r] of [
      [-0.5, 0.06, 0.052],
      [0.52, -0.1, 0.048],
      [0.04, 0.24, 0.046],
    ] as const) {
      const p = at(u * w, y + (u === 0.04 ? 0.03 : 0), v * d);
      cheeseWheel(s, p[0], p[1], p[2], r, rnd);
    }
  },
  herbs: (s, rnd) => (at, w, d, y) => {
    for (const [u, v, hex] of [
      [-0.6, -0.1, C.herb],
      [-0.1, 0.2, C.lavender],
      [0.4, -0.15, 0x7fae4e],
      [0.76, 0.24, C.lavender],
    ] as const) {
      const c = vary(hex, rnd, 0.8);
      const [a, b] = [at(u * w, y + 0.012, d * 0.7), at((u + v * 0.3) * w, y + 0.034, -d * 0.7)];
      rod(s, [a, along(a, b, 0.4), b], 0.012, 0x7a9350, { sides: 5, taper: 2, tip: c });
      s.surface(SURFACE.leaf);
      s.blob(b[0], b[1] + 0.004, b[2], 0.03, 0.02, 0.036, c, 0, rnd, 0.2, tone(c, 0.3));
      s.surface(SURFACE.plain);
    }
  },
  yarn: (s, rnd) => (at, w, _d, y) => {
    for (const [u, hex] of [
      [-0.62, C.yarnA],
      [0, C.yarnC],
      [0.62, C.yarnB],
    ] as const) {
      const p = at(u * w, y + 0.016, 0);
      skein(s, p[0], p[1], p[2], hex, rnd);
    }
  },
  candles: (s) => (at, w, d, y) => {
    for (const u of [-0.66, -0.4, -0.14, 0.14, 0.4, 0.66])
      for (const v of [-0.4, 0.4]) {
        const p = at(u * w, y - 0.02, v * d);
        lathe(
          s,
          [
            [0.0115, p[1], 0xe9dcbc],
            [0.0105, p[1] + 0.082 + v * 0.02, C.candle],
            [0, p[1] + 0.09 + v * 0.02, tone(C.candle, 0.4)],
          ],
          5,
          { x: p[0], z: p[2] },
        );
      }
  },
  honey: (s, rnd) => (at, w, d, y) => {
    for (const u of [-0.62, 0, 0.62])
      for (const v of [-0.44, 0.44]) {
        const p = at(u * w, y - 0.012, v * d);
        const c = vary(v > 0 ? C.honey : C.honeyDark, rnd, 0.6);
        lathe(
          s,
          [
            [0.022, p[1], tone(c, -0.2)],
            [0.0265, p[1] + 0.012, c],
            [0.0265, p[1] + 0.036, tone(c, 0.14)],
            [0.02, p[1] + 0.044, c],
            [0.027, p[1] + 0.046, 0xe9e0cc],
            [0.021, p[1] + 0.055, palette.white],
            [0, p[1] + 0.057, palette.white],
          ],
          7,
          { x: p[0], z: p[2] },
        );
      }
  },
  furniture: (s, rnd) => (at, w, d, y) => {
    // A stool upside down in it, legs to the sky.
    s.surface(SURFACE.woodGrain);
    const c = vary(C.chair, rnd, 0.8);
    for (const u of [-0.55, 0.55])
      for (const v of [-0.6, 0.6])
        rod(s, [at(u * w, y, v * d), at(u * w * 1.16, y + 0.1, v * d * 1.16)], 0.0085, c, {
          sides: 5,
          caps: true,
          tip: tone(c, 0.3),
        });
    rod(s, [at(-0.6 * w, y + 0.055, 0.64 * d), at(0.6 * w, y + 0.055, 0.64 * d)], 0.0055, c, { sides: 4 });
    s.surface(SURFACE.plain);
  },
  tools: (s, rnd) => (at, w, d, y) => {
    s.surface(SURFACE.woodGrain);
    for (const [v, t] of [
      [-0.5, 0.05],
      [0.1, -0.1],
      [0.6, 0.12],
    ] as const) {
      const [a, b] = [at(-w * 0.86, y + 0.016, (v + t) * d), at(w * 0.84, y + 0.03, (v - t) * d)];
      rod(s, [a, b], 0.0078, vary(C.handle, rnd, 1), { sides: 5, caps: true });
      s.surface(SURFACE.wroughtIron);
      block(s, off(b, [0, 0, 0], 0), [0.012, 0.014, 0.028], v > 0.3 ? 0xa8adb3 : C.iron, rnd, {
        soft: 0.004,
        wear: 0.4,
      });
      s.surface(SURFACE.woodGrain);
    }
    s.surface(SURFACE.plain);
  },
};

/**
 * A good laid out in anything shallow: `at` is the frame of what holds it (x across, y up, z deep), `w` and
 * `d` half its mouth, `y` the height it lies at. What nobody would know by sight lies in straw.
 */
export function heapOf(
  s: ShapeBuilder,
  good: string,
  at: InCrate,
  w: number,
  d: number,
  y: number,
  rnd: () => number,
): void {
  const lay = IN_CRATE[shapeOf(good)]?.(s, rnd) ?? 'straw';
  if (typeof lay === 'function') lay(at, w, d, y);
  else if (lay !== 'shut') heap(s, at, [w, d], y, lay, rnd);
}

/** A slatted crate (stores.ts) topped with its goods; shut when it holds nothing one would know. */
export function crateOf(
  s: ShapeBuilder,
  good: string,
  x: number,
  y: number,
  z: number,
  rnd: () => number,
): void {
  const lay = IN_CRATE[shapeOf(good)]?.(s, rnd) ?? 'shut';
  crate(s, [x, y, z], [0.108, 0.115, 0.08], (rnd() - 0.5) * 0.09, vary(C.crate, rnd, 1), lay, rnd);
}

/** Pile level 0 to 4 for a quantity, against what a full pile holds. */
export function pileLevel(qty: number, full: number): number {
  if (qty <= 0) return 0;
  return Math.max(1, Math.min(4, Math.ceil((qty / full) * 4)));
}

/** A two-wheeled handcart (I2 carts use it; I1 shows it beside yards). Faces +z, about one tile long. */
export const handcart: Kit = {
  id: 'handcart',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 21);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.wood, rnd, 0.6);
    s.levels(
      () => {
        handBarrow(s, wood, rnd, 1.75);
        s.surface(SURFACE.cloth);
        standingSack(s, -0.06, 0.16, -0.1, 0.07, 0.17, vary(C.sack, rnd, 0.8), rnd);
        crate(s, [0.075, 0.13, 0.03], [0.07, 0.09, 0.08], 0.06, vary(C.crate, rnd, 1), 'cabbages', rnd);
      },
      () => {
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.17, 0.1, -0.19, 0.17, 0.27, 0.18, wood);
        for (const x of [-0.21, 0.19]) farBox(s, x, 0, -0.24, x + 0.02, 0.27, 0.03, palette.timber, 'b');
      },
    );
    return s.stand().build();
  },
};

// --- Goods you can see (instanced yard pieces) -----------------------------------------------
// Small decor kits for a plot: centered on the origin, base at y 0, facing +z, each with a near and
// a far level through `ShapeBuilder.levels`. Colors come from GOOD_COLORS, varied by seed.

/** A goods piece as a decor kit: `draw` gets the builder, the seeded stream and the params. */
function goodsPiece(
  id: string,
  defSeed: number,
  draw: (s: ShapeBuilder, rnd: () => number, params: Record<string, number | string | boolean>) => void,
): Kit {
  return {
    id,
    kind: 'decor',
    build: (opts) => {
      const s = new ShapeBuilder(opts?.lod ?? 'high');
      draw(s, seeded(opts?.seed ?? defSeed), opts?.params ?? {});
      s.glow(0);
      s.surface(SURFACE.plain);
      return s.stand().build();
    },
  };
}

/** A sack for the yard kits, `k` of its full size. */
function sackBlob(
  s: ShapeBuilder,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  k: number,
  hex: number = C.sack,
): void {
  standingSack(s, x, y, z, 0.058 * k, 0.138 * k, vary(hex, rnd, 0.6), rnd);
}

export const goodsSacks: Kit = goodsPiece('goods-sacks', 31, (s, rnd) => {
  const a = vary(C.sack, rnd, 0.5);
  const b = vary(C.sack, rnd, 0.5);
  const c = vary(C.sack, rnd, 0.5);
  s.levels(
    () => {
      sackBlob(s, rnd, -0.08, 0, 0.0, 1, a);
      sackBlob(s, rnd, 0.075, 0, 0.012, 0.95, b);
      sackBlob(s, rnd, -0.005, 0.07, -0.015, 0.9, c);
    },
    () => {
      s.surface(SURFACE.cloth);
      farBox(s, -0.15, 0, -0.055, 0.14, 0.1, 0.065, a);
      farBox(s, -0.065, 0.1, -0.06, 0.06, 0.16, 0.04, c);
    },
  );
});

type DisplayDraw = (s: ShapeBuilder, rnd: () => number, y: number) => void;

/** A withy basket on a board, `r` across, heaped with a good. */
function basketOf(
  s: ShapeBuilder,
  good: string,
  x: number,
  y: number,
  z: number,
  r: number,
  rnd: () => number,
): void {
  s.surface(SURFACE.thatch);
  withyBasket(s, [x, y, z], r, r * 0.86, r * 0.62, vary(C.wicker, rnd, 0.8), {
    handle: false,
    flare: 0.2,
    fill: 0xd9bf74,
  });
  s.surface(SURFACE.plain);
  heapOf(s, good, (a, b, c) => [x + a, y + b, z + c], r * 0.8, r * 0.68, r * 0.54, rnd);
}

/** What sits on a trestle table, by good id (top of the board at `y`, spread about x -0.25 to 0.25). */
const DISPLAYS: Readonly<Record<string, { color: number; draw: DisplayDraw }>> = {
  apples: {
    color: C.apple,
    draw: (s, rnd, y) => {
      for (const x of [-0.14, 0.14]) basketOf(s, x > 0 ? 'apples' : 'fruit', x, y, 0, 0.085, rnd);
      globe(s, 0.012, y + 0.024, 0.055, 0.025, 0.94, C.apple, C.appleGreen);
    },
  },
  bread: {
    color: C.bread,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.plain);
      for (const [x, z, t] of [
        [-0.17, 0.0, 0.4],
        [-0.06, 0.012, -0.3],
        [0.055, -0.012, 0.25],
        [0.17, 0.006, -0.5],
      ] as const)
        loaf(
          s,
          [x - Math.sin(t) * 0.03, y + 0.022, z - 0.052],
          [x + Math.sin(t) * 0.03, y + 0.022, z + 0.052],
          0.032,
          vary(C.bread, rnd, 0.8),
        );
      loaf(s, [-0.12, y + 0.066, 0.0], [-0.012, y + 0.066, 0.01], 0.028, vary(C.bread, rnd, 0.8));
    },
  },
  candles: {
    color: C.candle,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.woodGrain);
      block(s, [0, y + 0.007, 0], [0.2, 0.007, 0.055], palette.darkWood, rnd, { soft: 0.004, wear: 0.36 });
      s.surface(SURFACE.plain);
      for (const [x, z, h] of [
        [-0.16, -0.02, 0.1],
        [-0.11, 0.02, 0.13],
        [-0.06, -0.025, 0.09],
        [0.0, 0.015, 0.115],
        [0.055, -0.02, 0.12],
        [0.11, 0.02, 0.09],
        [0.16, -0.012, 0.11],
      ] as const) {
        const wax = vary(C.candle, rnd, 0.6);
        lathe(
          s,
          [
            [0.0165, y + 0.012, tone(wax, -0.12)],
            [0.0145, y + 0.012 + h, wax],
            [0, y + 0.018 + h, tone(wax, 0.4)],
          ],
          7,
          { x, z },
        );
        rod(
          s,
          [
            [x, y + 0.016 + h, z],
            [x + 0.003, y + 0.03 + h, z],
          ],
          0.0016,
          C.candleWick,
          { sides: 3 },
        );
      }
    },
  },
  chair: {
    color: C.chair,
    draw: (s, rnd, y) => {
      const wood = vary(C.chair, rnd, 0.5);
      s.surface(SURFACE.woodGrain);
      s.box(-0.07, y + 0.07, -0.06, 0.07, y + 0.083, 0.06, wood);
      for (const x of [-0.065, 0.055]) s.box(x, y, 0.048, x + 0.012, y + 0.07, 0.06, wood, 'b');
      for (const x of [-0.065, 0.055]) s.box(x, y, -0.06, x + 0.012, y + 0.17, -0.048, wood, 'b');
      for (const sy of [0.1, 0.13, 0.16]) s.box(-0.055, y + sy, -0.056, 0.055, y + sy + 0.016, -0.05, wood);
    },
  },
  cheese: {
    color: C.cheese,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.plain);
      for (const [x, z, r, up] of [
        [-0.16, 0.0, 0.066, 0],
        [-0.02, 0.012, 0.06, 0],
        [0.14, -0.006, 0.066, 0],
        [-0.158, 0.002, 0.05, 0.05],
      ] as const)
        cheeseWheel(s, x, y + up, z, r, rnd);
    },
  },
  cider: {
    color: C.jug,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.terracotta);
      for (const [x, z] of [
        [-0.16, 0.0],
        [-0.055, 0.02],
        [0.05, -0.012],
      ] as const) {
        const c = vary(C.jug, rnd, 0.8);
        lathe(
          s,
          [
            [0.034, y, tone(c, -0.3)],
            [0.046, y + 0.03, c],
            [0.044, y + 0.066, tone(c, 0.1)],
            [0.018, y + 0.098, c],
            [0.019, y + 0.12, tone(c, 0.2)],
            [0.0145, y + 0.12, C.sackTie],
            [0.013, y + 0.134, 0xd8b483],
            [0, y + 0.135, 0xd8b483],
          ],
          9,
          { x, z },
        );
        rod(
          s,
          [
            [x + 0.018, y + 0.112, z],
            [x + 0.044, y + 0.1, z],
            [x + 0.042, y + 0.066, z],
          ],
          0.0052,
          tone(c, -0.1),
          { sides: 4 },
        );
      }
      cask(s, [0.175, y, 0], 0.052, 0.125, vary(C.cider, rnd), rnd, { staves: 9, hoops: 2 });
    },
  },
  fish: {
    color: C.fish,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.woodGrain);
      block(s, [0, y + 0.007, 0], [0.205, 0.007, 0.062], C.crate, rnd, { soft: 0.004, wear: 0.36 });
      s.surface(SURFACE.plain);
      heapOf(s, 'fish', (a, b, c) => [a, y + b, c], 0.17, 0.052, 0.012, rnd);
    },
  },
  grain: {
    color: C.sack,
    draw: (s, rnd, y) => {
      sackBlob(s, rnd, -0.17, y, 0.0, 0.92);
      sackBlob(s, rnd, -0.05, y, 0.012, 0.88);
      standingSack(s, 0.085, y, -0.002, 0.06, 0.1, vary(C.sack, rnd, 0.6), rnd, C.wheat);
      s.surface(SURFACE.woodGrain);
      // A scoop, and what it spilled.
      rod(
        s,
        [
          [0.17, y + 0.014, 0.03],
          [0.225, y + 0.02, 0.012],
        ],
        0.0062,
        palette.wood,
        { sides: 5, caps: true },
      );
      s.surface(SURFACE.plain);
      s.blob(0.165, y + 0.006, 0.02, 0.036, 0.014, 0.03, C.wheat, 1, rnd, 0.1);
    },
  },
  honey: {
    color: C.honey,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.plain);
      for (const [x, z] of [
        [-0.17, 0.01],
        [-0.085, -0.016],
        [0.0, 0.014],
        [0.085, -0.012],
        [0.17, 0.008],
      ] as const) {
        const c = vary(x === 0 ? C.honeyDark : C.honey, rnd, 0.7);
        lathe(
          s,
          [
            [0.031, y, tone(c, -0.25)],
            [0.0375, y + 0.012, c],
            [0.0375, y + 0.052, tone(c, 0.24)],
            [0.028, y + 0.066, c],
            [0.039, y + 0.068, 0xe4d9c0],
            [0.029, y + 0.083, palette.white],
            [0, y + 0.086, palette.white],
          ],
          9,
          { x, z },
        );
        s.quad(
          [x - 0.016, y + 0.02, z + 0.039],
          [x + 0.016, y + 0.02, z + 0.039],
          [x + 0.016, y + 0.044, z + 0.039],
          [x - 0.016, y + 0.044, z + 0.039],
          palette.paper,
          [0, 0, 1],
        );
      }
    },
  },
  sundries: {
    color: C.wicker,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.terracotta);
      const jug = vary(C.jug, rnd, 0.6);
      lathe(
        s,
        [
          [0.032, y, tone(jug, -0.3)],
          [0.044, y + 0.03, jug],
          [0.04, y + 0.064, tone(jug, 0.1)],
          [0.02, y + 0.09, jug],
          [0.026, y + 0.106, tone(jug, 0.3)],
          [0.018, y + 0.1, tone(jug, -0.4)],
          [0, y + 0.098, tone(jug, -0.4)],
        ],
        9,
        { x: -0.18, z: 0 },
      );
      basketOf(s, 'bread', -0.03, y, 0, 0.08, rnd);
      s.surface(SURFACE.plain);
      for (const [x, h] of [
        [0.095, 0.1],
        [0.13, 0.08],
        [0.165, 0.11],
      ] as const)
        lathe(
          s,
          [
            [0.0145, y, tone(C.candle, -0.12)],
            [0.013, y + h, C.candle],
            [0, y + h + 0.006, tone(C.candle, 0.4)],
          ],
          7,
          { x, z: -0.02 },
        );
      skein(s, 0.2, y + 0.024, 0.02, C.yarnA, rnd);
      skein(s, 0.13, y + 0.022, 0.05, C.yarnB, rnd);
    },
  },
  veg: {
    color: C.cabbage,
    draw: (s, rnd, y) => {
      basketOf(s, 'vegetables', -0.13, y, 0, 0.1, rnd);
      s.surface(SURFACE.plain);
      globe(s, 0.02, y + 0.038, 0.004, 0.045, 0.86, vary(C.cabbage, rnd, 0.6), 0xcfe0a4, 8);
      for (const [x, hex] of [
        [0.09, C.carrot],
        [0.118, C.carrot],
        [0.146, C.carrot],
      ] as const) {
        rod(
          s,
          [
            [x, y + 0.016, -0.05],
            [x + 0.008, y + 0.014, 0.06],
          ],
          0.0145,
          vary(hex, rnd, 0.9),
          { sides: 6, taper: 0.2 },
        );
        for (const k of [-1, 0, 1])
          s.tri(
            [x - 0.004, y + 0.02, -0.048],
            [x + 0.004, y + 0.02, -0.048],
            [x + k * 0.016, y + 0.034, -0.1],
            0x7fae4e,
            [0, 1, 0],
          );
      }
      globe(s, 0.2, y + 0.024, 0.02, 0.028, 0.94, C.beet, 0xc4697a);
      globe(s, 0.205, y + 0.022, -0.038, 0.026, 0.94, vary(C.beet, rnd, 0.8), 0xc4697a);
    },
  },
  wool: {
    color: C.wool,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.cloth);
      for (const [x, z, k] of [
        [-0.14, 0.0, 1],
        [0.0, 0.015, 1.1],
        [0.14, -0.005, 1],
        [-0.04, -0.015, 0.8],
      ] as const)
        s.blob(
          x,
          y + 0.04 * k + (k < 0.9 ? 0.05 : 0),
          z,
          0.075 * k,
          0.04 * k,
          0.055 * k,
          vary(rnd() < 0.5 ? C.wool : C.woolShade, rnd, 0.4),
          1,
          rnd,
          0.01,
        );
    },
  },
  cloth: {
    color: C.cloth,
    draw: (s, rnd, y) => {
      s.surface(SURFACE.cloth);
      const cols = [C.cloth, C.clothB, 0x8fa37a, 0xd6c49a];
      for (const [i, x0, x1] of [
        [0, -0.235, -0.035],
        [1, -0.22, -0.02],
        [2, -0.23, -0.045],
      ] as const)
        block(
          s,
          [(x0 + x1) / 2, y + 0.018 + i * 0.035, 0],
          [(x1 - x0) / 2, 0.0172, 0.068],
          vary(cols[i]!, rnd, 0.6),
          rnd,
          { soft: 0.014, rough: 0.003, turn: (rnd() - 0.5) * 0.08, wear: 0.26 },
        );
      // Three bolts on their ends, leaning, one with its loose end down over the board.
      for (const [x, hex, l] of [
        [0.05, cols[3]!, 0.02],
        [0.13, C.yarnA, -0.014],
        [0.205, 0x9f8fc4, 0.01],
      ] as const) {
        const c = vary(hex, rnd, 0.6);
        rod(
          s,
          [
            [x, y, 0],
            [x + l, y + 0.145, -0.012],
          ],
          0.036,
          c,
          { sides: 9, caps: true, tip: tone(c, 0.3) },
        );
        rod(
          s,
          [
            [x + l, y + 0.145, -0.012],
            [x + l * 1.05, y + 0.154, -0.013],
          ],
          0.011,
          0xd2b182,
          { sides: 6, caps: true },
        );
      }
    },
  },
};

/** The good ids a display (and a sign emblem) knows; anything else reads as sundries. */
export const DISPLAY_GOODS: readonly string[] = Object.keys(DISPLAYS);

const goodsDisplayFull: Kit = goodsPiece('goods-display', 33, (s, rnd, params) => {
  const good = typeof params.good === 'string' && DISPLAYS[params.good] ? params.good : 'sundries';
  const d = DISPLAYS[good]!;
  const wood = vary(palette.wood, rnd, 0.6);
  const top = 0.14;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const z of [-0.05, 0.05]) {
        const c = vary(wood, rnd, 1);
        bar(s, [-0.268, top + 0.007, z], [0.268, top + 0.007, z], c, {
          w: 0.096,
          h: 0.016,
          wear: 0.4,
          end: mixHex(c, 0xf2d3a0, 0.45),
        });
      }
      for (const x of [-0.2, 0.2])
        for (const k of [-1, 1])
          rod(
            s,
            [
              [x, top, k * -0.012],
              [x * 1.04, 0.004, k * 0.082],
            ],
            0.0105,
            palette.timber,
            { sides: 5 },
          );
      rod(
        s,
        [
          [-0.2, 0.066, 0],
          [0.2, 0.066, 0],
        ],
        0.0075,
        palette.timber,
        { sides: 4 },
      );
      d.draw(s, rnd, top + 0.015);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.27, top, -0.1, 0.27, top + 0.015, 0.1, wood);
      for (const x of [-0.2, 0.2])
        farBox(s, x - 0.012, 0, -0.085, x + 0.012, top, 0.085, palette.timber, 'btfk');
      s.surface(SURFACE.plain);
      farBox(s, -0.22, top + 0.015, -0.06, 0.22, top + 0.085, 0.06, d.color);
    },
  );
});

/**
 * The table, squeezed to a trestle 0.47 wide and 0.13 deep (the drawn table is 0.54 by 0.2). A shop
 * front has only the 0.15 of verge in front of its wall (a lot is its footprint and the clearance grid
 * is in eighths), so a table deeper than that found no spot at all. Heights stay; normals follow.
 */
const DISPLAY_KX = 0.87;
const DISPLAY_KZ = 0.65;

export const goodsDisplay: Kit = {
  ...goodsDisplayFull,
  build: (opts) => {
    const g = goodsDisplayFull.build(opts);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, pos.getX(i) * DISPLAY_KX);
      pos.setZ(i, pos.getZ(i) * DISPLAY_KZ);
      if (nor) {
        const x = nor.getX(i) / DISPLAY_KX;
        const y = nor.getY(i);
        const z = nor.getZ(i) / DISPLAY_KZ;
        const l = Math.sqrt(x * x + y * y + z * z) || 1;
        nor.setXYZ(i, x / l, y / l, z / l);
      }
    }
    pos.needsUpdate = true;
    if (nor) nor.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  },
};

export const goodsChurns: Kit = goodsPiece('goods-churns', 35, (s, rnd) => {
  const n = 2 + Math.floor(rnd() * 2);
  const spots: [number, number][] =
    n === 2
      ? [
          [-0.075, 0],
          [0.07, 0.01],
        ]
      : [
          [-0.09, -0.01],
          [0.0, 0.025],
          [0.09, -0.01],
        ];
  const tint = spots.map(() => vary(0xb9bdc0, rnd, 0.5));
  s.levels(
    () => {
      spots.forEach(([x, z], i) => churn(s, x, 0, z, tint[i]!, 0.66));
    },
    () => {
      s.surface(SURFACE.wroughtIron);
      spots.forEach(([x, z], i) =>
        farBox(s, x - 0.04, 0, z - 0.04, x + 0.04, 0.15, z + 0.04, tint[i]!, 'bk'),
      );
    },
  );
});

export const goodsAppleCrate: Kit = goodsPiece('goods-apple-crate', 37, (s, rnd) => {
  const wood = vary(C.crate, rnd, 0.8);
  s.levels(
    () => crate(s, [0, 0, 0], [0.108, 0.104, 0.082], 0, wood, 'apples', rnd),
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.11, 0, -0.08, 0.11, 0.1, 0.08, wood);
      s.surface(SURFACE.plain);
      farBox(s, -0.09, 0.1, -0.06, 0.09, 0.15, 0.06, C.apple, 'bfk');
    },
  );
});

export const goodsCandleRack: Kit = goodsPiece('goods-candle-rack', 39, (s, rnd) => {
  const xs = [-0.09, -0.03, 0.03, 0.09];
  const lens = xs.map(() => 0.1 + rnd() * 0.03);
  const tints = xs.map(() => vary(C.candle, rnd, 0.5));
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.13, 0.13]) {
        rod(
          s,
          [
            [x, 0.01, 0],
            [x, 0.315, 0],
          ],
          0.0105,
          palette.timber,
          { sides: 5, caps: true },
        );
        bar(s, [x, 0.009, -0.062], [x, 0.009, 0.062], palette.timber, { w: 0.022, h: 0.018, wear: 0.3 });
      }
      for (const z of [-0.012, 0.012])
        rod(
          s,
          [
            [-0.15, 0.3, z],
            [0.15, 0.3, z],
          ],
          0.0062,
          palette.wood,
          { sides: 5, caps: true },
        );
      s.surface(SURFACE.plain);
      // Dips in pairs, each pair one wick over the rail, fatter at the foot.
      xs.forEach((x, i) => {
        for (const k of [-1, 1]) {
          const l = lens[i]!;
          const z = k * 0.021;
          lathe(
            s,
            [
              [0, 0.286 - l, tints[i]!],
              [0.0115, 0.292 - l, tone(tints[i]!, -0.08)],
              [0.0075, 0.276, tone(tints[i]!, 0.2)],
              [0, 0.286, tints[i]!],
            ],
            6,
            { x, z },
          );
          rod(
            s,
            [
              [x, 0.284, z],
              [x, 0.306, 0],
            ],
            0.0016,
            C.candleWick,
            { sides: 3 },
          );
        }
      });
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.13, 0.13])
        farBox(s, x - 0.012, 0, -0.012, x + 0.012, 0.3, 0.012, palette.timber, 'bkt');
      s.surface(SURFACE.plain);
      farBox(s, -0.1, 0.17, -0.01, 0.1, 0.29, 0.01, C.candle, 'bkrl');
    },
  );
});

export const goodsFleece: Kit = goodsPiece('goods-fleece', 41, (s, rnd) => {
  const rolls: [number, number, number][] = [
    [-0.1, 0.045, -0.01],
    [0.0, 0.045, 0.012],
    [0.1, 0.045, -0.005],
    [-0.05, 0.125, 0.0],
    [0.055, 0.125, 0.008],
  ];
  const cols = rolls.map(() => vary(rnd() < 0.5 ? C.wool : C.woolShade, rnd, 0.5));
  s.levels(
    () => {
      s.surface(SURFACE.cloth);
      rolls.forEach(([x, y, z], i) => cylZ(s, z - 0.065, z + 0.065, x, y, 0.045, cols[i]!, 6, C.woolShade));
      s.blob(0.0, 0.2, 0.0, 0.07, 0.03, 0.05, vary(C.wool, rnd, 0.4), 1, rnd, 0.01);
    },
    () => {
      s.surface(SURFACE.cloth);
      farBox(s, -0.15, 0, -0.07, 0.15, 0.09, 0.07, cols[0]!);
      farBox(s, -0.1, 0.09, -0.06, 0.11, 0.17, 0.06, cols[3]!);
    },
  );
});

export const goodsFishRack: Kit = goodsPiece('goods-fish-rack', 43, (s, rnd) => {
  const fish = [-0.12, -0.06, 0.0, 0.06, 0.12].map((x) => ({
    x,
    y: 0.27 + rnd() * 0.03,
    hex: vary(C.fish, rnd, 0.8),
  }));
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.17, 0.17])
        for (const k of [-1, 1])
          rod(
            s,
            [
              [x, 0.006, k * -0.058],
              [x, 0.398, k * 0.008],
            ],
            0.0105,
            palette.timber,
            { sides: 5, caps: true, taper: 0.85 },
          );
      rod(
        s,
        [
          [-0.205, 0.382, 0],
          [0, 0.376, 0],
          [0.205, 0.382, 0],
        ],
        0.0095,
        palette.wood,
        { sides: 5, caps: true },
      );
      s.surface(SURFACE.plain);
      for (const f of fish)
        hungFish(s, [f.x, 0.374, 0], [1, 0, 0], 0.128 + (f.y - 0.27), f.hex, (f.y - 0.285) * 8);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.17, 0.17])
        farBox(s, x - 0.012, 0, -0.05, x + 0.012, 0.38, 0.05, palette.timber, 'btfk');
      farBox(s, -0.2, 0.37, -0.01, 0.2, 0.39, 0.01, palette.wood, 'bkrl');
      s.surface(SURFACE.plain);
      farBox(s, -0.15, 0.2, -0.01, 0.15, 0.34, 0.01, C.fish, 'bktrl');
    },
  );
});
