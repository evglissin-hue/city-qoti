// Flowers somebody has put somewhere: a bed in a ring of stones, a pot, a box of herbs, a hanging basket, a
// trough on a wall, and the two that are sown and left to it, the verge and the drift of wildflowers. The kit
// draws what is made and says what grows there (`ShapeBuilder.sow`). `params.planting` is whose it is: the
// client picks one from the place a piece stands on, and since the made part is the same whatever is planted
// in it, a row of pots with twelve owners is still one draw. Centered on the origin; linear pieces run along
// +x from -0.5 to 0.5.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import type { HerbId } from '../herbs';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { cushion, flowerDrifts, flowerSpire, POSIES, sow, trail } from './blooms';
import { farBox } from './decorFar';
import { HEDGE_PART } from './hedges';
import { ARCH_PLANTINGS } from './planted';
import { sortOf, type Sort } from './sorts';
import type { Kit, KitBuildOptions } from './types';

/** How many ways each piece is planted (`params.planting`). */
export const PLANTINGS: Readonly<Record<string, number>> = {
  'flower-bed': 12,
  'flower-trellis': ARCH_PLANTINGS,
  'hanging-basket': 6,
  'herb-planter': 6,
  planter: 12,
  'planter-wall': 12,
  'rose-arch': ARCH_PLANTINGS,
  'wildflower-drift': 12,
  'wildflower-verge': 10,
};
/** How many kinds of pot there are (`params.variant`): a flowerpot and its small neighbor, a half barrel, a glazed jar. */
export const POT_LOOKS = 3;

const whole = (v: unknown, n: number): number =>
  typeof v === 'number' ? Math.max(0, Math.min(n - 1, Math.floor(v))) : 0;
const plantingOfKit = (id: string, opts?: KitBuildOptions): number =>
  whole(opts?.params?.planting, PLANTINGS[id]!);

const of = (herb: HerbId, shape: number, tall: number): Sort => ({ herb, shape, tall });

const MOSS = 0x8c9a50;
const TAU = Math.PI * 2;

/** What is turned on a wheel: rings of [radius, height] from the foot up, the whole of it leaning a little. */
function turned(
  s: ShapeBuilder,
  x: number,
  z: number,
  rings: readonly (readonly [number, number])[],
  hex: (band: number, side: number) => number,
  lean = 0,
  sides = 10,
): void {
  // (From afar: its foot, its widest, its lip.)
  const wide = rings.reduce((k, r, i) => (r[0] > rings[k]![0] ? i : k), 0);
  if (s.low) rings = [rings[0]!, rings[wide]!];
  const n = s.low ? 6 : sides;
  // (Leaning, it stands on one edge of its foot.)
  const lift = Math.abs(lean) * rings[0]![0];
  const p = (a: number, [r, y]: readonly [number, number]): V3 => [
    x + Math.cos(a) * r + y * lean,
    y + lift - Math.cos(a) * r * lean,
    z + Math.sin(a) * r,
  ];
  for (let b = 0; b + 1 < rings.length; b++) {
    const [low, up] = [rings[b]!, rings[b + 1]!];
    const [rise, inward] = [up[1] - low[1], low[0] - up[0]];
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const m = (a0 + a1) / 2;
      s.quad(p(a0, low), p(a1, low), p(a1, up), p(a0, up), hex(b, i), [
        Math.cos(m) * rise,
        inward,
        Math.sin(m) * rise,
      ]);
    }
  }
}

/** The soil in a pot. */
function soil(s: ShapeBuilder, x: number, y: number, z: number, r: number): void {
  s.surface(SURFACE.dirt);
  const at = (i: number): V3 => [x + Math.cos((i / 6) * TAU) * r, y, z + Math.sin((i / 6) * TAU) * r];
  for (let i = 0; i < 6; i++) s.tri([x, y + r * 0.12, z], at(i), at(i + 1), palette.soil, [0, 1, 0]);
  s.surface(SURFACE.plain);
}

/**
 * A ring of field stones set on edge round a bed (an oval squared off a little), each its own size and
 * shade, a few of them mossed over, with the soil inside.
 */
