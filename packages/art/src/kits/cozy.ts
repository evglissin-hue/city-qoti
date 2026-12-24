// The cozy set (content/cozyDecor.ts). Three pieces open from the first day (a bird table, a log
// seat, a wishing well) and sixteen earned ones, in the Painted Miniature's house style (decor.ts):
// small chunky primitives with rounded edges, warm paint and a little life on each (a bird, a duck,
// a book left open), centered on the origin, a tile across at most, under 400 triangles. Small
// touches are near-only, so a piece far off is its shape and its colors.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import { bar, block, cobble, tone } from './handwork';
import type { Kit, KitBuildOptions } from './types';

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');
const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]!;

/** A plump little bird (body, head, beak), facing +x, sat with its feet at y. */
function bird(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  body: number,
  k = 1,
  beak: number = palette.mustard,
): void {
  s.blob(x, y + 0.02 * k, z, 0.028 * k, 0.02 * k, 0.02 * k, body, 0);
  s.blob(x + 0.022 * k, y + 0.038 * k, z, 0.014 * k, 0.014 * k, 0.014 * k, body, 0);
  s.box(x + 0.034 * k, y + 0.034 * k, z - 0.003, x + 0.044 * k, y + 0.04 * k, z + 0.003, beak);
}

// --- Open from the first day ------------------------------------------------------------------

// --- Earned -----------------------------------------------------------------------------------

/** The garden bridge's hump, and the ellipse of its arch. */
const HUMP = { half: 0.38, rx: 0.165, ry: 0.1, ring: 0.034, side: 0.112 } as const;
const humpAt = (x: number): number => 0.06 + 0.12 * (1 - (x / HUMP.half) ** 2);

/**
 * A humped stone bridge over a garden rill: an arch of cut stones with its key, courses laid up to it on
 * both faces, setts over the hump, a coping that rides over with it and a squat pier at each corner. The
 * rill has a bed of pebbles, and something green has got in wherever it could.
 */
