// Small props that dress the hamlet buildings: barrels, benches, pots, hay bales, sawhorses,
// ladders, a chopping block, a scarecrow, a rowboat, drying racks, fences and dirt yards.
// All in kit-local coordinates on the ground (y is the base height).
import { mixHex, PLAIN_BLOB, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, cylZ } from '../shapes';
import { skiff } from './boats';
import { along, bar, block, cross, cut, lathe, net, off, rod, tone, unit } from './handwork';
import { wallLanternInto } from './lanterns';
import { cask } from './stores';
import { SURFACE } from '../surface';
import { cushion, sow, trail } from './blooms';
import { bulbOf, sortOf } from './sorts';

function barrelNear(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number, k = 1): void {
  cask(s, [x, y, z], 0.07 * k, 0.18 * k, vary(palette.wood, rnd), rnd, { staves: 8, hoops: 2 });
}

/** A plain bench against a wall: two boards on two trestles, a rail for the back. */
function benchNear(
  s: ShapeBuilder,
  x: number,
  z: number,
  alongX: boolean,
  rnd: () => number,
  hex: number = palette.wood,
): void {
  const wood = vary(hex, rnd, 0.6);
  const L = 0.2;
  const p = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  // Unpainted slats are grain, a colored bench is painted wood; the legs are dark timber.
  s.surface(hex === palette.wood ? SURFACE.woodGrain : SURFACE.paintedWood);
  for (const c of [-0.026, 0.026])
    bar(s, p(-L, 0.114, c), p(L, 0.114, c), vary(wood, rnd, 0.5), {
      w: 0.046,
      h: 0.017,
      wear: 0.34,
      bow: -0.002,
    });
  bar(s, p(-L + 0.004, 0.198, 0.056), p(L - 0.004, 0.198, 0.056), wood, { w: 0.013, h: 0.046, wear: 0.34 });
  s.surface(SURFACE.woodGrain);
  const o = { w: 0.022, h: 0.022, soft: 0, open: 'ab' } as const;
  // The legs rake, so a foot cut square to its leg starts a hair up, or its heel would be in the ground.
  for (const a of [-L + 0.04, L - 0.04]) {
    bar(s, p(a, 0.0018, -0.052), p(a, 0.106, -0.036), palette.timber, o);
    bar(s, p(a, 0.0018, 0.044), p(a, 0.222, 0.062), palette.timber, { ...o, open: 'a' });
  }
}

function flowerPotNear(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  rnd: () => number,
  bloom?: number,
): void {
  s.surface(SURFACE.terracotta);
  const clay = vary(palette.roofTerracotta, rnd, 0.6);
  s.cylinder(x, z, 0.038, 0.05, y, y + 0.06, clay, 7);
  s.cylinder(x, z, 0.056, 0.058, y + 0.056, y + 0.075, mixHex(clay, 0xffe0c0, 0.14), 7);
  s.surface(SURFACE.plain);
  const blooms = [palette.flowerA, palette.flowerB, palette.flowerC, palette.blossom];
  const hex = bloom ?? blooms[Math.floor(rnd() * blooms.length)]!;
  cushion(s, x, y + 0.066, z, 0.045, 0.06, vary(palette.leaf, rnd));
  // One plant to a pot, a bulb under it, and in some of them something over the side.
  const main = sortOf(hex, 0, rnd());
  sow(s, main, [x, y + 0.064, z], main.tall * (0.72 + 0.16 * rnd()), rnd());
  const bulb = bulbOf(hex, rnd());
  sow(s, bulb, [x, y + 0.064, z], bulb.tall * 0.66, rnd());
  if (rnd() < 0.4) trail(s, [x + 0.02, y + 0.085, z + 0.056], 0.06, hex, x * 97);
}

/** A square hay bale with two twine bands, lying along x or z: a soft block, straw standing off it. */
function hayBaleNear(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  alongX: boolean,
  rnd: () => number,
): void {
  const hx = alongX ? 0.17 : 0.11;
  const hz = alongX ? 0.11 : 0.17;
  s.surface(SURFACE.thatch);
  const c = vary(0xdcbc6a, rnd, 0.8);
  block(s, [x, y + 0.071, z], [hx, 0.071, hz], c, rnd, { soft: 0.022, rough: 0.005, wear: 0.24 });
  s.surface(SURFACE.plain);
  for (const t of [-0.07, 0.07])
    bar(
      s,
      alongX ? [x + t, y + 0.0725, z - hz - 0.002] : [x - hx - 0.002, y + 0.0725, z + t],
      alongX ? [x + t, y + 0.0725, z + hz + 0.002] : [x + hx + 0.002, y + 0.0725, z + t],
      0xa67f42,
      { w: 0.011, h: 0.148, soft: 0 },
    );
  for (let i = 0; i < 9; i++) {
    const [a, b] = [(rnd() - 0.5) * 2, (rnd() - 0.5) * 2];
    const from: V3 = [x + a * hx * 0.9, y + 0.138, z + b * hz * 0.9];
    const to: V3 = [
      from[0] + (rnd() - 0.5) * 0.06,
      from[1] + 0.012 + rnd() * 0.02,
      from[2] + (rnd() - 0.5) * 0.06,
    ];
    const wide: V3 = [from[0] + 0.007, from[1], from[2] + 0.007];
    const h = vary(0xeacf86, rnd, 1.2);
    s.tri(from, wide, to, h, [0, 1, 0]);
    s.tri(from, wide, to, h, [0, -1, 0]);
  }
}

