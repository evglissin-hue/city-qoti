// What stands about a farmyard, over and above its buildings: thatched ricks on their staddle stones,
// standing corn and stooks, bean poles, a slatted corn crib, a bee shelter, a glasshouse and an open
// hovel on posts. Each has a far version worth a few triangles, so a farm reads as its trade from
// across the valley.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { beam } from '../shapes';
import { flowerDrifts } from './blooms';
import { faceQuad, type Face } from './parts';
import { roofPart, type RoofMaterial } from './roofs';

/** Straw fresh from the field, before a winter has grayed it. */
export const STRAW = 0xdab65c;
const SHADE = 0x2a2536;

function ring(x: number, z: number, n: number, turn = 0.2): (k: number, rad: number, y: number) => V3 {
  return (k, rad, y) => {
    const a = turn + (k / n) * Math.PI * 2;
    return [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad];
  };
}

/** A round hat of thatch in two coats, tied off in a knot. `r` is its brim, `h` its height. */
export function thatchHat(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  y: number,
  h: number,
  hex: number,
  rnd: () => number,
): void {
  s.surface(SURFACE.thatch);
  s.levels(
    () => {
      const n = 9;
      const at = ring(x, z, n);
      const coats: readonly (readonly [number, number, number, number])[] = [
        [r, y, r * 0.55, y + h * 0.5],
        [r * 0.64, y + h * 0.44, 0.03, y + h],
      ];
      for (const [r0, y0, r1, y1] of coats) {
        const coat = vary(hex, rnd, 0.6);
        for (let k = 0; k < n; k++) {
          const m = 0.2 + ((k + 0.5) / n) * Math.PI * 2;
          const tone = vary(coat, rnd, 0.6);
          const out: V3 = [Math.cos(m), 0.8, Math.sin(m)];
          s.quad(at(k, r0, y0), at(k + 1, r0, y0), at(k + 1, r1, y1), at(k, r1, y1), tone, out);
          s.quad(
            at(k, r0, y0),
            at(k + 1, r0, y0),
            at(k + 1, r0 * 0.93, y0 - 0.05),
            at(k, r0 * 0.93, y0 - 0.05),
            mixHex(tone, SHADE, 0.2),
            [out[0], -0.2, out[2]],
          );
        }
      }
      s.cylinder(x, z, 0.028, 0.05, y + h - 0.02, y + h + 0.09, mixHex(hex, SHADE, 0.1), 6);
    },
    () => {
      const n = 6;
      const at = ring(x, z, n);
      for (let k = 0; k < n; k++) {
        const m = 0.2 + ((k + 0.5) / n) * Math.PI * 2;
        s.tri(at(k, r, y), at(k + 1, r, y), [x, y + h, z], hex, [Math.cos(m), 0.8, Math.sin(m)]);
      }
    },
  );
  s.surface(SURFACE.plain);
}

/** A round corn rick, bellied, standing on staddle stones out of the damp, thatched against the rain. */
export function rick(s: ShapeBuilder, x: number, z: number, k: number, rnd: () => number): void {
  const straw = vary(STRAW, rnd, 0.5);
  const hat = vary(mixHex(palette.roofThatch, STRAW, 0.35), rnd, 0.6);
  const r = 0.28 * k;
  const foot = 0.09;
  const top = foot + 0.36 * k;
  s.levels(
    () => {
      s.surface(SURFACE.stone);
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const [sx, sz] = [x + dx * r * 0.56, z + dz * r * 0.56];
        s.box(sx - 0.035, 0, sz - 0.035, sx + 0.035, foot, sz + 0.035, vary(palette.stone, rnd, 0.8), 'tb');
      }
      s.surface(SURFACE.thatch);
      const n = 9;
      const at = ring(x, z, n);
      const cuts: readonly (readonly [number, number])[] = [
        [0.84, foot],
        [1.04, foot + 0.18 * k],
        [0.94, top],
      ];
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [r0, y0] = cuts[i]!;
        const [r1, y1] = cuts[i + 1]!;
        for (let q = 0; q < n; q++) {
          const m = 0.2 + ((q + 0.5) / n) * Math.PI * 2;
          s.quad(
            at(q, r * r0, y0),
            at(q + 1, r * r0, y0),
            at(q + 1, r * r1, y1),
            at(q, r * r1, y1),
            vary(straw, rnd, 1),
            [Math.cos(m), i ? 0.05 : -0.1, Math.sin(m)],
          );
        }
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.thatch);
      const n = 5;
      const at = ring(x, z, n);
      for (let q = 0; q < n; q++) {
        const m = 0.2 + ((q + 0.5) / n) * Math.PI * 2;
        s.quad(at(q, r, 0.02), at(q + 1, r, 0.02), at(q + 1, r, top), at(q, r, top), straw, [
          Math.cos(m),
          0,
          Math.sin(m),
        ]);
      }
      s.surface(SURFACE.plain);
    },
  );
  s.occlude(x - r, 0, z - r, x + r, foot, z + r, 0.12, 0.2);
  thatchHat(s, x, z, r * 1.3, top - 0.03, 0.42 * k, hat, rnd);
}

