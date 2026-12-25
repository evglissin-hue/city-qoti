// Roofs: gable, hip, half-hip (jerkinhead), gambrel (barn), lean-to and mansard shapes, in
// tile, slate, thatch or shingle. No roof here is ruled: the eaves sweep out flatter than the slope
// above them, the ridge dips a little between its gables, and the courses were laid by eye (`Curve`).
// Slopes are drawn as courses: each course a strip a little steeper than the roof with a small riser
// at its foot, lighter along its lit lower edge than where the next one shades it, so rows of tiles
// and shingles catch the light. Thatch is thick and round-nosed under a cut block ridge. Gable ends
// are closed by `gableEnds`.
import { hash4, mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { eraRoof, eraSet } from './era';

/** The surface each roof material is drawn in (shingles take the tile courses). */
export const ROOF_SURFACE: Record<RoofMaterial, number> = {
  tile: SURFACE.tile,
  slate: SURFACE.slate,
  thatch: SURFACE.thatch,
  shingle: SURFACE.tile,
};

export type RoofShape = 'gable' | 'hip' | 'halfHip' | 'gambrel' | 'lean' | 'mansard';

/** A mansard's knee: how far up the roof's height its steep lower slope ends. */
const MANSARD_KNEE = 0.78;

/**
 * How far in from the eave a mansard's knee stands, for a roof `rise` high and `half` across to
 * the middle: a steep slope, about 70 degrees, that never eats more than 45% of the half width.
 */
function mansardInset(rise: number, half: number): number {
  return Math.min(half * 0.45, rise * MANSARD_KNEE * 0.34);
}
export type RoofMaterial = 'tile' | 'slate' | 'thatch' | 'shingle';

export interface RoofSpec {
  shape: RoofShape;
  material: RoofMaterial;
  /** Outline including the overhang. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Eave and ridge heights. For a lean-to the ridge is the high side at c0. */
  y0: number;
  y1: number;
  color: number;
  /** Fascia, verge boards and the underside. */
  trim: number;
  ridgeAlongX: boolean;
  rnd: () => number;
  /** Skip the courses (low detail). */
  plain?: boolean;
  /** Underside color (defaults to deep shade: shadowed timber, or a dark thatch, never pale). */
  soffit?: number;
  /** A lean-to's high side at c1 instead of c0 (for lean-tos on the low sides of a wall). */
  highAtC1?: boolean;
  /**
   * Sides flush with a party wall ('l' x-, 'r' x+), or run under a bigger roof ('k' z-, 'f' z+): no
   * verge boards there.
   */
  flush?: string;
  /** How far the eaves lift as they sweep out, in tiles (absent: by material, `curveOf`). */
  bell?: number;
  /** How far the ridge dips in the middle, in tiles (absent: by material and length). */
  sag?: number;
}

/** Base colors per roof material when no swatch is chosen. */
export const ROOF_MATERIAL_COLORS: Record<RoofMaterial, number> = {
  tile: palette.roofTerracotta,
  slate: palette.roofSlate,
  thatch: palette.roofThatch,
  shingle: 0xa58a72,
};

const COURSE_DEPTH: Record<RoofMaterial, number> = { tile: 0.13, slate: 0.1, thatch: 0.24, shingle: 0.09 };
const LIP: Record<RoofMaterial, number> = { tile: 0.03, slate: 0.016, thatch: 0.035, shingle: 0.018 };
/** The ridge cap pokes this far past the gable edge (the verge plus this stays modest). */
const RIDGE_REACH = 0.012;
const THICK: Record<RoofMaterial, number> = { tile: 0.06, slate: 0.05, thatch: 0.16, shingle: 0.05 };

/**
 * How a roof leaves the ruler. `bell`: the eaves are lifted this far and the slope runs down onto
 * them in a curve, the sprocketed eaves of an old house. `sag`: the ridge has dipped this far in the
 * middle, and the slopes with it. Both only ever lift the eaves or lower the ridge's middle, so the
 * walls below, built to the straight planes, never show through.
 */
interface Curve {
  bell: number;
  sag: number;
}

/** How far up the roof's height the eaves' curve reaches. */
const BELL_REACH = 0.44;
const BELL: Record<RoofMaterial, number> = { tile: 0.06, slate: 0.045, thatch: 0.055, shingle: 0.055 };
/** The ridge's dip, per tile of its length, and the most of it. */
const SAG: Record<RoofMaterial, number> = { tile: 0.026, slate: 0.018, thatch: 0.032, shingle: 0.034 };
const MAX_SAG = 0.075;

/** A roof's curve: its own where it asks for one, straight in the Age of Steam and on lean-tos. */
export function curveOf(spec: RoofSpec, steam = false): Curve {
  const bends = spec.shape !== 'lean' && spec.shape !== 'mansard' && !spec.plain && !steam;
  const rise = spec.y1 - spec.y0;
  // A well's little cover bends less than a barn.
  const size = bends ? Math.min(1, rise / 0.5) : 0;
  const len = spec.ridgeAlongX ? spec.x1 - spec.x0 : spec.z1 - spec.z0;
  return {
    bell: spec.bell ?? BELL[spec.material] * size,
    sag: spec.sag ?? Math.min(MAX_SAG, SAG[spec.material] * len) * size,
  };
}

/** How far a roof's eaves stand above its straight planes' (`RoofSpec.y0`). */
export function eavesLift(spec: RoofSpec, steam = false): number {
  return curveOf(spec, steam).bell;
}

type Warp = (p: V3) => V3;

/** Carries a point of the ruled roof to where the curve has it. */
function warpOf(spec: RoofSpec, curve: Curve): Warp {
  const { bell, sag } = curve;
  if (bell <= 0 && sag <= 0) return (p) => p;
  const { y0, y1, ridgeAlongX } = spec;
  const lo = ridgeAlongX ? spec.x0 : spec.z0;
  const hi = ridgeAlongX ? spec.x1 : spec.z1;
  const mid = (lo + hi) / 2;
  const reach = (hi - lo) / 2 || 1;
  return (p) => {
    const t = Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0)));
    const q = Math.max(0, 1 - t / BELL_REACH);
    const along = ((ridgeAlongX ? p[0] : p[2]) - mid) / reach;
    return [p[0], p[1] + bell * q * q - sag * t * Math.max(0, 1 - along * along), p[2]];
  };
}

