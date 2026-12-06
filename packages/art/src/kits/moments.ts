// P5G: the moments' props (docs/build/cycle-p5g-moments.md): the harvest supper's long table with
// its benches and spread, lantern strings on posts over it, a cradle and a pram for a new baby's
// doorstep, a snowman, footprints in the snow and petals at the hall's door after a wedding. Built
// in local space on a ShapeBuilder (the renderer places them); every face carries its surface id.
import { seeded, ShapeBuilder, vary, type V3, PLAIN_BLOB } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';

/** The supper table's measures (tiles): the top's height and half width, the benches' offset and top. */
export const SUPPER_TABLE = { top: 0.2, half: 0.13, bench: 0.25, seat: 0.12 } as const;

/** Paper lantern colors: warm and soft. */
export const MOMENT_LANTERNS: readonly number[] = [0xffc977, 0xf2b8c6, 0xffd58a, 0xf6e3b0];

/**
 * A long trestle table along x (`len` tiles, centered) with a bench each side, a cloth down the
 * middle and the harvest's spread on it: plates, jugs, loaves, pies, apples and a sheaf.
 */
export function supperTable(s: ShapeBuilder, len: number, rnd: () => number): void {
  const { top, half, bench, seat } = SUPPER_TABLE;
  const hx = len / 2;
  const wood = vary(palette.wood, rnd, 0.4);
  s.surface(SURFACE.woodGrain);
  s.box(-hx, top - 0.02, -half, hx, top, half, wood);
  // Trestles every tile or so, and the benches on their own legs, set out so the cloth shows between.
  const legs = Math.max(2, Math.round(len / 0.9) + 1);
  for (let i = 0; i < legs; i++) {
    const x = -hx + 0.06 + ((len - 0.12) * i) / (legs - 1);
    s.box(x - 0.012, 0, -half + 0.015, x + 0.012, top - 0.02, half - 0.015, palette.timber);
    for (const z of [-bench, bench])
      s.box(x - 0.01, 0, z - 0.02, x + 0.01, seat - 0.015, z + 0.02, palette.timber);
  }
  for (const z of [-bench, bench])
    s.box(-hx, seat - 0.015, z - 0.04, hx, seat, z + 0.04, vary(wood, rnd, 0.3));
  // A white cloth over the whole top, hanging a little down every side: from above the table reads
  // as a long white band between two rows of folk.
  s.surface(SURFACE.cloth);
  const linen = 0xf8f4ea;
  const o = 0.018;
  s.box(-hx - o, top, -half - o, hx + o, top + 0.005, half + o, linen);
  for (const z of [-half - o, half + o])
    s.box(-hx - o, top - 0.05, z - 0.003, hx + o, top + 0.004, z + 0.003, linen);
  for (const x of [-hx - o, hx + o])
    s.box(x - 0.003, top - 0.05, -half - o, x + 0.003, top + 0.004, half + o, linen);
  s.surface(SURFACE.plain);
  // A plate at every place, both sides (near only).
  s.nearOnly(() => {
    const per = Math.floor(len / 0.32);
    for (let i = 0; i < per; i++) {
      const x = -((per - 1) * 0.32) / 2 + i * 0.32;
      for (const z of [-half + 0.035, half - 0.035])
        s.cylinder(x, z, 0.03, 0.032, top + 0.005, top + 0.011, 0xe9e2d4, 8);
    }
  });
  // Down the middle, big enough to read from the street: golden loaves, pies, jugs, apples in bowls,
  // pumpkins, and the last sheaf in the center tied with a red ribbon.
  const dishes = Math.max(4, Math.round(len / 0.22));
  for (let i = 0; i < dishes; i++) {
    const x = -hx + 0.14 + ((len - 0.28) * i) / Math.max(1, dishes - 1);
    const z = (i % 2 === 0 ? -1 : 1) * 0.02;
    const kind = i === Math.floor(dishes / 2) ? 5 : i % 5;
    const y = top + 0.005;
    if (kind === 0) {
      s.cylinder(x, z, 0.026, 0.02, y, y + 0.075, vary(0xb8763c, rnd, 0.2), 7);
      s.cylinder(x, z, 0.02, 0.024, y + 0.075, y + 0.085, 0x8a5a3a, 7);
    } else if (kind === 1) {
      s.blob(x, y + 0.025, z, 0.06, 0.03, 0.032, vary(0xd9a35a, rnd, 0.2), 0);
    } else if (kind === 2) {
      s.cylinder(x, z, 0.05, 0.055, y, y + 0.025, 0xe0b060, 10);
      s.cylinder(x, z, 0.045, 0.0, y + 0.025, y + 0.037, 0xc07a3c, 10);
    } else if (kind === 3) {
      s.cylinder(x, z, 0.03, 0.048, y, y + 0.03, 0x9a7048, 8);
      for (let k = 0; k < 4; k++)
        s.blob(
          x + (k - 1.5) * 0.018,
          y + 0.042,
          z + (k % 2 ? 0.01 : -0.01),
          0.016,
          0.016,
          0.016,
          palette.apple,
          0,
        );
    } else if (kind === 4) {
      s.blob(x, y + 0.03, z, 0.042, 0.032, 0.042, vary(0xe8892e, rnd, 0.15), 0);
      s.cylinder(x, z, 0.006, 0.006, y + 0.06, y + 0.075, 0x5e7a3a, 5);
    } else {
      s.cylinder(x, 0, 0.016, 0.05, y, y + 0.16, vary(0xd8b25a, rnd, 0.2), 7);
      s.cylinder(x, 0, 0.028, 0.028, y + 0.07, y + 0.088, 0xc0463a, 7);
    }
  }
}