/**
 * A row of standing corn (or of lavender, with another surface) from x0 to x1: an uneven run of stalks,
 * dark at the root and light at the ear. Near only (far off the field is one block of its color).
 */
export function cornRow(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  z: number,
  h: number,
  root: number,
  ear: number,
  rnd: () => number,
  surface: number = SURFACE.thatch,
): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.17));
  const deep = 0.05;
  const tops = Array.from({ length: n + 1 }, (_, i): V3 => {
    const x = x0 + ((x1 - x0) * i) / n;
    return [x + (rnd() - 0.5) * 0.05, h * (0.84 + 0.32 * rnd()), z + (rnd() - 0.5) * 0.03];
  });
  s.surface(surface);
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const tip = vary(ear, rnd, 1);
    const foot = vary(root, rnd, 0.8);
    const [ta, tb] = [tops[i]!, tops[i + 1]!];
    for (const side of [1, -1]) {
      const zz = z + side * deep;
      const n3: V3 = [0, 0.7, side];
      s.triC([a, 0.01, zz], [b, 0.01, zz], tb, foot, foot, tip, n3, 0.4);
      s.triC([a, 0.01, zz], tb, ta, foot, tip, tip, n3, 0.4);
    }
  }
  s.surface(SURFACE.plain);
}

/** Three sheaves stood up to dry against each other, their ears to the sky. Near only. */
export function stook(s: ShapeBuilder, x: number, z: number, rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.thatch);
    const turn = rnd() * 2;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      const [bx, bz] = [x + Math.cos(a) * 0.085, z + Math.sin(a) * 0.085];
      const [tx, tz] = [x + Math.cos(a) * 0.02, z + Math.sin(a) * 0.02];
      const hex = vary(STRAW, rnd, 1);
      const n = 5;
      const at = (k: number, rad: number, t: number): V3 => {
        const b = (k / n) * Math.PI * 2;
        return [bx + (tx - bx) * t + Math.cos(b) * rad, 0.26 * t, bz + (tz - bz) * t + Math.sin(b) * rad];
      };
      for (let k = 0; k < n; k++) {
        const m = ((k + 0.5) / n) * Math.PI * 2;
        const out: V3 = [Math.cos(m), 0.2, Math.sin(m)];
        s.quad(at(k, 0.058, 0), at(k + 1, 0.058, 0), at(k + 1, 0.03, 0.6), at(k, 0.03, 0.6), hex, out);
        s.quad(
          at(k, 0.03, 0.6),
          at(k + 1, 0.03, 0.6),
          at(k + 1, 0.062, 1),
          at(k, 0.062, 1),
          mixHex(hex, 0xfff0c0, 0.25),
          out,
        );
      }
      s.tri(at(0, 0.062, 1), at(2, 0.062, 1), at(3.5, 0.062, 1), mixHex(hex, SHADE, 0.12), [0, 1, 0]);
    }
    s.surface(SURFACE.plain);
  });
}

/**
 * What grows in a bed from (x0, z0) to (x1, z1) with its soil at `y`: soft clumps of leaf close together
 * under painted drifts of flower (blooms.ts). Far off it is one low block of the two colors mixed.
 */
