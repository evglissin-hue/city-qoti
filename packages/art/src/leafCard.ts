// Leaf cards, shared by the client's crown material (forest trees, bushes, hedgerows, the woods'
// floor) and the kit material (fruit and orchard trees). A card is a quad whose corners all sit at its
// center; a vertex shader spreads them in view space, so the card faces the camera, and the fragment
// shader cuts it to a spray of leaves with `LEAF_MASK_GLSL`.
//
// The kit material's geometry has no spare attribute (position, normal, color, glow, surface, and
// the lots' batches copy exactly those), so a kit card says which corner it is and how wide the card
// is in its `surface` byte: ids from `CARD_SURFACE` up, past every real surface. The kit shader
// reads such a vertex as a leaf (`SURFACE.leaf`) and no other surface changes.

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType } from 'three';

/** The first surface byte that means "a leaf card's corner" (real surfaces end at 24). */
export const CARD_SURFACE = 32;
/** A kit card's half widths: `CARD_SIZES` steps from `CARD_SIZE_MIN`, `CARD_SIZE_STEP` apart (world units). */
export const CARD_SIZES = 16;
export const CARD_SIZE_MIN = 0.03;
export const CARD_SIZE_STEP = 0.012;

/** A card's two triangles by corner index (0 to 3, counterclockwise from the lower left). */
export const CARD_TRIANGLES: readonly number[] = [0, 1, 2, 0, 2, 3];
/** The corners' places on the card (-1 to 1). */
export const CARD_CORNER_UV: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/** The surface byte of a kit card's corner: the corner (0 to 3) and the nearest size step. */
export function cardSurface(corner: number, size: number): number {
  const step = Math.min(CARD_SIZES - 1, Math.max(0, Math.round((size - CARD_SIZE_MIN) / CARD_SIZE_STEP)));
  return CARD_SURFACE + (corner & 3) + 4 * step;
}

/** What a surface byte says about a card corner, or null for a real surface. */
export function cardOfSurface(id: number): { corner: number; size: number } | null {
  if (id < CARD_SURFACE || id >= CARD_SURFACE + 4 * CARD_SIZES) return null;
  const k = id - CARD_SURFACE;
  return { corner: k & 3, size: CARD_SIZE_MIN + Math.floor(k / 4) * CARD_SIZE_STEP };
}

/**
 * What a card may be cut to, a row of the atlas each: near sprays of broad leaves, of needles and of
 * small leaves; a whole lobe of a crown as it looks from across a field, close (`puff`) and airy
 * (`lace`); a willow's hanging whips; a spray of bare twigs; a fern; and a pine's bough, from the stem
 * (the foot of the card) to its tip. The last rows are shared by two kinds each, half the cuts to
 * either: a foxglove's spike of bells and a clump of bluebells; fallen leaves and fallen needles, as they
 * lie on the ground seen from above; a spray of blossom and a whole lobe of it; a round fruit and cherries on
 * their stalks; a cluster of roses and a bunch of haws.
 */
export const LEAF_KIND = {
  broad: 0,
  needle: 1,
  small: 2,
  puff: 3,
  lace: 4,
  strand: 5,
  twig: 6,
  frond: 7,
  bough: 8,
  spike: 9,
  bell: 9.5,
  fallen: 10,
  needles: 10.5,
  blossom: 11,
  cloud: 11.5,
  fruit: 12,
  cherries: 12.5,
  rose: 13,
  haws: 13.5,
} as const;
export type LeafKind = (typeof LEAF_KIND)[keyof typeof LEAF_KIND];

/** The mask atlas: `LEAF_VARIANTS` cuts of a kind across, the kinds (`LEAF_KIND`) down. */
export const LEAF_VARIANTS = 16;
export const LEAF_CELL = 64;
export const LEAF_ROWS = 14;
/** The first row that two kinds share. */
const LEAF_SHARED = 9;
/** The cuts a kind has, and the first of them in its row. */
export function leafCuts(kind: LeafKind): { first: number; count: number } {
  return kind < LEAF_SHARED
    ? { first: 0, count: LEAF_VARIANTS }
    : { first: kind % 1 ? LEAF_VARIANTS / 2 : 0, count: LEAF_VARIANTS / 2 };
}
/** How the atlas stores a distance: 0.5 at the outline, `LEAF_GAIN` a unit (R). */
const LEAF_GAIN = 2;

/** One leaf of a cut: its middle, the way it points (unit), its half length and half width. */
interface Leaf {
  x: number;
  y: number;
  dx: number;
  dy: number;
  len: number;
  wide: number;
  /** Its own light, 0 (in its neighbors' shade) to 1 (standing clear in the sun). */
  lit: number;
}

