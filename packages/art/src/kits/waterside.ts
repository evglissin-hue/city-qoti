// What grows and lies at the water: reeds and reedmace in their beds, flag iris, crowfoot in flower on
// the riffles, lilies in the slack, the tall bank flowers, ferns and hanging grass, water-worn stones
// with moss on their dry side, shingle, a stranded log, the turf's lip with its roots. Placed by the
// client's waterside layer from the river's shape, never by players and never sim state.
//
// Centered on the origin, the lowest point at y = 0 like every kit. The layer sinks what stands in the
// river (`PIECE_LINE`: how high each has its waterline, or the turf it hangs from). Pieces that lie along
// the current or the bank run along +x (downstream), and face the water along +z. `params.thin` follows the
// season as the forest's does (1 in leaf, 0 in winter); `params.season` (0 spring to 3 winter) says what is
// in flower. The far level keeps each piece's mass and color in a few triangles.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { SURFACE } from '../surface';
import { thinOf } from './trees';
import type { Kit, KitBuildOptions } from './types';

const STRAW = 0xc6ab6c;
const STRAW_DARK = 0x8c7148;
const REED_FOOT = 0x5d7d47;
const REED_BLADE = 0x9dba62;
const REED_TIP = 0xd2d98a;
const PLUME = 0xa98c84;
const PLUME_DRY = 0xd9c49a;
const MACE = 0x6d4630;
const MACE_LIT = 0x9a6a46;
const MACE_LEAF = 0x79a562;
const IRIS_LEAF = 0x6fa660;
const IRIS = 0xf7d23f;
const IRIS_DEEP = 0xdc9a2a;
const LUSH_FOOT = 0x4b8048;
const LUSH = 0x7fb552;
const LUSH_TIP = 0xc9dc74;
const WEED = 0x4f7d3e;
const WEED_LIT = 0x86ab4e;
const LILY_PAD = 0x6ea552;
const LILY_PAD_LIT = 0xa6cb62;
const LILY_RUST = 0xa9764a;
const LILY_WHITE = 0xfbf4ee;
const LILY_PINK = 0xf2a9bd;
const LILY_HEART = 0xf2c448;
const CREAM = 0xfaf0d2;
const CREAM_SHADE = 0xdccf9e;
const SWEET_STEM = 0x9a5a4a;
const SWEET_LEAF = 0x4f8148;
const LOOSESTRIFE = 0xb24fa6;
const WILLOWHERB = 0xe37fae;
const SPIRE_LEAF = 0x6b9a54;
const MYOSOTIS = 0x8ab8ee;
const KINGCUP = 0xf8c93a;
const KINGCUP_LEAF = 0x5e9a48;
const CRESS = 0x82bb55;
const FERN = 0x6aa552;
const FERN_DEEP = 0x3f7a4a;
const MOSS = 0x8aa24e;
const MOSS_LIT = 0xb4c363;
const STONE_WARM = 0xc2b49c;
const STONE_COOL = 0xa3a6a4;
const STONE_FOOT = 0x6f706c;
const BARK = 0x8d7258;
const BARK_PALE = 0xc9b79a;
const HEARTWOOD = 0xe0c69a;
const POST = 0x7a6352;
const IRON = 0x5a5f69;
const EARTH = 0x7a5a40;
const EARTH_DARK = 0x4e3a2c;
const ROOT = 0x9b7a58;

const TAU = Math.PI * 2;

/**
 * How high over its lowest point a piece meets what it is set by: the bank's turf for the lip, the water
 * for the piles, the ground for a log or shingle half sunk in it, a stone's own middle.
 */
export const PIECE_LINE = { lip: 0.45, piles: 0.5, log: 0.045, shingle: 0.03, stone: 0.6 } as const;

/** How dry a plant is this season (0 in full leaf, 1 in winter). */
const dryOf = (opts?: KitBuildOptions): number => 1 - thinOf(opts);

function seasonOf(opts?: KitBuildOptions): number {
  const s = opts?.params?.season;
  return typeof s === 'number' ? ((Math.floor(s) % 4) + 4) % 4 : 1;
}

/**
 * One leaf or stem from (x, y0, z), arching toward `dir` by `bend` and drawn out to a point, in one or
 * more steps, its color running from foot to tip. A single sheet: the client's waterside material draws
 * both its sides, which halves what a bank full of them costs.
 */
function slip(
  s: ShapeBuilder,
  x: number,
  z: number,
  height: number,
  width: number,
  bend: number,
  dir: number,
  foot: number,
  tip: number,
  steps = 1,
  y0 = 0,
): void {
  const dx = Math.cos(dir);
  const dz = Math.sin(dir);
  // The point and the half width a share `t` of the way up: rising steadily, bowing outward more and
  // more, sagging a little at the end.
  const at = (t: number, side: number): V3 => {
    const w = (width * Math.pow(1 - t, 0.75) * side) / 2;
    return [
      x + dx * bend * t * t - dz * w,
      y0 + (height * (t - 0.14 * t * t)) / 0.86,
      z + dz * bend * t * t + dx * w,
    ];
  };
  const face: V3 = [-dz, 0.2, dx];
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const c0 = mixHex(foot, tip, t0);
    const c1 = mixHex(foot, tip, t1);
    s.triC(at(t0, -1), at(t0, 1), at(t1, 1), c0, c0, c1, face);
    if (i < steps - 1) s.triC(at(t0, -1), at(t1, 1), at(t1, -1), c0, c1, c1, face);
  }
}

/** A slip of leaf or root through `path`, `w` wide at its start and `end` of that at its tip, its width lying along `across`. */
function ribbon(
  s: ShapeBuilder,
  path: readonly V3[],
  w: number,
  end: number,
  foot: number,
  tip: number,
  across: V3,
): void {
  const n = path.length - 1;
  for (let i = 0; i < n; i++) {
    const w0 = (w * (1 + ((end - 1) * i) / n)) / 2;
    const w1 = (w * (1 + ((end - 1) * (i + 1)) / n)) / 2;
    const p = path[i]!;
    const q = path[i + 1]!;
    const a: V3 = [p[0] - across[0] * w0, p[1] - across[1] * w0, p[2] - across[2] * w0];
    const b: V3 = [p[0] + across[0] * w0, p[1] + across[1] * w0, p[2] + across[2] * w0];
    const c: V3 = [q[0] + across[0] * w1, q[1] + across[1] * w1, q[2] + across[2] * w1];
    const d: V3 = [q[0] - across[0] * w1, q[1] - across[1] * w1, q[2] - across[2] * w1];
    const c0 = mixHex(foot, tip, i / n);
    const c1 = mixHex(foot, tip, (i + 1) / n);
    s.triC(a, b, c, c0, c0, c1);
    s.triC(a, c, d, c0, c1, c1);
  }
}

/** A round leaf lying flat with a notch in it (a lily's, a kingcup's): paler at its heart, its rim curled a hair. */
function pad(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  turn: number,
  hex: number,
  sides: number,
  notch = true,
): void {
  const heart = mixHex(hex, LILY_PAD_LIT, 0.45);
  const n = sides;
  const from = notch ? 0.28 : 0;
  for (let k = 0; k < n; k++) {
    const a0 = turn + from + ((TAU - 2 * from) * k) / n;
    const a1 = turn + from + ((TAU - 2 * from) * (k + 1)) / n;
    const rim = (a: number, i: number): V3 => {
      const rr = r * (1 + 0.05 * Math.sin(a * 3 + turn * 5));
      return [x + Math.cos(a) * rr, y + (i % 3 === 0 ? 0.004 : 0.001), z + Math.sin(a) * rr];
    };
    s.triC([x, y + 0.003, z], rim(a0, k), rim(a1, k + 1), heart, hex, mixHex(hex, LUSH_FOOT, 0.2), [0, 1, 0]);
  }
}