export function planting(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  tall: number,
  leaf: number,
  flower: number,
  rnd: () => number,
): void {
  const seed = Math.floor(rnd() * 1e5);
  s.levels(
    () => {
      const nx = Math.max(1, Math.round((x1 - x0) / 0.17));
      const nz = Math.max(1, Math.round((z1 - z0) / 0.17));
      const drifts = [];
      s.surface(SURFACE.leaf);
      for (let a = 0; a < nx; a++)
        for (let b = 0; b < nz; b++) {
          const x = x0 + ((x1 - x0) * (a + 0.5)) / nx + (rnd() - 0.5) * 0.03;
          const z = z0 + ((z1 - z0) * (b + 0.5)) / nz + (rnd() - 0.5) * 0.03;
          const h = tall * (0.8 + 0.4 * rnd());
          const [rx, rz] = [((x1 - x0) / nx) * 0.56, ((z1 - z0) / nz) * 0.56];
          s.blob(
            x,
            y + h * 0.3,
            z,
            rx,
            h * 0.42,
            rz,
            vary(leaf, rnd, 0.9),
            0,
            rnd,
            0.15,
            vary(mixHex(leaf, flower, 0.35), rnd, 0.5),
          );
          drifts.push({ x, z, r: Math.min(rx, rz) * 1.05, h, hex: vary(flower, rnd, 0.5) });
        }
      s.surface(SURFACE.plain);
      flowerDrifts(s, drifts, seed, { y: y + 0.012, leaf, leaves: 5, petals: 11, blooms: 1, far: false });
    },
    () => {
      s.surface(SURFACE.leaf);
      s.box(x0, y, z0, x1, y + tall * 0.8, z1, mixHex(leaf, flower, 0.4), 'b');
      s.surface(SURFACE.plain);
    },
  );
}

/** Four hazel poles tied at the top with beans up them: leaves, and scarlet flowers in the summer. */
export function beanPoles(
  s: ShapeBuilder,
  x: number,
  z: number,
  h: number,
  season: number,
  rnd: () => number,
): void {
  const r = 0.12;
  const feet: readonly V3[] = [
    [x - r, 0, z - r],
    [x + r, 0, z - r],
    [x + r, 0, z + r],
    [x - r, 0, z + r],
  ];
  const leaf = vary([0x9cc45a, 0x5f9a3e, 0x8a9a3e, 0x9a8a5a][season] ?? palette.leaf, rnd, 0.5);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      feet.forEach(([fx, , fz]) => {
        const over = 1.16;
        beam(s, [fx, 0, fz], [fx + (x - fx) * over, h * over, fz + (z - fz) * over], 0.009, 0x9a7a52);
      });
      const climb = [0.4, 1, 0.9, 0][season] ?? 1;
      const n = Math.round(10 * climb);
      for (let i = 0; i < n; i++) {
        const [fx, , fz] = feet[i % 4]!;
        const t = Math.min(0.94, (0.08 + (0.9 * (i + 0.5)) / Math.max(1, n)) * (0.92 + 0.14 * rnd()));
        const size = 0.075 * (1 - 0.35 * t);
        s.surface(SURFACE.leaf);
        s.blob(fx + (x - fx) * t, h * t, fz + (z - fz) * t, size, size * 1.1, size, vary(leaf, rnd, 1.1), 0);
        if (season === 1 && i % 2) {
          s.surface(SURFACE.flowers);
          const away = 1.1;
          s.blob(
            fx + (x - fx) * t + (fx - x) * 0.3 * away,
            h * t + 0.03,
            fz + (z - fz) * t + (fz - z) * 0.3 * away,
            0.022,
            0.02,
            0.022,
            0xd8493a,
            0,
          );
        }
      }
      s.surface(SURFACE.plain);
    },
    () => {
      if (season === 3) return;
      s.surface(SURFACE.leaf);
      for (let i = 0; i < 4; i++) {
        const [a, b] = [feet[i]!, feet[(i + 1) % 4]!];
        s.tri(a, b, [x, h, z], leaf, [(a[0] + b[0]) / 2 - x, 0.2, (a[2] + b[2]) / 2 - z]);
      }
      s.surface(SURFACE.plain);
    },
  );
}

