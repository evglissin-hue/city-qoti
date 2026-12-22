// Small nature props the renderer scatters between things: bushes, grass tufts, wildflowers,
// reeds, rocks, ferns, mushrooms and fallen logs. Never placed by players and never sim state; the
// renderer picks spots from the map with a seeded hash. Centered on the origin, base at y = 0,
// about the size they would be next to a 0.3 tile resident. `opts.seed` picks a variant;
// `opts.lod` 'low' is a cheaper version where one makes sense.
import { leafRamp, softCrownInto } from '../crown';
import { hash4, mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { cardsOf, limb, thinOf, TreeBuilder } from './trees';
import type { Kit } from './types';

const LEAF_DARK = 0x6a9a48;
const GRASS_BLADE = 0x97bd5d;
const GRASS_TIP = 0xcfe07c;
const GRASS_FOOT = 0x74a050;
const MEADOW_FOOT = 0x5f9450;
const MEADOW_TIP = 0xdbe48a;
const SEED_STEM = 0xb0a860;
const SEED_HEAD = 0xdcc47e;
const REED = 0xa4b468;
const CATTAIL = 0x6b4a2f;
/** The bank's plants: winter straw, soft rush, sedge, and the flag iris's leaves. */
const STRAW = 0xb39a62;
const RUSH = 0x6a8f50;
const SEDGE = 0xafc065;
const IRIS_LEAF = 0x84b35c;
const MOSS = 0x7d8f4e;
const FERN = 0x79aa54;
const CAP_RED = 0xc4533f;
const CAP_BROWN = 0xa8774a;
const STEM = 0xf1e6cf;
const PEBBLE_WARM = 0xb9a686;
const PEBBLE_COOL = 0x9d9b90;

/**
 * The shrubs that flower out in the open (`params.bloom`), a mass of blossom over the leaves: gorse,
 * hawthorn and wild rose.
 */
export const SHRUB_BLOOMS: readonly number[] = [0xf2ce4a, 0xf8f1e2, 0xeb9db4];

/** A blossom's color at a light level: a little violet in the shade, near white in the sun. */
function petalRamp(base: number, m: number): number {
  return m < 0.5
    ? mixHex(mixHex(base, 0x9a86bc, 0.38), base, m * 2)
    : mixHex(base, 0xffffff, (m - 0.5) * 0.7);
}

export const bush: Kit = {
  id: 'bush',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 3);
    const bloom = opts?.params?.bloom;
    const blossom = typeof bloom === 'number' ? SHRUB_BLOOMS[Math.floor(bloom) % SHRUB_BLOOMS.length]! : null;
    const leaf = vary(mixHex(LEAF_DARK, palette.oakLeaf, 0.5), rnd, 1.5);
    const top = mixHex(leaf, 0xc8e070, 0.16);
    const s = new ShapeBuilder();
    if (cardsOf(opts) && thinOf(opts) > 0) {
      // Leaf cards over three low cores (the nature layer draws it with the crown material).
      const t = new TreeBuilder();
      t.bake = false;
      const far = opts?.lod === 'low';
      const thin = thinOf(opts);
      const k = 0.7 + 0.3 * thin;
      const crnd = seeded((opts?.seed ?? 3) * 7 + 1);
      const flowering = crnd() < 0.6;
      const dot = crnd() < 0.5 ? 0xf1e6f0 : 0xd8556b;
      const clumps = [
        { c: [0, 0.17 * k, 0] as V3, r: [0.2 * k, 0.15 * k, 0.19 * k] as V3 },
        { c: [0.15, 0.12 * k, 0.06] as V3, r: [0.14 * k, 0.1 * k, 0.14 * k] as V3 },
        { c: [-0.14, 0.12 * k, -0.05] as V3, r: [0.13 * k, 0.1 * k, 0.13 * k] as V3 },
      ];
      const colors = clumps.map(() => vary(leaf, crnd, 0.8));
      const petal = clumps.map(() => false);
      if (blossom !== null && thin > 0.6) {
        // In flower: clumps of blossom ride over the leaves, the middle one on top.
        clumps.unshift(
          { c: [0.03, 0.235 * k, 0.02] as V3, r: [0.16 * k, 0.1 * k, 0.15 * k] as V3 },
          { c: [0.17, 0.16 * k, 0.08] as V3, r: [0.11 * k, 0.08 * k, 0.11 * k] as V3 },
        );
        colors.unshift(blossom, vary(blossom, crnd, 1));
        petal.unshift(true, true);
        if (!far) {
          clumps.push({ c: [-0.15, 0.175 * k, 0.02] as V3, r: [0.1 * k, 0.07 * k, 0.11 * k] as V3 });
          colors.push(vary(blossom, crnd, 1));
          petal.push(true);
        }
      }
      t.s.surface(SURFACE.leaf);
      t.leafCrown(
        {
          clumps: far ? clumps.slice(0, blossom !== null ? 3 : 2) : clumps,
          colors,
          heart: [0, 0.12, 0],
          radii: [0.26, 0.2, 0.24],
          seed: (opts?.seed ?? 3) * 3 + 5,
          perClump: far ? 5 : 11,
          sizeK: far ? 0.7 : 0.5,
          wrap: 1.3,
          lean: 0.5,
          // Petals keep their color in the shade, where a leaf goes deep and cool.
          ramp: (i, m) => (petal[i] ? petalRamp(colors[i]!, m) : leafRamp(colors[i]!, m)),
        },
        [0, 0, 0],
        1,
        0.84,
        far ? -1 : 0,
      );
      if (flowering && blossom === null && thin > 0.6 && !far) {
        t.s.surface(0);
        for (let i = 0; i < 5; i++) {
          const a = crnd() * Math.PI * 2;
          const y = 0.12 + crnd() * 0.16;
          const r = 0.2 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.15) / 0.17) ** 2));
          t.s.blob(Math.cos(a) * r, y, Math.sin(a) * r, 0.022, 0.022, 0.022, dot, 0);
        }
      }
      return t.build(1);
    }
    // The bush sits on the ground (its lumps were 6 cm up, a gap under it close up).
    if (opts?.lod === 'low') {
      s.blob(0, 0.15, 0, 0.24, 0.15, 0.22, leaf, 0, rnd, 0.1, top);
      return s.build();
    }
    // A small lobed shell (crown.ts) with smooth normals and a baked light, in place of dabs
    // over a core; it shrinks with the season (`params.thin`) and is a tangle of bare stems in winter.
    const lobes = [
      { c: [0, 0.16, 0] as V3, r: [0.2, 0.15, 0.19] as V3 },
      { c: [0.14, 0.095, 0.06] as V3, r: [0.14, 0.1, 0.14] as V3 },
      { c: [-0.13, 0.095, -0.05] as V3, r: [0.13, 0.1, 0.13] as V3 },
    ];
    const flowering = rnd() < 0.6;
    const dot = rnd() < 0.5 ? 0xf1e6f0 : 0xd8556b;
    const thin = thinOf(opts);
    const crnd = seeded((opts?.seed ?? 3) * 7 + 1);
    if (thin <= 0) {
      // Bare (winter): a spray of stems with a fork each.
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + crnd() * 0.5;
        const len = 0.2 + crnd() * 0.1;
        const tip: V3 = [Math.cos(a) * len * 0.8, 0.04 + len, Math.sin(a) * len * 0.8];
        limb(s, [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], tip, 0.012, 0.006, palette.bark, 3);
        const b = a + (crnd() - 0.5) * 1.2;
        limb(
          s,
          tip,
          [tip[0] + Math.cos(b) * 0.07, tip[1] + 0.07, tip[2] + Math.sin(b) * 0.07],
          0.006,
          0.003,
          palette.bark,
          3,
        );
      }
      return s.build();
    }
    const shrink = 0.7 + 0.3 * thin;
    const pts = softCrownInto(s, {
      lobes: lobes.map((l) => ({
        c: [l.c[0], l.c[1] * shrink, l.c[2]] as V3,
        r: [l.r[0] * shrink, l.r[1] * shrink, l.r[2] * shrink] as V3,
      })),
      heart: [0, 0.14, 0],
      radii: [0.22, 0.17, 0.21],
      deep: mixHex(leaf, 0x2f5f50, 0.38),
      base: leaf,
      top,
      seed: (opts?.seed ?? 3) * 3 + 5,
      k: 0.75,
    });
    if (flowering && thin > 0.6) {
      // Some bushes flower: a few berries or blossoms dotted on the outside.
      for (let i = 0; i < 5; i++) {
        const p = pts[Math.floor(rnd() * pts.length)];
        if (p) s.blob(p[0] * 1.04, p[1] * 1.04, p[2] * 1.04, 0.025, 0.025, 0.025, dot, 0);
      }
    }
    return s.build();
  },
};