/** Common reed: upright stems leaning together, broad leaves arching off them, and from midsummer a soft plume. */
export const reedStand: Kit = {
  id: 'reed-stand',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 41);
    const s = new ShapeBuilder();
    const dry = dryOf(opts);
    const far = opts?.lod === 'low';
    const plumed = seasonOf(opts) > 0;
    s.surface(SURFACE.grass);
    const n = far ? 6 : 12;
    const wind = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.6;
      const r = Math.sqrt((i + 0.4) / n);
      const x = Math.cos(a) * r * 0.24;
      const z = Math.sin(a) * r * 0.13;
      // Tallest in the middle of the stand, its edge a hand lower.
      const h = (0.56 - 0.17 * r + rnd() * 0.1) * (1 - 0.1 * dry);
      const foot = vary(mixHex(REED_FOOT, STRAW_DARK, dry), rnd, 1);
      const blade = vary(mixHex(REED_BLADE, STRAW, dry), rnd, 1.4);
      const tip = mixHex(blade, mixHex(REED_TIP, STRAW, dry), 0.6);
      // Every way round, so a stand shows its leaves from any side.
      const dir = wind + i * 1.9 + (rnd() - 0.5) * 1.2;
      const lean = 0.02 + rnd() * 0.05;
      const plume = vary(mixHex(PLUME, PLUME_DRY, Math.max(dry, 0.25)), rnd, 1);
      if (far) {
        slip(s, x, z, h, 0.075, lean, dir, foot, tip, 1);
        if (plumed && i % 2 === 0)
          slip(
            s,
            x + Math.cos(dir) * lean * 0.8,
            z + Math.sin(dir) * lean * 0.8,
            0.12,
            0.05,
            0.04,
            dir,
            plume,
            PLUME_DRY,
            1,
            h - 0.06,
          );
        continue;
      }
      slip(s, x, z, h, 0.024, lean, dir, foot, blade, 2);
      const leaves = dry > 0.8 ? 1 : 2 + (i % 2);
      for (let k = 0; k < leaves; k++) {
        const t = 0.3 + 0.19 * k + rnd() * 0.08;
        const side = dir + (k % 2 ? 1.6 : -1.6) + (rnd() - 0.5) * 1.1;
        slip(
          s,
          x + Math.cos(dir) * lean * t * t,
          z + Math.sin(dir) * lean * t * t,
          0.13 + rnd() * 0.06,
          0.036,
          0.07 + rnd() * 0.07,
          side,
          mixHex(foot, blade, 0.5 + 0.2 * k),
          tip,
          2,
          h * t,
        );
      }
      if (plumed && i % 5 < 3) {
        // A loose feather of a plume, nodding downwind.
        const top: [number, number] = [x + Math.cos(dir) * lean * 0.9, z + Math.sin(dir) * lean * 0.9];
        for (let k = 0; k < 4; k++)
          slip(
            s,
            top[0],
            top[1],
            0.1 - k * 0.014 + rnd() * 0.02,
            0.02,
            0.02 + 0.022 * k,
            wind + (k % 2 ? 0.7 : -0.5) * k * 0.6,
            mixHex(plume, 0x7d6468, 0.15),
            mixHex(plume, PLUME_DRY, 0.55),
            1,
            h - 0.05 - k * 0.012,
          );
      }
    }
    return s.build(false);
  },
};

/** Reedmace: broad straps of leaf and the brown maces standing among them on their stalks. */
export const reedmace: Kit = {
  id: 'reedmace',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 42);
    const s = new ShapeBuilder();
    const dry = dryOf(opts);
    const far = opts?.lod === 'low';
    const headed = seasonOf(opts) > 0;
    s.surface(SURFACE.grass);
    const n = far ? 6 : 13;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.8;
      const r = 0.15 * Math.sqrt((i + 0.3) / n);
      const h = (0.36 + rnd() * 0.18) * (1 - 0.16 * dry);
      const c = vary(mixHex(MACE_LEAF, STRAW, dry), rnd, 1.4);
      slip(
        s,
        Math.cos(a) * r,
        Math.sin(a) * r * 0.8,
        h,
        far ? 0.06 : 0.036,
        0.02 + rnd() * 0.08 + dry * 0.07,
        a + (rnd() - 0.5),
        mixHex(c, mixHex(REED_FOOT, STRAW_DARK, dry), 0.55),
        mixHex(c, mixHex(REED_TIP, STRAW, dry), 0.45),
        far ? 1 : 2,
      );
    }
    const maces = far ? 3 : 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < maces && headed; i++) {
      const a = i * 2.4 + rnd();
      const r = 0.03 + 0.1 * Math.sqrt(i / maces);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.36 + rnd() * 0.13;
      const lean = (rnd() - 0.5) * 0.05;
      s.surface(SURFACE.grass);
      if (!far)
        slip(
          s,
          x,
          z,
          h + 0.03,
          0.012,
          Math.abs(lean),
          lean < 0 ? Math.PI : 0,
          mixHex(REED_FOOT, STRAW_DARK, dry),
          mixHex(REED_BLADE, STRAW, dry),
          1,
        );
      s.surface(SURFACE.plain);
      const [hx, hz] = [x + lean, z];
      const mace = vary(mixHex(MACE, 0xb39a78, dry * 0.35), rnd, 1);
      s.cylinder(
        hx,
        hz,
        far ? 0.018 : 0.0135,
        far ? 0.016 : 0.012,
        h - 0.01,
        h + 0.078,
        mixHex(mace, MACE_LIT, 0.25),
        far ? 3 : 4,
        rnd() * 3,
      );
      if (!far) slip(s, hx, hz, 0.05, 0.008, 0.004, a, STRAW, STRAW, 1, h + 0.074);
    }
    return s.build(false);
  },
};