/** A small seeded stream of its own (mulberry32), so the masks are the same bytes on both laptops. */
function stream(seed: number): () => number {
  let a = (Math.floor(seed) ^ 0x51ed270b) >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HALF = LEAF_CELL / 2;
/** The texels a span of the card covers, held to the cell. */
const texel = (t: number): number => Math.min(LEAF_CELL - 1, Math.max(0, Math.floor((t + 1) * HALF)));

/**
 * A cell of the atlas being painted: how far inside the outline each texel is (card units, negative
 * outside) and the light of whatever leaf covers it (0 to 1). Leaves are laid one over another, as with
 * a brush: the last one down is the one seen.
 */
export class LeafCell {
  readonly inside = new Float32Array(LEAF_CELL * LEAF_CELL).fill(-1);
  readonly lit = new Float32Array(LEAF_CELL * LEAF_CELL).fill(0.5);
  /**
   * The same cut closed up into one mass, for when its parts are finer than a line (whips, twigs, a
   * fern's leaflets); whatever has none closed is its own mass.
   */
  mass: Float32Array | null = null;

  /** A stretch of the closed mass: a rounded bar from one point to another. */
  close(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number): void {
    const mass = (this.mass ??= new Float32Array(LEAF_CELL * LEAF_CELL).fill(-1));
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l2 = dx * dx + dy * dy || 1e-6;
    const reach = Math.max(r0, r1) + 0.2;
    const [tx0, tx1] = [texel(Math.min(x0, x1) - reach), texel(Math.max(x0, x1) + reach)];
    const [ty0, ty1] = [texel(Math.min(y0, y1) - reach), texel(Math.max(y0, y1) + reach)];
    for (let py = ty0; py <= ty1; py++)
      for (let px = tx0; px <= tx1; px++) {
        const u = (px + 0.5) / HALF - 1 - x0;
        const v = (py + 0.5) / HALF - 1 - y0;
        const t = Math.min(1, Math.max(0, (u * dx + v * dy) / l2));
        const ex = u - dx * t;
        const ey = v - dy * t;
        const m = r0 + (r1 - r0) * t - Math.sqrt(ex * ex + ey * ey);
        const i = py * LEAF_CELL + px;
        if (m > mass[i]!) mass[i] = m;
      }
  }

  /** A round mass of leaf with no leaf drawn on it yet: the shade under what will cover it. */
  disc(x: number, y: number, r: number, lit: number): void {
    const reach = r + 0.14;
    const [x0, x1, y0, y1] = [texel(x - reach), texel(x + reach), texel(y - reach), texel(y + reach)];
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const u = (px + 0.5) / HALF - 1 - x;
        const v = (py + 0.5) / HALF - 1 - y;
        const m = r - Math.sqrt(u * u + v * v);
        const i = py * LEAF_CELL + px;
        if (m > this.inside[i]!) this.inside[i] = m;
        if (m > 0) this.lit[i] = lit;
      }
  }

  /** A pointed leaf, its tip lighter than its root and a darker line round it; or a gap cut the same shape. */
  leaf(l: Leaf, gap = false): void {
    // (The box round the leaf itself and a texel or two for its edge: this loop is most of the bake.)
    const { inside, lit } = this;
    const [ax, ay] = [Math.abs(l.dx), Math.abs(l.dy)];
    const rx = ax * l.len + ay * l.wide + 0.06;
    const ry = ay * l.len + ax * l.wide + 0.06;
    const [x0, x1] = [texel(l.x - rx), texel(l.x + rx)];
    const [y0, y1] = [texel(l.y - ry), texel(l.y + ry)];
    const [ux, uy] = [l.dx / l.len, l.dy / l.len];
    const rim = 1 / (l.wide * 0.35);
    for (let py = y0; py <= y1; py++) {
      const v = (py + 0.5) / HALF - 1 - l.y;
      for (let px = x0; px <= x1; px++) {
        const u = (px + 0.5) / HALF - 1 - l.x;
        const along = u * ux + v * uy;
        const off = v * l.dx - u * l.dy;
        const m = l.wide * (1 - along * along) - (off < 0 ? -off : off);
        const i = py * LEAF_CELL + px;
        if (gap) {
          if (-m < inside[i]!) inside[i] = -m;
          continue;
        }
        if (m > inside[i]!) inside[i] = m;
        if (m > 0) lit[i] = l.lit + 0.12 * along - (m * rim < 1 ? 0.2 * (1 - m * rim) : 0);
      }
    }
  }

  /** A tapering twig, its upper side lighter (that is where the snow lies). */
  twig(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, lit: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l2 = dx * dx + dy * dy || 1e-6;
    const r = Math.max(r0, r1) + 0.08;
    const up = (dx >= 0 ? 1 : -1) / Math.sqrt(l2) / Math.max(0.012, r0);
    const [tx0, tx1] = [texel(Math.min(x0, x1) - r), texel(Math.max(x0, x1) + r)];
    const [ty0, ty1] = [texel(Math.min(y0, y1) - r), texel(Math.max(y0, y1) + r)];
    for (let py = ty0; py <= ty1; py++)
      for (let px = tx0; px <= tx1; px++) {
        const u = (px + 0.5) / HALF - 1 - x0;
        const v = (py + 0.5) / HALF - 1 - y0;
        const t = Math.min(1, Math.max(0, (u * dx + v * dy) / l2));
        const ex = u - dx * t;
        const ey = v - dy * t;
        const m = r0 + (r1 - r0) * t - Math.sqrt(ex * ex + ey * ey);
        const i = py * LEAF_CELL + px;
        if (m <= this.inside[i]!) continue;
        this.inside[i] = m;
        this.lit[i] = lit + 0.3 * Math.min(1, Math.max(-1, (v * dx - u * dy) * up));
      }
  }
}

const TAU = Math.PI * 2;

/** The leaves in the shade first, the sunlit ones laid over them. */
function layDown(cell: LeafCell, leaves: Leaf[]): void {
  leaves.sort((p, q) => p.lit - q.lit);
  for (const l of leaves) cell.leaf(l);
}

/** A near spray: leaves in three tufts off one twig, all hanging much the same way. */
function spray(
  cell: LeafCell,
  rnd: () => number,
  count: number,
  len: number,
  wide: number,
  spread: number,
): void {
  const leaves: Leaf[] = [];
  const turn = rnd() * TAU;
  for (let t = 0; t < 3; t++) {
    const a = turn + (t / 3) * TAU + (rnd() - 0.5) * 0.8;
    const cx = Math.cos(a) * 0.27;
    const cy = Math.sin(a) * 0.25 + 0.06;
    const n = Math.round(count / 3);
    for (let i = 0; i < n; i++) {
      const b = (i / n) * TAU + rnd() * 0.7;
      const reach = 0.12 + 0.28 * Math.sqrt(rnd());
      // Out from the tuft, and down: leaves hang.
      const way = Math.atan2(Math.sin(b) - 0.75, Math.cos(b)) + (rnd() - 0.5) * spread;
      const k = 0.8 + rnd() * 0.45;
      leaves.push({
        x: cx + Math.cos(b) * reach,
        y: cy + Math.sin(b) * reach,
        dx: Math.cos(way),
        dy: Math.sin(way),
        len: len * k,
        wide: wide * k,
        lit: 0.22 + 0.62 * rnd(),
      });
    }
  }
  cell.disc(0, 0.06, 0.3, 0.2);
  layDown(cell, leaves);
}

