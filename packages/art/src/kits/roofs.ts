// Roofs: gable, hip, half-hip (jerkinhead), gambrel (barn), lean-to and mansard shapes, in
// tile, slate, thatch or shingle. Slopes are drawn as courses: each course a strip a little
// steeper than the roof with a small riser at its foot, so rows of tiles and shingles catch the
// light. Thatch is thick and soft-edged with a rolled ridge. Gable ends are closed by `gableEnds`.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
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
  /** Sides flush with a party wall ('l' x-, 'r' x+): no verge boards there. */
  flush?: string;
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

/**
 * One roof plane: bottom-left, bottom-right (the eave), top-right, top-left (toward the ridge; equal
 * for a triangle). `out` is any vector pointing up and out of the roof.
 */
function slope(
  s: ShapeBuilder,
  spec: RoofSpec,
  bl: V3,
  br: V3,
  tr: V3,
  tl: V3,
  out: V3,
  color: number,
): void {
  const n = normalOf(bl, br, tl[0] === tr[0] && tl[1] === tr[1] && tl[2] === tr[2] ? tr : tl, out);
  const m = spec.material;
  const roofSurface = ROOF_SURFACE[m];
  if (s.low) {
    // The far level is the plane itself (half a lip up, the courses' average) and the eave's
    // thickness; the courses run silently so the random draws match the near level.
    s.nearOnly(() => slopeNear(s, spec, bl, br, tr, tl, n, color));
    s.essential(() => {
      const lip = LIP[m] * 0.5;
      s.surface(roofSurface).jitter(0.025);
      s.quad(add(bl, n, lip), add(br, n, lip), add(tr, n, lip), add(tl, n, lip), color, n);
      s.jitter(0);
      // Only a slope that starts at the eaves shows its thickness (not a half-hip's or gambrel's
      // upper slope, which starts at the break).
      if (Math.abs(bl[1] - spec.y0) > 1e-3) {
        s.surface(SURFACE.plain);
        return;
      }
      const eaveOut: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
      s.surface(m === 'thatch' ? roofSurface : SURFACE.timber);
      s.quad(
        add(bl, n, -THICK[m]),
        add(br, n, -THICK[m]),
        add(br, n, lip),
        add(bl, n, lip),
        m === 'thatch' ? color : spec.trim,
        eaveOut,
      );
      s.surface(SURFACE.plain);
    });
    return;
  }
  slopeNear(s, spec, bl, br, tr, tl, n, color);
}