function stoneRing(s: ShapeBuilder, rx: number, rz: number, h: number, seed: number): void {
  const rnd = seeded(seed * 61 + 5);
  const n = 13;
  const square = (c: number): number => Math.sign(c) * Math.pow(Math.abs(c), 0.72);
  const at = (i: number, k: number, y: number): V3 => {
    const a = (i / n) * TAU + 0.2;
    return [square(Math.cos(a)) * rx * k, y, square(Math.sin(a)) * rz * k];
  };
  s.surface(SURFACE.stone);
  for (let i = 0; i < n; i++) {
    const top = h * (0.8 + 0.45 * rnd());
    const out = 0.97 + 0.06 * rnd();
    const hex = vary(palette.stone, rnd, 1.8);
    const mid = ((i + 0.5) / n) * TAU + 0.2;
    const [j0, j1] = [i + 0.05, i + 0.95];
    s.quad(at(j0, out, 0), at(j1, out, 0), at(j1, out * 0.985, top), at(j0, out * 0.985, top), hex, [
      Math.cos(mid),
      0.2,
      Math.sin(mid),
    ]);
    s.quad(
      at(j0, out * 0.985, top),
      at(j1, out * 0.985, top),
      at(j1, out * 0.8, top * 0.92),
      at(j0, out * 0.8, top * 0.92),
      rnd() < 0.3 ? mixHex(hex, MOSS, 0.55) : mixHex(hex, 0xffffff, 0.08),
      [0, 1, 0],
    );
  }
  s.surface(SURFACE.dirt);
  const heart: V3 = [0, h * 0.95, 0];
  for (let i = 0; i < n; i++)
    s.tri(heart, at(i, 0.84, h * 0.7), at(i + 1, 0.84, h * 0.7), palette.soil, [0, 1, 0]);
  s.surface(SURFACE.plain);
}

/**
 * How a bed is planted, as [x, z, radius, height, which color of its posy]: a drift across it from tall to
 * low, a ring round a standing heart, two staggered rows.
 */
const BED_PLANS: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  [
    [-0.13, -0.06, 0.085, 0.2, 0],
    [0.03, -0.07, 0.085, 0.17, 2],
    [0.15, -0.02, 0.075, 0.14, 1],
    [-0.08, 0.07, 0.075, 0.105, 1],
    [0.07, 0.08, 0.08, 0.1, 3],
  ],
  [
    [0, 0, 0.08, 0.2, 0],
    [-0.15, 0.02, 0.07, 0.11, 1],
    [0.15, -0.02, 0.07, 0.11, 1],
    [-0.06, -0.1, 0.07, 0.11, 2],
    [0.07, 0.1, 0.07, 0.1, 2],
  ],
  [
    [-0.14, -0.06, 0.075, 0.17, 0],
    [0.01, -0.08, 0.075, 0.17, 1],
    [0.14, -0.06, 0.075, 0.17, 0],
    [-0.07, 0.08, 0.075, 0.1, 2],
    [0.08, 0.08, 0.075, 0.1, 3],
  ],
];

