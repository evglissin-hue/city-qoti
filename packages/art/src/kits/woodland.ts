// What grows and lies in a wood besides its trees. The shrubs that close its edge: bramble, bracken,
// hazel, hawthorn, foxgloves. Under the crowns: ferns, bluebells, moss, fallen leaves and needles, fungi.
// And what the wood has let go of: mossy logs, stumps, a boulder with a root over it, a dead tree still
// standing. The renderer scatters them (render/layers/woodland.ts) from the map and a hash of the tile;
// nobody plants them. Base at y = 0, sized beside a 0.3 tile resident; `opts.seed` picks a variant,
// `opts.lod` 'low' is the far level where a thing is seen from far off.
//
// They are built as the trees are (`TreeBuilder`) and drawn by the same material, so a hazel is painted
// like the oak behind it, and each part shows in its own season (`GROWS`).
import { ico, lumpRadius, type Lobe, type SprayStyle } from '../crown';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { SURFACE } from '../surface';
import {
  DEAD_WOOD,
  drawMark,
  fruit,
  GROWS,
  lightOf,
  PLACE,
  SPLIT_WOOD,
  TreeBuilder,
  WHOLE_YEAR,
  winterTwigs,
  type PaintedCrown,
} from './trees';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const BRAMBLE_LEAF = 0x527d3e;
const BRAMBLE_CANE = 0x8f5a50;
const HAZEL_LEAF = 0x86ae4c;
const HAZEL_ROD = 0x93805f;
const HAWTHORN_LEAF = 0x5f8f48;
const HAWTHORN_BARK = 0x7d6d60;
const FERN_GREEN = 0x74b052;
const BRACKEN_GREEN = 0x7ea346;
const MOSS_LIGHT = 0x8fb046;
const MOSS_DEEP = 0x66903e;
const STONE = 0xa9a69c;

type Draw = (t: TreeBuilder, rnd: () => number, far: boolean, seed: number) => void;

function kit(id: string, seed: number, draw: Draw): Kit {
  return {
    id,
    kind: 'nature',
    build: (opts) => {
      const at = opts?.seed ?? seed;
      const t = new TreeBuilder();
      t.bake = false;
      draw(t, seeded(at * 7 + 3), opts?.lod === 'low', at);
      return t.build(1);
    },
  };
}

/** A shrub's leaf: lobes given as x, y, z, reach and half height, lit by where they sit in it. */
export function leafy(
  t: TreeBuilder,
  at: readonly (readonly [number, number, number, number, number])[],
  leaf: number,
  style: SprayStyle,
  seed: number,
  far: boolean,
  rnd: () => number,
  grows: number = GROWS.leaf,
): PaintedCrown {
  const y0 = Math.min(...at.map((l) => l[1] - l[4]));
  const y1 = Math.max(...at.map((l) => l[1] + l[4]));
  const x = at.reduce((q, l) => q + l[0], 0) / at.length;
  const z = at.reduce((q, l) => q + l[2], 0) / at.length;
  const out = Math.max(...at.map((l) => Math.hypot(l[0] - x, l[2] - z) + l[3]));
  const heart: V3 = [x, y0 + (y1 - y0) * 0.4, z];
  const radii: V3 = [out, Math.max(0.1, (y1 - y0) / 2), out];
  const lobes: Lobe[] = at.map(([lx, ly, lz, r, h]) => {
    const c: V3 = [lx, ly, lz];
    const color = vary(mixHex(leaf, rnd() < 0.5 ? 0xb5c653 : 0x3f7a4a, 0.04 + rnd() * 0.12), rnd, 0.7);
    return { c, r: [r, h, r], color, level: Math.min(1, lightOf(c, heart, radii) + (rnd() - 0.5) * 0.14) };
  });
  const crown: PaintedCrown = { lobes, heart, radii, seed, style, grows };
  t.s.surface(SURFACE.leaf);
  t.crown(crown, far);
  return crown;
}

