// Crowns. A crown is a handful of lobes on its boughs, each a rounded mass of leaf (`Lobe`), and it is
// the lobes a player sees: from a doorstep as sprays of leaves hung over them (`leafSprays`), from across
// a field as one painted puff each (`kits/trees.ts`, TreeBuilder.crown). The crown material takes a
// leaf's light from the lobe it hangs on, so sprays melt into masses and only the outline is leafy, and
// near and far are the same lobes in the same paint.
//
// Fruit and orchard trees draw in the kit material, which knows no lobes: theirs are leaf cards with a
// value of their own each over dark cores (`softCrownInto`, `leafCards`) and gems from afar
// (`farClumpInto`). Pure geometry helpers: no three, no randomness beyond the seeded streams handed in.
import { mixHex, type ShapeBuilder, type V3 } from './geometry';

export interface IcoMesh {
  verts: V3[];
  faces: [number, number, number][];
}

const ICO_CACHE = new Map<number, IcoMesh>();

/** A unit icosahedron subdivided `detail` times (0: 20 triangles, 1: 80). */
export function ico(detail: number): IcoMesh {
  const hit = ICO_CACHE.get(detail);
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  const raw: V3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  const norm = (p: V3): V3 => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return [p[0] / l, p[1] / l, p[2] / l];
  };
  let verts = raw.map(norm);
  let faces: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const mids = new Map<number, number>();
    const next = verts.slice();
    const mid = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      let i = mids.get(key);
      if (i === undefined) {
        const p = verts[a]!;
        const q = verts[b]!;
        i = next.length;
        next.push(norm([p[0] + q[0], p[1] + q[1], p[2] + q[2]]));
        mids.set(key, i);
      }
      return i;
    };
    const out: [number, number, number][] = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      out.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    verts = next;
    faces = out;
  }
  const mesh = { verts, faces };
  ICO_CACHE.set(detail, mesh);
  return mesh;
}

/**
 * A smooth, repeatable bumpiness of a direction: three sine waves across it, in [-1, 1]. The same
 * direction and seed always give the same value, so lump vertices shared by faces move together.
 */
export function lumpNoise(dir: V3, seed: number): number {
  let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let sum = 0;
  const weights = [0.5, 0.3, 0.2];
  for (const w of weights) {
    const fx = (rnd() - 0.5) * 7;
    const fy = (rnd() - 0.5) * 7;
    const fz = (rnd() - 0.5) * 7;
    sum += w * Math.sin(dir[0] * fx + dir[1] * fy + dir[2] * fz + rnd() * 6.283);
  }
  return sum;
}

/** The unit-direction lump of a clump: where its surface lies for a direction (radius multiplier). */
export function lumpRadius(dir: V3, seed: number, amp: number): number {
  return 1 + amp * lumpNoise(dir, seed);
}

export interface ClumpSpec {
  c: V3;
  r: V3;
}

/**
 * Places `n` clumps over the shell of an ellipsoid crown (center `c`, radii `R`), golden-angle
 * round it from the bottom to the top, so they overlap and cover it. `size` is each clump's
 * radii at the middle of the shell; `shell` (0 to 1) is how far out their centers sit (low: a
 * packed crown, high: an airy ring); `top` puts the last clump on the crown's crest.
 */
export function scatterClumps(
  rnd: () => number,
  c: V3,
  R: V3,
  n: number,
  size: V3,
  shell: [number, number],
  top = true,
  low = 0.1,
): ClumpSpec[] {
  const out: ClumpSpec[] = [];
  const golden = 2.399963;
  const turn = rnd() * Math.PI * 2;
  const count = top ? n - 1 : n;
  for (let i = 0; i < count; i++) {
    // From `low` to nearly the top of the crown, the rings narrowing with height.
    const f = count === 1 ? 0.5 : i / (count - 1);
    const h = low + (0.88 - low) * f + (rnd() - 0.5) * 0.12;
    const ring = Math.sqrt(Math.max(0, 1 - (h * 2 - 1) ** 2));
    const a = turn + i * golden + (rnd() - 0.5) * 0.5;
    const s = shell[0] + (shell[1] - shell[0]) * rnd();
    const k = (0.82 + rnd() * 0.36) * (0.8 + 0.2 * ring);
    out.push({
      c: [
        c[0] + Math.cos(a) * R[0] * ring * s,
        c[1] - R[1] + h * 2 * R[1],
        c[2] + Math.sin(a) * R[2] * ring * s,
      ],
      r: [size[0] * k, size[1] * k, size[2] * k],
    });
  }
  if (top)
    out.push({ c: [c[0], c[1] + R[1] * 0.62, c[2]], r: [size[0] * 0.95, size[1] * 0.95, size[2] * 0.95] });
  return out;
}

