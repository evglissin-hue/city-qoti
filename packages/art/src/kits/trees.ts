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
//
// P5B (clump foliage): oak and birch crowns are a few separate clumps on the boughs, each a small
// dark core under leaf cards (`crown.ts`: quads the crown material turns to the camera and cuts to
// a spray of leaves); pines keep their skirts as shade under hanging needle boughs. The far level is
// the same tree in fewer, larger clumps inside the near outline. P4E's lobed shell and V2B's dabs
// remain for the hedgerow's kit-material fallback.
import { Float32BufferAttribute, type BufferGeometry } from 'three';
import {
  clumpCoreInto,
  ico,
  leafCards,
  lobedShell,
  lumpRadius,
  type CardCrown,
  type ClumpSpec,
} from '../crown';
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

/** P5B: whether a build asks for leaf cards (`params.cards`: the caller draws with the crown material). */
export function cardsOf(opts: KitBuildOptions | undefined): boolean {
  return opts?.params?.['cards'] === 1;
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
/** P4E: a vertex's position as a map key (at the build's own scale, `1` before scaling). */
function posKey(p: V3, scale: number): string {
  return `${Math.round((p[0] / scale) * 1e4)},${Math.round((p[1] / scale) * 1e4)},${Math.round((p[2] / scale) * 1e4)}`;
}

/** P4E: a lump of a crown: its own ellipsoid, and the crown whose light it shares. */
interface Lump {
  from: number;
  to: number;
  c: V3;
  r: V3;
  crownC: V3;
  crownR: V3;
  k: number;
  /** A shell's own surface normals, by vertex position (else the lump's ellipsoid). */
  normals?: Map<string, V3>;
}

/** P5B: a card's two triangles, counterclockwise as the camera sees them. */
const CARD_CORNERS: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];

export class TreeBuilder {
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

