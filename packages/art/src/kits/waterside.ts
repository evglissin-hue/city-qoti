// What grows and lies at the water: reeds and reedmace in their beds, flag iris, crowfoot in flower on
// the riffles, lilies in the slack, the tall bank flowers, ferns and hanging grass, water-worn stones
// with moss on their dry side, shingle, a stranded log, the turf's lip with its roots. Placed by the
// client's waterside layer from the river's shape, never by players and never sim state.
//
// Centered on the origin. Plants and stones on the bank have their foot at y = 0; whatever floats or
// stands in the river has y = 0 at the water line and its foot below. Pieces that lie along the
// current or the bank run along +x (downstream), and face the water along +z. `params.thin` follows the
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
const PLUME = 0x9a7a78;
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
const HOLE = 0x33261f;

const TAU = Math.PI * 2;

/** How dry a plant is this season (0 in full leaf, 1 in winter). */
const dryOf = (opts?: KitBuildOptions): number => 1 - thinOf(opts);

function seasonOf(opts?: KitBuildOptions): number {
  const s = opts?.params?.season;
  return typeof s === 'number' ? ((Math.floor(s) % 4) + 4) % 4 : 1;
}

/**
 * A slip of leaf or root through `path`, `w` wide at its start and `end` of that at its tip, seen from both
 * sides, its colors running from foot to tip. `flat` lays it flat (weed on the water, a root on a face:
 * its width runs along `across`).
 */
function ribbon(
  s: ShapeBuilder,
  path: readonly V3[],
  w: number,
  end: number,
  foot: number,
  tip: number,
  across: V3,
  both = true,
): void {
  const n = path.length - 1;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const w0 = (w * (1 + (end - 1) * t0)) / 2;
    const w1 = (w * (1 + (end - 1) * t1)) / 2;
    const p = path[i]!;
    const q = path[i + 1]!;
    const a: V3 = [p[0] - across[0] * w0, p[1] - across[1] * w0, p[2] - across[2] * w0];
    const b: V3 = [p[0] + across[0] * w0, p[1] + across[1] * w0, p[2] + across[2] * w0];
    const c: V3 = [q[0] + across[0] * w1, q[1] + across[1] * w1, q[2] + across[2] * w1];
    const d: V3 = [q[0] - across[0] * w1, q[1] - across[1] * w1, q[2] - across[2] * w1];
    const c0 = mixHex(foot, tip, t0);
    const c1 = mixHex(foot, tip, t1);
    s.triC(a, b, c, c0, c0, c1);
    if (w1 > 1e-4) s.triC(a, c, d, c0, c1, c1);
    if (!both) continue;
    s.triC(c, b, a, c1, c0, c0);
    if (w1 > 1e-4) s.triC(d, c, a, c1, c1, c0);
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

/** Common reed: slim stems leaning together, narrow leaves off them, and from midsummer a soft plume. */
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
    const n = far ? 8 : 17;
    const wind = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd());
      const x = Math.cos(a) * r * 0.27;
      const z = Math.sin(a) * r * 0.15;
      // Tallest in the middle of the stand, its edge a hand lower.
      const h = (0.5 - 0.13 * r + rnd() * 0.12) * (1 - 0.1 * dry);
      const foot = vary(mixHex(REED_FOOT, STRAW_DARK, dry), rnd, 1);
      const blade = vary(mixHex(REED_BLADE, STRAW, dry), rnd, 1.6);
      const dir = wind + (rnd() - 0.5) * 1.3;
      const lean = 0.05 + rnd() * 0.07;
      if (far) {
        s.grassBlade(x, z, h, 0.05, lean, dir, foot, mixHex(blade, REED_TIP, 0.4), 1);
        if (plumed && i % 2 === 0)
          s.grassBlade(
            x + Math.cos(dir) * lean,
            z + Math.sin(dir) * lean,
            0.09,
            0.045,
            0.04,
            dir,
            mixHex(PLUME, PLUME_DRY, dry),
            PLUME_DRY,
            1,
            h - 0.03,
          );
        continue;
      }
      s.grassBlade(x, z, h, 0.017, lean, dir, foot, blade, 2);
      const leaves = dry > 0.8 ? 1 : 3;
      for (let k = 0; k < leaves; k++) {
        const t = 0.32 + 0.2 * k + rnd() * 0.1;
        const side = dir + (k % 2 ? 1.5 : -1.5) + (rnd() - 0.5) * 0.9;
        s.grassBlade(
          x + Math.cos(dir) * lean * t * t,
          z + Math.sin(dir) * lean * t * t,
          0.1 + rnd() * 0.05,
          0.026,
          0.1 + rnd() * 0.06,
          side,
          blade,
          mixHex(blade, mixHex(REED_TIP, STRAW, dry), 0.7),
          1,
          h * t,
        );
      }
      if (plumed && rnd() < 0.62) {
        const top: [number, number] = [x + Math.cos(dir) * lean, z + Math.sin(dir) * lean];
        const c = vary(mixHex(PLUME, PLUME_DRY, Math.max(dry, 0.25)), rnd, 1);
        for (let k = 0; k < 3; k++)
          s.grassBlade(
            top[0],
            top[1],
            0.075 + rnd() * 0.03,
            0.022,
            0.03 + 0.02 * k,
            dir + (k - 1) * 0.7,
            c,
            mixHex(c, PLUME_DRY, 0.5),
            1,
            h - 0.02,
          );
      }
    }
    return s.build(false);
  },
};