export interface Shell {
  /** One point per `ico(detail)` vertex, on the crown's single lobed surface. */
  pts: V3[];
  /** The surface's own normal at each (from the blended field's gradient). */
  normals: V3[];
}

/**
 * One continuous crown surface. The crown is the smooth union of its lobes (ellipsoids): the
 * field is the soft minimum of each lobe's distance (`blend`: higher is sharper creases), and each
 * vertex of a unit icosphere (`ico(detail)`) from the crown's center `c` is pushed out to where
 * that field crosses zero, plus a little noise (`amp`). Lobes merge with rounded creases: a lumpy,
 * billowy outline on one smooth surface, with no shells passing through each other.
 */
export function lobedShell(
  lobes: readonly ClumpSpec[],
  c: V3,
  seed: number,
  detail: number,
  blend = 16,
  amp = 0.04,
): Shell {
  const field = (x: number, y: number, z: number): number => {
    let sum = 0;
    for (const l of lobes) {
      const k = Math.min(l.r[0], l.r[1], l.r[2]);
      const d = (Math.hypot((x - l.c[0]) / l.r[0], (y - l.c[1]) / l.r[1], (z - l.c[2]) / l.r[2]) - 1) * k;
      sum += Math.exp(-blend * d);
    }
    return -Math.log(sum + 1e-12) / blend;
  };
  let reach = 0.1;
  for (const l of lobes)
    reach = Math.max(reach, Math.hypot(l.c[0] - c[0], l.c[1] - c[1], l.c[2] - c[2]) + Math.max(...l.r));
  const mesh = ico(detail);
  const pts: V3[] = [];
  const normals: V3[] = [];
  for (const d of mesh.verts) {
    let hi = reach * 1.1;
    let t = hi;
    const step = reach / 48;
    while (t > 0.02 && field(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t) > 0) t -= step;
    hi = t + step;
    let lo = t;
    for (let i = 0; i < 9; i++) {
      const m = (lo + hi) / 2;
      if (field(c[0] + d[0] * m, c[1] + d[1] * m, c[2] + d[2] * m) > 0) hi = m;
      else lo = m;
    }
    const r = ((lo + hi) / 2) * (1 + amp * lumpNoise(d, seed));
    const p: V3 = [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];
    pts.push(p);
    const e = 0.012;
    const gx = field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]);
    const gy = field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]);
    const gz = field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e);
    const gl = Math.hypot(gx, gy, gz) || 1;
    normals.push([gx / gl, gy / gl, gz / gl]);
  }
  return { pts, normals };
}

export interface SoftCrown {
  /** Lobes of the crown (ellipsoids) and the crown's heart and radii (where its normals point from). */
  lobes: readonly ClumpSpec[];
  heart: V3;
  radii: V3;
  /** Colors: deep (underneath), base (middle), top (sunlit). */
  deep: number;
  base: number;
  top: number;
  seed: number;
  /** Icosphere subdivisions (1: 80 triangles). */
  detail?: number;
  /** How far a vertex's normal leans from the lobe surface toward the heart's (0 to 1). */
  k?: number;
  /**
   * Leaf cards for the kit material (`ShapeBuilder.kitCard`, leafCard.ts) in place of the
   * shingled leaves: the forest's foliage on a fruit or orchard tree.
   */
  cards?: boolean;
  /**
   * With `cards`: blossom carried by the cards themselves, a share of them in these colors (lighter
   * toward the light), so no beads sit on the crown.
   */
  blossom?: { colors: readonly number[]; share: number };
}

/**
 * A small tree's or a bush's crown into a ShapeBuilder for the kit material, which has no leaf
 * cards: the cards' geometric cousin. Each lobe is a lumpy core in the crown's shade under pointed
 * leaves shingled down it (one triangle each, tips lifted, each its own value from the crown's
 * light: deep below and inside, the base color in the middle, the top color in the sun), so
 * the outline is leafy and the crown has the forest trees' values. `detail` 0 is the light version
 * (orchard rows: octahedron cores, fewer leaves). Returns points on the crown (for beads of fruit
 * and blossom).
 */
