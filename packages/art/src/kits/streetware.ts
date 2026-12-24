// What a street is furnished with: the butt under a downpipe, the tool rack, the clock everybody blames, the
// honey stand with its coin box, a bollard, a post to make fast to, a candle on a stand and a yard of shade.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, block, cobble, curl, cut, hang, lathe, off, rod, tone, unit } from './handwork';
import { HEMP } from './jetty';
import { bottle } from './laid';
import { flameBox, lampGlass } from './lamplight';
import { awning as bellied, stallPost } from './stalls';
import { cask, caskFar } from './stores';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const IRON = 0x6f7078;
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

// --- The rain barrel ------------------------------------------------------------------------------

export const rainBarrel: Kit = {
  id: 'rain-barrel',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 28);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A big oak cask on a stand, brim full, a lead pipe with a swan's neck feeding it and a wooden tap at
    // its foot with a can under it.
    const wood = vary(palette.wood, rnd, 0.5);
    const lead = 0x8b9096;
    s.levels(
      () => {
        s.surface(SURFACE.woodGrain);
        for (const x of [-0.095, 0.095])
          bar(s, [x, 0.026, -0.13], [x, 0.026, 0.13], palette.darkWood, {
            w: 0.046,
            h: 0.052,
            wear: 0.34,
            end: endGrain(palette.darkWood),
          });
        cask(s, [0, 0.052, 0], 0.172, 0.33, wood, rnd, { staves: 14, hoops: 4, open: palette.waterDeep });
        // A lily pad somebody put in it for a joke, and a leaf.
        s.surface(SURFACE.leaf);
        lathe(
          s,
          [
            [0.034, 0.352, 0x7fa257],
            [0.03, 0.355, 0x9dbf62],
            [0, 0.354, 0x7fa257],
          ],
          7,
          { x: -0.05, z: 0.03 },
        );
        s.surface(SURFACE.zinc);
        const pipe: V3[] = [
          [0.212, 0.012, 0],
          [0.212, 0.52, 0],
          [0.206, 0.575, 0],
          [0.18, 0.6, 0],
          [0.136, 0.588, 0],
          [0.112, 0.55, 0],
          [0.108, 0.42, 0],
        ];
        rod(
          s,
          [
            [0.212, 0.7, 0],
            [0.212, 0.565, 0],
          ],
          0.0155,
          lead,
          { sides: 7, caps: true },
        );
        rod(s, pipe.slice(1), 0.0155, lead, { sides: 7 });
        rod(
          s,
          [
            [0.212, 0, 0],
            [0.212, 0.52, 0],
          ],
          0.0155,
          tone(lead, -0.06),
          { sides: 7 },
        );
        for (const y of [0.14, 0.46, 0.68])
          lathe(
            s,
            [
              [0.0165, y, lead],
              [0.0215, y + 0.004, tone(lead, 0.2)],
              [0.0215, y + 0.016, tone(lead, 0.3)],
              [0.0165, y + 0.02, lead],
            ],
            7,
            { x: 0.212, z: 0 },
          );
        // The tap, and the can filling under it.
        s.surface(SURFACE.woodGrain);
        rod(
          s,
          [
            [-0.05, 0.105, 0.152],
            [-0.055, 0.1, 0.2],
            [-0.055, 0.086, 0.206],
          ],
          0.0105,
          0xd2b182,
          { sides: 6, caps: true },
        );
        rod(
          s,
          [
            [-0.055, 0.1, 0.184],
            [-0.055, 0.136, 0.184],
          ],
          0.0062,
          0xd2b182,
          { sides: 5 },
        );
        rod(
          s,
          [
            [-0.074, 0.138, 0.184],
            [-0.036, 0.138, 0.184],
          ],
          0.0068,
          0xe0c49a,
          { sides: 5, caps: true },
        );
        s.surface(SURFACE.zinc);
        const can = 0x7f9a8a;
        lathe(
          s,
          [
            [0.036, 0, tone(can, -0.2)],
            [0.038, 0.05, can],
            [0.034, 0.05, tone(can, 0.3)],
            [0.032, 0.038, palette.waterDeep],
            [0, 0.038, palette.waterDeep],
          ],
          9,
          { x: -0.056, z: 0.212 },
        );
        rod(
          s,
          [
            [-0.094, 0.044, 0.212],
            [-0.086, 0.09, 0.212],
            [-0.026, 0.09, 0.212],
            [-0.018, 0.044, 0.212],
          ],
          0.0036,
          tone(can, -0.2),
          { sides: 4 },
        );
        rod(
          s,
          [
            [-0.022, 0.012, 0.222],
            [0.02, 0.05, 0.234],
          ],
          0.0072,
          can,
          { sides: 5, taper: 0.7 },
        );
        s.surface(SURFACE.plain);
        for (let i = 0; i < 9; i++) {
          const a = 2.4 + i * 0.4 + rnd() * 0.3;
          s.grassBlade(
            Math.cos(a) * 0.165,
            Math.sin(a) * 0.15,
            0.05 + rnd() * 0.05,
            0.011,
            0.024,
            a,
            0x5f8a48,
            0x9dc06a,
            2,
          );
        }
      },
      () => {
        caskFar(s, [0, 0.045, 0], 0.17, 0.335, wood);
        s.surface(SURFACE.water);
        farCylinder(s, 0, 0, 0.12, 0.12, 0.375, 0.383, palette.waterDeep, 6);
        s.surface(SURFACE.zinc);
        farBox(s, 0.196, 0, -0.016, 0.228, 0.69, 0.016, lead, 'b');
        bar(s, [0.2, 0.59, 0], [0.108, 0.44, 0], lead, { w: 0.03, h: 0.03, soft: 0, open: 'ab' });
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The tool rack --------------------------------------------------------------------------------

export const toolRack: Kit = {
  id: 'tool-rack',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 29);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Two posts, two rails with pegs, a board roof over it; a spade, a fork, a saw, an axe and a billhook,
    // each on its own peg, and the peg of whatever somebody has out.
    const oak = vary(palette.timber, rnd, 0.6);
    const ash = 0xcfae7c;
    const steel = 0x9aa1a8;
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.27, 0.27]) {
          bar(s, [x, 0, 0], [x, 0.6, 0], oak, {
            w: 0.042,
            h: 0.042,
            up: [0, 0, 1],
            edges: 'all',
            soft: 0.4,
            open: 'ab',
          });
          rod(
            s,
            [
              [x, 0.5, 0.01],
              [x, 0.578, 0.066],
            ],
            0.0095,
            oak,
            { sides: 4 },
          );
          rod(
            s,
            [
              [x, 0.12, 0],
              [x, 0.0, -0.11],
            ],
            0.011,
            oak,
            { sides: 5 },
          );
        }
        for (const y of [0.24, 0.475])
          bar(s, [-0.3, y, 0.002], [0.3, y, 0.002], tone(oak, 0.1), {
            w: 0.02,
            h: 0.036,
            wear: 0.3,
            end: endGrain(oak),
          });
        s.surface(SURFACE.woodGrain);
        const roof = vary(palette.wood, rnd, 0.5);
        for (const [z0, y0, z1, y1] of [
          [-0.088, 0.584, 0.002, 0.648],
          [0.092, 0.584, -0.002, 0.656],
        ] as const) {
          const up = unit([0, Math.abs(z1 - z0), -(y1 - y0) * Math.sign(z1 - z0)]);
          const mid = (t: number): V3 => [0, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
          for (const t of [0.27, 0.77]) {
            const c = mid(t);
            const own = vary(roof, rnd, 1.2);
            bar(s, [-0.325 + rnd() * 0.01, c[1], c[2]], [0.325 - rnd() * 0.01, c[1], c[2]], own, {
              w: 0.062,
              h: 0.013,
              up,
              wear: 0.34,
              end: endGrain(own),
            });
          }
        }
        const F = 0.03;
        const peg = (x: number): void =>
          rod(
            s,
            [
              [x, 0.476, 0.01],
              [x, 0.485, 0.05],
            ],
            0.006,
            ash,
            { sides: 5, caps: true },
          );
        for (const x of [-0.2, -0.105, -0.01, 0.09, 0.2]) peg(x);
        const shaft = (x: number, y0: number, y1: number): void =>
          rod(
            s,
            [
              [x, y0, F],
              [x + 0.003, (y0 + y1) / 2, F],
              [x, y1, F],
            ],
            0.0088,
            vary(ash, rnd, 1),
            { sides: 5, caps: true },
          );
        // The spade.
        shaft(-0.2, 0.17, 0.52);
        rod(
          s,
          [
            [-0.226, 0.522, F],
            [-0.174, 0.522, F],
          ],
          0.0085,
          tone(ash, 0.2),
          { sides: 5, caps: true },
        );
        s.surface(SURFACE.zinc);
        cut(
          s,
          [
            [-0.036, 0.05],
            [-0.036, -0.03],
            [-0.018, -0.058],
            [0, -0.064],
            [0.018, -0.058],
            [0.036, -0.03],
            [0.036, 0.05],
            [0.012, 0.056],
            [0, 0.082],
            [-0.012, 0.056],
          ],
          [-0.2, 0.125, F],
          [1, 0, 0],
          [0, 1, 0],
          0.007,
          steel,
          { edge: tone(steel, 0.5) },
        );
        // The fork.
        s.surface(SURFACE.woodGrain);
        shaft(-0.105, 0.19, 0.54);
        s.surface(SURFACE.wroughtIron);
        rod(
          s,
          [
            [-0.135, 0.1, F],
            [-0.133, 0.17, F],
            [-0.105, 0.192, F],
            [-0.077, 0.17, F],
            [-0.075, 0.1, F],
          ],
          0.0056,
          steel,
          { sides: 4 },
        );
        for (const x of [-0.115, -0.095])
          rod(
            s,
            [
              [x, 0.184, F],
              [x, 0.098, F],
            ],
            0.005,
            steel,
            { sides: 4, taper: 0.5 },
          );
        for (const x of [-0.135, -0.075])
          rod(
            s,
            [
              [x, 0.14, F],
              [x, 0.094, F],
            ],
            0.0054,
            steel,
            { sides: 4, taper: 0.4 },
          );
        // The saw, its teeth down.
        s.surface(SURFACE.zinc);
        const teeth: [number, number][] = Array.from({ length: 13 }, (_, i) => [
          0.026 - i * 0.0008 + (i % 2 ? 0.007 : 0),
          0.2 - i * 0.02,
        ]);
        cut(
          s,
          [[-0.03, 0.2], ...teeth, [0.008, -0.05], [-0.006, -0.05]],
          [-0.005, 0.25, F],
          [1, 0, 0],
          [0, 1, 0],
          0.004,
          tone(steel, 0.2),
          { edge: tone(steel, 0.5) },
        );
        s.surface(SURFACE.woodGrain);
        cut(
          s,
          [
            [-0.034, 0],
            [0.032, 0],
            [0.038, 0.03],
            [0.026, 0.058],
            [-0.004, 0.066],
            [-0.03, 0.05],
          ],
          [-0.005, 0.442, F],
          [1, 0, 0],
          [0, 1, 0],
          0.013,
          0x9a6638,
          { edge: tone(0x9a6638, 0.4) },
        );
        // The axe.
        rod(
          s,
          [
            [0.09, 0.2, F],
            [0.094, 0.33, F],
            [0.087, 0.49, F],
          ],
          0.0092,
          vary(ash, rnd, 1),
          { sides: 5, caps: true },
        );
        s.surface(SURFACE.wroughtIron);
        cut(
          s,
          [
            [-0.016, -0.016],
            [0.02, -0.02],
            [0.052, -0.034],
            [0.058, 0],
            [0.052, 0.034],
            [0.02, 0.018],
            [-0.016, 0.016],
          ],
          [0.087, 0.46, F],
          [1, 0, 0],
          [0, 1, 0],
          0.015,
          0x6d747b,
          { edge: tone(steel, 0.4) },
        );
        // Under them: a mallet, a coil, a basket's worth of clutter in a box.
        s.surface(SURFACE.woodGrain);
        rod(
          s,
          [
            [0.2, 0.29, F],
            [0.2, 0.47, F],
          ],
          0.0078,
          ash,
          { sides: 5, caps: true },
        );
        block(s, [0.2, 0.29, F], [0.034, 0.022, 0.021], 0x9a6f48, rnd, {
          soft: 0.006,
          noBase: false,
          wear: 0.4,
        });
        s.surface(SURFACE.plain);
        for (const r of [0.036, 0.044])
          rod(
            s,
            Array.from({ length: 11 }, (_, i): V3 => [
              0.155 + Math.cos((i / 10) * TAU) * r,
              0.205 + Math.sin((i / 10) * TAU) * r * 1.2,
              0.02 + (r > 0.04 ? 0.01 : 0),
            ]),
            0.0056,
            r > 0.04 ? HEMP : tone(HEMP, -0.14),
            { sides: 3 },
          );
        for (let i = 0; i < 8; i++) {
          const x = -0.28 + i * 0.08 + rnd() * 0.03;
          s.grassBlade(
            x,
            0.02 + rnd() * 0.03,
            0.045 + rnd() * 0.05,
            0.01,
            0.018,
            rnd() * TAU,
            0x5f8a48,
            0x9dc06a,
            1,
          );
        }
      },
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.27, 0.27]) farBox(s, x - 0.021, 0, -0.021, x + 0.021, 0.6, 0.021, oak, 'b t');
        for (const y of [0.24, 0.475]) farBox(s, -0.3, y - 0.018, -0.01, 0.3, y + 0.018, 0.012, oak, 'b');
        s.surface(SURFACE.woodGrain);
        s.gable(-0.325, -0.095, 0.325, 0.095, 0.585, 0.662, palette.wood, true);
        for (const [x, w, y0, y1, hex] of [
          [-0.2, 0.036, 0.065, 0.2, steel],
          [-0.105, 0.03, 0.1, 0.2, steel],
          [0, 0.03, 0.2, 0.5, tone(steel, 0.1)],
          [0.1, 0.034, 0.43, 0.5, 0x6d747b],
        ] as const)
          s.quad([x - w, y0, 0.03], [x + w, y0, 0.03], [x + w, y1, 0.03], [x - w, y1, 0.03], hex, [0, 0, 1]);
        for (const x of [-0.2, -0.105, 0.09])
          s.quad(
            [x - 0.009, 0.18, 0.031],
            [x + 0.009, 0.18, 0.031],
            [x + 0.009, 0.52, 0.031],
            [x - 0.009, 0.52, 0.031],
            ash,
            [0, 0, 1],
          );
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The street clock -----------------------------------------------------------------------------