/** Reedmace: broad straps of leaf and the brown maces standing over them on their stalks. */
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
    const n = far ? 6 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.8;
      const r = 0.02 + rnd() * 0.12;
      const h = (0.32 + rnd() * 0.17) * (1 - 0.16 * dry);
      const c = vary(mixHex(MACE_LEAF, STRAW, dry), rnd, 1.4);
      s.grassBlade(
        Math.cos(a) * r,
        Math.sin(a) * r * 0.8,
        h,
        far ? 0.05 : 0.034,
        0.04 + rnd() * 0.1 + dry * 0.07,
        a + (rnd() - 0.5),
        mixHex(c, mixHex(REED_FOOT, STRAW_DARK, dry), 0.55),
        mixHex(c, mixHex(REED_TIP, STRAW, dry), 0.5),
        far ? 1 : 3,
      );
    }
    const maces = far ? 3 : 4 + Math.floor(rnd() * 2);
    for (let i = 0; i < maces && headed; i++) {
      const a = rnd() * TAU;
      const r = 0.02 + rnd() * 0.1;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.38 + rnd() * 0.12;
      const lean = (rnd() - 0.5) * 0.05;
      s.surface(SURFACE.grass);
      s.grassBlade(
        x,
        z,
        h + 0.02,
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
      s.cylinder(hx, hz, 0.019, 0.019, h - 0.012, h + 0.082, mace, far ? 3 : 6, rnd() * 3);
      if (!far) {
        // The lit side of the velvet, and the spike it wears on top.
        s.cylinder(hx - 0.004, hz - 0.004, 0.0165, 0.0165, h - 0.006, h + 0.086, MACE_LIT, 5, rnd() * 3);
        s.grassBlade(hx, hz, 0.055, 0.008, 0.004, a, STRAW, STRAW, 1, h + 0.08);
      }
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
        s.grassBlade(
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
      s.grassBlade(x, z, h, 0.01, 0.004, a, IRIS_LEAF, IRIS_LEAF, 1);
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
    const n = dry > 0.8 ? 5 : far ? 5 : 13;
    for (let i = 0; i < n; i++) {
      const z0 = (rnd() - 0.5) * 0.12;
      const z1 = z0 * 1.6 + (rnd() - 0.5) * 0.24;
      const x0 = -0.36 + rnd() * 0.26;
      const len = 0.42 + rnd() * 0.32;
      const c = vary(mixHex(WEED, WEED_LIT, rnd() * 0.7), rnd, 1);
      const bow = (rnd() - 0.5) * 0.08;
      ribbon(
        s,
        [
          [x0, 0.003, z0],
          [x0 + len * 0.5, 0.004, (z0 + z1) / 2 + bow],
          [x0 + len, 0.003, z1],
        ],
        far ? 0.07 : 0.034,
        0.3,
        mixHex(c, LUSH_FOOT, 0.4),
        c,
        [0, 0, 1],
        false,
      );
    }
    if (season < 2 && dry < 0.6) {
      const flowers = far ? 7 : 19;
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
    const leaf = mixHex(SPIRE_LEAF, rosebay ? 0xa5b06a : 0x8a5a58, 0.16);
    const seedy = rosebay ? 0xe9dccb : 0x7d4f45;
    const n = far ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.5;
      const r = 0.035 + 0.14 * Math.sqrt(i / n);
      const x = Math.cos(a) * r * 1.2;
      const z = Math.sin(a) * r;
      const h = (rosebay ? 0.4 : 0.34) * (0.72 + rnd() * 0.42) * (season === 0 ? 0.62 : 1);
      const lean = 0.02 + rnd() * 0.03;
      const dir = a + (rnd() - 0.5);
      const at = (t: number): V3 => [
        x + Math.cos(dir) * lean * t * t,
        h * t,
        z + Math.sin(dir) * lean * t * t,
      ];
      const green = vary(mixHex(leaf, STRAW, dry), rnd, 1.3);
      s.surface(SURFACE.grass);
      if (far) {
        s.grassBlade(x, z, h * 0.75, 0.09, lean, dir, mixHex(green, LUSH_FOOT, 0.3), green, 1);
      } else {
        s.grassBlade(x, z, h, 0.012, lean, dir, mixHex(green, SWEET_STEM, 0.4), green, 1);
        const pairs = dry > 0.8 ? 1 : 5;
        for (let k = 0; k < pairs; k++) {
          const p = at(0.12 + k * 0.1);
          const b = k * 1.57 + rnd() * 0.4;
          for (const o of [0, Math.PI])
            s.grassBlade(
              p[0],
              p[2],
              0.035,
              0.024,
              0.06 - k * 0.004,
              b + o,
              green,
              mixHex(green, LUSH_TIP, 0.35),
              1,
              p[1],
            );
        }
      }
      if (season === 0) continue;
      const from = rosebay ? 0.5 : 0.46;
      const c = inFlower ? vary(bloom, rnd, 1.2) : mixHex(seedy, STRAW_DARK, dry * 0.5);
      s.surface(inFlower ? SURFACE.flowers : SURFACE.plain);
      if (far) {
        const p = at(from);
        const q = at(1);
        // A slim spindle of the flowers' color.
        for (let k = 0; k < 3; k++) {
          const b0 = (k / 3) * TAU;
          const b1 = ((k + 1) / 3) * TAU;
          const w = 0.036;
          const m: V3 = [(p[0] + q[0]) / 2, h * (from + 0.18), (p[2] + q[2]) / 2];
          const e0: V3 = [m[0] + Math.cos(b0) * w, m[1], m[2] + Math.sin(b0) * w];
          const e1: V3 = [m[0] + Math.cos(b1) * w, m[1], m[2] + Math.sin(b1) * w];
          const o: V3 = [Math.cos((b0 + b1) / 2), 0.2, Math.sin((b0 + b1) / 2)];
          s.tri(e0, e1, [q[0], q[1] + 0.02, q[2]], c, o);
          s.tri(e1, e0, p, mixHex(c, 0x5a2a56, 0.2), o);
        }
        continue;
      }
      const florets = rosebay ? 12 : 15;
      for (let k = 0; k < florets; k++) {
        const t = from + ((1 - from) * (k + 0.5)) / florets;
        const p = at(t);
        const b = k * 2.4 + rnd() * 0.5;
        const w = (rosebay ? 0.03 : 0.024) * (1.12 - 0.85 * ((t - from) / (1 - from)));
        const [c0, s0] = [Math.cos(b), Math.sin(b)];
        const o: V3 = [p[0] + c0 * w * 0.75, p[1], p[2] + s0 * w * 0.75];
        const tone = mixHex(mixHex(c, 0xffffff, 0.22 * t), 0x55204e, k % 3 === 0 ? 0.16 : 0);
        s.tri(
          [o[0] - s0 * w, o[1] + w * 0.25, o[2] + c0 * w],
          [o[0], o[1] - w * 0.8, o[2]],
          [o[0] + s0 * w, o[1] + w * 0.25, o[2] - c0 * w],
          tone,
          [c0, 0.4, s0],
        );
        s.tri(
          [o[0] - s0 * w, o[1] + w * 0.25, o[2] + c0 * w],
          [o[0] + s0 * w, o[1] + w * 0.25, o[2] - c0 * w],
          [o[0] + c0 * w * 0.2, o[1] + w * 1.05, o[2] + s0 * w * 0.2],
          mixHex(tone, 0xffffff, 0.16),
          [c0, 0.7, s0],
        );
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
    const leaves = far ? 5 : 13;
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * TAU + rnd() * 0.6;
      const c = vary(leaf, rnd, 1.4);
      const r = 0.02 + rnd() * 0.05;
      s.grassBlade(
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.13 + rnd() * 0.08,
        far ? 0.1 : 0.056,
        0.1 + rnd() * 0.05,
        a,
        mixHex(c, 0x2c5f3a, 0.3),
        mixHex(c, LUSH, 0.4),
        far ? 1 : 2,
      );
    }
    if (season === 0) return s.build(false);
    const heads = far ? 4 : 6;
    for (let i = 0; i < heads; i++) {
      const a = i * 2.4 + rnd() * 0.6;
      const r = 0.03 + 0.11 * Math.sqrt(i / heads);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.25 + rnd() * 0.1;
      const c = season === 1 ? vary(CREAM, rnd, 0.7) : mixHex(0xb98f62, STRAW_DARK, dry * 0.6);
      if (!far) {
        s.surface(SURFACE.grass);
        s.grassBlade(x * 0.6, z * 0.6, h, 0.011, r * 0.4, a, SWEET_STEM, mixHex(SWEET_STEM, leaf, 0.4), 1);
      }
      s.surface(SURFACE.plain);
      if (far) {
        s.blob(x, h, z, 0.06, 0.032, 0.055, c, 0, rnd, 0.12, mixHex(c, 0xffffff, 0.3));
        continue;
      }
      // A head of froth: a few loose tufts on their own small stalks, no two alike.
      for (let k = 0; k < 4; k++) {
        const b = rnd() * TAU;
        const d = k === 0 ? 0 : 0.026 + rnd() * 0.02;
        const size = (k === 0 ? 0.03 : 0.02) * (0.85 + rnd() * 0.4);
        s.blob(
          x + Math.cos(b) * d,
          h + (k === 0 ? 0.012 : (rnd() - 0.4) * 0.03),
          z + Math.sin(b) * d,
          size,
          size * 0.72,
          size,
          mixHex(c, CREAM_SHADE, 0.3 * rnd()),
          0,
          rnd,
          0.24,
          mixHex(c, 0xffffff, 0.35),
        );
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
    const open = gold ? season === 0 : season <= 1;
    s.surface(SURFACE.grass);
    const n = far ? 4 : gold ? 9 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.5;
      const r = 0.13 * Math.sqrt(i / n);
      const x = Math.cos(a) * r * 1.3;
      const z = Math.sin(a) * r;
      const c = vary(mixHex(gold ? KINGCUP_LEAF : LUSH, STRAW_DARK, dry * 0.8), rnd, 1.3);
      if (gold && !far) pad(s, x, 0.03 + rnd() * 0.035, z, 0.034 + rnd() * 0.012, rnd() * TAU, c, 6);
      else s.blob(x, 0.022, z, 0.055, 0.03, 0.045, c, 0, rnd, 0.2, mixHex(c, LUSH_TIP, 0.35));
    }
    if (!open || dry > 0.5) return s.build(false);
    const flowers = far ? 7 : gold ? 8 : 30;
    s.surface(SURFACE.flowers);
    for (let i = 0; i < flowers; i++) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * 0.15;
      const x = Math.cos(a) * r * 1.3;
      const z = Math.sin(a) * r;
      const y = (gold ? 0.075 : 0.052) + rnd() * 0.022;
      if (gold && !far) s.bloom(x, y, z, 0.022, 0.012, KINGCUP);
      else {
        const w = far ? 0.026 : 0.011;
        const c = gold ? KINGCUP : vary(MYOSOTIS, rnd, 1);
        const t = rnd() * 1.5;
        const at = (k: number): V3 => [x + Math.cos(t + k * 1.571) * w, y, z + Math.sin(t + k * 1.571) * w];
        s.triN(at(0), at(1), at(2), [0, 1, 0], c, mixHex(c, 0xffffff, 0.3), c);
        s.triN(at(0), at(2), at(3), [0, 1, 0], c, c, mixHex(c, 0xffffff, 0.12));
      }
    }
    return s.build(false);
  },
};

/**
 * The bank's own grass, grown long where no scythe goes: a tuft that arches out over the edge and hangs
 * toward the water (+z), with a seed head here and there.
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
    const n = far ? 7 : 21;
    for (let i = 0; i < n; i++) {
      const x = (rnd() - 0.5) * 0.34;
      const z = (rnd() - 0.5) * 0.12;
      // Most lean out to the water, a few every way.
      const dir = Math.PI / 2 + (rnd() + rnd() - 1) * 1.7;
      const c = vary(mixHex(mixHex(LUSH, LUSH_FOOT, rnd() * 0.5), STRAW, dry * 0.85), rnd, 1.3);
      s.grassBlade(
        x,
        z,
        0.1 + rnd() * 0.13,
        far ? 0.055 : 0.026,
        0.1 + rnd() * 0.13,
        dir,
        mixHex(c, mixHex(LUSH_FOOT, STRAW_DARK, dry), 0.6),
        mixHex(c, mixHex(LUSH_TIP, STRAW, dry), 0.55),
        far ? 1 : i % 3 === 0 ? 3 : 2,
      );
    }
    if (!far && rnd() < 0.6)
      for (let i = 0; i < 3; i++) {
        const x = (rnd() - 0.5) * 0.24;
        const dir = Math.PI / 2 + (rnd() - 0.5) * 2;
        const h = 0.24 + rnd() * 0.07;
        s.grassBlade(x, 0, h, 0.01, 0.06, dir, LUSH, STRAW, 1);
        s.grassBlade(
          x + Math.cos(dir) * 0.06,
          Math.sin(dir) * 0.06,
          0.05,
          0.022,
          0.03,
          dir,
          0xb9a26a,
          0xe0cd92,
          1,
          h - 0.01,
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
        s.grassBlade(0, 0, 0.14, 0.09, long, a, deep, c, 1);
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
          s.triC(q, p, e, deep, deep, f, [0, -1, 0]);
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
    const n = Math.round((far ? 8 : 34) * (1 - dry * 0.7));
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.5) / n);
      const x = Math.cos(a) * r * 0.26 + (rnd() - 0.5) * 0.04;
      const z = Math.sin(a) * r * 0.12 + (rnd() - 0.5) * 0.03;
      const c = vary(mixHex(CRESS, LUSH_FOOT, rnd() * 0.45), rnd, 1.4);
      const w = (far ? 0.06 : 0.026) * (0.8 + rnd() * 0.5);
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
 * A water-worn stone one tile in radius about its middle, its foot at y -0.6 and its shoulder at 0.55
 * (the layer scales it and sets it in the river): smooth, pale on top, dark below, moss on its dry side.
 * `params.flat` 1 is a stepping stone, planed off level at y 0.3.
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
    // Rings from the foot up: how wide and how high.
    const rings: [number, number][] = far
      ? [
          [1, -0.6],
          [0.98, 0.05],
          [0.62, flat ? 0.3 : 0.44],
        ]
      : [
          [0.94, -0.6],
          [1.03, -0.22],
          [0.99, 0.08],
          [0.82, flat ? 0.26 : 0.32],
          [0.5, flat ? 0.3 : 0.5],
        ];
    const long = 1.02 + rnd() * 0.24;
    const wide = 0.98 - rnd() * 0.2;
    const lobes = [rnd() * TAU, rnd() * TAU];
    const tilt = (rnd() - 0.5) * 0.2;
    const mossy = rnd() * TAU;
    const moss = rnd() < 0.75 ? 0.5 + rnd() * 0.5 : 0.1;
    const at = (i: number, k: number): V3 => {
      const a = (k / sides) * TAU;
      const lump = 1 + 0.1 * Math.cos(2 * a + lobes[0]!) + 0.06 * Math.cos(3 * a + lobes[1]!);
      const [w, y] = rings[i]!;
      return [
        Math.cos(a) * w * lump * long,
        y + (y > 0 ? Math.cos(a - lobes[0]!) * tilt : 0),
        Math.sin(a) * w * lump * wide,
      ];
    };
    const nor = (p: V3): V3 => [p[0] * 0.9, (p[1] + 0.18) * 1.5, p[2] * 0.9];
    const tone = (p: V3): number => {
      const up = Math.max(0, Math.min(1, (p[1] + 0.35) / 0.8));
      const base = mixHex(
        mixHex(STONE_FOOT, hex, Math.min(1, up * 1.6)),
        0xfff3dc,
        Math.max(0, up - 0.6) * 0.7,
      );
      // Moss gathers on one shoulder and over the top, never down where the river runs.
      const shade = 0.5 + 0.5 * Math.cos(Math.atan2(p[2], p[0]) - mossy);
      const m = moss * Math.max(0, Math.min(1, (p[1] - 0.12) * 3.4)) * (0.35 + 0.65 * shade);
      return mixHex(base, mixHex(MOSS, MOSS_LIT, up), Math.min(0.9, m));
    };
    s.surface(SURFACE.stone);
    const face = (a: V3, b: V3, c: V3): void => {
      s.triNv(a, b, c, nor(a), nor(b), nor(c), tone(a), tone(b), tone(c));
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const a = at(i, k);
        const b = at(i, (k + 1) % sides);
        const c = at(i + 1, (k + 1) % sides);
        const d = at(i + 1, k);
        face(a, b, c);
        face(a, c, d);
      }
    const top: V3 = [0.02, (flat ? 0.31 : 0.56) + tilt * 0.1, 0.02];
    for (let k = 0; k < sides; k++) face(at(rings.length - 1, k), at(rings.length - 1, (k + 1) % sides), top);
    return s.build(false);
  },
};

/** Shingle: a scatter of small worn stones where a shoal comes up out of the water. */
export const shingle: Kit = {
  id: 'shingle',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 53);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    s.surface(SURFACE.stone);
    const n = far ? 4 : 15;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd() * 0.6;
      const r = 0.3 * Math.sqrt((i + 0.4) / n);
      const size = i < 4 ? 0.05 + rnd() * 0.03 : 0.02 + rnd() * 0.02;
      const c = vary(mixHex(STONE_WARM, STONE_COOL, rnd()), rnd, 1.8);
      s.blob(
        Math.cos(a) * r * 1.2,
        size * 0.22,
        Math.sin(a) * r * 0.7,
        size * (1.1 + rnd() * 0.4),
        size * 0.5,
        size,
        mixHex(c, STONE_FOOT, 0.12),
        0,
        rnd,
        0.16,
        mixHex(c, 0xfff3dc, 0.25),
      );
    }
    return s.build(false);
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
    const bow = (rnd() - 0.5) * 0.16;
    const bark = vary(BARK, rnd, 1);
    const spine = (t: number): V3 => [
      (t - 0.5) * len,
      r * 0.75 + 0.03 * Math.sin(t * 3 + bow * 20),
      bow * Math.sin(t * Math.PI),
    ];
    const girth = (t: number): number => r * (1.12 - 0.42 * t);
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
    return s.build(false);
  },
};