/**
 * A short, neat tuft for lawns near homes: a few straight blades, deeper at the foot and lighter at
 * the tip. Tagged with the grass surface, so the foliage shader sways it by its own height and
 * gives it the season's tint (and a little snow on its tips).
 */
export const grassTuft: Kit = {
  id: 'grass-tuft',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 5);
    const s = new ShapeBuilder();
    s.surface(SURFACE.grass);
    const n = opts?.lod === 'low' ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.8;
      const r = rnd() * 0.04;
      const foot = vary(mixHex(GRASS_FOOT, GRASS_BLADE, rnd() * 0.5), rnd, 1.2);
      const tip = vary(mixHex(GRASS_BLADE, GRASS_TIP, 0.35 + rnd() * 0.65), rnd, 1.5);
      const h = 0.08 + rnd() * 0.07;
      s.grassBlade(Math.cos(a) * r, Math.sin(a) * r, h, 0.03, 0.03 + rnd() * 0.04, a, foot, tip, 1);
    }
    return s.build(false);
  },
};

/**
 * A fluffy meadow tuft, 0.16 to 0.32 tall: 10 to 14 curved blades (2 or 3 segments, bowing
 * outward), deep green at the foot and warm and light at the tips, and in most tufts a few
 * seed-head stalks (a thin stem with a small drooping oat head) standing a little above. Far: five
 * single-segment blades and no stalks.
 */