/**
 * Ansel Pendle's street clock: a fluted iron post on a stone, scrolls under a drum with a face to each side
 * of the street, a crown over it. It has said eight o'clock for as long as anybody has argued about it.
 */
export const streetClock: Kit = {
  id: 'street-clock',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 741);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = vary(0x34453f, rnd, 0.12);
    const brass = 0xc8963e;
    const Y = 0.76;
    const R = 0.132;
    s.levels(
      () => {
        s.surface(SURFACE.plain);
        block(s, [0, 0.022, 0], [0.095, 0.022, 0.095], palette.stone, rnd, { soft: 0.012, rough: 0.002 });
        s.surface(SURFACE.wroughtIron);
        lathe(
          s,
          [
            [0.066, 0.044, tone(iron, -0.2)],
            [0.068, 0.06, iron],
            [0.046, 0.072, tone(iron, 0.24)],
            [0.04, 0.12, iron],
            [0.03, 0.15, tone(iron, 0.14)],
            [0.036, 0.158, tone(iron, 0.3)],
            [0.022, 0.17, iron],
          ],
          10,
        );
        // The shaft, eight flutes in it.
        const n = 16;
        for (let i = 0; i < n; i++) {
          const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const [ra, rb] = [i % 2 ? 0.0235 : 0.019, i % 2 ? 0.019 : 0.0235];
          const p = (q: number, r: number, y: number): V3 => [Math.cos(q) * r, y, Math.sin(q) * r];
          const k = 0.8;
          s.quad(
            p(a, ra, 0.17),
            p(b, rb, 0.17),
            p(b, rb * k, 0.56),
            p(a, ra * k, 0.56),
            i % 2 ? iron : tone(iron, 0.14),
            [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)],
          );
        }
        lathe(
          s,
          [
            [0.02, 0.35, iron],
            [0.03, 0.358, tone(iron, 0.3)],
            [0.03, 0.372, iron],
            [0.019, 0.38, iron],
          ],
          10,
        );
        lathe(
          s,
          [
            [0.018, 0.55, iron],
            [0.032, 0.57, tone(iron, 0.3)],
            [0.022, 0.59, iron],
            [0.044, 0.628, tone(iron, 0.2)],
            [0.03, 0.638, iron],
          ],
          10,
        );
        for (const k of [-1, 1]) {
          rod(
            s,
            [
              [k * 0.018, 0.5, 0],
              [k * 0.062, 0.52, 0],
              ...curl([k * 0.086, 0.578, 0], [k, 0, 0], [0, 1, 0], 0.05, 0.016, -1.6, 3.4, 9),
            ],
            0.0056,
            iron,
            { sides: 4 },
          );
          s.surface(SURFACE.plain);
          s.blob(k * 0.086, 0.578, 0, 0.011, 0.011, 0.011, brass, 0);
          s.surface(SURFACE.wroughtIron);
        }
        // The drum: rim, bezels in brass, and a face to each side.
        const m = 24;
        const at = (i: number, r: number, z: number): V3 => [
          Math.cos((i / m) * TAU) * r,
          Y + Math.sin((i / m) * TAU) * r,
          z,
        ];
        for (let i = 0; i < m; i++) {
          const a = ((i + 0.5) / m) * TAU;
          const o: V3 = [Math.cos(a), Math.sin(a), 0];
          s.quad(
            at(i, R, -0.05),
            at(i + 1, R, -0.05),
            at(i + 1, R, 0.05),
            at(i, R, 0.05),
            tone(iron, i % 2 ? 0.05 : 0),
            o,
          );
          for (const k of [-1, 1]) {
            s.quad(
              at(i, R, k * 0.05),
              at(i + 1, R, k * 0.05),
              at(i + 1, R * 0.96, k * 0.06),
              at(i, R * 0.96, k * 0.06),
              tone(brass, 0.2),
              [o[0], o[1], k],
            );
            s.quad(
              at(i, R * 0.96, k * 0.06),
              at(i + 1, R * 0.96, k * 0.06),
              at(i + 1, R * 0.86, k * 0.0535),
              at(i, R * 0.86, k * 0.0535),
              brass,
              [-o[0] * 0.5, -o[1] * 0.5, k],
            );
          }
        }
        s.surface(SURFACE.plain);
        for (const k of [-1, 1]) {
          const z = k * 0.0525;
          for (let i = 0; i < m; i++)
            s.tri([0, Y, z], at(i, R * 0.87, z), at(i + 1, R * 0.87, z), 0xfaf3e2, [0, 0, k]);
          // Twelve strokes, the quarters longer, and the hands at eight: the short one down and to the left as
          // one faces it.
          const mark = (a: number, r0: number, r1: number, w: number, hex: number, lift = 0.0012): void => {
            const [c, d] = [Math.cos(a), Math.sin(a)];
            const p = (r: number, q: number): V3 => [c * r - d * q, Y + d * r + c * q, z + k * lift];
            s.quad(p(r0, -w), p(r0, w), p(r1, w), p(r1, -w), hex, [0, 0, k]);
          };
          for (let i = 0; i < 12; i++)
            mark((i / 12) * TAU, i % 3 ? 0.094 : 0.086, 0.106, i % 3 ? 0.0026 : 0.0042, 0x4a3a44);
          mark(Math.PI / 2, -0.018, 0.088, 0.0036, 0x3a2e38, 0.003);
          const eight = k > 0 ? Math.PI + Math.PI / 6 : -Math.PI / 6;
          mark(eight, -0.014, 0.058, 0.0052, 0x3a2e38, 0.0036);
          lathe2(s, [0, Y, z + k * 0.0036], k, brass);
        }
        s.surface(SURFACE.wroughtIron);
        lathe(
          s,
          [
            [0.05, 0.884, iron],
            [0.056, 0.896, tone(iron, 0.24)],
            [0.03, 0.914, iron],
            [0.02, 0.934, tone(iron, 0.14)],
            [0.026, 0.944, tone(iron, 0.3)],
            [0.008, 0.956, iron],
          ],
          10,
        );
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + 0.785;
          rod(
            s,
            [
              [Math.cos(a) * 0.05, 0.898, Math.sin(a) * 0.05],
              [Math.cos(a) * 0.056, 0.928, Math.sin(a) * 0.056],
              [Math.cos(a) * 0.024, 0.95, Math.sin(a) * 0.024],
              [0, 0.956, 0],
            ],
            0.0038,
            iron,
            { sides: 4 },
          );
        }
        s.surface(SURFACE.zinc);
        lathe(
          s,
          [
            [0, 0.954, brass],
            [0.015, 0.968, brass],
            [0.013, 0.98, tone(brass, 0.4)],
            [0, 0.99, tone(brass, 0.4)],
          ],
          8,
        );
        rod(
          s,
          [
            [0, 0.988, 0],
            [0, 1.02, 0],
          ],
          0.0042,
          brass,
          { sides: 4, taper: 0.2 },
        );
      },
      () => {
        s.surface(SURFACE.stone);
        farBox(s, -0.09, 0, -0.09, 0.09, 0.045, 0.09, palette.stone);
        s.surface(SURFACE.wroughtIron);
        farCylinder(s, 0, 0, 0.05, 0.024, 0.045, 0.18, iron, 5, 0, false);
        farCylinder(s, 0, 0, 0.022, 0.022, 0.18, 0.64, iron, 5, 0, false);
        const m = 10;
        const at = (i: number, r: number, z: number): V3 => [
          Math.cos((i / m) * TAU) * r,
          Y + Math.sin((i / m) * TAU) * r,
          z,
        ];
        for (let i = 0; i < m; i++) {
          const a = ((i + 0.5) / m) * TAU;
          s.quad(at(i, R, -0.056), at(i + 1, R, -0.056), at(i + 1, R, 0.056), at(i, R, 0.056), iron, [
            Math.cos(a),
            Math.sin(a),
            0,
          ]);
        }
        for (const k of [-1, 1]) {
          for (let i = 1; i + 1 < m; i++)
            s.tri(at(0, R, k * 0.056), at(i, R, k * 0.056), at(i + 1, R, k * 0.056), brass, [0, 0, k]);
          s.surface(SURFACE.plain);
          for (let i = 1; i + 1 < m; i++)
            s.tri(
              at(0, R * 0.86, k * 0.058),
              at(i, R * 0.86, k * 0.058),
              at(i + 1, R * 0.86, k * 0.058),
              0xfaf3e2,
              [0, 0, k],
            );
          s.quad(
            [-0.006, Y, k * 0.06],
            [0.006, Y, k * 0.06],
            [0.006, Y + 0.088, k * 0.06],
            [-0.006, Y + 0.088, k * 0.06],
            0x3a2e38,
            [0, 0, k],
          );
          s.surface(SURFACE.wroughtIron);
        }
        farCylinder(s, 0, 0, 0.054, 0.008, 0.885, 0.97, iron, 5);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/** The boss the hands turn on. */
function lathe2(s: ShapeBuilder, c: V3, k: number, hex: number): void {
  for (let i = 0; i < 6; i++) {
    const p = (j: number): V3 => [
      c[0] + Math.cos((j / 6) * TAU) * 0.0095,
      c[1] + Math.sin((j / 6) * TAU) * 0.0095,
      c[2] + k * 0.0006,
    ];
    s.tri(off(c, [0, 0, k], 0.004), p(i), p(i + 1), i % 2 ? hex : tone(hex, 0.3), [
      Math.cos(((i + 0.5) / 6) * TAU) * 0.4,
      Math.sin(((i + 0.5) / 6) * TAU) * 0.4,
      k,
    ]);
  }
}

// --- The honey stand ------------------------------------------------------------------------------

/** Myrtle Applewhite's honey stand: jars on two shelves under a shingle roof, and a coin box nobody watches. */
export const honeyStand: Kit = {
  id: 'honey-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 743);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.wood, rnd, 0.3);
    const oak = palette.darkWood;
    const honey = 0xd9952b;
    const roof = vary(palette.roofMoss, rnd, 0.2);
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.24, 0.24]) {
          bar(s, [x, 0, -0.085], [x, 0.5, -0.085], oak, {
            w: 0.03,
            h: 0.03,
            up: [0, 0, 1],
            edges: 'all',
            soft: 0.4,
            open: 'ab',
          });
          bar(s, [x, 0, 0.085], [x, 0.424, 0.085], oak, {
            w: 0.03,
            h: 0.03,
            up: [0, 0, 1],
            edges: 'all',
            soft: 0.4,
            open: 'ab',
          });
          rod(
            s,
            [
              [x, 0.33, 0.085],
              [x, 0.405, 0.12],
            ],
            0.007,
            tone(oak, 0.1),
            { sides: 4 },
          );
          bar(s, [x, 0.506, -0.16], [x, 0.408, 0.158], oak, { w: 0.022, h: 0.026, wear: 0.3 });
        }
        s.surface(SURFACE.woodGrain);
        for (const z of [-0.06, 0.0, 0.06])
          bar(s, [-0.275, 0.213, z], [0.275, 0.213, z], vary(wood, rnd, 1), {
            w: 0.057,
            h: 0.021,
            wear: 0.4,
            end: endGrain(wood),
          });
        bar(s, [-0.255, 0.338, -0.068], [0.255, 0.338, -0.068], wood, {
          w: 0.075,
          h: 0.015,
          wear: 0.4,
          end: endGrain(wood),
        });
        for (let i = 0; i < 7; i++) {
          const x = -0.222 + i * 0.074;
          bar(s, [x, 0.028, -0.092], [x, 0.21, -0.092], vary(tone(wood, -0.16), rnd, 1.2), {
            w: 0.07,
            h: 0.01,
            up: [0, 0, 1],
            soft: 0.2,
          });
        }
        // Shingles in four courses, each lapped on the last.
        s.surface(SURFACE.woodGrain);
        for (let row = 0; row < 4; row++) {
          const [t0, t1] = [1 - row * 0.25 + 0.02, 1 - (row + 1) * 0.25 - 0.05];
          const P = (x: number, t: number, lift: number): V3 => [
            x,
            0.533 - t * 0.103 + lift,
            -0.162 + t * 0.335,
          ];
          const n = 9;
          for (let i = 0; i < n; i++) {
            const shift = row % 2 ? 0.5 / n : 0;
            const [u0, u1] = [
              Math.max(0, i / n - shift),
              i === n - 1 && !shift ? 1 : Math.min(1, (i + 1) / n - shift + 0.0),
            ];
            const [x0, x1] = [-0.318 + u0 * 0.636 + 0.002, -0.318 + (i === n - 1 ? 1 : u1) * 0.636 - 0.002];
            const own = vary(rnd() < 0.2 ? tone(roof, 0.2) : roof, rnd, 1.6);
            const e = t0 + (rnd() - 0.5) * 0.03;
            s.quad(P(x0, e, 0.013), P(x1, e, 0.013), P(x1, t1, 0.004), P(x0, t1, 0.004), own, [0, 1, 0.31]);
            s.quad(P(x0, e, 0), P(x1, e, 0), P(x1, e, 0.013), P(x0, e, 0.013), tone(own, -0.25), [0, 0.1, 1]);
          }
        }
        s.quad(
          [-0.316, 0.528, -0.16],
          [0.316, 0.528, -0.16],
          [0.316, 0.426, 0.17],
          [-0.316, 0.426, 0.17],
          palette.darkWood,
          [0, -1, 0],
        );
        bar(s, [-0.322, 0.54, -0.163], [0.322, 0.54, -0.163], tone(roof, -0.14), {
          w: 0.03,
          h: 0.018,
          wear: 0.3,
        });
        // The jars: cloth caps tied down, no two filled quite alike; light in them, dark behind.
        s.surface(SURFACE.plain);
        const jar = (x: number, y: number, z: number, k: number, cap: number): void => {
          const c = vary(rnd() < 0.3 ? 0xb8741c : honey, rnd, 1);
          lathe(
            s,
            [
              [0.027 * k, y, tone(c, -0.25)],
              [0.032 * k, y + 0.01 * k, c],
              [0.032 * k, y + 0.044 * k, tone(c, 0.25)],
              [0.024 * k, y + 0.056 * k, tone(c, 0.1)],
              [0.033 * k, y + 0.0575 * k, tone(cap, -0.12)],
              [0.025 * k, y + 0.07 * k, cap],
              [0, y + 0.073 * k, cap],
            ],
            8,
            { x, z, turn: rnd() },
          );
          s.quad(
            [x - 0.012 * k, y + 0.018 * k, z + 0.033 * k],
            [x + 0.012 * k, y + 0.018 * k, z + 0.033 * k],
            [x + 0.012 * k, y + 0.036 * k, z + 0.033 * k],
            [x - 0.012 * k, y + 0.036 * k, z + 0.033 * k],
            palette.paper,
            [0, 0, 1],
          );
        };
        const caps = [palette.plasterCream, 0xd98f86, 0x9fc0d2];
        for (let i = 0; i < 4; i++) jar(-0.21 + i * 0.078, 0.224, 0.045 + (i % 2) * 0.014, 1, caps[i % 3]!);
        for (let i = 0; i < 3; i++) jar(-0.17 + i * 0.08, 0.224, -0.03, 0.96, caps[(i + 1) % 3]!);
        for (let i = 0; i < 6; i++) jar(-0.2 + i * 0.079, 0.346, -0.068, 0.84, caps[(i * 2) % 3]!);
        bottle(s, 0.12, 0.224, -0.03, 0.096, 0xd9b45a, 1.57);
        // The coin box with its slot, and a card that says what it hopes.
        s.surface(SURFACE.paintedWood);
        const teal = vary(palette.teal, rnd, 0.15);
        block(s, [0.19, 0.256, 0.03], [0.046, 0.032, 0.042], teal, rnd, {
          soft: 0.007,
          wear: 0.4,
          turn: -0.12,
        });
        s.surface(SURFACE.plain);
        s.quad(
          [0.172, 0.2895, 0.024],
          [0.208, 0.2895, 0.02],
          [0.2085, 0.2895, 0.027],
          [0.1725, 0.2895, 0.031],
          palette.ink,
          [0, 1, 0],
        );
        // Her board: a skep, and a bee that is late for it.
        s.surface(SURFACE.paintedWood);
        cut(
          s,
          [
            [-0.2, -0.05],
            [0.2, -0.05],
            [0.205, 0],
            [0.19, 0.05],
            [0, 0.066],
            [-0.19, 0.05],
            [-0.205, 0],
          ],
          [0, 0.118, 0.108],
          [1, 0, 0],
          [0, 1, 0],
          0.012,
          palette.plasterCream,
          { edge: honey },
        );
        s.surface(SURFACE.plain);
        for (const [i, w] of [0.052, 0.048, 0.04, 0.027].entries())
          s.quad(
            [-0.12 - w, 0.08 + i * 0.02, 0.1145],
            [-0.12 + w, 0.08 + i * 0.02, 0.1145],
            [-0.12 + w * 0.9, 0.099 + i * 0.02, 0.1145],
            [-0.12 - w * 0.9, 0.099 + i * 0.02, 0.1145],
            i % 2 ? honey : 0xc07f1e,
            [0, 0, 1],
          );
        s.quad(
          [-0.13, 0.08, 0.1152],
          [-0.11, 0.08, 0.1152],
          [-0.112, 0.098, 0.1152],
          [-0.128, 0.098, 0.1152],
          palette.ink,
          [0, 0, 1],
        );
        for (const [y, w] of [
          [0.136, 0.086],
          [0.114, 0.07],
          [0.092, 0.08],
        ] as const)
          s.quad(
            [0.05 - w, y - 0.0045, 0.1145],
            [0.05 + w, y - 0.0045, 0.1145],
            [0.05 + w, y + 0.0045, 0.1145],
            [0.05 - w, y + 0.0045, 0.1145],
            0x5a4650,
            [0, 0, 1],
          );
        for (const [x, y, z] of [
          [-0.05, 0.31, 0.12],
          [0.14, 0.37, 0.05],
          [-0.25, 0.27, 0.13],
        ] as const) {
          s.blob(x, y, z, 0.009, 0.007, 0.007, 0xe0a63a, 0);
          s.blob(x + 0.004, y, z, 0.0035, 0.0074, 0.0074, palette.ink, 0);
          for (const k of [-1, 1])
            s.tri(
              [x, y + 0.005, z],
              [x - 0.004, y + 0.016, z + k * 0.012],
              [x + 0.008, y + 0.015, z + k * 0.01],
              palette.white,
              [0, 1, 0],
            );
        }
        cobble(s, -0.22, 0.13, 0.026, 0.022, 0xb9b0a2, rnd);
      },
      () => {
        s.surface(SURFACE.timber);
        for (const x of [-0.24, 0.24]) {
          farBox(s, x - 0.015, 0, -0.1, x + 0.015, 0.5, -0.07, oak, 'b t');
          farBox(s, x - 0.015, 0, 0.07, x + 0.015, 0.43, 0.1, oak, 'b t');
        }
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.275, 0.2, -0.09, 0.275, 0.224, 0.09, wood);
        farBox(s, -0.25, 0.03, -0.1, 0.25, 0.2, -0.085, tone(wood, -0.16), 'b t');
        s.quad(
          [-0.318, 0.543, -0.158],
          [0.318, 0.543, -0.158],
          [0.318, 0.443, 0.166],
          [-0.318, 0.443, 0.166],
          roof,
          [0, 1, 0.3],
        );
        s.quad(
          [-0.318, 0.443, 0.166],
          [0.318, 0.443, 0.166],
          [0.318, 0.426, 0.17],
          [-0.318, 0.426, 0.17],
          tone(roof, -0.25),
          [0, 0, 1],
        );
        s.quad(
          [-0.318, 0.53, -0.162],
          [0.318, 0.53, -0.162],
          [0.318, 0.426, 0.17],
          [-0.318, 0.426, 0.17],
          oak,
          [0, -1, 0],
        );
        s.surface(SURFACE.plain);
        farBox(s, -0.24, 0.224, -0.05, 0.05, 0.286, 0.07, honey, 'b');
        farBox(s, -0.23, 0.346, -0.095, 0.22, 0.404, -0.04, honey, 'b');
        s.surface(SURFACE.paintedWood);
        farBox(s, 0.144, 0.224, -0.012, 0.236, 0.288, 0.072, palette.teal, 'b');
        s.quad(
          [-0.2, 0.068, 0.114],
          [0.2, 0.068, 0.114],
          [0.19, 0.175, 0.114],
          [-0.19, 0.175, 0.114],
          palette.plasterCream,
          [0, 0, 1],
        );
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- Small iron and timber ------------------------------------------------------------------------