/** A slatted corn crib up on staddle stones, so the air gets in and the mice do not. */
export function cornCrib(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  board: number,
  roof: number,
  material: RoofMaterial,
  rnd: () => number,
): void {
  const foot = 0.15;
  const top = 0.52;
  s.surface(SURFACE.stone);
  s.nearOnly(() => {
    for (const x of [x0 + 0.07, x1 - 0.07])
      for (const z of [z0 + 0.07, z1 - 0.07]) {
        s.box(x - 0.03, 0, z - 0.03, x + 0.03, foot - 0.04, z + 0.03, palette.stone, 'tb');
        s.rbox(x - 0.062, foot - 0.045, z - 0.062, x + 0.062, foot - 0.005, z + 0.062, palette.stone, 0.012);
      }
  });
  s.surface(SURFACE.timber);
  s.levels(
    () => {
      s.box(x0 - 0.015, foot - 0.01, z0 - 0.015, x1 + 0.015, foot + 0.025, z1 + 0.015, palette.timber);
      s.box(x0 + 0.02, foot, z0 + 0.02, x1 - 0.02, top, z1 - 0.02, mixHex(palette.timber, SHADE, 0.55), 'tb');
      const faces: readonly (readonly [Face, number, number])[] = [
        [{ dir: 'z+', plane: z1 }, x0, x1],
        [{ dir: 'z-', plane: z0 }, x0, x1],
        [{ dir: 'x+', plane: x1 }, z0, z1],
        [{ dir: 'x-', plane: x0 }, z0, z1],
      ];
      const rows = 5;
      for (const [f, a, b] of faces)
        for (let i = 0; i < rows; i++) {
          const y = foot + 0.025 + ((top - foot - 0.025) * i) / rows;
          faceQuad(s, f, a, y, b, y + ((top - foot) / rows) * 0.72, 0, vary(board, rnd, 1.2));
        }
      for (const x of [x0, x1])
        for (const z of [z0, z1])
          s.box(x - 0.02, foot, z - 0.02, x + 0.02, top, z + 0.02, palette.timber, 'tb');
    },
    () => s.box(x0, foot, z0, x1, top, z1, board, 'tb'),
  );
  s.surface(SURFACE.plain);
  const alongX = x1 - x0 >= z1 - z0;
  roofPart(s, {
    shape: 'gable',
    material,
    x0: x0 - 0.07,
    z0: z0 - 0.08,
    x1: x1 + 0.07,
    z1: z1 + 0.08,
    y0: top - 0.04,
    y1: top + 0.36,
    color: roof,
    trim: palette.timber,
    ridgeAlongX: alongX,
    rnd,
    sag: 0,
  });
  s.surface(SURFACE.timber);
  const ridge = top + 0.3;
  if (alongX)
    for (const [x, n] of [
      [x0, -1],
      [x1, 1],
    ] as const)
      s.tri([x, top, z0], [x, top, z1], [x, ridge, (z0 + z1) / 2], board, [n, 0, 0]);
  else
    for (const [z, n] of [
      [z0, -1],
      [z1, 1],
    ] as const)
      s.tri([x0, top, z], [x1, top, z], [(x0 + x1) / 2, ridge, z], board, [0, 0, n]);
  s.surface(SURFACE.plain);
}

/**
 * An open hovel: a thatched or shingled roof on crooked posts with nothing under it but shade. From
 * (x0, z0) to (x1, z1); `y0` is its plate and `y1` its ridge.
 */