export const flowerBed: Kit = {
  id: 'flower-bed',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 3;
    const planting = plantingOfKit('flower-bed', opts);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.levels(
      () => stoneRing(s, 0.23, 0.17, 0.04, seed),
      () => {
        s.surface(SURFACE.stone);
        farBox(s, -0.22, 0, -0.16, 0.22, 0.035, 0.16, palette.stone, 'bt');
        s.surface(SURFACE.dirt);
        s.quad(
          [-0.22, 0.035, -0.16],
          [0.22, 0.035, -0.16],
          [0.22, 0.035, 0.16],
          [-0.22, 0.035, 0.16],
          palette.soil,
          [0, 1, 0],
        );
        s.surface(SURFACE.plain);
      },
    );
    const plan = BED_PLANS[planting % BED_PLANS.length]!;
    const posy = POSIES[(planting * 5 + 1) % POSIES.length]!;
    flowerDrifts(
      s,
      plan.map(([x, z, r, h, k]) => ({ x, z, r, h, hex: posy[k % posy.length]! })),
      seed + planting * 11,
      { y: 0.03 },
    );
    const back = plan[0]!;
    if (planting % 3 !== 2) {
      flowerSpire(s, back[0] - 0.02, 0.03, back[1] - 0.02, 0.3, posy[planting % 4]!, seed + planting);
      flowerSpire(
        s,
        back[0] + 0.07,
        0.03,
        back[1] - 0.01,
        0.25,
        posy[(planting + 1) % 4]!,
        seed + planting + 3,
      );
    }
    // Small things all along the edge, and two that have got out over the stones.
    const rnd = seeded(seed * 19 + planting * 41);
    for (let i = 0; i < 9; i++) {
      const a = 0.35 + (i / 9) * TAU + (rnd() - 0.5) * 0.3;
      const [x, z] = [Math.cos(a) * 0.185, Math.sin(a) * 0.13];
      const low = sortOf(posy[(i + planting) % posy.length]!, 0, rnd());
      sow(s, low, [x, 0.03, z], 0.13 + 0.05 * rnd(), rnd());
      if (i % 2)
        sow(s, of(i % 4 === 1 ? 'crocus' : 'snowdrop', i % 3, 0.13), [x * 0.8, 0.03, z * 0.7], 0.12, rnd());
    }
    trail(s, [0.15, 0.06, 0.155], 0.075, posy[1]!, seed + planting);
    trail(s, [-0.17, 0.06, 0.14], 0.07, posy[1]!, seed + planting + 1);
    return s.build();
  },
};

/** A pot's planting: what stands in the middle of it, what fills in round that, what hangs over, and its bulbs. */
interface PotPlan {
  middle: Sort | 'box';
  round?: Sort;
  over?: number;
  bulb: Sort;
}
const [BLUE, WHITE, WARM] = [0x5b80d2, 0xf6f3ea, 0xef8a3c];
const POT_PLANS: readonly PotPlan[] = [
  { middle: of('geranium', 0, 0.2), over: BLUE, bulb: of('tulip', 0, 0.27) },
  { middle: of('marigold', 0, 0.19), over: WARM, bulb: of('daffodil', 0, 0.25) },
  { middle: of('lavender', 0, 0.24), bulb: of('crocus', 0, 0.13) },
  { middle: of('geranium', 1, 0.2), round: of('pinks', 1, 0.17), over: WHITE, bulb: of('tulip', 2, 0.27) },
  { middle: of('sweet-pea', 0, 0.55), over: BLUE, bulb: of('forget-me-not', 0, 0.15) },
  { middle: 'box', round: of('pinks', 0, 0.17), bulb: of('snowdrop', 0, 0.12) },
  { middle: of('rose', 2, 0.34), round: of('catmint', 0, 0.19), bulb: of('tulip', 1, 0.27) },
  {
    middle: of('geranium', 2, 0.2),
    round: of('potherbs', 2, 0.17),
    over: BLUE,
    bulb: of('daffodil', 2, 0.25),
  },
  { middle: of('dahlia', 0, 0.35), round: of('marigold', 1, 0.19), bulb: of('tulip', 1, 0.27) },
  { middle: of('anemone', 1, 0.36), round: of('fern', 0, 0.26), bulb: of('snowdrop', 1, 0.12) },
  { middle: of('sweet-pea', 1, 0.55), over: WHITE, bulb: of('crocus', 2, 0.13) },
  {
    middle: of('marigold', 1, 0.19),
    round: of('geranium', 0, 0.2),
    over: WARM,
    bulb: of('daffodil', 1, 0.25),
  },
];