export const meadowTuft: Kit = {
  id: 'meadow-tuft',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 7);
    const s = new ShapeBuilder();
    s.surface(SURFACE.grass);
    const low = opts?.lod === 'low';
    const n = low ? 5 : 10 + Math.floor(rnd() * 5);
    const warm = rnd();
    const stalks = rnd() < 0.25 ? 0 : 1 + Math.floor(rnd() * 3);
    const blade = (i: number, count: number, segments: number): void => {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.9;
      const r = 0.02 + rnd() * 0.06;
      const tall = 0.16 + rnd() * 0.16;
      const foot = vary(mixHex(MEADOW_FOOT, GRASS_FOOT, rnd()), rnd, 1.2);
      const tip = vary(mixHex(GRASS_TIP, MEADOW_TIP, 0.3 + rnd() * 0.5 + warm * 0.2), rnd, 1.6);
      const wide = 0.05 + rnd() * 0.02;
      const bend = 0.05 + rnd() * 0.16;
      s.grassBlade(Math.cos(a) * r, Math.sin(a) * r, tall, wide, bend, a, foot, tip, segments);
    };
    if (low) {
      for (let i = 0; i < n; i++) blade(i, n, 1);
      return s.build(false);
    }
    for (let i = 0; i < n; i++) blade(i, n, i % 3 === 0 ? 3 : 2);
    for (let k = 0; k < stalks; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.01 + rnd() * 0.04;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.27 + rnd() * 0.08;
      const lean = 0.02 + rnd() * 0.03;
      const head = vary(SEED_HEAD, rnd, 1.5);
      s.grassBlade(x, z, h, 0.011, lean, a, GRASS_FOOT, SEED_STEM, 1);
      // The seed head droops from the stem's top: a short, fat blade on the way it leans.
      const hx = x + Math.cos(a) * lean;
      const hz = z + Math.sin(a) * lean;
      const dir = a + (rnd() - 0.5) * 0.8;
      s.grassBlade(hx, hz, 0.055, 0.026, 0.03, dir, mixHex(head, SEED_STEM, 0.4), head, 2, h - 0.01);
    }
    return s.build(false);
  },
};