export const gardenBridge: Kit = {
  id: 'garden-bridge',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 515);
    const s = builder(opts);
    const { half, rx, ry, ring, side } = HUMP;
    const stone = vary(palette.stone, rnd, 0.4);
    const joint = tone(stone, -0.36);
    s.levels(
      () => {
        // The rill: broader and narrower as it comes, a paler thread down the middle of it.
        const M = 9;
        const at = (k: number, w: number, y: number): V3 => {
          const z = -0.45 + (k / M) * 0.9;
          return [Math.sin(k * 1.9) * 0.014 + w * (0.075 + Math.sin(k * 2.7 + 1) * 0.012), y, z];
        };
        s.surface(SURFACE.plain);
        for (let k = 0; k < M; k++) {
          s.quad(
            at(k, -1, 0.006),
            at(k, 1, 0.006),
            at(k + 1, 1, 0.006),
            at(k + 1, -1, 0.006),
            0x6fa9b4,
            [0, 1, 0],
          );
          if (k % 3 !== 2)
            s.quad(
              at(k, -0.1, 0.008),
              at(k, 0.22, 0.008),
              at(k + 1, 0.12, 0.008),
              at(k + 1, -0.16, 0.008),
              0xb9dbe0,
              [0, 1, 0],
            );
        }
        for (let k = 0; k < 14; k++) {
          const z = -0.42 + (k / 13) * 0.84 + (rnd() - 0.5) * 0.03;
          if (Math.abs(z) < side - 0.02) continue;
          const e = k % 2 ? 1 : -1;
          cobble(
            s,
            e * (0.086 + rnd() * 0.016),
            z,
            0.02 + rnd() * 0.013,
            0.016 + rnd() * 0.014,
            vary(palette.stone, rnd, 1.6),
            rnd,
          );
        }
        s.surface(SURFACE.stone);
        // Where the stones may lie at a height: from the ring of the arch out to the hump's own line.
        const [ax, ay] = [rx + ring, ry + ring];
        const inner = (y: number): number => (y < ay ? ax * Math.sqrt(1 - (y / ay) ** 2) : 0);
        const outer = (y: number): number =>
          y < 0.094 ? half : half * Math.sqrt(Math.max(0, 1 - (y - 0.094) / 0.12));
        const lines = [0, 0.044, 0.084, 0.122, 0.158, 0.192];
        for (const d of [-1, 1]) {
          const n: V3 = [0, 0, d];
          const [zb, zf] = [d * (side - 0.004), d * side];
          for (let i = 0; i < 12; i++) {
            const [xa, xb] = [-half + (i / 12) * 2 * half, -half + ((i + 1) / 12) * 2 * half];
            const low = (x: number): number => (Math.abs(x) < rx ? ry * Math.sqrt(1 - (x / rx) ** 2) : 0);
            s.quad(
              [xa, low(xa), zb],
              [xb, low(xb), zb],
              [xb, humpAt(xb) + 0.036, zb],
              [xa, humpAt(xa) + 0.036, zb],
              joint,
              n,
            );
          }
          for (let c = 0; c + 1 < lines.length; c++) {
            const [y0, y1] = [lines[c]! + 0.002, lines[c + 1]! - 0.002];
            const [i0, i1, o0, o1] = [inner(y0), inner(y1), outer(y0), outer(y1)];
            const wide = (o0 + o1 - i0 - i1) / 2;
            if (wide < 0.02) continue;
            const m = Math.max(1, Math.round(wide / 0.072));
            for (const e of [-1, 1]) {
              const cuts = Array.from({ length: m + 1 }, (_, k) =>
                k === 0 || k === m ? k / m : (k + (rnd() - 0.5) * 0.5) / m,
              );
              for (let k = 0; k < m; k++) {
                const p = (f: number, up: 0 | 1, inset: number): V3 => {
                  const [i, o] = up ? [i1, o1] : [i0, o0];
                  return [e * (i + (o - i) * f + inset), up ? y1 : y0, zf];
                };
                const [g, q] = [k === 0 && i0 === 0 ? 0 : 0.002, -0.002];
                const hex = vary(rnd() < 0.2 ? tone(stone, -0.1) : stone, rnd, 1.5);
                s.quad(
                  p(cuts[k]!, 0, g),
                  p(cuts[k + 1]!, 0, q),
                  p(cuts[k + 1]!, 1, q),
                  p(cuts[k]!, 1, g),
                  hex,
                  n,
                );
              }
            }
          }
          // The arch: nine stones and the middle one the key, standing a little proud of the rest.
          const K = 9;
          for (let k = 0; k < K; k++) {
            const [a0, a1] = [Math.PI * (k / K) + 0.02, Math.PI * ((k + 1) / K) - 0.02];
            const key = k === (K - 1) / 2;
            const z = d * (side + (key ? 0.012 : 0.007));
            const on = (a: number, r: number, zz = z): V3 => [
              Math.cos(a) * (rx + r),
              Math.max(0, Math.sin(a) * (ry + r)),
              zz,
            ];
            const r = ring + (key ? 0.012 : 0);
            const hex = tone(vary(stone, rnd, 1), key ? 0.2 : 0.08);
            s.quad(on(a0, 0), on(a1, 0), on(a1, r), on(a0, r), hex, n);
            s.quad(on(a0, r), on(a1, r), on(a1, r, zb), on(a0, r, zb), tone(hex, 0.16), [
              Math.cos((a0 + a1) / 2),
              Math.sin((a0 + a1) / 2),
              0,
            ]);
          }
        }
        // Under the arch.
        for (let k = 0; k < 9; k++) {
          const on = (q: number, z: number): V3 => [
            Math.cos(Math.PI * (q / 9)) * rx,
            Math.sin(Math.PI * (q / 9)) * ry,
            z,
          ];
          s.quad(
            on(k, -side),
            on(k + 1, -side),
            on(k + 1, side),
            on(k, side),
            k % 2 ? joint : tone(joint, 0.12),
            [-Math.cos(Math.PI * ((k + 0.5) / 9)), -Math.sin(Math.PI * ((k + 0.5) / 9)), 0],
          );
        }
        // Setts over the hump, laid to break joint, and the shade between them.
        const N = 13;
        for (let i = 0; i < N; i++) {
          const [xa, xb] = [-half + (i / N) * 2 * half, -half + ((i + 1) / N) * 2 * half];
          const top = (x: number, z: number, k = 0): V3 => [x, humpAt(x) + k, z];
          const w = side - 0.022;
          const up: V3 = [(humpAt(xa) - humpAt(xb)) * 14, 1, 0];
          s.quad(top(xa, -w), top(xb, -w), top(xb, w), top(xa, w), tone(stone, -0.24), up);
          const edges =
            i % 2 ? [-w, -w * 0.62, -w * 0.02, w * 0.56, w] : [-w, -w * 0.3, w * 0.28, w * 0.8, w];
          for (let k = 0; k + 1 < edges.length; k++) {
            const [za, zb] = [edges[k]! + 0.0022, edges[k + 1]! - 0.0022];
            const g = 0.0026;
            s.quad(
              top(xa + g, za, 0.003),
              top(xb - g, za, 0.003),
              top(xb - g, zb, 0.003),
              top(xa + g, zb, 0.003),
              vary(tone(stone, 0.12), rnd, 1.4),
              up,
            );
          }
        }
        // The coping rides over with it, in lengths, and a pier stands at each corner.
        for (const d of [-1, 1]) {
          for (let i = 0; i < 9; i++) {
            const [xa, xb] = [-half + 0.03 + (i / 9) * 0.7, -half + 0.03 + ((i + 1) / 9) * 0.7];
            const green = rnd();
            const c = vary(tone(stone, 0.1), rnd, 1);
            bar(
              s,
              [xa + 0.0016, humpAt(xa) + 0.046, d * (side - 0.012)],
              [xb - 0.0016, humpAt(xb) + 0.046, d * (side - 0.012)],
              green > 0.7 ? mixHex(c, palette.roofMoss, green * 0.4) : c,
              { w: 0.038, h: 0.024, soft: 0.34, wear: 0.2 },
            );
          }
          for (const e of [-1, 1]) {
            const [x, z] = [e * (half - 0.004), d * (side - 0.008)];
            const o = { soft: 0.009, rough: 0.002, wear: 0.2 };
            block(s, [x, 0.031, z], [0.035, 0.03, 0.033], vary(stone, rnd, 1), rnd, o);
            block(s, [x, 0.087, z], [0.032, 0.0255, 0.03], vary(stone, rnd, 1), rnd, o);
            block(
              s,
              [x, 0.1225, z],
              [0.039, 0.0095, 0.037],
              mixHex(tone(stone, 0.14), palette.roofMoss, 0.16),
              rnd,
              {
                soft: 0.008,
                batter: 0.84,
                wear: 0.24,
              },
            );
          }
        }
        // What has got in.
        s.surface(SURFACE.leaf);
        for (let i = 0; i < 22; i++) {
          const [e, d] = [i % 2 ? 1 : -1, i % 4 < 2 ? 1 : -1];
          const near = i % 3 === 0;
          const [x, z] = near
            ? [e * (0.1 + rnd() * 0.03), d * (0.17 + rnd() * 0.24)]
            : [e * (0.22 + rnd() * 0.15), d * (side + 0.012 + rnd() * 0.02)];
          s.grassBlade(
            x,
            z,
            0.04 + rnd() * (near ? 0.07 : 0.035),
            0.01,
            0.018,
            rnd() * 6.283,
            0x5f8a48,
            0xa3c46e,
            1,
          );
        }
        s.surface(SURFACE.plain);
      },
      () => {
        s.surface(SURFACE.plain);
        s.quad(
          [-0.08, 0.006, -0.44],
          [0.08, 0.006, -0.44],
          [0.08, 0.006, 0.44],
          [-0.08, 0.006, 0.44],
          0x7fb3bd,
          [0, 1, 0],
        );
        s.surface(SURFACE.stone);
        const n = 6;
        const low = (x: number): number => (Math.abs(x) < rx ? ry * Math.sqrt(1 - (x / rx) ** 2) : 0);
        for (let i = 0; i < n; i++) {
          const [xa, xb] = [-half + (i / n) * 2 * half, -half + ((i + 1) / n) * 2 * half];
          const [ta, tb] = [humpAt(xa) + 0.054, humpAt(xb) + 0.054];
          for (const d of [-1, 1])
            s.quad(
              [xa, low(xa), d * side],
              [xb, low(xb), d * side],
              [xb, tb, d * side],
              [xa, ta, d * side],
              stone,
              [0, 0, d],
            );
          s.quad(
            [xa, ta, -side],
            [xb, tb, -side],
            [xb, tb, side],
            [xa, ta, side],
            tone(stone, 0.12),
            [0, 1, 0],
          );
        }
        for (const e of [-1, 1])
          farBox(
            s,
            e * half - 0.035,
            0,
            -side - 0.02,
            e * half + 0.035,
            0.13,
            side + 0.02,
            tone(stone, 0.06),
            'b',
          );
        s.surface(SURFACE.plain);
      },
    );
    return s.stand().build();
  },
};