/** Plants a pot whose soil is `r` across at (x, y, z), `deep` of it below the rim for a trail to hang down. */
function potted(s: ShapeBuilder, [x, y, z]: V3, r: number, deep: number, plan: PotPlan, seed: number): void {
  const rnd = seeded(seed * 83 + 11);
  s.nearOnly(() => soil(s, x, y - 0.012, z, r));
  const round = (n: number, k: number, from: number, fn: (at: V3, a: number) => void): void => {
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * TAU;
      fn([x + Math.cos(a) * r * k, y - 0.012, z + Math.sin(a) * r * k], a);
    }
  };
  const turn = rnd() * TAU;
  if (plan.middle === 'box') {
    // A ball of box, clipped by eye.
    s.plant('hedge-box', [x, y - 0.03, z], seed, r * 6.2, turn, HEDGE_PART.post);
  } else {
    const tall = plan.middle.tall;
    const high = Math.min(tall * 1.05, 0.12 + r * 2.4);
    cushion(s, x, y - 0.02, z, r * 0.8, high * 0.42, palette.leaf, r > 0.06);
    const n = plan.round ? 2 : 3;
    round(n, 0.42, turn, (at) => sow(s, plan.middle as Sort, at, high * (0.9 + 0.2 * rnd()), rnd()));
  }
  if (plan.round)
    round(4, 0.78, turn + 0.7, (at) =>
      sow(s, plan.round!, at, Math.min(plan.round!.tall, 0.08 + r) * (0.9 + 0.2 * rnd()), rnd()),
    );
  if (plan.over !== undefined)
    round(5, 1.18, turn + 0.3, (at) => trail(s, [at[0], y + 0.02, at[2]], deep, plan.over!, seed));
  round(3, 0.5, turn + 1.1, (at) => sow(s, plan.bulb, at, plan.bulb.tall * (0.8 + 0.2 * rnd()), rnd()));
}

export const planter: Kit = {
  id: 'planter',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 8;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const plan = POT_PLANS[plantingOfKit('planter', opts)]!;
    const next = POT_PLANS[(plantingOfKit('planter', opts) * 7 + 5) % POT_PLANS.length]!;
    const look = whole(opts?.params?.variant, POT_LOOKS);
    if (look === 0) {
      // A flowerpot that has settled to one side, moss at its foot, and a small one leaning on it.
      const clay = vary(palette.roofTerracotta, rnd, 0.6);
      const rim = mixHex(clay, 0xffe0c0, 0.16);
      const mossy = (hex: number, side: number): number =>
        side > 5 && side < 9 ? mixHex(hex, MOSS, 0.5) : hex;
      s.surface(SURFACE.terracotta);
      turned(
        s,
        -0.03,
        -0.015,
        [
          [0.07, 0],
          [0.079, 0.035],
          [0.098, 0.118],
          [0.11, 0.119],
          [0.112, 0.152],
          [0.096, 0.153],
          [0.09, 0.13],
        ],
        (band, side) => (band < 1 ? mossy(clay, side) : band === 1 ? vary(clay, rnd, 0.25) : rim),
        0.05,
      );
      s.nearOnly(() =>
        turned(
          s,
          0.1,
          0.075,
          [
            [0.036, 0],
            [0.049, 0.062],
            [0.056, 0.063],
            [0.057, 0.084],
            [0.047, 0.084],
            [0.044, 0.07],
          ],
          (band, side) => (band < 1 ? mossy(rim, side + 3) : vary(rim, rnd, 0.3)),
          -0.13,
          8,
        ),
      );
      s.surface(SURFACE.plain);
      potted(s, [-0.022, 0.142, -0.015], 0.09, 0.11, plan, seed);
      potted(s, [0.09, 0.08, 0.075], 0.045, 0.05, { ...next, round: undefined, over: undefined }, seed + 3);
    } else if (look === 1) {
      // Half a barrel, its staves grayed and its hoops gone to rust.
      const oak = vary(0xa9855c, rnd, 0.6);
      s.surface(SURFACE.woodGrain);
      turned(
        s,
        0,
        0,
        [
          [0.106, 0],
          [0.124, 0.062],
          [0.12, 0.132],
          [0.106, 0.133],
          [0.102, 0.11],
        ],
        (band, side) =>
          mixHex(vary(oak, seeded(side + 3), 1.4), band === 0 && side % 5 === 1 ? MOSS : 0xb9b4a8, 0.28),
        0,
        12,
      );
      s.surface(SURFACE.wroughtIron);
      s.nearOnly(() => {
        for (const [r0, y0] of [
          [0.1165, 0.024],
          [0.1245, 0.094],
        ] as const)
          turned(
            s,
            0,
            0,
            [
              [r0, y0],
              [r0 + 0.003, y0 + 0.016],
            ],
            () => 0x7a5a48,
            0,
            12,
          );
      });
      s.surface(SURFACE.plain);
      potted(s, [0, 0.122, 0], 0.102, 0.09, plan, seed);
    } else {
      // A tall jar somebody glazed the green of a duck's egg, down to where it was held.
      const glaze = vary(0x7fb0a4, rnd, 0.6);
      const bare = palette.roofTerracotta;
      turned(
        s,
        0,
        0,
        [
          [0.058, 0],
          [0.083, 0.046],
          [0.1, 0.108],
          [0.09, 0.162],
          [0.07, 0.186],
          [0.086, 0.207],
          [0.074, 0.209],
          [0.066, 0.192],
        ],
        (band, side) =>
          band === 0
            ? side % 3
              ? bare
              : mixHex(bare, glaze, 0.7)
            : mixHex(glaze, band > 3 ? 0xeaf2e2 : 0x3f7a78, band > 3 ? 0.35 : 0.3 - 0.13 * band),
        0,
        10,
      );
      potted(s, [0, 0.204, 0], 0.068, 0.13, plan, seed);
    }
    return s.build();
  },
};