/** A lantern post `h` high at the local origin; returns the top. */
export function lanternPost(s: ShapeBuilder, h: number): V3 {
  s.surface(SURFACE.woodGrain);
  s.cylinder(0, 0, 0.022, 0.017, 0, h, palette.timber, 6);
  s.box(-0.05, h - 0.02, -0.008, 0.05, h, 0.008, palette.timber);
  return [0, h, 0];
}

/**
 * A sagging string of paper lanterns from a to b; returns where each lantern hangs (for the light
 * map). The lanterns glow by night through the kit material.
 */
export function momentLanterns(s: ShapeBuilder, a: V3, b: V3, base: number, sag = 0.12): V3[] {
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 2.4));
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.004, 0x3b3229);
  const lights: V3[] = [];
  for (let i = 1; i < n; i++) {
    const p = pts[i]!;
    s.glow(2);
    s.blob(
      p[0],
      p[1] - 0.032,
      p[2],
      0.024,
      0.03,
      0.024,
      MOMENT_LANTERNS[(base + i) % MOMENT_LANTERNS.length]!,
      0,
    );
    s.glow(0);
    lights.push([p[0], p[1] - 0.032, p[2]]);
  }
  return lights;
}

/** A wooden rocking cradle with a hood and a knitted blanket, along x, about a fifth of a tile. */
export function cradle(s: ShapeBuilder, rnd: () => number): void {
  const wood = vary(0xb07a4a, rnd, 0.3);
  s.surface(SURFACE.woodGrain);
  // Rockers.
  for (const z of [-0.045, 0.045]) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a0 = -0.9 + (1.8 * i) / n;
      const a1 = -0.9 + (1.8 * (i + 1)) / n;
      beam(
        s,
        [Math.sin(a0) * 0.1, 0.1 - Math.cos(a0) * 0.095, z],
        [Math.sin(a1) * 0.1, 0.1 - Math.cos(a1) * 0.095, z],
        0.008,
        wood,
      );
    }
  }
  // The basket and its hood at one end.
  s.box(-0.085, 0.02, -0.05, 0.085, 0.075, 0.05, wood);
  s.box(-0.085, 0.075, -0.05, -0.03, 0.12, 0.05, vary(wood, rnd, 0.2));
  s.surface(SURFACE.cloth);
  const blanket = [0xbcd4e6, 0xf2c4cf, 0xf3e3a6][Math.floor(rnd() * 3)]!;
  s.box(-0.03, 0.075, -0.042, 0.08, 0.085, 0.042, blanket);
  s.blob(-0.045, 0.088, 0, 0.022, 0.014, 0.026, 0xf6f0e6, 0);
  s.surface(SURFACE.plain);
}