function sawhorseNear(s: ShapeBuilder, x: number, z: number, alongX: boolean, rnd: () => number): void {
  const wood = vary(palette.wood, rnd, 0.6);
  const L = 0.16;
  const P = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  s.surface(SURFACE.woodGrain);
  beam(s, P(-L, 0.2, 0), P(L, 0.2, 0), 0.02, wood);
  for (const a of [-L + 0.03, L - 0.03]) {
    beam(s, P(a, 0.19, 0), P(a, 0, -0.07), 0.012, palette.timber);
    beam(s, P(a, 0.19, 0), P(a, 0, 0.07), 0.012, palette.timber);
  }
}

/** A ladder from a to b, `side` the way its rungs run: two poles split from one, wider at the foot. */
function ladderNear(s: ShapeBuilder, a: V3, b: V3, side: V3): void {
  const w = 0.07;
  const pole = (k: number): [V3, V3] => [off(a, side, k * 1.1), off(b, side, k * 0.86)];
  const [l0, l1] = pole(-w);
  const [r0, r1] = pole(w);
  s.surface(SURFACE.woodGrain);
  const wood = tone(palette.wood, -0.04);
  for (const [p, q] of [
    [l0, l1],
    [r0, r1],
  ] as const)
    rod(s, [p, along(p, q, 0.5), q], 0.0125, wood, {
      sides: 5,
      taper: 0.8,
      tip: tone(wood, 0.14),
      caps: true,
    });
  const n = 5;
  for (let i = 1; i <= n; i++) {
    const t = (i - 0.35) / n;
    rod(s, [along(l0, l1, t), along(r0, r1, t)], 0.0082, tone(wood, 0.24), { sides: 4 });
  }
}

/** A stump with an axe bitten into it and a few split logs around. */
function choppingBlockNear(s: ShapeBuilder, x: number, z: number, rnd: () => number): void {
  s.surface(SURFACE.woodGrain);
  const bark = vary(palette.bark, rnd, 0.5);
  const heart = 0xd9b98a;
  lathe(
    s,
    [
      [0.118, 0, tone(bark, -0.2)],
      [0.1, 0.028, bark],
      [0.09, 0.1, tone(bark, 0.08)],
      [0.092, 0.158, bark],
      [0.083, 0.165, tone(heart, -0.1)],
      [0.036, 0.1655, tone(heart, 0.08)],
      [0, 0.1655, tone(heart, -0.24)],
    ],
    9,
    { x, z },
  );
  // The axe: a haft with a curve to it, the bit buried in the wood.
  rod(
    s,
    [
      [x + 0.012, 0.185, z],
      [x + 0.09, 0.262, z + 0.02],
      [x + 0.176, 0.326, z + 0.044],
    ],
    0.0088,
    palette.wood,
    { sides: 5, taper: 1.2, caps: true },
  );
  s.surface(SURFACE.wroughtIron);
  const iron = palette.metal;
  cut(
    s,
    [
      [-0.014, 0.012],
      [0.022, 0.016],
      [0.022, -0.004],
      [0.004, -0.012],
      [0.014, -0.046],
      [-0.026, -0.046],
      [-0.016, -0.012],
    ],
    [x + 0.006, 0.196, z],
    [0.72, 0.69, 0],
    [-0.69, 0.72, 0],
    0.014,
    iron,
    { edge: tone(iron, 0.4) },
  );
  s.surface(SURFACE.woodGrain);
  // Split billets: a wedge of a log each, bark on its back.
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2;
    const t = rnd() * Math.PI;
    const [px, pz] = [x + Math.cos(a) * 0.2, z + Math.sin(a) * 0.2];
    const pale = vary(0xd2ae78, rnd, 0.6);
    cut(
      s,
      [
        [-0.03, 0],
        [0.03, 0],
        [0.004, 0.036],
      ],
      [px, 0, pz],
      [Math.cos(t), 0, Math.sin(t)],
      [0, 1, 0],
      0.1,
      tone(pale, 0.14),
      { edge: i ? pale : bark },
    );
  }
}

