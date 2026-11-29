// Forest trees (the map's tree layer), about one and a half world units tall when mature.
// `opts.stage` 0 (sapling) to 3 (mature, the default) scales and simplifies; `opts.lod` 'low' is the
// far level for forests: about 16 triangles with the near level's silhouette, height and colors;
// `opts.seed` picks a variant (canopy lumps, lean of the crown, hue).
//
// C3D-1: storybook trees. Oaks are broad, lumpy crowns of several clumps with sunlit tops; birches
// are slender white trunks with airy, tall crowns; pines are stacked, slightly drooping tiers.
// V1C (trees v2): fuller crowns of a few soft blobs (smooth normals, so they shade round rather
// than faceted), a root flare at the foot of the trunk, leaf surface ids, and a far level a tenth
// of the near one's cost. Hedgerows along fields come from the same kit.
//
// V2B (painted green): near oak, birch and fruit crowns are brush dabs (`dabs.ts`) laid over the
// crown's blobs, around a smaller, darker core that shows through the gaps as depth; the far dome
// keeps today's shape with the dabs' tints in its vertex colors. The season's thinning
// (`params.thin`, 1 full to 0 bare) drops dabs in a fixed order and leaves the core, which the
// foliage shader turns to bare twigs in winter. Dab vertices carry a `dab` attribute (1), so the
// shader can keep their autumn color while the core goes to twigs.
import { Float32BufferAttribute, type BufferGeometry } from 'three';
import { ico, lumpRadius, scatterClumps, type ClumpSpec } from '../crown';
import { brushDabs, dabTint, type DabBlob, type DabOptions } from '../dabs';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import type { Kit, KitBuildOptions } from './types';

const STAGE_SCALE = [0.32, 0.52, 0.76, 1];

function stageOf(opts: KitBuildOptions | undefined): number {
  const st = opts?.stage ?? 3;
  return Math.min(3, Math.max(0, Math.round(st)));
}

/** V2B: the season's thinning a build asks for (`params.thin`, 1 full to 0 bare). */
export function thinOf(opts: KitBuildOptions | undefined): number {
  const t = opts?.params?.['thin'];
  return typeof t === 'number' ? Math.min(1, Math.max(0, t)) : 1;
}

/** V2B: the deep shade of a crown's core, seen through the gaps between the dabs. */
export const CORE_SHADE = 0x22361f;

/** V2B: the area-weighted mean color of a set of blobs (what a far crown stands in for). */
export function meanBlobColor(blobs: readonly DabBlob[]): number {
  let w = 0;
  let mean = blobs[0]?.color ?? 0x6a8f3a;
  for (const bl of blobs) {
    const a = bl.radii[0] * bl.radii[1] + bl.radii[1] * bl.radii[2] + bl.radii[0] * bl.radii[2];
    w += a;
    mean = mixHex(mean, bl.color, a / w);
  }
  return mean;
}

/** V2B: blobs whose soft normals point from part way between the crown's heart and their own middle. */
export function toward(blobs: readonly DabBlob[], heart: V3, k: number): DabBlob[] {
  return blobs.map((bl) => ({
    ...bl,
    normalFrom: [
      heart[0] + (bl.center[0] - heart[0]) * k,
      heart[1] + (bl.center[1] - heart[1]) * k,
      heart[2] + (bl.center[2] - heart[2]) * k,
    ] as V3,
  }));
}

/** Sunlit top color for a leaf color. */
function sunlit(hex: number, k = 0.14): number {
  return mixHex(hex, 0xc8e070, k);
}

/** A crown part whose normals are smoothed after the build: center and radii of its ellipsoid. */
interface Soft {
  from: number;
  to: number;
  c: V3;
  r: V3;
}

/**
 * Builds trees and keeps note of the soft parts, so their normals can point out from their own
 * centers (round, painterly shading) once the geometry exists.
 */
/** P4E: a lump of a crown: its own ellipsoid, and the crown whose light it shares. */
interface Lump {
  from: number;
  to: number;
  c: V3;
  r: V3;
  crownC: V3;
  crownR: V3;
  k: number;
}

class TreeBuilder {
  readonly s = new ShapeBuilder();
  private readonly soft: Soft[] = [];
  /** P4E: crown lumps (spherized normals, baked crown light) and twig ranges (`dab` 3). */
  private readonly lumps: Lump[] = [];
  private readonly twigged: [number, number][] = [];
  /** P4E: a tree built from lumps skips the classic height bake (the crown paints its own). */
  bake = true;

  /**
   * P4E: one crown lump: a subdivided icosahedron (`detail` 1 is 80 triangles, 0 is 20) pushed in
   * and out by a smooth noise of its direction (`amp`). Its normals lean from its own surface
   * toward the crown's center by `k` (`build`), and its colors take the crown's light.
   */
  lump(
    c: V3,
    r: V3,
    hex: number,
    seed: number,
    crown: { c: V3; r: V3 },
    detail = 1,
    amp = 0.15,
    k = 0.82,
  ): this {
    const mesh = ico(detail);
    const from = this.s.triangles * 3;
    const pts = mesh.verts.map((d): V3 => {
      const m = lumpRadius(d, seed, amp);
      return [c[0] + d[0] * r[0] * m, c[1] + d[1] * r[1] * m, c[2] + d[2] * r[2] * m];
    });
    for (const [a, b, d] of mesh.faces) {
      const n: V3 = [
        mesh.verts[a]![0] + mesh.verts[b]![0] + mesh.verts[d]![0],
        mesh.verts[a]![1] + mesh.verts[b]![1] + mesh.verts[d]![1],
        mesh.verts[a]![2] + mesh.verts[b]![2] + mesh.verts[d]![2],
      ];
      this.s.triN(pts[a]!, pts[b]!, pts[d]!, n, hex, hex, hex, n);
    }
    this.lumps.push({ from, to: this.s.triangles * 3, c, r, crownC: crown.c, crownR: crown.r, k });
    return this;
  }