/** What a cook grows by the door, two or three kinds to a box. */
const HERB_BOXES: readonly (readonly Sort[])[] = [
  [of('potherbs', 0, 0.17), of('potherbs', 1, 0.17), of('potherbs', 2, 0.17)],
  [of('potherbs', 1, 0.17), of('lavender', 0, 0.24), of('potherbs', 0, 0.17)],
  [of('potherbs', 2, 0.17), of('potherbs', 0, 0.17), of('nasturtium', 0, 0.18)],
  [of('fennel', 0, 0.52), of('potherbs', 2, 0.17), of('potherbs', 1, 0.17)],
  [of('potherbs', 0, 0.17), of('marigold', 0, 0.19), of('potherbs', 2, 0.17)],
  [of('lavender', 1, 0.24), of('potherbs', 0, 0.17), of('catmint', 0, 0.19)],
];

export const herbPlanter: Kit = {
  id: 'herb-planter',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 34;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A box of two planks a side on four posts, one plank newer than the rest, with slates to say what is what.
    const wood = vary(palette.wood, rnd, 0.6);
    const planks = [wood, vary(mixHex(wood, 0xffe2b0, 0.22), rnd, 0.3), vary(wood, rnd, 1), wood];
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const [k, y] of [0.008, 0.066].entries()) {
          const [a, b] = [planks[k * 2]!, planks[k * 2 + 1]!];
          s.rbox(-0.168, y, 0.082, 0.168, y + 0.054, 0.098, a, 0.006);
          s.rbox(-0.168, y, -0.098, 0.168, y + 0.054, -0.082, b, 0.006);
          s.rbox(-0.172, y, -0.082, -0.156, y + 0.054, 0.082, b, 0.006);
          s.rbox(0.156, y, -0.082, 0.172, y + 0.054, 0.082, a, 0.006);
        }
        for (const x of [-0.162, 0.162])
          for (const z of [-0.09, 0.09])
            s.box(x - 0.015, 0, z - 0.015, x + 0.015, 0.136, z + 0.015, palette.timber);
        s.surface(SURFACE.dirt);
        s.box(-0.156, 0.08, -0.082, 0.156, 0.104, 0.082, palette.soil, 'b');
      },
      () => farBox(s, -0.17, 0, -0.1, 0.17, 0.12, 0.1, wood),
    );
    s.surface(SURFACE.plain);
    const box = HERB_BOXES[plantingOfKit('herb-planter', opts)]!;
    box.forEach((herb, k) => {
      const x = -0.105 + 0.105 * k;
      cushion(s, x, 0.098, 0, 0.05, 0.08, mixHex(0x9cae8a, palette.leaf, rnd()));
      for (const z of [-0.036, 0.038])
        sow(
          s,
          herb,
          [x + (rnd() - 0.5) * 0.02, 0.1, z],
          Math.min(herb.tall, 0.3) * (0.92 + 0.16 * rnd()),
          rnd(),
        );
      // Its slate.
      s.nearOnly(() => {
        const [lx, lean] = [x + 0.03, (rnd() - 0.5) * 0.014];
        for (const side of [1, -1])
          s.quad(
            [lx - 0.012, 0.1, 0.07],
            [lx + 0.012, 0.1, 0.07],
            [lx + 0.012 + lean, 0.142, 0.074],
            [lx - 0.012 + lean, 0.142, 0.074],
            0x59616b,
            [0, 0, side],
          );
      });
    });
    return s.build();
  },
};