/**
 * A little random stream of a roof part's own, keyed by where it stands: what the hand does to a
 * roof (a course laid crooked, a patch of newer tiles, moss) leaves the kit's stream as it was.
 */
function handOf(a: V3, b: V3, salt: number): () => number {
  let k = 0;
  const x = a[0] * 7.3 + b[2] * 3.1;
  const y = a[1] * 5.7 + b[1] * 2.3;
  const z = a[2] * 6.1 + b[0] * 4.7;
  return () => hash4(x, y, z, salt * 101 + ++k * 7);
}

/** The underside of an overhang: shadowed timber or a deep shade of the thatch. */
export function soffitOf(spec: RoofSpec): number {
  return spec.soffit ?? (spec.material === 'thatch' ? lighten(spec.color, 0.3) : lighten(spec.trim, 0.6));
}

/** How far a gable roof reaches past its gable wall: the same on both slopes, and modest. */
export const VERGE_OVERHANG = 0.05;

function lighten(hex: number, k: number): number {
  const ch = (sh: number): number => Math.min(255, Math.round(((hex >> sh) & 255) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function lerp3(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function add(a: V3, n: V3, k: number): V3 {
  return [a[0] + n[0] * k, a[1] + n[1] * k, a[2] + n[2] * k];
}

function normalOf(a: V3, b: V3, c: V3, up: V3): V3 {
  const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0) n = [-n[0], -n[1], -n[2]];
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** A roof being drawn: its spec, its curve, and the ruled points carried onto it. */
interface Lay {
  spec: RoofSpec;
  warp: Warp;
  bent: boolean;
}

/**
 * One roof plane: bottom-left, bottom-right (the eave), top-right, top-left (toward the ridge; equal
 * for a triangle), on the ruled roof. `out` is any vector pointing up and out of the roof.
 */
function slope(s: ShapeBuilder, lay: Lay, bl: V3, br: V3, tr: V3, tl: V3, out: V3, color: number): void {
  const { spec, warp } = lay;
  const n = normalOf(bl, br, same(tl, tr) ? tr : tl, out);
  const m = spec.material;
  const roofSurface = ROOF_SURFACE[m];
  if (s.low) {
    // The far level is the plane itself (half a lip up, the courses' average) and the eave's
    // thickness; the courses run silently so the random draws match the near level. The curve is a
    // pixel from there: only the eave's height and the ridge's own are kept. Every plane goes straight
    // up by the same, so two of them still meet along a hip (each lifted along its own normal, they
    // parted, and a line of grass ran down every hip in the valley).
    s.nearOnly(() => slopeNear(s, lay, bl, br, tr, tl, n, color));
    s.essential(() => {
      const lip = LIP[m] * 0.5;
      const [wl, wr] = [warp(bl), warp(br)];
      const raised = (v: V3): V3 => [v[0], v[1] + lip, v[2]];
      s.surface(roofSurface).jitter(0.025);
      s.quad(raised(wl), raised(wr), raised(tr), raised(tl), color, n);
      s.jitter(0);
      // Only a slope that starts at the eaves shows its thickness (not a half-hip's or gambrel's
      // upper slope, which starts at the break), and the little hip over a half-hip's gable.
      const littleHip = spec.shape === 'halfHip' && same(tl, tr);
      if (Math.abs(bl[1] - spec.y0) > 1e-3 && !littleHip) {
        s.surface(SURFACE.plain);
        return;
      }
      const eaveOut: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
      s.surface(m === 'thatch' ? roofSurface : SURFACE.timber);
      // (The little hip's edge hangs straight down, to under the top of the gable behind it.)
      const under = (v: V3): V3 => (littleHip ? [v[0], v[1] - THICK[m] - 0.08, v[2]] : add(v, n, -THICK[m]));
      s.quad(under(wl), under(wr), raised(wr), raised(wl), m === 'thatch' ? color : spec.trim, eaveOut);
      s.surface(SURFACE.plain);
    });
    return;
  }
  slopeNear(s, lay, bl, br, tr, tl, n, color);
}

function same(a: V3, b: V3): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function dist(a: V3, b: V3): number {
  return Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2);
}

/** The width of roof one hand laid at a time, in tiles: where a course may wander, and a tint end. */
const LAID = 0.36;
/** How far a course's edge wanders, as a share of its depth. */
const WANDER: Record<RoofMaterial, number> = { tile: 0.26, slate: 0.2, thatch: 0.5, shingle: 0.44 };

function slopeNear(s: ShapeBuilder, lay: Lay, bl: V3, br: V3, tr: V3, tl: V3, n: V3, color: number): void {
  const { spec, warp } = lay;
  const m = spec.material;
  const thatch = m === 'thatch';
  const rnd = spec.rnd;
  const roofSurface = ROOF_SURFACE[m];
  const courses = spec.plain ? 1 : Math.max(2, Math.round(dist(bl, tl) / COURSE_DEPTH[m]));
  const lip = spec.plain ? 0 : LIP[m];
  const t = THICK[m];
  const wide = Math.max(dist(bl, br), dist(tl, tr));
  const point = same(tl, tr);
  const strips = !lay.bent ? 1 : Math.max(1, Math.min(7, Math.round(wide / LAID / (point ? 1.5 : 1))));
  const hand = handOf(bl, br, 1);
  // Risers face down the slope; keep their normal level so they read as a lit lip, not an underside.
  const downhill: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
  // A point of the slope, `u` along the eave and `v` up it.
  const at = (u: number, v: number): V3 => warp(lerp3(lerp3(bl, br, u), lerp3(tl, tr, u), v));
  // The courses' edges, laid by eye: straight where a neighbor or a verge must meet them.
  const edge = (k: number): V3[] => {
    const row: V3[] = [];
    for (let i = 0; i <= strips; i++) {
      const loose = i > 0 && i < strips && k > 0 && k < courses;
      row.push(at(i / strips, (k + (loose ? (hand() - 0.5) * WANDER[m] : 0)) / courses));
    }
    return row;
  };
  // How sun-bleached the roof is where each strip begins: soft patches, not one flat coat.
  const fade = (): number[] =>
    Array.from({ length: strips + 1 }, () => (lay.bent ? 1 + (hand() - 0.5) * (thatch ? 0.09 : 0.11) : 1));
  let low = edge(0);
  let lowFade = fade();
  for (let k = 0; k < courses; k++) {
    const high = edge(k + 1);
    const highFade = fade();
    const f0 = k / courses;
    const f1 = (k + 1) / courses;
    // Thatch rows sit a little proud of the next; tiles and slates vary gently course by course.
    const hex = thatch ? vary(color, rnd, 0.5) : vary(color, rnd, m === 'slate' ? 0.9 : 0.6);
    const riser = thatch ? lighten(hex, 1.06) : lighten(vary(hex, rnd, 0.3), 0.9);
    // The course's own face, measured at its end where the ridge has not dipped: every strip of it
    // shades alike and lays its pattern in one line.
    const e0 = at(0, f0);
    const face = normalOf(add(e0, n, lip), add(at(1, f0), n, lip), at(point ? 0.5 : 0, f1), n);
    for (let i = 0; i < strips; i++) {
      // Now and then a patch of tiles came from another batch (thatch is laid all of a piece).
      const odd = lay.bent && !thatch ? hand() : 0.5;
      const batch = odd < 0.08 ? 0.9 : odd > 0.94 ? 1.08 : 1;
      const lit = 1.03 + 0.03 * f0;
      const shaded = thatch ? 0.98 : 0.94;
      const [a, b, c, d] = [low[i]!, low[i + 1]!, high[i + 1]!, high[i]!];
      s.surface(roofSurface);
      s.quadK(
        add(a, n, lip),
        add(b, n, lip),
        c,
        d,
        face,
        hex,
        batch * lit * lowFade[i]!,
        batch * lit * lowFade[i + 1]!,
        batch * shaded * highFade[i + 1]!,
        batch * shaded * highFade[i]!,
      );
      // Thatch rows show a sunlit, combed edge; tiles and slates a shadowed lip.
      if (lip > 0) s.quad(a, b, add(b, n, lip), add(a, n, lip), riser, downhill);
    }
    low = high;
    lowFade = highFade;
  }
  // The underside follows the curve, the strip at the eaves last (its fascia shares its edge).
  const down: V3 = [-n[0], -n[1], -n[2]];
  s.surface(SURFACE.timber);
  const spans = lay.bent && !point ? Math.max(1, Math.min(3, Math.round(wide / 0.9))) : 1;
  const breaks = lay.bent ? [1, 0.3, 0] : [1, 0];
  for (let r = 0; r < breaks.length - 1; r++)
    for (let i = 0; i < spans; i++) {
      const [v1, v0] = [breaks[r]!, breaks[r + 1]!];
      const [u0, u1] = [i / spans, (i + 1) / spans];
      s.quad(
        add(at(u0, v0), n, -t),
        add(at(u1, v0), n, -t),
        add(at(u1, v1), n, -t),
        add(at(u0, v1), n, -t),
        soffitOf(spec),
        down,
      );
    }
  // The eave fascia only belongs to a slope that starts at the eaves. A half-hip's upper slopes and
  // end triangles and a gambrel's upper slopes start at a break; a fascia there is a loose slab
  // hanging below the roof (the far level skips it for the same reason). The random draw stays so
  // the stream matches either way.
  const fasciaHex = thatch ? vary(color, rnd, 1.2) : spec.trim;
  if (Math.abs(bl[1] - spec.y0) <= 1e-3) {
    const [wl, wr] = [warp(bl), warp(br)];
    const eaveOut: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
    if (thatch && !spec.plain) {
      // Thatch ends in a round nose, not a cut slab.
      s.surface(roofSurface);
      nose(s, wl, wr, n, unit(eaveOut), t, lip, fasciaHex);
    } else s.quad(add(wl, n, -t), add(wr, n, -t), add(wr, n, lip), add(wl, n, lip), fasciaHex, eaveOut);
    s.surface(SURFACE.plain);
    icicles(s, add(wl, n, -t), add(wr, n, -t), eaveOut);
    if (lay.bent) moss(s, at, n, wide, dist(bl, tl), lip, color, thatch, handOf(bl, br, 2));
  }
  s.surface(SURFACE.plain);
}

function unit(v: V3): V3 {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** The rounded edge of a slab of thatch from a to b: a brow, a chin and a tuck back under. */
function nose(s: ShapeBuilder, a: V3, b: V3, n: V3, out: V3, t: number, lip: number, hex: number): void {
  // (Depth below the top surface, reach past the edge, and how lit each part is.)
  const prof: readonly (readonly [number, number, number])[] = [
    [lip, 0, 1.05],
    [-t * 0.3, 0.018, 1],
    [-t * 0.72, 0.012, 0.9],
    [-t, -0.012, 0.74],
  ];
  const pt = (p: V3, i: number): V3 => add(add(p, n, prof[i]![0]), out, prof[i]![1]);
  for (let i = 0; i + 1 < prof.length; i++) {
    const [k0, k1] = [prof[i]![2], prof[i + 1]![2]];
    s.quadK(
      pt(a, i),
      pt(b, i),
      pt(b, i + 1),
      pt(a, i + 1),
      [out[0], 0.55 - i * 0.5, out[2]],
      hex,
      k0,
      k0,
      k1,
      k1,
    );
  }
}

/** A cushion or two of moss where the rain runs off slowest, low on a slope wide enough to grow it. */
function moss(
  s: ShapeBuilder,
  at: (u: number, v: number) => V3,
  n: V3,
  wide: number,
  long: number,
  lip: number,
  color: number,
  thatch: boolean,
  hand: () => number,
): void {
  if (wide < 0.9 || long < 0.5) return;
  const count = Math.floor(hand() * (thatch ? 2.2 : 3.2));
  s.surface(SURFACE.plain);
  for (let i = 0; i < count; i++) {
    const u = 0.1 + 0.8 * hand();
    const v = 0.06 + 0.36 * hand() * hand();
    const ru = (0.05 + 0.07 * hand()) / wide;
    const rv = (0.035 + 0.045 * hand()) / long;
    const hex = mixHex(color, palette.roofMoss, 0.55 + 0.35 * hand());
    const lift = lip + 0.012;
    const mid = add(at(u, v), n, lift + 0.012);
    const ring: V3[] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283;
      const r = 0.72 + 0.5 * hand();
      const uu = Math.max(0.02, Math.min(0.98, u + Math.cos(a) * ru * r));
      const vv = Math.max(0.01, Math.min(0.98, v + Math.sin(a) * rv * r));
      ring.push(add(at(uu, vv), n, lift - 0.008));
    }
    const pale = lighten(hex, 1.1);
    for (let k = 0; k < 7; k++) s.triN(mid, ring[k]!, ring[(k + 1) % 7]!, n, pale, hex, hex);
  }
}

/**
 * An icicle's glow value: 20 (clear of the homes' codes, homeCodes.ts), plus its rank (0 to 15:
 * low ranks form first), plus its length as a share of ICICLE_MAX.
 */
export const ICICLE_GLOW = 20;
export const ICICLE_RANKS = 16;
/** The longest an icicle grows, in tiles. */
export const ICICLE_MAX = 0.25;

/**
 * Icicles along an eave from a to b (the near make only). Each is built with no length: a
 * small ring under the eave and a tip at its middle, the tip's normal straight down, and `glow`
 * carrying its rank and its length. A material that knows frost (the client's, render/frost.ts)
 * draws the tip down by the length as the frost deepens, lower ranks first; any other material
 * (a thumbnail, a blueprint) shows nothing. Seeded from the eave's own place, so the kit's random
 * stream is as it was.
 */
function icicles(s: ShapeBuilder, a: V3, b: V3, outward: V3): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const count = len < 1 ? 0 : Math.min(6, Math.floor(len / 0.36));
  if (count < 2 || Math.abs(dy) > 0.02) return;
  let h = Math.floor(a[0] * 977 + a[2] * 613 + b[0] * 389 + b[2] * 241 + a[1] * 131) >>> 0 || 1;
  const rnd = (): number => {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    return h / 4294967296;
  };
  const ice = 0xdcebf5;
  const pale = 0xf4f9fc;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.2 + 0.6 * rnd()) / count;
    const long = rnd();
    const length = 0.07 + 0.17 * long;
    const r = 0.012 + 0.011 * long;
    const rank = Math.floor(rnd() * ICICLE_RANKS);
    // The spike's open side is toward the wall: its middle corner points out from the eave.
    const turn = Math.atan2(outward[2], outward[0]) - 2.0944 + (rnd() - 0.5) * 0.5;
    const c: V3 = [a[0] + dx * u, a[1] + dy * u - 0.004, a[2] + dz * u];
    s.glow(ICICLE_GLOW + rank + Math.min(0.99, length / ICICLE_MAX));
    const ring: V3[] = [];
    const out: V3[] = [];
    for (let k = 0; k < 3; k++) {
      const t = turn + (k / 3) * 6.283;
      out.push([Math.cos(t), 0, Math.sin(t)]);
      ring.push([c[0] + Math.cos(t) * r, c[1], c[2] + Math.sin(t) * r]);
    }
    // Two faces of a three-sided spike (the third is against the eave's shade): flat until the tip
    // is drawn down, and wound to face out once it is.
    for (let k = 0; k < 2; k++)
      s.triNv(ring[k]!, ring[k + 1]!, c, out[k]!, out[k + 1]!, [0, -1, 0], ice, ice, pale, [0, -1, 0]);
  }
  s.glow(0);
}