/** A scarecrow: a post and crossbar in an old coat with a straw hat. */
function scarecrowNear(s: ShapeBuilder, x: number, z: number, coat: number): void {
  s.surface(SURFACE.woodGrain);
  rod(
    s,
    [
      [x, 0, z],
      [x + 0.006, 0.6, z],
    ],
    0.017,
    palette.timber,
    { sides: 5 },
  );
  rod(
    s,
    [
      [x - 0.215, 0.43, z],
      [x + 0.21, 0.452, z],
    ],
    0.012,
    palette.timber,
    { sides: 4, caps: true },
  );
  s.surface(SURFACE.cloth);
  // The coat hangs from the bar and flares to its hem, a patch on it; its sleeves droop.
  lathe(
    s,
    [
      [0.108, 0.235, tone(coat, -0.2)],
      [0.092, 0.33, coat],
      [0.074, 0.42, tone(coat, 0.06)],
      [0.05, 0.476, tone(coat, 0.12)],
    ],
    7,
    { x, z },
  );
  for (const d of [-1, 1])
    rod(
      s,
      [
        [x + d * 0.05, 0.45, z],
        [x + d * 0.13, 0.438, z],
        [x + d * 0.198, 0.41, z],
      ],
      0.03,
      coat,
      { sides: 5, taper: 1.24, tip: tone(coat, -0.14) },
    );
  s.quad(
    [x + 0.02, 0.29, z + 0.1],
    [x + 0.066, 0.296, z + 0.092],
    [x + 0.06, 0.342, z + 0.084],
    [x + 0.016, 0.336, z + 0.092],
    tone(palette.mustard, -0.1),
    [0.3, 0.2, 1],
  );
  s.surface(SURFACE.plain);
  // Straw at the cuffs.
  for (const d of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const [y, o] = [0.396 + i * 0.012, (i % 2 ? 1 : -1) * 0.014];
      s.tri(
        [x + d * 0.19, y, z - 0.008],
        [x + d * 0.19, y + 0.012, z + 0.008],
        [x + d * 0.25, y - 0.02, z + o],
        0xe2c574,
        [0, 0, 1],
      );
      s.tri(
        [x + d * 0.19, y, z - 0.008],
        [x + d * 0.19, y + 0.012, z + 0.008],
        [x + d * 0.25, y - 0.02, z + o],
        0xcfae5c,
        [0, 0, -1],
      );
    }
  s.blob(x, 0.535, z, 0.062, 0.066, 0.06, 0xe8d6a8, 1);
  s.surface(SURFACE.thatch);
  // The hat, pulled down on one side.
  lathe(
    s,
    [
      [0.02, 0.572, 0xb8954e],
      [0.128, 0.578, 0xc9a65a],
      [0.13, 0.588, 0xe0c077],
      [0.066, 0.602, 0xd9b96a],
      [0.063, 0.624, palette.accentRed],
      [0.058, 0.63, 0xd9b96a],
      [0.044, 0.668, 0xe3c67e],
      [0, 0.676, 0xe3c67e],
    ],
    9,
    { x: x - 0.02, z, lean: [0.03, 0.05] },
  );
}

/** A small rowboat resting on the ground, bow toward +z (or +x). */
function rowboatNear(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  alongX: boolean,
  hull: number,
  rnd: () => number,
): void {
  skiff(s, x, y, z, alongX, hull, rnd);
}

/** A frame with fish hanging to dry, split and strung by their tails. */
function dryingRackNear(
  s: ShapeBuilder,
  x: number,
  z: number,
  alongX: boolean,
  fish: number,
  rnd: () => number,
): void {
  const L = 0.32;
  const P = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  s.surface(SURFACE.woodGrain);
  for (const a of [-L, L]) {
    rod(s, [P(a, 0, -0.07), P(a, 0.44, 0.012)], 0.0135, palette.timber, { sides: 4, taper: 0.8 });
    rod(s, [P(a, 0, 0.07), P(a, 0.44, -0.012)], 0.0135, palette.timber, { sides: 4, taper: 0.8 });
  }
  rod(s, [P(-L - 0.05, 0.41, 0), P(0, 0.402, 0), P(L + 0.05, 0.41, 0)], 0.0105, palette.wood, {
    sides: 4,
    caps: true,
  });
  const across: V3 = alongX ? [1, 0, 0] : [0, 0, 1];
  for (let i = 0; i < fish; i++) {
    const a = -L + 0.07 + ((2 * L - 0.14) * i) / Math.max(1, fish - 1);
    const tilt = (rnd() - 0.5) * 0.24;
    const silver = vary(0x9fb4bd, rnd, 0.8);
    const long = 0.13 + rnd() * 0.02;
    s.surface(SURFACE.plain);
    hungFish(s, P(a, 0.4, 0), across, long, silver, tilt);
  }
}

