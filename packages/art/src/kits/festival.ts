// Festival pieces (docs/spec/12-hearth.md, Festivals): a bonfire in a ring of stones, bunting
// on poles, a stage with a striped canopy, a stall with a striped awning, a long table with benches,
// and a flower arch; plus the circus tent and its wagons, and the festival's festoon lanterns, which
// the renderer places itself. Decor is centered on the origin (linear pieces run along +x across
// one tile). Every face carries its surface id; the far level keeps the outline and the colors.
import { mixHex, seeded, ShapeBuilder, vary, type V3, PLAIN_BLOB } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { climber } from './blooms';
import { farBox, farCylinder } from './decorFar';
import { laidLogs, ringOfStones } from './fires';
import { bar, cut, globe, lathe, rod, sheet, tone } from './handwork';
import { clothOf, faded, flameBox, restOf } from './lamplight';
import { smallLantern } from './lanterns';
import { awning } from './stalls';
import { FLOWERS } from './style';
import type { Kit, KitBuildOptions } from './types';

/** Bunting and canopy colors: soft, sunny, never neon. */
export const FESTIVAL_COLORS: readonly number[] = [
  0xe9707a, 0xf3d35b, 0x8fb8d9, 0x9cc38a, 0xf4ecdd, 0xd99a5e,
];

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');

/** A sagging string of little triangular flags from a to b; `fade` washes them toward the paper. */
export function buntingRun(
  s: ShapeBuilder,
  a: V3,
  b: V3,
  n: number,
  rnd: () => number,
  sag = 0.08,
  fade = false,
): void {
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const dip = 4 * t * (1 - t) * sag;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - dip, a[2] + (b[2] - a[2]) * t]);
  }
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.004, 0xf4ecdd);
  s.surface(SURFACE.flags);
  const off = Math.floor(rnd() * FESTIVAL_COLORS.length);
  s.nearOnly(() => {
    for (let i = 0; i < n; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      const m: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.075, (p[2] + q[2]) / 2];
      const flag = FESTIVAL_COLORS[(i + off) % FESTIVAL_COLORS.length]!;
      // Faded bunting has lost a flag here and there to the weather.
      if (fade && i % 3 === 1) continue;
      const hex = fade ? faded(flag) : flag;
      // Two faces back to back, so a flag reads from both sides.
      const dx = q[0] - p[0];
      const dz = q[2] - p[2];
      const n0: V3 = [-dz, 0, dx];
      const n1: V3 = [dz, 0, -dx];
      const pa: V3 = [p[0] + dx * 0.12, p[1], p[2] + dz * 0.12];
      const qa: V3 = [q[0] - dx * 0.12, q[1], q[2] - dz * 0.12];
      s.tri(pa, qa, m, hex, n0);
      s.tri(pa, qa, m, hex, n1);
    }
  });
  s.surface(SURFACE.plain);
}

const TAU = Math.PI * 2;

/** Where the bonfire's flames sit (the festival effects draw them, lit). */
export const BONFIRE_FLAME: V3 = [0, 0.04, 0];

// --- Bunting ------------------------------------------------------------------------------------

