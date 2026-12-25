// Fire in the open. A flame here is a tongue: fat at its foot, bent by the air, drawn out to a point, near
// white where it is hottest and red where it gives out, and its light goes with it (`litGlow`), so by night
// it burns from the middle and has no edge one could cut out with scissors.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farCylinder } from './decorFar';
import { block, cobble, lathe, off, rod, tone, unit } from './handwork';
import { BRAZIER_FIRE, litGlow, restOf } from './lamplight';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const HOT = 0xffe9a8;
const WARM = 0xffb54e;
const RED = 0xe8602c;

export interface TongueOptions {
  /** How far its tip is carried, along x and z. */
  bend?: readonly [number, number];
  /** Burns by day too, whole and small: the heart of a fire. The others come out at dusk. */
  heart?: boolean;
  /** How far its colors run back toward white heat (0 to 1). */
  white?: number;
  sides?: number;
}

/** A tongue of flame standing at `p`, `h` tall and `r` round at its fattest. */
export function tongue(s: ShapeBuilder, p: V3, h: number, r: number, o: TongueOptions = {}): void {
  const { bend = [0, 0], heart = false, sides = 6, white = 0 } = o;
  // [how far up, how round, how dim]
  const rings = [
    [0, 0.7, 0.05],
    [0.2, 1, 0],
    [0.48, 0.7, 0.18],
    [0.76, 0.34, 0.5],
    [1, 0, 0.92],
  ] as const;
  const at = (k: number, j: number): V3 => {
    const [t, w] = rings[k]!;
    const a = (j / sides) * TAU + t * 1.3;
    const sway = t * t;
    return [
      p[0] + bend[0] * sway + Math.cos(a) * r * w,
      p[1] + h * t,
      p[2] + bend[1] * sway + Math.sin(a) * r * w,
    ];
  };
  const hex = (k: number): number => {
    const t = rings[k]![0];
    const c = t < 0.4 ? mixHex(HOT, WARM, t / 0.4) : mixHex(WARM, RED, (t - 0.4) / 0.6);
    return white ? mixHex(c, HOT, white) : c;
  };
  const glow = (k: number): number => (heart ? 2 : litGlow(2, 'old', rings[k]![2]));
  const was = s.glowNow;
  s.surface(SURFACE.plain);
  for (let k = 0; k + 1 < rings.length; k++)
    for (let j = 0; j < sides; j++) {
      const a = ((j + 0.5) / sides) * TAU + rings[k]![0] * 1.3;
      const n: V3 = unit([Math.cos(a), 0.3, Math.sin(a)]);
      const [c0, c1, g0, g1] = [hex(k), hex(k + 1), glow(k), glow(k + 1)];
      s.triG(at(k, j), at(k, j + 1), at(k + 1, j), n, [c0, c0, c1], [g0, g0, g1]);
      if (rings[k + 1]![1] > 0)
        s.triG(at(k, j + 1), at(k + 1, j + 1), at(k + 1, j), n, [c0, c1, c1], [g0, g1, g1]);
    }
  s.glow(was);
}

/**
 * A brazier: a basket of iron straps on three curled feet, logs burning down to coals in it. Resting `cold`
 * (no fuel this season) it holds a heap of ash and the charred ends, and gives no light at all.
 */