/** A blackberry patch: canes arching over and rooting where they touch down, leaves heaped on them. */
export const bramble: Kit = kit('bramble', 51, (t, rnd, far, seed) => {
  const turn = rnd() * TAU;
  const lobes: [number, number, number, number, number][] = [[0, 0.2, 0, 0.25, 0.18]];
  for (let i = 0; i < 4; i++) {
    const a = turn + 0.5 + (i / 4) * TAU + (rnd() - 0.5) * 0.5;
    const d = 0.25 + rnd() * 0.08;
    lobes.push([Math.cos(a) * d, 0.13 + rnd() * 0.05, Math.sin(a) * d, 0.18 + rnd() * 0.05, 0.13]);
  }
  // A cane or two leans out of the heap in one long bow, leaved to its tip, feeling for the ground. No two
  // are of a length or face each other: three bare ones the same all round were the legs of a spider.
  const canes = far ? 0 : 1 + (rnd() < 0.55 ? 1 : 0);
  for (let i = 0; i < canes; i++) {
    const a = turn + i * (1.7 + rnd() * 0.9);
    const run = (i ? 0.4 : 0.52) + rnd() * 0.12;
    const top = 0.25 + rnd() * 0.07;
    const veer = (rnd() - 0.5) * 0.5;
    const at = (k: number): V3 => {
      const w = a + veer * k * k;
      const y =
        0.16 +
        (top - 0.16) * Math.sin(Math.min(1, k * 1.5) * (Math.PI / 2)) -
        0.3 * Math.max(0, k - 0.45) ** 2 * 2.6;
      const d = run * (0.35 + 0.65 * k);
      return [Math.cos(w) * d, Math.max(0.02, y), Math.sin(w) * d];
    };
    const ks = [0, 0.2, 0.4, 0.6, 0.8, 1];
    const cane = vary(mixHex(BRAMBLE_CANE, BRAMBLE_LEAF, 0.35), rnd, 0.8);
    t.s.surface(SURFACE.timber);
    t.ribbon(ks.map(at), [0.006, 0.006, 0.0055, 0.005, 0.004, 0.002], cane);
    t.s.surface(SURFACE.leaf);
    for (const k of [0.3, 0.5, 0.68, 0.84, 0.98]) {
      const q = at(k);
      const r = 0.088 - 0.038 * k;
      t.card({
        p: [q[0], q[1] + 0.012, q[2]],
        n: [0, 1, 0],
        hex: vary(mixHex(BRAMBLE_LEAF, 0xa9c060, 0.12 + 0.3 * k), rnd, 0.8),
        w: r,
        h: r,
        place: PLACE.spray,
        grows: GROWS.leaf,
        level: 0.62 + 0.14 * k,
      });
    }
  }
  const style: SprayStyle = { per: 7, size: 0.6, wrap: 1.2, loose: 0.3 };
  const crown = leafy(t, lobes.slice(1), BRAMBLE_LEAF, style, seed, far, rnd);
  // Its heart keeps its leaves through the winter, darker and touched with purple.
  leafy(t, [lobes[0]!], mixHex(BRAMBLE_LEAF, 0x5a4a50, 0.3), style, seed + 1, far, rnd, GROWS.guest);
  if (far) return;
  fruit(t, crown, { berries: 0x35223f, bunches: 2, size: 0.62 }, far, WHOLE_YEAR, rnd);
  for (let i = 0; i < 6; i++) {
    const l = crown.lobes[i % crown.lobes.length]!;
    const a = rnd() * TAU;
    const p: V3 = [
      l.c[0] + Math.cos(a) * l.r[0] * 0.6,
      l.c[1] + l.r[1] * 0.86,
      l.c[2] + Math.sin(a) * l.r[2] * 0.6,
    ];
    t.card({
      p,
      n: [0, 1, 0],
      hex: vary(0xf6dbe4, rnd, 0.6),
      w: 0.036,
      h: 0.03,
      place: PLACE.puff,
      grows: GROWS.summer,
      level: 0.8,
    });
  }
});

/** Bracken: great fronds, waist high on a grown resident, russet in autumn and down before the snow. */
export const bracken: Kit = kit('bracken', 52, (t, rnd, far) => {
  t.s.surface(SURFACE.leaf);
  const n = far ? 2 : 4;
  const turn = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU;
    const d = i ? 0.12 + rnd() * 0.12 : 0;
    const h = (i ? 0.27 : 0.34) + rnd() * 0.05;
    t.card({
      p: [Math.cos(a) * d, h * 0.9, Math.sin(a) * d],
      n: [0, 1, 0],
      hex: vary(mixHex(BRACKEN_GREEN, FERN_GREEN, rnd() * 0.5), rnd, 0.9),
      w: h * (1 + rnd() * 0.12),
      h,
      place: PLACE.frond,
      grows: GROWS.leaf,
      level: 0.14 + 0.26 * rnd(),
    });
  }
});

/** A fern in the wood's shade: a shuttlecock of fronds, and a small one beside it. */
export const woodFern: Kit = kit('wood-fern', 53, (t, rnd, far) => {
  t.s.surface(SURFACE.leaf);
  const sizes = far ? [0.26] : [0.25, 0.18, 0.14];
  sizes.forEach((r, i) => {
    const a = rnd() * TAU;
    const h = r * (0.9 + rnd() * 0.16);
    const d = i ? 0.15 + rnd() * 0.08 : 0;
    t.card({
      p: [Math.cos(a) * d, h * 0.9, Math.sin(a) * d],
      n: [0, 1, 0],
      hex: vary(FERN_GREEN, rnd, 1),
      w: r,
      h,
      place: PLACE.frond,
      grows: GROWS.leaf,
      level: 0.24 + 0.26 * rnd(),
    });
  });
});

