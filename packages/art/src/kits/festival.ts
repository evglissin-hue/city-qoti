// Festival pieces (docs/spec/12-hearth.md, Festivals): a bonfire in a ring of stones, bunting
// on poles, a stage with a striped canopy, a stall with a striped awning, a long table with benches,
// and a flower arch; plus the circus tent and its wagons, and the festival's festoon lanterns, which
// the renderer places itself. Decor is centered on the origin (linear pieces run along +x across
// one tile). Every face carries its surface id; the far level keeps the outline and the colors.
import { mixHex, seeded, ShapeBuilder, vary, type V3, PLAIN_BLOB } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { clothOf, faded, restOf } from './lamplight';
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

// --- Bonfire ------------------------------------------------------------------------------------

/** Where the bonfire's flames sit (the festival effects draw them, lit). */
export const BONFIRE_FLAME: V3 = [0, 0.04, 0];

export const bonfire: Kit = {
  id: 'bonfire',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 73);
    const s = builder(opts);
    // Resting `cold` (no firewood tonight), the embers are grey ash, the teepee has burned down
    // to charred stubs and nothing glows (the festival effects draw no flames over it).
    const cold = restOf(opts) === 'cold';
    // A ring of stones, a bed of embers and a teepee of logs; the flames are the effects' job.
    s.surface(SURFACE.stone);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
      const r = 0.27;
      s.blob(
        Math.cos(a) * r,
        0.055,
        Math.sin(a) * r,
        0.055,
        0.045,
        0.05,
        vary(palette.stone, rnd, 1.2),
        0,
        rnd,
        0.2,
      );
    }
    s.surface(SURFACE.dirt);
    s.cylinder(0, 0, 0.24, 0.22, 0, 0.015, 0x4a3a2e, 10);
    s.surface(SURFACE.plain);
    s.glow(cold ? 0 : 2);
    s.blob(0, cold ? 0.035 : 0.03, 0, 0.14, cold ? 0.035 : 0.03, 0.14, cold ? palette.ash : 0xff9a4a, 0);
    s.glow(0);
    s.surface(SURFACE.timber);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.3;
      const log = vary(0x6b4a30, rnd, 0.6);
      if (cold)
        // A stub burned to a point, black where it stood in the fire.
        beam(
          s,
          [Math.cos(a) * 0.19, 0.03, Math.sin(a) * 0.19],
          [Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1],
          0.024,
          mixHex(log, palette.char, 0.75),
        );
      else
        beam(
          s,
          [Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17],
          [Math.cos(a) * 0.02, 0.36, Math.sin(a) * 0.02],
          0.026,
          log,
        );
    }
    // A stack of spare logs, and a bench log to sit on.
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++)
        beam(
          s,
          [0.34, 0.035 + (i === 2 ? 0.045 : 0), -0.12 + i * 0.05 - (i === 2 ? 0.025 : 0)],
          [0.48, 0.035 + (i === 2 ? 0.045 : 0), -0.12 + i * 0.05 - (i === 2 ? 0.025 : 0)],
          0.024,
          vary(palette.wood, rnd, 0.5),
        );
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.15, 0]] }),
};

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

