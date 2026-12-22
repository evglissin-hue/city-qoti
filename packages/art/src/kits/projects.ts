// The four village projects, as finished pieces: the carved village sign, the great barn, the
// bandstand and the beacon. Building kits in the house style: they span [0, w] x [0, d] with the
// entrance on the +z face. `constructionGeometry` (kits/construction.ts) grows each one by its
// MASSING line while the village raises it.
import type { BufferGeometry } from 'three';
import type { ShapeBuilder } from '../geometry';
import { seeded, vary, mixHex, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { shell } from './buildings';
import { buntingRun } from './festival';
import { cupola, footFlowers, lucam, plankDoors } from './landmark';
import { finial } from './massing';
import { faceBox, facePoint, kitBuilder, outwardOf, type Face } from './parts';
import { hayBale, weathervane } from './props';
import { roofPart } from './roofs';
import type { Kit, KitAnchors, KitBuildOptions } from './types';

function kitOf(
  id: string,
  size: [number, number],
  entrance: [number, number],
  make: (s: ShapeBuilder, o: KitBuildOptions, rnd: () => number) => KitAnchors | void,
): Kit {
  const run = (o: KitBuildOptions | undefined): { s: ShapeBuilder; anchors: KitAnchors } => {
    const opts: KitBuildOptions = { ...o, size: o?.size ?? size, entrance: o?.entrance ?? entrance };
    const s = kitBuilder(opts);
    const anchors = make(s, opts, seeded((opts.seed ?? 1) * 11 + id.length * 7)) ?? {};
    return { s, anchors };
  };
  return {
    id,
    kind: 'building',
    footprint: { size, entrance },
    build: (o) => run(o).s.build(),
    anchors: (o) => run(o).anchors,
  };
}

// --- The village sign --------------------------------------------------------------------------

/** Two carved posts, a painted board with its border, a little shingle roof and flowers at the feet. */
export const villageSignKit: Kit = kitOf('village-sign', [2, 1], [0, 0], (s, _o, rnd) => {
  const xa = 0.34;
  const xb = 1.66;
  const z = 0.5;
  const wood = vary(palette.wood, rnd, 0.3);
  const dark = palette.darkWood;
  // Carved posts: a stone footing, a round shaft with rings, a capital and a ball.
  for (const x of [xa, xb]) {
    s.surface(SURFACE.stone);
    s.rbox(x - 0.1, 0, z - 0.1, x + 0.1, 0.06, z + 0.1, vary(palette.stone, rnd, 0.6), 0.02);
    s.surface(SURFACE.woodGrain);
    s.cylinder(x, z, 0.062, 0.055, 0.06, 1.0, wood, 8);
    s.nearOnly(() => {
      for (const y of [0.2, 0.46, 0.92]) s.cylinder(x, z, 0.074, 0.074, y, y + 0.025, dark, 8);
    });
    s.box(x - 0.09, 1.0, z - 0.09, x + 0.09, 1.05, z + 0.09, dark);
    s.surface(SURFACE.plain);
    s.blob(x, 1.09, z, 0.045, 0.045, 0.045, palette.mustard, 0);
  }
  // The board, painted in a border (teal, then cream with the lettering and a sun), both faces.
  const bx0 = xa + 0.02;
  const bx1 = xb - 0.02;
  const by0 = 0.5;
  const by1 = 0.92;
  s.surface(SURFACE.paintedWood);
  s.rbox(bx0, by0, z - 0.035, bx1, by1, z + 0.035, palette.teal, 0.015);
  for (const side of [1, -1]) {
    const zf = z + side * 0.035;
    const zo = z + side * 0.043;
    s.box(bx0 + 0.05, by0 + 0.05, Math.min(zf, zo), bx1 - 0.05, by1 - 0.05, Math.max(zf, zo), palette.paper);
    s.surface(SURFACE.plain);
    // Carved letters: a row of little marks of different widths, a line below and a painted sun.
    const zl = z + side * 0.046;
    const e = 0.004;
    let x = bx0 + 0.15;
    const ends = bx1 - 0.15;
    let i = 0;
    while (x < ends - 0.08) {
      const w = 0.04 + ((i * 7 + 3) % 5) * 0.012;
      s.box(x, by0 + 0.2, zl - e, Math.min(x + w, ends), by0 + 0.3, zl + e, palette.navy);
      x += w + 0.05;
      i++;
    }
    s.box(bx0 + 0.3, by0 + 0.1, zl - e, bx1 - 0.3, by0 + 0.125, zl + e, palette.accentRed);
    s.blob(bx0 + 0.14, by0 + 0.12, zl, 0.026, 0.026, 0.006, palette.mustard, 0);
    s.blob(bx1 - 0.14, by0 + 0.12, zl, 0.026, 0.026, 0.006, palette.mustard, 0);
    s.surface(SURFACE.paintedWood);
  }
  // The little roof over the board.
  s.surface(SURFACE.plain);
  roofPart(s, {
    shape: 'gable',
    material: 'shingle',
    x0: xa - 0.16,
    z0: z - 0.24,
    x1: xb + 0.16,
    z1: z + 0.24,
    y0: 1.0,
    y1: 1.32,
    color: vary(0xa58a72, rnd, 0.4),
    trim: palette.timber,
    ridgeAlongX: true,
    rnd,
    ...(s.low ? { plain: true } : {}),
  });
  s.surface(SURFACE.woodGrain);
  for (const [x, n] of [
    [xa - 0.06, -1],
    [xb + 0.06, 1],
  ] as const)
    s.tri([x, 1.03, z - 0.17], [x, 1.03, z + 0.17], [x, 1.26, z], vary(wood, rnd, 0.6), [n, 0, 0]);
  s.surface(SURFACE.plain);
  for (const x of [xa - 0.14, xb + 0.14]) finial(s, [x, 1.32, z], palette.mustard);
  // Flowers and a few stones at the feet.
  s.nearOnly(() => {
    // A trough of flowers hung under the board, watered by whoever passes with a can.
    s.surface(SURFACE.timber);
    s.box(bx0 + 0.2, by0 - 0.12, z - 0.07, bx1 - 0.2, by0 - 0.03, z + 0.07, vary(palette.wood, rnd, 0.5));
    for (const x of [bx0 + 0.24, bx1 - 0.24]) beam(s, [x, by0 - 0.04, z], [x, by0 + 0.01, z], 0.008, dark);
    for (let k = 0; k < 9; k++) {
      const fx = bx0 + 0.26 + ((bx1 - bx0 - 0.52) * k) / 8;
      const dz = (k % 2 ? 1 : -1) * 0.035;
      s.surface(SURFACE.leaf);
      s.blob(fx, by0 - 0.01, z + dz, 0.05, 0.04, 0.05, vary(palette.leaf, rnd, 0.9), 0);
      s.surface(SURFACE.flowers);
      s.blob(
        fx + 0.01,
        by0 + 0.03,
        z + dz * 1.3,
        0.028,
        0.024,
        0.028,
        [palette.flowerA, 0xf4ecdd, palette.flowerB][k % 3]!,
        0,
      );
    }
    s.surface(SURFACE.flowers);
    for (const x of [xa, xb]) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rnd();
        const r = 0.17 + rnd() * 0.07;
        const fx = x + Math.cos(a) * r;
        const fz = z + Math.sin(a) * r * 0.8;
        s.blob(fx, 0.05, fz, 0.03, 0.05, 0.03, vary(palette.leaf, rnd, 0.3), 0);
        s.blob(fx, 0.11, fz, 0.026, 0.026, 0.026, k % 2 ? palette.flowerA : palette.flowerB, 0);
      }
    }
    s.surface(SURFACE.plain);
  });
  return { smoke: [], lights: [] };
});