export function softCrownInto(s: ShapeBuilder, c: SoftCrown): V3[] {
  const light = (c.detail ?? 1) === 0;
  const rnd = seededLocal(c.seed * 7 + 3);
  const lean = 1 - (c.k ?? 0.8) * 0.6;
  const ramp = (m: number): number => {
    const u = Math.min(1, Math.max(0, m));
    const t = u * u * (3 - 2 * u);
    return t < 0.5 ? mixHex(c.deep, c.base, t * 2) : mixHex(c.base, c.top, (t - 0.5) * 2);
  };
  const lightAt = (p: V3, dirY: number): number => {
    const t = Math.min(1, Math.max(0, (p[1] - (c.heart[1] - c.radii[1])) / (2 * c.radii[1])));
    return 0.6 * (dirY * 0.5 + 0.5) + 0.4 * t;
  };
  const normalAt = (p: V3, own: V3): V3 => {
    const whole = norm3(
      (p[0] - c.heart[0]) / (c.radii[0] * c.radii[0]),
      (p[1] - c.heart[1]) / (c.radii[1] * c.radii[1]),
      (p[2] - c.heart[2]) / (c.radii[2] * c.radii[2]),
    );
    return norm3(
      own[0] * lean + whole[0] * (1 - lean),
      own[1] * lean + whole[1] * (1 - lean) + 0.1,
      own[2] * lean + whole[2] * (1 - lean),
    );
  };
  if (c.cards) {
    let mean = 0;
    for (const l of c.lobes) mean += (l.r[0] + l.r[2]) / 2;
    mean /= Math.max(1, c.lobes.length);
    const brnd = seededLocal(c.seed * 11 + 5);
    // The cores' dark keeps the crown's own hue (a rose-brown under blossom, a green-black under
    // leaves): shade between the sprays, not a dark object inside them.
    const coreDark = c.blossom ? 0x9c6480 : mixHex(c.deep, 0x2c4a48, 0.5);
    const crown: CardCrown = {
      clumps: c.lobes,
      colors: c.lobes.map(() => c.base),
      heart: c.heart,
      radii: c.radii,
      seed: c.seed * 7 + 3,
      // By the lobes' own size, so a crown shrunk by the season sheds.
      perClump: Math.max(4, Math.round((light ? 7 : 11) * Math.pow(mean / 0.25, 1.5))),
      sizeK: light ? 0.6 : 0.54,
      wrap: 1.45,
      lean: 0.4,
      // A touch lifted in the shade: the kit material's light is flatter than the forest's.
      ramp: (_i, m) => {
        const b = c.blossom;
        if (b && brnd() < b.share) {
          // Lighter toward the light, a deeper rose in the shade (never grey).
          const petal = b.colors[Math.floor(brnd() * b.colors.length)]!;
          const u = Math.min(1, Math.max(0, m));
          return u < 0.55
            ? mixHex(petal, 0xcf7fa6, Math.min(0.75, (0.55 - u) * 1.7))
            : mixHex(petal, 0xfff8f1, (u - 0.55) * 1.1);
        }
        return ramp(m * 0.85 + 0.1);
      },
      // The cores are the shade inside the crown, whatever the leaves' color (a blossom crown's
      // cores showed between the cards as smooth lilac balloons up close): deep, toward the dark of
      // boughs and leaf shadow, smaller and lumpier than the forest's.
      coreRamp: (_i, m) => mixHex(ramp(m * 0.5), coreDark, 0.6),
      coreAmp: 0.34,
    };
    // Cards from the top down, then the cores (see `TreeBuilder.leafCrown`: less overdraw).
    const at: V3[] = [];
    for (const card of leafCards(crown).sort((a, b) => b.p[1] - a.p[1])) {
      s.kitCard(card.p, card.n, card.color, card.size);
      at.push(card.p);
    }
    c.lobes.forEach((_, i) => clumpCoreInto(s, crown, i, 0.6, light ? -1 : 0));
    return at;
  }
  const centers: V3[] = [];
  c.lobes.forEach((l, i) => {
    // The core: the shade between the leaves.
    const mesh = light ? OCTA : ico(0);
    const pts: V3[] = [];
    const nrm: V3[] = [];
    const col: number[] = [];
    for (const d of mesh.verts) {
      const m = lumpRadius(d, c.seed * 3 + i * 17, 0.1) * 0.8;
      const p: V3 = [l.c[0] + d[0] * l.r[0] * m, l.c[1] + d[1] * l.r[1] * m, l.c[2] + d[2] * l.r[2] * m];
      const own = norm3(d[0] / l.r[0], d[1] / l.r[1], d[2] / l.r[2]);
      pts.push(p);
      nrm.push(normalAt(p, own));
      col.push(ramp(lightAt(p, own[1]) * 0.45 - 0.04));
    }
    for (const [a, b, d] of mesh.faces)
      s.triNv(pts[a]!, pts[b]!, pts[d]!, nrm[a]!, nrm[b]!, nrm[d]!, col[a]!, col[b]!, col[d]!);
    // The leaves: shingled down the lobe, each one triangle with its own value.
    const rad = (l.r[0] + l.r[2]) / 2;
    // By the lobe's own size (not its share of the crown), so a crown shrunk by the season sheds.
    const n = Math.min(64, Math.max(6, Math.round((light ? 15 : 38) * Math.pow(rad / 0.24, 1.5))));
    const turn = rnd() * 6.283;
    for (let j = 0; j < n; j++) {
      const y = 1 - ((j + 0.5) / n) * 1.6 + (rnd() - 0.5) * 0.1;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = turn + j * 2.399963 + (rnd() - 0.5) * 0.5;
      const d: V3 = [Math.cos(a) * ring, y, Math.sin(a) * ring];
      const push = 0.86 + rnd() * 0.14;
      const p: V3 = [
        l.c[0] + d[0] * l.r[0] * push,
        l.c[1] + d[1] * l.r[1] * push,
        l.c[2] + d[2] * l.r[2] * push,
      ];
      const len = rad * (light ? 0.5 : 0.34) * (0.8 + rnd() * 0.5);
      const jit = rnd();
      const spin = rnd();
      const skew = (rnd() - 0.5) * 1.1;
      let buried = false;
      for (let k = 0; k < c.lobes.length && !buried; k++) {
        if (k === i) continue;
        const o = c.lobes[k]!;
        buried =
          Math.hypot((p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]) < 0.85;
      }
      if (buried) continue;
      if (j % 3 === 0) centers.push(p);
      const own = norm3(d[0] / l.r[0], d[1] / l.r[1], d[2] / l.r[2]);
      const nn = normalAt(p, own);
      // The way a leaf hangs: down along the lobe's surface (any way on its crest), turned a little.
      const dn = -own[1];
      let g = norm3(-own[0] * dn, -1 - own[1] * dn, -own[2] * dn);
      if (own[1] > 0.9) g = norm3(Math.cos(spin * 6.283), -own[1] * 0.2, Math.sin(spin * 6.283));
      const side = norm3(
        own[1] * g[2] - own[2] * g[1],
        own[2] * g[0] - own[0] * g[2],
        own[0] * g[1] - own[1] * g[0],
      );
      const ca = Math.cos(skew);
      const sa = Math.sin(skew);
      const dir: V3 = [g[0] * ca + side[0] * sa, g[1] * ca + side[1] * sa, g[2] * ca + side[2] * sa];
      const across: V3 = [side[0] * ca - g[0] * sa, side[1] * ca - g[1] * sa, side[2] * ca - g[2] * sa];
      const m = lightAt(p, own[1]) * 0.9 + (push - 0.93) * 1.5 + (jit - 0.5) * 0.34;
      const w = len * 0.55;
      s.triNv(
        [
          p[0] - across[0] * w - dir[0] * len * 0.4,
          p[1] - across[1] * w - dir[1] * len * 0.4,
          p[2] - across[2] * w - dir[2] * len * 0.4,
        ],
        [
          p[0] + across[0] * w - dir[0] * len * 0.4,
          p[1] + across[1] * w - dir[1] * len * 0.4,
          p[2] + across[2] * w - dir[2] * len * 0.4,
        ],
        [
          p[0] + dir[0] * len * 0.6 + own[0] * len * 0.2,
          p[1] + dir[1] * len * 0.6 + own[1] * len * 0.2,
          p[2] + dir[2] * len * 0.6 + own[2] * len * 0.2,
        ],
        nn,
        nn,
        nn,
        ramp(m),
        ramp(m),
        ramp(m + 0.12),
        own,
      );
    }
  });
  return centers;
}