/** The roof proper. Returns the ridge height actually used (thatch sits a little higher). */
export function roofPart(s: ShapeBuilder, spec: RoofSpec): void {
  // A structural part: its far version draws even inside a kit's decoration.
  s.essential(() => roofBody(s, spec));
}

function roofBody(s: ShapeBuilder, asked: RoofSpec): void {
  // The era lays its own material (slate where thatch was) and paints the woodwork.
  const set = eraSet(s);
  const spec: RoofSpec = set
    ? { ...asked, ...eraRoof(set, asked.material, asked.color), trim: mixHex(set.paint, 0x8a8478, 0.3) }
    : asked;
  const { x0, z0, x1, z1, y0, y1, ridgeAlongX } = spec;
  // Work in (a along the ridge, c across it) and map back to x, z.
  const P = (a: number, y: number, c: number): V3 => (ridgeAlongX ? [a, y, c] : [c, y, a]);
  const a0 = ridgeAlongX ? x0 : z0;
  const a1 = ridgeAlongX ? x1 : z1;
  const c0 = ridgeAlongX ? z0 : x0;
  const c1 = ridgeAlongX ? z1 : x1;
  const cm = (c0 + c1) / 2;
  const half = (c1 - c0) / 2;
  const up = (dc: number): V3 => (ridgeAlongX ? [0, 1, dc] : [dc, 1, 0]);
  const end = (da: number): V3 => (ridgeAlongX ? [da, 1, 0] : [0, 1, da]);
  const color = spec.color;
  const curve = curveOf(spec, !!set);
  const lay: Lay = { spec, warp: warpOf(spec, curve), bent: curve.bell > 0 || curve.sag > 0 };
  switch (spec.shape) {
    case 'gable': {
      slope(s, lay, P(a0, y0, c1), P(a1, y0, c1), P(a1, y1, cm), P(a0, y1, cm), up(1), color);
      slope(s, lay, P(a1, y0, c0), P(a0, y0, c0), P(a0, y1, cm), P(a1, y1, cm), up(-1), color);
      verges(s, lay, P, a0, a1, c0, c1, cm, y0, y1);
      ridge(s, lay, P(a0 - RIDGE_REACH, y1, cm), P(a1 + RIDGE_REACH, y1, cm), 0.05, (y1 - y0) / half);
      break;
    }
    case 'hip': {
      const inset = Math.min(half, (a1 - a0) / 2);
      const ra0 = a0 + inset;
      const ra1 = a1 - inset;
      slope(s, lay, P(a0, y0, c1), P(a1, y0, c1), P(ra1, y1, cm), P(ra0, y1, cm), up(1), color);
      slope(s, lay, P(a1, y0, c0), P(a0, y0, c0), P(ra0, y1, cm), P(ra1, y1, cm), up(-1), color);
      slope(s, lay, P(a0, y0, c0), P(a0, y0, c1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), color);
      slope(s, lay, P(a1, y0, c1), P(a1, y0, c0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), color);
      if (ra1 > ra0) ridge(s, lay, P(ra0, y1, cm), P(ra1, y1, cm), 0.05, (y1 - y0) / half);
      for (const [ea, ra] of [
        [a0, ra0],
        [a1, ra1],
      ] as const) {
        for (const ec of [c0, c1]) ridge(s, lay, P(ea, y0, ec), P(ra, y1, cm), 0.035);
      }
      break;
    }
    case 'halfHip': {
      // A gable whose ends are clipped near the top by a small hip.
      const yc = y0 + (y1 - y0) * 0.58;
      const k = (yc - y0) / (y1 - y0);
      const cc0 = c0 + half * k;
      const cc1 = c1 - half * k;
      const inset = Math.min((a1 - a0) / 4, half * (1 - k) * 0.9);
      const ra0 = a0 + inset;
      const ra1 = a1 - inset;
      for (const [ce, cc, dir] of [
        [c1, cc1, 1],
        [c0, cc0, -1],
      ] as const) {
        const lower =
          dir > 0
            ? [P(a0, y0, ce), P(a1, y0, ce), P(a1, yc, cc), P(a0, yc, cc)]
            : [P(a1, y0, ce), P(a0, y0, ce), P(a0, yc, cc), P(a1, yc, cc)];
        slope(s, lay, lower[0]!, lower[1]!, lower[2]!, lower[3]!, up(dir), color);
        const upper =
          dir > 0
            ? [P(a0, yc, cc), P(a1, yc, cc), P(ra1, y1, cm), P(ra0, y1, cm)]
            : [P(a1, yc, cc), P(a0, yc, cc), P(ra0, y1, cm), P(ra1, y1, cm)];
        slope(s, lay, upper[0]!, upper[1]!, upper[2]!, upper[3]!, up(dir), color);
      }
      slope(s, lay, P(a0, yc, cc0), P(a0, yc, cc1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), color);
      slope(s, lay, P(a1, yc, cc1), P(a1, yc, cc0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), color);
      verges(s, lay, P, a0, a1, c0, c1, cm, y0, yc, cc0, cc1);
      ridge(s, lay, P(ra0, y1, cm), P(ra1, y1, cm), 0.05, (y1 - y0) / half);
      for (const [ea, ra] of [
        [a0, ra0],
        [a1, ra1],
      ] as const) {
        for (const ec of [cc0, cc1]) ridge(s, lay, P(ea, yc, ec), P(ra, y1, cm), 0.03);
      }
      break;
    }
    case 'gambrel': {
      // Barn roof: a steep lower slope to the knee, a shallow upper slope to the ridge.
      const yk = y0 + (y1 - y0) * 0.62;
      const ck0 = c0 + half * 0.32;
      const ck1 = c1 - half * 0.32;
      slope(s, lay, P(a0, y0, c1), P(a1, y0, c1), P(a1, yk, ck1), P(a0, yk, ck1), up(0.4), color);
      slope(s, lay, P(a0, yk, ck1), P(a1, yk, ck1), P(a1, y1, cm), P(a0, y1, cm), up(1), color);
      slope(s, lay, P(a1, y0, c0), P(a0, y0, c0), P(a0, yk, ck0), P(a1, yk, ck0), up(-0.4), color);
      slope(s, lay, P(a1, yk, ck0), P(a0, yk, ck0), P(a0, y1, cm), P(a1, y1, cm), up(-1), color);
      for (const ae of [a0, a1]) {
        const da = ae === a0 ? -1 : 1;
        for (const [p0, p1] of [
          [P(ae, y0, c0), P(ae, yk, ck0)],
          [P(ae, yk, ck0), P(ae, y1, cm)],
          [P(ae, y0, c1), P(ae, yk, ck1)],
          [P(ae, yk, ck1), P(ae, y1, cm)],
        ] as const)
          board(s, lay, p0, p1, ridgeAlongX ? [da, 0, 0] : [0, 0, da]);
      }
      ridge(
        s,
        lay,
        P(a0 - RIDGE_REACH, y1, cm),
        P(a1 + RIDGE_REACH, y1, cm),
        0.05,
        (y1 - yk) / (half * 0.68),
      );
      break;
    }
    case 'mansard': {
      // A steep lower slope to the knee on every open side, a shallow hipped cap above it. An end
      // flush with a party wall stands straight (the gable end closes it); an open end is hipped.
      const yk = y0 + (y1 - y0) * MANSARD_KNEE;
      const m = mansardInset(y1 - y0, half);
      const flushA0 = ridgeAlongX && !!spec.flush?.includes('l');
      const flushA1 = ridgeAlongX && !!spec.flush?.includes('r');
      const ka0 = flushA0 ? a0 : a0 + m;
      const ka1 = flushA1 ? a1 : a1 - m;
      const kc0 = c0 + m;
      const kc1 = c1 - m;
      slope(s, lay, P(a0, y0, c1), P(a1, y0, c1), P(ka1, yk, kc1), P(ka0, yk, kc1), up(0.35), color);
      slope(s, lay, P(a1, y0, c0), P(a0, y0, c0), P(ka0, yk, kc0), P(ka1, yk, kc0), up(-0.35), color);
      if (!flushA0)
        slope(s, lay, P(a0, y0, c0), P(a0, y0, c1), P(ka0, yk, kc1), P(ka0, yk, kc0), end(-0.35), color);
      if (!flushA1)
        slope(s, lay, P(a1, y0, c1), P(a1, y0, c0), P(ka1, yk, kc0), P(ka1, yk, kc1), end(0.35), color);
      // The cap: a low hip whose ridge runs to a flush end.
      const capHalf = (kc1 - kc0) / 2;
      const inset = Math.min(capHalf, (ka1 - ka0) / 2);
      const ra0 = flushA0 ? ka0 : ka0 + inset;
      const ra1 = flushA1 ? ka1 : ka1 - inset;
      const cap = vary(color, () => 0.35, 1.2);
      slope(s, lay, P(ka0, yk, kc1), P(ka1, yk, kc1), P(ra1, y1, cm), P(ra0, y1, cm), up(1), cap);
      slope(s, lay, P(ka1, yk, kc0), P(ka0, yk, kc0), P(ra0, y1, cm), P(ra1, y1, cm), up(-1), cap);
      if (!flushA0)
        slope(s, lay, P(ka0, yk, kc0), P(ka0, yk, kc1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), cap);
      if (!flushA1)
        slope(s, lay, P(ka1, yk, kc1), P(ka1, yk, kc0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), cap);
      // A lead roll along the knee, and down the open corners.
      for (const kc of [kc0, kc1]) ridge(s, lay, P(ka0, yk, kc), P(ka1, yk, kc), 0.028);
      for (const [flush, ea, ka] of [
        [flushA0, a0, ka0],
        [flushA1, a1, ka1],
      ] as const) {
        if (flush) continue;
        ridge(s, lay, P(ka, yk, kc0), P(ka, yk, kc1), 0.028);
        for (const [ec, kc] of [
          [c0, kc0],
          [c1, kc1],
        ] as const)
          ridge(s, lay, P(ea, y0, ec), P(ka, yk, kc), 0.028);
      }
      break;
    }
    case 'lean': {
      // High side at c0, low eave at c1 (or the other way round with highAtC1).
      const hi = spec.highAtC1 ? c1 : c0;
      const lo = spec.highAtC1 ? c0 : c1;
      const dir = spec.highAtC1 ? -1 : 1;
      if (spec.highAtC1)
        slope(s, lay, P(a1, y0, lo), P(a0, y0, lo), P(a0, y1, hi), P(a1, y1, hi), up(dir), color);
      else slope(s, lay, P(a0, y0, lo), P(a1, y0, lo), P(a1, y1, hi), P(a0, y1, hi), up(dir), color);
      for (const ae of [a0, a1]) {
        const da = ae === a0 ? -1 : 1;
        board(s, lay, P(ae, y0, lo), P(ae, y1, hi), ridgeAlongX ? [da, 0, 0] : [0, 0, da]);
      }
      board(s, lay, P(a0, y1, hi), P(a1, y1, hi), ridgeAlongX ? [0, 0, -dir] : [-dir, 0, 0]);
      break;
    }
  }
}