export const bunting: Kit = {
  id: 'bunting',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 79);
    const s = builder(opts);
    // Poles at both ends (a run shares them, overlapping), ribboned tops, flags between.
    s.surface(SURFACE.timber);
    for (const x of [-0.47, 0.47]) {
      s.cylinder(x, 0, 0.02, 0.016, 0, 0.82, palette.timber, 6);
      s.surface(SURFACE.plain);
      s.blob(x, 0.84, 0, 0.022, 0.022, 0.022, clothOf(palette.mustard, opts), 0);
      s.surface(SURFACE.timber);
    }
    // Resting `faded` (no cloth this season), the flags are washed toward the paper and hang
    // a little slacker.
    const fade = restOf(opts) === 'faded';
    buntingRun(s, [-0.47, 0.78, 0], [0.47, 0.78, 0], 7, rnd, fade ? 0.13 : 0.1, fade);
    s.levels(
      () => {},
      () => {
        // Far off the flags read as a soft band of color.
        s.surface(SURFACE.flags);
        s.box(-0.45, 0.62, -0.004, 0.45, 0.72, 0.004, clothOf(FESTIVAL_COLORS[0]!, opts));
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

// --- Stage --------------------------------------------------------------------------------------

/**
 * The festival's stage: boards on trestles with a swag along their edge, two steps up, a backcloth hung in
 * folds with a sun painted on the flat of it, curtains tied back at the front posts, and a striped canopy
 * over the lot. Resting `faded` (no cloth this season) all its cloth is washed toward the paper.
 */
export const festivalStage: Kit = {
  id: 'festival-stage',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 83);
    const s = builder(opts);
    const W = 0.5;
    const D = 0.36;
    const deck = 0.16;
    const top = deck + 0.55;
    const ridge = top + 0.16;
    const rose = clothOf(vary(0xe9707a, rnd, 0.3), opts);
    const cream = clothOf(0xf6eeda, opts);
    const night = clothOf(vary(0x4f6485, rnd, 0.3), opts);
    const gold = clothOf(palette.mustard, opts);
    const wood = vary(palette.wood, rnd, 0.5);
    const posts = [
      [-W + 0.03, -D + 0.03],
      [W - 0.03, -D + 0.03],
      [-W + 0.03, D - 0.03],
      [W - 0.03, D - 0.03],
    ] as const;
    s.levels(
      () => {
        // The trestles: legs in pairs, braced, with a beam over each row.
        s.surface(SURFACE.woodGrain);
        const under = tone(wood, -0.24);
        for (const z of [-D + 0.05, 0, D - 0.05]) {
          bar(s, [-W + 0.02, 0.119, z], [W - 0.02, 0.119, z], under, { w: 0.032, h: 0.036, soft: 0.2 });
          for (const x of [-W + 0.06, -0.17, 0.17, W - 0.06])
            bar(s, [x, 0, z], [x, 0.104, z], under, {
              w: 0.034,
              h: 0.034,
              up: [0, 0, 1],
              soft: 0,
              open: 'ab',
            });
        }
        for (const [a, b] of [
          [-W + 0.06, -0.17],
          [W - 0.06, 0.17],
        ] as const)
          bar(s, [a, 0.02, D - 0.03], [b, 0.1, D - 0.03], under, { w: 0.012, h: 0.024, soft: 0 });
        const N = 11;
        for (let i = 0; i < N; i++) {
          const x = -W + ((i + 0.5) / N) * 2 * W;
          const [a, b] = [rnd() * 0.014, rnd() * 0.016];
          bar(s, [x, deck - 0.0115, -D - a], [x, deck - 0.0115, D + b], vary(wood, rnd, 1), {
            w: (2 * W) / N - 0.004,
            h: 0.023,
            wear: 0.32,
            end: mixHex(wood, 0xf2d3a0, 0.45),
          });
        }
        // Two treads let into a pair of strings.
        for (const x of [-0.13, 0.13])
          cut(
            s,
            [
              [0, 0],
              [0.13, 0],
              [0.13, 0.034],
              [0.066, 0.036],
              [0.064, 0.088],
              [0, 0.09],
            ],
            [x, 0, D + 0.012],
            [0, 0, 1],
            [0, 1, 0],
            0.02,
            tone(wood, -0.14),
          );
        for (const [y, z] of [
          [0.1, 0.044],
          [0.046, 0.108],
        ] as const)
          bar(s, [-0.165, y, D + z], [0.165, y, D + z], vary(wood, rnd, 1), { w: 0.07, h: 0.018, wear: 0.4 });
        // The swag along the edge of the boards, caught up in five places, a rosette at each.
        s.surface(SURFACE.cloth);
        const swags = 4;
        for (let i = 0; i < swags; i++) {
          const x0 = -W + (i / swags) * 2 * W;
          const wide = (2 * W) / swags;
          sheet(
            s,
            6,
            2,
            (u, v) => {
              const sag = Math.sin(Math.PI * u);
              return [
                x0 + u * wide,
                deck - 0.012 - 0.02 * sag - v * (0.022 + 0.042 * sag),
                D + 0.02 + 0.012 * sag * (0.4 + v),
              ];
            },
            (_, v) => (v < 0.5 ? rose : tone(rose, 0.16)),
          );
        }
        s.surface(SURFACE.plain);
        for (let i = 0; i <= swags; i++) {
          const x = -W + (i / swags) * 2 * W;
          globe(s, x, deck - 0.018, D + 0.027, 0.0165, 0.9, gold, tone(gold, 0.4), 7);
        }
        // The backcloth, in folds but for the middle, where the sun is.
        s.surface(SURFACE.cloth);
        const [cy, cz] = [deck + 0.24, -D + 0.05];
        const fold = (u: number, v: number): number =>
          Math.sin(u * 47) * 0.014 * Math.min(1, Math.abs(u - 0.5) * 3.4) ** 2 * (0.5 + 0.5 * v);
        sheet(
          s,
          22,
          3,
          (u, v) => [-W + 0.035 + u * (2 * W - 0.07), top - 0.045 - v * (top - deck - 0.05), cz + fold(u, v)],
          (u, v) =>
            tone(
              night,
              (Math.cos(u * 47) > 0 ? 0.09 : -0.09) * (Math.abs(u - 0.5) > 0.14 ? 1 : 0) - v * 0.06,
            ),
        );
        s.surface(SURFACE.plain);
        const M = 14;
        const on = (a: number, r: number, k = 0.004): V3 => [Math.cos(a) * r, cy + Math.sin(a) * r, cz + k];
        for (let i = 0; i < M; i++) {
          const [a, b] = [(i / M) * TAU, ((i + 1) / M) * TAU];
          s.tri(on(a, 0.083), on(b, 0.083), on(0, 0, 0.007), i % 2 ? gold : tone(gold, 0.08), [0, 0, 1]);
          // Its rays, long and short, each a little flame.
          const [m, long] = [(a + b) / 2, i % 2 ? 0.142 : 0.172];
          s.tri(on(m - 0.15, 0.095), on(m + 0.15, 0.095), on(m + 0.05, long), gold, [0, 0, 1]);
        }
        // A face on it, asleep: two eyes shut and half a smile.
        const line = (path: readonly (readonly [number, number])[]): void =>
          rod(
            s,
            path.map(([x, y]): V3 => [x, cy + y, cz + 0.0085]),
            0.0036,
            clothOf(0x8a5a3a, opts),
            { sides: 3 },
          );
        for (const k of [-1, 1])
          line([
            [k * 0.046, 0.022],
            [k * 0.032, 0.013],
            [k * 0.016, 0.02],
          ]);
        line([
          [-0.026, -0.024],
          [-0.004, -0.036],
          [0.024, -0.028],
          [0.032, -0.018],
        ]);
        // The posts, turned, a ring at their foot and one under the canopy.
        s.surface(SURFACE.paintedWood);
        const paint = clothOf(0xf1e6cf, opts);
        for (const [x, z] of posts)
          lathe(
            s,
            [
              [0.026, deck, paint],
              [0.026, deck + 0.05, tone(paint, 0.1)],
              [0.018, deck + 0.066, gold],
              [0.0155, deck + 0.09, paint],
              [0.0175, deck + 0.3, tone(paint, 0.06)],
              [0.015, top - 0.07, paint],
              [0.025, top - 0.05, gold],
              [0.018, top - 0.034, paint],
              [0.018, top + 0.004, paint],
            ],
            8,
            { x, z },
          );
        // Curtains, tied back at the front posts.
        s.surface(SURFACE.cloth);
        for (const k of [-1, 1]) {
          const tie = 0.6;
          const wide = (v: number): number =>
            v < tie ? 0.17 - 0.125 * (v / tie) ** 1.6 : 0.045 + 0.04 * ((v - tie) / (1 - tie));
          sheet(
            s,
            7,
            7,
            (u, v) => [
              k * (W - 0.052 - u * wide(v)),
              top - 0.022 - v * (top - deck - 0.035),
              D - 0.02 + Math.sin(u * 15) * 0.011 * (0.55 + Math.abs(v - tie)),
            ],
            (u, v) => tone(rose, (Math.cos(u * 15) > 0 ? 0.08 : -0.1) - 0.05 * v),
          );
          s.surface(SURFACE.plain);
          rod(
            s,
            [
              [k * (W - 0.036), top - 0.022 - tie * (top - deck - 0.035), D - 0.03],
              [k * (W - 0.075), top - 0.03 - tie * (top - deck - 0.035), D + 0.002],
              [k * (W - 0.102), top - 0.026 - tie * (top - deck - 0.035), D - 0.022],
            ],
            0.0085,
            gold,
            { sides: 5, caps: true },
          );
          s.surface(SURFACE.cloth);
        }
        s.surface(SURFACE.plain);
        for (const x of [-W - 0.075, W + 0.075])
          globe(s, x, ridge - 0.004, 0, 0.021, 1, gold, tone(gold, 0.4), 8);
      },
      () => {
        s.surface(SURFACE.timber);
        farBox(s, -W, 0, -D, W, deck, D, wood, 'b');
        farBox(s, -0.14, 0, D, 0.14, deck * 0.5, D + 0.12, wood, 'bk');
        for (const [x, z] of posts)
          farBox(s, x - 0.016, deck, z - 0.016, x + 0.016, top, z + 0.016, cream, 'bt');
        s.surface(SURFACE.cloth);
        farBox(s, -W + 0.03, deck, -D + 0.03, W - 0.03, top - 0.05, -D + 0.055, night, 'btrl');
        s.surface(SURFACE.plain);
        farBox(s, -0.09, deck + 0.15, -D + 0.055, 0.09, deck + 0.33, -D + 0.06, gold, 'btrlk');
      },
    );
    // The canopy: a slope each way from its ridge, and a cloth hung in the two ends.
    const canopy = {
      x0: -W - 0.06,
      x1: W + 0.06,
      zb: 0,
      yb: ridge,
      colors: [rose, cream],
      stripes: 12,
    } as const;
    awning(s, { ...canopy, zf: D + 0.08, yf: top, drop: 0.06 });
    awning(s, { ...canopy, zf: -D - 0.05, yf: top, drop: 0.045 });
    s.surface(SURFACE.cloth);
    for (const k of [-1, 1])
      for (const d of [1, -1])
        s.tri(
          [k * (W + 0.05), top - 0.006, -D - 0.03],
          [k * (W + 0.05), top - 0.006, D + 0.05],
          [k * (W + 0.05), ridge - 0.012, 0],
          d > 0 ? cream : tone(cream, -0.16),
          [k * d, 0, 0],
        );
    s.surface(SURFACE.plain);
    // A lantern at each front corner, lit every night.
    for (const x of [-W + 0.03, W - 0.03])
      smallLantern(
        s,
        flameBox(x - 0.021, top - 0.083, D - 0.021, x + 0.021, top - 0.022, D + 0.021),
        palette.metal,
        true,
      );
    return s.stand().build();
  },
  anchors: () => ({
    lights: [
      [-0.47, 0.66, 0.36],
      [0.47, 0.66, 0.36],
    ],
  }),
};

