// What a garden or a green has only for the love of it: water and a table for the birds, a loft for
// doves, a box for an owl, the shrine by the way, the two who founded the place in pale stone, and a
// carved hedgehog very pleased with himself.
import { mixHex, PLAIN_BLOB, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, block, cobble, cut, lathe, loft, off, rod, tone, unit, type Ring, type Turn } from './handwork';
import { flameBox, litGlass, restOf } from './lamplight';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const CORNER = Math.PI / 4;

// --- Birds ------------------------------------------------------------------------------------------

export interface BirdCoat {
  back: number;
  breast: number;
  belly: number;
  beak: number;
}
export const ROBIN: BirdCoat = { back: 0x8a6a4e, breast: 0xd8643a, belly: 0xefe4d2, beak: 0x5a4a44 };
export const DOVE: BirdCoat = { back: 0xf2efe8, breast: 0xf7f3ec, belly: 0xe6e2da, beak: 0xe0a080 };
const TIT: BirdCoat = { back: 0x6d93b4, breast: 0xf0d467, belly: 0xf3e3a0, beak: 0x4a4a52 };

/** A small bird on its feet at `p`, facing `turn` (0 is +x): a round breast, a tail, a head on one side. */
export function perched(s: ShapeBuilder, p: V3, turn: number, coat: BirdCoat, k = 1, peck = 0): void {
  const f: V3 = [Math.cos(turn), 0, Math.sin(turn)];
  const at = (a: number, y: number): V3 => [p[0] + f[0] * a * k, p[1] + y * k, p[2] + f[2] * a * k];
  const rings: Ring[] = [
    [at(-0.04, 0.026 + peck * 0.03), 0.004 * k, 0.0015 * k],
    [at(-0.022, 0.024 + peck * 0.014), 0.009 * k, 0.006 * k],
    [at(-0.006, 0.022), 0.0165 * k, 0.0155 * k],
    [at(0.012, 0.025 - peck * 0.008), 0.0165 * k, 0.0165 * k],
    [at(0.022, 0.038 - peck * 0.026), 0.011 * k, 0.0115 * k],
    [at(0.03, 0.044 - peck * 0.036), 0.0095 * k, 0.0095 * k],
    [at(0.038, 0.044 - peck * 0.04), 0.004 * k, 0.0045 * k],
  ];
  const was = s.currentSurface;
  s.surface(SURFACE.plain);
  loft(s, rings, 6, (t, up) => (up > 0.05 ? coat.back : t > 0.42 ? coat.breast : coat.belly));
  const b = at(0.038, 0.043 - peck * 0.04);
  const tip = at(0.049, 0.041 - peck * 0.05);
  const g: V3 = [-f[2], 0, f[0]];
  s.tri(off(b, g, 0.0026 * k), off(b, g, -0.0026 * k), tip, coat.beak, [0, 1, 0]);
  s.tri(off(b, g, 0.0026 * k), off(b, g, -0.0026 * k), tip, tone(coat.beak, -0.2), [0, -1, 0]);
  for (const d of [-1, 1]) {
    const e = off(at(0.031, 0.048 - peck * 0.036), g, d * 0.0088 * k);
    s.blob(e[0], e[1], e[2], 0.0021 * k, 0.0021 * k, 0.0021 * k, palette.ink, 0, PLAIN_BLOB);
    rod(
      s,
      [off(at(0.002, 0), g, d * 0.005 * k), off(at(0, 0.013), g, d * 0.005 * k)],
      0.0013 * k,
      coat.beak,
      { sides: 3 },
    );
  }
  s.surface(was);
}

/** A few blooms and blades somebody left at the foot of something, `r` out. */
function posy(s: ShapeBuilder, x: number, z: number, hexes: readonly number[], rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.flowers);
    for (const [i, h] of hexes.entries()) {
      const a = (i / hexes.length) * TAU + rnd();
      const [px, pz] = [x + Math.cos(a) * 0.014, z + Math.sin(a) * 0.014];
      const y = 0.034 + rnd() * 0.018;
      s.surface(SURFACE.plain);
      s.grassBlade(px, pz, y, 0.004, 0.004, a, 0x5f8a48, 0x7fa85a, 1);
      s.surface(SURFACE.flowers);
      s.bloom(px, y, pz, 0.0125, 0.009, h);
    }
    s.surface(SURFACE.plain);
  });
}

/** Blades of grass round a foot. */
function turf(s: ShapeBuilder, r: number, n: number, rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const q = r * (0.86 + rnd() * 0.36);
      s.grassBlade(
        Math.cos(a) * q,
        Math.sin(a) * q,
        0.03 + rnd() * 0.035,
        0.009,
        0.016,
        a,
        0x6f9a48,
        0xa8c86a,
        1,
      );
    }
  });
}

// --- The birdbath -----------------------------------------------------------------------------------

/**
 * A turned stone bath: a stepped foot, a waisted stem and a bowl with a scalloped lip, water in it and a
 * robin making up his mind on the edge. Resting `dry` it holds a stain and a leaf, and he has gone.
 */