// --- The great barn -----------------------------------------------------------------------------

/** A barn quilt: an eight-pointed star of painted boards in a square frame, up on a gable. */
function quiltStar(s: ShapeBuilder, f: Face, u: number, y: number, r: number): void {
  const n = outwardOf(f);
  const p = (a: number, b: number, o: number): V3 => facePoint(f, u + a * r, y + b * r, o);
  s.surface(SURFACE.paintedWood);
  faceBox(s, f, u - r * 1.1, y - r * 1.1, 0.01, u + r * 1.1, y + r * 1.1, 0.03, palette.white, true);
  const hues = [palette.mustard, palette.teal, palette.accentRed, palette.navy];
  for (let k = 0; k < 8; k++) {
    const [a, b, c] = [k, k + 0.5, k - 0.5].map((q) => (q / 8) * Math.PI * 2) as [number, number, number];
    const tip = [Math.cos(a), Math.sin(a)] as const;
    const in1 = [Math.cos(b) * 0.52, Math.sin(b) * 0.52] as const;
    const in2 = [Math.cos(c) * 0.52, Math.sin(c) * 0.52] as const;
    s.tri(p(0, 0, 0.036), p(tip[0], tip[1], 0.036), p(in1[0], in1[1], 0.036), hues[k % 4]!, n);
    s.tri(p(0, 0, 0.036), p(in2[0], in2[1], 0.036), p(tip[0], tip[1], 0.036), hues[(k + 2) % 4]!, n);
  }
  s.surface(SURFACE.plain);
}