// --- Stall --------------------------------------------------------------------------------------

/** The top of a festival stall's counter, where the festival layer sets out the menu. */
export const STALL_COUNTER: { y: number; x0: number; x1: number; z: number } = {
  y: 0.24,
  x0: -0.26,
  x1: 0.26,
  z: 0.08,
};

// --- Flower arch --------------------------------------------------------------------------------

export const flowerArch: Kit = {
  id: 'flower-arch',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 101);
    const s = builder(opts);
    // Resting `faded` (no cloth this season), its flowers are washed toward the paper and its
    // leaves gone dry, so it reads as last season's garland.
    const fade = restOf(opts) === 'faded';
    const leafOf = (hex: number): number => (fade ? mixHex(hex, 0xa89a6c, 0.55) : hex);
    // Two posts and a hoop of willow wound with leaves and flowers, over a path (along x).
    s.surface(SURFACE.timber);
    for (const x of [-0.42, 0.42]) s.cylinder(x, 0, 0.025, 0.022, 0, 0.55, vary(palette.wood, rnd, 0.4), 6);
    const n = 9;
    const at = (t: number): V3 => {
      const a = Math.PI * t;
      return [-Math.cos(a) * 0.42, 0.55 + Math.sin(a) * 0.3, 0];
    };
    for (let i = 0; i < n; i++) beam(s, at(i / n), at((i + 1) / n), 0.02, vary(0x8a7a50, rnd, 0.4));
    s.surface(SURFACE.leaf);
    s.levels(
      () => {
        const flowers = [FLOWERS[0]!, FLOWERS[2 % FLOWERS.length]!].map((hex) => clothOf(hex, opts));
        climber(
          s,
          [[-0.42, 0.06, 0], ...Array.from({ length: 10 }, (_, i) => at(i / 9)), [0.42, 0.06, 0]],
          0.075,
          opts?.seed ?? 101,
          { leaf: leafOf(palette.leaf), posy: flowers, leaves: 56, petals: 40, blooms: 2 },
        );
      },
      () => {
        for (let i = 0; i < 4; i++) beam(s, at(i / 4), at((i + 1) / 4), 0.06, leafOf(palette.leaf));
        for (const x of [-0.42, 0.42]) s.box(x - 0.05, 0, -0.05, x + 0.05, 0.55, 0.05, leafOf(palette.leaf));
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

// --- The circus (drawn by the festival layer on the Village Green) --------------------------------

/** The circus tent, its pennants and two painted wagons, about four tiles across, centered. */
export function circusGeometry(lod: 'high' | 'low' = 'high'): ShapeBuilder {
  const rnd = seeded(103);
  const s = new ShapeBuilder(lod);
  const R = 1.5;
  const wallH = 0.7;
  const seg = lod === 'low' ? 8 : 16;
  const red = 0xd0655c;
  const cream = 0xf4ecdd;
  // Striped walls and a striped cone, a scalloped skirt, the king pole and a pennant on top (the
  // canvas is plain: the panels are the stripes).
  s.surface(SURFACE.plain);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const hex = i % 2 ? cream : red;
    const p0: V3 = [Math.cos(a0) * R, 0, Math.sin(a0) * R];
    const p1: V3 = [Math.cos(a1) * R, 0, Math.sin(a1) * R];
    const out: V3 = [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)];
    // The doorway (+z) is a dark opening with the flaps tied back.
    const door = Math.abs((a0 + a1) / 2 - Math.PI / 2) < Math.PI / seg + 0.01;
    s.quad(
      [p0[0], 0, p0[2]],
      [p1[0], 0, p1[2]],
      [p1[0], wallH, p1[2]],
      [p0[0], wallH, p0[2]],
      door ? 0x3b3229 : hex,
      out,
    );
    const t0: V3 = [p0[0], wallH, p0[2]];
    const t1: V3 = [p1[0], wallH, p1[2]];
    const top: V3 = [0, wallH + 1.0, 0];
    s.tri(t0, t1, top, hex, [out[0], 0.8, out[2]]);
    // The skirt's scallop under each panel's edge.
    if (lod === 'high') {
      const m: V3 = [((p0[0] + p1[0]) / 2) * 1.04, wallH - 0.1, ((p0[2] + p1[2]) / 2) * 1.04];
      s.tri(
        [p0[0] * 1.04, wallH, p0[2] * 1.04],
        [p1[0] * 1.04, wallH, p1[2] * 1.04],
        m,
        i % 2 ? red : cream,
        out,
      );
    }
  }
  s.surface(SURFACE.timber);
  s.cylinder(0, 0, 0.03, 0.025, wallH + 0.95, wallH + 1.35, palette.timber, 6);
  s.surface(SURFACE.flags);
  s.tri([0, wallH + 1.33, 0], [0, wallH + 1.2, 0], [0.32, wallH + 1.27, 0], palette.mustard, [0, 0, 1]);
  s.tri([0, wallH + 1.33, 0], [0, wallH + 1.2, 0], [0.32, wallH + 1.27, 0], palette.mustard, [0, 0, -1]);
  // Bunting from the top to four guy pegs.
  s.nearOnly(() => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      buntingRun(
        s,
        [0, wallH + 0.98, 0],
        [Math.cos(a) * (R + 0.6), 0.1, Math.sin(a) * (R + 0.6)],
        8,
        rnd,
        0.05,
      );
      s.surface(SURFACE.timber);
      s.cylinder(Math.cos(a) * (R + 0.6), Math.sin(a) * (R + 0.6), 0.02, 0.015, 0, 0.12, palette.darkWood, 5);
    }
  });
  // Two painted wagons with high wheels, parked to one side.
  for (const [cx, cz, hex] of [
    [-R - 0.9, -0.5, 0x4e6f86],
    [R + 0.9, -0.6, 0x5f7a52],
  ] as const) {
    s.surface(SURFACE.timber);
    s.rbox(cx - 0.32, 0.18, cz - 0.18, cx + 0.32, 0.62, cz + 0.18, vary(hex, rnd, 0.3), 0.02);
    s.surface(SURFACE.zinc);
    s.gable(cx - 0.36, cz - 0.21, cx + 0.36, cz + 0.21, 0.62, 0.74, vary(cream, rnd, 0.2), true);
    s.surface(SURFACE.plain);
    s.glow(1);
    s.box(cx - 0.08, 0.36, cz + 0.181, cx + 0.08, 0.48, cz + 0.19, palette.window);
    s.glow(0);
    s.surface(SURFACE.timber);
    for (const dx of [-0.22, 0.22])
      for (const dz of [-0.2, 0.2]) {
        const z0 = cz + dz + (dz > 0 ? 0 : -0.03);
        s.levels(
          () => {
            for (let k = 0; k < 8; k++) {
              const a0 = (k / 8) * Math.PI * 2;
              const a1 = ((k + 1) / 8) * Math.PI * 2;
              s.quad(
                [cx + dx + Math.cos(a0) * 0.15, 0.15 + Math.sin(a0) * 0.15, z0],
                [cx + dx + Math.cos(a1) * 0.15, 0.15 + Math.sin(a1) * 0.15, z0],
                [cx + dx + Math.cos(a1) * 0.15, 0.15 + Math.sin(a1) * 0.15, z0 + 0.03],
                [cx + dx + Math.cos(a0) * 0.15, 0.15 + Math.sin(a0) * 0.15, z0 + 0.03],
                palette.mustard,
                [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0],
              );
            }
          },
          () => void s.box(cx + dx - 0.12, 0.0, z0, cx + dx + 0.12, 0.28, z0 + 0.03, palette.mustard),
        );
      }
  }
  s.surface(SURFACE.plain);
  return s;
}