function slopeNear(
  s: ShapeBuilder,
  spec: RoofSpec,
  bl: V3,
  br: V3,
  tr: V3,
  tl: V3,
  n: V3,
  color: number,
): void {
  const m = spec.material;
  const rnd = spec.rnd;
  const roofSurface = ROOF_SURFACE[m];
  const len = Math.sqrt((tl[0] - bl[0]) ** 2 + (tl[1] - bl[1]) ** 2 + (tl[2] - bl[2]) ** 2);
  const courses = spec.plain ? 1 : Math.max(2, Math.round(len / COURSE_DEPTH[m]));
  const lip = spec.plain ? 0 : LIP[m];
  const t = THICK[m];
  // Risers face down the slope; keep their normal level so they read as a lit lip, not an underside.
  const downhill: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
  for (let k = 0; k < courses; k++) {
    const f0 = k / courses;
    const f1 = (k + 1) / courses;
    const a = lerp3(bl, tl, f0);
    const b = lerp3(br, tr, f0);
    const c = lerp3(br, tr, f1);
    const d = lerp3(bl, tl, f1);
    // Thatch rows sit a little proud of the next; tiles and slates vary gently course by course.
    const hex = m === 'thatch' ? vary(color, rnd, 0.5) : vary(color, rnd, m === 'slate' ? 0.9 : 0.6);
    const a2 = add(a, n, lip);
    const b2 = add(b, n, lip);
    s.surface(roofSurface);
    s.quad(a2, b2, c, d, hex, n);
    // Thatch rows show a sunlit, combed edge; tiles and slates a shadowed lip.
    if (lip > 0) s.quad(a, b, b2, a2, m === 'thatch' ? lighten(hex, 1.12) : vary(hex, rnd, 0.3), downhill);
  }
  // Underside and the eave fascia.
  const down: V3 = [-n[0], -n[1], -n[2]];
  s.surface(SURFACE.timber);
  s.quad(add(bl, n, -t), add(br, n, -t), add(tr, n, -t), add(tl, n, -t), soffitOf(spec), down);
  // The eave fascia only belongs to a slope that starts at the eaves. A half-hip's upper slopes and
  // end triangles and a gambrel's upper slopes start at a break; a fascia there is a loose slab
  // hanging below the roof (the far level skips it for the same reason). The random draw stays so
  // the stream matches either way.
  const fasciaHex = m === 'thatch' ? vary(color, rnd, 1.2) : spec.trim;
  if (Math.abs(bl[1] - spec.y0) <= 1e-3) {
    const eaveOut: V3 = [bl[0] - tl[0], 0, bl[2] - tl[2]];
    s.quad(add(bl, n, -t), add(br, n, -t), add(br, n, lip), add(bl, n, lip), fasciaHex, eaveOut);
    s.surface(SURFACE.plain);
    icicles(s, add(bl, n, -t), add(br, n, -t), eaveOut);
  }
  s.surface(SURFACE.plain);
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
  switch (spec.shape) {
    case 'gable': {
      slope(s, spec, P(a0, y0, c1), P(a1, y0, c1), P(a1, y1, cm), P(a0, y1, cm), up(1), color);
      slope(s, spec, P(a1, y0, c0), P(a0, y0, c0), P(a0, y1, cm), P(a1, y1, cm), up(-1), color);
      verges(s, spec, P, a0, a1, c0, c1, cm, y0, y1);
      ridge(s, spec, P(a0 - RIDGE_REACH, y1, cm), P(a1 + RIDGE_REACH, y1, cm));
      break;
    }
    case 'hip': {
      const inset = Math.min(half, (a1 - a0) / 2);
      const ra0 = a0 + inset;
      const ra1 = a1 - inset;
      slope(s, spec, P(a0, y0, c1), P(a1, y0, c1), P(ra1, y1, cm), P(ra0, y1, cm), up(1), color);
      slope(s, spec, P(a1, y0, c0), P(a0, y0, c0), P(ra0, y1, cm), P(ra1, y1, cm), up(-1), color);
      slope(s, spec, P(a0, y0, c0), P(a0, y0, c1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), color);
      slope(s, spec, P(a1, y0, c1), P(a1, y0, c0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), color);
      if (ra1 > ra0) ridge(s, spec, P(ra0, y1, cm), P(ra1, y1, cm));
      for (const [ea, ra] of [
        [a0, ra0],
        [a1, ra1],
      ] as const) {
        for (const ec of [c0, c1]) ridge(s, spec, P(ea, y0, ec), P(ra, y1, cm), 0.035);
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
        slope(s, spec, lower[0]!, lower[1]!, lower[2]!, lower[3]!, up(dir), color);
        const upper =
          dir > 0
            ? [P(a0, yc, cc), P(a1, yc, cc), P(ra1, y1, cm), P(ra0, y1, cm)]
            : [P(a1, yc, cc), P(a0, yc, cc), P(ra0, y1, cm), P(ra1, y1, cm)];
        slope(s, spec, upper[0]!, upper[1]!, upper[2]!, upper[3]!, up(dir), color);
      }
      slope(s, spec, P(a0, yc, cc0), P(a0, yc, cc1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), color);
      slope(s, spec, P(a1, yc, cc1), P(a1, yc, cc0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), color);
      verges(s, spec, P, a0, a1, c0, c1, cm, y0, yc, cc0, cc1);
      ridge(s, spec, P(ra0, y1, cm), P(ra1, y1, cm));
      for (const [ea, ra] of [
        [a0, ra0],
        [a1, ra1],
      ] as const) {
        for (const ec of [cc0, cc1]) ridge(s, spec, P(ea, yc, ec), P(ra, y1, cm), 0.03);
      }
      break;
    }
    case 'gambrel': {
      // Barn roof: a steep lower slope to the knee, a shallow upper slope to the ridge.
      const yk = y0 + (y1 - y0) * 0.62;
      const ck0 = c0 + half * 0.32;
      const ck1 = c1 - half * 0.32;
      slope(s, spec, P(a0, y0, c1), P(a1, y0, c1), P(a1, yk, ck1), P(a0, yk, ck1), up(0.4), color);
      slope(s, spec, P(a0, yk, ck1), P(a1, yk, ck1), P(a1, y1, cm), P(a0, y1, cm), up(1), color);
      slope(s, spec, P(a1, y0, c0), P(a0, y0, c0), P(a0, yk, ck0), P(a1, yk, ck0), up(-0.4), color);
      slope(s, spec, P(a1, yk, ck0), P(a0, yk, ck0), P(a0, y1, cm), P(a1, y1, cm), up(-1), color);
      for (const ae of [a0, a1]) {
        const da = ae === a0 ? -1 : 1;
        for (const [p0, p1] of [
          [P(ae, y0, c0), P(ae, yk, ck0)],
          [P(ae, yk, ck0), P(ae, y1, cm)],
          [P(ae, y0, c1), P(ae, yk, ck1)],
          [P(ae, yk, ck1), P(ae, y1, cm)],
        ] as const)
          board(s, spec, p0, p1, ridgeAlongX ? [da, 0, 0] : [0, 0, da]);
      }
      ridge(s, spec, P(a0 - RIDGE_REACH, y1, cm), P(a1 + RIDGE_REACH, y1, cm));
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
      slope(s, spec, P(a0, y0, c1), P(a1, y0, c1), P(ka1, yk, kc1), P(ka0, yk, kc1), up(0.35), color);
      slope(s, spec, P(a1, y0, c0), P(a0, y0, c0), P(ka0, yk, kc0), P(ka1, yk, kc0), up(-0.35), color);
      if (!flushA0)
        slope(s, spec, P(a0, y0, c0), P(a0, y0, c1), P(ka0, yk, kc1), P(ka0, yk, kc0), end(-0.35), color);
      if (!flushA1)
        slope(s, spec, P(a1, y0, c1), P(a1, y0, c0), P(ka1, yk, kc0), P(ka1, yk, kc1), end(0.35), color);
      // The cap: a low hip whose ridge runs to a flush end.
      const capHalf = (kc1 - kc0) / 2;
      const inset = Math.min(capHalf, (ka1 - ka0) / 2);
      const ra0 = flushA0 ? ka0 : ka0 + inset;
      const ra1 = flushA1 ? ka1 : ka1 - inset;
      const cap = vary(color, () => 0.35, 1.2);
      slope(s, spec, P(ka0, yk, kc1), P(ka1, yk, kc1), P(ra1, y1, cm), P(ra0, y1, cm), up(1), cap);
      slope(s, spec, P(ka1, yk, kc0), P(ka0, yk, kc0), P(ra0, y1, cm), P(ra1, y1, cm), up(-1), cap);
      if (!flushA0)
        slope(s, spec, P(ka0, yk, kc0), P(ka0, yk, kc1), P(ra0, y1, cm), P(ra0, y1, cm), end(-1), cap);
      if (!flushA1)
        slope(s, spec, P(ka1, yk, kc1), P(ka1, yk, kc0), P(ra1, y1, cm), P(ra1, y1, cm), end(1), cap);
      // A lead roll along the knee, and down the open corners.
      for (const kc of [kc0, kc1]) ridge(s, spec, P(ka0, yk, kc), P(ka1, yk, kc), 0.028);
      for (const [flush, ea, ka] of [
        [flushA0, a0, ka0],
        [flushA1, a1, ka1],
      ] as const) {
        if (flush) continue;
        ridge(s, spec, P(ka, yk, kc0), P(ka, yk, kc1), 0.028);
        for (const [ec, kc] of [
          [c0, kc0],
          [c1, kc1],
        ] as const)
          ridge(s, spec, P(ea, y0, ec), P(ka, yk, kc), 0.028);
      }
      break;
    }
    case 'lean': {
      // High side at c0, low eave at c1 (or the other way round with highAtC1).
      const hi = spec.highAtC1 ? c1 : c0;
      const lo = spec.highAtC1 ? c0 : c1;
      const dir = spec.highAtC1 ? -1 : 1;
      if (spec.highAtC1)
        slope(s, spec, P(a1, y0, lo), P(a0, y0, lo), P(a0, y1, hi), P(a1, y1, hi), up(dir), color);
      else slope(s, spec, P(a0, y0, lo), P(a1, y0, lo), P(a1, y1, hi), P(a0, y1, hi), up(dir), color);
      for (const ae of [a0, a1]) {
        const da = ae === a0 ? -1 : 1;
        board(s, spec, P(ae, y0, lo), P(ae, y1, hi), ridgeAlongX ? [da, 0, 0] : [0, 0, da]);
      }
      board(s, spec, P(a0, y1, hi), P(a1, y1, hi), ridgeAlongX ? [0, 0, -dir] : [-dir, 0, 0]);
      break;
    }
  }
}