  /**
   * P4E: one continuous crown surface (`lobedShell`): the smooth union of `lobes`, an icosphere of
   * `detail` subdivisions (2: 320 triangles, 1: 80). `colors` pick each vertex's lobe tint (the
   * nearest lobe, a few percent of value apart); the crown's light is baked from crown space.
   */
  shell(
    lobes: readonly ClumpSpec[],
    colors: readonly number[],
    crown: { c: V3; r: V3 },
    seed: number,
    detail: number,
    k = 0.8,
    blend = 22,
    amp = 0.05,
  ): this {
    const mesh = ico(detail);
    const sh = lobedShell(lobes, crown.c, seed, detail, blend, amp);
    const from = this.s.triangles * 3;
    const normals = new Map<string, V3>();
    const tint = (p: V3): number => {
      let best = 0;
      let bd = Infinity;
      lobes.forEach((l, i) => {
        const d = Math.hypot(p[0] - l.c[0], p[1] - l.c[1], p[2] - l.c[2]) / Math.max(...l.r);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return colors[best]!;
    };
    for (const [a, b, d] of mesh.faces) {
      const pa = sh.pts[a]!;
      const pb = sh.pts[b]!;
      const pd = sh.pts[d]!;
      const n: V3 = [
        sh.normals[a]![0] + sh.normals[b]![0] + sh.normals[d]![0],
        sh.normals[a]![1] + sh.normals[b]![1] + sh.normals[d]![1],
        sh.normals[a]![2] + sh.normals[b]![2] + sh.normals[d]![2],
      ];
      const hex = tint([
        (pa[0] + pb[0] + pd[0]) / 3,
        (pa[1] + pb[1] + pd[1]) / 3,
        (pa[2] + pb[2] + pd[2]) / 3,
      ]);
      this.s.triN(pa, pb, pd, n, hex, hex, hex, n);
      normals.set(posKey(pa, 1), sh.normals[a]!);
      normals.set(posKey(pb, 1), sh.normals[b]!);
      normals.set(posKey(pd, 1), sh.normals[d]!);
    }
    this.lumps.push({
      from,
      to: this.s.triangles * 3,
      c: crown.c,
      r: crown.r,
      crownC: crown.c,
      crownR: crown.r,
      k,
      normals,
    });
    return this;
  }

  /** P5B: leaf cards: each one's first vertex and half width (the `card` attribute, `build`). */
  private readonly carded: [number, number, number][] = [];

  /**
   * P5B: a crown of clump foliage (`crown.ts`): a dark core in each clump under leaf cards. `thin`
   * (1 full to 0 bare) drops cards in their own order and shrinks the cores, and whole clumps go
   * with it (`rolls`, one per clump); the last leaves hang on with no core behind them.
   */
  leafCrown(c: CardCrown, rolls: readonly number[], thin: number, coreK: number, detail: number): this {
    const keep = (i: number): boolean => thin >= 1 || rolls[i]! < Math.pow(thin, 0.7);
    const shrink = 0.55 + 0.45 * thin;
    // Drawn from the top down, cores last: the camera looks down on a crown, so the cards it sees
    // are mostly drawn first and those beneath them fail the depth test before they are shaded.
    const cards = leafCards(c).filter(
      (card) => thin >= 1 || card.roll <= (keep(card.clump) ? thin : thin * 0.5),
    );
    cards.sort((a, b) => b.p[1] - a.p[1]);
    for (const card of cards) {
      const at = this.s.points(card.p, card.n, card.color, 6);
      // A far crown's cards (the octahedron cores' level) never thin with distance (place 3).
      this.carded.push([at, card.size, detail < 0 ? 3 : 1]);
    }
    c.clumps.forEach((_, i) => {
      if (keep(i)) clumpCoreInto(this.s, c, i, coreK * shrink, detail);
    });
    return this;
  }

  /** P5B: one leaf card (see `leafCrown`): its center, shading normal, color and half width. */
  card(p: V3, n: V3, hex: number, size: number, flat = false): this {
    this.carded.push([this.s.points(p, n, hex, 6), size, flat ? 2 : 1]);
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
        const own = l.normals?.get(posKey([px, py, pz], scale));
        if (own) [ex, ey, ez] = own;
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
        const kr0 = (0.8 + 0.2 * lo) * (1 + 0.2 * hi) * inner;
        const kg0 = (0.8 + 0.2 * lo) * (1 + 0.14 * hi) * inner;
        const kb0 = (0.6 + 0.4 * lo) * (1 - 0.16 * hi) * inner;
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
    // P5B: leaf cards: each corner's offset from the card's center (xy, world units; the crown
    // material applies it in view space) and its place on the card (zw, -1 to 1, times the card's
    // sort: 1 a near crown's, 2 lying flat on the ground, 3 a far crown's). Zero elsewhere.
    const card = new Float32Array(pos.count * 4);
    for (const [at, size, place] of this.carded)
      for (let i = 0; i < 6; i++) {
        const [u, v] = CARD_CORNERS[i]!;
        card.set([u * size * scale, v * size * scale, u * place, v * place], (at + i) * 4);
      }
    g.setAttribute('card', new Float32BufferAttribute(card, 4));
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
  return vary(mixHex(leaf, toward, 0.03 + rnd() * 0.05), rnd, 0.35);
}

/** P1: which of a species' three mature shapes a build seed picks (the stages below keep one). */
function shapeOf(seed: number | undefined, stage: number): number {
  return stage === 3 ? Math.abs(Math.floor(seed ?? 0)) % 3 : 0;
}

function unit(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** P4E: a twig with `levels` more forks, each two thinner, shorter twigs spread to either side, reaching up. */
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
    const a = rnd() * Math.PI * 2;
    const child = unit([
      dir[0] + Math.cos(a) * 0.75,
      dir[1] + 0.3 + (rnd() - 0.5) * 0.3,
      dir[2] + Math.sin(a) * 0.75,
    ]);
    twig(s, to, child, len * 0.68, r * 0.55, hex, levels - 1, rnd);
  }
}

/**
 * P4E: the limbs of a deciduous crown: boughs from the trunk's top reaching toward `bough` lobes
 * (seen between the clumps in summer), and as the crown thins, branches off each bough's end to the
 * lobes round it, then twigs: by winter the bare tree fills the volume the leafy crown had.
 */
function boughs(
  t: TreeBuilder,
  top: V3,
  lobes: readonly V3[],
  bough: readonly V3[],
  bark: number,
  r0: number,
  thin: number,
  rnd: () => number,
): void {
  const bare = 1 - thin;
  for (const tg of bough) {
    const tip: V3 = [
      top[0] + (tg[0] - top[0]) * 0.5,
      top[1] + (tg[1] - top[1]) * 0.5,
      top[2] + (tg[2] - top[2]) * 0.5,
    ];
    limb(t.s, top, tip, r0, r0 * 0.62, bark, 5);
    if (bare <= 0.01) continue;
    const near = lobes
      .slice()
      .sort(
        (a, b) =>
          Math.hypot(a[0] - tg[0], a[1] - tg[1], a[2] - tg[2]) -
          Math.hypot(b[0] - tg[0], b[1] - tg[1], b[2] - tg[2]),
      )
      .slice(0, 3);
    const nBranch = Math.max(1, Math.round(near.length * bare));
    for (let i = 0; i < nBranch; i++) {
      const lc = near[i]!;
      const end: V3 = [
        tip[0] + (lc[0] - tip[0]) * (1.2 + (rnd() - 0.5) * 0.3),
        tip[1] + (lc[1] - tip[1]) * 1.25 + 0.05,
        tip[2] + (lc[2] - tip[2]) * (1.2 + (rnd() - 0.5) * 0.3),
      ];
      t.twigs(() => {
        limb(t.s, tip, end, r0 * 0.5, r0 * 0.28, bark, 4);
        const d = unit([end[0] - tip[0], end[1] - tip[1], end[2] - tip[2]]);
        const nTwig = bare > 0.6 ? 3 : 1;
        for (let k = 0; k < nTwig; k++) {
          const a = rnd() * Math.PI * 2;
          twig(
            t.s,
            end,
            unit([d[0] + Math.cos(a) * 0.6, d[1] + 0.35, d[2] + Math.sin(a) * 0.6]),
            0.2 + rnd() * 0.06,
            r0 * 0.26,
            bark,
            bare > 0.6 ? 1 : 0,
            rnd,
          );
        }
      });
    }
  }
}

/** P5B: a ring of clumps round the crown at a height, or a few near its axis. */
interface ClumpTier {
  n: number;
  /** The ring's radius and height as shares of the crown's radii, and the clumps' size (1: the shape's). */
  ring: number;
  y: number;
  size: number;
}

interface ClumpShape {
  y: number;
  R: V3;
  /** A clump's radii at size 1. */
  size: V3;
  tiers: readonly ClumpTier[];
  /** The far level's tiers (fewer, larger clumps inside the same outline). */
  far: readonly ClumpTier[];
}

/** P5B: a species' leaf cards: how many on a mean clump and their size, near and far, and their wrap. */
interface CardStyle {
  per: number;
  sizeK: number;
  farPer: number;
  farSizeK: number;
  /** The far level's wrap (the camera looks down on a far crown: few cards under its pads). */
  farWrap?: number;
  wrap?: number;
  lean?: number;
}

const OAK_CARDS: CardStyle = { per: 22, sizeK: 0.48, farPer: 4, farSizeK: 0.6, farWrap: 1.2 };
const BIRCH_CARDS: CardStyle = {
  per: 13,
  sizeK: 0.66,
  farPer: 4,
  farSizeK: 0.72,
  farWrap: 1.5,
  wrap: 1.95,
  lean: 0.4,
};

const OAK_CLUMPS: readonly ClumpShape[] = [
  // Round: a full head, five pads round a crest.
  {
    y: 0.96,
    R: [0.58, 0.52, 0.58],
    size: [0.3, 0.22, 0.3],
    tiers: [
      { n: 5, ring: 0.64, y: -0.42, size: 1 },
      { n: 2, ring: 0.3, y: 0.3, size: 0.95 },
      { n: 1, ring: 0.08, y: 0.72, size: 0.8 },
    ],
    far: [
      { n: 3, ring: 0.42, y: -0.2, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.5, size: 1.3 },
    ],
  },
  // Broad: wide and low, spreading like an old field oak.
  {
    y: 0.92,
    R: [0.8, 0.36, 0.8],
    size: [0.31, 0.19, 0.31],
    tiers: [
      { n: 6, ring: 0.7, y: -0.35, size: 1 },
      { n: 3, ring: 0.3, y: 0.45, size: 0.95 },
    ],
    far: [
      { n: 3, ring: 0.5, y: -0.15, size: 1.5 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.4 },
    ],
  },
  // Tall: an upright crown, pads stacked up the bole.
  {
    y: 1.02,
    R: [0.44, 0.64, 0.44],
    size: [0.27, 0.21, 0.27],
    tiers: [
      { n: 3, ring: 0.62, y: -0.58, size: 1.05 },
      { n: 3, ring: 0.55, y: 0.05, size: 0.95 },
      { n: 1, ring: 0.1, y: 0.68, size: 0.85 },
    ],
    far: [
      { n: 2, ring: 0.4, y: -0.35, size: 1.4 },
      { n: 1, ring: 0.2, y: 0.25, size: 1.35 },
      { n: 1, ring: 0.05, y: 0.7, size: 0.9 },
    ],
  },
];

/**
 * P5B: the clumps of a crown, rolled the same at any thinning: rings of pads round the crown's
 * ellipsoid, one side heavier than the other (`heavy`), each its own size, tint and thinning roll.
 */
function clumpCrown(
  rnd: () => number,
  S: ClumpShape,
  lean: V3,
  leaf: number,
  stage: number,
  far: boolean,
  style: CardStyle,
): { crown: CardCrown; rolls: number[] } {
  const grow = [0.4, 0.6, 0.82, 1][stage]!;
  const R: V3 = [S.R[0] * grow, S.R[1] * grow, S.R[2] * grow];
  const heart: V3 = [lean[0], S.y, lean[2]];
  const heavy = rnd() * Math.PI * 2;
  const tiers: readonly ClumpTier[] =
    stage === 3
      ? far
        ? S.far
        : S.tiers
      : stage === 0
        ? [{ n: 1, ring: 0, y: 0, size: 1.1 }]
        : stage === 1
          ? [
              { n: 2, ring: 0.45, y: -0.2, size: 1.2 },
              { n: 1, ring: 0.1, y: 0.5, size: 1 },
            ]
          : [
              { n: far ? 3 : 4, ring: 0.6, y: -0.25, size: far ? 1.4 : 1.05 },
              { n: 1, ring: 0.1, y: 0.55, size: far ? 1.3 : 0.95 },
            ];
  const clumps: ClumpSpec[] = [];
  const colors: number[] = [];
  const rolls: number[] = [];
  for (const tier of tiers) {
    const turn = rnd() * Math.PI * 2;
    for (let i = 0; i < tier.n; i++) {
      const a = turn + (i / tier.n) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
      // The heavy side reaches farther and carries bigger pads.
      const side = Math.cos(a - heavy);
      const reach = tier.ring * (0.86 + rnd() * 0.24) * (1 + 0.16 * side);
      const k = tier.size * (0.8 + rnd() * 0.4) * (1 + 0.14 * side) * (stage === 3 ? 1 : 0.9 + 0.1 * grow);
      const y = heart[1] + R[1] * (tier.y + (rnd() - 0.5) * 0.3);
      const r: V3 = [S.size[0] * k * (0.9 + rnd() * 0.2), S.size[1] * k, S.size[2] * k * (0.9 + rnd() * 0.2)];
      let out = R[0] * reach;
      let cy = y;
      if (far) {
        // The far level's few large clumps stay inside the near crown's outline, so the swap never
        // grows a tree: pulled in and down by their own size.
        out = Math.min(out, Math.max(0, R[0] * 1.12 - r[0] * 1.2));
        cy = Math.min(cy, heart[1] + R[1] * 1.02 - r[1] * 1.25);
      }
      clumps.push({ c: [heart[0] + Math.cos(a) * out, cy, heart[2] + Math.sin(a) * out], r });
      colors.push(clumpColor(leaf, rnd));
      rolls.push(rnd());
    }
  }
  return {
    crown: {
      clumps,
      colors,
      heart,
      radii: R,
      seed: Math.floor(rnd() * 1e6),
      perClump: far ? style.farPer : style.per,
      sizeK: far ? style.farSizeK : style.sizeK,
      wrap: far ? (style.farWrap ?? style.wrap) : style.wrap,
      lean: style.lean,
    },
    rolls,
  };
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
    const S = OAK_CLUMPS[shapeOf(opts?.seed, stage)]!;
    const far = opts?.lod === 'low';
    const thin = thinOf(opts);
    const seed = opts?.seed ?? 7;
    const { crown, rolls } = clumpCrown(rnd, S, lean, leaf, stage, far, OAK_CARDS);
    const trnd = seeded(seed * 13 + 5);
    const all = crown.clumps.map((c) => c.c);
    // Boughs to every other clump round the crown (by azimuth), three to four of them.
    const bough = all
      .slice()
      .sort((a, b) => Math.atan2(a[2] - lean[2], a[0] - lean[0]) - Math.atan2(b[2] - lean[2], b[0] - lean[0]))
      .filter((_, i) => i % 2 === 0)
      .map((c): V3 => [c[0], Math.min(c[1], S.y + 0.1), c[2]]);
    if (far) {
      t.s.surface(SURFACE.timber);
      t.stick(0.1, 0.07, 0.66, palette.bark);
      t.s.surface(SURFACE.leaf);
      t.leafCrown(crown, rolls, thin, 0.94, -1);
      if (thin < 0.3) {
        t.s.surface(SURFACE.timber);
        for (const c of bough)
          limb(t.s, [0, 0.62, 0], [c[0] * 0.95, c[1], c[2] * 0.95], 0.05, 0.02, palette.bark, 3);
      }
      return t.build(STAGE_SCALE[stage]!);
    }
    t.s.surface(SURFACE.timber);
    if (stage === 0) t.s.cylinder(0, 0, 0.05, 0.03, 0, 0.7, palette.bark, 4);
    else {
      t.trunk(0.12, 0.66, palette.bark, 7, seed);
      if (stage >= 2)
        boughs(t, [0, 0.62, 0], all, bough.slice(0, stage === 3 ? 4 : 2), palette.bark, 0.055, thin, trnd);
    }
    t.s.surface(SURFACE.leaf);
    t.leafCrown(crown, rolls, thin, 0.72, 0);
    return t.build(STAGE_SCALE[stage]!);
  },
};

const BIRCH_CLUMPS: readonly ClumpShape[] = [
  // Airy: small sprays up a slender trunk.
  {
    y: 1.08,
    R: [0.27, 0.5, 0.27],
    size: [0.17, 0.14, 0.17],
    tiers: [
      { n: 3, ring: 0.8, y: -0.62, size: 1.05 },
      { n: 3, ring: 0.72, y: -0.1, size: 1 },
      { n: 2, ring: 0.6, y: 0.4, size: 0.9 },
      { n: 1, ring: 0.1, y: 0.86, size: 0.75 },
    ],
    far: [
      { n: 2, ring: 0.45, y: -0.4, size: 1.45 },
      { n: 1, ring: 0.2, y: 0.2, size: 1.4 },
      { n: 1, ring: 0.05, y: 0.75, size: 1 },
    ],
  },
  // Weeping: wider and lower, the sprays hanging.
  {
    y: 1.0,
    R: [0.35, 0.44, 0.35],
    size: [0.18, 0.15, 0.18],
    tiers: [
      { n: 4, ring: 0.82, y: -0.7, size: 1.05 },
      { n: 3, ring: 0.62, y: -0.05, size: 1 },
      { n: 1, ring: 0.15, y: 0.7, size: 0.9 },
    ],
    far: [
      { n: 3, ring: 0.5, y: -0.45, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.35 },
    ],
  },
  // Slim: a tall, narrow crown reaching up the trunk.
  {
    y: 1.14,
    R: [0.2, 0.56, 0.2],
    size: [0.15, 0.14, 0.15],
    tiers: [
      { n: 2, ring: 0.8, y: -0.66, size: 1.05 },
      { n: 2, ring: 0.75, y: -0.22, size: 1 },
      { n: 2, ring: 0.65, y: 0.25, size: 0.9 },
      { n: 1, ring: 0.1, y: 0.8, size: 0.75 },
    ],
    far: [
      { n: 2, ring: 0.4, y: -0.4, size: 1.35 },
      { n: 1, ring: 0.2, y: 0.2, size: 1.25 },
      { n: 1, ring: 0.05, y: 0.75, size: 0.95 },
    ],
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
    t.bake = false;
    const la = rnd() * Math.PI * 2;
    const lean: V3 = [Math.cos(la) * 0.04, 0, Math.sin(la) * 0.04];
    const S = BIRCH_CLUMPS[shapeOf(opts?.seed, stage)]!;
    const far = opts?.lod === 'low';
    const thin = thinOf(opts);
    const seed = opts?.seed ?? 11;
    const light = mixHex(leaf, 0xd9e27a, 0.1);
    const { crown, rolls } = clumpCrown(rnd, S, lean, light, stage, far, BIRCH_CARDS);
    const trnd = seeded(seed * 13 + 5);
    const all = crown.clumps.map((c) => c.c);
    const bough = all
      .slice()
      .sort((a, b) => Math.atan2(a[2] - lean[2], a[0] - lean[0]) - Math.atan2(b[2] - lean[2], b[0] - lean[0]))
      .filter((_, i) => i % 2 === 0)
      .map((c): V3 => [c[0], c[1], c[2]]);
    // The white trunk runs on up through the airy crown, nearly to its top.
    const grow = [0.4, 0.6, 0.82, 1][stage]!;
    const top = S.y + S.R[1] * grow * 0.55;
    t.s.surface(SURFACE.timber);
    if (far) {
      t.stick(0.05, 0.02, top, palette.birchBark);
      t.s.surface(SURFACE.leaf);
      t.leafCrown(crown, rolls, thin, 0.9, -1);
      if (thin < 0.3) {
        t.s.surface(SURFACE.timber);
        for (const c of bough)
          limb(t.s, [0, 0.95, 0], [c[0] * 0.9, c[1], c[2] * 0.9], 0.03, 0.012, palette.birchBark, 3);
      }
      return t.build(STAGE_SCALE[stage]!);
    }
    t.trunk(0.055, 1.0, palette.birchBark, 6, seed);
    limb(t.s, [0, 0.98, 0], [lean[0], top, lean[2]], 0.034, 0.012, palette.birchBark, 4);
    // Dark bark marks.
    for (const y of [0.2, 0.47, 0.7]) t.s.box(-0.058, y, -0.022, 0.058, y + 0.035, 0.022, palette.birchMark);
    if (stage >= 2)
      boughs(t, [0, 0.8, 0], all, bough.slice(0, stage === 3 ? 4 : 2), palette.birchBark, 0.024, thin, trnd);
    t.s.surface(SURFACE.leaf);
    t.leafCrown(crown, rolls, thin, 0.6, 0);
    return t.build(STAGE_SCALE[stage]!);
  },
};

const PINE_SHAPES: readonly { tiers: number; width: number; rise: number; tip: number }[] = [
  { tiers: 5, width: 1, rise: 1, tip: 1.45 },
  { tiers: 6, width: 0.82, rise: 1.15, tip: 1.62 },
  { tiers: 4, width: 1.14, rise: 0.9, tip: 1.38 },
];

/**
 * P4E: one drooping skirt of a pine: a frustum from a narrow top ring at `y1` to a wide lower edge at
 * `y0`, the lower edge scalloped (every other point hangs lower and a touch farther out) and
 * irregular (a radius jitter from `rnd`), smooth-shaded (normals out and up, leaning a little toward
 * the trunk's axis), deep green below and lighter above. `far` skips the scallops and the underside.
 */
function pineSkirt(
  t: TreeBuilder,
  cx: number,
  cz: number,
  y0: number,
  y1: number,
  rBot: number,
  rTop: number,
  m: number,
  droop: number,
  rnd: () => number,
  deep: number,
  light: number,
  far: boolean,
): void {
  const s = t.s;
  const turn = rnd() * Math.PI * 2;
  const slope = (rBot - rTop) / Math.max(0.05, y1 - y0);
  const tops: V3[] = [];
  const topN: V3[] = [];
  const bots: V3[] = [];
  const botN: V3[] = [];
  const count = far ? m : m * 2;
  for (let i = 0; i < m; i++) {
    const a = turn + (i / m) * Math.PI * 2;
    tops.push([cx + Math.cos(a) * rTop, y1, cz + Math.sin(a) * rTop]);
    topN.push([Math.cos(a), 0.62, Math.sin(a)]);
  }
  const jit = Array.from({ length: count }, () => 0.9 + rnd() * 0.2);
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * Math.PI * 2;
    const hang = !far && i % 2 === 1;
    const r = rBot * jit[i]! * (hang ? 1.06 : 1);
    bots.push([
      cx + Math.cos(a) * r,
      y0 - (hang ? droop : 0) + (rnd() - 0.5) * droop * 0.3,
      cz + Math.sin(a) * r,
    ]);
    botN.push([Math.cos(a), 0.5 + (hang ? 0.15 : 0), Math.sin(a)]);
  }
  const step = far ? 1 : 2;
  const topAt = (i: number): V3 => tops[i % m]!;
  const botAt = (i: number): V3 => bots[i % count]!;
  const topNAt = (i: number): V3 => topN[i % m]!;
  const botNAt = (i: number): V3 => botN[i % count]!;
  for (let i = 0; i < m; i++) {
    const b0 = i * step;
    const b1 = b0 + step;
    const quad = far
      ? [[topAt(i), botAt(b0), botAt(b1), topAt(i + 1), topNAt(i), botNAt(b0), botNAt(b1), topNAt(i + 1)]]
      : [];
    if (far) {
      const [a, b, c, d, na, nb, nc, nd] = quad[0] as [V3, V3, V3, V3, V3, V3, V3, V3];
      s.triNv(a, b, c, na, nb, nc, light, deep, deep);
      s.triNv(a, c, d, na, nc, nd, light, deep, light);
    } else {
      const bm = botAt(b0 + 1);
      s.triNv(topAt(i), botAt(b0), bm, topNAt(i), botNAt(b0), botNAt(b0 + 1), light, deep, deep);
      s.triNv(topAt(i), bm, topAt(i + 1), topNAt(i), botNAt(b0 + 1), topNAt(i + 1), light, deep, light);
      s.triNv(
        topAt(i + 1),
        bm,
        botAt(b0 + 2),
        topNAt(i + 1),
        botNAt(b0 + 1),
        botNAt(b0 + 2),
        light,
        deep,
        deep,
      );
    }
  }
  // P5B: needle boughs: hanging sprays along the skirt's edge (they break the outline into boughs)
  // and a few lying on it, lighter than the skirt, which is their shade.
  const rim = far ? 4 : 8;
  const lie = far ? 0 : 7;
  const size = (far ? 0.37 : 0.27) * (0.3 + rBot);
  const tip = mixHex(light, 0x7fb58a, 0.2);
  for (let i = 0; i < rim + lie; i++) {
    const onRim = i < rim;
    const a = turn + ((i + rnd() * 0.6) / (onRim ? rim : lie)) * Math.PI * 2;
    const f = onRim ? (far ? 0.74 : 0.9) + rnd() * 0.12 : 0.4 + rnd() * 0.25;
    const r = rTop + (rBot - rTop) * f;
    const y = y1 + (y0 - y1) * f - (onRim ? droop * 0.5 : -0.02);
    // Boughs of their own length, and now and then one whose tips catch the sun.
    const k = onRim ? 0.65 + rnd() * 0.8 : 0.8 + rnd() * 0.4;
    const sunny = rnd() < 0.3 ? 0.3 : 0;
    // Boughs on the edge hang and stay green under snow; those lying on the skirt carry it.
    t.card(
      [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r],
      [Math.cos(a), onRim ? 0.12 : 0.9, Math.sin(a)],
      mixHex(mixHex(deep, tip, onRim ? 0.3 + rnd() * 0.35 : 0.55 + rnd() * 0.4), 0xa9cf7a, sunny),
      size * k,
    );
  }
  if (!far) {
    // The underside: dark, closing the skirt so nothing looks through it.
    const under = mixHex(deep, 0x14231c, 0.5);
    const centre: V3 = [cx, y0 + droop * 0.3 + Math.max(0, slope) * 0.04, cz];
    for (let i = 0; i < count; i++)
      s.triNv(
        botAt(i),
        botAt(i + 1),
        centre,
        [0, -1, 0],
        [0, -1, 0],
        [0, -1, 0],
        under,
        under,
        under,
        [0, -1, 0],
      );
  }
}