export const brazier: Kit = {
  id: 'brazier',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 61);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const cold = restOf(opts) === 'cold';
    const iron = 0x55565e;
    s.levels(
      () => {
        s.surface(SURFACE.plain);
        // A bed of flat stones, so the grass is not scorched twice.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.2;
          block(
            s,
            [Math.cos(a) * 0.105, 0.011, Math.sin(a) * 0.105],
            [0.05 + rnd() * 0.008, 0.012, 0.046],
            vary(palette.stone, rnd, 1.4),
            rnd,
            { soft: 0.007, rough: 0.003, turn: a + 1.57 },
          );
        }
        block(s, [0, 0.012, 0], [0.056, 0.012, 0.054], vary(palette.stone, rnd, 1.2), rnd, {
          soft: 0.007,
          turn: 0.4,
        });
        s.surface(SURFACE.wroughtIron);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.3;
          const p = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
          rod(
            s,
            [
              p(0.07, 0.29),
              p(0.056, 0.2),
              p(0.07, 0.11),
              p(0.118, 0.034),
              p(0.142, 0.027),
              p(0.15, 0.04),
              p(0.14, 0.052),
            ],
            0.0095,
            iron,
            { sides: 4, taper: 0.72 },
          );
        }
        const hoop = (r: number, y: number, w: number): void =>
          rod(
            s,
            Array.from({ length: 13 }, (_, i): V3 => [
              Math.cos((i / 12) * TAU) * r,
              y,
              Math.sin((i / 12) * TAU) * r,
            ]),
            w,
            tone(iron, 0.12),
            { sides: 4 },
          );
        hoop(0.058, 0.162, 0.0052);
        hoop(0.078, 0.282, 0.0075);
        hoop(0.152, 0.414, 0.0082);
        // The straps: out from the foot ring, up, and curled over at the top.
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + 0.31;
          const p = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
          rod(
            s,
            [
              p(0.03, 0.276),
              p(0.09, 0.286),
              p(0.134, 0.334),
              p(0.149, 0.41),
              p(0.162, 0.442),
              p(0.174, 0.44),
            ],
            0.0064,
            i % 2 ? iron : tone(iron, 0.14),
            { sides: 4, taper: 0.8 },
          );
        }
        lathe(
          s,
          [
            [0.1, 0.302, tone(iron, 0.05)],
            [0.05, 0.29, tone(iron, -0.2)],
            [0, 0.288, tone(iron, -0.2)],
          ],
          9,
        );
      },
      () => {
        s.surface(SURFACE.stone);
        farCylinder(s, 0, 0, 0.16, 0.155, 0, 0.026, palette.stone, 6);
        s.surface(SURFACE.wroughtIron);
        farCylinder(s, 0, 0, 0.1, 0.05, 0.026, 0.16, iron, 3, 0.3, false);
        farCylinder(s, 0, 0, 0.05, 0.07, 0.16, 0.28, iron, 3, 0.3, false);
        farCylinder(s, 0, 0, 0.078, 0.155, 0.28, 0.43, iron, 7, 0, false);
      },
    );
    s.surface(SURFACE.plain);
    if (cold) {
      // A heap of gray ash over the rim with a few charred ends poking out: no glow anywhere.
      s.blob(0, 0.385, 0, 0.132, 0.052, 0.132, palette.ash, 1, rnd, 0.15);
      s.nearOnly(() => {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + rnd();
          rod(
            s,
            [
              [Math.cos(a) * 0.095, 0.4, Math.sin(a) * 0.095],
              [Math.cos(a + 2.4) * 0.04, 0.462, Math.sin(a + 2.4) * 0.04],
            ],
            0.0175,
            vary(palette.char, rnd, 0.5),
            { sides: 6, caps: true, taper: 0.8, tip: palette.ash },
          );
        }
      });
      return s.stand().build();
    }
    // Three logs leaned together over the coals; tongues of flame between them, the tall one in the middle.
    s.levels(
      () => {
        s.glow(2);
        s.blob(0, 0.352, 0, 0.122, 0.034, 0.122, palette.coals, 1, rnd, 0.2, mixHex(palette.coals, HOT, 0.4));
        s.glow(0);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.5;
          const [foot, head]: [V3, V3] = [
            [Math.cos(a) * 0.112, 0.362, Math.sin(a) * 0.112],
            [Math.cos(a + 2.7) * 0.02, 0.482, Math.sin(a + 2.7) * 0.02],
          ];
          s.surface(SURFACE.timber);
          rod(s, [foot, head], 0.0215, mixHex(palette.char, 0x7a5a40, 0.4), {
            sides: 6,
            caps: true,
            taper: 0.82,
            tip: palette.char,
          });
          s.glow(2);
          s.surface(SURFACE.plain);
          const f = unit([head[0] - foot[0], head[1] - foot[1], head[2] - foot[2]]);
          rod(s, [off(head, f, -0.034), off(head, f, -0.024)], 0.0192, RED, { sides: 6 });
          s.glow(0);
        }
        tongue(s, [0.004, 0.38, 0.0], 0.15, 0.032, { bend: [0.012, 0.01], heart: true });
        tongue(s, [-0.05, 0.372, 0.028], 0.092, 0.021, { bend: [-0.012, 0.012], heart: true });
        tongue(s, [0.006, 0.372, 0.002], 0.25, 0.058, { bend: [0.03, -0.016], sides: 7 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + rnd() * 0.5;
          const r = 0.066 + rnd() * 0.018;
          tongue(s, [Math.cos(a) * r, 0.366, Math.sin(a) * r], 0.12 + rnd() * 0.07, 0.032 + rnd() * 0.008, {
            bend: [Math.cos(a + 0.9) * 0.026, Math.sin(a + 0.9) * 0.026],
          });
        }
      },
      () => {
        s.glow(2);
        s.blob(0, 0.42, 0, 0.13, 0.05, 0.13, palette.coals, 0);
        farCylinder(s, 0, 0, 0.075, 0, 0.42, 0.6, WARM, 5);
        s.glow(0);
      },
    );
    s.nearOnly(() => {
      // The next logs, warming.
      s.surface(SURFACE.plain);
      cobble(s, 0.17, 0.07, 0.02, 0.018, 0xb9b0a2, rnd);
    });
    return s.stand().build();
  },
  anchors: () => ({ lights: [BRAZIER_FIRE] }),
};

/** One tongue of a bonfire, its foot at the origin, for the festival effects to swell and lean. */
export function bonfireFlame(): BufferGeometry {
  const s = new ShapeBuilder('high');
  tongue(s, [0, 0, 0], 0.5, 0.098, { bend: [0.05, 0.014], heart: true, sides: 8 });
  tongue(s, [0.004, 0.004, 0], 0.27, 0.058, { bend: [0.02, -0.01], heart: true, sides: 7, white: 0.72 });
  return s.build();
}