/**
 * The verge along a slope's gable edge a to b (eave end to top end), facing `out`: the slab's
 * own round edge for thatch, a barge board for tile, slate and shingle. It is cut square to the
 * slope (not vertical), so it reads as the roof's edge, on both slopes of a gable alike, and follows
 * the eaves' curve. Far off it is one straight board: without it the gap under the slab's edge showed
 * the grass behind the house, a green line up every gable.
 */
function board(s: ShapeBuilder, lay: Lay, a: V3, b: V3, out: V3): void {
  const { spec, warp } = lay;
  const thatch = spec.material === 'thatch';
  // The draw comes before the level check, so the far level keeps the same random stream.
  const hex = thatch ? vary(spec.color, spec.rnd, 1.4) : spec.trim;
  const e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const u: V3 = [out[0], 0, out[2]];
  let n: V3 = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  n = unit(n);
  // Thatch: the slab's own edge. Others: a barge board a little proud of the tiles and a little
  // deeper than the slab.
  const t = THICK[spec.material] + (thatch ? 0.02 : 0.03);
  const lip = spec.plain ? 0.01 : LIP[spec.material] + (thatch ? 0 : 0.01);
  const o: V3 = [u[0] * 0.012, 0, u[2] * 0.012];
  if (s.low) {
    const [p, q] = [warp(a), warp(b)];
    s.surface(thatch ? SURFACE.thatch : SURFACE.timber);
    s.quad(add(p, n, lip), add(q, n, lip), add(add(q, n, -t), o, 1), add(add(p, n, -t), o, 1), hex, out);
    s.surface(SURFACE.plain);
    return;
  }
  // The curve is all in the lowest part of the slope: the board bends there and runs straight above.
  const cuts = lay.bent && a[1] <= spec.y0 + 1e-3 ? [0, 0.12, 0.26, 0.46, 1] : [0, 1];
  s.surface(thatch ? SURFACE.thatch : SURFACE.timber);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const p = warp(lerp3(a, b, cuts[i]!));
    const q = warp(lerp3(a, b, cuts[i + 1]!));
    if (thatch && !spec.plain) nose(s, p, q, n, u, t, lip, hex);
    else s.quad(add(p, n, lip), add(q, n, lip), add(add(q, n, -t), o, 1), add(add(p, n, -t), o, 1), hex, out);
  }
  s.surface(SURFACE.plain);
}