export const pine: Kit = {
  id: 'pine',
  kind: 'tree',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 13);
    const green = vary(palette.pine, rnd);
    const stage = stageOf(opts);
    const low = opts?.lod === 'low';
    const t = new TreeBuilder();
    t.bake = false;
    const phase = rnd() * Math.PI;
    void phase;
    // Three mature shapes: classic, tall and slim, and low and wide.
    const P = PINE_SHAPES[shapeOf(opts?.seed, stage)]!;
    // Deep blue-green below, a little lighter and warmer on the tips.
    const deepBase = mixHex(green, 0x1f4a4a, 0.3);
    const tiers = low ? 3 : stage === 3 ? P.tiers : stage >= 2 ? 4 : stage === 1 ? 3 : 2;
    t.s.surface(SURFACE.timber);
    if (low) t.stick(0.07, 0.05, 0.36, palette.bark);
    else t.trunk(0.07, 0.4, palette.bark, 5, opts?.seed ?? 3, 0);
    t.s.surface(SURFACE.leaf);
    const jit = stage === 3 ? 1 : 0;
    for (let k = 0; k < tiers; k++) {
      const f = k / Math.max(1, tiers - 1);
      const r = (0.47 - f * 0.31) * P.width * (1 + jit * (rnd() - 0.5) * 0.2);
      const y0 = 0.22 + k * ((1.0 * P.rise) / tiers) + jit * (rnd() - 0.5) * 0.04;
      const h = (0.5 - f * 0.1) * (1 + jit * (rnd() - 0.5) * 0.16);
      const col = vary(mixHex(deepBase, mixHex(green, palette.birchLeaf, 0.25), f * 0.7), rnd, 0.6);
      pineSkirt(
        t,
        (rnd() - 0.5) * 0.05 * jit,
        (rnd() - 0.5) * 0.05 * jit,
        y0,
        y0 + h,
        r,
        r * 0.18,
        low ? 6 : 8,
        0.05 * (1 - f * 0.4),
        rnd,
        mixHex(col, 0x12302e, 0.4),
        mixHex(col, 0xbfd47a, 0.12),
        low,
      );
    }
    // The tip: a small cone.
    const tipY = low ? Math.min(P.tip, 0.22 + 1.0 * P.rise * 0.75 + 0.5) : P.tip;
    void tipY;
    return t.build(STAGE_SCALE[stage]!);
  },
};