export const wildflowers: Kit = {
  id: 'wildflowers',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 9);
    const s = new ShapeBuilder();
    const colors = [0xf2a1b4, 0xf3d35b, 0xa996e6, 0xf7f4ec, 0xe9707a];
    // `params.hue` (0 to 4) fixes the head color (the draw is made either way, so the rest holds).
    const picked = colors[Math.floor(rnd() * colors.length)]!;
    const hue = opts?.params?.hue;
    const head = typeof hue === 'number' ? colors[Math.min(4, Math.max(0, Math.floor(hue)))]! : picked;
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.02 + rnd() * 0.05;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.07 + rnd() * 0.06;
      const lean = 0.01 + rnd() * 0.015;
      s.surface(SURFACE.grass);
      s.grassBlade(x, z, h, 0.014, lean, a, GRASS_FOOT, GRASS_BLADE, 1);
      const c = rnd() < 0.8 ? head : colors[Math.floor(rnd() * colors.length)]!;
      s.surface(SURFACE.plain);
      s.blob(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean, 0.022, 0.014, 0.022, c, 0);
    }
    return s.build(false);
  },
};

/**
 * Reeds: P8F, a clump of tall, narrow blades standing almost upright, a cattail above about half
 * of them (they read as reeds in a bed, where the V2B tussock of leafy dabs read as a fern). They follow
 * the season (`params.thin`): green through the summer, turning to straw through the autumn, and in
 * winter they stand brown and dry, cattails and all.
 */
export const reeds: Kit = {
  id: 'reeds',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 4);
    const s = new ShapeBuilder();
    const dry = 1 - thinOf(opts);
    s.surface(SURFACE.grass);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.7;
      const r = 0.01 + rnd() * 0.05;
      const green = vary(REED, rnd, 1.5);
      const c = mixHex(green, vary(STRAW, rnd, 1.2), dry);
      const h = 0.3 + rnd() * 0.16;
      s.grassBlade(
        Math.cos(a) * r,
        Math.sin(a) * r,
        h * (1 - dry * 0.15),
        0.038,
        0.02 + rnd() * 0.06 + dry * 0.05,
        a,
        mixHex(c, GRASS_FOOT, 0.35 * (1 - dry)),
        mixHex(c, 0xd8c98a, 0.25),
        i < 3 ? 2 : 1,
      );
    }
    s.surface(SURFACE.plain);
    // A cattail standing above the blades in every other variant (a bed of them is not all heads).
    const heads = (opts?.seed ?? 4) % 2 === 0 ? 1 : 0;
    for (let i = 0; i < heads; i++) {
      const x = (rnd() - 0.5) * 0.08;
      const z = (rnd() - 0.5) * 0.08;
      const h = 0.33 + rnd() * 0.09;
      s.cylinder(x, z, 0.004, 0.004, 0, h, mixHex(REED, STRAW, dry), 3);
      s.cylinder(x, z, 0.014, 0.012, h, h + 0.06, CATTAIL, 4);
    }
    return s.build(false);
  },
};

/**
 * Soft rush, a dense upright tuft of thin dark green stems, a few brown flower tufts on their
 * sides, at the foot of a reed bed and in damp grass. Dulls through the autumn; brown in winter.
 */
export const rushes: Kit = {
  id: 'rushes',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 21);
    const s = new ShapeBuilder();
    const dry = 1 - thinOf(opts);
    s.surface(SURFACE.grass);
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 0.035;
      const c = mixHex(vary(RUSH, rnd, 1.2), STRAW, dry * 0.8);
      s.grassBlade(
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.17 + rnd() * 0.12,
        0.016,
        0.015 + rnd() * 0.05,
        a,
        mixHex(c, GRASS_FOOT, 0.3),
        mixHex(c, 0x8a8f52, 0.3),
        1,
      );
    }
    s.surface(SURFACE.plain);
    for (let i = 0; i < 3; i++) {
      const a = rnd() * Math.PI * 2;
      s.blob(Math.cos(a) * 0.02, 0.12 + rnd() * 0.06, Math.sin(a) * 0.02, 0.012, 0.016, 0.012, CATTAIL, 0);
    }
    return s.build(false);
  },
};

/**
 * A sedge tuft, low arching blades of a yellower green than the grass, for the bare bank
 * between the beds. Goes tawny in the autumn and straw in winter.
 */
export const sedge: Kit = {
  id: 'sedge',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 23);
    const s = new ShapeBuilder();
    const dry = 1 - thinOf(opts);
    s.surface(SURFACE.grass);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      const c = mixHex(vary(SEDGE, rnd, 1.4), mixHex(STRAW, 0xc08a4a, 0.3), dry * 0.85);
      s.grassBlade(
        Math.cos(a) * 0.015,
        Math.sin(a) * 0.015,
        0.08 + rnd() * 0.08,
        0.028,
        0.07 + rnd() * 0.07,
        a,
        mixHex(c, GRASS_FOOT, 0.4),
        mixHex(c, 0xe0d690, 0.25),
        2,
      );
    }
    return s.build(false);
  },
};