/** A split fish hung by its tail from `p`, flat along `across`, `long` from the pole to its nose. */
export function hungFish(s: ShapeBuilder, p: V3, across: V3, long: number, silver: number, tilt = 0): void {
  cut(
    s,
    [
      [-0.021, -0.012],
      [0, -0.028],
      [0.021, -0.012],
      [0.005, -0.036],
      [0.021, -0.072],
      [0.017, -long * 0.82],
      [0, -long],
      [-0.017, -long * 0.82],
      [-0.021, -0.072],
      [-0.005, -0.036],
    ],
    p,
    across,
    unit([across[0] * tilt, 1, across[2] * tilt]),
    0.012,
    silver,
    { edge: tone(silver, 0.4), back: tone(silver, -0.16) },
  );
  // Its pale belly, the line of its gill and an eye, painted on both sides.
  const up = unit([across[0] * tilt, 1, across[2] * tilt]);
  const n = unit(cross(across, up));
  for (const k of [1, -1]) {
    const at = (a: number, y: number, lift = 0.0066): V3 => off(off(off(p, across, a), up, y), n, k * lift);
    const face: V3 = [n[0] * k, n[1] * k, n[2] * k];
    const pale = tone(silver, 0.46);
    s.tri(at(0.018, -0.07), at(0.004, -0.058), at(0.0145, -long * 0.82), pale, face);
    s.tri(at(0.004, -0.058), at(0.003, -long * 0.84), at(0.0145, -long * 0.82), pale, face);
    const g = -long * 0.79;
    s.quad(
      at(-0.015, g),
      at(0.013, g - 0.004),
      at(0.011, g - 0.0075),
      at(-0.014, g - 0.0035),
      0x5d7480,
      face,
    );
    s.quad(
      at(-0.0065, -long * 0.9, 0.007),
      at(-0.001, -long * 0.9, 0.007),
      at(-0.001, -long * 0.9 + 0.0055, 0.007),
      at(-0.0065, -long * 0.9 + 0.0055, 0.007),
      0x2c2a30,
      face,
    );
  }
}

/** Two poles with a net draped between them, one corner let go, a few corks on the hem. */
function netFrameNear(s: ShapeBuilder, x: number, z: number, alongX: boolean): void {
  const L = 0.24;
  const P = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  s.surface(SURFACE.woodGrain);
  for (const a of [-L, L])
    rod(s, [P(a, 0, 0), P(a * 0.97, 0.47, 0)], 0.0135, palette.timber, { sides: 5, taper: 0.8, caps: true });
  rod(s, [P(-L - 0.03, 0.44, 0), P(L + 0.03, 0.434, 0)], 0.0095, palette.timber, { sides: 4 });
  s.surface(SURFACE.plain);
  // It hangs in bights from its ties and stands off a little at the foot.
  const at = (u: number, v: number): V3 => {
    const a = -L + 0.02 + (2 * L - 0.04) * u;
    const bight = 0.022 * Math.sin(Math.PI * ((u * 3) % 1));
    const foot = 0.12 + 0.05 * u;
    return P(
      a * (1 - 0.14 * v),
      0.43 - bight * (1 - v) - (0.43 - foot) * v,
      0.006 + 0.06 * v * v + 0.016 * Math.sin(u * 9) * v,
    );
  };
  net(s, 6, 4, at, 0x6f7f74);
  for (const u of [0.08, 0.36, 0.64, 0.92]) {
    const c = at(u, 1);
    lathe(
      s,
      [
        [0, c[1] - 0.018, 0xc9764f],
        [0.018, c[1] - 0.008, 0xc9764f],
        [0.018, c[1] + 0.008, palette.white],
        [0, c[1] + 0.018, 0xc9764f],
      ],
      6,
      { x: c[0], z: c[2] },
    );
  }
}

/** A wicker fish trap: hoops of withy with a throat at one end and a tail at the other. */
function trapNear(s: ShapeBuilder, x: number, z: number, alongX: boolean): void {
  s.surface(SURFACE.woodGrain);
  const P = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  const n = 8;
  const ring = (a: number, r: number, j: number): V3 => {
    const t = (j / n) * Math.PI * 2;
    return P(a, 0.062 + Math.sin(t) * r, Math.cos(t) * r);
  };
  const cane = 0xa8794a;
  const shape = [
    [-0.13, 0.026],
    [-0.09, 0.05],
    [-0.02, 0.06],
    [0.06, 0.058],
    [0.1, 0.061],
  ] as const;
  for (let k = 0; k + 1 < shape.length; k++)
    for (let j = 0; j < n; j++) {
      const [[a, ra], [b, rb]] = [shape[k]!, shape[k + 1]!];
      const t = ((j + 0.5) / n) * Math.PI * 2;
      const o = P(0, Math.sin(t), Math.cos(t));
      s.quad(
        ring(a, ra, j),
        ring(b, rb, j),
        ring(b, rb, j + 1),
        ring(a, ra, j + 1),
        tone(cane, (j + k) % 2 ? 0.12 : -0.16),
        [o[0] - x, Math.sin(t), o[2] - z],
      );
    }
  const mouth = P(1, 0, 0);
  const out: V3 = [mouth[0] - x, 0, mouth[2] - z];
  for (let j = 0; j < n; j++) {
    s.quad(
      ring(0.1, 0.066, j),
      ring(0.1, 0.066, j + 1),
      ring(0.102, 0.048, j + 1),
      ring(0.102, 0.048, j),
      tone(cane, 0.26),
      out,
    );
    s.quad(
      ring(0.102, 0.048, j),
      ring(0.102, 0.048, j + 1),
      ring(0.04, 0.018, j + 1),
      ring(0.04, 0.018, j),
      tone(cane, -0.4),
      out,
    );
  }
}