export const pumpkinPile: Kit = {
  id: 'pumpkin-pile',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 525);
    const s = builder(opts);
    // A hay bale with pumpkins and squashes piled on it and round its foot, one of them a pale one,
    // stems and a curl of vine.
    s.surface(SURFACE.thatch);
    s.rbox(-0.15, 0, -0.09, 0.15, 0.12, 0.09, vary(palette.roofThatch, rnd, 0.2), 0.02);
    s.surface(SURFACE.plain);
    const oranges = [0xe07b2a, 0xd8692a, 0xe89a3a, 0xe07b2a, 0xf1e6cc, 0x7b9a4a, 0xd8692a];
    const pumpkin = (x: number, y: number, z: number, r: number): void => {
      const c = vary(pick(oranges, rnd), rnd, 0.2);
      s.blob(x, y + r * 0.82, z, r, r * 0.72, r, c, 1, rnd, 0.08);
      s.cylinder(x, z, 0.008, 0.006, y + r * 1.35, y + r * 1.35 + 0.03, 0x5a6a3a, 4);
    };
    pumpkin(-0.06, 0.12, 0, 0.065);
    pumpkin(0.07, 0.12, 0.01, 0.05);
    pumpkin(-0.2, 0, 0.08, 0.07);
    pumpkin(0.19, 0, -0.06, 0.06);
    pumpkin(0.06, 0, 0.14, 0.05);
    s.nearOnly(() => {
      for (let i = 0; i < 4; i++)
        s.blob(
          -0.1 + i * 0.07,
          0.125,
          -0.08 + (i % 2) * 0.03,
          0.02,
          0.006,
          0.02,
          vary(palette.leaf, rnd, 0.3),
          0,
        );
    });
    return s.build();
  },
};