/** A tuft of needles: a soft burst or three of them, longest to the sides and below. */
function tuft(cell: LeafCell, rnd: () => number): void {
  const leaves: Leaf[] = [];
  const turn = rnd() * TAU;
  for (let t = 0; t < 3; t++) {
    const a = turn + (t / 3) * TAU;
    const [cx, cy] = [Math.cos(a) * 0.24, Math.sin(a) * 0.2 + 0.04];
    for (let i = 0; i < 24; i++) {
      const way = (i / 24) * TAU + rnd() * 0.3;
      const reach = (0.24 + rnd() * 0.12) * (1 - 0.22 * Math.sin(way));
      const [dx, dy] = [Math.cos(way), Math.sin(way)];
      leaves.push({
        x: cx + dx * reach * 0.9,
        y: cy + dy * reach * 0.9,
        dx,
        dy,
        len: reach,
        wide: 0.021,
        lit: 0.24 + 0.56 * rnd(),
      });
    }
    cell.disc(cx, cy, 0.17, 0.22);
  }
  layDown(cell, leaves);
}

/**
 * A lobe of a crown from afar: a heap of unequal masses, each lit from above and dark at its foot, with
 * notches between them and a leafy, broken rim (and, airy, the sky through it); its face laid on in dabs,
 * some in the light and some in the shade of their neighbors. Never a disc: a crown of coins is a pattern.
 */
function puff(cell: LeafCell, rnd: () => number, airy: boolean): void {
  const heaps: { x: number; y: number; r: number }[] = [];
  const turn = rnd() * TAU;
  const n = airy ? 6 : 5;
  heaps.push({ x: (rnd() - 0.5) * 0.16, y: -0.05 + (rnd() - 0.5) * 0.16, r: airy ? 0.36 : 0.46 });
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + (rnd() - 0.5) * 0.62) / n) * TAU;
    const r = (airy ? 0.17 : 0.22) + rnd() * (airy ? 0.13 : 0.17);
    const d = 0.86 - r - rnd() * (airy ? 0.16 : 0.12);
    heaps.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r });
  }
  // The high ones stand behind, the low ones in front, as a crown is seen from a little above.
  heaps.sort((p, q) => q.y - p.y);
  for (const h of heaps) cell.disc(h.x, h.y, h.r, 0.3);
  const leaves: Leaf[] = [];
  heaps.forEach((h, k) => {
    const count = Math.round((airy ? 190 : 150) * h.r * h.r) + 5;
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963 + turn + k;
      const d = Math.sqrt((i + 0.5) / count) * h.r * 1.02;
      const [x, y] = [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d];
      const way = -1.3 + (rnd() - 0.5) * 1.9;
      const size = (airy ? 0.1 : 0.125) * (0.75 + rnd() * 0.6);
      leaves.push({
        x,
        y,
        dx: Math.cos(way),
        dy: Math.sin(way),
        len: size * 1.15,
        wide: size * 0.62,
        // By its own heap first: light on the crown of it, shade at its foot where the next one begins.
        lit: 0.48 + 0.34 * ((y - h.y) / h.r) + 0.34 * (rnd() - 0.5) + k * 0.02,
      });
    }
  });
  // Laid heap by heap, so a heap in front covers the foot of the one behind.
  for (const l of leaves) cell.leaf(l);
  // Sky through the edge of the leaf.
  for (let i = 0; i < (airy ? 5 : 0); i++) {
    const a = rnd() * TAU;
    const d = airy ? 0.3 + rnd() * 0.4 : 0.5 + rnd() * 0.2;
    const way = rnd() * TAU;
    const k = 0.7 + rnd() * 0.7;
    const [dx, dy] = [Math.cos(way), Math.sin(way)];
    cell.leaf(
      { x: Math.cos(a) * d, y: Math.sin(a) * d, dx, dy, len: 0.12 * k, wide: 0.06 * k, lit: 0 },
      true,
    );
  }
}

/** Whips hanging the height of the card, narrow leaves down both sides of each, their ends at all lengths. */
function strand(cell: LeafCell, rnd: () => number): void {
  const whips = 6;
  for (let w = 0; w < whips; w++) {
    const x0 = -0.72 + (w / (whips - 1)) * 1.44 + (rnd() - 0.5) * 0.12;
    const foot = -0.9 + rnd() * 0.75;
    const sway = (rnd() - 0.5) * 0.22;
    const lit = 0.3 + 0.4 * rnd();
    cell.close(x0, 0.76, x0 * 0.88 + sway, foot + 0.1, 0.19, 0.07);
    const n = Math.round((0.93 - foot) / 0.085);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const side = i % 2 ? 1 : -1;
      const way = -Math.PI / 2 + side * (0.42 + rnd() * 0.3);
      const k = (0.85 + rnd() * 0.35) * (1 - 0.35 * t);
      cell.leaf({
        x: x0 * (1 - 0.12 * t) + sway * t * t + side * 0.035,
        y: 0.93 + (foot - 0.93) * t,
        dx: Math.cos(way),
        dy: Math.sin(way),
        len: 0.13 * k,
        wide: 0.042 * k,
        lit: lit + (rnd() - 0.5) * 0.4,
      });
    }
  }
}