function birdBoxNear(s: ShapeBuilder, x: number, z: number, hex: number): void {
  s.surface(SURFACE.woodGrain);
  rod(
    s,
    [
      [x, 0, z],
      [x + 0.004, 0.53, z],
    ],
    0.0135,
    palette.timber,
    { sides: 5, taper: 0.86 },
  );
  s.surface(SURFACE.paintedWood);
  // A front cut to its gable, two sides and a floor that sticks out.
  for (const d of [-1, 1])
    cut(
      s,
      [
        [-0.047, 0.522],
        [0.047, 0.522],
        [0.047, 0.618],
        [0, 0.668],
        [-0.047, 0.618],
      ],
      [x, 0, z + d * 0.04],
      [1, 0, 0],
      [0, 1, 0],
      0.009,
      d > 0 ? tone(hex, 0.1) : hex,
    );
  for (const d of [-1, 1])
    s.quad(
      [x + d * 0.046, 0.522, z - 0.04],
      [x + d * 0.046, 0.522, z + 0.04],
      [x + d * 0.046, 0.618, z + 0.04],
      [x + d * 0.046, 0.618, z - 0.04],
      tone(hex, -0.08),
      [d, 0, 0],
    );
  s.surface(SURFACE.woodGrain);
  bar(s, [x, 0.518, z - 0.054], [x, 0.518, z + 0.062], palette.wood, { w: 0.112, h: 0.01, wear: 0.36 });
  const tile = palette.roofTerracotta;
  for (const d of [-1, 1]) {
    const [e, r] = [
      [x + d * 0.068, 0.606],
      [x - d * 0.004, 0.686],
    ] as const;
    s.surface(SURFACE.terracotta);
    s.quad(
      [e[0], e[1], z - 0.062],
      [e[0], e[1], z + 0.066],
      [r[0], r[1], z + 0.066],
      [r[0], r[1], z - 0.062],
      d > 0 ? tone(tile, 0.12) : tile,
      [d, 0.8, 0],
    );
    s.quad(
      [e[0], e[1] - 0.009, z - 0.062],
      [e[0], e[1] - 0.009, z + 0.066],
      [e[0], e[1], z + 0.066],
      [e[0], e[1], z - 0.062],
      tone(tile, 0.3),
      [d, 0, 0],
    );
    for (const f of [-0.062, 0.066])
      s.quad(
        [e[0], e[1] - 0.009, z + f],
        [e[0], e[1], z + f],
        [r[0], r[1], z + f],
        [r[0], r[1] - 0.009, z + f],
        tone(tile, 0.22),
        [0, 0, f],
      );
  }
  s.surface(SURFACE.plain);
  const front = z + 0.0452;
  for (let j = 0; j < 7; j++) {
    const [a, b] = [(j / 7) * Math.PI * 2, ((j + 1) / 7) * Math.PI * 2];
    s.tri(
      [x, 0.592, front],
      [x + Math.cos(a) * 0.017, 0.592 + Math.sin(a) * 0.017, front],
      [x + Math.cos(b) * 0.017, 0.592 + Math.sin(b) * 0.017, front],
      palette.ink,
      [0, 0, 1],
    );
  }
  rod(
    s,
    [
      [x, 0.558, z + 0.044],
      [x, 0.558, z + 0.07],
    ],
    0.0042,
    palette.wood,
    { sides: 4, caps: true },
  );
}

function wateringCanNear(s: ShapeBuilder, x: number, y: number, z: number): void {
  s.surface(SURFACE.wroughtIron);
  const c = palette.teal;
  lathe(
    s,
    [
      [0.036, y, tone(c, -0.2)],
      [0.036, y + 0.05, c],
      [0.034, y + 0.054, tone(c, 0.3)],
      [0.024, y + 0.062, c],
      [0.0225, y + 0.05, tone(c, -0.5)],
      [0, y + 0.05, tone(c, -0.5)],
    ],
    8,
    { x, z },
  );
  // The spout with its rose, and a handle over the top and down the back.
  rod(
    s,
    [
      [x + 0.032, y + 0.014, z],
      [x + 0.066, y + 0.034, z],
      [x + 0.094, y + 0.074, z],
    ],
    0.0066,
    c,
    { sides: 5, taper: 0.8 },
  );
  rod(
    s,
    [
      [x + 0.09, y + 0.07, z],
      [x + 0.104, y + 0.088, z],
    ],
    0.007,
    tone(c, 0.24),
    { sides: 6, taper: 2, caps: true },
  );
  rod(
    s,
    [
      [x + 0.022, y + 0.058, z],
      [x + 0.004, y + 0.088, z],
      [x - 0.03, y + 0.084, z],
      [x - 0.05, y + 0.05, z],
      [x - 0.034, y + 0.02, z],
    ],
    0.0044,
    tone(c, 0.1),
    { sides: 4 },
  );
}