/** A hazel: a stool of straight rods leaning apart, leaves held high on them, catkins before the leaves. */
export const hazel: Kit = kit('hazel', 54, (t, rnd, far, seed) => {
  t.s.surface(SURFACE.timber);
  const rods = far ? 3 : 8;
  const turn = rnd() * TAU;
  const tips: V3[] = [];
  for (let i = 0; i < rods; i++) {
    const a = turn + (i / rods) * TAU + (rnd() - 0.5) * 0.4;
    const out = 0.22 + rnd() * 0.16;
    const h = 0.66 + rnd() * 0.24;
    const tip: V3 = [Math.cos(a) * out, h, Math.sin(a) * out];
    tips.push(tip);
    const foot: V3 = [Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07];
    // (A hazel rod starts out upright and bends away under its leaves.)
    const bow = 0.07 + out * (0.24 + rnd() * 0.16);
    const mid: V3 = [Math.cos(a) * bow, h * 0.56, Math.sin(a) * bow];
    t.ribbon([foot, mid, tip], [0.015, 0.012, 0.005], vary(HAZEL_ROD, rnd, 1.2), { top: 0xa58c68 });
  }
  const lobes: [number, number, number, number, number][] = [[0.02, 0.84, 0, 0.19, 0.15]];
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * TAU + (rnd() - 0.5) * 0.4;
    const d = 0.23 + rnd() * 0.05;
    lobes.push([Math.cos(a) * d, 0.52 + rnd() * 0.16, Math.sin(a) * d, 0.17 + rnd() * 0.04, 0.14]);
  }
  const crown = leafy(t, lobes, HAZEL_LEAF, { per: 7, size: 0.66, wrap: 1.7, loose: 0.3 }, seed, far, rnd);
  winterTwigs(
    t,
    far ? { ...crown, lobes: crown.lobes.slice(0, 4) } : crown,
    { twig: 0xa8896a, sprays: 1 },
    far,
    rnd,
  );
  if (far) return;
  for (let i = 0; i < 5; i++) {
    const p = tips[(i * 3) % tips.length]!;
    t.card({
      p: [p[0] * 0.94, p[1] - 0.1, p[2] * 0.94],
      n: [0, 1, 0],
      hex: vary(0xdccf6c, rnd, 0.7),
      w: 0.1,
      h: 0.1,
      place: PLACE.strand,
      grows: GROWS.petal,
      level: 0.6,
    });
  }
});

/** A hawthorn: a short twisted bole and a dense, wind-cut head, white in May and dark red in October. */
export const hawthorn: Kit = kit('hawthorn', 55, (t, rnd, far, seed) => {
  t.s.surface(SURFACE.timber);
  const lean = (rnd() - 0.5) * 0.2;
  const fork: V3 = [lean * 0.7, 0.3, 0.04 * (rnd() - 0.5)];
  const bole: V3[] = [[0, 0, 0], [-lean * 0.3, 0.15, 0.03], fork];
  if (far) t.ribbon(bole, [0.06, 0.046, 0.034], HAWTHORN_BARK);
  else t.limb(bole, [0.06, 0.045, 0.036], 6, HAWTHORN_BARK, { moss: 0.6 });
  const turn = rnd() * TAU;
  // The head is cut on one side by the wind, and trails away on the other.
  const lobes: [number, number, number, number, number][] = [[lean * 1.4, 0.68, 0, 0.23, 0.17]];
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * TAU + (rnd() - 0.5) * 0.4;
    const away = 0.5 + 0.5 * Math.cos(a);
    const d = 0.2 + 0.1 * away;
    lobes.push([
      lean * 1.2 + Math.cos(a) * d,
      0.5 + rnd() * 0.06 + 0.08 * (1 - away),
      Math.sin(a) * d,
      0.18 + 0.03 * away,
      0.13,
    ]);
  }
  for (let i = 1; i < (far ? 3 : lobes.length); i++) {
    const l = lobes[i]!;
    t.ribbon([fork, [l[0] * 0.8, l[1] - 0.04, l[2] * 0.8]], [0.022, 0.005], HAWTHORN_BARK);
  }
  const head = leafy(t, lobes, HAWTHORN_LEAF, { per: 6, size: 0.64, wrap: 1.5, loose: 0.14 }, seed, far, rnd);
  // (From afar its upper side says it all.)
  const upper = far ? { ...head, lobes: head.lobes.slice(0, 4) } : head;
  winterTwigs(
    t,
    far ? { ...head, lobes: head.lobes.slice(0, 3) } : head,
    { twig: 0x8d7268, sprays: 1 },
    far,
    rnd,
  );
  fruit(t, upper, { berries: 0xa82c30, blossom: 0xfcf6ee, bunches: 2, size: 1 }, far, WHOLE_YEAR, rnd);
});