/** One festoon lantern string between two posts, for the festival site's edge; lit at night. */
export function festoonPosts(
  s: ShapeBuilder,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
): V3[] {
  const lights: V3[] = [];
  const H = 0.9;
  s.surface(SURFACE.timber);
  for (const [x, z] of [a, b]) s.cylinder(x, z, 0.022, 0.018, 0, H + 0.04, palette.timber, 6);
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2.2));
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, H - 4 * t * (1 - t) * 0.16, a[1] + (b[1] - a[1]) * t]);
  }
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.004, 0x3b3229);
  const colors = [0xffc977, 0xf2b8c6, 0xffd58a, 0xbfe0a0];
  for (let i = 1; i < n; i++) {
    const p = pts[i]!;
    s.glow(2);
    s.blob(p[0], p[1] - 0.03, p[2], 0.026, 0.032, 0.026, vary(colors[i % colors.length]!, rnd, 0.2), 0);
    s.glow(0);
    if (i % 2 === 1) lights.push([p[0], p[1] - 0.035, p[2]]);
  }
  return lights;
}

// --- The site dressed ---------------------------------------------------------------------
// What the festival layer puts up round a site beyond the decor the players place: the band's stage,
// the instruments on it, a maypole with ribbons (spring), garlands and flowers (summer), sheaves and
// pumpkins (autumn) and a ring of stones for the bonfire (winter). Local to a point on the ground.