  /** P4E: marks the triangles drawn by `fn` as twigs (`dab` 3), where winter snow can rest. */
  twigs(fn: () => void): this {
    const from = this.s.triangles * 3;
    fn();
    this.twigged.push([from, this.s.triangles * 3]);
    return this;
  }

  /** V2B: vertex ranges written as dabs (the `dab` attribute). */
  private readonly dabbed: [number, number][] = [];

  /** V2B: brush dabs over `blobs` (see dabs.ts), marked as dabs for the foliage shader. */
  dabs(blobs: readonly DabBlob[], opts: DabOptions): this {
    const from = this.s.triangles * 3;
    brushDabs(this.s, blobs, opts);
    this.dabbed.push([from, this.s.triangles * 3]);
    return this;
  }

  /**
   * V2B: the core under a crown's dabs: each blob shrunk to `k` of its size, in its color deep in
   * shade, round (soft normals), showing through the gaps as depth. Bare (`thin` 0, no dabs left)
   * it is today's whole crown with its sunlit top, which the foliage shader turns to winter twigs.
   */
  core(
    blobs: readonly DabBlob[],
    k: number,
    seed: number,
    shade: number,
    thin: number,
    detail = 1,
    restDetail = detail,
  ): this {
    const rnd = seeded(seed);
    for (const [i, bl] of blobs.entries()) {
      if (thin <= 0) {
        this.crown(bl.center, bl.radii, bl.color, 1, rnd, 0.1, sunlit(bl.color));
        continue;
      }
      const r: V3 = [bl.radii[0] * k, bl.radii[1] * k, bl.radii[2] * k];
      // P3C: `restDetail` for the clumps after the first: they show only through the gaps, shaded
      // round by their soft normals whatever their facets (an orchard tree's do the same).
      this.crown(bl.center, r, mixHex(bl.color, CORE_SHADE, shade), i === 0 ? detail : restDetail, rnd, 0.06);
    }
    return this;
  }