/**
 * P9G: what one of the newer broadleaves needs to be built the way the oak and birch are (a trunk,
 * boughs that become the bare winter tree, clumps of leaf cards over dark cores), each with a shape
 * of its own.
 */
interface BroadleafSpec {
  seed: number;
  leaf: number;
  /** A share of the leaf color mixed toward a light, warm green (the birch's 0.1). */
  light: number;
  shapes: readonly ClumpShape[];
  cards: CardStyle;
  bark: number;
  /** The trunk's radius and height, and the far level's stick (foot and top radius, height). */
  trunk: [r: number, h: number];
  far: [r0: number, r1: number, h: number];
  /** Where the boughs leave the trunk, and their radius. */
  boughAt: number;
  boughR: number;
  /** The whole tree's size against the oak's (the rowan is small, the poplar tall). */
  size: number;
  /** The season's thinning, slowed (the willow keeps its leaves latest): thin' = min(1, thin * k). */
  hold?: number;
  /** A leader running on up through the crown to this share of its height (the poplar, the birch). */
  leader?: number;
  /** The crown's core darkness (0.72 for the oak). */
  core: number;
  /** Extra dressing after the crown, at both levels (the willow's hanging strands). */
  dress?: (
    t: TreeBuilder,
    crown: CardCrown,
    leaf: number,
    rnd: () => number,
    thin: number,
    stage: number,
    far: boolean,
  ) => void;
}