/**
 * The great barn: weatherboard under a high gambrel, wagon doors below a hoist gable, three louvered
 * vents along the ridge and a painted star on each end.
 */
export const greatBarnKit: Kit = kitOf('great-barn', [4, 3], [1, 2], (s, o, rnd) => {
  const [w, d] = o.size ?? [4, 3];
  const x0 = 0.2;
  const x1 = w - 0.2;
  const z0 = 0.2;
  const z1 = d - 0.5;
  const red = vary(0x9a4034, rnd, 0.3);
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.08,
    wallH: 1.3,
    wall: 'weatherboard',
    wallColor: red,
    trim: palette.white,
    roof: {
      shape: 'gambrel',
      material: 'shingle',
      color: vary(0x8a827c, rnd, 0.4),
      rise: 1.12,
      overhang: 0.15,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const u = (o.entrance?.[0] ?? 1) + 0.5;
  const own = seeded((o.seed ?? 1) * 4099 + 3);
  plankDoors(s, front, u, 0.92, 0.9, { paint: vary(0xa9503f, rnd, 0.3), frame: palette.white, o: 0.02 }, own);
  // The hay goes up through a gable as wide as the wagon doors under it, on a hoist at its peak.
  lucam(
    s,
    front,
    {
      u,
      w: 1.06,
      out: 0.12,
      foot: sh.top - 0.16,
      plate: sh.top + 0.3,
      peak: sh.ridge - 0.02,
      back: 1.0,
      wall: red,
      trim: palette.white,
      door: vary(0xa9503f, own, 0.4),
      roofMaterial: 'shingle',
      roofColor: sh.roof.color,
      doors: [sh.top - 0.04],
    },
    own,
  );
  // Three louvered vents down the ridge, the middle one the biggest, with the cock on it.
  const cm = (z0 + z1) / 2;
  const mid = (x0 + x1) / 2;
  for (const dx of [-1.15, 1.15])
    cupola(s, mid + dx, cm, sh.ridge - 0.07, 0.1, 0.22, palette.white, 0x857a72, 'shingle', own);
  const crown = cupola(s, mid, cm, sh.ridge - 0.07, 0.16, 0.32, palette.white, 0x857a72, 'shingle', own);
  s.detail(() => {
    // A small window each side of the doors, and the quilts: a painted star on each gable, one for each
    // of the families that raised it.
    for (const wu of [u - 1.0, u + 1.0, u + 1.7]) {
      if (wu < x0 + 0.3 || wu > x1 - 0.3) continue;
      faceBox(s, front, wu - 0.1, 0.62, 0.01, wu + 0.1, 0.9, 0.03, palette.white);
      faceBox(s, front, wu - 0.07, 0.65, 0.03, wu + 0.07, 0.87, 0.04, 0x3e2f24);
    }
    quiltStar(s, { dir: 'x+', plane: x1 }, cm, sh.top + 0.26, 0.3);
    quiltStar(s, { dir: 'x-', plane: x0 }, cm, sh.top + 0.26, 0.3);
    footFlowers(s, front, x0 + 0.1, u - 0.7, [0xe8a23c, 0xf4ecdd, 0xd85f6a], own);
  });
  s.nearOnly(() => {
    // A stone step, bales by the doors and a weathervane on the ridge.
    s.surface(SURFACE.stone);
    s.rbox(u - 0.55, 0, z1 + 0.02, u + 0.55, 0.05, z1 + 0.2, vary(palette.stone, rnd, 0.5), 0.015);
    hayBale(s, u + 0.85, 0, z1 + 0.22, true, rnd);
    hayBale(s, u + 0.85, 0.14, z1 + 0.22, true, rnd);
    hayBale(s, u + 1.2, 0, z1 + 0.18, false, rnd);
    weathervane(s, crown[0], crown[1] + 0.04, crown[2]);
  });
  return { smoke: [], lights: [] };
});

// --- The bandstand ------------------------------------------------------------------------------

/**
 * An octagonal raised bandstand about 2.4 tiles across (larger than the gazebo): white posts, a low
 * rail, a red roof with a gilt finial, steps at the front (+z) and bunting between the posts.
 */
export const bandstandKit: Kit = kitOf('bandstand', [3, 3], [1, 2], (s, _o, rnd) => {
  const cx = 1.5;
  const cz = 1.5;
  const r = 1.0;
  const white = vary(palette.plasterCream, rnd, 0.1);
  const post = (i: number, k = r): V3 => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [cx + Math.cos(a) * k, 0, cz + Math.sin(a) * k];
  };
  // A stone plinth, the planked deck and its trim ring.
  s.surface(SURFACE.stone);
  s.cylinder(cx, cz, r + 0.18, r + 0.16, 0, 0.12, vary(palette.stone, rnd, 0.4), 8, Math.PI / 8);
  s.surface(SURFACE.woodGrain);
  s.cylinder(cx, cz, r + 0.12, r + 0.12, 0.12, 0.2, vary(palette.wood, rnd, 0.3), 8, Math.PI / 8);
  s.nearOnly(() => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      beam(
        s,
        [cx, 0.205, cz],
        [cx + Math.cos(a) * (r + 0.1), 0.205, cz + Math.sin(a) * (r + 0.1)],
        0.004,
        palette.darkWood,
      );
    }
  });
  // Steps down the front bay (between posts 1 and 2 face +z).
  s.surface(SURFACE.stone);
  for (let k = 0; k < 2; k++)
    s.rbox(
      cx - 0.3 - k * 0.05,
      0,
      cz + 0.98 + k * 0.14,
      cx + 0.3 + k * 0.05,
      0.1 + (1 - k) * 0.05,
      cz + 1.22 + k * 0.14,
      vary(palette.stone, rnd, 0.4),
      0.015,
    );
  // Posts and the rail (the front bay stays open for the steps).
  s.surface(SURFACE.paintedWood);
  for (let i = 0; i < 8; i++) {
    const [x, , z] = post(i);
    beam(s, [x, 0.2, z], [x, 1.18, z], 0.034, white);
    const [x2, , z2] = post(i + 1);
    if (i !== 1) {
      beam(s, [x, 0.5, z], [x2, 0.5, z2], 0.02, white);
      s.nearOnly(() => {
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          const bx = x + (x2 - x) * t;
          const bz = z + (z2 - z) * t;
          beam(s, [bx, 0.2, bz], [bx, 0.5, bz], 0.009, white);
        }
      });
    }
  }
  // The roof: striped like a sweet, swept up from a scalloped eave to a little open lantern with a hat
  // of its own; the ring beam and its cut brackets under it.
  const roof = vary(palette.accentRed, rnd, 0.15);
  const cream = mixHex(palette.plasterCream, palette.white, 0.4);
  const at = (i: number, k: number, y: number): V3 => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [cx + Math.cos(a) * k, y, cz + Math.sin(a) * k];
  };
  s.surface(SURFACE.paintedWood);
  s.nearOnly(() => {
    for (let i = 0; i < 8; i++) {
      const [a, b] = [post(i), post(i + 1)];
      beam(s, [a[0], 1.14, a[2]], [b[0], 1.14, b[2]], 0.03, white);
      for (const [p, q] of [
        [a, b],
        [b, a],
      ] as const) {
        const m = (t: number, y: number): V3 => [p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t];
        beam(s, m(0.02, 0.92), m(0.12, 1.05), 0.014, white);
        beam(s, m(0.12, 1.05), m(0.28, 1.12), 0.014, white);
      }
    }
  });
  const sweep: readonly (readonly [number, number])[] = [
    [r + 0.24, 1.17],
    [r * 0.72, 1.4],
    [r * 0.4, 1.66],
    [0.22, 1.98],
  ];
  s.surface(SURFACE.zinc);
  for (let i = 0; i < 8; i++) {
    const m = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
    const hex = i % 2 ? cream : roof;
    for (let c = 0; c + 1 < sweep.length; c++) {
      const [r0, y0] = sweep[c]!;
      const [r1, y1] = sweep[c + 1]!;
      s.quad(at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1), hex, [
        Math.cos(m),
        1.2 - c * 0.3,
        Math.sin(m),
      ]);
    }
    s.nearOnly(() => {
      // The scalloped edge, four tongues to a side, and the shade under the eave.
      const [r0, y0] = sweep[0]!;
      const [a, b] = [at(i, r0, y0), at(i + 1, r0, y0)];
      for (let k = 0; k < 4; k++) {
        const q = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
        const tone = (i + k) % 2 ? cream : roof;
        const out: V3 = [Math.cos(m), 0, Math.sin(m)];
        s.quad(
          q(k / 4, y0),
          q((k + 1) / 4, y0),
          q((k + 0.8) / 4, y0 - 0.07),
          q((k + 0.2) / 4, y0 - 0.07),
          tone,
          out,
        );
      }
      s.tri([cx, 1.2, cz], at(i, r0, y0 - 0.005), at(i + 1, r0, y0 - 0.005), 0x7a5a4a, [0, -1, 0]);
    });
  }
  // The lantern: eight slim posts, a warm light, a hat and a gilt ball.
  s.surface(SURFACE.paintedWood);
  s.cylinder(cx, cz, 0.25, 0.25, 1.96, 2.0, cream, 8, Math.PI / 8);
  s.nearOnly(() => {
    for (let i = 0; i < 8; i++) beam(s, at(i, 0.2, 2), at(i, 0.2, 2.2), 0.012, cream);
  });
  s.surface(SURFACE.plain).glow(1);
  s.cylinder(cx, cz, 0.15, 0.15, 2.0, 2.2, palette.windowDay, 8, Math.PI / 8);
  s.glow(0).surface(SURFACE.zinc);
  s.cylinder(cx, cz, 0.28, 0.1, 2.2, 2.32, roof, 8, Math.PI / 8);
  s.cylinder(cx, cz, 0.1, 0, 2.32, 2.52, roof, 8, Math.PI / 8);
  s.surface(SURFACE.plain);
  s.cylinder(cx, cz, 0.014, 0.01, 2.48, 2.66, palette.mustard, 6);
  s.blob(cx, 2.68, cz, 0.04, 0.04, 0.04, palette.mustard, 0);
  // Bunting swagged between the posts, just under the eave.
  s.nearOnly(() => {
    for (let i = 0; i < 8; i++) {
      if (i === 1) continue;
      const a = post(i, r + 0.02);
      const b = post(i + 1, r + 0.02);
      buntingRun(s, [a[0], 1.1, a[2]], [b[0], 1.1, b[2]], 4, rnd, 0.07);
    }
  });
  // A conductor's stand and a couple of chairs on the deck, near only.
  s.nearOnly(() => {
    s.surface(SURFACE.woodGrain);
    beam(s, [cx, 0.2, cz - 0.15], [cx, 0.62, cz - 0.15], 0.012, palette.darkWood);
    s.box(cx - 0.1, 0.62, cz - 0.2, cx + 0.1, 0.66, cz - 0.1, palette.darkWood);
    for (const dx of [-0.5, 0.5]) {
      s.box(cx + dx - 0.07, 0.2, cz - 0.55, cx + dx + 0.07, 0.32, cz - 0.41, vary(palette.wood, rnd, 0.4));
      s.box(cx + dx - 0.07, 0.32, cz - 0.57, cx + dx + 0.07, 0.5, cz - 0.55, vary(palette.wood, rnd, 0.4));
    }
    s.surface(SURFACE.plain);
  });
  return { smoke: [], lights: [] };
});