// Clump foliage. A crown is a few separate clumps on the tree's boughs, each a small dark core
// (the shade inside the leaves) under leaf cards: quads the crown material turns to the camera and
// cuts to a cluster of leaves, lit by a normal that leans from the clump's own surface toward the
// whole crown's. Cards on a clump's top are light and warm, those underneath cool and deep, so every
// clump has a lit top and a shaded belly, and the gaps between clumps show the dark cores and the
// boughs: the value structure of a model-railway tree, with a leafy outline at any angle.

export interface LeafCard {
  /** The card's center and its shading normal. */
  p: V3;
  n: V3;
  /** Half its width (world units). */
  size: number;
  color: number;
  /** Its place in the thinning order (0 first to stay, 1 first to fall). */
  roll: number;
  /** The clump it grows on. */
  clump: number;
}

export interface CardCrown {
  clumps: readonly ClumpSpec[];
  /** Each clump's own leaf color. */
  colors: readonly number[];
  /** Which clumps are blossom (the crown material paints petals by their own rule). */
  petals?: readonly boolean[];
  /** The crown's heart and radii (the light it shares). */
  heart: V3;
  radii: V3;
  seed: number;
  /** Cards on a clump of the mean size, and a card's half width as a share of its clump's radius. */
  perClump: number;
  sizeK: number;
  /** How far a card's normal leans from its clump's surface toward the crown's (0 to 1). */
  lean?: number;
  /** How far below a clump's middle cards grow (1: none underneath, 2: all the way round). */
  wrap?: number;
  /** A color for clump `i` at a light level, where the crown has its own ramp (fruit trees' looks). */
  ramp?: (i: number, m: number) => number;
  /** The cores' own color at a light level (else `ramp`), and how lumpy they are (0.12). */
  coreRamp?: (i: number, m: number) => number;
  coreAmp?: number;
}