/** Yellow flag: fans of sword leaves, in late spring and summer the flowers, then pods. */
export const flagIris: Kit = {
  id: 'flag-iris',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 43);
    const s = new ShapeBuilder();
    const dry = dryOf(opts);
    const far = opts?.lod === 'low';
    const season = seasonOf(opts);
    s.surface(SURFACE.grass);
    const fans = far ? 1 : 3;
    for (let f = 0; f < fans; f++) {
      const fa = rnd() * TAU;
      const fx = f === 0 ? 0 : Math.cos(fa) * 0.09;
      const fz = f === 0 ? 0 : Math.sin(fa) * 0.07;
      const turn = rnd() * TAU;
      const n = far ? 5 : 4;
      for (let i = 0; i < n; i++) {
        const c = vary(mixHex(IRIS_LEAF, STRAW, dry * 0.9), rnd, 1.2);
        const k = i - (n - 1) / 2;
        slip(
          s,
          fx + Math.cos(turn) * k * 0.012,
          fz + Math.sin(turn) * k * 0.012,
          (0.31 - Math.abs(k) * 0.05 + rnd() * 0.05) * (1 - 0.45 * dry),
          far ? 0.05 : 0.036,
          0.02 + Math.abs(k) * 0.035 + dry * 0.1,
          turn + (k < 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.4,
          mixHex(c, LUSH_FOOT, 0.4 * (1 - dry)),
          mixHex(c, mixHex(LUSH_TIP, STRAW, dry), 0.35),
          far ? 1 : 2,
        );
      }
    }
    if (dry > 0.9) return s.build(false);
    const flowers = far ? 3 : 4;
    for (let i = 0; i < flowers; i++) {
      const a = rnd() * TAU;
      const r = 0.03 + rnd() * 0.08;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.27 + rnd() * 0.08;
      if (season > 1) {
        // Pods where the flowers were.
        s.surface(SURFACE.plain);
        s.blob(x, h - 0.03, z, 0.014, 0.03, 0.014, mixHex(IRIS_LEAF, STRAW_DARK, 0.4 + dry * 0.5), 0);
        continue;
      }
      const hex = vary(IRIS, rnd, 0.6);
      if (far) {
        s.surface(SURFACE.plain);
        s.blob(x, h, z, 0.04, 0.028, 0.04, hex, 0);
        continue;
      }
      s.surface(SURFACE.grass);
      slip(s, x, z, h, 0.01, 0.004, a, IRIS_LEAF, IRIS_LEAF, 1);
      s.surface(SURFACE.flowers);
      const t = rnd() * TAU;
      for (let k = 0; k < 3; k++) {
        const b = t + (k * TAU) / 3;
        const [c0, s0] = [Math.cos(b), Math.sin(b)];
        // A fall: a broad petal out and down, darker at its throat.
        const out = (d: number, y: number, w: number, side: number): V3 => [
          x + c0 * d - s0 * w * side,
          h + y,
          z + s0 * d + c0 * w * side,
        ];
        s.triC(
          [x, h + 0.008, z],
          out(0.036, 0.012, 0.02, -1),
          out(0.036, 0.012, 0.02, 1),
          IRIS_DEEP,
          hex,
          hex,
          [0, 1, 0],
        );
        s.triC(
          out(0.036, 0.012, 0.02, -1),
          out(0.056, -0.022, 0.003, 1),
          out(0.036, 0.012, 0.02, 1),
          hex,
          hex,
          hex,
          [c0, 0.6, s0],
        );
        // A standard between the falls.
        const u = b + TAU / 6;
        const top: V3 = [x + Math.cos(u) * 0.014, h + 0.045, z + Math.sin(u) * 0.014];
        const wx = -Math.sin(u) * 0.01;
        const wz = Math.cos(u) * 0.01;
        s.triC([x - wx, h, z - wz], [x + wx, h, z + wz], top, hex, hex, mixHex(hex, 0xffffff, 0.3), [
          Math.cos(u),
          0.3,
          Math.sin(u),
        ]);
        s.triC([x + wx, h, z + wz], [x - wx, h, z - wz], top, hex, hex, hex, [
          -Math.cos(u),
          0.3,
          -Math.sin(u),
        ]);
      }
    }
    return s.build(false);
  },
};

/**
 * Water crowfoot: a mat of combed green strands lying on the current, starred over with small white
 * flowers through late spring and summer. Floats: y 0 is the water, +x downstream.
 */
export const waterCrowfoot: Kit = {
  id: 'water-crowfoot',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 44);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const season = seasonOf(opts);
    s.surface(SURFACE.water);
    const n = dry > 0.8 ? 4 : far ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const z0 = (rnd() - 0.5) * 0.12;
      const z1 = z0 * 1.7 + (rnd() - 0.5) * 0.26;
      const x0 = -0.38 + rnd() * 0.24;
      const len = 0.44 + rnd() * 0.34;
      const c = vary(mixHex(WEED, WEED_LIT, rnd() * 0.8), rnd, 1);
      const bow = (rnd() - 0.5) * 0.1;
      // One long tress of it: drawn out from its root, fullest past the middle, trailing off to nothing.
      const steps = far ? 2 : 3;
      const wide = far ? 0.075 : 0.05 + rnd() * 0.016;
      const at = (t: number, side: number): V3 => {
        const w = wide * (t === 0 ? 0.25 : t === 1 ? 0 : 1 - 0.25 * t) * 0.5 * side;
        const z = z0 + (z1 - z0) * t + bow * Math.sin(t * 4.4);
        return [x0 + len * t, 0.0035 + 0.001 * i * 0.3, z + w];
      };
      const up: V3 = [0, 1, 0];
      const deep = mixHex(c, LUSH_FOOT, 0.35);
      for (let k = 0; k < steps; k++) {
        const [t0, t1] = [k / steps, (k + 1) / steps];
        s.triC(at(t0, -1), at(t0, 1), at(t1, 1), deep, c, c, up);
        if (k < steps - 1) s.triC(at(t0, -1), at(t1, 1), at(t1, -1), deep, c, deep, up);
      }
    }
    if (season < 2 && dry < 0.6) {
      const flowers = far ? 7 : 14;
      s.surface(SURFACE.flowers);
      for (let i = 0; i < flowers; i++) {
        const x = -0.22 + rnd() * 0.56;
        const z = (rnd() + rnd() - 1) * (0.1 + 0.1 * (x + 0.3));
        if (far) {
          const r = 0.03;
          s.quad(
            [x - r, 0.012, z],
            [x, 0.012, z - r],
            [x + r, 0.012, z],
            [x, 0.012, z + r],
            LILY_WHITE,
            [0, 1, 0],
          );
        } else s.bloom(x, 0.014 + rnd() * 0.012, z, 0.019 + rnd() * 0.006, 0.008, LILY_WHITE);
      }
    }
    return s.build(false);
  },
};

/** Water lilies: pads crowding and overlapping, a flower or two open on them in summer. Floats at y 0. */
export const lilyRaft: Kit = {
  id: 'lily-raft',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 45);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const season = seasonOf(opts);
    s.surface(SURFACE.water);
    const n = Math.round((far ? 6 : 9) * (1 - dry * 0.6));
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.7;
      const d = i === 0 ? 0 : 0.07 + 0.045 * Math.sqrt(i) * (0.9 + rnd() * 0.4);
      const c = vary(
        mixHex(mixHex(LILY_PAD, LILY_PAD_LIT, rnd() * 0.5), LILY_RUST, dry * 0.7 + (rnd() < 0.12 ? 0.5 : 0)),
        rnd,
        0.9,
      );
      pad(
        s,
        Math.cos(a) * d * 1.25,
        0.002 + (i % 3) * 0.0016,
        Math.sin(a) * d,
        0.052 + rnd() * 0.034,
        rnd() * TAU,
        c,
        far ? 5 : 9,
      );
    }
    if (season === 1 || (season === 0 && rnd() < 0.3)) {
      const flowers = 1 + Math.floor(rnd() * 2);
      const pink = rnd() < 0.4;
      s.surface(SURFACE.flowers);
      for (let i = 0; i < flowers; i++) {
        const a = rnd() * TAU;
        const d = 0.05 + rnd() * 0.08;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        const hex = pink ? LILY_PINK : LILY_WHITE;
        if (far) {
          s.blob(x, 0.02, z, 0.036, 0.02, 0.036, hex, 0, () => 0.5, 0.01);
          continue;
        }
        for (let ring = 0; ring < 2; ring++) {
          const m = ring === 0 ? 8 : 6;
          const reach = ring === 0 ? 0.046 : 0.03;
          const lift = ring === 0 ? 0.016 : 0.032;
          for (let k = 0; k < m; k++) {
            const b = a + ((k + ring * 0.5) / m) * TAU;
            const [c0, s0] = [Math.cos(b), Math.sin(b)];
            const w = ring === 0 ? 0.013 : 0.01;
            const tip: V3 = [x + c0 * reach, 0.006 + lift, z + s0 * reach];
            const l: V3 = [x + c0 * reach * 0.5 - s0 * w, 0.008 + lift * 0.4, z + s0 * reach * 0.5 + c0 * w];
            const r: V3 = [x + c0 * reach * 0.5 + s0 * w, 0.008 + lift * 0.4, z + s0 * reach * 0.5 - c0 * w];
            const root: V3 = [x + c0 * 0.006, 0.006, z + s0 * 0.006];
            const deep = mixHex(hex, pink ? 0xd6688a : 0xd9cfe0, 0.3);
            s.triC(root, l, tip, deep, hex, hex, [c0 * 0.4, 1, s0 * 0.4]);
            s.triC(root, tip, r, deep, hex, mixHex(hex, deep, 0.4), [c0 * 0.4, 1, s0 * 0.4]);
          }
        }
        s.blob(x, 0.02, z, 0.01, 0.01, 0.01, LILY_HEART, 0, () => 0.5, 0.01);
      }
    }
    return s.build(false);
  },
};