export const festivalStage: Kit = {
  id: 'festival-stage',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 83);
    const s = builder(opts);
    const W = 0.5;
    const D = 0.36;
    const deck = 0.16;
    // A planked platform on trestles, two steps at the front (+z), a back wall with a painted sun,
    // and a striped canopy on four posts.
    s.surface(SURFACE.timber);
    s.rbox(-W, 0, -D, W, deck, D, vary(palette.wood, rnd, 0.5), 0.01);
    s.nearOnly(() => {
      for (let i = 0; i < 7; i++) {
        const x = -W + 0.02 + i * ((2 * W - 0.04) / 7);
        s.box(x, deck, -D + 0.01, x + 0.004, deck + 0.002, D - 0.01, palette.darkWood);
      }
    });
    for (let i = 0; i < 2; i++)
      s.box(
        -0.14,
        0,
        D + i * 0.06,
        0.14,
        deck - (i + 1) * 0.055,
        D + 0.06 + i * 0.06,
        vary(palette.wood, rnd, 0.4),
      );
    // Resting `faded` (no cloth this season), the backcloth, its painted sun, the canopy and
    // its valance are washed toward the paper.
    s.box(-W, deck, -D, W, deck + 0.42, -D + 0.035, clothOf(vary(0x5b6f8a, rnd, 0.3), opts));
    const sun = clothOf(palette.mustard, opts);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      s.blob(0, deck + 0.24, -D + 0.04, 0.09, 0.09, 0.008, sun, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        beam(
          s,
          [Math.cos(a) * 0.1, deck + 0.24 + Math.sin(a) * 0.1, -D + 0.042],
          [Math.cos(a) * 0.15, deck + 0.24 + Math.sin(a) * 0.15, -D + 0.042],
          0.008,
          sun,
        );
      }
    });
    s.surface(SURFACE.timber);
    const top = deck + 0.55;
    for (const [x, z] of [
      [-W + 0.03, -D + 0.03],
      [W - 0.03, -D + 0.03],
      [-W + 0.03, D - 0.03],
      [W - 0.03, D - 0.03],
    ] as const)
      s.cylinder(x, z, 0.018, 0.018, deck, top, palette.timber, 6);
    s.surface(SURFACE.awning);
    s.gable(
      -W - 0.06,
      -D - 0.04,
      W + 0.06,
      D + 0.08,
      top,
      top + 0.16,
      clothOf(vary(0xe9707a, rnd, 0.3), opts),
      true,
    );
    // A scalloped valance along the front.
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 8; i++) {
        const x = -W + 0.02 + i * ((2 * W) / 8);
        s.tri(
          [x, top, D + 0.08],
          [x + (2 * W) / 8 - 0.01, top, D + 0.08],
          [x + W / 8, top - 0.05, D + 0.08],
          clothOf(i % 2 ? 0xf4ecdd : 0xe9707a, opts),
          [0, 0, 1],
        );
      }
    });
    // Lanterns at the front corners, lit every night.
    s.glow(2);
    for (const x of [-W + 0.03, W - 0.03])
      s.blob(x, top - 0.05, D + 0.0, 0.025, 0.03, 0.025, palette.lantern, 0);
    s.glow(0);
    return s.build();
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

export const festivalStall: Kit = {
  id: 'festival-stall',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 89);
    const s = builder(opts);
    const stripe = FESTIVAL_COLORS[Math.floor(rnd() * 4)]!;
    // A counter of planks on a frame, a striped awning on four posts, a pennant-hung board, and a
    // couple of barrels behind (the menu's goods are set on the counter by the festival layer).
    s.surface(SURFACE.timber);
    s.box(-0.3, 0, 0.02, 0.3, STALL_COUNTER.y - 0.02, 0.14, vary(palette.wood, rnd, 0.6));
    s.box(-0.32, STALL_COUNTER.y - 0.02, 0.0, 0.32, STALL_COUNTER.y, 0.16, vary(palette.darkWood, rnd, 0.4));
    for (const [x, z] of [
      [-0.3, 0.14],
      [0.3, 0.14],
      [-0.3, -0.2],
      [0.3, -0.2],
    ] as const)
      s.box(x - 0.015, 0, z - 0.015, x + 0.015, 0.62, z + 0.015, palette.timber);
    s.surface(SURFACE.awning);
    s.quad(
      [-0.36, 0.62, -0.24],
      [0.36, 0.62, -0.24],
      [0.36, 0.54, 0.26],
      [-0.36, 0.54, 0.26],
      vary(stripe, rnd, 0.3),
      [0, 1, 0.15],
    );
    s.quad(
      [-0.36, 0.62, -0.24],
      [0.36, 0.62, -0.24],
      [0.36, 0.54, 0.26],
      [-0.36, 0.54, 0.26],
      vary(stripe, rnd, 0.3),
      [0, -1, -0.15],
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 6; i++) {
        const x = -0.36 + i * 0.12;
        s.tri(
          [x, 0.54, 0.26],
          [x + 0.12, 0.54, 0.26],
          [x + 0.06, 0.49, 0.26],
          i % 2 ? 0xf4ecdd : stripe,
          [0, 0, 1],
        );
      }
      // A chalked price board and two barrels at the back.
      s.box(-0.12, 0.62, 0.1, 0.12, 0.72, 0.115, palette.ink);
      s.box(-0.1, 0.64, 0.116, 0.1, 0.7, 0.118, 0xd8d0c0);
      for (const x of [-0.18, 0.18]) {
        s.cylinder(x, -0.12, 0.06, 0.065, 0, 0.16, vary(palette.wood, rnd, 0.5), 8);
        s.cylinder(x, -0.12, 0.066, 0.066, 0.12, 0.135, palette.metal, 8);
      }
    });
    return s.build();
  },
};

// --- Table --------------------------------------------------------------------------------------