/** What a basket is hung with: its crown, and what hangs down all round it. */
const BASKETS: readonly (readonly [crown: Sort, second: Sort, over: number])[] = [
  [of('geranium', 0, 0.2), of('geranium', 2, 0.2), BLUE],
  [of('geranium', 1, 0.2), of('geranium', 1, 0.2), WHITE],
  [of('marigold', 1, 0.19), of('marigold', 0, 0.19), WARM],
  [of('pinks', 0, 0.17), of('geranium', 2, 0.2), BLUE],
  [of('geranium', 2, 0.2), of('catmint', 0, 0.19), WHITE],
  [of('geranium', 0, 0.2), of('marigold', 2, 0.19), WARM],
];

export const hangingBasket: Kit = {
  id: 'hanging-basket',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 43;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A quiet iron post with a scrolled bracket, and one generous wicker basket spilling over its rim.
    const wicker = vary(0xb08a55, rnd, 0.5);
    const rim = vary(0x8a6a40, rnd, 0.5);
    const bx = 0.05;
    const iron = palette.metal;
    const post: V3[] = [
      [-0.14, 0.58, 0],
      [-0.06, 0.62, 0],
      [0.02, 0.62, 0],
      [bx, 0.56, 0],
    ];
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(-0.14, 0, 0.045, 0.035, 0, 0.035, palette.stone, 6);
        beam(s, [-0.14, 0, 0], post[0]!, 0.014, iron);
        for (let i = 0; i < post.length - 1; i++) beam(s, post[i]!, post[i + 1]!, 0.01, iron);
        // The scroll under the arm.
        beam(s, [-0.14, 0.48, 0], [-0.07, 0.55, 0], 0.007, iron);
        beam(s, [-0.07, 0.55, 0], [-0.02, 0.58, 0], 0.007, iron);
      },
      () => {
        farBox(s, -0.155, 0, -0.015, -0.125, 0.6, 0.015, iron);
        farBox(s, -0.14, 0.59, -0.012, bx, 0.62, 0.012, iron, 'b');
      },
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        beam(s, [bx, 0.56, 0], [bx + Math.cos(a) * 0.11, 0.39, Math.sin(a) * 0.11], 0.004, iron);
      }
    });
    s.surface(SURFACE.woodGrain);
    turned(
      s,
      bx,
      0,
      [
        [0.045, 0.285],
        [0.09, 0.312],
        [0.12, 0.372],
        [0.13, 0.373],
        [0.13, 0.396],
        [0.114, 0.397],
      ],
      // (Woven: every other cane catches the light.)
      (band, side) => (band > 1 ? rim : mixHex(wicker, 0x6a4a28, (side + band) % 2 ? 0.22 : 0)),
      0,
      12,
    );
    s.surface(SURFACE.plain);
    const [crown, second, over] = BASKETS[plantingOfKit('hanging-basket', opts)]!;
    soil(s, bx, 0.388, 0, 0.114);
    cushion(s, bx, 0.385, 0, 0.12, 0.13, palette.leaf);
    sow(s, crown, [bx, 0.4, 0], crown.tall * 0.95, rnd());
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rnd() * 0.4;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const kind = i % 2 ? second : crown;
      sow(s, kind, [bx + c * 0.078, 0.392, d * 0.078], kind.tall * (0.74 + 0.16 * rnd()), rnd());
      trail(s, [bx + c * 0.128, 0.412, d * 0.128], 0.15, over, seed + i);
    }
    return s.build();
  },
};