/** A ring of `n` field stones at `r` round a fire, the odd one blackened. */
export function ringOfStones(s: ShapeBuilder, rnd: () => number, r: number, n: number): void {
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd() * 0.16;
    const own = vary(0xb9b0a2, rnd, 1.8);
    cobble(
      s,
      Math.cos(a) * r,
      Math.sin(a) * r,
      0.056 + rnd() * 0.014,
      0.066 + rnd() * 0.03,
      i % 3 ? mixHex(own, palette.char, 0.16) : own,
      rnd,
    );
  }
}

/**
 * Split logs laid in to a bonfire from all sides, each over the last, low enough that the flames stand well
 * clear of them; gone `cold`, the stubs of them, charred.
 */
export function laidLogs(s: ShapeBuilder, rnd: () => number, k: number, cold = false): void {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rnd() * 0.3;
    const r = 0.024 + rnd() * 0.006;
    const hex = vary(0x7a563a, rnd, 1);
    const p = (q: number, y: number, b = 0): V3 => [Math.cos(a + b) * q * k, y, Math.sin(a + b) * q * k];
    const [foot, head] = cold
      ? [p(0.19, 0.026), p(0.09, 0.1 + r)]
      : [p(0.205, 0.022), p(0.05, 0.13 + (i % 3) * 0.032 + r, 2.7)];
    const m: V3 = [(foot[0] * 2 + head[0]) / 3, (foot[1] * 2 + head[1]) / 3, (foot[2] * 2 + head[2]) / 3];
    s.surface(SURFACE.timber);
    rod(s, [foot, m, head], r, cold ? mixHex(hex, palette.char, 0.7) : mixHex(hex, palette.char, 0.3), {
      sides: 6,
      caps: true,
      taper: 0.84,
      tip: cold ? palette.char : mixHex(hex, 0xd9b98a, 0.3),
    });
    if (cold) continue;
    // Where it is catching.
    const f = unit([head[0] - foot[0], head[1] - foot[1], head[2] - foot[2]]);
    s.surface(SURFACE.plain);
    s.glow(2);
    rod(s, [off(foot, f, 0.105), off(foot, f, 0.12)], r * 0.985, RED, { sides: 6 });
    s.glow(0);
  }
  s.surface(SURFACE.plain);
}

/**
 * A bonfire: a ring of field stones black on the inside, split logs laid in over the embers from all
 * sides, the next ones stacked to hand. The flames are the festival's (`festivalFx.ts`).
 * Resting `cold` (no firewood tonight) the logs have burned down to charred stubs in gray ash.
 */
export const bonfire: Kit = {
  id: 'bonfire',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 73);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const cold = restOf(opts) === 'cold';
    const soot = 0x4a3a2e;
    s.surface(SURFACE.dirt);
    lathe(
      s,
      [
        [0.25, 0.004, mixHex(soot, 0x8a7050, 0.5)],
        [0.2, 0.013, soot],
        [0, 0.017, tone(soot, -0.2)],
      ],
      s.low ? 7 : 12,
    );
    s.surface(SURFACE.plain);
    s.glow(cold ? 0 : 2);
    s.essential(() =>
      s.blob(
        0,
        0.03,
        0,
        0.14,
        cold ? 0.035 : 0.028,
        0.14,
        cold ? palette.ash : 0xff9a4a,
        cold || s.low ? 0 : 1,
        rnd,
        0.2,
      ),
    );
    s.glow(0);
    s.levels(
      () => {
        ringOfStones(s, rnd, 0.262, 11);
        laidLogs(s, rnd, 1, cold);
        s.surface(SURFACE.timber);
        const wood = palette.wood;
        for (const [y, z] of [
          [0.026, -0.13],
          [0.026, -0.076],
          [0.026, -0.022],
          [0.071, -0.103],
          [0.071, -0.049],
        ] as const) {
          const c = vary(wood, rnd, 1.4);
          const x = 0.4 + (rnd() - 0.5) * 0.02;
          rod(
            s,
            [
              [x - 0.08, y, z],
              [x + 0.08, y, z],
            ],
            0.0255,
            mixHex(c, 0x6b4a30, 0.5),
            { sides: 6 },
          );
          for (const k of [-1, 1])
            rod(
              s,
              [
                [x + k * 0.08, y, z],
                [x + k * 0.0815, y, z],
              ],
              0.0245,
              mixHex(c, 0xf2d3a0, 0.5),
              { sides: 6, caps: true },
            );
        }
        s.surface(SURFACE.plain);
      },
      () => {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          farCylinder(s, Math.cos(a) * 0.262, Math.sin(a) * 0.262, 0.07, 0.04, 0, 0.08, 0xaaa195, 4, a);
        }
        s.surface(SURFACE.timber);
        if (cold) farCylinder(s, 0, 0, 0.18, 0.06, 0.01, 0.12, mixHex(0x7a563a, palette.char, 0.7), 5);
        else farCylinder(s, 0, 0, 0.19, 0.05, 0.01, 0.2, mixHex(0x7a563a, palette.char, 0.3), 5);
        s.surface(SURFACE.plain);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
  anchors: () => ({ lights: [[0, 0.15, 0]] }),
};