/**
 * Yellow flag iris, the marsh flower: a fan of sword leaves and, through spring and summer
 * (`params.thin` above a half), two or three yellow flowers on stems above them; seed pods as the
 * season turns, and only a few brown leaves in winter. A spot of color in a reed bed.
 */
export const marshFlower: Kit = {
  id: 'marsh-flower',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 25);
    const s = new ShapeBuilder();
    const thin = thinOf(opts);
    const dry = 1 - thin;
    s.surface(SURFACE.grass);
    const leaves = thin <= 0 ? 3 : 6;
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2 + rnd() * 0.5;
      const c = mixHex(vary(IRIS_LEAF, rnd, 1.2), STRAW, dry * 0.9);
      s.grassBlade(
        Math.cos(a) * 0.012,
        Math.sin(a) * 0.012,
        (0.2 + rnd() * 0.1) * (thin <= 0 ? 0.55 : 1),
        0.036,
        0.025 + rnd() * 0.04 + dry * 0.08,
        a,
        mixHex(c, GRASS_FOOT, 0.3),
        c,
        2,
      );
    }
    if (thin <= 0) return s.build(false);
    s.surface(SURFACE.plain);
    const stems = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < stems; i++) {
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * 0.03;
      const z = Math.sin(a) * 0.03;
      const h = 0.26 + rnd() * 0.08;
      s.cylinder(x, z, 0.004, 0.003, 0, h, IRIS_LEAF, 3);
      if (thin >= 0.75) {
        // The flower: a bloom of petals round an eye (the flowers surface draws a small blob so).
        s.surface(SURFACE.flowers);
        s.blob(x, h + 0.01, z, 0.03, 0.022, 0.03, vary(palette.flowerB, rnd, 0.8), 0);
        s.surface(SURFACE.plain);
      } else s.blob(x, h - 0.01, z, 0.012, 0.024, 0.012, mixHex(IRIS_LEAF, 0x8a7a3a, 0.4), 0);
    }
    return s.build(false);
  },
};

export const rock: Kit = {
  id: 'rock',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 8);
    const stone = vary(mixHex(palette.rock, palette.stone, rnd()), rnd, 1.6);
    const s = new ShapeBuilder();
    const detail = opts?.lod === 'low' ? 0 : 1;
    // A squat boulder with a mossy top and, sometimes, a pebble beside it.
    // The renderer sinks rocks a little into the ground.
    const ry = 0.09 + rnd() * 0.04;
    s.blob(
      0,
      ry * 1.25,
      0,
      0.13 + rnd() * 0.05,
      ry,
      0.11 + rnd() * 0.04,
      stone,
      detail,
      rnd,
      0.22,
      mixHex(stone, MOSS, 0.55),
    );
    if (detail && rnd() < 0.6) s.blob(0.15, 0.045, 0.06, 0.05, 0.035, 0.045, vary(stone, rnd), 0, rnd, 0.2);
    return s.build();
  },
};

/**
 * A great stone left standing in a field, split and weathered, moss on its shoulders and grass at its
 * foot (`params.form`, else by seed): a hump (0), a pair leaning together (1), or one set on end long
 * before the village came (2).
 */