/**
 * A stand of flower spires out of leafy stems: purple loosestrife, close and upright, or rosebay
 * willowherb (`params.kind` 1), taller, looser and pink. In flower in summer, seeding in autumn.
 */
export const bankSpires: Kit = {
  id: 'bank-spires',
  kind: 'nature',
  build: (opts) => {
    const rosebay = opts?.params?.kind === 1;
    const rnd = seeded((opts?.seed ?? 46) + (rosebay ? 500 : 0));
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const season = seasonOf(opts);
    const inFlower = season === 1 && dry < 0.5;
    const bloom = rosebay ? WILLOWHERB : LOOSESTRIFE;
    const deep = rosebay ? 0xb4457f : 0x7c2f7e;
    const leaf = mixHex(SPIRE_LEAF, rosebay ? 0xa5b06a : 0x8a5a58, 0.14);
    const seedy = rosebay ? 0xe9dccb : 0x7d4f45;
    // Three to six stems, no two of a height: one leads, the last are only coming up.
    const stems = 3 + Math.floor(rnd() * 3.99);
    const n = far ? Math.min(4, stems) : stems;
    const spread = 0.09 + 0.02 * stems;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.8;
      const r = 0.02 + spread * Math.sqrt(i / n);
      const x = Math.cos(a) * r * 1.3;
      const z = Math.sin(a) * r;
      const h = (rosebay ? 0.47 : 0.41) * (i === 0 ? 1.05 : 0.5 + rnd() * 0.5) * (season === 0 ? 0.6 : 1);
      const lean = 0.015 + rnd() * 0.03;
      const dir = a + (rnd() - 0.5);
      const at = (t: number): V3 => [
        x + Math.cos(dir) * lean * t * t,
        h * t,
        z + Math.sin(dir) * lean * t * t,
      ];
      const green = vary(mixHex(leaf, STRAW, dry), rnd, 1.3);
      s.surface(SURFACE.grass);
      if (far) slip(s, x, z, h * 0.8, 0.11, lean, dir, mixHex(green, LUSH_FOOT, 0.3), green, 1);
      else {
        slip(s, x, z, h, 0.012, lean, dir, mixHex(green, SWEET_STEM, 0.4), green, 1);
        // Leaves in pairs up the stem, each pair a quarter turn on from the last, smaller as they climb.
        const pairs = dry > 0.8 ? 1 : 2;
        for (let k = 0; k < pairs; k++) {
          const p = at(0.1 + k * 0.17);
          const b = k * 1.57 + i;
          for (const o of [0, Math.PI])
            slip(
              s,
              p[0],
              p[2],
              0.05 - k * 0.006,
              0.034 - k * 0.004,
              0.075 - k * 0.008,
              b + o,
              mixHex(green, LUSH_FOOT, 0.25),
              mixHex(green, LUSH_TIP, 0.3),
              1,
              p[1],
            );
        }
      }
      if (season === 0) continue;
      // The spike: rings of flower that swell and close, each turned half a step from the one below, dark
      // in the hollows and pale on the shoulders. Willowherb is broad below and draws out to its buds.
      const from = rosebay ? 0.46 : 0.42;
      const c = inFlower ? vary(bloom, rnd, 1.1) : mixHex(seedy, STRAW_DARK, dry * 0.5);
      const dark = inFlower ? mixHex(c, deep, 0.75) : mixHex(c, EARTH, 0.3);
      const pale = mixHex(c, 0xffffff, inFlower ? 0.26 : 0.12);
      s.surface(SURFACE.flowers);
      const rings: readonly [number, number][] = far
        ? [
            [0, 0.2],
            [0.3, 1],
            [1, 0],
          ]
        : rosebay
          ? [
              [0, 0.4],
              [0.14, 1],
              [0.42, 0.74],
              [0.7, 0.32],
              [1, 0],
            ]
          : [
              [0, 0.45],
              [0.16, 0.95],
              [0.5, 0.86],
              [0.8, 0.52],
              [1, 0],
            ];
      const girth =
        (rosebay ? 0.036 : 0.025) * (far ? 1.25 : 1) * (0.85 + rnd() * 0.3) * (inFlower ? 1 : 0.6);
      const sides = 3;
      const ring = (k: number, j: number): V3 => {
        const [t, w] = rings[k]!;
        const p = at(from + (1 - from) * t);
        const b = ((j + (k % 2) * 0.5) / sides) * TAU + i;
        const out = girth * w * (1 + 0.25 * Math.sin(b * 3 + k * 2.1));
        return [p[0] + Math.cos(b) * out, p[1], p[2] + Math.sin(b) * out];
      };
      for (let k = 0; k + 1 < rings.length; k++)
        for (let j = 0; j < sides; j++) {
          const p0 = ring(k, j);
          const p1 = ring(k, j + 1);
          const shift = k % 2;
          const q0 = ring(k + 1, j + shift);
          const o = (v: V3): V3 => {
            const m = at(from + (1 - from) * rings[k]![0]);
            return [v[0] - m[0], 0.02, v[2] - m[2]];
          };
          s.triNv(p0, p1, q0, o(p0), o(p1), o(q0), dark, c, pale);
          if (rings[k + 1]![1] > 0) {
            const q1 = ring(k + 1, j + shift + (shift ? 1 : -1));
            const [l, m] = shift ? [p1, q1] : [q1, p0];
            if (shift) s.triNv(l, m, q0, o(l), o(m), o(q0), c, pale, dark);
            else s.triNv(l, m, q0, o(l), o(m), o(q0), pale, c, dark);
          }
        }
    }
    return s.build(false);
  },
};