/** A bollard: a turned iron one, or (`params.stone`) a stone one a cart has been leaning on for years. */
export const bollard: Kit = {
  id: 'bollard',
  kind: 'decor',
  build: (opts) => {
    const stone = opts?.params?.stone === true;
    const body = stone ? palette.stone : 0x4c5058;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(stone ? SURFACE.plain : SURFACE.wroughtIron);
    s.levels(
      () => {
        if (stone)
          lathe(
            s,
            [
              [0.066, 0, tone(body, -0.3)],
              [0.064, 0.03, body],
              [0.054, 0.05, tone(body, 0.16)],
              [0.05, 0.148, body],
              [0.056, 0.158, tone(body, 0.24)],
              [0.056, 0.176, body],
              [0.044, 0.2, tone(body, 0.2)],
              [0.02, 0.216, tone(body, 0.28)],
              [0, 0.219, tone(body, 0.28)],
            ],
            9,
            { lean: [0.05, 0.03] },
          );
        else {
          lathe(
            s,
            [
              [0.064, 0, tone(body, -0.3)],
              [0.064, 0.016, body],
              [0.05, 0.026, tone(body, 0.3)],
              [0.043, 0.04, body],
              [0.036, 0.138, tone(body, 0.06)],
              [0.05, 0.148, tone(body, 0.36)],
              [0.05, 0.158, body],
              [0.034, 0.166, tone(body, -0.1)],
              [0.046, 0.18, tone(body, 0.2)],
              [0.043, 0.198, tone(body, 0.34)],
              [0.024, 0.213, tone(body, 0.44)],
              [0, 0.218, tone(body, 0.44)],
            ],
            10,
          );
          s.surface(SURFACE.plain);
          lathe(
            s,
            [
              [0.0425, 0.106, 0xe9e0cc],
              [0.0415, 0.128, 0xf7f0e1],
            ],
            10,
          );
        }
      },
      () => {
        farCylinder(s, 0, 0, 0.058, 0.042, 0, 0.17, body, 5, 0, false);
        farCylinder(s, 0, 0, 0.05, 0.022, 0.15, 0.216, tone(body, 0.2), 5);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/** A post to make fast to: a tarred baulk with an iron cap, a line round it that goes nowhere at present. */
export const mooringPost: Kit = {
  id: 'mooring-post',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 35);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.darkWood, rnd, 0.6);
    s.levels(
      () => {
        const at = { lean: [0.05, -0.03] as const, turn: 0.3 };
        s.surface(SURFACE.woodGrain);
        lathe(
          s,
          [
            [0.072, 0, tone(wood, -0.4)],
            [0.068, 0.1, tone(wood, -0.2)],
            [0.063, 0.2, wood],
            [0.061, 0.405, tone(wood, 0.08)],
          ],
          9,
          at,
        );
        s.surface(SURFACE.wroughtIron);
        lathe(
          s,
          [
            [0.063, 0.4, IRON],
            [0.069, 0.406, IRON],
            [0.067, 0.436, tone(IRON, 0.2)],
            [0.05, 0.452, tone(IRON, 0.36)],
            [0, 0.458, tone(IRON, 0.3)],
          ],
          9,
          at,
        );
        // A cross-bar through it to belay on.
        rod(
          s,
          [
            [-0.1, 0.345, -0.008],
            [0.13, 0.348, -0.012],
          ],
          0.0115,
          IRON,
          { sides: 6, caps: true },
        );
        s.surface(SURFACE.plain);
        for (let i = 0; i < 4; i++) {
          const y = 0.236 + i * 0.0205;
          const c = i % 2 ? tone(HEMP, -0.1) : HEMP;
          lathe(
            s,
            [
              [0.061, y - 0.01, tone(c, -0.3)],
              [0.079, y, c],
              [0.061, y + 0.01, tone(c, 0.15)],
            ],
            9,
            at,
          );
        }
        rod(
          s,
          [
            [0.078, 0.262, 0.01],
            ...hang([0.1, 0.23, 0.02], [0.3, 0.012, 0.075], 0.03, 4),
            [0.34, 0.008, 0.05],
            [0.33, 0.008, 0.015],
          ],
          0.0092,
          HEMP,
          { sides: 5, caps: true },
        );
        for (let i = 0; i < 8; i++) {
          const a = 1.2 + i * 0.6 + rnd() * 0.4;
          s.grassBlade(
            Math.cos(a) * 0.076,
            Math.sin(a) * 0.076,
            0.045 + rnd() * 0.05,
            0.011,
            0.02,
            a,
            0x5f8a48,
            0x9dc06a,
            1,
          );
        }
      },
      () => {
        s.surface(SURFACE.woodGrain);
        farCylinder(s, 0.006, 0, 0.068, 0.06, 0, 0.4, wood, 5, 0, false);
        s.surface(SURFACE.wroughtIron);
        farCylinder(s, 0.018, -0.01, 0.068, 0.05, 0.4, 0.455, IRON, 5);
        s.surface(SURFACE.plain);
        farCylinder(s, 0.01, -0.006, 0.078, 0.078, 0.224, 0.308, HEMP, 5);
        rod(
          s,
          [
            [0.1, 0.23, 0.02],
            [0.3, 0.012, 0.07],
            [0.335, 0.01, 0.02],
          ],
          0.011,
          HEMP,
          { sides: 3 },
        );
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/** Where the candle stand's glass sits (its light's anchor and its flame). */
const GLASS: [number, number, number, number, number, number] = [-0.032, 0.34, -0.032, 0.032, 0.41, 0.032];

/**
 * A candle stand: a wrought stem with a twist in it on three scrolled feet, a drip tray, a candle under a
 * hurricane glass and a spare stub beside it, about half a lantern's height. It lights and rests as the
 * lantern does (the glass is the lamplight's).
 */
export const candleStand: Kit = {
  id: 'candle-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 73);
    const iron = palette.metal;
    const tray = vary(mixHex(palette.metal, palette.mustard, 0.35), rnd, 0.3);
    const wax = 0xf0e2bc;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.3;
          const p = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
          rod(
            s,
            [
              p(0.006, 0.12),
              p(0.03, 0.102),
              p(0.056, 0.05),
              p(0.07, 0.014),
              p(0.088, 0.008),
              p(0.097, 0.018),
              p(0.09, 0.027),
            ],
            0.0062,
            iron,
            { sides: 4, taper: 0.7 },
          );
        }
        // The stem, twisted between two knops.
        const twist = Array.from({ length: 9 }, (_, i): V3 => [
          Math.cos(i * 1.57) * 0.0045,
          0.115 + i * 0.0205,
          Math.sin(i * 1.57) * 0.0045,
        ]);
        rod(s, twist, 0.0088, iron, { sides: 4 });
        for (const y of [0.112, 0.286])
          lathe(
            s,
            [
              [0.008, y - 0.012, iron],
              [0.0175, y, tone(iron, 0.24)],
              [0.008, y + 0.012, iron],
            ],
            7,
          );
        lathe(
          s,
          [
            [0.012, 0.296, iron],
            [0.058, 0.314, tray],
            [0.071, 0.336, tone(tray, 0.34)],
            [0.062, 0.33, tray],
            [0, 0.327, tone(tray, -0.1)],
          ],
          11,
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.07, 0.012, 0, 0.1, iron, 3, 0.3, false);
        farCylinder(s, 0, 0, 0.013, 0.012, 0.1, 0.3, iron, 4, Math.PI / 4, false);
        farCylinder(s, 0, 0, 0.055, 0.07, 0.305, 0.336, tray, 6);
      },
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() =>
      lathe(
        s,
        [
          [0.0095, 0.328, tone(wax, -0.1)],
          [0.0088, 0.362, wax],
          [0, 0.366, tone(wax, 0.3)],
        ],
        6,
        { x: 0.048, z: 0.012 },
      ),
    );
    // The hurricane glass: lit, waiting for the lamplighter, or dark resting unlit, as the lantern's.
    lampGlass(s, flameBox(...GLASS), opts);
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () =>
        lathe(
          s,
          [
            [0.036, 0.408, iron],
            [0.041, 0.414, tone(iron, 0.3)],
            [0.03, 0.426, iron],
            [0.022, 0.426, iron],
          ],
          8,
        ),
      () => farCylinder(s, 0, 0, 0.04, 0.03, 0.41, 0.425, iron, 4, Math.PI / 4),
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
  anchors: () => ({ lights: [[0, 0.375, 0]], flames: [flameBox(...GLASS)] }),
};

/** The weaver's stripes: a warm red, a sage and a mustard, each with the cream between. */
const AWNING_STRIPES = [0xa4574a, 0x7f9a7c, 0xc79a45] as const;
const AWNING_CREAM = 0xefe3cc;

/**
 * A yard of shade: a striped awning with a belly in it on four posts, guyed out behind, its front edge cut in
 * scallops. A shop front's, or a stall's, standing on its own; folk wait under it out of the sun.
 */
export const awning: Kit = {
  id: 'awning',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 72;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const main = vary(AWNING_STRIPES[seed % AWNING_STRIPES.length]!, rnd, 0.4);
    const oak = vary(palette.timber, rnd, 0.4);
    const [B, D] = [-0.18, 0.18];
    for (const x of [-0.29, 0.29]) {
      s.nearOnly(() => {
        s.surface(SURFACE.plain);
        for (const z of [B, D])
          block(s, [x, 0.011, z], [0.036, 0.011, 0.034], vary(palette.stone, rnd, 1), rnd, {
            soft: 0.006,
            rough: 0.002,
            turn: rnd() * 0.4,
          });
      });
      stallPost(s, x, B, 0.01, 0.585, oak, 0.03);
      stallPost(s, x, D, 0.01, 0.445, oak, 0.03);
      s.nearOnly(() => {
        s.surface(SURFACE.timber);
        for (const [z, y] of [
          [B, 0.5],
          [D, 0.37],
        ] as const)
          rod(
            s,
            [
              [x, y, z],
              [x - Math.sign(x) * 0.075, y + 0.062, z],
            ],
            0.0068,
            tone(oak, 0.1),
            { sides: 4 },
          );
      });
    }
    bellied(s, {
      x0: -0.325,
      x1: 0.325,
      zb: B - 0.02,
      yb: 0.588,
      zf: D + 0.04,
      yf: 0.448,
      colors: [main, AWNING_CREAM],
      stripes: 7,
      drop: 0.06,
    });
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