function broadleaf(id: string, spec: BroadleafSpec): Kit {
  return {
    id,
    kind: 'tree',
    build: (opts) => {
      const rnd = seeded(opts?.seed ?? spec.seed);
      const leaf = vary(spec.leaf, rnd);
      const stage = stageOf(opts);
      const t = new TreeBuilder();
      t.bake = false;
      const la = rnd() * Math.PI * 2;
      const lean: V3 = [Math.cos(la) * 0.04, 0, Math.sin(la) * 0.04];
      const S = spec.shapes[shapeOf(opts?.seed, stage)]!;
      const far = opts?.lod === 'low';
      const thin = Math.min(1, thinOf(opts) * (spec.hold ?? 1));
      const seed = opts?.seed ?? spec.seed;
      const color = spec.light > 0 ? mixHex(leaf, 0xd9e27a, spec.light) : leaf;
      const { crown, rolls } = clumpCrown(rnd, S, lean, color, stage, far, spec.cards);
      const trnd = seeded(seed * 13 + 5);
      const all = crown.clumps.map((c) => c.c);
      const bough = all
        .slice()
        .sort(
          (a, b) => Math.atan2(a[2] - lean[2], a[0] - lean[0]) - Math.atan2(b[2] - lean[2], b[0] - lean[0]),
        )
        .filter((_, i) => i % 2 === 0)
        .map((c): V3 => [c[0], Math.min(c[1], S.y + 0.1), c[2]]);
      const grow = [0.4, 0.6, 0.82, 1][stage]!;
      const top = S.y + S.R[1] * grow * (spec.leader ?? 0);
      const scale = STAGE_SCALE[stage]! * spec.size;
      if (far) {
        t.s.surface(SURFACE.timber);
        t.stick(spec.far[0], spec.far[1], spec.leader ? top : spec.far[2], spec.bark);
        t.s.surface(SURFACE.leaf);
        t.leafCrown(crown, rolls, thin, 0.92, -1);
        if (thin < 0.3) {
          t.s.surface(SURFACE.timber);
          for (const c of bough)
            limb(t.s, [0, spec.boughAt, 0], [c[0] * 0.92, c[1], c[2] * 0.92], 0.04, 0.015, spec.bark, 3);
        }
        spec.dress?.(t, crown, color, trnd, thin, stage, true);
        return t.build(scale);
      }
      t.s.surface(SURFACE.timber);
      if (stage === 0) t.s.cylinder(0, 0, 0.045, 0.028, 0, spec.trunk[1] + 0.05, spec.bark, 4);
      else {
        t.trunk(spec.trunk[0], spec.trunk[1], spec.bark, 6, seed);
        if (spec.leader)
          limb(
            t.s,
            [0, spec.trunk[1] - 0.02, 0],
            [lean[0], top, lean[2]],
            spec.trunk[0] * 0.6,
            0.012,
            spec.bark,
            4,
          );
        if (stage >= 2)
          boughs(
            t,
            [0, spec.boughAt, 0],
            all,
            bough.slice(0, stage === 3 ? 4 : 2),
            spec.bark,
            spec.boughR,
            thin,
            trnd,
          );
      }
      t.s.surface(SURFACE.leaf);
      t.leafCrown(crown, rolls, thin, spec.core, 0);
      spec.dress?.(t, crown, color, trnd, thin, stage, false);
      return t.build(scale);
    },
  };
}