/** Bare twigs forking up and out from the foot of the card, with a lot of sky between them. */
function twigs(cell: LeafCell, rnd: () => number): void {
  const grow = (x: number, y: number, way: number, len: number, r: number, level: number): void => {
    const x1 = x + Math.cos(way) * len;
    const y1 = y + Math.sin(way) * len;
    if (Math.max(Math.abs(x1), Math.abs(y1)) > 0.9) return;
    cell.twig(x, y, x1, y1, r, r * 0.74, 0.5);
    cell.close(x, y, x1, y1, r + 0.012, level > 0 ? r + 0.018 : 0.034 + 0.024 * rnd());
    if (level <= 0) return;
    const forks = rnd() < 0.3 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const turn = (i - (forks - 1) / 2) * (0.74 + rnd() * 0.3) + (rnd() - 0.5) * 0.44;
      grow(x1, y1, way + turn, len * (0.68 + rnd() * 0.24), r * 0.78, level - 1);
    }
  };
  for (let i = 0; i < 3; i++)
    grow((i - 1) * 0.02, -0.9, Math.PI / 2 - (i - 1) * 0.5 + (rnd() - 0.5) * 0.3, 0.42, 0.03, 4);
}

/** A fern: fronds arching out from the foot of the card, their leaflets shortening to the tip. */
function fronds(cell: LeafCell, rnd: () => number): void {
  for (const f of [0, 4, 1, 3, 2]) {
    const lean = (f - 2) * 0.5 + (rnd() - 0.5) * 0.16;
    const tall = 1.6 - Math.abs(lean) * 0.5 + rnd() * 0.12;
    const lit = 0.24 + 0.36 * rnd();
    const steps = 9;
    let [x0, y0] = [0, -0.88];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = Math.sin(lean) * tall * (0.3 * t + 0.6 * t * t);
      const y = -0.88 + Math.cos(lean * 0.8) * tall * (t - 0.22 * t * t * (1 + Math.abs(lean)));
      const way = Math.atan2(y - y0, x - x0);
      cell.twig(x0, y0, x, y, 0.017, 0.012, lit - 0.1);
      const len = 0.16 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.92)) + 0.015;
      cell.close(x0, y0, x, y, len * 1.05, len * 0.8);
      for (const side of [-1, 1]) {
        const w = way + side * 0.88;
        const [dx, dy] = [Math.cos(w), Math.sin(w)];
        cell.leaf({ x: x + dx * len, y: y + dy * len, dx, dy, len, wide: 0.043, lit: lit + 0.3 * t });
      }
      [x0, y0] = [x, y];
    }
  }
}

/**
 * A pine's bough seen flat: fingers of needles raked forward off a middle line, long near the stem and
 * short at the tip, their edges ragged with needles, the dark showing between them.
 */
function bough(cell: LeafCell, rnd: () => number): void {
  const finger = (x: number, y: number, way: number, len: number, wide: number, lit: number): void => {
    const [dx, dy] = [Math.cos(way), Math.sin(way)];
    cell.leaf({ x: x + dx * len * 0.5, y: y + dy * len * 0.5, dx, dy, len: len * 0.6, wide, lit });
    cell.close(x, y, x + dx * len * 0.86, y + dy * len * 0.86, wide * 1.25, wide * 0.7);
    const n = Math.max(3, Math.round(len / 0.085));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      for (const side of [-1, 1]) {
        const w = way + side * (0.62 - 0.3 * t) + (rnd() - 0.5) * 0.2;
        const long = 0.15 * (1 - 0.35 * t) * (0.85 + rnd() * 0.4);
        const [ex, ey] = [Math.cos(w), Math.sin(w)];
        cell.leaf({
          x: x + dx * len * t * 0.94 + ex * long * 0.6,
          y: y + dy * len * t * 0.94 + ey * long * 0.6,
          dx: ex,
          dy: ey,
          len: long,
          wide: 0.034,
          lit: lit + 0.1 + 0.16 * t + (rnd() - 0.5) * 0.24,
        });
      }
    }
  };
  const n = 6;
  const lean = (rnd() - 0.5) * 0.16;
  const mid = (t: number): number => lean * Math.sin(Math.PI * t);
  // From the stem outward, so each pair lies over the feet of the pair before it.
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = -0.92 + t * 1.36;
    for (const side of rnd() < 0.5 ? [-1, 1] : [1, -1]) {
      const way = Math.PI / 2 - side * (1.02 - 0.46 * t + (rnd() - 0.5) * 0.18);
      const len = (0.84 - 0.42 * t) * (i === 0 ? 0.72 : 1) * (0.84 + rnd() * 0.24);
      finger(mid(t), y + rnd() * 0.06, way, len, 0.1 - 0.03 * t, 0.26 + 0.2 * t + (rnd() - 0.5) * 0.12);
    }
  }
  finger(mid(0.9), 0.36, Math.PI / 2 - lean, 0.54, 0.085, 0.58);
}

/** A foxglove's spike: bells hanging down both sides of the stem, wide at the foot, buds at the top. */
function spike(cell: LeafCell, rnd: () => number): void {
  const lean = (rnd() - 0.5) * 0.2;
  const at = (t: number): number => lean * t * t;
  cell.twig(0, -0.92, at(1), 0.9, 0.05, 0.02, 0.34);
  cell.close(0, -0.8, at(0.9), 0.72, 0.42, 0.1);
  const n = 13;
  // From the top down: each bell hangs over the one below it.
  for (let i = n - 1; i >= 0; i--) {
    const t = i / (n - 1);
    const y = -0.68 + t * 1.46;
    const size = 1 - 0.72 * t;
    const side = i % 2 ? 1 : -1;
    const way = -Math.PI / 2 + side * (0.86 - 0.2 * t + (rnd() - 0.5) * 0.3);
    const len = 0.1 + 0.36 * size;
    const [dx, dy] = [Math.cos(way), Math.sin(way)];
    const x = at(t);
    cell.twig(
      x,
      y,
      x + dx * len,
      y + dy * len,
      0.045 + 0.03 * size,
      0.035 + 0.12 * size,
      0.42 + 0.36 * rnd(),
    );
    // The dark throat of an open bell.
    if (t < 0.7)
      cell.leaf({
        x: x + dx * len * 1.12,
        y: y + dy * len * 1.12,
        dx: -dy,
        dy: dx,
        len: 0.11 * size,
        wide: 0.045 * size,
        lit: 0.1,
      });
  }
}