// --- The beacon ---------------------------------------------------------------------------------

/** Where the beacon's fire sits, from the plinth's center. */
export const BEACON_FIRE: V3 = [1, 1.8, 1];

/**
 * A round stone plinth with steps, an iron basket on a post and wood stacked in it. `lit: true`
 * (the client passes it on festival evenings and while a raid is telegraphed) adds a flame of
 * emissive blobs and a light anchor.
 */
/** The beacon's flame: a bed of coals, a core of gold and tongues of orange (glow 2, lit every night). */
function beaconFlame(s: ShapeBuilder, rnd: () => number): void {
  const cx = 1;
  const cz = 1;
  s.glow(2);
  s.blob(cx, 1.78, cz, 0.2, 0.1, 0.2, palette.coals, 1, rnd, 0.1);
  s.cylinder(cx, cz, 0.15, 0, 1.78, 2.2, 0xffc35a, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rnd() * 0.5;
    s.cylinder(
      cx + Math.cos(a) * 0.12,
      cz + Math.sin(a) * 0.12,
      0.06,
      0,
      1.78,
      2.0 + rnd() * 0.15,
      0xff9a4a,
      5,
      a,
    );
  }
  s.glow(0);
}

/** The flame alone, in the beacon's kit-local space, for a client that lights the finished beacon itself. */
export function beaconFlameGeometry(seed = 1): BufferGeometry {
  const s = kitBuilder({});
  beaconFlame(s, seeded(seed * 13 + 5));
  return s.build(false);
}