/** P9G: the willow's dome leaves: small and narrow, many to a pad. */
const WILLOW_CARDS: CardStyle = {
  per: 10,
  sizeK: 0.6,
  farPer: 3,
  farSizeK: 0.64,
  farWrap: 1.3,
  wrap: 1.5,
  lean: 0.45,
};

/**
 * P9G: willow crowns: a low, wide, flattish dome of pads (the strands that hang from its rim are
 * `willowStrands`), so from above it is a broad pale disc and from the side a curtain.
 */
const WILLOW_CLUMPS: readonly ClumpShape[] = [
  // Wide: a broad, flat dome.
  {
    y: 0.98,
    R: [0.74, 0.28, 0.74],
    size: [0.25, 0.16, 0.25],
    tiers: [
      { n: 7, ring: 0.74, y: -0.2, size: 1 },
      { n: 4, ring: 0.38, y: 0.35, size: 0.95 },
      { n: 1, ring: 0.05, y: 0.7, size: 0.85 },
    ],
    far: [
      { n: 3, ring: 0.5, y: -0.1, size: 1.5 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.3 },
    ],
  },
  // Tall: a higher, rounder head, so the curtain is longer.
  {
    y: 1.1,
    R: [0.6, 0.34, 0.6],
    size: [0.23, 0.17, 0.23],
    tiers: [
      { n: 6, ring: 0.72, y: -0.25, size: 1 },
      { n: 3, ring: 0.36, y: 0.35, size: 0.95 },
      { n: 1, ring: 0.05, y: 0.72, size: 0.85 },
    ],
    far: [
      { n: 3, ring: 0.48, y: -0.1, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.45, size: 1.3 },
    ],
  },
  // Spreading: lower and wider still, lopsided (out over the water, a painter would say).
  {
    y: 0.9,
    R: [0.86, 0.25, 0.7],
    size: [0.26, 0.15, 0.24],
    tiers: [
      { n: 8, ring: 0.76, y: -0.15, size: 1 },
      { n: 3, ring: 0.36, y: 0.4, size: 0.95 },
    ],
    far: [
      { n: 3, ring: 0.52, y: -0.05, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.25, size: 1.1 },
    ],
  },
];

/**
 * P9G: the willow's strands, hanging from the dome's rim nearly to the ground: a line of leaf cards
 * down each (a few large ones far off), pale at the top and a little deeper below, which thin with
 * the season like the rest; near, a whip runs down inside each, so a bare willow still weeps.
 */
function willowStrands(
  t: TreeBuilder,
  crown: CardCrown,
  leaf: number,
  rnd: () => number,
  thin: number,
  stage: number,
  far: boolean,
): void {
  if (stage < 1) return;
  const n = far ? 6 : stage === 3 ? 14 : stage === 2 ? 11 : 8;
  const m = far ? 2 : 6;
  const R = crown.radii;
  const h = crown.heart;
  const turn = rnd() * Math.PI * 2;
  const keep = Math.pow(thin, 0.8);
  const whip = mixHex(palette.willowBark, 0xb8a860, 0.45);
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + (rnd() - 0.5) * 0.5) / n) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rim = 0.82 + rnd() * 0.12;
    const top: V3 = [h[0] + ca * R[0] * rim, h[1] + R[1] * 0.05, h[2] + sa * R[2] * rim];
    const foot = 0.2 + rnd() * 0.16 + (stage < 3 ? 0.1 : 0);
    const len = Math.max(0.1, top[1] - foot);
    const flare = R[0] * (0.08 + rnd() * 0.06);
    const at = (u: number): V3 => [
      top[0] + ca * flare * Math.min(1, u * 2.2),
      top[1] - len * u,
      top[2] + sa * flare * Math.min(1, u * 2.2),
    ];
    if (!far && stage >= 2) {
      t.s.surface(SURFACE.timber);
      t.twigs(() => {
        limb(t.s, at(0), at(0.45), 0.011, 0.007, whip, 3);
        limb(t.s, at(0.45), at(1), 0.007, 0.004, whip, 3);
      });
    }
    t.s.surface(SURFACE.leaf);
    for (let j = 0; j < m; j++) {
      const u = (j + 0.5) / m;
      const roll = rnd();
      const size = (far ? 0.2 : 0.14) * (0.85 + rnd() * 0.3) * (1 - 0.3 * u);
      const col = mixHex(mixHex(leaf, 0xe4ea8e, 0.3 * (1 - u)), 0x2a4420, 0.6 * u + rnd() * 0.08);
      if (roll > keep) continue;
      t.card(at(u), [ca, 0.3, sa], col, size);
    }
  }
}