/** Foxgloves: a rosette of soft leaves, and in early summer two or three spikes over it. */
export const foxglove: Kit = kit('foxglove', 56, (t, rnd, far) => {
  t.s.surface(SURFACE.leaf);
  const n = far ? 2 : 2 + Math.floor(rnd() * 2);
  const pink = rnd() < 0.2 ? 0xf6eaf0 : 0xd377b4;
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const d = i ? 0.07 + rnd() * 0.08 : 0;
    const h = (i ? 0.42 : 0.56) + rnd() * 0.1;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    t.card({
      p: [x, h * 0.52, z],
      n: [0, 1, 0],
      hex: vary(pink, rnd, 0.7),
      top: mixHex(pink, 0xc4d18a, 0.75),
      w: 0.085,
      h: h * 0.5,
      place: PLACE.spike,
      grows: GROWS.summer,
      level: 0.6 + 0.2 * rnd(),
    });
    if (far) continue;
    t.ribbon(
      [
        [x, 0, z],
        [x, h * 0.3, z],
      ],
      [0.009, 0.008],
      0x86a35a,
      { grows: GROWS.twig },
    );
    for (let k = 0; k < 2; k++) {
      const b = a + k * Math.PI + rnd();
      t.card({
        p: [x + Math.cos(b) * 0.05, 0.05, z + Math.sin(b) * 0.05],
        n: [Math.cos(b) * 0.4, 1, Math.sin(b) * 0.4],
        hex: vary(0x7fa858, rnd, 0.8),
        w: 0.085,
        h: 0.06,
        place: PLACE.spray,
        grows: GROWS.leaf,
        level: 0.5,
      });
    }
  }
});

/** Bluebells: a spread of nodding stems over strap leaves, close enough to run into one blue. */
export const bluebells: Kit = kit('bluebells', 57, (t, rnd) => {
  t.s.surface(SURFACE.leaf);
  const blue = rnd() < 0.5 ? 0x5a5cd6 : 0x6c5ad2;
  const turn = rnd() * TAU;
  for (let i = 0; i < 6; i++) {
    const a = turn + i * 2.4;
    const d = 0.06 + 0.32 * Math.sqrt(i / 6);
    const h = 0.12 + rnd() * 0.045;
    t.card({
      p: [Math.cos(a) * d, h * 0.94, Math.sin(a) * d],
      n: [0, 1, 0],
      hex: vary(0x5d9a50, rnd, 0.7),
      top: vary(blue, rnd, 1),
      w: h * 1.15,
      h,
      place: PLACE.bell,
      grows: GROWS.spring,
      level: 0.6 + 0.2 * rnd(),
    });
  }
});

/** Moss lying over the ground in the shade, two greens of it. */
export const woodMoss: Kit = kit('wood-moss', 58, (t, rnd) => {
  t.s.surface(SURFACE.leaf);
  for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU;
    const d = i ? 0.14 + rnd() * 0.16 : 0;
    const r = (i ? 0.12 : 0.24) + rnd() * 0.08;
    t.card({
      p: [Math.cos(a) * d, 0.022 + i * 0.002, Math.sin(a) * d],
      n: [0, 1, 0],
      hex: vary(rnd() < 0.5 ? MOSS_LIGHT : MOSS_DEEP, rnd, 0.8),
      w: r,
      h: r * (0.8 + rnd() * 0.3),
      place: PLACE.moss,
      grows: GROWS.guest,
      level: 0.45 + 0.3 * rnd(),
    });
  }
});

/**
 * What the trees overhead have dropped: leaves, or needles where the kind says evergreen (the material
 * colors this year's by the kind of tree). Few lie about in summer; the rest come down in autumn.
 */
export const litter: Kit = kit('litter', 59, (t, rnd) => {
  t.s.surface(SURFACE.leaf);
  const brown = [0xa98f5a, 0x9b8a55, 0xb39059, 0x8f8650];
  const turn = rnd() * TAU;
  for (let i = 0; i < 6; i++) {
    const a = turn + i * 2.4;
    const d = 0.44 * Math.sqrt(i / 6);
    const r = 0.26 + rnd() * 0.1;
    t.card({
      p: [Math.cos(a) * d, 0.024 + i * 0.0015, Math.sin(a) * d],
      n: [0, 1, 0],
      hex: vary(brown[i % brown.length]!, rnd, 0.8),
      w: r,
      h: r,
      place: PLACE.flat,
      grows: GROWS.fallen,
      level: 0.5,
    });
  }
});