/** Bluebells: strap leaves at the foot, and over them stems that nod, a row of bells down each. */
function bells(cell: LeafCell, rnd: () => number): void {
  for (let i = 0; i < 9; i++) {
    const x = (i / 8 - 0.5) * 0.9 + (rnd() - 0.5) * 0.1;
    const way = Math.PI / 2 - x * 0.9 + (rnd() - 0.5) * 0.4;
    const len = 0.34 + rnd() * 0.2;
    const [dx, dy] = [Math.cos(way), Math.sin(way)];
    cell.leaf({ x: x + dx * len, y: -0.9 + dy * len, dx, dy, len, wide: 0.055, lit: 0.3 + 0.3 * rnd() });
  }
  const n = 6;
  for (let i = 0; i < n; i++) {
    const foot = (i / (n - 1) - 0.5) * 0.7;
    const side = rnd() < 0.5 ? -1 : 1;
    const top = 0.28 + rnd() * 0.5;
    const lit = 0.4 + 0.4 * rnd();
    let [x0, y0] = [foot, -0.9];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const x = foot * (1 + 0.5 * t) + side * 0.34 * Math.max(0, t - 0.45) ** 1.5 * 2;
      const y = -0.9 + (top + 0.9) * (t - 0.3 * Math.max(0, t - 0.72) ** 2 * 6);
      cell.twig(x0, y0, x, y, 0.022, 0.018, lit - 0.1);
      if (k > 3) {
        const drop = 0.12 + 0.05 * (1 - t);
        cell.twig(x, y, x + side * 0.05, y - drop, 0.03, 0.065, lit + (rnd() - 0.5) * 0.3);
      }
      [x0, y0] = [x, y];
    }
    cell.close(foot, -0.8, foot * 1.3 + side * 0.1, top - 0.1, 0.16, 0.15);
  }
}

/** Leaves lying where they fell, every way round, thinning out to the edge of the drift. */
function fallen(cell: LeafCell, rnd: () => number): void {
  const leaves: Leaf[] = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399963;
    const d = Math.sqrt((i + 0.5) / 46) * 0.84 * (0.86 + rnd() * 0.2);
    const way = rnd() * TAU;
    const k = 0.75 + rnd() * 0.5;
    leaves.push({
      x: Math.cos(a) * d + (rnd() - 0.5) * 0.12,
      y: Math.sin(a) * d + (rnd() - 0.5) * 0.12,
      dx: Math.cos(way),
      dy: Math.sin(way),
      len: 0.125 * k,
      wide: 0.066 * k,
      lit: 0.2 + 0.66 * rnd(),
    });
  }
  layDown(cell, leaves);
}

/** Needles and the odd scrap of twig, a loose felt of them. */
function needles(cell: LeafCell, rnd: () => number): void {
  const leaves: Leaf[] = [];
  for (let i = 0; i < 96; i++) {
    const a = rnd() * TAU;
    const d = Math.sqrt(rnd()) * 0.86;
    const way = rnd() * TAU;
    leaves.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      dx: Math.cos(way),
      dy: Math.sin(way),
      len: 0.1 + rnd() * 0.07,
      wide: 0.026,
      lit: 0.2 + 0.66 * rnd(),
    });
  }
  layDown(cell, leaves);
}

/** Five round petals about a dark eye, turned a little away: `lit` is the flower's own light. */
function floret(
  leaves: Leaf[],
  rnd: () => number,
  x: number,
  y: number,
  r: number,
  lit: number,
  petals = 5,
): void {
  const turn = rnd() * TAU;
  const squash = 0.72 + rnd() * 0.28;
  for (let i = 0; i < petals; i++) {
    const a = turn + (i / petals) * TAU;
    const [dx, dy] = [Math.cos(a), Math.sin(a) * squash];
    leaves.push({
      x: x + dx * r * 0.56,
      y: y + dy * r * 0.56,
      dx,
      dy: Math.sin(a),
      len: r * 0.56,
      wide: r * 0.44,
      lit: lit + 0.1 * dy + (rnd() - 0.5) * 0.12,
    });
  }
}

/** The eyes of flowers, laid last: a darker dot in the middle of each. */
function eyes(cell: LeafCell, at: readonly [number, number, number][]): void {
  for (const [x, y, r] of at) {
    const n = Math.ceil(r * HALF) + 1;
    const [cx, cy] = [(x + 1) * HALF, (y + 1) * HALF];
    for (let py = Math.floor(cy - n); py <= cy + n; py++)
      for (let px = Math.floor(cx - n); px <= cx + n; px++) {
        if (px < 0 || py < 0 || px >= LEAF_CELL || py >= LEAF_CELL) continue;
        if (Math.hypot(px + 0.5 - cx, py + 0.5 - cy) < r * HALF)
          cell.lit[py * LEAF_CELL + px] = Math.min(cell.lit[py * LEAF_CELL + px]!, 0.16);
      }
  }
}