/** Meadowsweet: dark leaves on red stems under a froth of cream. */
export const meadowsweet: Kit = {
  id: 'meadowsweet',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 47);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const season = seasonOf(opts);
    const leaf = mixHex(SWEET_LEAF, STRAW_DARK, dry * 0.8);
    s.surface(SURFACE.grass);
    const leaves = far ? 5 : 11;
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + rnd() * 0.5;
      const c = vary(leaf, rnd, 1.4);
      const r = 0.09 * Math.sqrt(i / leaves);
      slip(
        s,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.13 + rnd() * 0.08,
        far ? 0.1 : 0.06,
        0.08 + rnd() * 0.06,
        a,
        mixHex(c, 0x2c5f3a, 0.35),
        mixHex(c, LUSH, 0.45),
        far ? 1 : 2,
      );
    }
    if (season === 0) return s.build(false);
    const heads = far ? 4 : 6;
    for (let i = 0; i < heads; i++) {
      const a = i * 2.4 + rnd() * 0.6;
      const r = 0.02 + 0.13 * Math.sqrt(i / heads);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.27 + rnd() * 0.1 - r * 0.25;
      const c = season === 1 ? vary(CREAM, rnd, 0.6) : mixHex(0xb98f62, STRAW_DARK, dry * 0.6);
      const shade = mixHex(c, season === 1 ? CREAM_SHADE : EARTH, 0.55);
      if (!far) {
        s.surface(SURFACE.grass);
        slip(s, x * 0.5, z * 0.5, h, 0.012, r * 0.5, a, SWEET_STEM, mixHex(SWEET_STEM, leaf, 0.4), 1);
      }
      // A head of froth: loose dabs of cream piled on a small dome, its edge ragged and its foot in shade.
      s.surface(SURFACE.flowers);
      const dabs = far ? 2 : 9;
      const turn = rnd() * TAU;
      for (let k = 0; k < dabs; k++) {
        const b = turn + k * 2.4;
        const d = (far ? 0.02 : 0.044) * Math.sqrt((k + 0.2) / dabs) * (0.9 + rnd() * 0.4);
        const w = (far ? 0.046 : 0.0165) * (0.8 + rnd() * 0.5);
        const y = h + 0.03 * (1 - (d * d) / 0.0024) + (rnd() - 0.5) * 0.012;
        const t = rnd() * TAU;
        const p = (q: number, m: number): V3 => {
          const e = t + (q * TAU) / 4;
          const px = x + Math.cos(b) * d + Math.cos(e) * w * m;
          const pz = z + Math.sin(b) * d + Math.sin(e) * w * m;
          // Each dab leans outward from its head's crown.
          return [px, y - ((px - x) * Math.cos(b) + (pz - z) * Math.sin(b)) * 0.5, pz];
        };
        const o: V3 = [Math.cos(b) * 0.5, 1, Math.sin(b) * 0.5];
        const low = d > 0.03 ? shade : c;
        s.triN(p(0, 1), p(1, 0.8), p(2, 1.1), o, low, c, mixHex(c, 0xffffff, 0.3));
        s.triN(p(0, 1), p(2, 1.1), p(3, 0.7), o, low, mixHex(c, 0xffffff, 0.3), c);
      }
    }
    return s.build(false);
  },
};

/** Forget-me-not: a low wash of small sky blue flowers at the water's edge, or kingcups in spring (`params.kind` 1). */
export const edgeFlowers: Kit = {
  id: 'edge-flowers',
  kind: 'nature',
  build: (opts) => {
    const gold = opts?.params?.kind === 1;
    const rnd = seeded((opts?.seed ?? 48) + (gold ? 300 : 0));
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const season = seasonOf(opts);
    const open = (gold ? season === 0 : season <= 1) && dry < 0.5;
    s.surface(SURFACE.grass);
    const n = far ? 6 : gold ? 9 : 17;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.5;
      const r = 0.15 * Math.sqrt((i + 0.3) / n);
      const x = Math.cos(a) * r * 1.35;
      const z = Math.sin(a) * r;
      const c = vary(
        mixHex(gold ? KINGCUP_LEAF : mixHex(LUSH, LUSH_FOOT, 0.3), STRAW_DARK, dry * 0.8),
        rnd,
        1.3,
      );
      if (gold && !far) pad(s, x, 0.03 + rnd() * 0.035, z, 0.036 + rnd() * 0.012, rnd() * TAU, c, 6);
      else
        slip(
          s,
          x,
          z,
          0.055 + rnd() * 0.035,
          far ? 0.07 : 0.03,
          0.04 + rnd() * 0.04,
          a + rnd(),
          mixHex(c, LUSH_FOOT, 0.4),
          mixHex(c, LUSH_TIP, 0.4),
          1,
        );
    }
    if (!open) return s.build(false);
    s.surface(SURFACE.flowers);
    const flowers = far ? 7 : gold ? 8 : 8;
    for (let i = 0; i < flowers; i++) {
      const a = i * 2.4 + rnd() * 0.7;
      const r = 0.14 * Math.sqrt((i + 0.3) / flowers);
      const x = Math.cos(a) * r * 1.35;
      const z = Math.sin(a) * r;
      const y = (gold ? 0.078 : 0.075) + rnd() * 0.025;
      if (gold && !far) {
        s.bloom(x, y, z, 0.022, 0.012, KINGCUP);
        continue;
      }
      const c = gold ? KINGCUP : vary(MYOSOTIS, rnd, 1);
      // A small spray of them on one stalk, blue with a pale eye.
      const spray = far ? 1 : 5;
      for (let k = 0; k < spray; k++) {
        const b = a + k * 2.1;
        const d = k === 0 ? 0 : 0.017 + rnd() * 0.008;
        const w = far ? 0.03 : 0.0105;
        const [fx, fz, fy] = [x + Math.cos(b) * d, z + Math.sin(b) * d, y + (rnd() - 0.5) * 0.014];
        const t = rnd() * 1.5;
        const at = (q: number): V3 => [
          fx + Math.cos(t + q * 1.571) * w,
          fy,
          fz + Math.sin(t + q * 1.571) * w,
        ];
        s.triN(at(0), at(1), at(2), [0, 1, 0], c, mixHex(c, 0xffffff, 0.4), c);
        s.triN(at(0), at(2), at(3), [0, 1, 0], c, c, mixHex(c, 0xffffff, 0.15));
      }
    }
    return s.build(false);
  },
};

/**
 * The bank's own grass, grown long where no scythe goes: a thick tuft that arches out over the edge and
 * hangs toward the water (+z), with a seed head here and there.
 */
export const bankGrass: Kit = {
  id: 'bank-grass',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 49);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    s.surface(SURFACE.grass);
    const n = far ? 8 : 34;
    for (let i = 0; i < n; i++) {
      const x = ((i + rnd()) / n - 0.5) * 0.44;
      const z = (rnd() - 0.6) * 0.16;
      // Most lean out to the water, a few every way.
      const dir = Math.PI / 2 + (rnd() + rnd() - 1) * 1.5 - x * 1.6;
      const c = vary(mixHex(mixHex(LUSH, LUSH_FOOT, rnd() * 0.5), STRAW, dry * 0.85), rnd, 1.2);
      const h = 0.1 + rnd() * 0.13;
      slip(
        s,
        x,
        z,
        h,
        far ? 0.075 : 0.034,
        h * (0.7 + rnd() * 0.75),
        dir,
        mixHex(c, mixHex(LUSH_FOOT, STRAW_DARK, dry), 0.7),
        mixHex(c, mixHex(LUSH_TIP, STRAW, dry), 0.5),
        far ? 1 : 2,
      );
    }
    if (!far && rnd() < 0.5)
      for (let i = 0; i < 3; i++) {
        const x = (rnd() - 0.5) * 0.26;
        const dir = Math.PI / 2 + (rnd() - 0.5) * 2;
        const h = 0.24 + rnd() * 0.07;
        slip(s, x, 0, h, 0.012, 0.06, dir, LUSH, STRAW, 1);
        slip(
          s,
          x + Math.cos(dir) * 0.055,
          Math.sin(dir) * 0.055,
          0.06,
          0.026,
          0.03,
          dir,
          0xb9a26a,
          0xe0cd92,
          1,
          h - 0.015,
        );
      }
    return s.build(false);
  },
};

/**
 * A square of the bank's turf, half a tile a side: the meadow's own blades carried down to the water,
 * where its carpet stops. Drawn in greys on the field's surface: the ground they stand in gives them its
 * color (the client's waterside material).
 */