export const planterWall: Kit = {
  id: 'planter-wall',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 36;
    const rnd = seeded(seed);
    const planting = plantingOfKit('planter-wall', opts);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Two courses of stones, no two of a length, and earth between copings on top of them.
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        for (const [row, y, joints] of [
          [0, 0, [-0.5, -0.27, -0.06, 0.21, 0.5]],
          [1, 0.066, [-0.5, -0.38, -0.13, 0.08, 0.34, 0.5]],
        ] as const)
          for (let i = 0; i + 1 < joints.length; i++) {
            const out = 0.098 + rnd() * 0.008;
            const hex = vary(palette.stone, rnd, 1.6);
            s.rbox(
              joints[i]! + 0.003,
              y,
              -out,
              joints[i + 1]! - 0.003,
              y + 0.063,
              out,
              row === 0 && rnd() < 0.5 ? mixHex(hex, MOSS, 0.26) : hex,
              0.012,
            );
          }
        const cap = vary(palette.foundation, rnd, 0.6);
        for (const z of [-0.09, 0.09]) s.box(-0.5, 0.13, z - 0.02, 0.5, 0.172, z + 0.02, cap, 'b');
      },
      () => farBox(s, -0.5, 0, -0.105, 0.5, 0.165, 0.105, palette.stone),
    );
    s.surface(SURFACE.dirt);
    s.quad(
      [-0.5, 0.166, -0.07],
      [0.5, 0.166, -0.07],
      [0.5, 0.166, 0.07],
      [-0.5, 0.166, 0.07],
      palette.soil,
      [0, 1, 0],
    );
    s.surface(SURFACE.plain);
    const posy = POSIES[(planting * 5 + 2) % POSIES.length]!;
    flowerDrifts(
      s,
      Array.from({ length: 8 }, (_, i) => ({
        x: -0.44 + i * 0.1257 + (rnd() - 0.5) * 0.03,
        z: (i % 2 ? 0.02 : -0.02) + (rnd() - 0.5) * 0.02,
        r: 0.078,
        h: 0.09 + 0.045 * rnd(),
        hex: posy[(i + planting) % posy.length]!,
      })),
      seed + planting * 17,
      { y: 0.16 },
    );
    for (let i = 0; i < 5; i++) {
      const x = -0.4 + i * 0.2 + (rnd() - 0.5) * 0.08;
      trail(
        s,
        [x, 0.185, i % 2 ? -0.122 : 0.122],
        0.12,
        posy[(i + planting) % posy.length]!,
        seed + planting + i,
      );
    }
    return s.build();
  },
};

/** What a patch of wild ground is sown with, one after another through its year, and at what size. */
export type Wild = readonly [spring: HerbId | null, summer: HerbId, late: HerbId | null];
export const VERGES: readonly (readonly Wild[])[] = [
  [
    [null, 'poppy', 'yarrow'],
    ['cowslip', 'cornflower', 'knapweed'],
    [null, 'ox-eye', 'scabious'],
  ],
  [
    ['cowslip', 'ox-eye', 'knapweed'],
    [null, 'buttercup', 'scabious'],
    ['cowslip', 'clover', 'yarrow'],
  ],
  [
    ['cow-parsley', 'buttercup', 'knapweed'],
    ['cow-parsley', 'ox-eye', 'yarrow'],
    ['primrose', 'foxglove', 'scabious'],
  ],
  [
    ['primrose', 'foxglove', 'harebell'],
    ['cow-parsley', 'ox-eye', 'harebell'],
    [null, 'buttercup', 'knapweed'],
  ],
  [
    [null, 'cornflower', 'yarrow'],
    ['cowslip', 'ox-eye', 'scabious'],
    [null, 'poppy', 'knapweed'],
  ],
];
const TALL: Readonly<Partial<Record<HerbId, number>>> = {
  'cow-parsley': 0.84,
  foxglove: 0.78,
  thistle: 0.9,
};