export function hovel(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  y1: number,
  material: RoofMaterial,
  hex: number,
  rnd: () => number,
): void {
  const alongX = x1 - x0 >= z1 - z0;
  const oak = palette.timber;
  s.surface(SURFACE.timber);
  const posts: [number, number][] = [];
  const bays = 2;
  for (let i = 0; i <= bays; i++)
    for (const side of [0, 1])
      posts.push(
        alongX
          ? [x0 + 0.05 + ((x1 - x0 - 0.1) * i) / bays, side ? z1 - 0.05 : z0 + 0.05]
          : [side ? x1 - 0.05 : x0 + 0.05, z0 + 0.05 + ((z1 - z0 - 0.1) * i) / bays],
      );
  for (const [px, pz] of posts) {
    beam(s, [px + (rnd() - 0.5) * 0.03, 0, pz + (rnd() - 0.5) * 0.03], [px, y0, pz], 0.024, oak);
    s.nearOnly(() => {
      const [dx, dz] = alongX
        ? [px < (x0 + x1) / 2 ? 0.13 : -0.13, 0]
        : [0, pz < (z0 + z1) / 2 ? 0.13 : -0.13];
      beam(s, [px, y0 - 0.15, pz], [px + dx, y0 - 0.01, pz + dz], 0.012, oak);
    });
  }
  s.nearOnly(() => {
    for (const side of [0, 1])
      if (alongX) {
        const z = side ? z1 - 0.05 : z0 + 0.05;
        beam(s, [x0, y0, z], [x1, y0, z], 0.022, oak);
      } else {
        const x = side ? x1 - 0.05 : x0 + 0.05;
        beam(s, [x, y0, z0], [x, y0, z1], 0.022, oak);
      }
  });
  s.surface(SURFACE.plain);
  roofPart(s, {
    shape: material === 'thatch' ? 'halfHip' : 'gable',
    material,
    x0: x0 - 0.08,
    z0: z0 - 0.08,
    x1: x1 + 0.08,
    z1: z1 + 0.08,
    y0,
    y1,
    color: hex,
    trim: oak,
    ridgeAlongX: alongX,
    rnd,
  });
  s.occlude(x0, 0, z0, x1, y0, z1, 0.1, 0.1);
}

/**
 * A bee shelter: a shelf for straw skeps with a boarded back and a thatch of its own, open to the sun
 * on the side the bees fly from (+z). It stands from x0 to x1, its back at `z`.
 */
export function beeShelter(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  z: number,
  thatch: number,
  rnd: () => number,
): void {
  const deep = 0.34;
  const y0 = 0.44;
  s.surface(SURFACE.timber);
  const board = vary(0xa98a63, rnd, 0.5);
  s.levels(
    () => {
      const n = Math.max(3, Math.round((x1 - x0) / 0.14));
      for (let i = 0; i < n; i++) {
        const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
        s.box(a + 0.003, 0.04, z, b - 0.003, y0 + 0.05, z + 0.025, vary(board, rnd, 1), 'tb');
      }
      for (const x of [x0, x1]) {
        s.box(x - 0.022, 0, z + deep - 0.044, x + 0.022, y0 + 0.02, z + deep, palette.timber, 'tb');
        s.box(x - 0.015, 0.08, z, x + 0.015, y0 + 0.02, z + deep * 0.5, vary(board, rnd, 0.8), 'b');
      }
      s.box(x0, 0.11, z, x1, 0.14, z + deep - 0.03, vary(palette.wood, rnd, 0.6));
    },
    () => s.box(x0, 0, z, x1, y0, z + 0.04, board, 'tb'),
  );
  s.surface(SURFACE.plain);
  roofPart(s, {
    shape: 'gable',
    material: 'thatch',
    x0: x0 - 0.09,
    z0: z - 0.08,
    x1: x1 + 0.09,
    z1: z + deep + 0.08,
    y0: y0 - 0.02,
    y1: y0 + 0.34,
    color: thatch,
    trim: palette.timber,
    ridgeAlongX: true,
    rnd,
    sag: 0.02,
  });
  s.surface(SURFACE.timber);
  for (const [x, n] of [
    [x0, -1],
    [x1, 1],
  ] as const)
    s.tri([x, y0, z], [x, y0, z + deep], [x, y0 + 0.26, z + deep / 2], board, [n, 0, 0]);
  s.surface(SURFACE.plain);
}

/**
 * A glasshouse on a brick footing: white ribs, panes that never quite match, a crested ridge with a
 * ball at each end and a door in the gable that faces the garden (`doorAt` 1 is x+, -1 is x-).
 */