/** How high a yard's shoulder and its crown stand over the turf, which its rim meets (tiles). */
const YARD = { shoulder: 0.0065, crown: 0.008 } as const;
/** Pieces the rim of a yard goes round it in: one each quarter of a tile, up to so many. */
const YARD_STEP = 0.26;
const YARD_PIECES = 22;
/** The turf a yard's edge is scuffed into. */
const SCUFFED = 0x9aa05e;

/**
 * Worked ground: packed earth, gravel, chips. It is a low crown that runs out into the turf, scuffed green at
 * its rim, which wanders in bays and tongues: no yard is a rug with cut corners. (In snow it sinks and the
 * ground's own snow lies over it: materials.ts, `KIT_SINK_VERTEX`.) From far off it is one flat fan of a
 * dozen, and wanders all the same.
 */
function groundPatchNear(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  hex: number,
  rnd: () => number,
): void {
  // Eight shades, as it always drew, so that what is drawn after a yard keeps its own luck.
  const shades = Array.from({ length: 8 }, () => vary(hex, rnd, 0.4));
  const seed = (shades[0]! % 997) * 0.37;
  const w = x1 - x0;
  const d = z1 - z0;
  const band = Math.min(0.2, w * 0.24, d * 0.24);
  const round = 2 * (w + d) - 8 * band;
  const step = Math.max(YARD_STEP, round / (s.low ? 8 : YARD_PIECES));
  // Once round the yard: where on its edge, and the way out from there. A side is an even number of pieces.
  const walk: { x: number; z: number; ox: number; oz: number }[] = [];
  const side = (ax: number, az: number, bx: number, bz: number, ox: number, oz: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step / 2)) * 2;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      walk.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, ox, oz });
    }
  };
  // (Each side stops a band short of the corner, which the next one cuts: no two of them cross inside it.)
  side(x0 + band, z0, x1 - band, z0, 0, -1);
  side(x1, z0 + band, x1, z1 - band, 1, 0);
  side(x1 - band, z1, x0 + band, z1, 0, 1);
  side(x0, z1 - band, x0, z0 + band, -1, 0);
  const wander = (x: number, z: number): number =>
    0.05 * Math.sin(x * 5.3 + z * 4.1 + seed) +
    0.034 * Math.sin(x * 11.9 - z * 9.7 + seed * 1.7) +
    0.018 * Math.sin(x * 27.1 + z * 23.3 + seed * 2.3);
  // Never past the lot's own ground: the next tile may lie at another height.
  const out = walk.map((p) => Math.min(0.045, wander(p.x, p.z) - 0.02));
  const at = (i: number, inward: number, y: number): V3 => {
    const p = walk[i]!;
    return [p.x + p.ox * (out[i]! - inward), y, p.z + p.oz * (out[i]! - inward)];
  };
  const c: V3 = [(x0 + x1) / 2, YARD.crown, (z0 + z1) / 2];
  const up: V3 = [0, 1, 0];
  const n = walk.length;
  const shade = (i: number): number => shades[Math.floor(((i % n) * 8) / n)]!;
  if (s.low) {
    for (let i = 0; i < n; i++)
      s.tri(c, at(i, band * 0.3, YARD.crown), at((i + 1) % n, band * 0.3, YARD.crown), shade(i), up);
    return;
  }
  // The rim's points two to one of the shoulder's: the rim is what wanders.
  for (let i = 0; i < n; i += 2) {
    const j = (i + 1) % n;
    const k = (i + 2) % n;
    const [a, b] = [shade(i), shade(k)];
    const edge = (of: number): number => mixHex(shade(of), SCUFFED, 0.42);
    const [si, sk] = [at(i, band, YARD.shoulder), at(k, band, YARD.shoulder)];
    const [ri, rj, rk] = [at(i, 0, 0), at(j, 0, 0), at(k, 0, 0)];
    s.triN(c, si, sk, up, shades[0]!, a, b);
    s.triN(si, ri, rj, up, a, edge(i), edge(j));
    s.triN(si, rj, sk, up, a, edge(j), b);
    s.triN(sk, rj, rk, up, b, edge(j), edge(k));
  }
}

/** A woven wattle fence along a line: stakes, and wands woven in and out of them. */
function wattleNear(s: ShapeBuilder, a: [number, number], b: [number, number], rnd: () => number): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  const n = Math.max(2, Math.round(len / 0.25));
  const [nx, nz] = [-dz / (len || 1), dx / (len || 1)];
  s.surface(SURFACE.woodGrain);
  const at = (i: number, y: number, o: number): V3 => {
    const t = Math.min(1, Math.max(0, i / n));
    return [a[0] + dx * t + nx * o, y, a[1] + dz * t + nz * o];
  };
  for (let i = 0; i <= n; i++) {
    const h = 0.2 + rnd() * 0.024;
    rod(
      s,
      [at(i, 0, 0), at(i + (rnd() - 0.5) * 0.08, h, (rnd() - 0.5) * 0.014)],
      0.0115,
      tone(palette.timber, 0.1),
      { sides: 4, taper: 0.84, caps: true },
    );
  }
  const hazel = [0x9a7a52, 0x84654a, 0xae8d60, 0x937049];
  for (let r = 0; r < 4; r++) {
    const y = 0.04 + r * 0.038;
    const path = Array.from({ length: n + 1 }, (_, i) =>
      at(i, y + (rnd() - 0.5) * 0.008, ((i + r) % 2 ? 1 : -1) * 0.013),
    );
    rod(s, r % 2 ? path.reverse() : path, 0.0198, vary(hazel[r % 4]!, rnd, 1), { sides: 3, taper: 0.8 });
  }
}