/**
 * The verge along a slope's gable edge a to b (eave end to top end), facing `out`: the slab's
 * own thick edge for thatch, a barge board for tile, slate and shingle. It is cut square to the
 * slope (not vertical), so it reads as the roof's edge, on both slopes of a gable alike. Near level
 * only.
 */
function board(s: ShapeBuilder, spec: RoofSpec, a: V3, b: V3, out: V3): void {
  const thatch = spec.material === 'thatch';
  // The draw comes before the level check, so the far level keeps the same random stream.
  const hex = thatch ? vary(spec.color, spec.rnd, 1.4) : spec.trim;
  // The far level draws no verge: an edge a tenth of a tile deep is under a pixel from there, and
  // its eight triangles a gable took three kits past their far budgets.
  if (s.low) return;
  const e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const u: V3 = [out[0], 0, out[2]];
  let n: V3 = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const nl = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  n = [n[0] / nl, n[1] / nl, n[2] / nl];
  // Thatch: the slab's own edge. Others: a barge board a little proud of the tiles and a little
  // deeper than the slab.
  const t = THICK[spec.material] + (thatch ? 0.02 : 0.03);
  const lip = spec.plain ? 0.01 : LIP[spec.material] + (thatch ? 0 : 0.01);
  const o: V3 = [u[0] * 0.012, 0, u[2] * 0.012];
  s.surface(thatch ? SURFACE.thatch : SURFACE.timber);
  s.quad(add(a, n, lip), add(b, n, lip), add(add(b, n, -t), o, 1), add(add(a, n, -t), o, 1), hex, out);
  s.surface(SURFACE.plain);
}

