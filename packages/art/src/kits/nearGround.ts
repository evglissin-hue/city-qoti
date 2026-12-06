// P6F: the small things a close look earns, scattered by the renderer's near-ground layer by habitat
// (never placed by players, never sim state): fallen leaves under the broadleaves in autumn, needles
// and a cone under the pines, a dandelion and a cushion of moss at a wall's foot, a molehill out in
// the rough grass. Centered on the origin, base at y = 0, sized beside a 0.3 tile resident, and kept
// to a handful of triangles each: they only ever stand within a few tiles of the eye.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { SURFACE } from '../surface';
import type { Kit } from './types';

const LEAF_TONES = [0xd9a441, 0xc98233, 0xb5622e, 0xd8c07a, 0x8f5d35] as const;
const NEEDLE = 0x9c6c3e;
const CONE = 0x7b563a;
const CONE_TIP = 0x9a7450;
const DANDELION_LEAF = 0x5c8a3b;
const DANDELION_HEAD = 0xf0c63c;
const DANDELION_CLOCK = 0xeeeadf;
const STALK = 0x90ad5c;
const MOSS = 0x7d8f4e;
const MOSS_LIGHT = 0x9aa85c;
const EARTH = 0x86694f;
const EARTH_LIGHT = 0xa08468;

/** A leaf lying on the ground: a lozenge about its midrib, one side lifted a little. */
function leaf(
  s: ShapeBuilder,
  x: number,
  z: number,
  len: number,
  dir: number,
  curl: number,
  hex: number,
): void {
  const dx = Math.cos(dir);
  const dz = Math.sin(dir);
  const w = len * 0.34;
  const y = 0.004;
  const tail: V3 = [x - dx * len * 0.5, y, z - dz * len * 0.5];
  const tip: V3 = [x + dx * len * 0.5, y + curl * 0.4, z + dz * len * 0.5];
  const left: V3 = [x - dz * w, y + curl, z + dx * w];
  const right: V3 = [x + dz * w, y, z - dx * w];
  const up: V3 = [0, 1, 0];
  s.tri(tail, left, tip, mixHex(hex, 0xffffff, 0.06), up);
  s.tri(tail, tip, right, hex, up);
}

/** Fallen leaves: a loose handful in the autumn's golds and russets, no two lying the same way. */
export const fallenLeaves: Kit = {
  id: 'fallen-leaves',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const s = new ShapeBuilder();
    s.surface(SURFACE.grass);
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.17;
      const hex = vary(LEAF_TONES[Math.floor(rnd() * LEAF_TONES.length)]!, rnd, 0.8);
      leaf(
        s,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.04 + rnd() * 0.022,
        rnd() * Math.PI * 2,
        0.004 + rnd() * 0.01,
        hex,
      );
    }
    return s.build(false);
  },
};

/** Under the pines: a drift of dry needles, and in most variants a cone lying on its side. */
export const pineLitter: Kit = {
  id: 'pine-litter',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 32);
    const s = new ShapeBuilder();
    const up: V3 = [0, 1, 0];
    const n = 7 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.15;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const d = rnd() * Math.PI * 2;
      const len = 0.03 + rnd() * 0.025;
      const dx = Math.cos(d) * len;
      const dz = Math.sin(d) * len;
      const hex = vary(NEEDLE, rnd, 1.2);
      // A needle pair: a sliver, a hair's width.
      s.tri([x - dx, 0.004, z - dz], [x + dx, 0.004, z + dz], [x + dz * 0.12, 0.005, z - dx * 0.12], hex, up);
    }
    if (rnd() < 0.7) {
      const x = (rnd() - 0.5) * 0.12;
      const z = (rnd() - 0.5) * 0.12;
      s.blob(x, 0.018, z, 0.027, 0.014, 0.016, CONE, 0, rnd, 0.12, CONE_TIP);
    }
    return s.build(false);
  },
};

/** A dandelion: a flat rosette of toothed leaves and a head or two on short stalks, one gone to a clock. */
export const dandelion: Kit = {
  id: 'dandelion',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 33);
    const s = new ShapeBuilder();
    s.surface(SURFACE.grass);
    const leaves = 6;
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2 + rnd() * 0.6;
      const c = vary(DANDELION_LEAF, rnd, 1.2);
      s.blade(0, 0, 0.012 + rnd() * 0.008, 0.022, 0.05 + rnd() * 0.02, a, c, mixHex(c, STALK, 0.35));
    }
    const heads = 1 + (rnd() < 0.55 ? 1 : 0);
    for (let i = 0; i < heads; i++) {
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * 0.012 * i;
      const z = Math.sin(a) * 0.012 * i;
      const h = 0.045 + rnd() * 0.025;
      const clock = i === 1 && rnd() < 0.6;
      s.cylinder(x, z, 0.0028, 0.0024, 0, h, STALK, 3);
      if (clock) s.blob(x, h + 0.008, z, 0.013, 0.013, 0.013, DANDELION_CLOCK, 0);
      else s.cylinder(x, z, 0.0135, 0.008, h - 0.002, h + 0.006, vary(DANDELION_HEAD, rnd, 0.6), 6);
    }
    return s.build(false);
  },
};

/** Moss: two or three low cushions run together, a lighter crown on the biggest. */
export const mossCushion: Kit = {
  id: 'moss-cushion',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 34);
    const s = new ShapeBuilder();
    s.surface(SURFACE.grass);
    const n = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.035 + rnd() * 0.03;
      const size = (i === 0 ? 0.05 : 0.032) * (0.8 + rnd() * 0.4);
      const c = vary(MOSS, rnd, 1.1);
      s.blob(
        Math.cos(a) * r,
        size * 0.42,
        Math.sin(a) * r,
        size,
        size * 0.34,
        size * (0.8 + rnd() * 0.3),
        c,
        0,
        rnd,
        0.14,
        mixHex(c, MOSS_LIGHT, 0.6),
      );
    }
    return s.build(false);
  },
};

/** A molehill: a fresh heap of crumbly earth and a clod or two that rolled off it. */
export const molehill: Kit = {
  id: 'molehill',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 35);
    const s = new ShapeBuilder();
    const c = vary(EARTH, rnd, 0.8);
    // A heap, not a stone: a low cone of loose earth with a crumbled crown.
    s.cylinder(0, 0, 0.09, 0.05, 0, 0.026, c, 7, rnd() * 6);
    s.cylinder(0, 0, 0.052, 0.014, 0.024, 0.052, mixHex(c, EARTH_LIGHT, 0.5), 6, rnd() * 6);
    for (let i = 0; i < 3; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.09 + rnd() * 0.04;
      s.blob(
        Math.cos(a) * r,
        0.012,
        Math.sin(a) * r,
        0.014,
        0.009,
        0.012,
        vary(EARTH, rnd, 1.4),
        0,
        rnd,
        0.2,
      );
    }
    return s.build(false);
  },
};