export const festivalTable: Kit = {
  id: 'festival-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 97);
    const s = builder(opts);
    const wood = vary(palette.wood, rnd, 0.5);
    // A long trestle table under a checked cloth, benches both sides, jugs, a pie and a posy.
    // Resting `bare` (no outlet with Treats in reach), the cloth and the spread are cleared away
    // and the planks show: seats only.
    const bare = restOf(opts) === 'bare';
    s.surface(SURFACE.timber);
    s.box(-0.32, 0.18, -0.08, 0.32, 0.2, 0.08, wood);
    for (const x of [-0.27, 0.25]) s.box(x, 0, -0.06, x + 0.02, 0.18, 0.06, palette.timber);
    for (const z of [-0.17, 0.17]) {
      s.box(-0.32, 0.1, z - 0.035, 0.32, 0.12, z + 0.035, vary(wood, rnd, 0.4));
      for (const x of [-0.27, 0.25]) s.box(x, 0, z - 0.025, x + 0.02, 0.1, z + 0.025, palette.timber);
    }
    const cloth = vary(0xe9a0a8, rnd, 0.2);
    if (bare) {
      // Three planks with dark seams where the cloth lay.
      s.nearOnly(() => {
        for (const z of [-0.027, 0.027])
          s.box(-0.32, 0.2, z - 0.002, 0.32, 0.2015, z + 0.002, palette.darkWood);
      });
      s.surface(SURFACE.plain);
      return s.build();
    }
    s.surface(SURFACE.awning);
    s.box(-0.3, 0.2, -0.085, 0.3, 0.205, 0.085, cloth);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++) {
        const x = -0.2 + i * 0.2 + (rnd() - 0.5) * 0.04;
        s.cylinder(x, (rnd() - 0.5) * 0.06, 0.02, 0.022, 0.205, 0.26, vary(0xc9b48a, rnd, 0.4), 6);
      }
      s.cylinder(0.1, 0.02, 0.045, 0.05, 0.205, 0.225, 0xd9a35a, 8);
      s.cylinder(0.1, 0.02, 0.04, 0.0, 0.225, 0.235, 0xc98a45, 8);
      s.cylinder(-0.08, -0.02, 0.015, 0.02, 0.205, 0.25, 0x9fb7c9, 6);
      s.surface(SURFACE.flowers);
      for (let i = 0; i < 3; i++)
        s.blob(-0.08 + (i - 1) * 0.015, 0.27, -0.02, 0.018, 0.016, 0.018, FLOWERS[i]!, 0, PLAIN_BLOB);
      s.surface(SURFACE.plain);
    });
    return s.build();
  },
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
        for (let i = 0; i <= 9; i++) {
          const p = at(i / 9);
          s.blob(p[0], p[1], p[2], 0.06, 0.05, 0.06, leafOf(vary(palette.leaf, rnd, 0.8)), 0, rnd, 0.2);
        }
        for (const x of [-0.42, 0.42])
          for (let i = 0; i < 3; i++)
            s.blob(x, 0.12 + i * 0.15, 0.0, 0.05, 0.05, 0.05, leafOf(vary(palette.leaf, rnd, 0.8)), 0);
        s.surface(SURFACE.flowers);
        for (let i = 0; i <= 12; i++) {
          const p = at(rnd());
          s.blob(
            p[0] + (rnd() - 0.5) * 0.06,
            p[1] + (rnd() - 0.5) * 0.05,
            (rnd() - 0.5) * 0.08,
            0.025,
            0.022,
            0.025,
            clothOf(FLOWERS[Math.floor(rnd() * FLOWERS.length)]!, opts),
            0,
            PLAIN_BLOB,
          );
        }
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

/** A maypole: a tall pole, a wreath at the top and eight ribbons streaming down to the ground. */
export function maypole(s: ShapeBuilder, rnd: () => number): void {
  const H = 1.5;
  s.surface(SURFACE.timber);
  s.cylinder(0, 0, 0.04, 0.026, 0, H, vary(palette.wood, rnd, 0.3), 8);
  s.surface(SURFACE.leaf);
  s.blob(0, H, 0, 0.1, 0.05, 0.1, palette.leaf, 0);
  s.surface(SURFACE.plain);
  const colors = [0xe9707a, 0xf3d35b, 0x8fb8d9, 0x9cc38a, 0xf4ecdd, 0xd99a5e, 0xc8b0f0, 0xf2b8c6];
  colors.forEach((hex, i) => {
    const a = (i / colors.length) * Math.PI * 2;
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

/** A ring of fieldstones for a bonfire (the festival effects draw its flames over it). */
export function stoneRing(s: ShapeBuilder, rnd: () => number): void {
  s.surface(SURFACE.plain);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.blob(Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.32, 0.07, 0.05, 0.07, vary(0x8a8780, rnd, 0.3), 0);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    s.box(
      Math.cos(a) * -0.14 - 0.02,
      0.03,
      Math.sin(a) * -0.14 - 0.02,
      Math.cos(a) * 0.14 + 0.02,
      0.07,
      Math.sin(a) * 0.14 + 0.02,
      0x4a3a2a,
    );
  }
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