/**
 * The band's stage: a planked platform with a striped awning behind it; the front faces +z. P4 (the
 * master's chair): a bandstand for three, about two tiles wide, so it never outweighs a cottage.
 */
export const BAND_STAGE = { halfW: 1.05, halfD: 0.5, deck: 0.1 } as const;

export function bandStage(s: ShapeBuilder, rnd: () => number): void {
  const { halfW: W, halfD: D, deck } = BAND_STAGE;
  s.surface(SURFACE.timber);
  s.rbox(-W, 0, -D, W, deck, D, vary(palette.wood, rnd, 0.4), 0.01);
  s.nearOnly(() => {
    for (let i = 0; i < 9; i++) {
      const x = -W + 0.03 + i * ((2 * W - 0.06) / 9);
      s.box(x, deck, -D + 0.01, x + 0.006, deck + 0.002, D - 0.01, palette.darkWood);
    }
  });
  // Two steps at the front, the back posts and a striped awning over the players.
  for (let i = 0; i < 2; i++)
    s.box(-0.3, 0, D + i * 0.08, 0.3, deck * (1 - i * 0.5), D + 0.08 + i * 0.08, palette.wood);
  for (const x of [-W + 0.08, W - 0.08]) s.cylinder(x, -D + 0.08, 0.03, 0.026, 0, 0.78, palette.timber, 6);
  const top = 0.8;
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const x0 = -W + (2 * W * i) / stripes;
    const x1 = -W + (2 * W * (i + 1)) / stripes;
    const hex = i % 2 ? 0xf4ecdd : 0xe9707a;
    s.surface(SURFACE.cloth);
    s.quad(
      [x0, top, -D - 0.05],
      [x1, top, -D - 0.05],
      [x1, top - 0.14, 0.15],
      [x0, top - 0.14, 0.15],
      hex,
      [0, 1, 0.3],
    );
  }
  s.surface(SURFACE.plain);
}