export const birdbath: Kit = {
  id: 'birdbath',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const stone = vary(palette.stone, rnd, 0.6);
    const dry = restOf(opts) === 'dry';
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const n = 16;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        block(s, [0, 0.014, 0], [0.092, 0.014, 0.092], tone(stone, -0.1), rnd, { soft: 0.01, rough: 0.002 });
        lathe(
          s,
          [
            [0.07, 0.028, stone],
            [0.066, 0.042, tone(stone, 0.18)],
            [0.036, 0.056, tone(stone, -0.12)],
            [0.044, 0.09, stone],
            [0.028, 0.18, tone(stone, 0.05)],
            [0.03, 0.216, tone(stone, -0.08)],
            [0.044, 0.228, tone(stone, 0.18)],
            [0.04, 0.24, stone],
          ],
          9,
        );
        // The bowl: every other side of it stands out, and its lip with it.
        const at = (j: number, r: number, y: number): V3 => {
          const a = (j / n) * TAU;
          const k = r * (1 + (j % 2 ? -0.045 : 0.03));
          return [Math.cos(a) * k, y + (j % 2 ? -0.003 : 0.002) * (r > 0.13 ? 1 : 0), Math.sin(a) * k];
        };
        const shell: Turn[] = [
          [0.04, 0.24, tone(stone, -0.14)],
          [0.1, 0.256, stone],
          [0.142, 0.288, tone(stone, 0.06)],
          [0.15, 0.308, tone(stone, 0.2)],
          [0.138, 0.314, tone(stone, 0.3)],
          [0.124, 0.3, tone(stone, -0.16)],
          [0.1, 0.29, tone(stone, -0.24)],
        ];
        for (let k = 0; k + 1 < shell.length; k++)
          for (let j = 0; j < n; j++) {
            const [[r0, y0, h0], [r1, y1, h1]] = [shell[k]!, shell[k + 1]!];
            const a = ((j + 0.5) / n) * TAU;
            const o = unit([Math.cos(a) * (y1 - y0), r0 - r1, Math.sin(a) * (y1 - y0)]);
            s.triN(at(j, r0, y0), at(j + 1, r0, y0), at(j + 1, r1, y1), o, h0, h0, h1);
            s.triN(at(j, r0, y0), at(j + 1, r1, y1), at(j, r1, y1), o, h0, h1, h1);
          }
        const floor = dry ? palette.basinStain : palette.waterShallow;
        if (!dry) s.surface(SURFACE.plain);
        const y = dry ? 0.2905 : 0.303;
        const r = dry ? 0.1 : 0.126;
        lathe(
          s,
          [
            [r, y, dry ? floor : tone(floor, 0.34)],
            [r * 0.72, y, dry ? palette.basinDry : floor],
            [0, y, dry ? tone(palette.basinDry, -0.1) : mixHex(floor, palette.waterDeep, 0.35)],
          ],
          n,
        );
        s.surface(SURFACE.plain);
        if (dry) {
          cut(
            s,
            [
              [-0.02, 0],
              [0, 0.01],
              [0.022, 0.002],
              [0, -0.01],
            ],
            [0.03, 0.294, -0.02],
            [1, 0.1, 0],
            [0, 0.1, 1],
            0.001,
            0xa8703a,
            { noEdge: true },
          );
          return;
        }
        // Rings, where he has just dipped his beak.
        for (const [r0, r1] of [
          [0.014, 0.019],
          [0.032, 0.036],
        ] as const)
          for (let j = 0; j < 9; j++) {
            const q = (i: number, rr: number): V3 => [
              0.07 + Math.cos((i / 9) * TAU) * rr,
              y + 0.0008,
              0.03 + Math.sin((i / 9) * TAU) * rr,
            ];
            s.quad(q(j, r0), q(j + 1, r0), q(j + 1, r1), q(j, r1), 0xe9f7f6, [0, 1, 0]);
          }
        perched(s, [0.138, 0.312, 0.028], Math.PI + 0.3, ROBIN, 1.15);
      },
      () => {
        farBox(s, -0.09, 0, -0.09, 0.09, 0.03, 0.09, tone(stone, -0.1));
        farCylinder(s, 0, 0, 0.05, 0.036, 0.03, 0.24, stone, 6, 0, false);
        farCylinder(s, 0, 0, 0.05, 0.15, 0.24, 0.31, tone(stone, 0.06), 8, 0, false);
        if (!dry) s.surface(SURFACE.plain);
        farCylinder(s, 0, 0, 0.148, 0, 0.3095, 0.3105, dry ? palette.basinStain : palette.waterShallow, 8);
        s.surface(SURFACE.plain);
        if (!dry) farBox(s, 0.106, 0.31, 0.005, 0.166, 0.36, 0.045, ROBIN.back);
      },
    );
    turf(s, 0.12, 8, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The bird table ----------------------------------------------------------------------------------

/** A post on crossed feet, a tray with a lip, a little thatch on four sticks: seed on it, a robin at it and a tit upside down. */
export const birdTable: Kit = {
  id: 'bird-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 501);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.wood, rnd, 0.5);
    const straw = vary(palette.roofThatch, rnd, 0.3);
    const roof = (t: number, d: number): [number, number] => [
      0.654 - 0.098 * t - 0.016 * t * t,
      d * 0.13 * t,
    ];
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const [a, b] of [
          [
            [-0.1, 0.012, 0],
            [0.1, 0.012, 0],
          ],
          [
            [0, 0.03, -0.1],
            [0, 0.03, 0.1],
          ],
        ] as [V3, V3][])
          bar(s, a, b, palette.darkWood, { w: 0.03, h: 0.022, wear: 0.24, noBase: true });
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          bar(s, [dx * 0.076, 0.03, dz * 0.076], [dx * 0.014, 0.11, dz * 0.014], palette.darkWood, {
            w: 0.014,
            h: 0.014,
            soft: 0,
            open: 'ab',
          });
        rod(
          s,
          [
            [0, 0.03, 0],
            [0.003, 0.42, 0],
          ],
          0.021,
          wood,
          { sides: 6, taper: 0.84 },
        );
        for (const z of [-0.062, 0, 0.062])
          bar(s, [-0.124, 0.429, z], [0.124, 0.429, z], vary(wood, rnd, 0.9), {
            w: 0.0605,
            h: 0.014,
            wear: 0.24,
          });
        for (const z of [-0.092, 0.092])
          bar(s, [-0.13, 0.443, z], [0.13, 0.443, z], palette.darkWood, { w: 0.011, h: 0.022, wear: 0.36 });
        for (const x of [-0.124, 0.124])
          bar(s, [x, 0.443, -0.088], [x, 0.443, 0.088], palette.darkWood, {
            w: 0.011,
            h: 0.022,
            wear: 0.36,
            open: 'ab',
          });
        for (const x of [-0.104, 0.104])
          for (const z of [-0.074, 0.074])
            rod(
              s,
              [
                [x, 0.436, z],
                [x * 0.98, 0.57, z * 0.96],
              ],
              0.0072,
              wood,
              { sides: 4 },
            );
        // Thatch in two coats, its eaves cut straight and its ridge a rolled block.
        s.surface(SURFACE.thatch);
        const L = 0.158;
        for (const d of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const [t0, t1] = [i / 3, (i + 1) / 3];
            const [[y0, z0], [y1, z1]] = [roof(t0, d), roof(t1, d)];
            const c = tone(straw, 0.12 - i * 0.08);
            s.quad([-L, y0, z0], [L, y0, z0], [L, y1, z1], [-L, y1, z1], c, [0, 1, d * 0.8]);
          }
          const [ye, ze] = roof(1, d);
          s.quad(
            [-L, ye, ze],
            [L, ye, ze],
            [L, ye - 0.026, ze - d * 0.012],
            [-L, ye - 0.026, ze - d * 0.012],
            tone(straw, -0.24),
            [0, -0.3, d],
          );
          s.quad(
            [-L, ye - 0.026, ze - d * 0.012],
            [L, ye - 0.026, ze - d * 0.012],
            [L, 0.614, 0],
            [-L, 0.614, 0],
            tone(straw, -0.42),
            [0, -1, d * 0.5],
          );
          for (const e of [-1, 1]) {
            s.quad(
              [e * L, ye, ze],
              [e * L, roof(0, d)[0], 0],
              [e * L, 0.614, 0],
              [e * L, ye - 0.026, ze - d * 0.012],
              tone(straw, -0.16),
              [e, 0, 0],
            );
          }
        }
        rod(
          s,
          [
            [-L - 0.004, 0.654, 0],
            [0, 0.65, 0],
            [L + 0.004, 0.654, 0],
          ],
          0.0165,
          tone(straw, -0.12),
          { sides: 6, caps: true },
        );
        s.surface(SURFACE.plain);
        for (let i = 0; i < 12; i++) {
          const [x, z] = [(rnd() - 0.5) * 0.18, (rnd() - 0.5) * 0.12];
          s.tri(
            [x, 0.4372, z],
            [x + 0.008, 0.4372, z + 0.003],
            [x + 0.003, 0.441, z + 0.007],
            i % 3 ? 0xe3c987 : 0x6b4f3c,
            [0, 1, 0],
          );
        }
        perched(s, [0.034, 0.4365, 0.026], 0.5, ROBIN, 1.1, 0.7);
        perched(s, [-0.07, 0.453, -0.092], -1.2, TIT, 0.92);
      },
      () => {
        farBox(s, -0.1, 0, -0.014, 0.1, 0.024, 0.014, palette.darkWood);
        farBox(s, -0.014, 0, -0.1, 0.014, 0.024, 0.1, palette.darkWood);
        farCylinder(s, 0, 0, 0.024, 0.019, 0.02, 0.42, wood, 4, CORNER, false);
        farBox(s, -0.13, 0.42, -0.096, 0.13, 0.452, 0.096, wood, '');
        for (const x of [-0.1, 0.1])
          farBox(s, x - 0.008, 0.45, -0.078, x + 0.008, 0.56, 0.078, tone(wood, -0.2), 'tb');
        s.surface(SURFACE.thatch);
        s.gable(-0.16, -0.13, 0.16, 0.13, 0.522, 0.668, straw, true);
      },
    );
    turf(s, 0.09, 7, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The owl box ---------------------------------------------------------------------------------------

/** A deep box of weathered boards on a rough pole: a big round hole facing +z, a perch under it, a sloped lid, and two pale eyes if you look. */
export const owlBox: Kit = {
  id: 'owl-box',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 48);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const bark = vary(palette.bark, rnd, 0.6);
    const box = vary(0xb59872, rnd, 0.6);
    const lid = vary(palette.darkWood, rnd, 0.5);
    const dark = 0x2c2028;
    const CY = 0.644;
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        lathe(
          s,
          [
            [0.06, 0, tone(bark, -0.24)],
            [0.046, 0.03, bark],
            [0.04, 0.2, tone(bark, 0.08)],
            [0.036, 0.36, bark],
            [0.033, 0.52, tone(bark, 0.06)],
          ],
          7,
          { lean: [0.012, 0] },
        );
        rod(
          s,
          [
            [0.02, 0.24, 0],
            [0.06, 0.272, 0.006],
            [0.088, 0.312, 0.012],
          ],
          0.0115,
          bark,
          { sides: 5, taper: 0.6, tip: 0xd9b98a, caps: true },
        );
        rod(
          s,
          [
            [-0.016, 0.38, 0],
            [-0.058, 0.396, -0.008],
            [-0.078, 0.426, -0.012],
          ],
          0.0095,
          bark,
          { sides: 5, taper: 0.6, tip: 0xd9b98a, caps: true },
        );
        // Its sides: boards edge to edge, each weathered its own way.
        const [x1, z1, y0, y1] = [0.104, 0.094, 0.502, 0.752];
        for (let i = 0; i < 4; i++) {
          const [a, b] = [-x1 + (i * x1) / 2, -x1 + ((i + 1) * x1) / 2];
          for (const d of [-1, 1]) {
            const c = tone(vary(box, rnd, 1.4), (rnd() - 0.6) * 0.16);
            s.quad(
              [a + 0.0012, y0, d * z1],
              [b - 0.0012, y0, d * z1],
              [b - 0.0012, y1, d * z1],
              [a + 0.0012, y1, d * z1],
              c,
              [0, 0, d],
            );
            const [e, f] = [-z1 + (i * z1) / 2, -z1 + ((i + 1) * z1) / 2];
            s.quad(
              [d * x1, y0, e + 0.0012],
              [d * x1, y0, f - 0.0012],
              [d * x1, y1, f - 0.0012],
              [d * x1, y1, e + 0.0012],
              tone(vary(box, rnd, 1.4), -0.06),
              [d, 0, 0],
            );
          }
        }
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            bar(s, [x * x1, y0 - 0.004, z * z1], [x * x1, y1, z * z1], tone(box, -0.3), {
              w: 0.018,
              h: 0.018,
              up: [0, 0, 1],
              soft: 0.4,
              edges: 'all',
              open: 'b',
            });
        bar(s, [-0.118, 0.496, 0], [0.118, 0.496, 0], lid, { w: 0.2, h: 0.014, wear: 0.34 });
        // The lid: three boards running down to the front, a batten across, moss at the back.
        for (let i = 0; i < 3; i++) {
          const x = -0.093 + i * 0.093;
          const c = tone(vary(lid, rnd, 0.9), 0.06);
          bar(s, [x, 0.815, -0.132], [x, 0.766, 0.156], i === 0 ? mixHex(c, 0x86a05a, 0.26) : c, {
            w: 0.0915,
            h: 0.02,
            wear: 0.36,
          });
        }
        bar(s, [-0.142, 0.8155, -0.08], [0.142, 0.8155, -0.08], lid, { w: 0.022, h: 0.012, wear: 0.4 });
        // The hole, its worn rim, the dark in it.
        const ring = (r: number, j: number, z: number): V3 => [
          Math.cos((j / 12) * TAU) * r,
          CY + Math.sin((j / 12) * TAU) * r,
          z,
        ];
        for (let j = 0; j < 12; j++) {
          s.quad(
            ring(0.068, j, z1 + 0.001),
            ring(0.068, j + 1, z1 + 0.001),
            ring(0.056, j + 1, z1 + 0.004),
            ring(0.056, j, z1 + 0.004),
            tone(box, 0.4),
            [0, 0, 1],
          );
          s.tri(
            [0, CY, z1 + 0.0026],
            ring(0.056, j, z1 + 0.0026),
            ring(0.056, j + 1, z1 + 0.0026),
            dark,
            [0, 0, 1],
          );
        }
        s.surface(SURFACE.plain);
        for (const x of [-0.02, 0.02])
          for (let j = 0; j < 7; j++) {
            const q = (i: number, r: number, z: number): V3 => [
              x + Math.cos((i / 7) * TAU) * r,
              CY + 0.004 + Math.sin((i / 7) * TAU) * r,
              z,
            ];
            s.tri(
              [x, CY + 0.004, z1 + 0.0036],
              q(j, 0.0105, z1 + 0.0036),
              q(j + 1, 0.0105, z1 + 0.0036),
              0xf2d98a,
              [0, 0, 1],
            );
            s.tri(
              [x, CY + 0.004, z1 + 0.0044],
              q(j, 0.005, z1 + 0.0044),
              q(j + 1, 0.005, z1 + 0.0044),
              dark,
              [0, 0, 1],
            );
          }
        s.surface(SURFACE.woodGrain);
        rod(
          s,
          [
            [0, 0.556, 0.088],
            [0, 0.558, 0.176],
          ],
          0.0095,
          lid,
          { sides: 5, caps: true },
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.052, 0.034, 0, 0.5, bark, 4, 0, false);
        farBox(s, -0.108, 0.49, -0.1, 0.108, 0.775, 0.1, box, 'b');
        for (const [y, d] of [
          [0.022, 1],
          [0, -1],
        ] as const)
          s.quad(
            [-0.14, 0.804 + y, -0.132],
            [0.14, 0.804 + y, -0.132],
            [0.14, 0.755 + y, 0.156],
            [-0.14, 0.755 + y, 0.156],
            lid,
            [0, d, 0.15 * d],
          );
        s.quad(
          [-0.14, 0.755, 0.156],
          [0.14, 0.755, 0.156],
          [0.14, 0.777, 0.156],
          [-0.14, 0.777, 0.156],
          tone(lid, 0.3),
          [0, 0, 1],
        );
        s.surface(SURFACE.plain);
        for (let j = 0; j < 6; j++) {
          const q = (i: number): V3 => [
            Math.cos((i / 6) * TAU) * 0.06,
            CY + Math.sin((i / 6) * TAU) * 0.06,
            0.102,
          ];
          s.tri([0, CY, 0.102], q(j), q(j + 1), dark, [0, 0, 1]);
        }
      },
    );
    turf(s, 0.062, 7, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The dovecote ----------------------------------------------------------------------------------------

/** A whitewashed loft on a tall braced post: arched doors on every face with a ledge under them, a swept shingle hat, and its doves at home. */
export const dovecote: Kit = {
  id: 'dovecote',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 509);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const post = vary(palette.timber, rnd, 0.4);
    const white = vary(0xf7eedb, rnd, 0.2);
    const roof = vary(palette.roofTerracotta, rnd, 0.3);
    const teal = palette.teal;
    s.levels(
      () => {
        s.surface(SURFACE.woodGrain);
        for (const [a, b] of [
          [
            [-0.13, 0.016, 0],
            [0.13, 0.016, 0],
          ],
          [
            [0, 0.018, -0.13],
            [0, 0.018, 0.13],
          ],
        ] as [V3, V3][])
          bar(s, a, b, palette.darkWood, { w: 0.044, h: 0.032, wear: 0.24, noBase: true });
        bar(s, [0, 0.02, 0], [0, 0.67, 0], post, {
          w: 0.056,
          h: 0.056,
          up: [0, 0, 1],
          soft: 0.44,
          edges: 'all',
          wear: 0.2,
          open: 'ab',
          taper: 0.9,
        });
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          bar(s, [dx * 0.106, 0.03, dz * 0.106], [dx * 0.02, 0.15, dz * 0.02], post, {
            w: 0.02,
            h: 0.02,
            soft: 0,
            open: 'ab',
          });
          rod(
            s,
            [
              [dx * 0.022, 0.5, dz * 0.022],
              [dx * 0.036, 0.59, dz * 0.036],
              [dx * 0.088, 0.662, dz * 0.088],
            ],
            0.0105,
            post,
            { sides: 4 },
          );
        }
        // The loft: its floor, four boarded walls, a door with a round head in each, and a ledge.
        s.surface(SURFACE.paintedWood);
        const W = 0.112;
        bar(s, [-0.13, 0.67, 0], [0.13, 0.67, 0], teal, { w: 0.26, h: 0.018, wear: 0.3 });
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          const n: V3 = [Math.round(Math.cos(a)), 0, Math.round(Math.sin(a))];
          const u: V3 = [-n[2], 0, n[0]];
          const at = (x: number, y: number, o: number): V3 => off(off([0, y, 0], n, W + o), u, x);
          for (let i = 0; i < 3; i++) {
            const [p, q] = [-W + (i * 2 * W) / 3, -W + ((i + 1) * 2 * W) / 3];
            s.quad(
              at(p + 0.0008, 0.68, 0),
              at(q - 0.0008, 0.68, 0),
              at(q - 0.0008, 0.872, 0),
              at(p + 0.0008, 0.872, 0),
              vary(white, rnd, 0.5),
              n,
            );
          }
          for (const [x, y] of [
            [-0.05, 0.712],
            [0.05, 0.712],
            [0, 0.796],
          ] as const) {
            const w = 0.0225;
            const arch: [number, number][] = [
              [-w, 0],
              [w, 0],
            ];
            for (let i = 0; i <= 5; i++)
              arch.push([Math.cos((i / 5) * Math.PI) * w, 0.028 + Math.sin((i / 5) * Math.PI) * w]);
            s.surface(SURFACE.plain);
            for (let i = 1; i + 1 < arch.length; i++)
              s.tri(
                at(x + arch[0]![0], y + arch[0]![1], 0.0012),
                at(x + arch[i]![0], y + arch[i]![1], 0.0012),
                at(x + arch[i + 1]![0], y + arch[i + 1]![1], 0.0012),
                0x44343c,
                n,
              );
            s.surface(SURFACE.paintedWood);
            bar(s, at(x - w - 0.007, y - 0.004, 0.011), at(x + w + 0.007, y - 0.004, 0.011), teal, {
              w: 0.026,
              h: 0.007,
              wear: 0.36,
            });
          }
          const c = off(off([0, 0, 0], n, W), u, W);
          bar(s, [c[0], 0.676, c[2]], [c[0], 0.876, c[2]], tone(teal, 0.06), {
            w: 0.014,
            h: 0.014,
            up: n,
            soft: 0,
            open: 'ab',
          });
        }
        // The hat: shingles in four laps, swept out at the eave, a gilt ball on top.
        s.surface(SURFACE.tile);
        const Q = Math.SQRT2;
        const laps = [
          [0.182, 0.866],
          [0.122, 0.92],
          [0.078, 0.976],
          [0.04, 1.026],
          [0.012, 1.05],
        ] as const;
        lathe(
          s,
          [
            [0.1 * Q, 0.872, tone(roof, -0.4)],
            [0.182 * Q, 0.856, tone(roof, -0.24)],
          ],
          4,
          { turn: CORNER, flat: true },
        );
        for (let i = 0; i + 1 < laps.length; i++) {
          const [[r0, y0], [r1, y1]] = [laps[i]!, laps[i + 1]!];
          const c = vary(roof, rnd, 0.6);
          lathe(
            s,
            [
              [r0 * Q, y0 - 0.01, tone(c, 0.3)],
              [r0 * Q, y0, tone(c, 0.12)],
              [(r1 + 0.004) * Q, y1, c],
            ],
            4,
            { turn: CORNER, flat: true },
          );
        }
        s.surface(SURFACE.plain);
        lathe(
          s,
          [
            [0.01, 1.046, palette.mustard],
            [0.0185, 1.062, palette.mustard],
            [0.012, 1.078, tone(palette.mustard, 0.34)],
            [0, 1.086, palette.mustard],
          ],
          6,
        );
        perched(s, [0.134, 0.721, 0.05], 0.2, DOVE, 1.35);
        perched(s, [-0.05, 0.721, 0.134], 1.9, { ...DOVE, back: 0xc9ced6, breast: 0xd9dde2 }, 1.35);
        perched(s, [0.07, 0.935, 0.068], 2.6, DOVE, 1.25);
      },
      () => {
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.13, 0, -0.022, 0.13, 0.032, 0.022, palette.darkWood);
        farBox(s, -0.022, 0, -0.13, 0.022, 0.032, 0.13, palette.darkWood);
        farCylinder(s, 0, 0, 0.036, 0.034, 0.03, 0.66, post, 4, CORNER, false);
        s.surface(SURFACE.paintedWood);
        farBox(s, -0.13, 0.66, -0.13, 0.13, 0.68, 0.13, teal, '');
        farBox(s, -0.114, 0.68, -0.114, 0.114, 0.87, 0.114, white, 'tb');
        s.surface(SURFACE.plain);
        for (const k of [-1, 1]) {
          s.quad(
            [-0.07, 0.712, k * 0.1155],
            [0.07, 0.712, k * 0.1155],
            [0.02, 0.844, k * 0.1155],
            [-0.02, 0.844, k * 0.1155],
            0x6a565a,
            [0, 0, k],
          );
          s.quad(
            [k * 0.1155, 0.712, -0.07],
            [k * 0.1155, 0.712, 0.07],
            [k * 0.1155, 0.844, 0.02],
            [k * 0.1155, 0.844, -0.02],
            0x6a565a,
            [k, 0, 0],
          );
        }
        s.surface(SURFACE.tile);
        lathe(
          s,
          [
            [0.15, 0.874, tone(roof, -0.3)],
            [0.256, 0.86, roof],
            [0.11, 0.976, roof],
            [0, 1.08, tone(roof, 0.1)],
          ],
          4,
          { turn: CORNER, flat: true },
        );
      },
    );
    turf(s, 0.11, 8, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The founders ------------------------------------------------------------------------------------------

/** A figure in stone: a long coat with folds in it from the hem up, shoulders, a head and what is on it. */
function carved(
  s: ShapeBuilder,
  x: number,
  z: number,
  y: number,
  h: number,
  girth: number,
  stone: number,
  hat: 'brim' | 'hood',
): void {
  const n = 10;
  const folds = [
    [1.12, 0, -0.16, 0.13],
    [0.96, 0.12, 0, 0.12],
    [0.76, 0.42, 0.04, 0.07],
    [0.68, 0.52, -0.06, 0.02],
    [0.86, 0.68, 0.08, 0.02],
    [0.72, 0.76, 0.14, 0],
    [0.3, 0.8, -0.1, 0],
    [0.26, 0.82, -0.16, 0],
  ] as const;
  const at = (j: number, k: number): V3 => {
    const [r, t, , f] = folds[k]!;
    const a = (j / n) * TAU;
    const rr = girth * r * (1 + (j % 2 ? -f : f));
    return [x + Math.cos(a) * rr, y + t * h, z + Math.sin(a) * rr * 0.82];
  };
  for (let k = 0; k + 1 < folds.length; k++)
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * TAU;
      const up = (folds[k]![0] - folds[k + 1]![0]) * 0.6;
      const o = unit([Math.cos(a), up, Math.sin(a)]);
      const [c0, c1] = [
        tone(stone, folds[k]![2] + (j % 2 ? -0.08 : 0.04)),
        tone(stone, folds[k + 1]![2] + (j % 2 ? -0.08 : 0.04)),
      ];
      s.triN(at(j, k), at(j + 1, k), at(j + 1, k + 1), o, c0, c0, c1);
      s.triN(at(j, k), at(j + 1, k + 1), at(j, k + 1), o, c0, c1, c1);
    }
  const head = y + h * 0.895;
  const r = girth * 0.42;
  s.blob(x, head, z, r, r * 1.16, r, stone, 1);
  // A nose, for there to be a way they are looking.
  s.tri(
    [x - 0.004, head + r * 0.2, z + r * 0.92],
    [x + 0.004, head + r * 0.2, z + r * 0.92],
    [x, head - r * 0.12, z + r * 1.32],
    tone(stone, 0.2),
    [0, 0.4, 1],
  );
  if (hat === 'brim')
    lathe(
      s,
      [
        [r * 1.9, head + r * 0.42, tone(stone, -0.14)],
        [r * 1.96, head + r * 0.56, tone(stone, 0.2)],
        [r * 1.04, head + r * 0.66, stone],
        [r * 0.9, head + r * 1.36, tone(stone, 0.1)],
        [0, head + r * 1.46, tone(stone, 0.2)],
      ],
      9,
      { x, z },
    );
  else
    loft(
      s,
      [
        [[x, head + r * 1.24, z + r * 0.1], r * 0.34, r * 0.3],
        [[x, head + r * 0.9, z - r * 0.34], r * 0.98, r * 0.7],
        [[x, head + r * 0.1, z - r * 0.52], r * 1.16, r * 0.8],
        [[x, head - r * 0.8, z - r * 0.3], r * 1.2, r * 0.9],
      ],
      7,
      (t, up) => tone(stone, 0.1 * up - 0.06 * t),
    );
}