/** Fungi: fly agarics, ceps or a troop of chanterelles (by the seed), standing in a loose ring. */
export const woodFungi: Kit = kit('wood-fungi', 60, (t, rnd, _far, seed) => {
  t.s.surface(SURFACE.plain);
  const sort = Math.abs(seed) % 3;
  const n = sort === 2 ? 6 : 4;
  const turn = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU + (rnd() - 0.5) * 0.7;
    const d = 0.08 + rnd() * 0.1;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const k = 0.75 + rnd() * 0.6;
    const seg = 6;
    const ring = (r: number, y: number, j: number): V3 => {
      const b = (j / seg) * TAU + a;
      return [x + Math.cos(b) * r, y, z + Math.sin(b) * r];
    };
    const out = (j: number, up: number): V3 => {
      const b = ((j + 0.5) / seg) * TAU + a;
      return [Math.cos(b), up, Math.sin(b)];
    };
    t.part(
      GROWS.fungus,
      0,
      (s) => {
        if (sort === 2) {
          // A chanterelle: a small trumpet the color of egg yolk.
          const h = 0.055 * k;
          const hex = vary(0xf0ac38, rnd, 0.8);
          for (let j = 0; j < seg; j++) {
            s.quad(
              ring(0.008 * k, 0, j),
              ring(0.008 * k, 0, j + 1),
              ring(0.036 * k, h, j + 1),
              ring(0.036 * k, h, j),
              hex,
              out(j, -0.2),
            );
            s.tri(
              [x, h * 0.72, z],
              ring(0.036 * k, h, j),
              ring(0.036 * k, h, j + 1),
              mixHex(hex, 0xc97a20, 0.3),
              [0, 1, 0],
            );
          }
          return;
        }
        const h = (sort === 0 ? 0.075 : 0.05) * k;
        const r = (sort === 0 ? 0.05 : 0.055) * k;
        const foot = (sort === 0 ? 0.01 : 0.022) * k;
        const cap = vary(sort === 0 ? 0xcf3b2a : 0x9c6233, rnd, 0.8);
        for (let j = 0; j < 4; j++) {
          const b = [j, j + 1].map((q) => (q / 4) * TAU);
          const at = (q: number, y: number, w: number): V3 => [
            x + Math.cos(b[q]!) * w,
            y,
            z + Math.sin(b[q]!) * w,
          ];
          s.quad(at(0, 0, foot * 1.2), at(1, 0, foot * 1.2), at(1, h, foot), at(0, h, foot), 0xf5ead2, [
            Math.cos(b[0]! + 0.78),
            0,
            Math.sin(b[0]! + 0.78),
          ]);
        }
        for (let j = 0; j < seg; j++) {
          const rim = [ring(r, h, j), ring(r, h, j + 1)] as const;
          const brow = [ring(r * 0.66, h + r * 0.52, j), ring(r * 0.66, h + r * 0.52, j + 1)] as const;
          s.quad(rim[0], rim[1], brow[1], brow[0], mixHex(cap, 0x5a1c20, 0.22), out(j, 0.7));
          s.tri(brow[0], brow[1], [x, h + r * 0.7, z], mixHex(cap, 0xffc89a, 0.16), out(j, 2.2));
          s.tri([x, h + 0.004, z], rim[0], rim[1], 0xf3e4c4, [0, -1, 0]);
          if (sort === 0 && j % 2 === 0) {
            const q = ring(r * 0.74, h + r * 0.47, j + 0.5);
            const w = r * 0.13;
            s.tri(
              [q[0] - w, q[1] + 0.004, q[2]],
              [q[0] + w, q[1] + 0.004, q[2] + w],
              [q[0], q[1] + w + 0.004, q[2] - w],
              0xfffaf0,
              out(j, 1),
            );
          }
        }
      },
      [[x, 0, z], 0.05],
    );
  }
});