export const willow: Kit = broadleaf('willow', {
  seed: 29,
  leaf: palette.willowLeaf,
  light: 0.12,
  shapes: WILLOW_CLUMPS,
  cards: WILLOW_CARDS,
  bark: palette.willowBark,
  trunk: [0.13, 0.5],
  far: [0.09, 0.06, 0.5],
  boughAt: 0.46,
  boughR: 0.05,
  size: 1,
  hold: 1.6,
  core: 0.62,
  dress: willowStrands,
});

/** P9G: the maple's leaves: broad, many, close (the densest crown in the valley). */
const MAPLE_CARDS: CardStyle = { per: 24, sizeK: 0.46, farPer: 5, farSizeK: 0.58, farWrap: 1.25 };

/** P9G: maple crowns: round and dense, a ball of a tree on a short, straight bole. */
const MAPLE_CLUMPS: readonly ClumpShape[] = [
  // Round: a near sphere.
  {
    y: 1.0,
    R: [0.54, 0.54, 0.54],
    size: [0.27, 0.24, 0.27],
    tiers: [
      { n: 6, ring: 0.66, y: -0.38, size: 1 },
      { n: 4, ring: 0.5, y: 0.22, size: 0.95 },
      { n: 1, ring: 0.05, y: 0.7, size: 0.9 },
    ],
    far: [
      { n: 4, ring: 0.45, y: -0.2, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.5, size: 1.35 },
    ],
  },
  // Egg: a touch taller than wide.
  {
    y: 1.06,
    R: [0.47, 0.62, 0.47],
    size: [0.25, 0.25, 0.25],
    tiers: [
      { n: 5, ring: 0.66, y: -0.45, size: 1 },
      { n: 4, ring: 0.55, y: 0.12, size: 0.95 },
      { n: 1, ring: 0.05, y: 0.72, size: 0.9 },
    ],
    far: [
      { n: 3, ring: 0.45, y: -0.3, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.4 },
    ],
  },
  // Dome: broad and full, flattened on top.
  {
    y: 0.96,
    R: [0.64, 0.46, 0.64],
    size: [0.28, 0.23, 0.28],
    tiers: [
      { n: 7, ring: 0.68, y: -0.3, size: 1 },
      { n: 3, ring: 0.36, y: 0.3, size: 1 },
    ],
    far: [
      { n: 4, ring: 0.48, y: -0.15, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.4 },
    ],
  },
];

export const maple: Kit = broadleaf('maple', {
  seed: 31,
  leaf: palette.mapleLeaf,
  light: 0,
  shapes: MAPLE_CLUMPS,
  cards: MAPLE_CARDS,
  bark: palette.bark,
  trunk: [0.11, 0.6],
  far: [0.09, 0.06, 0.62],
  boughAt: 0.58,
  boughR: 0.05,
  size: 1,
  core: 0.76,
});

/** P9G: the poplar's leaves: small and quick, on short sprays held close to the stem. */
const POPLAR_CARDS: CardStyle = {
  per: 13,
  sizeK: 0.66,
  farPer: 4,
  farSizeK: 0.74,
  farWrap: 1.6,
  wrap: 1.9,
  lean: 0.45,
};

/** P9G: poplar crowns: a column, small clumps stacked close up a leader, tall and narrow. */
const POPLAR_CLUMPS: readonly ClumpShape[] = [
  // Column: the classic Lombardy flame.
  {
    y: 1.42,
    R: [0.2, 1.0, 0.2],
    size: [0.18, 0.21, 0.18],
    tiers: [
      { n: 3, ring: 0.55, y: -0.85, size: 1 },
      { n: 4, ring: 0.6, y: -0.55, size: 1.05 },
      { n: 4, ring: 0.6, y: -0.2, size: 1.05 },
      { n: 3, ring: 0.5, y: 0.2, size: 0.95 },
      { n: 2, ring: 0.35, y: 0.58, size: 0.8 },
      { n: 1, ring: 0.05, y: 0.86, size: 0.65 },
    ],
    far: [
      { n: 2, ring: 0.35, y: -0.6, size: 1.35 },
      { n: 2, ring: 0.3, y: -0.05, size: 1.35 },
      { n: 1, ring: 0.1, y: 0.5, size: 1.25 },
    ],
  },
  // Slender: narrower still, and shorter.
  {
    y: 1.2,
    R: [0.15, 0.8, 0.15],
    size: [0.16, 0.2, 0.16],
    tiers: [
      { n: 3, ring: 0.6, y: -0.8, size: 1 },
      { n: 3, ring: 0.6, y: -0.4, size: 1 },
      { n: 3, ring: 0.55, y: 0.0, size: 0.95 },
      { n: 2, ring: 0.45, y: 0.4, size: 0.85 },
      { n: 1, ring: 0.05, y: 0.8, size: 0.7 },
    ],
    far: [
      { n: 2, ring: 0.3, y: -0.55, size: 1.35 },
      { n: 2, ring: 0.25, y: 0.0, size: 1.3 },
      { n: 1, ring: 0.05, y: 0.55, size: 1.15 },
    ],
  },
  // Spindle: fuller in the middle, tapering both ways.
  {
    y: 1.3,
    R: [0.3, 0.88, 0.3],
    size: [0.19, 0.22, 0.19],
    tiers: [
      { n: 3, ring: 0.45, y: -0.8, size: 0.9 },
      { n: 4, ring: 0.65, y: -0.4, size: 1.05 },
      { n: 4, ring: 0.6, y: 0.0, size: 1.05 },
      { n: 3, ring: 0.45, y: 0.4, size: 0.9 },
      { n: 1, ring: 0.05, y: 0.8, size: 0.7 },
    ],
    far: [
      { n: 2, ring: 0.35, y: -0.5, size: 1.35 },
      { n: 2, ring: 0.35, y: 0.05, size: 1.4 },
      { n: 1, ring: 0.05, y: 0.55, size: 1.2 },
    ],
  },
];