  /**
   * V2B: the far dome painted with the near dabs' tints: lighter and warmer on top, the mean color
   * round the middle, deeper underneath (`dabTint`), as vertex colors.
   */
  paintedDome(c: V3, r: V3, mean: number, skyLighten: number, phase: number, rnd: () => number): this {
    // Seen from afar the dabs' sunlit tops and the shade between them average out: the mean
    // color a touch deeper (the gaps and the dabs' darker roots), lit a little toward the top.
    const body = mixHex(mean, CORE_SHADE, 0.24);
    const top = dabTint(body, 0.5, skyLighten * 0.5);
    const mid = body;
    const low = mixHex(body, CORE_SHADE, 0.35);
    const from = this.s.triangles * 3;
    const ring: V3[] = [];
    for (let i = 0; i < 5; i++) {
      const a = phase + (i / 5) * Math.PI * 2;
      const k = 1 + (rnd() - 0.5) * 0.12;
      ring.push([c[0] + Math.cos(a) * r[0] * k, c[1] - r[1] * 0.1, c[2] + Math.sin(a) * r[2] * k]);
    }
    const apex: V3 = [c[0], c[1] + r[1], c[2]];
    const bottom: V3 = [c[0], c[1] - r[1] * 0.75, c[2]];
    for (let i = 0; i < 5; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % 5]!;
      const out: V3 = [a[0] + b[0] - 2 * c[0], 0, a[2] + b[2] - 2 * c[2]];
      this.s.triN(a, b, apex, [out[0], 1, out[2]], mid, mid, top);
      this.s.triN(a, b, bottom, [out[0], -1, out[2]], mid, mid, low);
    }
    this.soft.push({ from, to: this.s.triangles * 3, c, r });
    return this;
  }

  /** A canopy blob with smooth normals. */
  crown(c: V3, r: V3, hex: number, detail: number, rnd: () => number, wobble: number, topHex?: number): this {
    const from = this.s.triangles * 3;
    this.s.blob(c[0], c[1], c[2], r[0], r[1], r[2], hex, detail, rnd, wobble, topHex);
    this.soft.push({ from, to: this.s.triangles * 3, c, r });
    return this;
  }

  /**
   * A cheap round crown for the far level: a pentagonal bipyramid (10 triangles) squashed below,
   * smooth-shaded, turned by `phase`.
   */
  dome(c: V3, r: V3, hex: number, topHex: number, phase: number, rnd: () => number): this {
    const from = this.s.triangles * 3;
    const ring: V3[] = [];
    for (let i = 0; i < 5; i++) {
      const a = phase + (i / 5) * Math.PI * 2;
      const k = 1 + (rnd() - 0.5) * 0.12;
      ring.push([c[0] + Math.cos(a) * r[0] * k, c[1] - r[1] * 0.1, c[2] + Math.sin(a) * r[2] * k]);
    }
    const top: V3 = [c[0], c[1] + r[1], c[2]];
    const bottom: V3 = [c[0], c[1] - r[1] * 0.75, c[2]];
    for (let i = 0; i < 5; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % 5]!;
      this.s.tri(a, b, top, topHex, [a[0] + b[0] - 2 * c[0], 1, a[2] + b[2] - 2 * c[2]]);
      this.s.tri(a, b, bottom, hex, [a[0] + b[0] - 2 * c[0], -1, a[2] + b[2] - 2 * c[2]]);
    }
    this.soft.push({ from, to: this.s.triangles * 3, c, r });
    return this;
  }

  /** A cone without its hidden base, for the far pine tiers (`seg` triangles). */
  cone(
    cx: number,
    cz: number,
    r: number,
    y0: number,
    y1: number,
    hex: number,
    seg: number,
    phase: number,
  ): this {
    for (let i = 0; i < seg; i++) {
      const a0 = phase + (i / seg) * Math.PI * 2;
      const a1 = phase + ((i + 1) / seg) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      this.s.tri(
        [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r],
        [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r],
        [cx, y1, cz],
        hex,
        [Math.cos(mid), 0.4, Math.sin(mid)],
      );
    }
    return this;
  }

  /** An open three-sided trunk for the far level (6 triangles, no caps). */
  stick(r0: number, r1: number, h: number, hex: number): this {
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * Math.PI * 2;
      const a1 = ((i + 1) / 3) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      this.s.quad(
        [Math.cos(a0) * r0, 0, Math.sin(a0) * r0],
        [Math.cos(a1) * r0, 0, Math.sin(a1) * r0],
        [Math.cos(a1) * r1, h, Math.sin(a1) * r1],
        [Math.cos(a0) * r1, h, Math.sin(a0) * r1],
        hex,
        [Math.cos(mid), 0, Math.sin(mid)],
      );
    }
    return this;
  }

  /**
   * The trunk with a root flare. P3C: a bole that bends a little on its way up (two limbs, the
   * second leaning on from the first), root spurs at its foot and bark a shade darker low down,
   * where the owner's playtest of V3 found a plain six-sided post with a skirt.
   */
  trunk(r: number, h: number, hex: number, seg: number, seed = 1, roots = 3): this {
    trunkInto(this.s, r, h, hex, seg, seed, roots);
    return this;
  }

  build(scale: number): BufferGeometry {
    this.s.scale(scale);
    const g = this.s.build(this.bake);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const col = g.getAttribute('color');
    // P4E: crown lumps: normals spherized toward the crown's center, and the crown's own light baked
    // in (cool and dark under and inside, warm and bright on top and out).
    for (const l of this.lumps) {
      const cc = l.c.map((x) => x * scale) as V3;
      const rr = l.r.map((x) => x * scale) as V3;
      const kc = l.crownC.map((x) => x * scale) as V3;
      const kr = l.crownR.map((x) => x * scale) as V3;
      for (let v = l.from; v < l.to; v++) {
        const px = pos.getX(v);
        const py = pos.getY(v);
        const pz = pos.getZ(v);
        let ex = (px - cc[0]) / (rr[0] * rr[0]);
        let ey = (py - cc[1]) / (rr[1] * rr[1]);
        let ez = (pz - cc[2]) / (rr[2] * rr[2]);
        let el = Math.hypot(ex, ey, ez) || 1;
        ex /= el;
        ey /= el;
        ez /= el;
        let sx = (px - kc[0]) / (kr[0] * kr[0]);
        let sy = (py - kc[1]) / (kr[1] * kr[1]);
        let sz = (pz - kc[2]) / (kr[2] * kr[2]);
        const sl = Math.hypot(sx, sy, sz) || 1;
        sx /= sl;
        sy /= sl;
        sz /= sl;
        let nx = ex + (sx - ex) * l.k;
        let ny = ey + (sy - ey) * l.k;
        let nz = ez + (sz - ez) * l.k;
        el = Math.hypot(nx, ny, nz) || 1;
        nx /= el;
        ny /= el;
        nz /= el;
        nor.setXYZ(v, nx, ny, nz);
        // Light: height in the crown, and how far out from its heart (outer lumps catch the sky).
        const t = Math.min(1, Math.max(0, (py - (kc[1] - kr[1])) / (2 * kr[1])));
        const out = Math.min(1, Math.hypot((px - kc[0]) / kr[0], (py - kc[1]) / kr[1], (pz - kc[2]) / kr[2]));
        const up = Math.min(1, Math.max(0, ny * 0.5 + 0.5));
        const s = Math.min(1, Math.max(0, 0.6 * t + 0.4 * up));
        const sm = s * s * (3 - 2 * s);
        const inner = 0.8 + 0.2 * Math.min(1, Math.max(0, (out - 0.2) / 0.7));
        const r = col.getX(v);
        const gg = col.getY(v);
        const b = col.getZ(v);
        // Cool and deep below, the leaf's own color in the middle, warm and bright on top.
        const lo = sm < 0.5 ? sm * 2 : 1;
        const hi = sm < 0.5 ? 0 : (sm - 0.5) * 2;
        const kr0 = (0.68 + 0.32 * lo) * (1 + 0.2 * hi) * inner;
        const kg0 = (0.8 + 0.22 * lo) * (1 + 0.14 * hi) * inner;
        const kb0 = (0.92 + 0.08 * lo) * (1 - 0.16 * hi) * inner;
        col.setXYZ(v, Math.min(1, r * kr0), Math.min(1, gg * kg0), Math.min(1, b * kb0));
      }
    }
    col.needsUpdate = true;
    for (const p of this.soft) {
      const cx = p.c[0] * scale;
      const cy = p.c[1] * scale;
      const cz = p.c[2] * scale;
      const rx = p.r[0] * scale;
      const ry = p.r[1] * scale;
      const rz = p.r[2] * scale;
      for (let v = p.from; v < p.to; v++) {
        // The ellipsoid's normal, leaning a little up, as light falls through a canopy from above.
        const nx = (pos.getX(v) - cx) / (rx * rx);
        const ny = (pos.getY(v) - cy) / (ry * ry) + 0.35 / ry;
        const nz = (pos.getZ(v) - cz) / (rz * rz);
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.setXYZ(v, nx / l, ny / l, nz / l);
      }
    }
    nor.needsUpdate = true;
    // V2B: dab vertices, for the foliage shader (both levels carry the attribute).
    const dab = new Float32Array(pos.count);
    // P3C: 1 plus a fraction of its own per dab (one triangle), so the foliage shader can pick
    // whole dabs (blossom strokes) where noise across the crown cut each dab in two.
    for (const [a, b] of this.dabbed)
      for (let v = a; v + 2 < b; v += 3)
        dab.fill(1 + ((Math.imul(v / 3 + 1, 2654435761) >>> 0) / 4294967296) * 0.999, v, v + 3);
    for (const [a, b] of this.twigged) dab.fill(3, a, b);
    g.setAttribute('dab', new Float32BufferAttribute(dab, 1));
    return g;
  }
}