function verges(
  s: ShapeBuilder,
  lay: Lay,
  P: (a: number, y: number, c: number) => V3,
  a0: number,
  a1: number,
  c0: number,
  c1: number,
  cm: number,
  y0: number,
  yTop: number,
  cc0 = cm,
  cc1 = cm,
): void {
  const { spec } = lay;
  for (const ae of [a0, a1]) {
    const da = ae === a0 ? -1 : 1;
    // (A small roof running back into a bigger one has no verge where it goes under: 'k' or 'f'.)
    if (spec.flush?.includes(spec.ridgeAlongX ? (da < 0 ? 'l' : 'r') : da < 0 ? 'k' : 'f')) continue;
    const out: V3 = spec.ridgeAlongX ? [da, 0, 0] : [0, 0, da];
    board(s, lay, P(ae, y0, c0), P(ae, yTop, cc0), out);
    board(s, lay, P(ae, y0, c1), P(ae, yTop, cc1), out);
  }
}

/** The length of one ridge tile (or one lump of a thatched hip), in tiles. */
const RIDGE_TILE = 0.19;

/**
 * A ridge (or hip) cap from a to b, following the roof's curve: ridge tiles laid end to end, each
 * its own shade, or a roll of thatch. A thatched roof's own ridge (`fall`, how steeply the slopes
 * drop from it, tiles down a tile across) is a cut block instead (`blockRidge`).
 */