/** The three players' instruments, small and in front of them: a fiddle, an accordion and a frame drum. */
export function bandProps(s: ShapeBuilder, spots: readonly (readonly [number, number])[], y: number): void {
  s.surface(SURFACE.plain);
  spots.forEach(([x, z], i) => {
    if (i === 0) {
      // A fiddle: a little brown body and a neck, held across the chest.
      s.blob(x - 0.02, y, z + 0.1, 0.045, 0.012, 0.06, 0x9a5a2a, 0);
      s.box(
        x - 0.02 - 0.006,
        y - 0.004,
        z + 0.1 - 0.15,
        x - 0.02 + 0.006,
        y + 0.004,
        z + 0.1 - 0.05,
        0x3b3229,
      );
    } else if (i === 1) {
      // An accordion: two red ends and a pleated bellows between.
      s.box(x - 0.1, y - 0.045, z + 0.1, x - 0.07, y + 0.045, z + 0.16, 0x8c2f2f);
      s.box(x + 0.07, y - 0.045, z + 0.1, x + 0.1, y + 0.045, z + 0.16, 0x8c2f2f);
      s.box(x - 0.07, y - 0.035, z + 0.105, x + 0.07, y + 0.035, z + 0.155, 0xf4ecdd);
    } else {
      // A frame drum: a wide shallow drum held up before them.
      s.cylinder(x, z + 0.13, 0.07, 0.07, y - 0.07, y - 0.045, 0xd9b98a, 10);
    }
  });
}

/** The maypole's height, how thick it is at the top (tiles), and its ribbons' colors. */
export const MAYPOLE = {
  height: 1.5,
  thick: 0.026,
  ribbons: [0xe9707a, 0xf3d35b, 0x8fb8d9, 0x9cc38a, 0xf4ecdd, 0xd99a5e, 0xc8b0f0, 0xf2b8c6],
} as const;

/**
 * A maypole: a tall pole, a wreath at the top and eight ribbons streaming down to the ground; without them (`danced`)
 * while people have them in their hands and the festival effects draw them.
 */