/** A pram: a deep body on four spoked wheels, its hood up, a handle behind, along x. */
export function pram(s: ShapeBuilder, rnd: () => number): void {
  const body = [0x3f5a72, 0x6b3d3d, 0x4f6a4e][Math.floor(rnd() * 3)]!;
  s.surface(SURFACE.paintedWood);
  s.box(-0.08, 0.06, -0.045, 0.08, 0.12, 0.045, body);
  s.surface(SURFACE.cloth);
  // The hood, folded up over one end.
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 0.5;
    const a1 = ((i + 1) / 4) * Math.PI * 0.5;
    s.box(
      -0.08 + i * 0.016,
      0.12,
      -0.046,
      -0.08 + (i + 1) * 0.016,
      0.12 + 0.06 * Math.cos((a0 + a1) / 2),
      0.046,
      vary(body, rnd, 0.15),
    );
  }
  s.box(-0.01, 0.12, -0.042, 0.075, 0.126, 0.042, 0xf6f0e6);
  s.surface(SURFACE.wroughtIron);
  // Handle and wheels.
  beam(s, [0.08, 0.11, -0.035], [0.13, 0.19, -0.035], 0.006, 0x2c2a28);
  beam(s, [0.08, 0.11, 0.035], [0.13, 0.19, 0.035], 0.006, 0x2c2a28);
  beam(s, [0.13, 0.19, -0.04], [0.13, 0.19, 0.04], 0.008, 0x2c2a28);
  for (const x of [-0.055, 0.055])
    for (const z of [-0.05, 0.05]) {
      // A wheel: a ring of eight short spars and a hub.
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * Math.PI * 2;
        const a1 = ((k + 1) / 8) * Math.PI * 2;
        beam(
          s,
          [x + Math.cos(a0) * 0.03, 0.03 + Math.sin(a0) * 0.03, z],
          [x + Math.cos(a1) * 0.03, 0.03 + Math.sin(a1) * 0.03, z],
          0.005,
          0x2c2a28,
        );
      }
      beam(s, [x, 0.03, z - 0.006], [x, 0.03, z + 0.006], 0.008, 0x2c2a28);
    }
  s.surface(SURFACE.plain);
}

/** A snowman of three rolled balls with coal eyes, a carrot, twig arms, a scarf and sometimes a hat. */
export function snowman(s: ShapeBuilder, rnd: () => number): void {
  const snow = palette.snow;
  s.surface(SURFACE.plain);
  s.blob(0, 0.075, 0, 0.09, 0.08, 0.09, snow, 1, rnd, 0.08);
  s.blob(0, 0.19, 0, 0.065, 0.06, 0.065, snow, 1, rnd, 0.06);
  s.blob(0, 0.28, 0, 0.046, 0.044, 0.046, snow, 1, rnd, 0.05);
  s.nearOnly(() => {
    // Facing +z: eyes, a carrot nose, buttons.
    for (const x of [-0.016, 0.016]) s.blob(x, 0.292, 0.041, 0.006, 0.006, 0.006, 0x2a2624, 0);
    beam(s, [0, 0.282, 0.04], [0.004, 0.278, 0.08], 0.007, 0xe07a2e);
    for (const y of [0.17, 0.2, 0.23])
      s.blob(0, y, 0.062 - Math.abs(y - 0.2) * 0.25, 0.007, 0.007, 0.007, 0x2a2624, 0);
    // Twig arms.
    const twig = 0x6b4a30;
    beam(s, [0.055, 0.2, 0], [0.13, 0.25, 0.01], 0.006, twig);
    beam(s, [0.11, 0.235, 0.008], [0.13, 0.27, 0.0], 0.004, twig);
    beam(s, [-0.055, 0.2, 0], [-0.125, 0.235, -0.02], 0.006, twig);
  });
  // A scarf, and a hat on some.
  s.surface(SURFACE.cloth);
  const scarf = [0xc0463a, 0x3f6f9a, 0xd9a24a, 0x4f7a4e][Math.floor(rnd() * 4)]!;
  s.cylinder(0, 0, 0.05, 0.048, 0.235, 0.25, scarf, 8);
  s.box(0.02, 0.17, 0.035, 0.045, 0.245, 0.05, scarf);
  if (rnd() < 0.6) {
    s.cylinder(0, 0, 0.045, 0.045, 0.312, 0.318, 0x2a2624, 8);
    s.cylinder(0, 0, 0.03, 0.03, 0.318, 0.37, 0x2a2624, 8);
  }
  s.surface(SURFACE.plain);
}