export const scarecrow: Kit = {
  id: 'scarecrow',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 529);
    const s = builder(opts);
    // A scarecrow on a crossed pole: a patched coat, straw at the cuffs, a sacking head with a
    // stitched smile under a wide straw hat, and a crow on one arm, entirely unconcerned.
    s.surface(SURFACE.timber);
    beam(s, [0, 0, 0], [0, 0.62, 0], 0.016, palette.darkWood);
    beam(s, [-0.22, 0.44, 0], [0.22, 0.44, 0], 0.012, palette.darkWood);
    s.surface(SURFACE.cloth);
    const coat = vary(pick([0x6a7f9a, 0x8a5a3a, 0x5f7a4a], rnd), rnd, 0.2);
    s.rbox(-0.08, 0.24, -0.05, 0.08, 0.47, 0.05, coat, 0.02);
    beam(s, [-0.07, 0.44, 0], [-0.19, 0.43, 0], 0.03, coat);
    beam(s, [0.07, 0.44, 0], [0.19, 0.43, 0], 0.03, coat);
    s.nearOnly(() => {
      s.box(-0.05, 0.3, 0.05, 0.0, 0.35, 0.056, palette.mustard);
      s.box(0.02, 0.38, 0.05, 0.06, 0.42, 0.056, palette.accentRed);
    });
    s.surface(SURFACE.thatch);
    const straw = vary(palette.roofThatch, rnd, 0.2);
    for (const x of [-0.22, 0.22]) s.blob(x, 0.43, 0, 0.025, 0.03, 0.025, straw, 0);
    s.blob(0, 0.23, 0, 0.06, 0.03, 0.04, straw, 0);
    s.surface(SURFACE.cloth);
    s.blob(0, 0.54, 0, 0.06, 0.065, 0.055, 0xd8c08a, 1);
    s.nearOnly(() => {
      for (const x of [-0.022, 0.022]) s.blob(x, 0.56, 0.05, 0.008, 0.008, 0.006, palette.ink, 0);
      s.box(-0.025, 0.52, 0.052, 0.025, 0.526, 0.056, palette.ink);
    });
    s.surface(SURFACE.thatch);
    s.cylinder(0, 0, 0.13, 0.12, 0.585, 0.6, straw, 10);
    s.cylinder(0, 0, 0.06, 0.035, 0.6, 0.67, straw, 8);
    s.surface(SURFACE.plain);
    s.box(-0.062, 0.6, -0.062, 0.062, 0.62, 0.062, palette.accentRed, 'tb');
    s.nearOnly(() => bird(s, 0.17, 0.465, 0, 0x2a2a30, 1.3, 0x4a4a50));
    return s.build();
  },
};