/** The cool shade inside a crown (a blue green that is still a color), and the lemon light on top. */
export const LEAF_DEEP = 0x2c6a62;
export const LEAF_SUN = 0xe6ee86;

/** A leaf color at a light level (0 in the crown's shade, 0.5 its own color, 1 full sun). */
export function leafRamp(base: number, m: number): number {
  // An S curve: the shade and the light pull apart, so a crown reads in three values, not one.
  const u = Math.min(1, Math.max(0, m));
  const t = u * u * (3 - 2 * u);
  return t < 0.5
    ? mixHex(mixHex(base, LEAF_DEEP, 0.66), base, t * 2)
    : mixHex(base, mixHex(base, LEAF_SUN, 0.52), (t - 0.5) * 2);
}

function norm3(x: number, y: number, z: number): V3 {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** How a point takes the crown's light: its clump's side (up is lit), its height and how far out. */
function crownLight(c: CardCrown, p: V3, dirY: number): number {
  const t = Math.min(1, Math.max(0, (p[1] - (c.heart[1] - c.radii[1])) / (2 * c.radii[1])));
  const out = Math.min(
    1,
    Math.hypot(
      (p[0] - c.heart[0]) / c.radii[0],
      (p[1] - c.heart[1]) / c.radii[1],
      (p[2] - c.heart[2]) / c.radii[2],
    ),
  );
  return 0.5 * (dirY * 0.5 + 0.5) + 0.38 * t + 0.12 * out;
}

/** The leaf cards of a crown, the same at any thinning (a card's `roll` says when it falls). */
export function leafCards(c: CardCrown): LeafCard[] {
  const rnd = seededLocal(c.seed);
  const cards: LeafCard[] = [];
  const lean = c.lean ?? 0.3;
  const wrap = c.wrap ?? 1.7;
  let mean = 0;
  for (const cl of c.clumps) mean += (cl.r[0] + cl.r[2]) / 2;
  mean /= Math.max(1, c.clumps.length);
  // Each pad's level: its height in the crown, a little for standing out from the heart, and a
  // step of its own so neighbors differ.
  const prnd = seededLocal(c.seed + 91);
  const padLevel = c.clumps.map((cl) => {
    const t = Math.min(1, Math.max(0, (cl.c[1] - (c.heart[1] - c.radii[1])) / (2 * c.radii[1])));
    const out = Math.min(
      1,
      Math.hypot((cl.c[0] - c.heart[0]) / c.radii[0], (cl.c[2] - c.heart[2]) / c.radii[2]),
    );
    return Math.min(1, Math.max(0, 0.75 * t + 0.2 * out + (prnd() - 0.5) * 0.24));
  });
  c.clumps.forEach((cl, i) => {
    const rad = (cl.r[0] + cl.r[2]) / 2;
    const n = Math.max(3, Math.round(c.perClump * Math.pow(rad / mean, 1.6)));
    const turn = rnd() * 6.283;
    for (let j = 0; j < n; j++) {
      const y = 1 - ((j + 0.5) / n) * wrap + (rnd() - 0.5) * 0.12;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = turn + j * 2.399963 + (rnd() - 0.5) * 0.4;
      const d: V3 = [Math.cos(a) * ring, y, Math.sin(a) * ring];
      const push = 0.8 + rnd() * 0.42;
      const p: V3 = [
        cl.c[0] + d[0] * cl.r[0] * push,
        cl.c[1] + d[1] * cl.r[1] * push,
        cl.c[2] + d[2] * cl.r[2] * push,
      ];
      const size = c.sizeK * rad * (0.82 + rnd() * 0.36);
      const jitter = rnd();
      const roll = rnd();
      // A card buried in a neighbor clump is never seen: skip it (after its rolls, so the rest stay).
      let buried = false;
      for (let k = 0; k < c.clumps.length && !buried; k++) {
        if (k === i) continue;
        const o = c.clumps[k]!;
        buried =
          Math.hypot((p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]) < 0.72;
      }
      if (buried) continue;
      const own = norm3(d[0] / cl.r[0], d[1] / cl.r[1], d[2] / cl.r[2]);
      const whole = norm3(
        (p[0] - c.heart[0]) / (c.radii[0] * c.radii[0]),
        (p[1] - c.heart[1]) / (c.radii[1] * c.radii[1]),
        (p[2] - c.heart[2]) / (c.radii[2] * c.radii[2]),
      );
      const nrm = norm3(
        own[0] * (1 - lean) + whole[0] * lean,
        own[1] * (1 - lean) + whole[1] * lean + 0.12,
        own[2] * (1 - lean) + whole[2] * lean,
      );
      // Cards standing proud of the clump catch more light than those lying close to its core,
      // and each card has its own luck with the sun: light, middle and shaded leaves side by side.
      // Value by the pad first (P5B round two: big shapes before leaves): a pad's place in the crown
      // sets its level (high and outer pads light, low and inner ones deep), its own top is clearly
      // lighter than its sides and its belly, and a card's own luck is only a whisper.
      const top = Math.min(1, Math.max(0, (own[1] + 0.25) / 0.95));
      const m =
        0.08 +
        0.4 * padLevel[i]! +
        0.5 * top * top * (3 - 2 * top) +
        (push - 1.0) * 0.35 +
        (jitter - 0.5) * 0.1;
      cards.push({
        p,
        n: nrm,
        size,
        color: c.ramp ? c.ramp(i, m) : leafRamp(c.colors[i]!, m),
        roll,
        clump: i,
      });
    }
  });
  return cards;
}

/**
 * A clump's dark core into `s`: a lumpy icosphere (`detail` 0: 20 triangles; -1: an
 * octahedron, 8, for the far level, where the cards hide its corners) at `k` of the
 * clump's size, in the shade of its leaf color, a little lighter on top, smooth-shaded with the
 * crown's light. `lit` takes the color each vertex has in that light with no leaves over it, which the
 * crown material brings up as a crown sheds its cards with distance.
 */
export function clumpCoreInto(
  s: ShapeBuilder,
  c: CardCrown,
  i: number,
  k: number,
  detail: number,
  lit?: number[],
): void {
  const cl = c.clumps[i]!;
  const mesh = detail < 0 ? OCTA : ico(detail);
  const lean = c.lean ?? 0.3;
  const pts: V3[] = [];
  const nrm: V3[] = [];
  const col: number[] = [];
  const sun: number[] = [];
  for (const d of mesh.verts) {
    const m = lumpRadius(d, c.seed * 3 + i * 17, c.coreAmp ?? 0.12) * k;
    const p: V3 = [cl.c[0] + d[0] * cl.r[0] * m, cl.c[1] + d[1] * cl.r[1] * m, cl.c[2] + d[2] * cl.r[2] * m];
    const own = norm3(d[0] / cl.r[0], d[1] / cl.r[1], d[2] / cl.r[2]);
    const whole = norm3(
      (p[0] - c.heart[0]) / (c.radii[0] * c.radii[0]),
      (p[1] - c.heart[1]) / (c.radii[1] * c.radii[1]),
      (p[2] - c.heart[2]) / (c.radii[2] * c.radii[2]),
    );
    pts.push(p);
    nrm.push(
      norm3(
        own[0] * (1 - lean) + whole[0] * lean,
        own[1] * (1 - lean) + whole[1] * lean,
        own[2] * (1 - lean) + whole[2] * lean,
      ),
    );
    // The core is the shade between the leaves: about a third down the ramp from the cards over it.
    const full = crownLight(c, p, own[1]);
    const lv = full * 0.42 - 0.1;
    const coreRamp = c.coreRamp ?? c.ramp;
    col.push(coreRamp ? coreRamp(i, lv) : leafRamp(c.colors[i]!, lv));
    if (lit) sun.push(c.ramp ? c.ramp(i, full * 1.05 - 0.12) : leafRamp(c.colors[i]!, full * 1.05 - 0.12));
  }
  for (const [a, b, d] of mesh.faces) {
    s.triNv(pts[a]!, pts[b]!, pts[d]!, nrm[a]!, nrm[b]!, nrm[d]!, col[a]!, col[b]!, col[d]!);
    lit?.push(sun[a]!, sun[b]!, sun[d]!);
  }
}

/**
 * A clump from afar into `s`: a squashed five-sided gem (10 triangles) with a lit crest, its leaves'
 * own color round the middle and its shade underneath, smooth-shaded with the crown's light. A crown
 * of these keeps its pads, its creases and its outline at a distance where a leaf is under a pixel.
 * `round` gives it a shoulder (20 triangles), for a small crown of a few big clumps, which without it
 * would come to a point for each.
 */
export function farClumpInto(
  s: ShapeBuilder,
  c: CardCrown,
  i: number,
  k: number,
  turn: number,
  round = false,
): void {
  const cl = c.clumps[i]!;
  const lean = c.lean ?? 0.3;
  const at = (dx: number, dy: number, dz: number): { p: V3; n: V3; hex: number } => {
    const p: V3 = [cl.c[0] + dx * cl.r[0] * k, cl.c[1] + dy * cl.r[1] * k, cl.c[2] + dz * cl.r[2] * k];
    const own = norm3(dx / cl.r[0], (dy + 0.12) / cl.r[1], dz / cl.r[2]);
    const whole = norm3(
      (p[0] - c.heart[0]) / (c.radii[0] * c.radii[0]),
      (p[1] - c.heart[1]) / (c.radii[1] * c.radii[1]),
      (p[2] - c.heart[2]) / (c.radii[2] * c.radii[2]),
    );
    const n = norm3(
      own[0] * (1 - lean) + whole[0] * lean,
      own[1] * (1 - lean) + whole[1] * lean,
      own[2] * (1 - lean) + whole[2] * lean,
    );
    const lit = crownLight(c, p, own[1]) * 1.12 - 0.16;
    return { p, n, hex: c.ramp ? c.ramp(i, lit) : leafRamp(c.colors[i]!, lit) };
  };
  const crest = at(0, 0.94, 0);
  const belly = at(0, -0.8, 0);
  const ringAt = (y: number, r: number, off: number): ReturnType<typeof at>[] =>
    Array.from({ length: 5 }, (_, j) => {
      const a = turn + ((j + off) / 5) * Math.PI * 2;
      return at(Math.cos(a) * r, y, Math.sin(a) * r);
    });
  const ring = ringAt(-0.12, 1, 0);
  const shoulder = round ? ringAt(0.55, 0.74, 0.5) : ring;
  ring.forEach((a, j) => {
    const b = ring[(j + 1) % 5]!;
    s.triNv(b.p, a.p, belly.p, b.n, a.n, belly.n, b.hex, a.hex, belly.hex);
    const [u, v] = [shoulder[j]!, shoulder[(j + 1) % 5]!];
    s.triNv(u.p, v.p, crest.p, u.n, v.n, crest.n, u.hex, v.hex, crest.hex);
    if (!round) return;
    s.triNv(a.p, b.p, u.p, a.n, b.n, u.n, a.hex, b.hex, u.hex);
    s.triNv(b.p, v.p, u.p, b.n, v.n, u.n, b.hex, v.hex, u.hex);
  });
}

/**
 * One lobe of a crown in the crown material: a rounded mass of leaf at `c` with radii `r`, its place in
 * the crown's light and its leaves' own color.
 */
export interface Lobe extends ClumpSpec {
  /** How much light its place gives it: 0 low and deep inside, 1 on the crest. */
  level: number;
  color: number;
  /** A mass of blossom over the leaves: its shade goes violet and its light white. */
  petal?: boolean;
}

/** A spray of leaves on a lobe: its middle, the way out of the crown there, and its half width. */
export interface LeafSpray {
  p: V3;
  n: V3;
  size: number;
  lobe: number;
}

export interface SprayStyle {
  /** Sprays on a lobe of the crown's mean size, and a spray's half width as a share of its lobe's radius. */
  per: number;
  size: number;
  /** How far down a lobe they grow: 1 its upper half alone, 2 all the way round. */
  wrap?: number;
  /** How far off the lobe's surface they stand (a share of its radius), at most. */
  loose?: number;
}

/** The way out of a crown at a point: `lean` of the way from its lobe's own surface to the whole crown's. */
export function crownNormal(p: V3, lobe: ClumpSpec, heart: V3, radii: V3, lean: number): V3 {
  const own = norm3(
    (p[0] - lobe.c[0]) / (lobe.r[0] * lobe.r[0]),
    (p[1] - lobe.c[1]) / (lobe.r[1] * lobe.r[1]),
    (p[2] - lobe.c[2]) / (lobe.r[2] * lobe.r[2]),
  );
  const whole = norm3(
    (p[0] - heart[0]) / (radii[0] * radii[0]),
    (p[1] - heart[1]) / (radii[1] * radii[1]),
    (p[2] - heart[2]) / (radii[2] * radii[2]),
  );
  return norm3(
    own[0] * (1 - lean) + whole[0] * lean,
    own[1] * (1 - lean) + whole[1] * lean,
    own[2] * (1 - lean) + whole[2] * lean,
  );
}

/** The sprays of leaves hung over a crown's lobes, golden-angle round each from its crest down. */
export function leafSprays(
  lobes: readonly ClumpSpec[],
  heart: V3,
  radii: V3,
  seed: number,
  style: SprayStyle,
): LeafSpray[] {
  const rnd = seededLocal(seed);
  const wrap = style.wrap ?? 1.7;
  const loose = style.loose ?? 0.2;
  const size = (l: ClumpSpec): number => (l.r[0] + l.r[1] + l.r[2]) / 3;
  let mean = 0;
  for (const l of lobes) mean += size(l) / Math.max(1, lobes.length);
  const out: LeafSpray[] = [];
  lobes.forEach((l, i) => {
    const rad = size(l);
    const n = Math.max(5, Math.round(style.per * Math.pow(rad / mean, 1.7)));
    const turn = rnd() * 6.283;
    for (let j = 0; j < n; j++) {
      const y = 1 - ((j + 0.5) / n) * wrap + (rnd() - 0.5) * 0.1;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = turn + j * 2.399963 + (rnd() - 0.5) * 0.4;
      const push = 0.86 + rnd() * loose;
      const k = 0.84 + rnd() * 0.34;
      const p: V3 = [
        l.c[0] + Math.cos(a) * ring * l.r[0] * push,
        l.c[1] + y * l.r[1] * push,
        l.c[2] + Math.sin(a) * ring * l.r[2] * push,
      ];
      // One buried in a neighbor is never seen (left out after its rolls, so the rest stay put).
      const buried = lobes.some(
        (o, q) =>
          q !== i &&
          Math.hypot((p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]) < 0.74,
      );
      if (buried) continue;
      out.push({ p, n: crownNormal(p, l, heart, radii, 0.35), size: style.size * rad * k, lobe: i });
    }
  });
  return out;
}

/** An octahedron: the far level's clump core. */
const OCTA: IcoMesh = {
  verts: [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, -1, 0],
  ],
  faces: [
    [0, 2, 1],
    [0, 3, 2],
    [0, 4, 3],
    [0, 1, 4],
    [5, 1, 2],
    [5, 2, 3],
    [5, 3, 4],
    [5, 4, 1],
  ],
};

/** A small seeded stream of its own (mulberry32), so a crown's cards do not disturb the kit's rolls. */
function seededLocal(seed: number): () => number {
  let a = (Math.floor(seed) ^ 0x51ed270b) >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