export const boulder: Kit = {
  id: 'boulder',
  kind: 'nature',
  build: (opts) => {
    const seed = opts?.seed ?? 8;
    const rnd = seeded(seed * 17 + 3);
    const s = new ShapeBuilder();
    const low = opts?.lod === 'low';
    const form = opts?.params?.form;
    const kind = typeof form === 'number' ? Math.floor(form) % 3 : Math.floor(rnd() * 3);
    const base = mixHex(mixHex(palette.rock, palette.stone, rnd()), 0x9c9288, 0.45);
    // One stone: a rough prism, wider at the foot, its top cut at a slant, seven sides by eye.
    const stone = (
      cx: number,
      cz: number,
      r: number,
      h: number,
      lean: number,
      turn: number,
      top: number,
    ): void => {
      const n = low ? 5 : 7;
      const hex = vary(base, rnd, 1.6);
      const rings = low ? [0, 1] : [0, 0.45, 1];
      const at = (k: number, t: number): V3 => {
        const a = turn + (k / n) * Math.PI * 2;
        const rough = 0.84 + 0.32 * hash4(k % n, Math.round(t * 10), seed, cx * 10);
        const rr = r * (1 - (1 - top) * t * t) * rough;
        const slant = t === 1 ? Math.cos(a - turn) * h * 0.16 : 0;
        return [cx + Math.cos(a) * rr * 1.15 + lean * h * t, h * t + slant, cz + Math.sin(a) * rr * 0.92];
      };
      for (let i = 0; i + 1 < rings.length; i++)
        for (let k = 0; k < n; k++) {
          const mid = turn + ((k + 0.5) / n) * Math.PI * 2;
          const shade = mixHex(hex, i === 0 ? 0x6d6a6e : 0xd9cfba, i === 0 ? 0.22 : 0.1 + 0.14 * rnd());
          const out: V3 = [Math.cos(mid), 0.25, Math.sin(mid)];
          s.quad(
            at(k, rings[i]!),
            at(k + 1, rings[i]!),
            at(k + 1, rings[i + 1]!),
            at(k, rings[i + 1]!),
            shade,
            out,
          );
        }
      // Its top, mossed over from one side.
      const crown: V3 = [cx + lean * h, h * 1.05, cz];
      for (let k = 0; k < n; k++)
        s.tri(
          at(k, 1),
          at(k + 1, 1),
          crown,
          mixHex(hex, k * 2 < n + 1 ? MOSS : 0xe2d8c4, k * 2 < n + 1 ? 0.72 : 0.22),
          [0, 1, 0],
        );
    };
    if (kind === 0) {
      stone(0, 0, 0.3, 0.3, 0.05, rnd() * 6, 0.62);
      if (!low) stone(0.33, 0.12, 0.12, 0.12, 0, rnd() * 6, 0.6);
    } else if (kind === 1) {
      stone(-0.13, 0, 0.23, 0.42, 0.2, rnd() * 6, 0.55);
      stone(0.2, 0.06, 0.2, 0.28, -0.18, rnd() * 6, 0.6);
    } else {
      stone(0, 0, 0.17, 0.62, 0.08, rnd() * 6, 0.6);
      if (!low) stone(0.24, -0.1, 0.12, 0.1, 0, rnd() * 6, 0.7);
    }
    s.surface(SURFACE.grass);
    if (!low)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rnd() * 0.6;
        const r = 0.26 + 0.1 * rnd();
        s.blade(Math.cos(a) * r, Math.sin(a) * r, 0.1 + 0.08 * rnd(), 0.035, 0.05, a, GRASS_FOOT, GRASS_TIP);
      }
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/**
 * Shingle for a river's sandy bank: a handful of small water-worn stones lying flat, in the
 * sand's own warm grays and buffs so they read as the bank's texture, not as props. Centered on the
 * origin, base at y = 0 (the nature layer sinks them a little into the sand); a far version is the
 * two biggest.
 */
export const pebbles: Kit = {
  id: 'pebbles',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 12);
    const s = new ShapeBuilder();
    const n = opts?.lod === 'low' ? 2 : 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.06 + rnd() * 0.16;
      const size = (i < 2 ? 0.05 : 0.028) * (0.75 + rnd() * 0.6);
      const stone = vary(mixHex(PEBBLE_WARM, PEBBLE_COOL, rnd()), rnd, 0.9);
      s.blob(
        Math.cos(a) * r,
        size * 0.62,
        Math.sin(a) * r,
        size * (1 + rnd() * 0.4),
        size * 0.5,
        size,
        stone,
        0,
        rnd,
        0.18,
        mixHex(stone, 0xffffff, 0.07),
      );
    }
    return s.build();
  },
};

export const fern: Kit = {
  id: 'fern',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 6);
    const s = new ShapeBuilder();
    const n = 6;
    s.surface(SURFACE.grass);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
      const c = vary(FERN, rnd, 1.6);
      // Fronds arch outwards and low.
      s.blade(0, 0, 0.09 + rnd() * 0.04, 0.05, 0.12 + rnd() * 0.05, a, c, mixHex(c, GRASS_TIP, 0.3));
    }
    return s.build(false);
  },
};