/** A disc of cut or torn wood closing a limb's end (over its rim by a hair), its rings showing. */
function endGrain(t: TreeBuilder, at: V3, along: V3, r: number, hex: number, seg = 7, rings = true): void {
  const side: V3 = Math.abs(along[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
  const d = side[0] * along[0] + side[1] * along[1] + side[2] * along[2];
  const u: V3 = [side[0] - along[0] * d, side[1] - along[1] * d, side[2] - along[2] * d];
  const ul = Math.hypot(...u);
  for (let k = 0; k < 3; k++) u[k]! /= ul;
  const v: V3 = [
    along[1] * u[2] - along[2] * u[1],
    along[2] * u[0] - along[0] * u[2],
    along[0] * u[1] - along[1] * u[0],
  ];
  const p = (a: number, w: number): V3 => {
    const [c, s] = [Math.cos(a) * w, Math.sin(a) * w];
    return [
      at[0] + u[0] * c + v[0] * s,
      Math.max(0, at[1] + u[1] * c + v[1] * s),
      at[2] + u[2] * c + v[2] * s,
    ];
  };
  t.part(GROWS.wood, 0, (s) => {
    for (let i = 0; i < seg; i++) {
      const [a, b] = [(i / seg) * TAU, ((i + 1) / seg) * TAU];
      s.tri(
        at,
        p(a, r * (rings ? 0.42 : 0.8)),
        p(b, r * (rings ? 0.42 : 0.8)),
        mixHex(hex, 0xa87444, 0.35),
        along,
      );
      if (rings) s.quad(p(a, r * 0.42), p(b, r * 0.42), p(b, r * 0.8), p(a, r * 0.8), hex, along);
      s.quad(p(a, r * 0.8), p(b, r * 0.8), p(b, r), p(a, r), mixHex(hex, 0x7a5638, 0.4), along);
    }
  });
}

/** A fallen trunk going back to the ground: moss along the top of it, brackets on its flank, a fern at its side. */
export const mossyLog: Kit = kit('mossy-log', 61, (t, rnd, far) => {
  const half = 0.58 + rnd() * 0.2;
  const r = 0.1 + rnd() * 0.03;
  const bark = vary(0x86715d, rnd, 0.9);
  const y = r * 0.72;
  const bend = (rnd() - 0.5) * 0.1;
  const pts: V3[] = [
    [-half, y, bend],
    [-half * 0.3, y * 1.06, -bend * 0.6],
    [half * 0.4, y, -bend * 0.4],
    [half, y * 0.86, bend],
  ];
  t.s.surface(SURFACE.timber);
  if (far) {
    t.ribbon(pts, [r, r * 0.96, r * 0.88, r * 0.74], bark);
    t.card({
      p: [0, r * 1.6, 0],
      n: [0, 1, 0],
      hex: MOSS_DEEP,
      w: half * 0.7,
      h: r * 0.5,
      place: PLACE.puff,
      grows: GROWS.guest,
      level: 0.6,
    });
    return;
  }
  t.limb(pts, [r, r * 0.96, r * 0.88, r * 0.74], 7, bark, { moss: 1.6 });
  endGrain(t, pts[0]!, [-1, 0, 0], r * 1.03, 0xcdaa7c);
  endGrain(t, pts[3]!, [1, 0, 0], r * 0.77, 0xb89468, 6, false);
  // A bough's stub, and brackets below it.
  const s = rnd() < 0.5 ? 1 : -1;
  const x = -half * 0.2 + rnd() * half * 0.5;
  t.limb(
    [
      [x, y, 0],
      [x + 0.07, y + r * 1.5, s * r * 1.2],
    ],
    [0.034, 0.02],
    4,
    bark,
    { closed: true },
  );
  for (let i = 0; i < 2; i++)
    drawMark(
      t,
      {
        kind: 'bracket',
        at: [half * (0.3 + i * 0.22), y * (0.9 + 0.4 * i), s * r * 0.86],
        out: [0, 0, s],
        size: 0.05,
      },
      bark,
      false,
      rnd,
    );
  t.s.surface(SURFACE.leaf);
  for (let i = 0; i < 3; i++)
    t.card({
      p: [-half * 0.7 + (i + rnd() * 0.6) * half * 0.5, y + r * 0.78, (rnd() - 0.5) * r],
      n: [0, 1, 0],
      hex: vary(rnd() < 0.5 ? MOSS_LIGHT : MOSS_DEEP, rnd, 0.8),
      w: 0.1 + rnd() * 0.05,
      h: 0.035,
      place: PLACE.puff,
      grows: GROWS.guest,
      level: 0.62,
    });
  t.card({
    p: [-half * (0.3 + rnd() * 0.5), 0.13, -s * (r + 0.03)],
    n: [0, 1, 0],
    hex: vary(FERN_GREEN, rnd, 0.9),
    w: 0.17,
    h: 0.15,
    place: PLACE.frond,
    grows: GROWS.leaf,
    level: 0.5,
  });
});

/** What a felling or a storm left: a stump on its roots, its rings weathered, a shoot or two from its foot. */
export const woodStump: Kit = kit('wood-stump', 62, (t, rnd, far, seed) => {
  const torn = Math.abs(seed) % 2 === 1;
  const r = 0.12 + rnd() * 0.03;
  const h = (torn ? 0.3 : 0.17) + rnd() * 0.07;
  const bark = vary(0x8a7562, rnd, 0.9);
  t.s.surface(SURFACE.timber);
  if (far) {
    // (Its splinters are a third of a torn one's height.)
    t.ribbon(
      [
        [0, 0, 0],
        [0, torn ? h * 1.3 : h, 0],
      ],
      [r * 1.25, r * 0.94],
      bark,
      { top: mixHex(bark, SPLIT_WOOD, 0.3) },
    );
    return;
  }
  t.limb(
    [
      [0, 0, 0],
      [0, h * 0.36, 0],
      [0, h, 0],
    ],
    [r * 1.12, r * 1.02, r * 0.94],
    9,
    mixHex(bark, 0x3a2d28, 0.12),
    { top: bark, moss: 1.2, flare: { n: 5, turn: rnd() * TAU, k: 0.55 } },
  );
  if (torn) {
    endGrain(t, [0, h, 0], [0, 1, 0], r * 0.96, 0xa98358, 9);
    drawMark(t, { kind: 'snapped', at: [0, h * 0.98, 0], out: [0, 1, 0], size: r * 0.97 }, bark, false, rnd);
  } else endGrain(t, [0, h, 0], [0, 1, 0], r * 0.96, 0xd2b285, 9);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rnd() * 0.8;
    const run = r * (2 + rnd() * 0.9);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    t.limb(
      [
        [c * r * 0.7, h * 0.3, s * r * 0.7],
        [c * r * 1.4, 0.035, s * r * 1.4],
        [c * run, 0.002, s * run],
      ],
      [r * 0.34, r * 0.24, r * 0.05],
      4,
      bark,
      { moss: 0.8 },
    );
  }
  t.s.surface(SURFACE.leaf);
  for (let i = 0; i < 2; i++) {
    const a = rnd() * TAU;
    t.card({
      p: [Math.cos(a) * r * 1.1, 0.07, Math.sin(a) * r * 1.1],
      n: [Math.cos(a), 1, Math.sin(a)],
      hex: vary(i ? MOSS_DEEP : 0x8fb457, rnd, 0.8),
      w: 0.085,
      h: 0.075,
      place: PLACE.puff,
      grows: i ? GROWS.guest : GROWS.leaf,
      level: 0.55,
    });
  }
});

/**
 * A boulder a tree has grown over: its roots come out of the bole at the origin, go down over the stone
 * on the +x side and into the ground. The layer stands it at a grown tree's foot.
 */
export const rootBoulder: Kit = kit('root-boulder', 63, (t, rnd, far, seed) => {
  const c: V3 = [0.36, 0.06, 0];
  const r: V3 = [0.27 + rnd() * 0.05, 0.21 + rnd() * 0.04, 0.3 + rnd() * 0.05];
  t.s.surface(SURFACE.plain);
  const mesh = far ? ico(0) : ico(1);
  const p = mesh.verts.map((v, i): V3 => {
    const k = lumpRadius(v, seed * 31 + i, 0.16);
    return [c[0] + v[0] * r[0] * k, Math.max(0, c[1] + v[1] * r[1] * k), c[2] + v[2] * r[2] * k];
  });
  t.part(GROWS.wood, 0, (s) => {
    for (const [a, b, d] of mesh.faces) {
      const [q, w, e] = [p[a]!, p[b]!, p[d]!];
      if (Math.max(q[1], w[1], e[1]) <= 0) continue;
      const n: V3 = [0, 1, 2].map((k) => mesh.verts[a]![k]! + mesh.verts[b]![k]! + mesh.verts[d]![k]!) as V3;
      const up = n[1] / 3 + (rnd() - 0.5) * 0.3;
      const stone = vary(STONE, rnd, 0.6);
      s.tri(q, w, e, up > 0.42 ? vary(rnd() < 0.5 ? MOSS_LIGHT : MOSS_DEEP, rnd, 0.6) : stone, n);
    }
  });
  if (far) return;
  t.s.surface(SURFACE.timber);
  const bark = 0x84705e;
  /** The top of the stone (or the ground) under a spot, and a finger over it. */
  const over = (x: number, z: number, lift: number): V3 => {
    const k = 1 - ((x - c[0]) / r[0]) ** 2 - ((z - c[2]) / r[2]) ** 2;
    return [x, Math.max(0, k > 0 ? c[1] + Math.sqrt(k) * r[1] : 0) + lift, z];
  };
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.55 + (rnd() - 0.5) * 0.2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const wander = (rnd() - 0.5) * 0.1;
    t.limb(
      [
        [cx * 0.05, 0.3, cz * 0.05],
        over(cx * 0.2, cz * 0.2 + wander * 0.4, 0.025),
        over(cx * 0.4, cz * 0.36 + wander, 0.018),
        over(cx * 0.6, cz * 0.5 + wander, 0.01),
        [cx * 0.8, 0, cz * 0.62 + wander],
      ],
      [0.045, 0.036, 0.028, 0.02, 0.01],
      4,
      bark,
      { moss: 0.9 },
    );
  }
  t.s.surface(SURFACE.leaf);
  t.card({
    p: [c[0] + r[0] * 0.8, 0.13, c[2] + r[2] * 0.72],
    n: [0, 1, 0],
    hex: vary(FERN_GREEN, rnd, 0.9),
    w: 0.17,
    h: 0.145,
    place: PLACE.frond,
    grows: GROWS.leaf,
    level: 0.5,
  });
});