function verges(
  s: ShapeBuilder,
  spec: RoofSpec,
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
  for (const ae of [a0, a1]) {
    const da = ae === a0 ? -1 : 1;
    if (spec.ridgeAlongX && spec.flush?.includes(da < 0 ? 'l' : 'r')) continue;
    const out: V3 = spec.ridgeAlongX ? [da, 0, 0] : [0, 0, da];
    board(s, spec, P(ae, y0, c0), P(ae, yTop, cc0), out);
    board(s, spec, P(ae, y0, c1), P(ae, yTop, cc1), out);
  }
}

/** A ridge (or hip) cap from a to b: rolled for thatch, a capped strip otherwise. */
function ridge(s: ShapeBuilder, spec: RoofSpec, a: V3, b: V3, r = 0.05): void {
  const thatch = spec.material === 'thatch';
  const rr = thatch ? r * 1.6 : r;
  const hex = thatch
    ? vary(spec.color, spec.rnd, 1.5)
    : spec.material === 'shingle'
      ? spec.trim
      : vary(spec.color, spec.rnd, 1.6);
  // Ridge and hip caps are near-only (drawn after their random draw, so the far level matches).
  if (s.low) return;
  s.surface(ROOF_SURFACE[spec.material]);
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
  if (len < 1e-4) return;
  // A five-sided cap (flat top, two shoulders, two skirts) along the line.
  const f: V3 = [d[0] / len, d[1] / len, d[2] / len];
  let side: V3 = [f[2], 0, -f[0]];
  const sl = Math.sqrt(side[0] * side[0] + side[2] * side[2]) || 1;
  side = [side[0] / sl, 0, side[2] / sl];
  const prof: [number, number][] = [
    [-1, -0.7],
    [-0.75, 0.25],
    [0, 0.55],
    [0.75, 0.25],
    [1, -0.7],
  ];
  const pt = (base: V3, i: number): V3 => {
    const [u, v] = prof[i]!;
    return [base[0] + side[0] * u * rr, base[1] + v * rr, base[2] + side[2] * u * rr];
  };
  for (let i = 0; i < prof.length - 1; i++) {
    const [u0, v0] = prof[i]!;
    const [u1, v1] = prof[i + 1]!;
    const out: V3 = [side[0] * (u0 + u1), v0 + v1 + 0.3, side[2] * (u0 + u1)];
    s.quad(pt(a, i), pt(b, i), pt(b, i + 1), pt(a, i + 1), hex, out);
  }
  for (const [base, dir] of [
    [a, -1],
    [b, 1],
  ] as const) {
    for (let i = 1; i < prof.length - 1; i++)
      s.tri(pt(base, 0), pt(base, i), pt(base, i + 1), hex, [f[0] * dir, 0, f[2] * dir]);
  }
  s.surface(SURFACE.plain);
}

/** Height of the roof's top surface across the ridge at `c` (in the roof's across coordinate). */
function profile(spec: RoofSpec, c: number): number {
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
  if (spec.shape === 'gable') cs.push(cm);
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
      ? Math.min(spec.y0 + (spec.y1 - spec.y0) * (1 - Math.abs(c - cm) / half), cap)
      : profile(spec, c);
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