export const mushrooms: Kit = {
  id: 'mushrooms',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 12);
    const s = new ShapeBuilder();
    const red = rnd() < 0.5;
    const n = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const x = (rnd() - 0.5) * 0.12;
      const z = (rnd() - 0.5) * 0.12;
      const h = 0.035 + rnd() * 0.035;
      const r = 0.022 + rnd() * 0.018;
      s.cylinder(x, z, r * 0.4, r * 0.35, 0, h, STEM, 4);
      s.cylinder(x, z, r, 0, h - 0.008, h + r * 0.9, red ? CAP_RED : vary(CAP_BROWN, rnd), 6);
      if (red) s.blob(x + r * 0.3, h + r * 0.45, z, 0.006, 0.004, 0.006, 0xfff8ee, 0);
    }
    return s.build(false);
  },
};

export const fallenLog: Kit = {
  id: 'fallen-log',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 10);
    const s = new ShapeBuilder();
    const bark = vary(palette.bark, rnd);
    const wood = mixHex(palette.wood, 0xd9b98a, 0.4);
    const len = 0.5 + rnd() * 0.25;
    const r = 0.055 + rnd() * 0.02;
    const sides = 6;
    // A six-sided log lying along x, with pale cut ends and a little moss on top.
    const ring = (x: number, k: number): V3[] =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        return [x, r * k + Math.sin(a) * r * k, Math.cos(a) * r * k] as V3;
      });
    const a = ring(-len / 2, 1);
    const b = ring(len / 2, 0.85);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const mid = ((i + 0.5) / sides) * Math.PI * 2;
      const up = Math.sin(mid);
      s.quad(a[i]!, a[j]!, b[j]!, b[i]!, up > 0.6 ? mixHex(bark, MOSS, 0.6) : bark, [0, up, Math.cos(mid)]);
    }
    for (let i = 1; i < sides - 1; i++) {
      s.tri(a[0]!, a[i]!, a[i + 1]!, wood, [-1, 0, 0]);
      s.tri(b[0]!, b[i]!, b[i + 1]!, wood, [1, 0, 0]);
    }
    // A broken branch stub.
    s.cylinder(0.05, 0, 0.018, 0.012, r * 1.6, r * 1.6 + 0.08, bark, 3);
    return s.build();
  },
};

const PAD = 0x84b35c;
const PAD_LIGHT = 0x9fc470;

/**
 * Lily pads on still water: a few flat round leaves, each with its notch, and now and then a
 * pale flower. Lies flat at y 0 (the renderer sets it on the water line). Low: the pads alone.
 */
export const lilyPads: Kit = {
  id: 'lily-pads',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 23);
    const s = new ShapeBuilder();
    const low = opts?.lod === 'low';
    const pads = 3 + Math.floor(rnd() * 3);
    const flower = rnd() < 0.6;
    const seg = low ? 5 : 8;
    for (let i = 0; i < pads; i++) {
      const a = rnd() * Math.PI * 2;
      const d = i === 0 ? 0 : 0.05 + rnd() * 0.1;
      const cx = Math.cos(a) * d;
      const cz = Math.sin(a) * d;
      const r = 0.035 + rnd() * 0.03;
      const turn = rnd() * Math.PI * 2;
      const c = vary(mixHex(PAD, PAD_LIGHT, rnd() * 0.5), rnd, 0.8);
      const mid: V3 = [cx, 0.006, cz];
      // A fan round the middle, one wedge left out for the notch.
      for (let k = 1; k < seg; k++) {
        const a0 = turn + (k / seg) * Math.PI * 2;
        const a1 = turn + ((k + 1) / seg) * Math.PI * 2;
        s.tri(
          mid,
          [cx + Math.cos(a0) * r, 0.002, cz + Math.sin(a0) * r],
          [cx + Math.cos(a1) * r, 0.002, cz + Math.sin(a1) * r],
          c,
          [0, 1, 0],
        );
      }
    }
    if (flower && !low) {
      const a = rnd() * Math.PI * 2;
      const hex = rnd() < 0.5 ? 0xf3e9ee : 0xe9a9bf;
      // Petals: a small star of blades around a golden heart.
      for (let k = 0; k < 6; k++) s.blade(0, 0, 0.022, 0.014, 0.018, a + (k / 6) * Math.PI * 2, hex, hex);
      s.blob(0, 0.016, 0, 0.007, 0.006, 0.007, 0xe8c24a, 0);
    }
    return s.build(false);
  },
};