/** A tree that died on its feet: silver, its bark gone, its top out, a woodpecker's doors in it. */
export const snag: Kit = kit('snag', 64, (t, rnd, far) => {
  const h = 1.35 + rnd() * 0.5;
  const r = 0.09 + rnd() * 0.02;
  const lean = (rnd() - 0.5) * 0.16;
  const kink = (rnd() - 0.5) * 0.1;
  const pts: V3[] = [
    [0, 0, 0],
    [lean * 0.1, h * 0.14, 0],
    [lean * 0.4 + kink, h * 0.46, kink],
    [lean * 0.8, h * 0.78, -kink],
    [lean, h, 0],
  ];
  const thick = [r * 1.24, r, r * 0.8, r * 0.58, r * 0.4];
  const wood = vary(DEAD_WOOD, rnd, 0.6);
  const pale = mixHex(wood, 0xffffff, 0.24);
  t.s.surface(SURFACE.timber);
  if (far)
    t.ribbon([pts[0]!, pts[2]!, pts[3]!, pts[4]!], [r * 1.2, thick[2]!, thick[3]!, thick[4]!], wood, {
      top: pale,
    });
  else
    t.limb(pts, thick, 8, mixHex(wood, 0x8a7f74, 0.4), {
      top: pale,
      moss: 0.7,
      flare: { n: 4, turn: rnd(), k: 0.5 },
    });
  const boughs = 5;
  const turn = rnd() * TAU;
  for (let i = 0; i < boughs; i++) {
    const k = 0.44 + (i / boughs) * 0.46;
    const a = turn + i * 2.3 + (rnd() - 0.5) * 0.5;
    const from: V3 = [lean * k, h * k, 0];
    const len = (0.44 - 0.24 * (i / boughs)) * (0.7 + rnd() * 0.6);
    const at = (q: number, up: number, side: number): V3 => [
      from[0] + Math.cos(a + side) * len * q,
      from[1] + up,
      from[2] + Math.sin(a + side) * len * q,
    ];
    const line: V3[] = [from, at(0.5, len * 0.12, 0), at(0.86, len * 0.42, 0.16), at(1, len * 0.7, 0.1)];
    const w = r * (0.42 - 0.16 * (i / boughs));
    // (Drawn from the dice either way, so its far level is the same tree.)
    const forked = rnd() < 0.8;
    if (far) t.ribbon([line[0]!, line[2]!, line[3]!], [w, w * 0.6, w * 0.24], wood, { top: pale });
    else {
      t.limb(line, [w, w * 0.8, w * 0.55, w * 0.2], 4, wood, { top: pale });
      if (forked)
        t.ribbon(
          [line[1]!, at(0.8, len * 0.02, -0.34), at(1.06, len * 0.2, -0.5)],
          [w * 0.5, w * 0.34, w * 0.1],
          pale,
        );
    }
  }
  if (far) return;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rnd() * 0.7;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const run = r * (2.4 + rnd());
    t.limb(
      [
        [c * r * 0.7, r * 0.6, s * r * 0.7],
        [c * r * 1.5, r * 0.22, s * r * 1.5],
        [c * run, 0, s * run],
      ],
      [r * 0.34, r * 0.22, r * 0.05],
      4,
      mixHex(wood, 0x8a7f74, 0.4),
      { moss: 0.6 },
    );
  }
  drawMark(t, { kind: 'snapped', at: pts[4]!, out: [0, 1, 0], size: thick[4]! }, wood, false, rnd);
  for (let i = 0; i < 2; i++) {
    const a = rnd() * TAU;
    const k = 0.5 + i * 0.16;
    drawMark(
      t,
      {
        kind: 'hollow',
        at: [lean * k + Math.cos(a) * r * 0.7, h * k, Math.sin(a) * r * 0.7],
        out: [Math.cos(a), 0, Math.sin(a)],
        size: 0.026,
      },
      wood,
      true,
      rnd,
    );
  }
});