/** Footprints pressed in the snow round a ring (radius `r`), a little darker than the snow. */
export function footprints(s: ShapeBuilder, r: number, count: number, rnd: () => number): void {
  s.surface(SURFACE.plain);
  const dent = 0xc6d0da;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.15;
    const rr = r + (i % 2 === 0 ? -0.025 : 0.025) + (rnd() - 0.5) * 0.04;
    const x = Math.sin(a) * rr;
    const z = Math.cos(a) * rr;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // A small oval, long along the way round.
    const l = 0.022;
    const w = 0.011;
    const p = (u: number, v: number): V3 => [x + ca * u + sa * v, 0.006, z - sa * u + ca * v];
    s.quad(p(-w, -l), p(w, -l), p(w, l), p(-w, l), dent, [0, 1, 0]);
  }
}

/**
 * Petals scattered over a `w` x `d` patch (centered, flat on the ground), thickest in the middle
 * and thinning to the edge, so a carpet of them reads from a distance as a soft pink and white drift.
 */
export function petals(
  s: ShapeBuilder,
  w: number,
  d: number,
  count: number,
  rnd: () => number,
  size = 0.012,
): void {
  s.surface(SURFACE.flowers);
  const colors = [0xf7f1e6, 0xf2b8c6, 0xffffff, 0xe98fa6, 0xf6d36b];
  for (let i = 0; i < count; i++) {
    // The mean of two draws: most fall near the middle.
    const x = ((rnd() + rnd()) / 2 - 0.5) * w;
    const z = ((rnd() + rnd()) / 2 - 0.5) * d;
    const a = rnd() * Math.PI;
    const k = size * (0.7 + rnd() * 0.6);
    const c = Math.cos(a) * k;
    const sn = Math.sin(a) * k;
    const y = 0.006 + (i % 4) * 0.0008;
    const hex = colors[i % 3 === 0 ? 0 : i % 7 === 0 ? 4 : 1 + Math.floor(rnd() * 3)]!;
    s.quad(
      [x + c, y, z + sn],
      [x - sn * 0.6, y, z + c * 0.6],
      [x - c, y, z - sn],
      [x + sn * 0.6, y, z - c * 0.6],
      hex,
      [0, 1, 0],
    );
  }
  s.surface(SURFACE.plain);
}

/**
 * A wedding arch over a doorway (along x, about a door and a half wide): willow posts and a hoop
 * thick with white, pink and gold flowers, and a satin bow at each post with its tails hanging.
 */