/** A spray of blossom: flowers crowded on a twig in three or four knots, the ones behind in shade. */
function blossom(cell: LeafCell, rnd: () => number): void {
  const flowers: { x: number; y: number; r: number; lit: number }[] = [];
  const turn = rnd() * TAU;
  const knots = 3 + Math.floor(rnd() * 2);
  for (let k = 0; k < knots; k++) {
    const a = turn + (k / knots) * TAU + (rnd() - 0.5) * 0.7;
    const d = 0.34 + rnd() * 0.16;
    const [cx, cy] = [Math.cos(a) * d, Math.sin(a) * d * 0.86];
    for (let i = 0; i < 5; i++) {
      const b = (i / 5) * TAU + rnd() * 0.9;
      const e = i ? 0.17 + rnd() * 0.07 : 0;
      const r = 0.155 + rnd() * 0.045;
      flowers.push({ x: cx + Math.cos(b) * e, y: cy + Math.sin(b) * e, r, lit: 0.3 + 0.44 * rnd() });
    }
  }
  flowers.push({ x: 0, y: 0, r: 0.19, lit: 0.34 });
  flowers.sort((p, q) => p.lit - q.lit);
  for (const f of flowers) cell.disc(f.x, f.y, f.r * 0.5, 0.22);
  for (const f of flowers) {
    const petals: Leaf[] = [];
    floret(petals, rnd, f.x, f.y, f.r, f.lit);
    for (const l of petals) cell.leaf(l);
    eyes(cell, [[f.x, f.y, f.r * 0.2]]);
  }
}

/**
 * A whole lobe of blossom: heaps of it, each white on its crown and in its neighbor's shade at its foot,
 * the rim broken into single flowers. (As `puff`, laid with flowers.)
 */
function cloud(cell: LeafCell, rnd: () => number): void {
  const turn = rnd() * TAU;
  const heaps = [{ x: (rnd() - 0.5) * 0.14, y: -0.06, r: 0.46 }];
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + (rnd() - 0.5) * 0.5) / 6) * TAU;
    const r = 0.2 + rnd() * 0.13;
    const d = 0.85 - r - rnd() * 0.08;
    heaps.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r });
  }
  heaps.sort((p, q) => q.y - p.y);
  for (const h of heaps) cell.disc(h.x, h.y, h.r * 0.95, 0.3);
  heaps.forEach((h, k) => {
    const count = Math.round(74 * h.r * h.r) + 4;
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963 + turn + k;
      const d = Math.sqrt((i + 0.5) / count) * h.r;
      const [x, y] = [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d];
      const petals: Leaf[] = [];
      const lit = 0.46 + 0.34 * ((y - h.y) / h.r) + 0.3 * (rnd() - 0.5) + k * 0.02;
      floret(petals, rnd, x, y, 0.1 + rnd() * 0.035, lit);
      for (const l of petals) cell.leaf(l);
    }
  });
}

/** A ball lit from the upper left, with a shine on it: an apple, a plum, a cherry, a haw. */
function ball(cell: LeafCell, x: number, y: number, r: number, tall = 1, shine = true): void {
  const reach = r * Math.max(1, tall) + 0.08;
  const [x0, x1, y0, y1] = [texel(x - reach), texel(x + reach), texel(y - reach), texel(y + reach)];
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const u = (px + 0.5) / HALF - 1 - x;
      const v = ((py + 0.5) / HALF - 1 - y) / tall;
      const d = Math.sqrt(u * u + v * v);
      const m = r - d;
      const i = py * LEAF_CELL + px;
      if (m > cell.inside[i]!) cell.inside[i] = m;
      if (m <= 0) continue;
      const lit = 0.5 + (0.3 * (v - u * 0.7)) / r - 0.16 * Math.pow(d / r, 4);
      const spot = shine && Math.hypot(u + r * 0.32, v - r * 0.36) < r * 0.2;
      cell.lit[i] = spot ? 1 : Math.min(0.84, Math.max(0.08, lit));
    }
}

/** A round fruit on its stalk, a dimple at the top of it. */
function fruitCut(cell: LeafCell, rnd: () => number): void {
  const side = rnd() < 0.5 ? -1 : 1;
  cell.twig(0, 0.5, side * (0.06 + 0.1 * rnd()), 0.88, 0.045, 0.035, 0.08);
  ball(cell, 0, -0.1, 0.72 + 0.06 * rnd(), 0.96);
  eyes(cell, [[side * 0.04, 0.5, 0.11]]);
}

/** Two or three cherries hanging by their stalks from one place. */
function cherries(cell: LeafCell, rnd: () => number): void {
  const n = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (n === 2 ? 0.62 : 0.52) + (rnd() - 0.5) * 0.1;
    const y = -0.42 + (i % 2) * 0.16 + rnd() * 0.1;
    cell.twig(x * 0.1, 0.86, x, y + 0.2, 0.035, 0.03, 0.3);
    ball(cell, x, y, 0.29, 1);
  }
}

/** Roses in a cluster: open ones, whorled to a dark heart, and a bud or two at the edge. */
function roses(cell: LeafCell, rnd: () => number): void {
  const turn = rnd() * TAU;
  const n = 3 + Math.floor(rnd() * 2);
  const heads = Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * TAU;
    return { x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.38, r: 0.36 + rnd() * 0.1 };
  });
  for (let i = 0; i < 3; i++) {
    const a = turn + 0.6 + (i / 3) * TAU;
    const way = a + (rnd() - 0.5);
    cell.leaf({
      x: Math.cos(a) * 0.72,
      y: Math.sin(a) * 0.7,
      dx: Math.cos(way),
      dy: Math.sin(way),
      len: 0.16,
      wide: 0.1,
      lit: 0.5,
    });
  }
  heads.sort((p, q) => q.y - p.y);
  for (const h of heads) {
    cell.disc(h.x, h.y, h.r * 0.8, 0.42);
    const spin = rnd() * TAU;
    for (const [ring, count, out, size, lit] of [
      [0, 6, 0.62, 0.52, 0.66],
      [1, 5, 0.36, 0.4, 0.52],
      [2, 3, 0.15, 0.26, 0.36],
    ] as const)
      for (let i = 0; i < count; i++) {
        const a = spin + ring * 0.7 + (i / count) * TAU;
        // (A petal lies across the way out, and curls: its edge is the light part.)
        cell.leaf({
          x: h.x + Math.cos(a) * h.r * out,
          y: h.y + Math.sin(a) * h.r * out,
          dx: -Math.sin(a),
          dy: Math.cos(a),
          len: h.r * size,
          wide: h.r * size * 0.62,
          lit: lit + 0.14 * Math.sin(a) + (rnd() - 0.5) * 0.08,
        });
      }
    eyes(cell, [[h.x, h.y, h.r * 0.13]]);
  }
}