export const bankTurf: Kit = {
  id: 'bank-turf',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 58);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    s.surface(SURFACE.field);
    const side = far ? 3 : 7;
    const comb = rnd() * TAU;
    for (let i = 0; i < side * side; i++) {
      const x = (((i % side) + 0.1 + rnd() * 0.8) / side - 0.5) * 0.56;
      const z = ((Math.floor(i / side) + 0.1 + rnd() * 0.8) / side - 0.5) * 0.56;
      const h = (0.1 + rnd() * 0.12) * (1 - 0.25 * dry);
      const lit = 0xd2 + Math.floor(rnd() * 0x2c);
      slip(
        s,
        x,
        z,
        h,
        far ? 0.1 : 0.045 + rnd() * 0.02,
        h * (0.35 + rnd() * 0.35),
        comb + (rnd() - 0.5) * 1.2,
        0x8a8a8a,
        (lit << 16) | (lit << 8) | lit,
        1,
      );
    }
    return s.build(false);
  },
};

/** A fern on a shady bank: fronds arching out of one crown like a shuttlecock, their edges toothed. */
export const bankFern: Kit = {
  id: 'bank-fern',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 50);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    s.surface(SURFACE.grass);
    const n = far ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.4;
      const long = 0.16 + rnd() * 0.07;
      const c = vary(mixHex(FERN, 0xb97f3e, dry * 0.9), rnd, 1.3);
      const deep = mixHex(FERN_DEEP, 0x7a4f2c, dry * 0.9);
      if (far) {
        slip(s, 0, 0, 0.14, 0.09, long, a, deep, c, 1);
        continue;
      }
      const [c0, s0] = [Math.cos(a), Math.sin(a)];
      const steps = 6;
      const at = (t: number): V3 => [
        c0 * long * t,
        0.17 * (1.7 * t - 1.05 * t * t) * (1 - 0.35 * dry),
        s0 * long * t,
      ];
      for (let k = 0; k < steps; k++) {
        const p = at(k / steps);
        const q = at((k + 1) / steps);
        // Each step of a frond is a pair of leaflets swept toward its tip: a toothed edge.
        const w = 0.044 * Math.sin(Math.PI * (0.16 + 0.8 * ((k + 0.6) / steps)));
        const f = mixHex(deep, c, (k + 1) / steps);
        for (const side of [-1, 1]) {
          const e: V3 = [q[0] - s0 * w * side + c0 * 0.006, q[1] - 0.012, q[2] + c0 * w * side + s0 * 0.006];
          s.triC(p, q, e, f, f, mixHex(f, LUSH_TIP, 0.25), [0, 1, 0]);
        }
      }
    }
    return s.build(false);
  },
};

/** Cress in the slack at the edge: a raft of small round leaves, bright as a salad. Floats at y 0. */
export const cressRaft: Kit = {
  id: 'cress-raft',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 51);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    s.surface(SURFACE.water);
    const n = Math.round((far ? 8 : 20) * (1 - dry * 0.7));
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.5) / n);
      const x = Math.cos(a) * r * 0.26 + (rnd() - 0.5) * 0.04;
      const z = Math.sin(a) * r * 0.12 + (rnd() - 0.5) * 0.03;
      const c = vary(mixHex(CRESS, LUSH_FOOT, rnd() * 0.45), rnd, 1.4);
      const w = (far ? 0.06 : 0.036) * (0.8 + rnd() * 0.5);
      const y = 0.004 + rnd() * 0.014;
      const sides = far ? 4 : 5;
      const turn = rnd() * TAU;
      for (let k = 0; k < sides - 2; k++) {
        const at = (j: number): V3 => [
          x + Math.cos(turn + (j / sides) * TAU) * w,
          y,
          z + Math.sin(turn + (j / sides) * TAU) * w,
        ];
        s.triN(at(0), at(k + 1), at(k + 2), [0, 1, 0], mixHex(c, LUSH_TIP, 0.3), c, c);
      }
    }
    return s.build(false);
  },
};

/**
 * A stone one tile in radius about its middle, 1.15 tall (the layer scales it and sets it in the river):
 * broken off some crag upstream and only half worn round since, so it still shows the planes it split
 * along; pale on top, dark below, moss on its dry side. `params.flat` 1 is a stepping stone, split level
 * at 0.9.
 */
export const riverStone: Kit = {
  id: 'river-stone',
  kind: 'nature',
  build: (opts) => {
    const seed = opts?.seed ?? 52;
    const rnd = seeded(seed * 31 + 7);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const flat = opts?.params?.flat === 1;
    const hex = vary(mixHex(STONE_WARM, STONE_COOL, rnd()), rnd, 1.4);
    const sides = far ? 7 : 11;
    // Rings from the foot up: how wide and how high. The foot spreads, as gravel banks up round a stone,
    // so under the water it runs into the bed and has no edge of its own there.
    const rings: readonly [number, number][] = far
      ? [
          [1.5, -0.6],
          [1.02, 0],
          [0.62, flat ? 0.3 : 0.44],
        ]
      : [
          [1.6, -0.6],
          [1.12, -0.16],
          [1.02, 0.1],
          [flat ? 0.92 : 0.84, flat ? 0.28 : 0.36],
          [flat ? 0.6 : 0.48, flat ? 0.31 : 0.54],
        ];
    const long = 1.06 + rnd() * 0.3;
    const wide = 1 - rnd() * 0.28;
    const turn = rnd() * TAU;
    // The planes it split along: each shaves off whatever stands past it.
    const planes: [V3, number][] = [];
    for (let k = 0; k < 4; k++) {
      const a = turn + k * 1.9 + rnd() * 0.9;
      const up = k === 0 ? 0.9 + rnd() * 0.5 : 0.15 + rnd() * 0.75;
      const l = Math.sqrt(1 + up * up);
      planes.push([
        [Math.cos(a) / l, up / l, Math.sin(a) / l],
        k === 0 ? 0.42 + rnd() * 0.1 : 0.66 + rnd() * 0.2,
      ]);
    }
    const mossy = rnd() * TAU;
    const moss = rnd() < 0.75 ? 0.5 + rnd() * 0.5 : 0.1;
    const grid = rings.map(([w, y], i) =>
      Array.from({ length: sides }, (_, k): V3 => {
        const a = (k / sides) * TAU + (i % 2) * 0.12;
        const rough = 0.9 + 0.2 * rnd();
        const p: V3 = [
          Math.cos(a) * w * rough * long,
          i === 0 ? y : y + (rnd() - 0.5) * (flat ? 0.02 : 0.08),
          Math.sin(a) * w * rough * wide,
        ];
        if (i > 0 && !flat)
          for (const [n, d] of planes) {
            const over = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d;
            if (over > 0) for (let q = 0; q < 3; q++) p[q]! -= n[q]! * over;
          }
        return p;
      }),
    );
    const head: V3 = [0.03, flat ? 0.31 : Math.min(0.55, planes[0]![1] / planes[0]![0][1]), -0.02];
    const tone = (p: V3, k: number): number => {
      const up = Math.max(0, Math.min(1, (p[1] + 0.35) / 0.8));
      const base = mixHex(
        mixHex(STONE_FOOT, hex, Math.min(1, up * 1.6)),
        0xfff3dc,
        Math.max(0, up - 0.6) * 0.6 + k,
      );
      // Moss gathers on one shoulder and over the top, never down where the river runs.
      const shade = 0.5 + 0.5 * Math.cos(Math.atan2(p[2], p[0]) - mossy);
      const m = moss * Math.max(0, Math.min(1, (p[1] - 0.12) * 3.4)) * (0.35 + 0.65 * shade);
      return mixHex(base, mixHex(MOSS, MOSS_LIT, up), Math.min(0.9, m));
    };
    s.surface(SURFACE.stone);
    const face = (a: V3, b: V3, c: V3): void => {
      const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
      if (l < 1e-9) return;
      const mid: V3 = [a[0] + b[0] + c[0], a[1] + b[1] + c[1] + 0.6, a[2] + b[2] + c[2]];
      const out = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1;
      n = [(n[0] * out) / l, (n[1] * out) / l, (n[2] * out) / l];
      // Mostly the plane's own light, a little of the round stone's: an edge worn, not cut.
      const nor = (p: V3): V3 => [n[0] + p[0] * 0.4, n[1] + (p[1] + 0.2) * 0.4, n[2] + p[2] * 0.4];
      const k = (rnd() - 0.5) * 0.1 + 0.05;
      s.triNv(a, b, c, nor(a), nor(b), nor(c), tone(a, k), tone(b, k), tone(c, k), n);
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [
          grid[i]![k]!,
          grid[i]![(k + 1) % sides]!,
          grid[i + 1]![(k + 1) % sides]!,
          grid[i + 1]![k]!,
        ];
        face(a, b, c);
        face(a, c, d);
      }
    const last = grid[rings.length - 1]!;
    for (let k = 0; k < sides; k++) face(last[k]!, last[(k + 1) % sides]!, head);
    return s.translate(0, PIECE_LINE.stone, 0).build(false);
  },
};