/** Old mooring piles: three posts driven in long ago, leaning, one broken short, an iron ring left on one. y 0 is the water. */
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
    return s.build(false);
  },
};

/**
 * The turf's lip on a bank the river has cut under: a ragged edge of sod standing out over the water,
 * grass hanging from it, roots let down the bare earth below. Runs along x, faces the water along +z, its
 * turf at y 0.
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
    const n = far ? 3 : 8;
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
    const blades = far ? 6 : 20;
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
    return s.build(false);
  },
};

/** Sand martins' holes in a high cut bank: a row or two of dark burrows with sand spilled under each. Faces +z, its middle at y 0. */
export const martinHoles: Kit = {
  id: 'martin-holes',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 57);
    const s = new ShapeBuilder();
    const far = opts?.lod === 'low';
    const n = 6 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const x = -0.34 + (0.68 * (i + 0.2 + rnd() * 0.6)) / n;
      const y = (i % 2 ? 0.05 : -0.04) + (rnd() - 0.5) * 0.05;
      const w = 0.026 + rnd() * 0.008;
      const h = w * 0.8;
      const sides = far ? 4 : 7;
      const p = (k: number, m: number): V3 => {
        const a = (k / sides) * TAU;
        return [x + Math.cos(a) * w * m, y + Math.sin(a) * h * m, 0.012];
      };
      for (let k = 0; k < sides; k++) s.tri([x, y, 0.004], p(k, 1), p(k + 1, 1), HOLE, [0, 0, 1]);
      if (far) continue;
      // The sill, worn pale by small feet, and a tongue of sand below it.
      s.tri(
        [x - w, y - h * 0.55, 0.013],
        [x + w, y - h * 0.55, 0.013],
        [x + (rnd() - 0.5) * 0.02, y - h * 2.6, 0.016],
        0xc9a878,
        [0, 0.2, 1],
      );
    }
    return s.build(false);
  },
};