/** Sows a spot of wild ground for its year. */
export function wild(
  s: ShapeBuilder,
  [x, z]: readonly [number, number],
  spot: Wild,
  rnd: () => number,
): void {
  for (const herb of spot)
    if (herb)
      s.sow(
        herb,
        Math.floor(rnd() * 3),
        [x + (rnd() - 0.5) * 0.05, 0, z + (rnd() - 0.5) * 0.05],
        Math.floor(rnd() * 1e6),
        (TALL[herb] ?? 1) * (0.82 + 0.26 * rnd()),
      );
}

export const wildflowerVerge: Kit = {
  id: 'wildflower-verge',
  kind: 'decor',
  build: (opts) => {
    const planting = plantingOfKit('wildflower-verge', opts);
    const rnd = seeded((opts?.seed ?? 37) + planting * 131);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A strip the scythe goes round: flowers by their month, long grass through them, and the dry heads of
    // both left standing for the finches.
    const mix = VERGES[planting % VERGES.length]!;
    for (let i = 0; i < 11; i++) {
      const x = -0.46 + i * 0.092 + (rnd() - 0.5) * 0.04;
      wild(s, [x, (i % 2 ? 0.055 : -0.05) + (rnd() - 0.5) * 0.05], mix[Math.floor(rnd() * mix.length)]!, rnd);
    }
    for (let i = 0; i < 6; i++) {
      const at: V3 = [-0.42 + i * 0.168 + (rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.12];
      const grass = (['spikes', 'tussock', 'plumes'] as const)[Math.floor(rnd() * 3)]!;
      s.sow(grass, Math.floor(rnd() * 3), at, Math.floor(rnd() * 1e6), 0.72 + 0.2 * rnd());
      if (i % 3 === 1) s.sow('skeleton', Math.floor(rnd() * 3), at, Math.floor(rnd() * 1e6), 0.7);
    }
    return s.build();
  },
};

/** What a player sows by the handful: a cornfield's colors, blush, violet, gold. */
const DRIFTS: readonly (readonly Wild[])[] = [
  [
    [null, 'poppy', null],
    [null, 'cornflower', 'yarrow'],
    ['cowslip', 'ox-eye', 'scabious'],
  ],
  [
    ['primrose', 'foxglove', 'knapweed'],
    ['daisy', 'clover', 'yarrow'],
    [null, 'ox-eye', 'knapweed'],
  ],
  [
    ['primrose', 'cornflower', 'scabious'],
    [null, 'harebell', 'scabious'],
    ['cowslip', 'ox-eye', 'knapweed'],
  ],
  [
    ['cowslip', 'buttercup', 'yarrow'],
    ['cowslip', 'ox-eye', 'yarrow'],
    [null, 'poppy', 'knapweed'],
  ],
];

/**
 * A loose drift of wildflowers about half a tile across, no stone and no soil, in an outline that is never
 * round: a patch that has seeded itself.
 */
export const wildflowerDrift: Kit = {
  id: 'wildflower-drift',
  kind: 'decor',
  build: (opts) => {
    const planting = plantingOfKit('wildflower-drift', opts);
    const rnd = seeded((opts?.seed ?? 41) + planting * 7919);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const mix = DRIFTS[planting % DRIFTS.length]!;
    const phase = rnd() * 6;
    const reach = (a: number): number =>
      0.19 + 0.05 * Math.sin(a * (1.3 + (planting % 4) * 0.9) + phase) + 0.03 * Math.sin(a * 2.7);
    const n = 8 + (planting % 3);
    for (let i = 0; i < n; i++) {
      const a = phase + i * 2.4;
      const q = reach(a) * Math.sqrt((i + 0.6) / n);
      // (Two in three are of the drift's first flower: a drift belongs to one.)
      const spot = mix[rnd() < 0.62 ? 0 : 1 + Math.floor(rnd() * 2)]!;
      wild(s, [Math.cos(a) * q, Math.sin(a) * q], spot, rnd);
    }
    for (let i = 0; i < 2; i++) {
      const at: V3 = [(rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2];
      s.sow(i ? 'spikes' : 'tussock', Math.floor(rnd() * 3), at, Math.floor(rnd() * 1e6), 0.72);
    }
    return s.build();
  },
};