export function maypole(s: ShapeBuilder, rnd: () => number, danced = false): void {
  const H = MAYPOLE.height;
  s.surface(SURFACE.timber);
  s.cylinder(0, 0, 0.04, MAYPOLE.thick, 0, H, vary(palette.wood, rnd, 0.3), 8);
  s.surface(SURFACE.leaf);
  s.blob(0, H, 0, 0.1, 0.05, 0.1, palette.leaf, 0);
  s.surface(SURFACE.plain);
  if (danced) return;
  MAYPOLE.ribbons.forEach((hex, i) => {
    const a = (i / MAYPOLE.ribbons.length) * Math.PI * 2;
    // Each ribbon hangs from the wreath, slightly bowed outward, to a stake.
    const p: V3[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      p.push([
        Math.cos(a) * (0.08 + 0.55 * t),
        H - 0.04 - (H - 0.03) * t * (1 - 0.1 * (1 - t)),
        Math.sin(a) * (0.08 + 0.55 * t),
      ]);
    }
    for (let k = 0; k < 6; k++) beam(s, p[k]!, p[k + 1]!, 0.008, hex);
  });
}

/** A pole at the ring's middle for the lantern strings to radiate from (summer, autumn, winter). */
export function lanternPole(s: ShapeBuilder, h: number): V3 {
  s.surface(SURFACE.timber);
  s.cylinder(0, 0, 0.035, 0.026, 0, h, palette.timber, 6);
  return [0, h, 0];
}

/** A sheaf of wheat stood up and tied: a cone of straw with a band. */
export function sheaf(s: ShapeBuilder, rnd: () => number): void {
  s.surface(SURFACE.plain);
  s.cylinder(0, 0, 0.09, 0.025, 0, 0.3, vary(0xd8b25a, rnd, 0.3), 7);
  s.cylinder(0, 0, 0.055, 0.052, 0.12, 0.14, 0x8a6a3a, 7);
}

/** A pumpkin, a squashed orange blob with a stalk. */
export function pumpkin(s: ShapeBuilder, rnd: () => number): void {
  s.surface(SURFACE.plain);
  s.blob(0, 0.07, 0, 0.11, 0.08, 0.11, vary(0xe08a2e, rnd, 0.3), 0);
  s.cylinder(0, 0, 0.012, 0.01, 0.14, 0.18, 0x6a7a3a, 5);
}

/** How a garland run is dressed; absent fields keep the festival's summer garland. */
export interface GarlandStyle {
  /** Leaf colors, dealt along the run (default the palette's leaf). */
  leaves?: readonly number[];
  /** Bloom colors (default the style's flowers); an empty list has none. */
  blooms?: readonly number[];
  /** A bloom on every `every`th knot (default 2). */
  every?: number;
  /** The knots' size against the festival's (default 1). */
  size?: number;
  /** How far the middle dips, tiles (default 0.1). */
  sag?: number;
  /** Knots a tile (default 3). */
  perTile?: number;
  /** Blooms on the front of the knot (toward +z) instead of on top: for a garland against a wall. */
  bloomsFront?: boolean;
}

/** A garland of leaves and flowers strung from a to b (summer): it sags between. */
export function garlandRun(s: ShapeBuilder, a: V3, b: V3, rnd: () => number, style: GarlandStyle = {}): void {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * (style.perTile ?? 3)));
  const k = style.size ?? 1;
  const sag = style.sag ?? 0.1;
  const blooms = style.blooms ?? FLOWERS;
  const every = style.every ?? 2;
  s.surface(SURFACE.leaf);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[2] + (b[2] - a[2]) * t;
    const y = a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag;
    const leaf = style.leaves ? style.leaves[i % style.leaves.length]! : palette.leaf;
    s.blob(x, y, z, 0.045 * k, 0.035 * k, 0.045 * k, vary(leaf, rnd, 0.6), 0);
    if (i % every === 0 && blooms.length) {
      s.surface(SURFACE.flowers);
      const [by, bz] = style.bloomsFront ? [y - 0.006 * k, z + 0.035 * k] : [y + 0.03 * k, z];
      s.blob(x, by, bz, 0.022 * k, 0.02 * k, 0.022 * k, blooms[i % blooms.length]!, 0, PLAIN_BLOB);
      s.surface(SURFACE.leaf);
    }
  }
  s.surface(SURFACE.plain);
}

/** The festival's own bonfire, laid and ringed with field stones (the festival effects draw its flames). */
export function stoneRing(s: ShapeBuilder, rnd: () => number): void {
  s.surface(SURFACE.dirt);
  s.cylinder(0, 0, 0.3, 0.27, 0, 0.014, 0x4a3a2e, 10);
  ringOfStones(s, rnd, 0.32, 13);
  laidLogs(s, rnd, 1.12);
}

// --- Festival pole --------------------------------------------------------------------------------