/**
 * A village project's marker: a little pennant on a pole at a corner of the site, in the site's
 * kit-local space (x, z the pole's foot). The flag shows on both sides.
 */
export function projectPennantGeometry(x: number, z: number): BufferGeometry {
  const s = kitBuilder({});
  s.surface(SURFACE.woodGrain);
  s.cylinder(x, z, 0.022, 0.016, 0, 1.0, palette.wood, 6);
  s.surface(SURFACE.plain);
  s.blob(x, 1.02, z, 0.03, 0.03, 0.03, palette.mustard, 0);
  s.surface(SURFACE.flags);
  const a: V3 = [x + 0.02, 0.96, z];
  const b: V3 = [x + 0.34, 0.88, z + 0.02];
  const c: V3 = [x + 0.02, 0.8, z];
  s.tri(a, b, c, palette.teal, [0, 0, 1]);
  s.tri(c, b, a, palette.teal, [0, 0, -1]);
  s.surface(SURFACE.plain);
  return s.build();
}

export const beaconKit: Kit = {
  id: 'beacon',
  kind: 'building',
  footprint: { size: [2, 2], entrance: [0, 1] },
  build: (o) => {
    const s = kitBuilder(o);
    const rnd = seeded((o?.seed ?? 1) * 13 + 5);
    const lit = o?.params?.lit === true;
    const cx = 1;
    const cz = 1;
    const iron = palette.metal;
    // The plinth: two tiers of dressed stone, and steps up from the front.
    s.surface(SURFACE.stone);
    s.cylinder(cx, cz, 0.9, 0.86, 0, 0.14, vary(palette.stone, rnd, 0.5), 10, Math.PI / 10);
    s.cylinder(cx, cz, 0.7, 0.64, 0.14, 0.3, vary(palette.stone, rnd, 0.4), 10, Math.PI / 10);
    s.rbox(cx - 0.3, 0, cz + 0.8, cx + 0.3, 0.07, cz + 1.0, vary(palette.stone, rnd, 0.5), 0.015);
    s.rbox(cx - 0.25, 0.07, cz + 0.66, cx + 0.25, 0.14, cz + 0.84, vary(palette.stone, rnd, 0.5), 0.015);
    s.nearOnly(() => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        s.rbox(
          cx + Math.cos(a) * 0.82 - 0.09,
          0.14,
          cz + Math.sin(a) * 0.82 - 0.09,
          cx + Math.cos(a) * 0.82 + 0.09,
          0.2,
          cz + Math.sin(a) * 0.82 + 0.09,
          vary(palette.stone, rnd, 1.0),
          0.012,
        );
      }
    });
    // The shaft: courses of field stone drawn in as they climb, a carved band, a head that spreads to
    // take the basket, and iron rungs up the back for whoever has the wood to carry.
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        const n = 8;
        const cuts: readonly (readonly [number, number])[] = [
          [0.34, 0.3],
          [0.29, 0.52],
          [0.25, 0.76],
          [0.215, 1.0],
          [0.19, 1.24],
          [0.18, 1.34],
        ];
        const at = (k: number, rr: number, y: number): V3 => {
          const a = (k / n) * Math.PI * 2 + Math.PI / 8;
          return [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr];
        };
        for (let c = 0; c + 1 < cuts.length; c++) {
          const [r0, y0] = cuts[c]!;
          const [r1, y1] = cuts[c + 1]!;
          for (let k = 0; k < n; k++) {
            const m = ((k + 0.5) / n) * Math.PI * 2 + Math.PI / 8;
            s.quad(
              at(k, r0, y0),
              at(k + 1, r0, y0),
              at(k + 1, r1, y1),
              at(k, r1, y1),
              vary(palette.stone, rnd, 0.9),
              [Math.cos(m), 0.15, Math.sin(m)],
            );
          }
        }
        s.cylinder(cx, cz, 0.24, 0.24, 0.94, 0.99, vary(palette.foundation, rnd, 0.5), n, Math.PI / 8);
        s.cylinder(cx, cz, 0.18, 0.27, 1.32, 1.44, vary(palette.foundation, rnd, 0.5), n, Math.PI / 8);
      },
      () => s.cylinder(cx, cz, 0.33, 0.19, 0.3, 1.45, palette.stone, 6),
    );
    s.surface(SURFACE.wroughtIron);
    s.nearOnly(() => {
      for (let i = 0; i < 5; i++) {
        const y = 0.5 + i * 0.18;
        const z = cz - (0.32 - 0.02 * i) - 0.03;
        beam(s, [cx - 0.09, y, z], [cx + 0.09, y, z], 0.012, iron);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        beam(
          s,
          [cx + Math.cos(a) * 0.24, 1.36, cz + Math.sin(a) * 0.24],
          [cx + Math.cos(a) * 0.27, 1.6, cz + Math.sin(a) * 0.27],
          0.014,
          iron,
        );
      }
      // Heather and thrift in the joints of the plinth.
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.7;
        const rr = i % 2 ? 0.92 : 0.7;
        const y = i % 2 ? 0.02 : 0.15;
        if (Math.sin(a) > 0.75) continue;
        const [px, pz] = [cx + Math.cos(a) * rr, cz + Math.sin(a) * rr];
        s.surface(SURFACE.leaf);
        s.blob(px, y + 0.03, pz, 0.06, 0.045, 0.06, vary(palette.leaf, rnd, 1), 0);
        s.surface(SURFACE.flowers);
        s.blob(px + 0.02, y + 0.075, pz, 0.036, 0.024, 0.036, [0xb48ac4, 0xe58fb0, 0xf0c63c][i % 3]!, 0);
      }
      s.surface(SURFACE.wroughtIron);
    });
    // The basket: a bowl with a rim and upright bars, on the post's head.
    s.surface(SURFACE.wroughtIron);
    s.cylinder(cx, cz, 0.14, 0.26, 1.45, 1.6, iron, 8, Math.PI / 8);
    s.cylinder(cx, cz, 0.27, 0.27, 1.58, 1.62, iron, 10);
    s.nearOnly(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        beam(
          s,
          [cx + Math.cos(a) * 0.26, 1.6, cz + Math.sin(a) * 0.26],
          [cx + Math.cos(a) * 0.3, 1.82, cz + Math.sin(a) * 0.3],
          0.01,
          iron,
        );
      }
      // An open hoop round the bars' heads, so the fire has the sky over it.
      for (let i = 0; i < 8; i++) {
        const [a0, a1] = [(i / 8) * Math.PI * 2 + Math.PI / 8, ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8];
        beam(
          s,
          [cx + Math.cos(a0) * 0.3, 1.81, cz + Math.sin(a0) * 0.3],
          [cx + Math.cos(a1) * 0.3, 1.81, cz + Math.sin(a1) * 0.3],
          0.014,
          iron,
        );
      }
    });
    // Wood stacked in it: crossed logs in two layers.
    s.surface(SURFACE.plain);
    const wood = (): number => vary(palette.bark ?? palette.wood, rnd, 0.6);
    for (let layer = 0; layer < 2; layer++)
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI + layer * (Math.PI / 4) + rnd() * 0.15;
        const dx = Math.cos(a) * 0.23;
        const dz = Math.sin(a) * 0.23;
        const y = 1.64 + layer * 0.07 + (k % 2) * 0.03;
        beam(s, [cx - dx, y, cz - dz], [cx + dx, y, cz + dz], 0.032, wood());
      }
    if (lit) beaconFlame(s, rnd);
    return s.build();
  },
  anchors: (o) => (o?.params?.lit === true ? { lights: [BEACON_FIRE] } : {}),
};