/**
 * P3C: a limb, a frustum from `a` (radius r0) to `b` (radius r1) along any direction, open at both
 * ends (its ends sit inside a trunk or a crown), smooth-shaded round its axis.
 */
export function limb(
  s: ShapeBuilder,
  a: V3,
  b: V3,
  r0: number,
  r1: number,
  hex: number,
  seg: number,
  top = hex,
): void {
  const ax = b[0] - a[0];
  const ay = b[1] - a[1];
  const az = b[2] - a[2];
  const len = Math.hypot(ax, ay, az) || 1;
  const d: V3 = [ax / len, ay / len, az / len];
  // Two axes across the limb.
  const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = d[1] * ref[2] - d[2] * ref[1];
  let uy = d[2] * ref[0] - d[0] * ref[2];
  let uz = d[0] * ref[1] - d[1] * ref[0];
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  const vx = d[1] * uz - d[2] * uy;
  const vy = d[2] * ux - d[0] * uz;
  const vz = d[0] * uy - d[1] * ux;
  const ring = (c: V3, r: number, t: number): V3 => {
    const ca = Math.cos(t);
    const sa = Math.sin(t);
    return [c[0] + (ux * ca + vx * sa) * r, c[1] + (uy * ca + vy * sa) * r, c[2] + (uz * ca + vz * sa) * r];
  };
  for (let i = 0; i < seg; i++) {
    const t0 = (i / seg) * Math.PI * 2;
    const t1 = ((i + 1) / seg) * Math.PI * 2;
    const n0: V3 = [
      ux * Math.cos(t0) + vx * Math.sin(t0),
      uy * Math.cos(t0) + vy * Math.sin(t0),
      uz * Math.cos(t0) + vz * Math.sin(t0),
    ];
    const n1: V3 = [
      ux * Math.cos(t1) + vx * Math.sin(t1),
      uy * Math.cos(t1) + vy * Math.sin(t1),
      uz * Math.cos(t1) + vz * Math.sin(t1),
    ];
    const p0 = ring(a, r0, t0);
    const p1 = ring(a, r0, t1);
    const q0 = ring(b, r1, t0);
    const q1 = ring(b, r1, t1);
    const mid: V3 = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, (n0[2] + n1[2]) / 2];
    s.triN(p0, p1, q1, mid, hex, hex, top, mid);
    s.triN(p0, q1, q0, mid, hex, top, top, mid);
  }
}

/**
 * P3C: a tree's trunk into `s`: root spurs and a darker flare at the foot, then a bole of two
 * limbs bending a little (the bend's way from `seed`), tapering from `r` to 0.6 of it at `h`.
 */
export function trunkInto(
  s: ShapeBuilder,
  r: number,
  h: number,
  hex: number,
  seg: number,
  seed: number,
  roots = 3,
): void {
  const rnd = seeded(seed * 31 + 7);
  const foot = mixHex(hex, 0x2e2118, 0.28);
  const a = rnd() * Math.PI * 2;
  const bend = 0.06 * h;
  const mid: V3 = [Math.cos(a) * bend * 0.4, h * 0.48, Math.sin(a) * bend * 0.4];
  const top: V3 = [Math.cos(a + 0.9) * bend, h, Math.sin(a + 0.9) * bend];
  // The flare: wide at the ground, into the bole (open limbs: their ends are inside the next one).
  limb(s, [0, 0, 0], [0, h * 0.14, 0], r * 1.55, r * 1.0, foot, seg);
  limb(s, [0, h * 0.1, 0], mid, r * 1.0, r * 0.8, foot, seg, hex);
  limb(s, mid, top, r * 0.8, r * 0.6, hex, seg);
  // Root spurs: three low wedges running out from the foot.
  for (let i = 0; i < roots; i++) {
    const t = a + (i / roots) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
    const out = r * (1.9 + rnd() * 0.5);
    const y0 = Math.max(h * 0.08, r * 0.5);
    limb(
      s,
      [Math.cos(t) * r * 0.6, y0, Math.sin(t) * r * 0.6],
      [Math.cos(t) * out, r * 0.14, Math.sin(t) * out],
      r * 0.42,
      r * 0.12,
      foot,
      3,
    );
  }
}