/** Shingle: a few worn stones, flat as loaves, lying half sunk where a shoal comes up out of the water. */
export const shingle: Kit = {
  id: 'shingle',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 53);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    s.surface(SURFACE.stone);
    const n = far ? 4 : 8;
    const sides = far ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.6;
      const r = 0.31 * Math.sqrt((i + 0.3) / n);
      const cx = Math.cos(a) * r * 1.25;
      const cz = Math.sin(a) * r * 0.75;
      const size = i < 3 ? 0.05 + rnd() * 0.034 : 0.022 + rnd() * 0.022;
      const tall = size * (0.5 + rnd() * 0.3);
      const c = vary(mixHex(STONE_WARM, STONE_COOL, rnd()), rnd, 1.8);
      const turn = rnd() * TAU;
      const [long, wide] = [1.05 + rnd() * 0.4, 0.95 - rnd() * 0.2];
      const tilt = (rnd() - 0.5) * 0.3;
      const rim = Array.from({ length: sides }, (_, k): [number, number] => {
        const b = (k / sides) * TAU;
        const rough = size * (0.86 + rnd() * 0.28);
        const [u, v] = [Math.cos(b) * rough * long, Math.sin(b) * rough * wide];
        return [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)];
      });
      // Its waist sunk in the sand, its back worn over from a shoulder.
      const at = (k: number, w: number, y: number): V3 => {
        const [u, v] = rim[k % sides]!;
        return [cx + u * w, y + (u * tilt * w * y) / Math.max(1e-3, tall), cz + v * w];
      };
      const nor = (p: V3): V3 => [(p[0] - cx) * 9, 0.7, (p[2] - cz) * 9];
      const [foot, back] = [mixHex(c, STONE_FOOT, 0.4), mixHex(c, 0xfff3dc, 0.22)];
      const crown: V3 = [cx, tall * 1.06, cz];
      for (let k = 0; k < sides; k++) {
        const [p, q, t, u] = [
          at(k, 1, -0.012),
          at(k + 1, 1, -0.012),
          at(k + 1, 0.66, tall * 0.84),
          at(k, 0.66, tall * 0.84),
        ];
        s.triNv(p, q, t, nor(p), nor(q), nor(t), foot, foot, back);
        s.triNv(p, t, u, nor(p), nor(t), nor(u), foot, back, back);
        s.triNv(u, t, crown, [0, 1, 0], [0, 1, 0], [0, 1, 0], back, back, mixHex(back, 0xffffff, 0.12));
      }
    }
    return s.translate(0, PIECE_LINE.shingle, 0).build(false);
  },
};

/** A log the river brought down and left: bark half gone, silvered, stubs of branches, moss along its back. Lies along +x. */
export const driftLog: Kit = {
  id: 'drift-log',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 54);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const len = 1.05 + rnd() * 0.4;
    const r = 0.07 + rnd() * 0.025;
    const sides = far ? 5 : 8;
    const cuts = far ? 2 : 5;
    const bow = (rnd() - 0.5) * 0.1;
    const bark = vary(BARK, rnd, 1);
    const spine = (t: number): V3 => [
      (t - 0.5) * len,
      r * 0.75 + 0.014 * Math.sin(t * 3 + bow * 20),
      bow * Math.sin(t * Math.PI),
    ];
    const girth = (t: number): number => r * (1.1 - 0.34 * t);
    const at = (i: number, k: number): V3 => {
      const t = i / cuts;
      const c = spine(t);
      const a = (k / sides) * TAU;
      const w = girth(t) * (1 + 0.08 * Math.cos(3 * a + i));
      return [c[0], c[1] + Math.sin(a) * w, c[2] + Math.cos(a) * w];
    };
    s.surface(SURFACE.woodGrain);
    for (let i = 0; i < cuts; i++)
      for (let k = 0; k < sides; k++) {
        const a = ((k + 0.5) / sides) * TAU;
        const up = Math.sin(a);
        const bare = rnd() < 0.3;
        const c =
          up > 0.55
            ? mixHex(bark, MOSS, 0.3 + 0.55 * rnd())
            : mixHex(bark, bare ? BARK_PALE : EARTH_DARK, bare ? 0.75 : up < -0.3 ? 0.35 : 0.05);
        s.quad(at(i, k), at(i, (k + 1) % sides), at(i + 1, (k + 1) % sides), at(i + 1, k), c, [
          0,
          up,
          Math.cos(a),
        ]);
      }
    s.surface(SURFACE.plain);
    for (const [i, dir] of [
      [0, -1],
      [cuts, 1],
    ] as const) {
      const mid = spine(i / cuts);
      for (let k = 0; k < sides; k++)
        s.tri(mid, at(i, k), at(i, (k + 1) % sides), k % 2 ? HEARTWOOD : mixHex(HEARTWOOD, BARK, 0.25), [
          dir,
          0,
          0,
        ]);
    }
    if (!far) {
      s.surface(SURFACE.woodGrain);
      for (let i = 0; i < 3; i++) {
        const t = 0.25 + 0.25 * i + rnd() * 0.1;
        const c = spine(t);
        const a = 0.5 + rnd() * 2.1;
        const l = 0.1 + rnd() * 0.12;
        const tip: V3 = [
          c[0] + 0.07 + rnd() * 0.05,
          c[1] + Math.sin(a) * (girth(t) + l),
          c[2] + Math.cos(a) * (girth(t) + l),
        ];
        const w = 0.017;
        for (let k = 0; k < 3; k++) {
          const b0 = (k / 3) * TAU;
          const b1 = ((k + 1) / 3) * TAU;
          s.tri(
            [c[0] + Math.cos(b0) * w, c[1] + Math.sin(b0) * w, c[2]],
            [c[0] + Math.cos(b1) * w, c[1] + Math.sin(b1) * w, c[2]],
            tip,
            k ? bark : BARK_PALE,
            [Math.cos((b0 + b1) / 2), Math.sin((b0 + b1) / 2), 0.2],
          );
        }
      }
    }
    return s.translate(0, PIECE_LINE.log, 0).build(false);
  },
};