function ridge(s: ShapeBuilder, lay: Lay, a: V3, b: V3, r = 0.05, fall = 0): void {
  const { spec, warp } = lay;
  const thatch = spec.material === 'thatch';
  const rr = thatch ? r * 1.6 : r;
  const hex = thatch
    ? vary(spec.color, spec.rnd, 1.5)
    : spec.material === 'shingle'
      ? spec.trim
      : vary(spec.color, spec.rnd, 1.6);
  const len = dist(a, b);
  // Far off a roof's own ridge is a fold of its tiles or straw over the top, and hips have none.
  if (s.low) {
    if (fall > 0 && len > 1e-4) foldedRidge(s, lay, a, b, thatch ? 0.13 : 0.075, fall, hex);
    return;
  }
  if (len < 1e-4) return;
  s.surface(ROOF_SURFACE[spec.material]);
  if (thatch && fall > 0 && lay.bent) {
    blockRidge(s, lay, a, b, fall, hex);
    s.surface(SURFACE.plain);
    return;
  }
  const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const side = unit([f[2], 0, -f[0]]);
  const prof: readonly (readonly [number, number])[] = [
    [-1, -0.7],
    [-0.62, 0.34],
    [0, 0.55],
    [0.62, 0.34],
    [1, -0.7],
  ];
  const pieces = lay.bent ? Math.max(1, Math.min(12, Math.round(len / RIDGE_TILE))) : 1;
  const hand = handOf(a, b, 3);
  const pt = (base: V3, i: number, k: number): V3 => {
    const [u, v] = prof[i]!;
    return [base[0] + side[0] * u * rr * k, base[1] + v * rr * k, base[2] + side[2] * u * rr * k];
  };
  for (let j = 0; j < pieces; j++) {
    const p = warp(lerp3(a, b, j / pieces));
    const q = warp(lerp3(a, b, (j + 1) / pieces));
    // Every tile tucks under the next one's lip.
    const [kp, kq] = pieces > 1 ? [1.06, 0.95] : [1, 1];
    const tint = pieces > 1 ? 0.93 + 0.14 * hand() : 1;
    for (let i = 0; i < prof.length - 1; i++) {
      const [u0, v0] = prof[i]!;
      const [u1, v1] = prof[i + 1]!;
      const out: V3 = [side[0] * (u0 + u1), v0 + v1 + 0.3, side[2] * (u0 + u1)];
      s.quadK(
        pt(p, i, kp),
        pt(q, i, kq),
        pt(q, i + 1, kq),
        pt(p, i + 1, kp),
        out,
        hex,
        tint,
        tint,
        tint,
        tint,
      );
    }
  }
  for (const [base, dir] of [
    [warp(a), -1],
    [warp(b), 1],
  ] as const) {
    for (let i = 1; i < prof.length - 1; i++)
      s.tri(pt(base, 0, 1), pt(base, i, 1), pt(base, i + 1, 1), hex, [f[0] * dir, 0, f[2] * dir]);
  }
  s.surface(SURFACE.plain);
}