/** P1: a clump's own leaf color: the tree's, nudged towards sunny yellow-green, deep green or olive. */
function clumpColor(leaf: number, rnd: () => number): number {
  const roll = rnd();
  const toward = roll < 0.4 ? 0x9bb84c : roll < 0.7 ? 0x3c6a36 : 0x7a9a3c;
  return vary(mixHex(leaf, toward, 0.08 + rnd() * 0.14), rnd, 1.2);
}

/** P1: which of a species' three mature shapes a build seed picks (the stages below keep one). */
function shapeOf(seed: number | undefined, stage: number): number {
  return stage === 3 ? Math.abs(Math.floor(seed ?? 0)) % 3 : 0;
}

/** P4E: a crown's ellipsoid, its clumps' size and how far out their centers sit. */
interface CrownShape {
  y: number;
  R: V3;
  n: number;
  size: V3;
  shell: [number, number];
  /** The far level: how many clumps, and their size. */
  farN: number;
  farSize: V3;
}

const OAK_SHAPES: readonly CrownShape[] = [
  // Round: a full ball of clumps.
  {
    y: 1.0,
    R: [0.56, 0.48, 0.56],
    n: 8,
    size: [0.32, 0.27, 0.32],
    shell: [0.5, 0.78],
    farN: 3,
    farSize: [0.46, 0.38, 0.46],
  },
  // Broad: wide and low, spreading like an old field oak.
  {
    y: 0.92,
    R: [0.78, 0.34, 0.78],
    n: 8,
    size: [0.33, 0.23, 0.33],
    shell: [0.55, 0.82],
    farN: 3,
    farSize: [0.52, 0.3, 0.52],
  },
  // Tall: an upright, egg-shaped crown of clumps stacked up the bole.
  {
    y: 1.04,
    R: [0.44, 0.6, 0.44],
    n: 7,
    size: [0.28, 0.28, 0.28],
    shell: [0.45, 0.72],
    farN: 3,
    farSize: [0.34, 0.36, 0.34],
  },
];

/** P4E: the lumps a crown is built of, rolled the same at any thinning (the stream never branches). */
function crownLumps(
  rnd: () => number,
  S: CrownShape,
  lean: V3,
  leaf: number,
  stage: number,
  far: boolean,
): { spec: ClumpSpec; color: number; roll: number; small: boolean }[] {
  const grow = [0.4, 0.6, 0.82, 1][stage]!;
  const R: V3 = [S.R[0] * grow, S.R[1] * grow, S.R[2] * grow];
  const c: V3 = [lean[0], S.y, lean[2]];
  const n = far ? S.farN : [1, 3, 5, S.n][stage]!;
  const sz = far ? S.farSize : S.size;
  let specs =
    n === 1
      ? [{ c, r: [sz[0] * 0.85, sz[1] * 0.85, sz[2] * 0.85] as V3 }]
      : scatterClumps(rnd, c, R, n, sz, S.shell);
  // P4E: small lumps out on the crown's rim (leafy, broken edges at 20 triangles each).
  const fringe = far || stage < 2 ? 0 : stage === 2 ? 3 : 6;
  if (fringe > 0)
    specs = specs.concat(
      scatterClumps(rnd, c, R, fringe, [sz[0] * 0.5, sz[1] * 0.5, sz[2] * 0.5], [0.9, 1.08], false, 0.18),
    );
  return specs.map((spec, i) => ({
    spec,
    color: clumpColor(leaf, rnd),
    roll: rnd(),
    small: i >= n,
  }));
}

/** P4E: a limb fork: a twig with `levels` more forks, each two thinner, shorter twigs at an angle. */
function twig(
  s: ShapeBuilder,
  from: V3,
  dir: V3,
  len: number,
  r: number,
  hex: number,
  levels: number,
  rnd: () => number,
): void {
  const to: V3 = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len];
  limb(s, from, to, r, r * 0.5, hex, 3);
  if (levels <= 0) return;
  for (let i = 0; i < 2; i++) {
    const a = (i === 0 ? 1 : -1) * (0.5 + rnd() * 0.4);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Turn about a horizontal axis perpendicular to the twig, then up a little (twigs reach for light).
    const hx = -dir[2];
    const hz = dir[0];
    const hl = Math.hypot(hx, hz) || 1;
    const ax = hx / hl;
    const az = hz / hl;
    const dot = 0;
    let nx = dir[0] * ca + az * dir[1] * sa;
    let ny = dir[1] * ca + (az * dir[0] - ax * dir[2]) * -sa + dot;
    let nz = dir[2] * ca - ax * dir[1] * sa;
    ny += 0.25;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    twig(s, to, [nx, ny, nz], len * 0.68, r * 0.5, hex, levels - 1, rnd);
  }
}

/**
 * P4E: the limbs of a deciduous crown: a few boughs from the trunk's top to the lowest clumps (seen
 * between them), and, as the crown thins, twig forks off every bough's end: by winter, branches.
 */
function boughs(
  t: TreeBuilder,
  top: V3,
  targets: V3[],
  bark: number,
  r0: number,
  thin: number,
  rnd: () => number,
  forks: number,
): void {
  const bare = 1 - thin;
  for (const tg of targets) {
    const to: V3 = [
      top[0] + (tg[0] - top[0]) * 0.9,
      top[1] + (tg[1] - top[1]) * 0.9,
      top[2] + (tg[2] - top[2]) * 0.9,
    ];
    limb(t.s, top, to, r0, r0 * 0.45, bark, 5);
    const dx = to[0] - top[0];
    const dy = to[1] - top[1];
    const dz = to[2] - top[2];
    const dl = Math.hypot(dx, dy, dz) || 1;
    const nFork = bare <= 0.01 ? 0 : Math.max(1, Math.round(forks * bare));
    t.twigs(() => {
      for (let i = 0; i < nFork; i++) {
        const spread = (rnd() - 0.5) * 1.4;
        const dir: V3 = [
          dx / dl + Math.cos(spread) * 0.35,
          (dy / dl) * 0.6 + 0.5,
          dz / dl + Math.sin(spread) * 0.35,
        ];
        const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
        twig(
          t.s,
          to,
          [dir[0] / l, dir[1] / l, dir[2] / l],
          0.3 + rnd() * 0.12,
          r0 * 0.4,
          bark,
          bare > 0.6 ? 1 : 0,
          rnd,
        );
      }
    });
  }
}