export function weddingArch(s: ShapeBuilder, rnd: () => number): void {
  const half = 0.46;
  const h = 0.6;
  const rise = 0.32;
  const at = (t: number): V3 => {
    const a = Math.PI * t;
    return [-Math.cos(a) * half, h + Math.sin(a) * rise, 0];
  };
  s.surface(SURFACE.woodGrain);
  for (const x of [-half, half]) s.cylinder(x, 0, 0.024, 0.02, 0, h, vary(0x8a7a50, rnd, 0.3), 6);
  for (let i = 0; i < 10; i++) beam(s, at(i / 10), at((i + 1) / 10), 0.02, vary(0x8a7a50, rnd, 0.3));
  // Leaves along the hoop and up the posts, then the flowers, big enough to read from the street.
  s.surface(SURFACE.leaf);
  for (let i = 0; i <= 12; i++) {
    const p = at(i / 12);
    s.blob(p[0], p[1], p[2], 0.055, 0.045, 0.055, vary(0x6f9a4a, rnd, 0.5), 0, rnd, 0.2);
  }
  for (const x of [-half, half])
    for (let i = 0; i < 4; i++) s.blob(x, 0.1 + i * 0.14, 0, 0.045, 0.05, 0.045, vary(0x6f9a4a, rnd, 0.5), 0);
  s.surface(SURFACE.flowers);
  const blooms = [0xffffff, 0xf7f1e6, 0xf2b8c6, 0xe98fa6, 0xf6d36b];
  for (let i = 0; i < 30; i++) {
    const p = at(rnd());
    s.blob(
      p[0] + (rnd() - 0.5) * 0.07,
      p[1] + (rnd() - 0.5) * 0.06,
      (rnd() - 0.5) * 0.1,
      0.034,
      0.03,
      0.034,
      blooms[i % blooms.length]!,
      0,
      PLAIN_BLOB,
    );
  }
  for (const x of [-half, half])
    for (let i = 0; i < 5; i++)
      s.blob(
        x + (rnd() - 0.5) * 0.06,
        0.12 + i * 0.1,
        (rnd() - 0.5) * 0.08,
        0.028,
        0.025,
        0.028,
        blooms[(i + 2) % blooms.length]!,
        0,
      );
  // Satin bows at the post tops, both faces, with two tails each.
  s.surface(SURFACE.cloth);
  const satin = 0xf4ecf7;
  for (const x of [-half, half]) {
    for (const z of [0.05, -0.05]) {
      const y = h - 0.02;
      s.tri([x, y, z], [x - 0.07, y + 0.04, z], [x - 0.07, y - 0.04, z], satin, [0, 0, Math.sign(z)]);
      s.tri([x, y, z], [x + 0.07, y - 0.04, z], [x + 0.07, y + 0.04, z], satin, [0, 0, Math.sign(z)]);
      s.box(x - 0.008, h - 0.2, z - 0.003, x - 0.002, y, z + 0.003, satin);
      s.box(x + 0.004, h - 0.24, z - 0.003, x + 0.01, y, z + 0.003, satin);
    }
  }
  s.surface(SURFACE.plain);
}

/** A string of little pastel flags from a to b, for a new baby's house. */
export function babyBunting(s: ShapeBuilder, a: V3, b: V3, rnd: () => number, sag = 0.05): void {
  const colors = [0x8fb8d9, 0xe9a0b4, 0xf3d35b, 0x9cc38a, 0xf6f0e6];
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 4.5));
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.005, 0xf4ecdd);
  s.surface(SURFACE.flags);
  const off = Math.floor(rnd() * colors.length);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const m: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.17, (p[2] + q[2]) / 2];
    // Two faces back to back, so a flag reads from both sides (as the festival's bunting).
    const dx = q[0] - p[0];
    const dz = q[2] - p[2];
    const pa: V3 = [p[0] + dx * 0.06, p[1], p[2] + dz * 0.06];
    const qa: V3 = [q[0] - dx * 0.06, q[1], q[2] - dz * 0.06];
    const hex = colors[(off + i) % colors.length]!;
    s.tri(pa, qa, m, hex, [-dz, 0, dx]);
    s.tri(pa, qa, m, hex, [dz, 0, -dx]);
  }
  s.surface(SURFACE.plain);
}

/** A whole cradle or pram, for the gallery and tests. */
export function doorstepBaby(kind: 'cradle' | 'pram', seed = 3): ShapeBuilder {
  const s = new ShapeBuilder();
  (kind === 'cradle' ? cradle : pram)(s, seeded(seed));
  return s;
}