/** A ridge from afar: a strip down each slope from the top, `w` across, a little proud of the roof. */
function foldedRidge(s: ShapeBuilder, lay: Lay, a: V3, b: V3, w: number, fall: number, hex: number): void {
  const { warp, spec } = lay;
  const f = unit([b[0] - a[0], 0, b[2] - a[2]]);
  const [p, q] = [warp(a), warp(b)];
  const lift = LIP[spec.material] + 0.03;
  s.surface(ROOF_SURFACE[spec.material]);
  for (const k of [-1, 1]) {
    const side: V3 = [f[2] * k, 0, -f[0] * k];
    const down = (v: V3): V3 => [v[0] + side[0] * w, v[1] - w * fall + lift, v[2] + side[2] * w];
    const crown = (v: V3): V3 => [v[0], v[1] + lift, v[2]];
    s.quad(crown(p), crown(q), down(q), down(p), hex, [side[0], 1, side[2]]);
  }
  s.surface(SURFACE.plain);
}

/**
 * The block a thatcher finishes a ridge with: a second coat of straw folded over it, proud of the
 * slopes, its lower edge cut in points, pinned down by a line of split hazel.
 */
function blockRidge(s: ShapeBuilder, lay: Lay, a: V3, b: V3, fall: number, hex: number): void {
  const { warp, spec } = lay;
  const len = dist(a, b);
  const f = unit([b[0] - a[0], 0, b[2] - a[2]]);
  const points = Math.max(3, Math.round(len / 0.21));
  const run = Math.sqrt(1 + fall * fall);
  const proud = LIP.thatch + 0.018;
  const hazel = mixHex(spec.trim, spec.color, 0.35);
  for (const dir of [-1, 1]) {
    const side: V3 = [f[2] * dir, 0, -f[0] * dir];
    const n: V3 = [(side[0] * fall) / run, 1 / run, (side[2] * fall) / run];
    // A point `u` along the ridge and `down` the slope from it, `lift` proud of the roof.
    const at = (u: number, down: number, lift: number): V3 => {
      const p = lerp3(a, b, u);
      const c = down / run;
      return add(warp([p[0] + side[0] * c, p[1] - c * fall, p[2] + side[2] * c]), n, lift);
    };
    const crest = (u: number): V3 => {
      const p = warp(lerp3(a, b, u));
      return [p[0], p[1] + proud * 1.25, p[2]];
    };
    const [top, mid, tip] = [lighten(hex, 1.07), lighten(hex, 0.97), lighten(hex, 0.88)];
    for (let i = 0; i < points; i++) {
      const u0 = i / points;
      const u1 = (i + 1) / points;
      const um = (u0 + u1) / 2;
      const [c0, c1] = [crest(u0), crest(u1)];
      const [e0, e1, em] = [at(u0, 0.12, proud), at(u1, 0.12, proud), at(um, 0.2, proud * 0.9)];
      s.triN(c0, c1, e1, n, top, top, mid);
      s.triN(c0, e1, e0, n, top, mid, mid);
      s.triN(e0, e1, em, n, mid, mid, tip);
      // The cut edge, thick enough to throw a line of shade (its own soft one: it is straw, not a slot).
      const cut = lighten(hex, 0.7);
      for (const [p, q, pu, qu, pd, qd] of [
        [e0, em, u0, um, 0.12, 0.2],
        [em, e1, um, u1, 0.2, 0.12],
      ] as const) {
        const [lp, lq] = [at(pu, pd, 0.004), at(qu, qd, 0.004)];
        s.triN(p, q, lq, n, cut, cut, cut, [side[0], -0.2, side[2]]);
        s.triN(p, lq, lp, n, cut, cut, cut, [side[0], -0.2, side[2]]);
      }
      s.quad(
        at(u0, 0.074, proud + 0.004),
        at(u1, 0.074, proud + 0.004),
        at(u1, 0.092, proud + 0.004),
        at(u0, 0.092, proud + 0.004),
        hazel,
        n,
      );
    }
    // Its two ends.
    for (const [u, k] of [
      [0, -1],
      [1, 1],
    ] as const)
      s.tri(crest(u), at(u, 0.12, proud), at(u, 0.12, 0), lighten(hex, 0.85), [f[0] * k, 0, f[2] * k]);
  }
}