export const oak: Kit = {
  id: 'oak',
  kind: 'tree',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 7);
    const leaf = vary(palette.oakLeaf, rnd);
    const stage = stageOf(opts);
    const t = new TreeBuilder();
    t.bake = false;
    const la = rnd() * Math.PI * 2;
    const lean: V3 = [Math.cos(la) * 0.05, 0, Math.sin(la) * 0.05];
    rnd(); // (the old phase roll: keeps the variant seeds' other rolls where they were)
    const S = OAK_SHAPES[shapeOf(opts?.seed, stage)]!;
    const far = opts?.lod === 'low';
    const thin = thinOf(opts);
    const seed = opts?.seed ?? 7;
    const lumps = crownLumps(rnd, S, lean, leaf, stage, far);
    const crown = { c: [lean[0], S.y, lean[2]] as V3, r: S.R };
    const trnd = seeded(seed * 13 + 5);
    // Winter and autumn: clumps drop out in a fixed order and the rest shrink.
    const kept = lumps.filter((l) => thin >= 1 || l.roll < Math.pow(thin, 0.7));
    const shrink = 0.6 + 0.4 * thin;
    const drawLumps = (detail: number): void => {
      kept.forEach(({ spec, color, small }, i) => {
        const k = shrink;
        t.lump(
          spec.c,
          [spec.r[0] * k, spec.r[1] * k, spec.r[2] * k],
          color,
          seed * 7 + i,
          crown,
          small ? 0 : detail,
          small ? 0.18 : detail ? 0.2 : 0.12,
        );
      });
    };
    if (far) {
      t.s.surface(SURFACE.timber);
      t.stick(0.1, 0.07, 0.66, palette.bark);
      t.s.surface(SURFACE.leaf);
      drawLumps(0);
      if (thin < 0.3) {
        // Bare, far: a few boughs standing in for the twigs.
        t.s.surface(SURFACE.timber);
        for (const l of lumps.slice(0, 4))
          limb(
            t.s,
            [0, 0.62, 0],
            [l.spec.c[0] * 0.9, l.spec.c[1] + l.spec.r[1] * 0.5, l.spec.c[2] * 0.9],
            0.05,
            0.02,
            palette.bark,
            3,
          );
      }
      return t.build(STAGE_SCALE[stage]!);
    }
    t.s.surface(SURFACE.timber);
    if (stage === 0) t.s.cylinder(0, 0, 0.05, 0.03, 0, 0.7, palette.bark, 4);
    else {
      t.trunk(0.12, 0.66, palette.bark, 7, seed);
      if (stage >= 2) {
        const low = lumps
          .map((l) => l.spec.c)
          .sort((a, b) => a[1] - b[1])
          .slice(0, stage === 3 ? 4 : 2);
        boughs(t, [0, 0.62, 0], low, palette.bark, 0.05, thin, trnd, stage === 3 ? 2 : 1);
      }
    }
    t.s.surface(SURFACE.leaf);
    drawLumps(1);
    return t.build(STAGE_SCALE[stage]!);
  },
};

interface BirchShape {
  y: number;
  main: V3;
  ring: number;
  reach: number;
  low: number;
  spread: number;
  clump: V3;
  dome: V3;
  domeY: number;
}

const BIRCH_SHAPES: readonly BirchShape[] = [
  // Airy: a slender crown with pale clumps round it.
  {
    y: 1.12,
    main: [0.24, 0.38, 0.24],
    ring: 5,
    reach: 0.2,
    low: 0.92,
    spread: 0.5,
    clump: [0.16, 0.2, 0.16],
    dome: [0.4, 0.46, 0.4],
    domeY: 1.08,
  },
  // Weeping: wider and lower, the clumps hanging.
  {
    y: 1.04,
    main: [0.29, 0.32, 0.29],
    ring: 5,
    reach: 0.27,
    low: 0.82,
    spread: 0.36,
    clump: [0.18, 0.18, 0.18],
    dome: [0.5, 0.4, 0.5],
    domeY: 1.0,
  },
  // Slim: a tall, narrow crown reaching up the trunk.
  {
    y: 1.2,
    main: [0.19, 0.4, 0.19],
    ring: 5,
    reach: 0.14,
    low: 0.98,
    spread: 0.62,
    clump: [0.14, 0.2, 0.14],
    dome: [0.3, 0.52, 0.3],
    domeY: 1.18,
  },
];