/** A picket fence run (low, painted): pales cut to a point on a rail, a taller post every fifth. */
function picketNear(s: ShapeBuilder, a: [number, number], b: [number, number], hex: number): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz) || 1;
  const n = Math.max(2, Math.round(len / 0.1));
  const [ux, uz] = [dx / len, dz / len];
  const f: V3 = [-uz, 0, ux];
  s.surface(SURFACE.paintedWood);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const post = i === 0 || i === n || i % 5 === 0;
    const [w, h, d] = post ? [0.017, 0.222, 0.013] : [0.0145, 0.196, 0.006];
    const c = tone(hex, post ? -0.08 : (i % 3) * 0.04);
    const q = (k: number, y: number, o: number): V3 => [
      a[0] + dx * t + ux * k + f[0] * o,
      y,
      a[1] + dz * t + uz * k + f[2] * o,
    ];
    for (const o of [d, -d]) {
      const face: V3 = [f[0] * o, 0, f[2] * o];
      s.quad(q(-w, 0, o), q(w, 0, o), q(w, h - 0.02, o), q(-w, h - 0.02, o), c, face);
      s.tri(q(-w, h - 0.02, o), q(w, h - 0.02, o), q(0, h, o * 0.5), tone(c, 0.12), face);
    }
    for (const k of [-w, w])
      s.quad(q(k, 0, -d), q(k, 0, d), q(k, h - 0.02, d), q(k, h - 0.02, -d), tone(c, 0.2), [
        ux * k,
        0,
        uz * k,
      ]);
  }
  bar(s, [a[0], 0.138, a[1]], [b[0], 0.138, b[1]], tone(hex, -0.1), {
    w: 0.014,
    h: 0.02,
    wear: 0.24,
    open: 'ab',
  });
  bar(s, [a[0], 0.056, a[1]], [b[0], 0.056, b[1]], tone(hex, -0.12), {
    w: 0.014,
    h: 0.018,
    wear: 0.24,
    open: 'ab',
  });
}

/** A sapling in the nursery: a stem and a small cone or puff of leaves. */
function saplingNear(
  s: ShapeBuilder,
  x: number,
  z: number,
  h: number,
  rnd: () => number,
  pine: boolean,
): void {
  s.surface(SURFACE.plain);
  beam(s, [x, 0.04, z], [x, 0.04 + h * 0.5, z], 0.006, palette.bark);
  if (pine) s.cylinder(x, z, h * 0.32, 0, 0.04 + h * 0.25, 0.04 + h, vary(palette.pine, rnd, 0.8), 5);
  else s.blob(x, 0.04 + h * 0.7, z, h * 0.3, h * 0.32, h * 0.3, vary(palette.birchLeaf, rnd, 0.8), 0);
}

/** A rooster weathervane on a short spike: the cardinal arms, and a cock cut out of sheet copper. */
function weathervaneNear(s: ShapeBuilder, x: number, y: number, z: number): void {
  s.surface(SURFACE.wroughtIron);
  const iron = palette.metal;
  rod(
    s,
    [
      [x, y, z],
      [x, y + 0.27, z],
    ],
    0.0076,
    iron,
    { sides: 5, taper: 0.6 },
  );
  for (const [ex, ez] of [
    [0.074, 0],
    [0, 0.074],
  ] as const) {
    rod(
      s,
      [
        [x - ex, y + 0.16, z - ez],
        [x + ex, y + 0.16, z + ez],
      ],
      0.0036,
      iron,
      { sides: 4 },
    );
    for (const d of [-1, 1])
      s.blob(x + ex * d, y + 0.16, z + ez * d, 0.009, 0.009, 0.009, palette.mustard, 0, PLAIN_BLOB);
  }
  lathe(
    s,
    [
      [0.006, y + 0.146, iron],
      [0.0155, y + 0.16, tone(iron, 0.2)],
      [0.006, y + 0.174, iron],
    ],
    6,
    { x, z },
  );
  cock(s, [x, y + 0.236, z], [1, 0, 0], 0.115, palette.ink);
}

