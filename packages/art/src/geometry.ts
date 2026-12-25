import { fromHsl, mix, toHsl } from './colorMath';
import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute } from 'three';
import { SURFACE } from './surface';

export type V3 = [number, number, number];

/** The level of detail a builder draws (`KitBuildOptions.lod`). */
export type Lod = 'high' | 'low';

/**
 * How `build()` bakes vertex ambient occlusion. `classic` is the C2 bake every kit had (a
 * contact band scaled to the piece's height and a top-lit gradient), kept for trees, nature and
 * props; `kit` is the Painted Miniature bake for buildings: about a quarter darker at the foot of a
 * wall, fading out by 0.85 tiles up, darker under jetties, deep eaves and in inner corners (the
 * builder's occluders), never on roofs or lit panes.
 */
export type AoBake = 'classic' | 'kit';

/** A soft box of shade: vertices inside darken by `k`, fading over `soft` outside it. */
interface Occluder {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  k: number;
  soft: number;
}

/** Surface ids (surface.ts) that are roofs: the kit bake never darkens them. */
const ROOF_SURFACES = new Set([5, 6, 7, 14]);

/** A hash in [0, 1) of a few integers, for jitter that depends only on where a face is. */
export function hash4(a: number, b: number, c: number, d: number): number {
  let h =
    (Math.imul(a | 0, 73856093) ^
      Math.imul(b | 0, 19349663) ^
      Math.imul(c | 0, 83492791) ^
      Math.imul(d | 0, 668265263)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const tmpColor = new Color();
/** Linear colors by hex, so the sRGB conversion runs once per color. */
const linearCache = new Map<number, [number, number, number]>();
const hsl = { h: 0, s: 0, l: 0 };

/** A hex color in the linear light the vertex colors are kept in (converted once per color). */
export function linearOf(hex: number): readonly [number, number, number] {
  let rgb = linearCache.get(hex);
  if (!rgb) {
    tmpColor.setHex(hex);
    rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
    linearCache.set(hex, rgb);
  }
  return rgb;
}

/** A small deterministic generator (mulberry32). Same seed, same sequence, on every laptop. */
export function seeded(seed: number): () => number {
  let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A gentle hue and lightness nudge for variety; `amount` 1 is about plus or minus 4 percent. */
export function vary(hex: number, rnd: () => number, amount = 1): number {
  toHsl(hex, hsl);
  const h = hsl.h + (rnd() - 0.5) * 0.03 * amount;
  const l = Math.min(1, Math.max(0, hsl.l + (rnd() - 0.5) * 0.08 * amount));
  return fromHsl((h + 1) % 1, hsl.s, l);
}

/** Mix two colors; t 0 is `a`, 1 is `b`. */
export function mixHex(a: number, b: number, t: number): number {
  return mix(a, b, t);
}

/**
 * Something that grows in a kit (`ShapeBuilder.plant`). A kit says what is planted in it and where, and
 * draws only what is made: the pot, the stakes, the soil. Whoever shows the kit draws the plant itself, in
 * the woods' own material, so a garden's tree is grown as a hillside's is (the client's render/planting.ts).
 */
export interface Planted {
  /** The plant's own kit (`kits/fruitTrees.ts`, `kits/hedges.ts`, `kits/climbers.ts`). */
  id: string;
  at: V3;
  /** Its turn about +y (radians), and its size beside a common one of its kind. */
  yaw: number;
  size: number;
  /** Its own dice: which of its kind's shapes it is, unless the kit says which. */
  seed: number;
  shape?: number;
  /** A length of hedge drawn out (or in) along its own x, to meet its neighbors. */
  stretch?: number;
}

/** A flower, an herb or a leafy vegetable of the plant sheet (herbs.ts), as a kit sows it (`ShapeBuilder.sow`). */
export interface Sown {
  herb: string;
  /** Which of its cells: a red one or a white one (`HERB_SHAPES`). */
  shape: number;
  at: V3;
  /** Its size beside a full-grown one, and its own dice. */
  size: number;
  seed: number;
}

/** What grows in a kit, beside its geometry. */
export interface Planting {
  readonly woody: readonly Planted[];
  readonly sown: readonly Sown[];
}

const NOTHING: Planting = { woody: [], sown: [] };

/** What grows in a kit's geometry (`ShapeBuilder.build` hands it on). */
export function plantingOf(g: BufferGeometry): Planting {
  return (g.userData.planting as Planting | undefined) ?? NOTHING;
}

/** Gives a geometry what grows in it (a merge of several has what grew in each). */
export function setPlanting(g: BufferGeometry, planting: Planting): BufferGeometry {
  if (planting.woody.length || planting.sown.length) g.userData.planting = planting;
  else delete g.userData.planting;
  return g;
}

/**
 * Accumulates flat-shaded, vertex-colored triangles and emits one non-indexed geometry.
 * Faces take an outward hint and flip themselves if needed, so winding mistakes cannot
 * produce inside-out pieces. Every geometry carries a `glow` attribute (1 on panes and flames),
 * a `surface` attribute (the surface id of each face, surface.ts; 0, plain, unless set) and
 * baked vertex ambient occlusion (darker at the base and on undersides, lighter on top).
 */
/**
 * Pass as a blob's `rnd` (with no wobble it is never drawn from) to keep a small blob on the
 * flowers' surface a plain blob: a garland's bead or a petal on the ground, not a bloom on a stem.
 */
export const PLAIN_BLOB = (): number => 0;

export class ShapeBuilder {
  // Vertex data in growable typed arrays (`n` vertices of `cap`), so drawing a face is a few
  // stores and `build()` hands the arrays over without copying them into new ones.
  private n = 0;
  private cap = 0;
  private positions = new Float32Array(0);
  private normals = new Float32Array(0);
  private colors = new Float32Array(0);
  private glows = new Float32Array(0);
  private surfaces = new Uint8Array(0);

  private reserve(add: number): void {
    if (this.n + add <= this.cap) return;
    let cap = Math.max(1536, this.cap * 2);
    while (cap < this.n + add) cap *= 2;
    const grow = <T extends Float32Array | Uint8Array>(a: T, k: number, make: (len: number) => T): T => {
      const b = make(cap * k);
      b.set(a.subarray(0, this.n * k));
      return b;
    };
    this.positions = grow(this.positions, 3, (l) => new Float32Array(l));
    this.normals = grow(this.normals, 3, (l) => new Float32Array(l));
    this.colors = grow(this.colors, 3, (l) => new Float32Array(l));
    this.glows = grow(this.glows, 1, (l) => new Float32Array(l));
    this.surfaces = grow(this.surfaces, 1, (l) => new Uint8Array(l));
    this.cap = cap;
  }
  private glowValue = 0;
  private surfaceValue = 0;
  /**
   * Muting at the low level. `soft` sections (decoration) drop everything but the far versions
   * of structural parts (`essential`); `hard` sections (near-only detail) drop everything.
   */
  private soft = 0;
  private hard = 0;
  private jitterValue = 0;
  /** A face's jitter factor while `quad` draws its two triangles (NaN when unset). */
  private faceK = Number.NaN;
  private readonly occluders: Occluder[] = [];
  private woody: Planted[] = [];
  private sown: Sown[] = [];
  /** The level this builder draws. Parts read it to draw their far version. */
  readonly lod: Lod;
  /** The vertex AO `build()` bakes by default. */
  readonly bake: AoBake;

  constructor(lod: Lod = 'high', bake: AoBake = 'classic') {
    this.lod = lod;
    this.bake = bake;
  }

  /** Drawing for an eye at the doorstep: parts add what only shows there (never drawing from a random stream). */
  close = false;

  /** True when drawing the far level. */
  get low(): boolean {
    return this.lod === 'low';
  }

  /** True while faces are being dropped (inside `detail` or `nearOnly` at the low level). */
  get silent(): boolean {
    return this.soft > 0 || this.hard > 0;
  }

  /**
   * decoration. At the high level `fn` draws as usual; at the low level it runs with its faces
   * dropped, so every random draw inside happens exactly as at the high level and whatever is built
   * afterwards keeps its colors and choices: the swap never pops. Structural parts inside (walls,
   * roofs, chimneys, windows and doors) still draw their far versions (`essential`).
   */
  detail(fn: () => void): this {
    if (!this.low) {
      fn();
      return this;
    }
    this.soft++;
    try {
      fn();
    } finally {
      this.soft--;
    }
    return this;
  }

  /** Near-only detail: like `detail`, but nothing inside draws at the low level. */
  nearOnly(fn: () => void): this {
    if (!this.low) {
      fn();
      return this;
    }
    this.hard++;
    try {
      fn();
    } finally {
      this.hard--;
    }
    return this;
  }

  /** The far version of a structural part: it draws even inside `detail` (not `nearOnly`). */
  essential(fn: () => void): this {
    if (!this.low || this.soft === 0) {
      fn();
      return this;
    }
    const soft = this.soft;
    this.soft = 0;
    try {
      fn();
    } finally {
      this.soft = soft;
    }
    return this;
  }

  /**
   * A part with two versions: `near` at the high level; at the low level `near` runs silently
   * (the same random draws) and `far` draws instead, as an essential part. `far` must not draw from
   * a random stream.
   */
  levels(near: () => void, far: () => void): this {
    if (!this.low) {
      near();
      return this;
    }
    this.nearOnly(near);
    this.essential(far);
    return this;
  }

  /**
   * Clutter with a stand-in. At the high level `fn` draws into this builder; at the low level it
   * draws into a scratch builder (the same random draws) and this one gets a single box over what it
   * drew, in its average color: a log pile or a crate stack far off is a block of the right size and
   * tint. Nothing is drawn while silent.
   */
  proxy(fn: (s: ShapeBuilder) => void): this {
    if (!this.low) {
      fn(this);
      return this;
    }
    const t = new ShapeBuilder('high', this.bake);
    fn(t);
    if (this.silent || t.n === 0) return this;
    let x0 = Infinity;
    let y0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let z1 = -Infinity;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let v = 0; v < t.n; v++) {
      const x = t.positions[v * 3]!;
      const y = t.positions[v * 3 + 1]!;
      const z = t.positions[v * 3 + 2]!;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      z1 = Math.max(z1, z);
      // Coded glass has no color of its own (`coded`): a mid gray stands for it.
      const coded = t.colors[v * 3]! > 1.5;
      r += coded ? 0.2 : t.colors[v * 3]!;
      g += coded ? 0.2 : t.colors[v * 3 + 1]!;
      b += coded ? 0.2 : t.colors[v * 3 + 2]!;
    }
    // Back from linear to a hex color, so `box` takes it like any other.
    tmpColor.setRGB(r / t.n, g / t.n, b / t.n);
    const hex = tmpColor.getHex();
    const k = 0.92;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    return this.box(
      cx - ((x1 - x0) / 2) * k,
      y0,
      cz - ((z1 - z0) / 2) * k,
      cx + ((x1 - x0) / 2) * k,
      y0 + (y1 - y0) * k,
      cz + ((z1 - z0) / 2) * k,
      hex,
    );
  }

  /** True when a primitive of these extents is dropped at the low level: largest under 0.16
   * tiles, or middle under 0.045 (knobs, pots, rails, pickets). */
  isMinor(a: number, b: number, c: number): boolean {
    if (!this.low) return false;
    const x = Math.abs(a);
    const y = Math.abs(b);
    const z = Math.abs(c);
    const hi = Math.max(x, y, z);
    const mid = x + y + z - hi - Math.min(x, y, z);
    // Long posts and beams stay a little thinner than short pieces, so roofs keep their supports.
    return hi < 0.16 || mid < (hi > 0.45 ? 0.03 : 0.045);
  }

  /** Runs a primitive, silently when it is minor at the low level (its random draws still run). */
  private minor(a: number, b: number, c: number, fn: () => void): this {
    if (this.isMinor(a, b, c)) return this.nearOnly(fn);
    fn();
    return this;
  }

  /**
   * Per-face color jitter for the following faces, hashed from each face's position and surface
   * (about plus or minus `amount` in brightness), so the near and far levels paint a wall alike.
   */
  jitter(amount: number): this {
    this.jitterValue = amount;
    return this;
  }

  /**
   * A soft box of baked shade (the kit bake): vertices inside darken by `k` (0.2 is a fifth),
   * fading to nothing `soft` tiles outside. For under jetties and porches, inner corners and party walls.
   */
  occlude(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    k: number,
    soft = 0.2,
  ): this {
    this.occluders.push({
      x0: Math.min(x0, x1),
      y0: Math.min(y0, y1),
      z0: Math.min(z0, z1),
      x1: Math.max(x0, x1),
      y1: Math.max(y0, y1),
      z1: Math.max(z0, z1),
      k,
      soft,
    });
    return this;
  }

  /** The glow the following faces get, so a helper can restore it when done. */
  get glowNow(): number {
    return this.glowValue;
  }

  /** Sets the glow written for the following faces (1 for window panes and flames). */
  glow(value: number): this {
    this.glowValue = value;
    return this;
  }

  /**
   * Sets the surface id (`SURFACE` in surface.ts: brick, slate, thatch, ...) written for the
   * following faces, like `glow`. Faces before any call are plain (0).
   */
  surface(id: number): this {
    this.surfaceValue = id;
    return this;
  }

  /** The surface id the following faces get, so a helper can restore it when done. */
  get currentSurface(): number {
    return this.surfaceValue;
  }

  /** The surface id the following faces are written with (see `surface`); as `currentSurface`. */
  get surfaceId(): number {
    return this.surfaceValue;
  }

  /** Triangle count so far. */
  get triangles(): number {
    return this.n / 3;
  }

  /**
   * A triangle with a given shading normal on all three corners (so it shades as part of a soft
   * mass, not by its facet) and a color at each corner. The winding turns to face `face` (the
   * normal when omitted). For brush dabs (`dabs.ts`). Jitter does not apply.
   */
  triN(a: V3, b: V3, c: V3, n: V3, ha: number, hb = ha, hc = ha, face: V3 = n): this {
    if (this.silent) return this;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    if (fx * fx + fy * fy + fz * fz === 0) return this;
    let cb = hb;
    let cc = hc;
    if (fx * face[0] + fy * face[1] + fz * face[2] < 0) {
      [b, c] = [c, b];
      [cb, cc] = [cc, cb];
    }
    const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    this.reserve(3);
    const v = this.n;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a : i === 1 ? b : c;
      const hex = i === 0 ? ha : i === 1 ? cb : cc;
      let rgb = linearCache.get(hex);
      if (!rgb) {
        tmpColor.setHex(hex);
        rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
        linearCache.set(hex, rgb);
      }
      const o = (v + i) * 3;
      this.positions[o] = p[0];
      this.positions[o + 1] = p[1];
      this.positions[o + 2] = p[2];
      this.normals[o] = n[0] / l;
      this.normals[o + 1] = n[1] / l;
      this.normals[o + 2] = n[2] / l;
      this.colors[o] = rgb[0];
      this.colors[o + 1] = rgb[1];
      this.colors[o + 2] = rgb[2];
      this.glows[v + i] = this.glowValue;
      this.surfaces[v + i] = this.surfaceValue;
    }
    this.n = v + 3;
    return this;
  }

  /**
   * `triN` with a color and a glow at each corner: a light that falls off across a pane, a flame
   * brighter in its belly than at its wick.
   */
  triG(
    a: V3,
    b: V3,
    c: V3,
    n: V3,
    hex: readonly [number, number, number],
    glow: readonly [number, number, number],
  ): this {
    const v = this.n;
    this.triN(a, b, c, n, hex[0], hex[1], hex[2]);
    if (this.n === v) return this;
    // `triN` may have turned the winding: the second corner says which way.
    const o = (v + 1) * 3;
    const kept =
      this.positions[o] === Math.fround(b[0]) &&
      this.positions[o + 1] === Math.fround(b[1]) &&
      this.positions[o + 2] === Math.fround(b[2]);
    this.glows[v] = glow[0];
    this.glows[v + 1] = kept ? glow[1] : glow[2];
    this.glows[v + 2] = kept ? glow[2] : glow[1];
    return this;
  }

  /**
   * A quad in one color under one shading normal, each corner at its own brightness (`k`: 1 is the
   * color itself, 0.9 a shade down, as a hex scaled channel by channel would be): a wash that fades
   * across a face. One color is converted whatever the corners, so a roof of hundreds of these costs
   * what one tint does. The winding turns to face `n`. Jitter does not apply.
   */
  quadK(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    n: V3,
    hex: number,
    ka: number,
    kb: number,
    kc: number,
    kd: number,
  ): this {
    if (this.silent) return this;
    let rgb = linearCache.get(hex);
    if (!rgb) {
      tmpColor.setHex(hex);
      rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
      linearCache.set(hex, rgb);
    }
    const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    const nx = n[0] / l;
    const ny = n[1] / l;
    const nz = n[2] / l;
    this.reserve(6);
    for (let t = 0; t < 2; t++) {
      let q = t === 0 ? b : c;
      let r = t === 0 ? c : d;
      let kq = t === 0 ? kb : kc;
      let kr = t === 0 ? kc : kd;
      const ux = q[0] - a[0];
      const uy = q[1] - a[1];
      const uz = q[2] - a[2];
      const vx = r[0] - a[0];
      const vy = r[1] - a[1];
      const vz = r[2] - a[2];
      const fx = uy * vz - uz * vy;
      const fy = uz * vx - ux * vz;
      const fz = ux * vy - uy * vx;
      if (fx * fx + fy * fy + fz * fz === 0) continue;
      if (fx * nx + fy * ny + fz * nz < 0) {
        [q, r] = [r, q];
        [kq, kr] = [kr, kq];
      }
      const v = this.n;
      for (let i = 0; i < 3; i++) {
        const p = i === 0 ? a : i === 1 ? q : r;
        const k = i === 0 ? ka : i === 1 ? kq : kr;
        // A channel scaled by k in sRGB is scaled by about k to the 2.2 in the linear light we keep.
        const g = k * k * (0.8 + 0.2 * k);
        const o = (v + i) * 3;
        this.positions[o] = p[0];
        this.positions[o + 1] = p[1];
        this.positions[o + 2] = p[2];
        this.normals[o] = nx;
        this.normals[o + 1] = ny;
        this.normals[o + 2] = nz;
        this.colors[o] = Math.min(1, rgb[0] * g);
        this.colors[o + 1] = Math.min(1, rgb[1] * g);
        this.colors[o + 2] = Math.min(1, rgb[2] * g);
        this.glows[v + i] = this.glowValue;
        this.surfaces[v + i] = this.surfaceValue;
      }
      this.n = v + 3;
    }
    return this;
  }

  /** Draws `fn` and turns all of it about the upright through (x, z) by `angle` (radians, x toward -z). */
  swung(x: number, z: number, angle: number, fn: () => void): this {
    const from = this.n;
    fn();
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const turn = (a: Float32Array, v: number, ox: number, oz: number): void => {
      const px = a[v * 3]! - ox;
      const pz = a[v * 3 + 2]! - oz;
      a[v * 3] = ox + px * c + pz * sn;
      a[v * 3 + 2] = oz - px * sn + pz * c;
    };
    for (let v = from; v < this.n; v++) {
      turn(this.positions, v, x, z);
      turn(this.normals, v, 0, 0);
    }
    return this;
  }

  /**
   * A triangle whose corners carry numbers of their own where other faces have a color: window glass,
   * which the kit material paints itself and which says there where on its window it lies (panes.ts).
   * The winding turns to face `n`. Nothing here is baked or jittered.
   */
  coded(
    a: V3,
    b: V3,
    c: V3,
    n: V3,
    ca: readonly [number, number, number],
    cb: readonly [number, number, number],
    cc: readonly [number, number, number],
  ): this {
    if (this.silent) return this;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    if (fx * fx + fy * fy + fz * fz === 0) return this;
    if (fx * n[0] + fy * n[1] + fz * n[2] < 0) {
      [b, c] = [c, b];
      [cb, cc] = [cc, cb];
    }
    this.reserve(3);
    const v = this.n;
    for (let i = 0; i < 3; i++) {
      const o = (v + i) * 3;
      this.positions.set(i === 0 ? a : i === 1 ? b : c, o);
      this.normals.set(n, o);
      this.colors.set(i === 0 ? ca : i === 1 ? cb : cc, o);
      this.glows[v + i] = this.glowValue;
      this.surfaces[v + i] = this.surfaceValue;
    }
    this.n = v + 3;
    return this;
  }

  /**
   * A triangle with a shading normal and a color at each corner (soft crowns: the corner's own
   * normal, so a crown shades smooth across its facets). The winding turns to face `face` (the
   * corners' mean normal when omitted). Jitter does not apply.
   */
  triNv(
    a: V3,
    b: V3,
    c: V3,
    na: V3,
    nb: V3,
    nc: V3,
    ha: number,
    hb = ha,
    hc = ha,
    face: V3 = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]],
  ): this {
    if (this.silent) return this;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    if (fx * fx + fy * fy + fz * fz === 0) return this;
    let nB = nb;
    let nC = nc;
    let cb = hb;
    let cc = hc;
    if (fx * face[0] + fy * face[1] + fz * face[2] < 0) {
      [b, c] = [c, b];
      [nB, nC] = [nC, nB];
      [cb, cc] = [cc, cb];
    }
    this.reserve(3);
    const v = this.n;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a : i === 1 ? b : c;
      const n = i === 0 ? na : i === 1 ? nB : nC;
      const hex = i === 0 ? ha : i === 1 ? cb : cc;
      const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
      let rgb = linearCache.get(hex);
      if (!rgb) {
        tmpColor.setHex(hex);
        rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
        linearCache.set(hex, rgb);
      }
      const o = (v + i) * 3;
      this.positions[o] = p[0];
      this.positions[o + 1] = p[1];
      this.positions[o + 2] = p[2];
      this.normals[o] = n[0] / l;
      this.normals[o + 1] = n[1] / l;
      this.normals[o + 2] = n[2] / l;
      this.colors[o] = rgb[0];
      this.colors[o + 1] = rgb[1];
      this.colors[o + 2] = rgb[2];
      this.glows[v + i] = this.glowValue;
      this.surfaces[v + i] = this.surfaceValue;
    }
    this.n = v + 3;
    return this;
  }

  /**
   * `count` vertices at one point, with a shading normal and a color: a leaf card's corners
   * (`crown.ts`), which the crown material spreads in view space, so the triangles have no area of
   * their own. Returns the first vertex's index.
   */
  points(p: V3, n: V3, hex: number, count: number): number {
    const v = this.n;
    if (this.silent) return v;
    const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    let rgb = linearCache.get(hex);
    if (!rgb) {
      tmpColor.setHex(hex);
      rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
      linearCache.set(hex, rgb);
    }
    this.reserve(count);
    for (let i = 0; i < count; i++) {
      const o = (v + i) * 3;
      this.positions[o] = p[0];
      this.positions[o + 1] = p[1];
      this.positions[o + 2] = p[2];
      this.normals[o] = n[0] / l;
      this.normals[o + 1] = n[1] / l;
      this.normals[o + 2] = n[2] / l;
      this.colors[o] = rgb[0];
      this.colors[o + 1] = rgb[1];
      this.colors[o + 2] = rgb[2];
      this.glows[v + i] = this.glowValue;
      this.surfaces[v + i] = this.surfaceValue;
    }
    this.n = v + count;
    return v;
  }

  tri(a: V3, b: V3, c: V3, hex: number, outward?: V3): this {
    if (this.silent) return this;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len === 0) return this;
    if (outward && nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) {
      [b, c] = [c, b];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    nx /= len;
    ny /= len;
    nz /= len;
    // Hex to linear color once per color, not once per triangle (the sRGB curve is costly).
    let rgb = linearCache.get(hex);
    if (!rgb) {
      tmpColor.setHex(hex);
      rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
      linearCache.set(hex, rgb);
    }
    let k = 1;
    if (this.jitterValue > 0) {
      k = this.faceK;
      if (Number.isNaN(k)) {
        k =
          1 +
          this.jitterValue *
            (hash4(
              (a[0] + b[0] + c[0]) * 13.3,
              (a[1] + b[1] + c[1]) * 13.3,
              (a[2] + b[2] + c[2]) * 13.3,
              this.surfaceValue,
            ) *
              2 -
              1);
      }
    }
    const r = rgb[0] * k;
    const g = rgb[1] * k;
    const bl = rgb[2] * k;
    this.reserve(3);
    const v = this.n;
    const P = this.positions;
    const N = this.normals;
    const C = this.colors;
    const gv = this.glowValue;
    const sv = this.surfaceValue;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a : i === 1 ? b : c;
      const o = (v + i) * 3;
      P[o] = p[0];
      P[o + 1] = p[1];
      P[o + 2] = p[2];
      N[o] = nx;
      N[o + 1] = ny;
      N[o + 2] = nz;
      C[o] = r;
      C[o + 1] = g;
      C[o + 2] = bl;
      this.glows[v + i] = gv;
      this.surfaces[v + i] = sv;
    }
    this.n = v + 3;
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, hex: number, outward?: V3): this {
    if (this.silent) return this;
    if (this.jitterValue > 0) {
      // One jitter for the whole face, keyed by its center, so both triangles match.
      this.faceK =
        1 +
        this.jitterValue *
          (hash4(
            (a[0] + b[0] + c[0] + d[0]) * 10,
            (a[1] + b[1] + c[1] + d[1]) * 10,
            (a[2] + b[2] + c[2] + d[2]) * 10,
            this.surfaceValue,
          ) *
            2 -
            1);
    }
    this.tri(a, b, c, hex, outward).tri(a, c, d, hex, outward);
    this.faceK = Number.NaN;
    return this;
  }

  /**
   * An axis-aligned box. `skip` leaves faces out, by letter: t top, b bottom, f front (+z),
   * k back (-z), r right (+x), l left (-x). At the low level the bottom is always left out (nothing
   * looks up at a building from below) and a small box is dropped (see `minor`).
   */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, skip = ''): this {
    if (this.silent) return this;
    return this.minor(x1 - x0, y1 - y0, z1 - z0, () => {
      const sk = this.low ? skip + 'b' : skip;
      if (!sk.includes('t'))
        this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], hex, [0, 1, 0]);
      if (!sk.includes('b'))
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex, [0, -1, 0]);
      if (!sk.includes('f'))
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex, [0, 0, 1]);
      if (!sk.includes('k'))
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], hex, [0, 0, -1]);
      if (!sk.includes('r'))
        this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], hex, [1, 0, 0]);
      if (!sk.includes('l'))
        this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex, [-1, 0, 0]);
    });
  }

  /** A box whose top edges are chamfered by `b`, for soft, rounded-feeling blocks. */
  rbox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, b = 0.03): this {
    // At the low level a chamfered box is a plain one.
    if (this.low) return this.box(x0, y0, z0, x1, y1, z1, hex);
    const bb = Math.min(b, (x1 - x0) / 2.2, (z1 - z0) / 2.2, (y1 - y0) / 1.5);
    const ym = y1 - bb;
    const top: V3[] = [
      [x0 + bb, y1, z0 + bb],
      [x1 - bb, y1, z0 + bb],
      [x1 - bb, y1, z1 - bb],
      [x0 + bb, y1, z1 - bb],
    ];
    const mid: V3[] = [
      [x0, ym, z0],
      [x1, ym, z0],
      [x1, ym, z1],
      [x0, ym, z1],
    ];
    const bot: V3[] = [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y0, z1],
      [x0, y0, z1],
    ];
    const outs: V3[] = [
      [0, 0, -1],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
    ];
    this.quad(top[0]!, top[1]!, top[2]!, top[3]!, hex, [0, 1, 0]);
    this.quad(bot[0]!, bot[1]!, bot[2]!, bot[3]!, hex, [0, -1, 0]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const o = outs[i]!;
      this.quad(bot[i]!, bot[j]!, mid[j]!, mid[i]!, hex, o);
      this.quad(mid[i]!, mid[j]!, top[j]!, top[i]!, hex, [o[0], 1, o[2]]);
    }
    return this;
  }

  /** A gable roof over [x0, x1] x [z0, z1] from eave height y0 to ridge y1. Ridge runs along x or z. */
  gable(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    hex: number,
    ridgeAlongX: boolean,
  ): this {
    if (ridgeAlongX) {
      const zm = (z0 + z1) / 2;
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, zm], [x0, y1, zm], hex, [0, 1, 1]);
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, zm], [x0, y1, zm], hex, [0, 1, -1]);
      this.tri([x0, y0, z0], [x0, y0, z1], [x0, y1, zm], hex, [-1, 0, 0]);
      this.tri([x1, y0, z0], [x1, y0, z1], [x1, y1, zm], hex, [1, 0, 0]);
      if (!this.low) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex, [0, -1, 0]);
    } else {
      const xm = (x0 + x1) / 2;
      this.quad([x1, y0, z0], [x1, y0, z1], [xm, y1, z1], [xm, y1, z0], hex, [1, 1, 0]);
      this.quad([x0, y0, z0], [x0, y0, z1], [xm, y1, z1], [xm, y1, z0], hex, [-1, 1, 0]);
      this.tri([x0, y0, z0], [x1, y0, z0], [xm, y1, z0], hex, [0, 0, -1]);
      this.tri([x0, y0, z1], [x1, y0, z1], [xm, y1, z1], hex, [0, 0, 1]);
      if (!this.low) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex, [0, -1, 0]);
    }
    return this;
  }

  /**
   * A chunky slab gable roof with generous eaves: two sloped slabs of thickness `t` over
   * [x0, x1] x [z0, z1] (already including the overhang), eaves at y0, ridge at y1, and a ridge cap.
   */
  slabRoof(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    hex: number,
    edgeHex: number,
    ridgeAlongX: boolean,
    t = 0.07,
  ): this {
    // Work in (a = along ridge, c = across ridge) and map back.
    const m = (a: number, y: number, c: number): V3 => (ridgeAlongX ? [a, y, c] : [c, y, a]);
    const a0 = ridgeAlongX ? x0 : z0;
    const a1 = ridgeAlongX ? x1 : z1;
    const c0 = ridgeAlongX ? z0 : x0;
    const c1 = ridgeAlongX ? z1 : x1;
    const cm = (c0 + c1) / 2;
    const up = (dc: number): V3 => (ridgeAlongX ? [0, 1, dc] : [dc, 1, 0]);
    const along = (da: number): V3 => (ridgeAlongX ? [da, 0, 0] : [0, 0, da]);
    for (const ce of [c0, c1]) {
      const dir = ce < cm ? -1 : 1;
      this.quad(m(a0, y0, ce), m(a1, y0, ce), m(a1, y1, cm), m(a0, y1, cm), hex, up(dir));
      this.quad(m(a0, y0 - t, ce), m(a1, y0 - t, ce), m(a1, y1 - t, cm), m(a0, y1 - t, cm), edgeHex, [
        -up(dir)[0],
        -1,
        -up(dir)[2],
      ]);
      // Eave fascia.
      this.quad(
        m(a0, y0 - t, ce),
        m(a1, y0 - t, ce),
        m(a1, y0, ce),
        m(a0, y0, ce),
        edgeHex,
        ridgeAlongX ? [0, 0, dir] : [dir, 0, 0],
      );
      // Verge ends.
      for (const ae of [a0, a1]) {
        const da = ae < (a0 + a1) / 2 ? -1 : 1;
        this.quad(m(ae, y0, ce), m(ae, y1, cm), m(ae, y1 - t, cm), m(ae, y0 - t, ce), edgeHex, along(da));
      }
    }
    // Ridge cap.
    const r = 0.05;
    const [rx0, ry0, rz0] = m(a0 - 0.02, y1 - 0.03, cm - r);
    const [rx1, ry1, rz1] = m(a1 + 0.02, y1 + 0.04, cm + r);
    this.box(
      Math.min(rx0, rx1),
      Math.min(ry0, ry1),
      Math.min(rz0, rz1),
      Math.max(rx0, rx1),
      Math.max(ry0, ry1),
      Math.max(rz0, rz1),
      edgeHex,
    );
    return this;
  }

  /** A closed cylinder (or a cone when rTop is 0) around (cx, cz). */
  cylinder(
    cx: number,
    cz: number,
    rBottom: number,
    rTop: number,
    y0: number,
    y1: number,
    hex: number,
    segments = 8,
    phase = 0,
  ): this {
    // The far level rounds with fewer sides and never draws a bottom.
    if (this.low && segments > 8) segments = Math.max(8, Math.round(segments / 2));
    const r = Math.max(rBottom, rTop);
    if (this.isMinor(r * 2, r * 2, y1 - y0) && !this.silent)
      return this.nearOnly(() => this.cylinder(cx, cz, rBottom, rTop, y0, y1, hex, segments, phase));
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2 + phase;
      const a1 = ((i + 1) / segments) * Math.PI * 2 + phase;
      const mid = (a0 + a1) / 2;
      const out: V3 = [Math.cos(mid), 0.3, Math.sin(mid)];
      const b0: V3 = [cx + Math.cos(a0) * rBottom, y0, cz + Math.sin(a0) * rBottom];
      const b1: V3 = [cx + Math.cos(a1) * rBottom, y0, cz + Math.sin(a1) * rBottom];
      const t0: V3 = [cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop];
      const t1: V3 = [cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop];
      if (rTop > 0) this.quad(b0, b1, t1, t0, hex, out);
      else this.tri(b0, b1, [cx, y1, cz], hex, out);
      if (rTop > 0) this.tri([cx, y1, cz], t0, t1, hex, [0, 1, 0]);
      if (!this.low) this.tri([cx, y0, cz], b0, b1, hex, [0, -1, 0]);
    }
    return this;
  }

  /**
   * A low-poly blob (an octahedron, subdivided once when `detail` is 1), for canopies and bushes.
   * `wobble` and `rnd` nudge vertices for a lumpy, hand-made silhouette.
   */
  blob(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    hex: number,
    detail = 1,
    rnd?: () => number,
    wobble = 0,
    topHex?: number,
  ): this {
    if (this.isMinor(rx * 2, ry * 2, rz * 2) && !this.silent)
      return this.nearOnly(() => this.blob(cx, cy, cz, rx, ry, rz, hex, detail, rnd, wobble, topHex));
    // A small plain blob on the flowers' surface is a bloom (in a pot, a bed, a window box): from
    // close to an octahedron reads as a cut gem, so the near level draws petals round an eye instead,
    // in the same eight triangles. The low level keeps the blob.
    if (
      detail === 0 &&
      !rnd &&
      !this.low &&
      this.surfaceValue === SURFACE.flowers &&
      Math.max(rx, rz) <= 0.036
    )
      return this.bloom(cx, cy, cz, Math.max(rx, rz), ry, hex);
    const v: V3[] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const faces: [number, number, number][] = [
      [0, 2, 4],
      [4, 2, 1],
      [1, 2, 5],
      [5, 2, 0],
      [0, 4, 3],
      [4, 1, 3],
      [1, 5, 3],
      [5, 0, 3],
    ];
    const norm = (p: V3): V3 => {
      const l = Math.hypot(p[0], p[1], p[2]);
      return [p[0] / l, p[1] / l, p[2] / l];
    };
    const mid = (a: V3, b: V3): V3 => norm([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    // Per-direction wobble, keyed by a rounded direction so shared vertices move together.
    const bumps = new Map<number, number>();
    const bump = (p: V3): number => {
      if (!rnd || wobble === 0) return 1;
      // Unit directions rounded to thousandths, packed into one number (no string keys).
      const key =
        (Math.round(p[0] * 1000) + 1000) * 4004001 +
        (Math.round(p[1] * 1000) + 1000) * 2001 +
        Math.round(p[2] * 1000) +
        1000;
      let b = bumps.get(key);
      if (b === undefined) {
        b = 1 + (rnd() - 0.5) * 2 * wobble;
        bumps.set(key, b);
      }
      return b;
    };
    const place = (p: V3): V3 => {
      const k = bump(p);
      return [cx + p[0] * rx * k, cy + p[1] * ry * k, cz + p[2] * rz * k];
    };
    for (const [i, j, k] of faces) {
      const a = v[i]!;
      const b = v[j]!;
      const c = v[k]!;
      const tris: V3[][] =
        detail > 0
          ? [
              [a, mid(a, b), mid(c, a)],
              [mid(a, b), b, mid(b, c)],
              [mid(c, a), mid(b, c), c],
              [mid(a, b), mid(b, c), mid(c, a)],
            ]
          : [[a, b, c]];
      for (const t of tris) {
        const center = norm([
          t[0]![0] + t[1]![0] + t[2]![0],
          t[0]![1] + t[1]![1] + t[2]![1],
          t[0]![2] + t[1]![2] + t[2]![2],
        ]);
        // An optional sunlit color for the upward faces (canopies, bushes).
        const c = topHex !== undefined && center[1] > 0.45 ? topHex : hex;
        this.tri(place(t[0]!), place(t[1]!), place(t[2]!), c, center);
      }
    }
    return this;
  }

  /**
   * A small flower in the space of a blob of radius `r` and half height `ry` about (cx, cy, cz):
   * five petals falling a little from a raised middle, every other one a shade paler, round a warm
   * eye. It is turned and tipped by its own place (no draw from any random stream), so two blooms
   * side by side never sit alike. Eight triangles, as the octahedron it stands in for.
   */
  bloom(cx: number, cy: number, cz: number, r: number, ry: number, hex: number): this {
    const seed = Math.abs(Math.sin(cx * 127.1 + cz * 311.7 + cy * 74.7) * 43758.5453) % 1;
    const turn = seed * Math.PI * 2;
    const tip = turn * 3.7;
    const top = cy + ry * 0.5;
    const reach = r * 1.3;
    const pale = mixHex(hex, 0xffffff, 0.24);
    const heart: V3 = [cx, top, cz];
    for (let i = 0; i < 5; i++) {
      const a = turn + (i * Math.PI * 2) / 5;
      const edge = (da: number): V3 => {
        const b = a + da;
        // The whole flower leans a touch one way, so it is a face turned to the light, not a lid.
        const lean = Math.cos(b - tip) * r * 0.32;
        return [cx + Math.cos(b) * reach, top - ry * 0.42 + lean, cz + Math.sin(b) * reach];
      };
      this.tri(heart, edge(-0.46), edge(0.46), i % 2 ? pale : hex, [
        Math.cos(a) * 0.35,
        1,
        Math.sin(a) * 0.35,
      ]);
    }
    // The eye: gold, or a brown one in a flower that is itself yellow.
    const red = (hex >> 16) & 255;
    const green = (hex >> 8) & 255;
    const blue = hex & 255;
    const eye = red > 190 && green > 150 && blue < 130 ? 0x8a5a2b : 0xf0c64a;
    const apex: V3 = [cx, top + r * 0.3, cz];
    for (let i = 0; i < 3; i++) {
      const a0 = turn + 0.5 + (i * Math.PI * 2) / 3;
      const a1 = turn + 0.5 + ((i + 1) * Math.PI * 2) / 3;
      const mid = (a0 + a1) / 2;
      this.tri(
        apex,
        [cx + Math.cos(a0) * r * 0.36, top - ry * 0.05, cz + Math.sin(a0) * r * 0.36],
        [cx + Math.cos(a1) * r * 0.36, top - ry * 0.05, cz + Math.sin(a1) * r * 0.36],
        eye,
        [Math.cos(mid), 0.8, Math.sin(mid)],
      );
    }
    return this;
  }

  /**
   * A thin tapered blade from (x, 0, z) leaning towards `dir` (radians), two triangles back to
   * back so it reads from both sides. For grass, reeds and leaves.
   */
  blade(
    x: number,
    z: number,
    height: number,
    width: number,
    lean: number,
    dir: number,
    hex: number,
    tipHex = hex,
  ): this {
    const dx = Math.cos(dir);
    const dz = Math.sin(dir);
    // The blade's flat side faces sideways to its lean.
    const sx = -dz * width * 0.5;
    const sz = dx * width * 0.5;
    const tip: V3 = [x + dx * lean, height, z + dz * lean];
    const a: V3 = [x - sx, 0, z - sz];
    const b: V3 = [x + sx, 0, z + sz];
    const out: V3 = [-dz, 0.3, dx];
    this.tri(a, b, tip, hex, out);
    this.tri(a, b, tip, tipHex, [dz, 0.3, -dx]);
    return this;
  }

  /**
   * A triangle with a color at each corner (a gradient across the face). Normals lean `lift`
   * towards the sky so grass and other thin plants shade soft from above rather than by facet.
   */
  triC(a: V3, b: V3, c: V3, ha: number, hb: number, hc: number, outward?: V3, lift = 0.7): this {
    if (this.silent) return this;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz === 0) return this;
    const ca = ha;
    let cb = hb;
    let cc = hc;
    if (outward && nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) {
      [b, c] = [c, b];
      [cb, cc] = [cc, cb];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= len;
    ny = ny / len + lift;
    nz /= len;
    const l2 = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= l2;
    ny /= l2;
    nz /= l2;
    this.reserve(3);
    const v = this.n;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a : i === 1 ? b : c;
      const hex = i === 0 ? ca : i === 1 ? cb : cc;
      let rgb = linearCache.get(hex);
      if (!rgb) {
        tmpColor.setHex(hex);
        rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
        linearCache.set(hex, rgb);
      }
      const o = (v + i) * 3;
      this.positions[o] = p[0];
      this.positions[o + 1] = p[1];
      this.positions[o + 2] = p[2];
      this.normals[o] = nx;
      this.normals[o + 1] = ny;
      this.normals[o + 2] = nz;
      this.colors[o] = rgb[0];
      this.colors[o + 1] = rgb[1];
      this.colors[o + 2] = rgb[2];
      this.glows[v + i] = this.glowValue;
      this.surfaces[v + i] = this.surfaceValue;
    }
    this.n = v + 3;
    return this;
  }

  /**
   * A curved grass blade from (x, y0, z), `segments` (1 to 3) long, arching out towards `dir`
   * (radians) by `bend` at the tip and narrowing to a point. The color runs from `baseHex` at the
   * foot to `tipHex` at the tip (vertex colors). Two sides back to back, 2 triangles a segment
   * pair plus one at the tip, so `segments` 1 is 2 triangles, 2 is 6 and 3 is 10.
   */
  grassBlade(
    x: number,
    z: number,
    height: number,
    width: number,
    bend: number,
    dir: number,
    baseHex: number,
    tipHex: number,
    segments = 2,
    y0 = 0,
  ): this {
    const dx = Math.cos(dir);
    const dz = Math.sin(dir);
    const sx = -dz * 0.5;
    const sz = dx * 0.5;
    const n = Math.max(1, Math.min(3, Math.floor(segments)));
    const cols: number[] = [];
    const left: V3[] = [];
    const right: V3[] = [];
    const mid: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Rises steadily, bows outward more and more, and sags a little at the end.
      const h = y0 + (height * (t - 0.14 * t * t)) / 0.86;
      const out = bend * t * t;
      const w = width * Math.pow(1 - t, 0.75);
      const cx = x + dx * out;
      const cz = z + dz * out;
      mid.push([cx, h, cz]);
      left.push([cx - sx * w, h, cz - sz * w]);
      right.push([cx + sx * w, h, cz + sz * w]);
      cols.push(i === 0 ? baseHex : i === n ? tipHex : mixHex(baseHex, tipHex, t));
    }
    const front: V3 = [-dz, 0.2, dx];
    const back: V3 = [dz, 0.2, -dx];
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      const c0 = cols[i]!;
      const c1 = cols[i + 1]!;
      if (last) {
        this.triC(left[i]!, right[i]!, mid[i + 1]!, c0, c0, c1, front);
        this.triC(left[i]!, right[i]!, mid[i + 1]!, c0, c0, c1, back);
      } else {
        this.triC(left[i]!, right[i]!, right[i + 1]!, c0, c0, c1, front);
        this.triC(left[i]!, right[i + 1]!, left[i + 1]!, c0, c1, c1, front);
        this.triC(left[i]!, right[i]!, right[i + 1]!, c0, c0, c1, back);
        this.triC(left[i]!, right[i + 1]!, left[i + 1]!, c0, c1, c1, back);
      }
    }
    return this;
  }

  /**
   * Plants a tree, a hedge or a climber: `id` is its own kit, `seed` picks its shape. It is not drawn into
   * this builder but handed on with the geometry (`plantingOf`), the same at both levels, whatever is
   * silent.
   */
  plant(id: string, at: V3, seed: number, size = 1, yaw = 0, shape?: number, stretch = 1): this {
    this.woody.push({
      id,
      at,
      yaw,
      size,
      seed,
      ...(shape === undefined ? {} : { shape }),
      ...(stretch === 1 ? {} : { stretch }),
    });
    return this;
  }

  /** Sows a flower of the plant sheet (`HERBS`) in one of its colors, as `plant` does. */
  sow(herb: string, shape: number, at: V3, seed: number, size = 1): this {
    this.sown.push({ herb, shape, at, size, seed });
    return this;
  }

  /** Moves everything built so far (used to lift or offset a finished piece). */
  translate(x: number, y: number, z: number): this {
    const moved = <T extends { at: V3 }>(p: T): T => ({ ...p, at: [p.at[0] + x, p.at[1] + y, p.at[2] + z] });
    this.woody = this.woody.map(moved);
    this.sown = this.sown.map(moved);
    for (let i = 0; i < this.n * 3; i += 3) {
      this.positions[i]! += x;
      this.positions[i + 1]! += y;
      this.positions[i + 2]! += z;
    }
    return this;
  }

  /** Scales everything built so far about the origin (used for tree growth stages). */
  scale(k: number): this {
    const grown = <T extends { at: V3; size: number }>(p: T): T => ({
      ...p,
      at: [p.at[0] * k, p.at[1] * k, p.at[2] * k],
      size: p.size * k,
    });
    this.woody = this.woody.map(grown);
    this.sown = this.sown.map(grown);
    for (let i = 0; i < this.n * 3; i++) this.positions[i]! *= k;
    return this;
  }

  /**
   * Sets everything built so far on the ground: the corner of a leaning foot that would go under it is
   * planed off level.
   */
  stand(): this {
    for (let i = 1; i < this.n * 3; i += 3) if (this.positions[i]! < 0) this.positions[i] = 0;
    return this;
  }

  /**
   * The Painted Miniature bake. Walls are about a quarter darker at their foot and clear by
   * 0.85 tiles up (the concept's `ao` ramp); undersides (jetties, eaves, canopies) take a third
   * off; occluders add shade where things meet. Roofs and lit panes are never darkened.
   */
  private bakeKit(colors: Float32Array): void {
    let maxY = 0.001;
    for (let i = 1; i < this.n * 3; i += 3) maxY = Math.max(maxY, this.positions[i]!);
    // Small pieces (sheds, stalls) keep a contact band in proportion to their height.
    const foot = Math.min(0.85, Math.max(0.16, maxY * 0.55));
    const occ = this.occluders;
    for (let v = 0; v < this.n; v++) {
      if ((this.glows[v]! > 0 && this.glows[v]! < 5.5) || this.colors[v * 3]! > 1.5) continue;
      const roof = ROOF_SURFACES.has(this.surfaces[v]!);
      const x = this.positions[v * 3]!;
      const y = this.positions[v * 3 + 1]!;
      const z = this.positions[v * 3 + 2]!;
      const ny = this.normals[v * 3 + 1]!;
      let k = 1;
      if (ny < -0.5) k *= 0.7;
      if (!roof) {
        k *= 1 - 0.25 * (1 - Math.min(1, Math.max(0, y / foot)));
        for (const o of occ) {
          const dx = Math.max(o.x0 - x, 0, x - o.x1);
          const dy = Math.max(o.y0 - y, 0, y - o.y1);
          const dz = Math.max(o.z0 - z, 0, z - o.z1);
          const d = Math.max(dx, dy, dz);
          if (d >= o.soft) continue;
          k *= 1 - o.k * (1 - d / o.soft);
        }
      }
      if (k === 1) continue;
      for (let c = 0; c < 3; c++) colors[v * 3 + c] = Math.min(1, colors[v * 3 + c]! * k);
    }
  }

  build(ao: boolean | AoBake = true): BufferGeometry {
    const n = this.n;
    const colors = this.colors.slice(0, n * 3);
    const bake: AoBake | null = ao === false ? null : ao === true ? this.bake : ao;
    if (bake === 'classic') {
      let maxY = 0.001;
      for (let i = 1; i < n * 3; i += 3) maxY = Math.max(maxY, this.positions[i]!);
      const base = Math.min(0.28, maxY * 0.45);
      for (let v = 0; v < n; v++) {
        if ((this.glows[v]! > 0 && this.glows[v]! < 5.5) || this.colors[v * 3]! > 1.5) continue;
        const y = this.positions[v * 3 + 1]!;
        const ny = this.normals[v * 3 + 1]!;
        let k = 0.74 + 0.26 * Math.min(1, Math.max(0, y / base)); // contact darkening at the base
        k *= 0.94 + 0.08 * Math.min(1, y / maxY); // gentle gradient, lighter on top
        if (ny > 0.5) k *= 1.04;
        if (ny < -0.5) k *= 0.72; // undersides of eaves and canopies
        for (let c = 0; c < 3; c++) colors[v * 3 + c] = Math.min(1, colors[v * 3 + c]! * k);
      }
    } else if (bake === 'kit') this.bakeKit(colors);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.positions.slice(0, n * 3), 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.normals.slice(0, n * 3), 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('glow', new Float32BufferAttribute(this.glows.slice(0, n), 1));
    g.setAttribute('surface', new Uint8BufferAttribute(this.surfaces.slice(0, n), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return setPlanting(g, { woody: this.woody, sown: this.sown });
  }
}