export const birch: Kit = {
  id: 'birch',
  kind: 'tree',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 11);
    const leaf = vary(palette.birchLeaf, rnd);
    const stage = stageOf(opts);
    const t = new TreeBuilder();
    const la = rnd() * Math.PI * 2;
    const lx = Math.cos(la) * 0.04;
    const lz = Math.sin(la) * 0.04;
    const phase = rnd() * Math.PI * 2;
    const shape = shapeOf(opts?.seed, stage);
    const B = BIRCH_SHAPES[shape]!;
    // V2B: the crown's blobs, rolled before the level (see the oak).
    const blobs: DabBlob[] = [];
    if (stage === 3) {
      // P1: airier and lighter: a smaller main crown with five small, pale clumps hanging round
      // it at different heights, each a shade of its own, and gaps between them.
      const light = mixHex(leaf, 0xd9e27a, 0.14);
      blobs.push({ center: [lx, B.y, lz], radii: B.main, color: light });
      for (let i = 0; i < B.ring; i++) {
        const a = phase + (i / B.ring) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
        const r = B.reach * (0.8 + rnd() * 0.4);
        const y = B.low + rnd() * B.spread;
        const c = vary(mixHex(light, rnd() < 0.5 ? 0xe3e88a : 0x8fb04a, 0.15 + rnd() * 0.2), rnd, 1.8);
        const k = 0.88 + rnd() * 0.24;
        blobs.push({
          center: [lx + Math.cos(a) * r, y, lz + Math.sin(a) * r],
          radii: [B.clump[0] * k, B.clump[1] * k, B.clump[2] * k],
          color: c,
        });
      }
    } else {
      blobs.push({ center: [lx, 1.12, lz], radii: [0.27, 0.42, 0.27], color: leaf });
      if (stage >= 1) {
        const a = phase;
        blobs.push({
          center: [lx + Math.cos(a) * 0.16, 0.92, lz + Math.sin(a) * 0.16],
          radii: [0.18, 0.24, 0.18],
          color: vary(leaf, rnd, 1.6),
        });
      }
      if (stage >= 2) {
        const a = phase + 2.4;
        blobs.push({
          center: [lx * 2 + Math.cos(a) * 0.1, 1.4, lz * 2 + Math.sin(a) * 0.1],
          radii: [0.17, 0.21, 0.17],
          color: vary(mixHex(leaf, 0xd9e27a, 0.25), rnd, 1.4),
        });
        const a2 = phase + 4.1;
        blobs.push({
          center: [lx + Math.cos(a2) * 0.15, 1.02, lz + Math.sin(a2) * 0.15],
          radii: [0.17, 0.22, 0.17],
          color: vary(leaf, rnd, 1.2),
        });
      }
    }
    const sky = 0.55;
    if (opts?.lod === 'low') {
      t.s.surface(SURFACE.timber);
      t.stick(0.05, 0.035, 1.0, palette.birchBark);
      t.s.surface(SURFACE.leaf);
      const d = stage === 3 ? B.dome : ([0.38, 0.5, 0.38] as V3);
      t.paintedDome([lx, stage === 3 ? B.domeY : 1.15, lz], d, meanBlobColor(blobs), sky, phase, rnd);
      return t.build(STAGE_SCALE[stage]!);
    }
    t.s.surface(SURFACE.timber);
    t.trunk(0.055, 1.0, palette.birchBark, 6, opts?.seed ?? 5);
    // Dark bark marks.
    for (const y of [0.2, 0.47]) t.s.box(-0.058, y, -0.022, 0.058, y + 0.035, 0.022, palette.birchMark);
    t.s.surface(SURFACE.leaf);
    t.core(blobs, 0.8, (opts?.seed ?? 11) + 1, 0.42, thinOf(opts), 1, 0);
    t.dabs(toward(blobs, [lx, stage === 3 ? B.y : 1.1, lz], 0.55), {
      // P3C: as the oak's, more and smaller (180 of 0.17, were 138 of 0.21).
      count: [44, 84, 132, 180][stage]!,
      size: 0.17 / Math.sqrt(STAGE_SCALE[stage]!),
      tintSpread: 0.35,
      skyLighten: sky,
      gaps: 0.2,
      thin: thinOf(opts),
      seed: (opts?.seed ?? 11) * 3 + 2,
    });
    return t.build(STAGE_SCALE[stage]!);
  },
};

const PINE_SHAPES: readonly { tiers: number; width: number; rise: number; tip: number }[] = [
  { tiers: 4, width: 1, rise: 1, tip: 1.45 },
  { tiers: 5, width: 0.82, rise: 1.15, tip: 1.62 },
  { tiers: 4, width: 1.14, rise: 0.9, tip: 1.38 },
];