export const skepStand: Kit = {
  id: 'skep-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 531);
    const s = builder(opts);
    // A plank stand under a lean-to of shingles, two coiled straw skeps on it, a third on a stump
    // beside, lavender at the foot and a few bees about their business.
    const wood = vary(palette.wood, rnd, 0.3);
    s.surface(SURFACE.woodGrain);
    for (const x of [-0.2, 0.2]) {
      s.box(x - 0.015, 0, -0.08, x + 0.015, 0.16, -0.05, palette.darkWood);
      s.box(x - 0.015, 0, 0.06, x + 0.015, 0.4, 0.09, palette.darkWood);
    }
    s.rbox(-0.24, 0.16, -0.1, 0.24, 0.18, 0.1, wood, 0.008);
    s.surface(SURFACE.slate);
    s.quad(
      [-0.27, 0.36, -0.14],
      [0.27, 0.36, -0.14],
      [0.27, 0.42, 0.12],
      [-0.27, 0.42, 0.12],
      vary(palette.roofSlate, rnd, 0.2),
      [0, 1, -0.3],
    );
    s.quad(
      [-0.27, 0.355, -0.14],
      [-0.27, 0.415, 0.12],
      [0.27, 0.415, 0.12],
      [0.27, 0.355, -0.14],
      palette.darkWood,
      [0, -1, 0],
    );
    s.surface(SURFACE.thatch);
    const straw = vary(0xcf9f52, rnd, 0.15);
    const skep = (x: number, z: number): void => {
      for (let i = 0; i < 2; i++)
        s.cylinder(
          x,
          z,
          0.09 - i * 0.025,
          0.08 - i * 0.025,
          0.18 + i * 0.05,
          0.23 + i * 0.05,
          i ? straw : mixHex(straw, palette.darkWood, 0.15),
          7,
        );
      s.blob(x, 0.28, z, 0.05, 0.045, 0.05, straw, 0);
      s.box(x - 0.015, 0.18, z + 0.075, x + 0.015, 0.2, z + 0.085, palette.ink);
    };
    skep(-0.11, 0);
    skep(0.11, 0);
    s.surface(SURFACE.timber);
    s.cylinder(0.33, 0.12, 0.06, 0.055, 0, 0.1, palette.bark, 6);
    s.surface(SURFACE.plain);
    s.cylinder(0.33, 0.12, 0.03, 0.025, 0.1, 0.15, 0xd89a3a, 6);
    s.nearOnly(() => {
      s.surface(SURFACE.flowers);
      for (let i = 0; i < 4; i++) {
        const x = -0.2 + i * 0.13;
        beam(s, [x, 0.012, 0.16], [x + (rnd() - 0.5) * 0.03, 0.11, 0.16], 0.012, 0x9a86c8);
      }
      s.surface(SURFACE.plain);
      for (let i = 0; i < 4; i++)
        s.blob(
          -0.15 + rnd() * 0.3,
          0.3 + rnd() * 0.1,
          0.05 + rnd() * 0.12,
          0.007,
          0.006,
          0.007,
          palette.mustard,
          0,
        );
    });
    return s.build();
  },
};