export const festivalPole: Kit = {
  id: 'festival-pole',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 103);
    const s = builder(opts);
    // A barber-striped pole on a stone socket with a gilded ball and a flag, and four pennant
    // strings from a ring near the top out to pegs in the ground. Not the maypole: no ribbons, no
    // wreath, and the strings stand out wide.
    const cream = palette.plasterCream;
    const red = vary(palette.accentRed, rnd, 0.3);
    const gilt = 0xe0b23c;
    const TOP = 1.1;
    const R = 0.048;
    const SIDES = 8;
    const ROWS = 8;
    s.surface(SURFACE.stone);
    const stone = vary(palette.stone, rnd, 0.6);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.13, 0.085, 0, 0.11, stone, 8);
      },
      () => farCylinder(s, 0, 0, 0.13, 0.075, 0, 0.11, stone, 6, 0, true),
    );
    // The stripes wind round as they climb: each face's color follows its row and side together.
    s.surface(SURFACE.paintedWood);
    const column = (sides: number, rows: number, step: number): void => {
      for (let j = 0; j < rows; j++) {
        const y0 = 0.1 + ((TOP - 0.1) * j) / rows;
        const y1 = 0.1 + ((TOP - 0.1) * (j + 1)) / rows;
        for (let i = 0; i < sides; i++) {
          const a0 = (i / sides) * Math.PI * 2;
          const a1 = ((i + 1) / sides) * Math.PI * 2;
          const mid = (a0 + a1) / 2;
          const c = (i + j * step) % sides < sides / 2 ? red : cream;
          s.quad(
            [Math.cos(a0) * R, y0, Math.sin(a0) * R],
            [Math.cos(a1) * R, y0, Math.sin(a1) * R],
            [Math.cos(a1) * R, y1, Math.sin(a1) * R],
            [Math.cos(a0) * R, y1, Math.sin(a0) * R],
            c,
            [Math.cos(mid), 0, Math.sin(mid)],
          );
        }
      }
    };
    s.levels(
      () => column(SIDES, ROWS, 2),
      () => column(4, 5, 1),
    );
    // The ring the strings hang from, the ball and the flag.
    s.surface(SURFACE.plain);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.072, 0.072, 0.99, 1.03, gilt, 6);
        s.cylinder(0, 0, 0.045, 0.02, TOP, TOP + 0.025, gilt, 6);
        s.blob(0, TOP + 0.075, 0, 0.065, 0.065, 0.065, gilt, 1);
        s.cylinder(0, 0, 0.007, 0.007, TOP + 0.12, TOP + 0.2, palette.timber, 4);
      },
      () => {
        farCylinder(s, 0, 0, 0.072, 0.072, 0.99, 1.03, gilt, 4, 0, false);
        farBox(s, -0.045, TOP + 0.02, -0.045, 0.045, TOP + 0.12, 0.045, gilt);
      },
    );
    s.surface(SURFACE.flags);
    const flag = (a: V3, b: V3, c: V3, hex: number): void => {
      s.tri(a, b, c, hex, [0, 0, 1]);
      s.tri(c, b, a, hex, [0, 0, -1]);
    };
    s.essential(() => flag([0, TOP + 0.2, 0], [0.14, TOP + 0.165, 0], [0, TOP + 0.13, 0], red));
    const colors = [FESTIVAL_COLORS[0]!, FESTIVAL_COLORS[1]!, FESTIVAL_COLORS[2]!, FESTIVAL_COLORS[3]!];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      const top: V3 = [ux * 0.055, 1.0, uz * 0.055];
      const peg: V3 = [ux * 0.42, 0.07, uz * 0.42];
      const at = (t: number): V3 => [
        top[0] + (peg[0] - top[0]) * t,
        top[1] + (peg[1] - top[1]) * t - 4 * t * (1 - t) * 0.09,
        top[2] + (peg[2] - top[2]) * t,
      ];
      s.surface(SURFACE.plain);
      s.nearOnly(() => {
        for (let i = 0; i < 3; i++) {
          const p = at(i / 3);
          const q = at((i + 1) / 3);
          for (const side of [1, -1])
            s.quad(p, q, [q[0], q[1] - 0.009, q[2]], [p[0], p[1] - 0.009, p[2]], cream, [
              -uz * side,
              0,
              ux * side,
            ]);
        }
      });
      // Pennants hang from the string, seen from both sides.
      const pennant = (t0: number, t1: number, drop: number, hex: number): void => {
        const p = at(t0);
        const q = at(t1);
        const m: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - drop, (p[2] + q[2]) / 2];
        s.tri(p, q, m, hex, [-uz, 0, ux]);
        s.tri(q, p, m, hex, [uz, 0, -ux]);
      };
      s.surface(SURFACE.flags);
      s.levels(
        () => {
          for (let i = 0; i < 4; i++)
            pennant(0.12 + i * 0.2, 0.3 + i * 0.2, 0.13, colors[(i + k) % colors.length]!);
        },
        () => {
          pennant(0.1, 0.5, 0.14, colors[k]!);
          pennant(0.52, 0.92, 0.14, colors[(k + 1) % colors.length]!);
        },
      );
      s.surface(SURFACE.timber);
      s.levels(
        () => s.box(peg[0] - 0.014, 0, peg[2] - 0.014, peg[0] + 0.014, 0.09, peg[2] + 0.014, palette.timber),
        () => undefined,
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};