/** A cock's outline, tail behind him and his comb up, for a sheet cut to stand in the wind. */
export function cock(s: ShapeBuilder, foot: V3, along: V3, size: number, hex: number): void {
  const k = size;
  cut(
    s,
    [
      [-0.1, 0],
      [0.1, 0],
      [0.32, 0.16],
      [0.46, 0.44],
      [0.45, 0.72],
      [0.58, 0.76],
      [0.72, 0.7],
      [0.6, 0.86],
      [0.58, 1.02],
      [0.48, 0.96],
      [0.4, 1.06],
      [0.32, 0.92],
      [0.24, 0.66],
      [0.06, 0.48],
      [-0.2, 0.5],
      [-0.34, 0.74],
      [-0.6, 0.92],
      [-0.82, 0.78],
      [-0.7, 0.62],
      [-0.86, 0.52],
      [-0.66, 0.42],
      [-0.72, 0.26],
      [-0.42, 0.14],
    ].map(([a, b]) => [a! * k, b! * k] as const),
    foot,
    along,
    [0, 1, 0],
    k * 0.08,
    hex,
    { edge: tone(hex, 0.34) },
  );
}

/** Split firewood stacked against something, along x or z. */
function firewoodNear(
  s: ShapeBuilder,
  x: number,
  z: number,
  alongX: boolean,
  rows: number,
  rnd: () => number,
): void {
  const r = 0.035;
  s.surface(SURFACE.woodGrain);
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < 6; i++) {
      const a = -0.2 + i * 0.075 + (row % 2) * 0.035;
      const y = r + row * r * 1.8;
      if (alongX)
        cylZ(s, z - 0.09, z + 0.09, x + a, y, r, vary(palette.bark, rnd, 0.8), 5, vary(0xd9b98a, rnd, 0.5));
      else
        cylX(s, x - 0.09, x + 0.09, y, z + a, r, vary(palette.bark, rnd, 0.8), 5, vary(0xd9b98a, rnd, 0.5));
    }
  }
}

/** A milk churn: a tin with shoulders, a domed lid, and a handle on either side. */
function milkChurnNear(s: ShapeBuilder, x: number, z: number): void {
  s.surface(SURFACE.wroughtIron);
  const tin = 0xb9bdc0;
  lathe(
    s,
    [
      [0.047, 0, tone(tin, -0.24)],
      [0.047, 0.012, tone(tin, 0.2)],
      [0.044, 0.02, tin],
      [0.044, 0.104, tone(tin, 0.06)],
      [0.026, 0.138, tin],
      [0.027, 0.152, tone(tin, 0.24)],
      [0.033, 0.156, tone(tin, -0.1)],
      [0.032, 0.168, tin],
      [0, 0.18, tone(tin, 0.24)],
    ],
    8,
    { x, z },
  );
  for (const d of [-1, 1])
    rod(
      s,
      [
        [x + d * 0.03, 0.146, z],
        [x + d * 0.056, 0.144, z],
        [x + d * 0.056, 0.108, z],
        [x + d * 0.042, 0.098, z],
      ],
      0.0042,
      tone(tin, -0.24),
      { sides: 3 },
    );
}

/**
 * Props are near-only detail on a building: at the low level they run silently (so random
 * draws match the high level) and draw nothing. Decor kits build at the high level and keep them.
 */
function quiet<A extends unknown[], R>(fn: (s: ShapeBuilder, ...a: A) => R): (s: ShapeBuilder, ...a: A) => R {
  return (s, ...a) => {
    let r!: R;
    // A prop sets its own surface ids and leaves the caller's as it found it.
    const was = s.currentSurface;
    s.nearOnly(() => {
      r = fn(s, ...a);
    });
    s.surface(was);
    return r;
  };
}

export const barrel = quiet(barrelNear);
export const bench = quiet(benchNear);
export const flowerPot = quiet(flowerPotNear);
export const hayBale = quiet(hayBaleNear);
export const sawhorse = quiet(sawhorseNear);
export const ladder = quiet(ladderNear);
export const choppingBlock = quiet(choppingBlockNear);
export const scarecrow = quiet(scarecrowNear);
export const rowboat = quiet(rowboatNear);
export const dryingRack = quiet(dryingRackNear);
export const netFrame = quiet(netFrameNear);
export const trap = quiet(trapNear);
export const birdBox = quiet(birdBoxNear);
export const wateringCan = quiet(wateringCanNear);
/** Yards stay at the far level (they color the ground, so dropping them would pop). */
export function groundPatch(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  hex: number,
  rnd: () => number,
): void {
  const was = s.currentSurface;
  s.essential(() => {
    s.surface(SURFACE.dirt);
    groundPatchNear(s, x0, z0, x1, z1, hex, rnd);
  });
  s.surface(was);
}
export const wattle = quiet(wattleNear);
export const picket = quiet(picketNear);
export const sapling = quiet(saplingNear);
export const weathervane = quiet(weathervaneNear);
/** A lantern on a wall bracket (lanterns.ts); returns the flame's place for the night's lights. */
export const wallLantern = quiet(wallLanternInto);
export const firewood = quiet(firewoodNear);
export const milkChurn = quiet(milkChurnNear);