/** A bunch of haws: small round berries on short stalks, among a leaf or two. */
function haws(cell: LeafCell, rnd: () => number): void {
  const turn = rnd() * TAU;
  for (let i = 0; i < 8; i++) {
    const a = turn + i * 2.399963;
    const d = 0.18 + 0.44 * Math.sqrt(i / 8);
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d * 0.86 - 0.08];
    cell.twig(0, 0.72, x, y, 0.025, 0.02, 0.24);
  }
  for (let i = 7; i >= 0; i--) {
    const a = turn + i * 2.399963;
    const d = 0.18 + 0.44 * Math.sqrt(i / 8);
    ball(cell, Math.cos(a) * d, Math.sin(a) * d * 0.86 - 0.08, 0.19 + rnd() * 0.04, 1);
  }
}

/** One cut of a kind (`variant` 0 to `LEAF_VARIANTS` - 1), the same every time. */
export function leafCut(kind: LeafKind, variant: number): LeafCell {
  const cell = new LeafCell();
  const rnd = stream(kind * 977 + variant * 131 + 17);
  if (kind === LEAF_KIND.broad) spray(cell, rnd, 27, 0.17, 0.088, 1.5);
  else if (kind === LEAF_KIND.needle) tuft(cell, rnd);
  else if (kind === LEAF_KIND.small) spray(cell, rnd, 33, 0.125, 0.062, 1.3);
  else if (kind === LEAF_KIND.puff) puff(cell, rnd, false);
  else if (kind === LEAF_KIND.lace) puff(cell, rnd, true);
  else if (kind === LEAF_KIND.strand) strand(cell, rnd);
  else if (kind === LEAF_KIND.twig) twigs(cell, rnd);
  else if (kind === LEAF_KIND.bough) bough(cell, rnd);
  else if (kind === LEAF_KIND.spike) spike(cell, rnd);
  else if (kind === LEAF_KIND.bell) bells(cell, rnd);
  else if (kind === LEAF_KIND.fallen) fallen(cell, rnd);
  else if (kind === LEAF_KIND.needles) needles(cell, rnd);
  else if (kind === LEAF_KIND.blossom) blossom(cell, rnd);
  else if (kind === LEAF_KIND.cloud) cloud(cell, rnd);
  else if (kind === LEAF_KIND.fruit) fruitCut(cell, rnd);
  else if (kind === LEAF_KIND.cherries) cherries(cell, rnd);
  else if (kind === LEAF_KIND.rose) roses(cell, rnd);
  else if (kind === LEAF_KIND.haws) haws(cell, rnd);
  else fronds(cell, rnd);
  // Nothing reaches the card's edge: the atlas's cells end outside the outline, so no mip blends one cut
  // into its neighbor.
  for (let py = 0; py < LEAF_CELL; py++)
    for (let px = 0; px < LEAF_CELL; px++) {
      const u = Math.abs((px + 0.5) / HALF - 1);
      const v = Math.abs((py + 0.5) / HALF - 1);
      const i = py * LEAF_CELL + px;
      const rim = 0.955 - Math.max(u, v);
      cell.inside[i] = Math.min(cell.inside[i]!, rim);
      if (cell.mass) cell.mass[i] = Math.min(cell.mass[i]!, rim);
    }
  return cell;
}

/**
 * The atlas's bytes (RGBA: R how far inside the outline, 0.5 at it; G the light of the leaf that covers
 * the texel, 0.5 its cut's own middle; B as R, of the cut closed up into one mass), the same every time.
 */
export function leafMaskData(): { data: Uint8Array; width: number; height: number } {
  const width = LEAF_VARIANTS * LEAF_CELL;
  const height = LEAF_ROWS * LEAF_CELL;
  const data = new Uint8Array(width * height * 4);
  const byte = (x: number): number => Math.min(255, Math.max(0, Math.round(x * 255)));
  for (const kind of Object.values(LEAF_KIND)) {
    const { first, count } = leafCuts(kind);
    const row = Math.floor(kind);
    for (let variant = first; variant < first + count; variant++) {
      const cell = leafCut(kind, variant);
      for (let py = 0; py < LEAF_CELL; py++)
        for (let px = 0; px < LEAF_CELL; px++) {
          const i = py * LEAF_CELL + px;
          const o = ((row * LEAF_CELL + py) * width + variant * LEAF_CELL + px) * 4;
          data[o] = byte(0.5 + cell.inside[i]! * LEAF_GAIN);
          data[o + 1] = byte(cell.lit[i]!);
          data[o + 2] = byte(0.5 + (cell.mass ?? cell.inside)[i]! * LEAF_GAIN);
          data[o + 3] = 255;
        }
    }
  }
  return { data, width, height };
}

let atlas: DataTexture | null = null;