/**
 * The two who founded the place, in pale limestone on a stepped plinth: one in a broad hat with a staff,
 * pointing up the valley, the other in a hood with the plan rolled under one arm. A plaque on the front
 * and flowers left by somebody.
 */
export const foundersStatue: Kit = {
  id: 'founders-statue',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 513);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.2);
    const pale = vary(mixHex(palette.plasterCream, palette.stone, 0.35), rnd, 0.08);
    const brass = mixHex(palette.metal, palette.mustard, 0.55);
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        block(s, [0, 0.022, 0], [0.242, 0.022, 0.202], tone(stone, -0.14), rnd, {
          soft: 0.012,
          rough: 0.002,
        });
        block(s, [0, 0.062, 0], [0.206, 0.018, 0.168], tone(stone, -0.06), rnd, {
          soft: 0.012,
          rough: 0.002,
        });
        // The die in two courses, and a cornice.
        for (const [y, h] of [
          [0.128, 0.048],
          [0.226, 0.05],
        ] as const)
          for (const d of [-1, 1])
            block(s, [d * 0.0865, y, 0], [0.0855, h, 0.136], vary(stone, rnd, 0.8), rnd, {
              soft: 0.007,
              rough: 0.0014,
              wear: 0.16,
            });
        block(s, [0, 0.302, 0], [0.196, 0.026, 0.158], tone(stone, 0.1), rnd, {
          soft: 0.018,
          batter: 0.94,
          wear: 0.24,
        });
        s.surface(SURFACE.plain);
        const [px, py, pz] = [0, 0.18, 0.1405];
        cut(
          s,
          [
            [-0.076, -0.046],
            [0.076, -0.046],
            [0.082, -0.034],
            [0.082, 0.034],
            [0.076, 0.046],
            [-0.076, 0.046],
            [-0.082, 0.034],
            [-0.082, -0.034],
          ],
          [px, py, pz],
          [1, 0, 0],
          [0, 1, 0],
          0.008,
          brass,
          { edge: tone(brass, 0.4) },
        );
        for (let i = 0; i < 3; i++) {
          const w = [0.05, 0.062, 0.036][i]!;
          s.quad(
            [-w, 0.196 - i * 0.02, 0.1452],
            [w, 0.196 - i * 0.02, 0.1452],
            [w, 0.203 - i * 0.02, 0.1452],
            [-w, 0.203 - i * 0.02, 0.1452],
            tone(brass, 0.5),
            [0, 0, 1],
          );
        }
        s.surface(SURFACE.stone);
        const y = 0.328;
        block(s, [0, y + 0.008, 0], [0.16, 0.01, 0.1], tone(pale, -0.12), rnd, { soft: 0.008, rough: 0.004 });
        carved(s, -0.068, 0, y + 0.012, 0.33, 0.066, pale, 'brim');
        carved(s, 0.082, -0.012, y + 0.012, 0.28, 0.07, tone(pale, -0.04), 'hood');
        // An arm out, pointing; the other hand on the staff.
        rod(
          s,
          [
            [-0.03, 0.572, 0.016],
            [0.026, 0.59, 0.042],
            [0.088, 0.634, 0.066],
          ],
          0.0165,
          pale,
          { sides: 5, taper: 0.62, tip: tone(pale, 0.12), caps: true },
        );
        rod(
          s,
          [
            [-0.104, 0.57, 0.012],
            [-0.136, 0.522, 0.04],
            [-0.13, 0.49, 0.062],
          ],
          0.015,
          pale,
          { sides: 5, taper: 0.7 },
        );
        rod(
          s,
          [
            [-0.126, y + 0.014, 0.07],
            [-0.13, 0.62, 0.062],
          ],
          0.0066,
          tone(pale, -0.1),
          { sides: 5, caps: true },
        );
        // The plan, rolled, under an arm.
        rod(
          s,
          [
            [0.036, 0.498, 0.05],
            [0.166, 0.514, 0.022],
          ],
          0.0155,
          tone(pale, 0.22),
          { sides: 6, caps: true },
        );
        rod(
          s,
          [
            [0.128, 0.536, 0],
            [0.152, 0.492, 0.03],
            [0.106, 0.484, 0.062],
          ],
          0.0148,
          tone(pale, -0.04),
          { sides: 5, taper: 0.8, caps: true },
        );
      },
      () => {
        farBox(s, -0.24, 0, -0.2, 0.24, 0.05, 0.2, tone(stone, -0.12));
        farBox(s, -0.176, 0.05, -0.14, 0.176, 0.28, 0.14, stone, 'bt');
        farBox(s, -0.196, 0.28, -0.158, 0.196, 0.33, 0.158, tone(stone, 0.1));
        s.surface(SURFACE.plain);
        s.quad(
          [-0.078, 0.136, 0.143],
          [0.078, 0.136, 0.143],
          [0.078, 0.224, 0.143],
          [-0.078, 0.224, 0.143],
          brass,
          [0, 0, 1],
        );
        s.surface(SURFACE.stone);
        for (const [x, z, h, g] of [
          [-0.068, 0, 0.33, 0.066],
          [0.082, -0.012, 0.28, 0.07],
        ] as const) {
          farCylinder(s, x, z, g * 1.1, g * 0.72, 0.33, 0.33 + h * 0.76, pale, 5, 0.3, false);
          farCylinder(s, x, z, g * 0.72, g * 0.3, 0.33 + h * 0.76, 0.33 + h * 0.8, pale, 5, 0.3, false);
          farCylinder(s, x, z, g * 0.46, g * 0.42, 0.33 + h * 0.8, 0.33 + h * 1.04, pale, 5, 0.3);
        }
        farCylinder(s, -0.068, 0, 0.054, 0.03, 0.645, 0.69, tone(pale, 0.1), 6);
        rod(
          s,
          [
            [-0.03, 0.572, 0.016],
            [0.088, 0.634, 0.066],
          ],
          0.017,
          pale,
          { sides: 3 },
        );
        rod(
          s,
          [
            [-0.13, 0.33, 0.066],
            [-0.13, 0.62, 0.062],
          ],
          0.009,
          pale,
          { sides: 3 },
        );
      },
    );
    for (const [x, z] of [
      [-0.09, 0.224],
      [0.05, 0.23],
      [0.12, 0.214],
    ] as const)
      posy(s, x, z, [palette.flowerA, palette.flowerB, palette.flowerD], rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The hedgehog -------------------------------------------------------------------------------------------

/** The garden gnome's woodland cousin: carved and painted, in a red toadstool cap, on a mossy stone, looking pleased with himself. He faces +x. */
export const carvedHedgehog: Kit = {
  id: 'carved-hedgehog',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 507);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.5);
    const coat = vary(0x7a563c, rnd, 0.3);
    const face = 0xe3c39a;
    const red = palette.accentRed;
    const spine: Ring[] = [
      [[-0.086, 0.086, 0], 0.012, 0.012],
      [[-0.066, 0.092, 0], 0.045, 0.042],
      [[-0.03, 0.1, 0], 0.063, 0.058],
      [[0.012, 0.1, 0], 0.062, 0.056],
      [[0.044, 0.092, 0], 0.046, 0.043],
      [[0.07, 0.084, 0], 0.028, 0.026],
      [[0.098, 0.08, 0], 0.011, 0.011],
      [[0.107, 0.08, 0], 0.003, 0.003],
    ];
    const cap = (points: readonly Turn[], sides: number): void =>
      lathe(s, points, sides, { x: 0.03, lean: [0.06, 0.02] });
    s.levels(
      () => {
        s.surface(SURFACE.stone);
        cobble(s, 0, 0, 0.13, 0.052, mixHex(stone, 0x86a05a, 0.3), rnd);
        cobble(s, -0.1, 0.066, 0.036, 0.026, stone, rnd);
        s.surface(SURFACE.paintedWood);
        loft(s, spine, 9, (t, up) =>
          t > 0.52 ? tone(face, up < -0.2 ? -0.12 : 0.06) : up < -0.45 ? tone(face, -0.08) : coat,
        );
        // Spines, in rows that lie back, each a chip out of the wood with a pale tip.
        for (let r = 0; r < 6; r++) {
          const [[p, w, h]] = [spine[1 + Math.min(3, Math.floor(r * 0.7))]!];
          const t = r / 5;
          const x = -0.076 + t * 0.108;
          for (let j = 0; j < 9; j++) {
            const a = ((j + (r % 2) * 0.5) / 9) * Math.PI * 1.06 - 0.05;
            const [k, m] = [w * (0.96 + 0.06 * Math.sin(r)), h];
            const o: V3 = [0, Math.sin(a), Math.cos(a)];
            const c: V3 = [x, p[1] + Math.sin(a) * m * 0.97, Math.cos(a) * k * 0.97];
            const tip: V3 = [c[0] - 0.03, c[1] + o[1] * 0.021, c[2] + o[2] * 0.021];
            const side: V3 = [0, -o[2], o[1]];
            const [q0, q1] = [off(c, side, 0.0078), off(c, side, -0.0078)];
            const top: V3 = [c[0] + 0.006, c[1] + o[1] * 0.009, c[2] + o[2] * 0.009];
            s.triN(q0, top, tip, unit(off(o, side, 0.7)), tone(coat, -0.24), tone(coat, -0.1), 0xe9d3a8);
            s.triN(q1, top, tip, unit(off(o, side, -0.7)), tone(coat, -0.3), tone(coat, -0.16), 0xd9bf90);
          }
        }
        s.surface(SURFACE.plain);
        s.blob(0.109, 0.082, 0, 0.0085, 0.0075, 0.0085, palette.ink, 0, PLAIN_BLOB);
        for (const z of [-1, 1]) {
          // Eyes shut to two smiling lines, a rosy cheek, an ear, two paws.
          rod(
            s,
            [
              [0.078, 0.095, z * 0.0195],
              [0.0755, 0.1005, z * 0.0235],
              [0.069, 0.099, z * 0.0285],
            ],
            0.0022,
            palette.ink,
            { sides: 3 },
          );
          s.blob(0.07, 0.082, z * 0.0262, 0.0055, 0.0045, 0.003, 0xe39a84, 0, PLAIN_BLOB);
          s.blob(0.047, 0.127, z * 0.032, 0.007, 0.0105, 0.0095, tone(face, -0.14), 0, PLAIN_BLOB);
          s.blob(0.056, 0.05, z * 0.026, 0.014, 0.0085, 0.01, tone(face, -0.06), 0, PLAIN_BLOB);
          s.blob(-0.03, 0.05, z * 0.04, 0.017, 0.0085, 0.012, tone(face, -0.14), 0, PLAIN_BLOB);
        }
        rod(
          s,
          [
            [0.094, 0.0705, -0.011],
            [0.0965, 0.0675, 0],
            [0.094, 0.0705, 0.011],
          ],
          0.0017,
          palette.ink,
          { sides: 3 },
        );
        s.surface(SURFACE.paintedWood);
        cap(
          [
            [0.03, 0.142, 0xf3e6cc],
            [0.056, 0.138, tone(red, -0.2)],
            [0.06, 0.148, red],
            [0.046, 0.176, red],
            [0.022, 0.2, tone(red, 0.16)],
            [0, 0.21, tone(red, 0.24)],
          ],
          10,
        );
        s.surface(SURFACE.plain);
        for (const [a, r, y] of [
          [0.4, 0.05, 0.166],
          [1.6, 0.046, 0.174],
          [2.7, 0.051, 0.163],
          [3.9, 0.044, 0.177],
          [5.2, 0.05, 0.166],
          [1, 0.02, 0.202],
          [4.4, 0.022, 0.2],
        ] as const)
          s.blob(
            0.03 + 0.06 * y + Math.cos(a) * r,
            y,
            0.02 * y + Math.sin(a) * r,
            0.0068,
            0.0052,
            0.0068,
            palette.white,
            0,
            PLAIN_BLOB,
          );
      },
      () => {
        s.surface(SURFACE.stone);
        farCylinder(s, 0, 0, 0.126, 0.09, 0, 0.05, mixHex(stone, 0x86a05a, 0.3), 6);
        s.surface(SURFACE.paintedWood);
        loft(
          s,
          [spine[0]!, [[-0.04, 0.1, 0], 0.074, 0.068], [[0.03, 0.098, 0], 0.06, 0.054], spine[7]!],
          5,
          (t) => (t > 0.8 ? face : tone(coat, 0.1)),
        );
        cap(
          [
            [0.06, 0.142, red],
            [0.036, 0.186, red],
            [0, 0.212, tone(red, 0.2)],
          ],
          6,
        );
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The shrine ------------------------------------------------------------------------------------------------

const NICHE = flameBox(-0.026, 0.216, 0.022, 0.026, 0.296, 0.074);

/**
 * A shrine by the way: rough steps, a squat pillar with an arched niche in it that is really hollow, two
 * slabs of stone for a roof with moss on them, and a candle that is lit every night. A jar of flowers and
 * a dish for whatever a traveler has in their pocket.
 */
export const waysideShrine: Kit = {
  id: 'wayside-shrine',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 33);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.5);
    const slate = tone(palette.roofSlate, 0.1);
    const dark = 0x55464a;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        for (const [x, w] of [
          [-0.078, 0.078],
          [0.082, 0.074],
        ] as const)
          block(s, [x, 0.03, 0], [w - 0.001, 0.03, 0.126], vary(tone(stone, -0.14), rnd, 1.2), rnd, {
            soft: 0.014,
            rough: 0.005,
          });
        block(s, [0, 0.082, -0.006], [0.122, 0.023, 0.096], vary(stone, rnd, 0.8), rnd, {
          soft: 0.012,
          rough: 0.003,
        });
        // The pillar: the back and the two sides of the niche, a lintel cut to its arch, a sill.
        const [y0, y1] = [0.105, 0.4];
        block(s, [0, (y0 + y1) / 2, -0.042], [0.088, (y1 - y0) / 2, 0.026], tone(stone, 0.02), rnd, {
          soft: 0.008,
          rough: 0.002,
        });
        for (const d of [-1, 1])
          for (let i = 0; i < 3; i++) {
            const h = (y1 - y0) / 3;
            block(
              s,
              [d * 0.0665, y0 + h * (i + 0.5), 0.024],
              [0.0225, h / 2 - 0.001, 0.0445],
              vary(stone, rnd, 1.2),
              rnd,
              { soft: 0.008, rough: 0.0024 },
            );
          }
        block(s, [0, 0.151, 0.026], [0.045, 0.045, 0.043], vary(stone, rnd, 0.8), rnd, {
          soft: 0.006,
          rough: 0.002,
        });
        const arch: [number, number][] = [
          [-0.045, 0.4],
          [-0.045, 0.302],
        ];
        for (let i = 0; i <= 6; i++)
          arch.push([-Math.cos((i / 6) * Math.PI) * 0.044, 0.302 + Math.sin((i / 6) * Math.PI) * 0.044]);
        arch.push([0.045, 0.302], [0.045, 0.4]);
        cut(s, arch, [0, 0, 0.052], [1, 0, 0], [0, 1, 0], 0.03, stone, { edge: tone(stone, -0.24) });
        block(s, [0, 0.2, 0.05], [0.06, 0.0075, 0.03], tone(stone, 0.2), rnd, { soft: 0.005, wear: 0.36 });
        // The hollow behind it.
        s.surface(SURFACE.plain);
        s.quad(
          [-0.044, 0.2, -0.0155],
          [0.044, 0.2, -0.0155],
          [0.044, 0.36, -0.0155],
          [-0.044, 0.36, -0.0155],
          dark,
          [0, 0, 1],
        );
        // The candle: wax run down over the sill, and the flame by night.
        const wax = 0xf4e8c8;
        lathe(
          s,
          [
            [0.0165, 0.2075, tone(wax, -0.2)],
            [0.011, 0.212, wax],
            [0.0105, 0.24, wax],
            [0.007, 0.246, 0xfbf3dc],
            [0, 0.243, 0xfbf3dc],
          ],
          6,
          { z: 0.048 },
        );
        rod(
          s,
          [
            [0, 0.243, 0.048],
            [0.001, 0.253, 0.048],
          ],
          0.0014,
          palette.char,
          { sides: 3 },
        );
        litGlass(s, NICHE, 2, 'old', 'small');
        // The roof: two slabs, the upper lapping the lower, thick at the edge.
        s.surface(SURFACE.slate);
        for (const d of [-1, 1])
          for (let i = 0; i < 2; i++) {
            const c = vary(slate, rnd, 0.8);
            const [t0, t1] = [i * 0.46, 0.56 + i * 0.5];
            const p = (t: number, o: number): V3 => [d * 0.148 * t, 0.516 - 0.128 * t + o, 0];
            const [a, b] = [p(t0, 0.012 - i * 0.012), p(t1, 0.012 - i * 0.012)];
            const zs = 0.122 - i * 0.004;
            const lay = (q: V3, z: number): V3 => [q[0], q[1], z];
            s.quad(
              lay(a, -zs),
              lay(a, zs),
              lay(b, zs),
              lay(b, -zs),
              i === 0 && d < 0 ? mixHex(c, 0x86a05a, 0.4) : c,
              [d * 0.66, 0.75, 0],
            );
            const down = (q: V3): V3 => [q[0], q[1] - 0.017, q[2]];
            s.quad(lay(b, -zs), lay(b, zs), down(lay(b, zs)), down(lay(b, -zs)), tone(c, 0.24), [d, 0, 0]);
            for (const e of [-1, 1])
              s.quad(
                lay(a, e * zs),
                lay(b, e * zs),
                down(lay(b, e * zs)),
                down(lay(a, e * zs)),
                tone(c, 0.12),
                [0, 0, e],
              );
            s.quad(
              down(lay(a, -zs)),
              down(lay(a, zs)),
              down(lay(b, zs)),
              down(lay(b, -zs)),
              tone(c, -0.3),
              [0, -1, 0],
            );
          }
        s.surface(SURFACE.stone);
        for (const z of [-0.05, 0.062])
          cut(
            s,
            [
              [-0.092, 0.398],
              [0.092, 0.398],
              [0, 0.5],
            ],
            [0, 0, z],
            [1, 0, 0],
            [0, 1, 0],
            0.014,
            tone(stone, 0.04),
            { noEdge: true },
          );
        bar(s, [0, 0.526, -0.124], [0, 0.526, 0.124], tone(slate, -0.1), {
          w: 0.036,
          h: 0.02,
          wear: 0.3,
          soft: 0.6,
        });
        lathe(
          s,
          [
            [0.017, 0.532, stone],
            [0.0115, 0.546, tone(stone, -0.1)],
            [0.0205, 0.564, tone(stone, 0.14)],
            [0.012, 0.58, tone(stone, 0.24)],
            [0, 0.584, stone],
          ],
          7,
          { z: 0.06 },
        );
        // The dish and what is in it.
        s.surface(SURFACE.terracotta);
        lathe(
          s,
          [
            [0.018, 0.106, 0xb9764f],
            [0.0275, 0.114, 0xd99470],
            [0.025, 0.1145, 0xb9764f],
            [0, 0.108, 0x9a5f42],
          ],
          8,
          { x: 0.09, z: 0.066 },
        );
        s.surface(SURFACE.plain);
        for (const [x, z] of [
          [0.084, 0.064],
          [0.095, 0.07],
        ] as const)
          lathe(
            s,
            [
              [0.0058, 0.1115, palette.mustard],
              [0, 0.1125, tone(palette.mustard, 0.3)],
            ],
            6,
            { x, z },
          );
      },
      () => {
        farBox(s, -0.154, 0, -0.126, 0.154, 0.06, 0.126, tone(stone, -0.14));
        farBox(s, -0.12, 0.06, -0.1, 0.12, 0.105, 0.09, stone);
        farBox(s, -0.088, 0.105, -0.066, 0.088, 0.4, 0.068, tone(stone, 0.04), 'bt');
        s.surface(SURFACE.plain);
        s.quad(
          [-0.042, 0.2, 0.07],
          [0.042, 0.2, 0.07],
          [0.034, 0.336, 0.07],
          [-0.034, 0.336, 0.07],
          dark,
          [0, 0, 1],
        );
        litGlass(s, NICHE, 2, 'old', 'far');
        s.surface(SURFACE.slate);
        s.gable(-0.158, -0.122, 0.158, 0.122, 0.372, 0.532, slate, false);
        s.surface(SURFACE.stone);
        farBox(s, -0.018, 0.53, 0.044, 0.018, 0.58, 0.078, stone);
      },
    );
    posy(s, -0.1, 0.106, [palette.flowerB, palette.flowerD, palette.flowerC], rnd);
    posy(s, 0.02, 0.142, [palette.flowerD, palette.flowerA], rnd);
    turf(s, 0.16, 9, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