export function glasshouse(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  doorAt: 1 | -1,
  rnd: () => number,
): void {
  const foot = 0.1;
  const eave = 0.36;
  const ridge = 0.66;
  const zm = (z0 + z1) / 2;
  const pane = 0xcfe6e4;
  const white = palette.white;
  s.surface(SURFACE.brick);
  s.box(x0, 0, z0, x1, foot, z1, vary(palette.brick, rnd, 0.4), 'b');
  s.levels(
    () => {
      const bays = Math.max(3, Math.round((x1 - x0) / 0.17));
      const tone = (): number => mixHex(vary(pane, rnd, 0.5), 0x7fae6a, 0.12 + 0.14 * rnd());
      s.surface(SURFACE.glass);
      for (let i = 0; i < bays; i++) {
        const [a, b] = [x0 + ((x1 - x0) * i) / bays, x0 + ((x1 - x0) * (i + 1)) / bays];
        s.quad([a, foot, z1], [b, foot, z1], [b, eave, z1], [a, eave, z1], tone(), [0, 0, 1]);
        s.quad([a, foot, z0], [b, foot, z0], [b, eave, z0], [a, eave, z0], tone(), [0, 0, -1]);
        s.quad([a, eave, z1], [b, eave, z1], [b, ridge, zm], [a, ridge, zm], tone(), [0, 1, 0.8]);
        s.quad([a, eave, z0], [b, eave, z0], [b, ridge, zm], [a, ridge, zm], tone(), [0, 1, -0.8]);
      }
      for (const [x, n] of [
        [x0, -1],
        [x1, 1],
      ] as const) {
        s.quad([x, foot, z0], [x, foot, z1], [x, eave, z1], [x, eave, z0], tone(), [n, 0, 0]);
        s.tri([x, eave, z0], [x, eave, z1], [x, ridge, zm], tone(), [n, 0, 0]);
      }
      // The ribs: over the roof from sill to sill, and round each gable.
      s.surface(SURFACE.paintedWood);
      for (let i = 0; i <= bays; i++) {
        const x = x0 + ((x1 - x0) * i) / bays;
        const t = i === 0 || i === bays ? 0.014 : 0.008;
        for (const side of [-1, 1]) {
          const z = side > 0 ? z1 : z0;
          const lift = 0.007;
          s.quad(
            [x - t, foot, z + side * lift],
            [x + t, foot, z + side * lift],
            [x + t, eave, z + side * lift],
            [x - t, eave, z + side * lift],
            white,
            [0, 0, side],
          );
          s.quad(
            [x - t, eave, z + side * lift],
            [x + t, eave, z + side * lift],
            [x + t, ridge + lift, zm],
            [x - t, ridge + lift, zm],
            white,
            [0, 1, side * 0.8],
          );
        }
      }
      for (const z of [z0, z1])
        s.box(x0 - 0.02, eave - 0.012, z - 0.018, x1 + 0.02, eave + 0.012, z + 0.018, white);
      s.box(x0 - 0.02, ridge - 0.012, zm - 0.018, x1 + 0.02, ridge + 0.022, zm + 0.018, white);
      const crest = Math.max(4, Math.round((x1 - x0) / 0.1));
      for (let i = 0; i < crest; i++) {
        const c = x0 + ((x1 - x0) * (i + 0.5)) / crest;
        for (const side of [1, -1])
          s.tri(
            [c - 0.035, ridge + 0.022, zm],
            [c + 0.035, ridge + 0.022, zm],
            [c, ridge + 0.075, zm],
            white,
            [0, 0, side],
          );
      }
      for (const x of [x0, x1]) s.blob(x, ridge + 0.05, zm, 0.025, 0.035, 0.025, white, 0);
      // The door in the garden gable.
      const f: Face = { dir: doorAt > 0 ? 'x+' : 'x-', plane: doorAt > 0 ? x1 : x0 };
      faceQuad(s, f, zm - 0.1, 0.02, zm + 0.1, eave + 0.06, 0.012, white);
      s.surface(SURFACE.glass);
      for (const side of [-1, 1])
        faceQuad(
          s,
          f,
          zm + (side < 0 ? -0.08 : 0.01),
          0.14,
          zm + (side < 0 ? -0.01 : 0.08),
          eave + 0.04,
          0.018,
          tone(),
        );
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.glass);
      s.box(x0, foot, z0, x1, eave, z1, pane, 'tb');
      s.gable(x0 - 0.01, z0 - 0.01, x1 + 0.01, z1 + 0.01, eave, ridge, 0xdcefee, true);
      s.surface(SURFACE.plain);
    },
  );
}