/** Height of the roof's top surface across the ridge at `c` (in the roof's across coordinate), at a gable. */
function profile(spec: RoofSpec, c: number, bell = 0): number {
  const y = ruled(spec, c);
  const q = Math.max(0, 1 - (y - spec.y0) / (spec.y1 - spec.y0) / BELL_REACH);
  return y + bell * q * q;
}

/** The same on the ruled roof, before the eaves' curve. */
function ruled(spec: RoofSpec, c: number): number {
  const { y0, y1 } = spec;
  const c0 = spec.ridgeAlongX ? spec.z0 : spec.x0;
  const c1 = spec.ridgeAlongX ? spec.z1 : spec.x1;
  const cm = (c0 + c1) / 2;
  const half = (c1 - c0) / 2;
  const dc = Math.abs(c - cm);
  switch (spec.shape) {
    case 'lean':
      return spec.highAtC1
        ? y0 + ((y1 - y0) * (c - c0)) / (c1 - c0)
        : y1 - ((y1 - y0) * (c - c0)) / (c1 - c0);
    case 'gambrel': {
      const yk = y0 + (y1 - y0) * 0.62;
      const dk = half * 0.68;
      return dc >= dk ? y0 + ((yk - y0) * (half - dc)) / (half - dk) : yk + ((y1 - yk) * (dk - dc)) / dk;
    }
    case 'halfHip':
      return Math.min(y0 + (y1 - y0) * (1 - dc / half), y0 + (y1 - y0) * 0.58);
    case 'mansard': {
      const yk = y0 + (y1 - y0) * MANSARD_KNEE;
      const m = mansardInset(y1 - y0, half);
      const dk = half - m;
      return dc >= dk ? y0 + ((yk - y0) * (half - dc)) / m : yk + ((y1 - yk) * (dk - dc)) / dk;
    }
    default:
      return y0 + (y1 - y0) * (1 - dc / half);
  }
}

/**
 * Closes the gable ends under a gable, half-hip, gambrel or lean-to roof with wall material, from
 * the top of the walls (y) up to the underside of the roof. (wx0, wz0, wx1, wz1) is the wall outline.
 */
export function gableEnds(
  s: ShapeBuilder,
  spec: RoofSpec,
  wx0: number,
  wz0: number,
  wx1: number,
  wz1: number,
  y: number,
  hex: number,
): void {
  if (spec.shape === 'hip') return;
  const along = spec.ridgeAlongX;
  // A mansard's open ends are hipped: only an end flush with a party wall has a gable to close.
  const mansard = spec.shape === 'mansard';
  if (mansard && !(along && spec.flush)) return;
  const P = (a: number, yy: number, c: number): V3 => (along ? [a, yy, c] : [c, yy, a]);
  const a0 = along ? wx0 : wz0;
  const a1 = along ? wx1 : wz1;
  const c0 = along ? wz0 : wx0;
  const c1 = along ? wz1 : wx1;
  const rc0 = along ? spec.z0 : spec.x0;
  const rc1 = along ? spec.z1 : spec.x1;
  const cm = (rc0 + rc1) / 2;
  const half = (rc1 - rc0) / 2;
  // Points along the top: the wall corners and the roof's breaks in between.
  const cs: number[] = [c0];
  // (The gable follows the eaves' curve where the wall stands under it.)
  const bell = curveOf(spec, !!eraSet(s)).bell;
  if (spec.shape === 'gable') cs.push(cm);
  if (bell > 0 && (spec.shape === 'gable' || spec.shape === 'halfHip'))
    cs.push(cm - half * (1 - BELL_REACH), cm + half * (1 - BELL_REACH));
  if (spec.shape === 'gambrel') cs.push(cm - half * 0.68, cm, cm + half * 0.68);
  if (mansard) {
    const dk = half - mansardInset(spec.y1 - spec.y0, half);
    cs.push(cm - dk, cm, cm + dk);
  }
  // A half-hip's little hip plane is level across the ridge, at a height set by how far the wall
  // stands in from the roof's end: the gable rises until it meets that plane.
  let cap = Infinity;
  if (spec.shape === 'halfHip') {
    const ra0 = along ? spec.x0 : spec.z0;
    const ra1 = along ? spec.x1 : spec.z1;
    const k = 0.58;
    const yc = spec.y0 + (spec.y1 - spec.y0) * k;
    const inset = Math.min((ra1 - ra0) / 4, half * (1 - k) * 0.9);
    const delta = Math.max(0, a0 - ra0);
    cap = yc + (spec.y1 - yc) * Math.min(1, delta / inset) * 0.95;
    const dc = half * (1 - (cap - spec.y0) / (spec.y1 - spec.y0));
    cs.push(cm - dc, cm + dc);
  }
  cs.push(c1);
  const t = THICK[spec.material] + 0.01;
  const roofAt = (c: number): number =>
    spec.shape === 'halfHip'
      ? Math.min(profile({ ...spec, shape: 'gable' }, c, bell), cap)
      : profile(spec, c, bell);
  const top = cs
    .filter((c) => c >= c0 - 1e-6 && c <= c1 + 1e-6)
    .sort((a, b) => a - b)
    .map((c) => [c, Math.max(y, roofAt(c) - t)] as const);
  for (const ae of [a0, a1]) {
    if (mansard && !spec.flush?.includes(ae === a0 ? 'l' : 'r')) continue;
    const out: V3 = along ? [ae === a0 ? -1 : 1, 0, 0] : [0, 0, ae === a0 ? -1 : 1];
    // The gable is convex, so a fan from its first corner closes it in the fewest triangles.
    const ring: V3[] = [P(ae, y, c0), ...top.map(([c, yy]) => P(ae, yy, c)), P(ae, y, c1)];
    s.essential(() => {
      for (let i = 1; i < ring.length - 1; i++) s.tri(ring[0]!, ring[i]!, ring[i + 1]!, hex, out);
    });
  }
}