/** The baked leaf masks as one mipmapped texture, made on first use and shared by every material. */
export function leafMaskAtlas(): DataTexture {
  if (atlas) return atlas;
  const { data, width, height } = leafMaskData();
  atlas = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

/**
 * The cut in a fragment shader: one fetch from the atlas (`uLeafAtlas`). A card picks one of the
 * `LEAF_VARIANTS` cuts of its kind (`LEAF_KIND`) by its `id` and may mirror it, so a crown shows
 * thirty-two a kind, overlapping at every size and turn of light. x is positive inside; y is the light
 * of the leaf there beside its neighbors' (-0.5 in their shade to 0.5 clear of them). `soft` (0 near to
 * 1 far) relaxes the outline to an uneven lump as the card shrinks toward a few pixels (an off-center
 * round, its place and size from the id: never a centered disc, a crown of coins is a pattern again),
 * and a card that small skips the fetch. Cells end outside the outline, so the mips never bleed one cut
 * into the next. `qLeafMass` is the same for the fine kinds (whips, twigs, ferns, pine boughs): `shut` (0 to 1)
 * closes them up into one mass, before their parts get too thin to draw, and what were gaps between them
 * stay as shade.
 */
export const LEAF_MASK_GLSL = /* glsl */ `
uniform sampler2D uLeafAtlas;
vec3 qLeafCut(vec2 uv, float id, float kind) {
  float row = floor(kind + 0.1);
  float shared = step(${LEAF_SHARED}.0, row);
  float variant = floor(fract(id * 7.31) * (1.0 - 0.5 * shared) * ${LEAF_VARIANTS}.0) + ${LEAF_VARIANTS / 2}.0 * step(0.25, kind - row);
  vec2 c = uv * 0.5 + 0.5;
  c.x = fract(id * 13.7) < 0.5 ? c.x : 1.0 - c.x;
  vec3 s = texture2D(uLeafAtlas, (vec2(variant, row) + c) / vec2(${LEAF_VARIANTS}.0, ${LEAF_ROWS}.0)).rgb - 0.5;
  return vec3(s.r / ${LEAF_GAIN}.0, s.g, s.b / ${LEAF_GAIN}.0);
}
vec2 qLeafMask(vec2 uv, float id, float soft, float kind) {
  vec2 off = vec2(fract(id * 5.37), fract(id * 9.71)) - 0.5;
  float lump = (kind > 2.5 ? 0.78 : 0.62) + 0.14 * fract(id * 3.19) - length(uv - off * 0.3);
  if (soft > 0.995) return vec2(lump, 0.0);
  vec3 s = qLeafCut(uv, id, kind);
  return vec2(mix(s.x, lump, soft), s.y * (1.0 - soft));
}
vec2 qLeafMass(vec2 uv, float id, float shut, float kind) {
  vec3 s = qLeafCut(uv, id, kind);
  return vec2(mix(s.x, s.z, shut), s.y - 0.34 * shut * (1.0 - smoothstep(-0.1, 0.0, s.x)));
}
`;

/** Kit material, vertex head: the card varying (xy the place on the card, z 0 or 1 plus the card's id). */
export const KIT_CARD_VERTEX_HEAD = /* glsl */ `
varying vec3 vQCard;
float qKitCardSize = 0.0;
`;

/** Kit material, with the sway (before the surface id is used): decode a card corner, read it as a leaf. */
export const KIT_CARD_DECODE = /* glsl */ `
vQCard = vec3(0.0);
if (surface > ${(CARD_SURFACE - 0.5).toFixed(1)}) {
  float qCk = surface - ${CARD_SURFACE.toFixed(1)};
  float qCorner = mod(qCk, 4.0);
  qKitCardSize = ${CARD_SIZE_MIN.toFixed(3)} + floor(qCk / 4.0) * ${CARD_SIZE_STEP.toFixed(3)};
  vQCard.xy = vec2(qCorner > 0.5 && qCorner < 2.5 ? 1.0 : -1.0, qCorner > 1.5 ? 1.0 : -1.0);
  vQCard.z = 1.0 + fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vQSurf = 13.0;
}
`;

/** Kit material, after `project_vertex`: spread the card's corners in view space. */
export const KIT_CARD_PROJECT = /* glsl */ `
if (vQCard.z > 0.5) {
  float qCs = length(modelMatrix[0].xyz);
#ifdef USE_INSTANCING
  qCs *= length(instanceMatrix[0].xyz);
#endif
#ifdef USE_BATCHING
  qCs *= length(batchingMatrix[0].xyz);
#endif
  // A card facing well away from the eye sits behind its own clump: it keeps no area. And a crown
  // sheds cards with distance, each by its own rank (the crown material's rule, treeMaterial.ts).
  float qKeep = mix(1.0, 0.36, smoothstep(15.0, 42.0, length(mvPosition.xyz)));
  float qSize = clamp((qKeep - fract(vQCard.z)) * 10.0 + 1.0, 0.0, 1.0) * (1.0 + 0.3 * (1.0 - qKeep));
  if (dot(normalize(transformedNormal), normalize(-mvPosition.xyz)) > -0.3)
    mvPosition.xy += vQCard.xy * 0.92 * qKitCardSize * qSize * qCs;
  // (The quad is cut to 0.92 of the card: its corners are always empty.)
  vQCard.xy *= 0.92;
  gl_Position = projectionMatrix * mvPosition;
}
`;

/** Kit material, fragment head and the cut (in `color_fragment`, before the surface's pattern). */
export const KIT_CARD_FRAGMENT_HEAD = /* glsl */ `
varying vec3 vQCard;
${LEAF_MASK_GLSL}
`;
export const KIT_CARD_FRAGMENT = /* glsl */ `
if (vQCard.z > 0.5) {
  float qSoft = smoothstep(0.16, 0.5, length(fwidth(vQCard.xy)));
  vec2 qM = qLeafMask(vQCard.xy, fract(vQCard.z), qSoft, 0.0);
  if (qM.x < 0.0) discard;
  diffuseColor.rgb *= 1.0 + (0.07 * vQCard.y + 0.3 * qM.y) * (1.0 - 0.7 * qSoft);
}
`;