export const pine: Kit = {
  id: 'pine',
  kind: 'tree',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 13);
    const green = vary(palette.pine, rnd);
    const stage = stageOf(opts);
    const low = opts?.lod === 'low';
    const t = new TreeBuilder();
    const phase = rnd() * Math.PI;
    // P1: three mature shapes: classic, tall and slim (five tiers), and low and wide.
    const P = PINE_SHAPES[shapeOf(opts?.seed, stage)]!;
    if (low) {
      // Two open cones over a stick: the near tiers' outline from 0.26 to the tip at 1.4.
      t.s.surface(SURFACE.timber);
      t.stick(0.07, 0.05, 0.36, palette.bark);
      t.s.surface(SURFACE.leaf);
      t.cone(0, 0, 0.6 * P.width, 0.24, 1.0, mixHex(green, 0x2f4a33, 0.12), 5, phase);
      t.cone(0, 0, 0.44 * P.width, 0.7, P.tip, mixHex(green, palette.birchLeaf, 0.18), 5, phase + 0.6);
      return t.build(STAGE_SCALE[stage]!);
    }
    t.s.surface(SURFACE.timber);
    // P3C: no root spurs under a pine: its lowest tier hides the foot.
    t.trunk(0.07, 0.36, palette.bark, 5, opts?.seed ?? 3, 0);
    t.s.surface(SURFACE.leaf);
    // Tiers from the bottom up: wide and dark below, narrower and lighter above, each tilted a
    // little and turned so the edges do not line up.
    const tiers = stage === 3 ? P.tiers : stage >= 2 ? 4 : stage === 1 ? 3 : 2;
    // Mature tiers are jittered: off the axis, a little wider or narrower, higher or lower.
    const jit = stage === 3 ? 1 : 0;
    // V2B: each tier's cone is the core, a shade deeper, and clumps of needle dabs hang round its
    // rim and up its slope (from a stream of their own, so the tiers keep today's draws), so the
    // outline reads as drooping skirts of needles rather than clean cones. Pines never thin.
    const clumps: DabBlob[] = [];
    const crnd = seeded((opts?.seed ?? 13) * 5 + 3);
    for (let k = 0; k < tiers; k++) {
      const f = k / Math.max(1, tiers - 1);
      const r = (0.52 - f * 0.27) * P.width * (1 + jit * (rnd() - 0.5) * 0.24);
      const y0 = 0.26 + k * ((1.05 * P.rise) / tiers) + jit * (rnd() - 0.5) * 0.06;
      const h = (0.6 - f * 0.14) * (1 + jit * (rnd() - 0.5) * 0.2);
      const col = vary(mixHex(green, mixHex(green, palette.birchLeaf, 0.3), f), rnd, 1.2 + jit * 0.8);
      const ox = (rnd() - 0.5) * (0.04 + jit * 0.06);
      const oz = (rnd() - 0.5) * (0.04 + jit * 0.06);
      const turn = phase + rnd() * Math.PI;
      t.s.cylinder(ox, oz, r * 0.92, 0, y0 + 0.02, y0 + h, mixHex(col, CORE_SHADE, 0.4), 8, turn);
      // Normals from below the tier, as a cone's face turns out and up.
      const axis: V3 = [ox, y0 - h * 0.3, oz];
      // Round the rim, then smaller rings up the slope.
      for (const [ring, at, size] of [
        [8, 0.06, 0.28],
        [6, 0.34, 0.25],
        [4, 0.62, 0.22],
      ] as const) {
        const n = Math.max(3, ring - (stage < 2 ? 2 : 0));
        for (let i = 0; i < n; i++) {
          const a = turn + (i / n) * Math.PI * 2 + (crnd() - 0.5) * 0.5;
          const rr = r * (1 - at) * (0.86 + crnd() * 0.12);
          const cr = r * size * (0.85 + crnd() * 0.3);
          clumps.push({
            center: [ox + Math.cos(a) * rr, y0 + h * at, oz + Math.sin(a) * rr],
            radii: [cr, cr * 0.7, cr],
            normalFrom: axis,
            color: vary(mixHex(col, palette.birchLeaf, 0.12), crnd, 1.2),
          });
        }
      }
      if (k === tiers - 1)
        clumps.push({ center: [ox, y0 + h * 0.72, oz], radii: [r * 0.3, h * 0.28, r * 0.3], color: col });
    }
    t.dabs(clumps, {
      count: [36, 66, 102, 132][stage]!,
      size: 0.14 / Math.sqrt(STAGE_SCALE[stage]!),
      tintSpread: 0.28,
      skyLighten: 0.75,
      gaps: 0,
      thin: 1,
      seed: (opts?.seed ?? 13) * 3 + 3,
      stretch: 1.5,
    });
    return t.build(STAGE_SCALE[stage]!);
  },
};

/**
 * V1C: a hedgerow segment along a field edge, one tile long on local x: a row of clipped, lumpy
 * blobs with the odd taller shoot. Far, three domes.
 */
export const hedgerow: Kit = {
  id: 'hedgerow',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 19);
    const leaf = vary(mixHex(palette.oakLeaf, 0x3f6234, 0.25), rnd, 0.8);
    const t = new TreeBuilder();
    t.s.surface(SURFACE.leaf);
    const low = opts?.lod === 'low';
    const n = 3;
    // Rolled before building, so both levels have the same lumps.
    const parts = Array.from({ length: n }, (_, i) => ({
      x: -0.5 + (i + 0.5) / n + (rnd() - 0.5) * 0.06,
      h: 0.22 + rnd() * 0.08,
      c: vary(leaf, rnd, 1.2),
      phase: rnd() * Math.PI,
    }));
    // V2B: near, a darker core under dabs, each lump shading from below its own middle (so the
    // run's top catches the sky and joined segments shade alike); far, the domes painted with the
    // dabs' mean tint. Thins with the season like the trees (`params.thin`).
    // P3C: down on the ground (centers at 0.6 of the height, were 0.7: a gap showed under it).
    const blobs: DabBlob[] = parts.map(({ x, h, c }) => ({
      center: [x, h * 0.6, 0],
      radii: [0.24, h * 0.6, 0.17],
      normalFrom: [x, h * 0.6 - 0.22, 0],
      color: c,
    }));
    if (low) {
      for (const [i, { phase }] of parts.entries()) {
        const bl = blobs[i]!;
        t.paintedDome(bl.center, bl.radii, bl.color, 0.5, phase, rnd);
      }
      return t.build(1);
    }
    t.core(blobs, 0.8, (opts?.seed ?? 19) + 1, 0.45, thinOf(opts), 0);
    t.dabs(blobs, {
      count: 66,
      size: 0.15,
      tintSpread: 0.28,
      skyLighten: 0.5,
      gaps: 0.05,
      thin: thinOf(opts),
      seed: (opts?.seed ?? 19) * 3 + 4,
    });
    return t.build(1);
  },
};