export const poplar: Kit = broadleaf('poplar', {
  seed: 37,
  leaf: palette.poplarLeaf,
  light: 0.06,
  shapes: POPLAR_CLUMPS,
  cards: POPLAR_CARDS,
  bark: palette.poplarBark,
  trunk: [0.07, 0.55],
  far: [0.06, 0.02, 0.55],
  boughAt: 0.52,
  boughR: 0.022,
  size: 1,
  leader: 0.8,
  core: 0.66,
});

/** P9G: the rowan's leaflets: fine, airy sprays (the birch's cards). */
const ROWAN_CARDS: CardStyle = {
  per: 13,
  sizeK: 0.64,
  farPer: 4,
  farSizeK: 0.72,
  farWrap: 1.5,
  wrap: 1.9,
  lean: 0.4,
};

/** P9G: rowan crowns: small, light and open, a few sprays up a slim, forked stem. */
const ROWAN_CLUMPS: readonly ClumpShape[] = [
  // Open: an airy, roughly round head.
  {
    y: 0.95,
    R: [0.4, 0.36, 0.4],
    size: [0.19, 0.15, 0.19],
    tiers: [
      { n: 5, ring: 0.78, y: -0.4, size: 1 },
      { n: 3, ring: 0.5, y: 0.2, size: 0.95 },
      { n: 1, ring: 0.1, y: 0.75, size: 0.8 },
    ],
    far: [
      { n: 3, ring: 0.45, y: -0.25, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.45, size: 1.3 },
    ],
  },
  // Upright: a narrow head on a taller stem.
  {
    y: 1.05,
    R: [0.32, 0.44, 0.32],
    size: [0.17, 0.15, 0.17],
    tiers: [
      { n: 4, ring: 0.78, y: -0.5, size: 1 },
      { n: 3, ring: 0.6, y: 0.05, size: 0.95 },
      { n: 1, ring: 0.1, y: 0.72, size: 0.8 },
    ],
    far: [
      { n: 2, ring: 0.4, y: -0.3, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.35 },
    ],
  },
  // Spreading: wider, the sprays out on long arms.
  {
    y: 0.9,
    R: [0.5, 0.3, 0.5],
    size: [0.19, 0.14, 0.19],
    tiers: [
      { n: 6, ring: 0.82, y: -0.3, size: 1 },
      { n: 2, ring: 0.35, y: 0.35, size: 0.95 },
    ],
    far: [
      { n: 3, ring: 0.5, y: -0.15, size: 1.45 },
      { n: 1, ring: 0.1, y: 0.4, size: 1.3 },
    ],
  },
];

export const rowan: Kit = broadleaf('rowan', {
  seed: 41,
  leaf: palette.rowanLeaf,
  light: 0.08,
  shapes: ROWAN_CLUMPS,
  cards: ROWAN_CARDS,
  bark: palette.rowanBark,
  trunk: [0.055, 0.7],
  far: [0.045, 0.02, 0.7],
  boughAt: 0.62,
  boughR: 0.026,
  size: 0.78,
  core: 0.6,
});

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
    if (cardsOf(opts)) {
      // P5B: leaf cards over three low cores along the run; bare, the stems below.
      const thin = thinOf(opts);
      t.bake = false;
      if (thin > 0) {
        const crown: CardCrown = {
          clumps: parts.map(({ x, h }) => ({
            c: [x, h * 0.55 + 0.02, 0] as V3,
            r: [0.25, h * 0.62, 0.17] as V3,
          })),
          colors: parts.map((p) => p.c),
          heart: [0, 0.14, 0],
          radii: [0.55, 0.2, 0.2],
          seed: (opts?.seed ?? 19) * 3 + 4,
          perClump: low ? 5 : 12,
          sizeK: low ? 0.62 : 0.46,
          wrap: 1.5,
          lean: 0.5,
        };
        t.leafCrown(crown, [0, 0, 0], 0.75 + 0.25 * thin, 0.84, low ? -1 : 0);
        return t.build(1);
      }
    }
    if (low) {
      for (const [i, { phase }] of parts.entries()) {
        const bl = blobs[i]!;
        t.paintedDome(bl.center, bl.radii, bl.color, 0.5, phase, rnd);
      }
      return t.build(1);
    }
    // P4E: near, one lobed shell along the run (smooth normals, a baked light), where dabs over a core
    // were; the segments' ends match, so a hedge reads as one clipped mass. Bare, a few stems.
    const thin = thinOf(opts);
    t.bake = false;
    if (thin <= 0) {
      t.s.surface(SURFACE.timber);
      for (const { x, h } of parts)
        for (let i = 0; i < 4; i++) {
          const a = rnd() * Math.PI * 2;
          const tip: V3 = [x + Math.cos(a) * 0.08, h + 0.12, Math.sin(a) * 0.08];
          limb(t.s, [x + Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], tip, 0.012, 0.006, palette.bark, 3);
        }
      return t.build(1);
    }
    const shrink = 0.75 + 0.25 * thin;
    t.shell(
      parts.map(({ x, h }) => ({
        c: [x, (h * 0.6 + 0.02) * shrink, 0] as V3,
        r: [0.27 * shrink, h * 0.62 * shrink, 0.18 * shrink] as V3,
      })),
      parts.map((p) => p.c),
      { c: [0, 0.22, 0], r: [0.52, 0.17, 0.19] },
      (opts?.seed ?? 19) * 3 + 4,
      1,
      0.7,
      22,
      0.03,
    );
    return t.build(1);
  },
};

/**
 * P5B: the forest floor under one tree: fallen-leaf litter (three or four leaf cards lying flat, in
 * the browns and olives of last year's leaves; the crown material turns them gold with the tree's
 * own autumn and snows them over) and two or three small sprays of understory standing in it. All
 * leaf cards, so it needs the crown material; the forest floor layer scatters it under the canopy.
 */
export const forestFloor: Kit = {
  id: 'forest-floor',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 23);
    const t = new TreeBuilder();
    t.bake = false;
    t.s.surface(SURFACE.leaf);
    const litter = [0x3b4d26, 0x435027, 0x374b28, 0x46502a];
    const n = 3 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 0.12 + rnd() * 0.34;
      t.card(
        [Math.cos(a) * d, 0.02 + i * 0.002, Math.sin(a) * d],
        [0, 1, 0],
        vary(litter[Math.floor(rnd() * litter.length)]!, rnd, 0.6),
        0.2 + rnd() * 0.16,
        true,
      );
    }
    if (opts?.lod === 'low') return t.build(1);
    const shoots = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < shoots; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 0.2 + rnd() * 0.3;
      const size = 0.07 + rnd() * 0.05;
      t.card(
        [Math.cos(a) * d, size * 0.75, Math.sin(a) * d],
        [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3],
        vary(mixHex(palette.oakLeaf, 0x7da04a, rnd() * 0.6), rnd, 0.8),
        size,
      );
    }
    return t.build(1);
  },
};