/** Old mooring piles: three posts driven in long ago, leaning, one broken short, an iron ring left on one. */
export const mooringPiles: Kit = {
  id: 'mooring-piles',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 55);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.26 + (rnd() - 0.5) * 0.08;
      const z = (rnd() - 0.5) * 0.12;
      const h = i === 1 ? 0.11 : 0.2 + rnd() * 0.12;
      const [lx, lz] = [(rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08];
      const r = 0.036 + rnd() * 0.01;
      const wood = vary(POST, rnd, 1.2);
      const sides = far ? 4 : 7;
      const turn = rnd() * TAU;
      const ring = (y: number, w: number, k: number): V3 => {
        const a = turn + (k / sides) * TAU;
        const t = (y + 0.5) / (h + 0.5);
        return [x + lx * t + Math.cos(a) * w, y, z + lz * t + Math.sin(a) * w];
      };
      for (let k = 0; k < sides; k++) {
        const a = turn + ((k + 0.5) / sides) * TAU;
        const o: V3 = [Math.cos(a), 0, Math.sin(a)];
        const c = mixHex(wood, k % 3 === 0 ? BARK_PALE : EARTH_DARK, k % 3 === 0 ? 0.3 : 0.12);
        s.surface(SURFACE.woodGrain);
        // Dark and green where the water comes and goes, silver above.
        s.quad(
          ring(-0.5, r * 1.05, k),
          ring(-0.5, r * 1.05, k + 1),
          ring(0.03, r, k + 1),
          ring(0.03, r, k),
          mixHex(c, 0x4c5a38, 0.6),
          o,
        );
        const worn = i === 1 ? 0.03 * (k % 2) : 0;
        s.quad(
          ring(0.03, r, k),
          ring(0.03, r, k + 1),
          ring(h + worn, r * 0.9, k + 1),
          ring(h + worn, r * 0.9, k),
          c,
          o,
        );
        s.surface(SURFACE.plain);
        s.tri(
          ring(h + worn, r * 0.9, k),
          ring(h + worn, r * 0.9, k + 1),
          [x + lx, h + 0.012, z + lz],
          mixHex(wood, k % 2 ? MOSS : BARK_PALE, 0.45),
          [0, 1, 0],
        );
      }
      if (!far && i === 0) {
        const y = h * 0.62;
        for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * TAU;
          const a1 = ((k + 1) / 6) * TAU;
          const p = (a: number, q: number): V3 => [
            x + lx + r + 0.012 + Math.sin(a) * 0.004,
            y - 0.028 + Math.cos(a) * q,
            z + lz + Math.sin(a) * q,
          ];
          s.quad(p(a0, 0.03), p(a1, 0.03), p(a1, 0.021), p(a0, 0.021), IRON, [1, 0, 0]);
        }
      }
    }
    return s.translate(0, PIECE_LINE.piles, 0).build(false);
  },
};

/**
 * The turf's lip on a bank the river has cut under: a ragged edge of sod standing out over the water,
 * grass hanging from it, roots let down the bare earth below. Runs along x, faces the water along +z.
 */
export const turfLip: Kit = {
  id: 'turf-lip',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 56);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const dry = dryOf(opts);
    const half = 0.5;
    const n = far ? 3 : 7;
    const out: number[] = [];
    const drop: number[] = [];
    for (let i = 0; i <= n; i++) {
      const end = i === 0 || i === n ? 0.35 : 1;
      out.push((0.05 + rnd() * 0.07) * end);
      drop.push((0.05 + rnd() * 0.045) * (0.6 + 0.4 * end));
    }
    const turf = mixHex(mixHex(LUSH, 0x8fb75a, 0.4), STRAW, dry * 0.5);
    const x = (i: number): number => -half + (2 * half * i) / n;
    for (let i = 0; i < n; i++) {
      const c = vary(turf, rnd, 0.8);
      const under = vary(EARTH_DARK, rnd, 0.8);
      s.surface(SURFACE.grass);
      s.quad(
        [x(i), -0.012, -0.12],
        [x(i + 1), -0.012, -0.12],
        [x(i + 1), 0.006, out[i + 1]! * 0.7],
        [x(i), 0.006, out[i]! * 0.7],
        c,
        [0, 1, 0],
      );
      s.quad(
        [x(i), 0.006, out[i]! * 0.7],
        [x(i + 1), 0.006, out[i + 1]! * 0.7],
        [x(i + 1), -drop[i + 1]! * 0.45, out[i + 1]!],
        [x(i), -drop[i]! * 0.45, out[i]!],
        mixHex(c, LUSH_FOOT, 0.25),
        [0, 0.6, 1],
      );
      s.surface(SURFACE.plain);
      s.quad(
        [x(i), -drop[i]! * 0.45, out[i]!],
        [x(i + 1), -drop[i + 1]! * 0.45, out[i + 1]!],
        [x(i + 1), -drop[i + 1]!, out[i + 1]! * 0.4],
        [x(i), -drop[i]!, out[i]! * 0.4],
        mixHex(EARTH, under, 0.4),
        [0, -0.3, 1],
      );
      s.quad(
        [x(i), -drop[i]!, out[i]! * 0.4],
        [x(i + 1), -drop[i + 1]!, out[i + 1]! * 0.4],
        [x(i + 1), -drop[i + 1]! - 0.03, -0.1],
        [x(i), -drop[i]! - 0.03, -0.1],
        under,
        [0, -1, 0.3],
      );
    }
    s.surface(SURFACE.grass);
    const blades = far ? 6 : 16;
    for (let i = 0; i < blades; i++) {
      const u = -0.46 + (0.92 * (i + rnd())) / blades;
      const c = vary(mixHex(mixHex(LUSH, LUSH_TIP, rnd() * 0.4), STRAW, dry * 0.8), rnd, 1.3);
      const reach = 0.08 + rnd() * 0.09;
      const fall = 0.06 + rnd() * 0.11;
      const side = (rnd() - 0.5) * 0.08;
      const z = 0.02 + rnd() * 0.02;
      ribbon(
        s,
        [
          [u, 0, z],
          [u + side * 0.4, 0.05 + rnd() * 0.02, z + reach * 0.55],
          [u + side, 0.03 - fall, z + reach],
        ],
        far ? 0.05 : 0.024,
        0.12,
        mixHex(c, LUSH_FOOT, 0.45),
        c,
        [1, 0, 0],
      );
    }
    if (!far) {
      s.surface(SURFACE.plain);
      const roots = 6;
      for (let i = 0; i < roots; i++) {
        const u = -0.42 + (0.84 * (i + rnd())) / roots;
        const c = vary(ROOT, rnd, 1.4);
        const deep = 0.14 + rnd() * 0.22;
        const swing = (rnd() - 0.5) * 0.16;
        ribbon(
          s,
          [
            [u, -0.05, 0.02],
            [u + swing * 0.6, -0.05 - deep * 0.4, 0.045 + rnd() * 0.02],
            [u + swing * 0.3, -0.05 - deep * 0.75, 0.03 + rnd() * 0.02],
            [u + swing, -0.05 - deep, 0.05],
          ],
          0.018 + rnd() * 0.012,
          0.2,
          c,
          mixHex(c, BARK_PALE, 0.4),
          [1, 0, 0],
        );
      }
    }
    return s.translate(0, PIECE_LINE.lip, 0).build(false);
  },
};
