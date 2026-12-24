// Forest trees (the map's tree layer), about one and a half world units tall when mature.
// `opts.stage` 0 (sapling) to 3 (mature, the default) scales and simplifies; `opts.lod` 'low' is the far
// level; `params.shape` picks one of a species' grown shapes (`SHAPE`, treeForms.ts; else the seed
// does), and `opts.seed` its dice: where each bough leaves the stem and how far it goes.
//
// A tree is grown before it is drawn: `treeForms.ts` gives its stem, its boughs and the lobes of leaf on
// them, and `TreeBuilder` draws those. Far, a lobe is one puff, a card cut to a leafy, lumpy mass. Near,
// it is sprays of leaves hung over that same puff, which stands behind them as the dark inside of the
// lobe and comes up into the light as they shrink away with distance, so by the time one level hands over
// to the other they are the same drawing. Both are painted by the crown material from the lobe itself.
//
// Nothing here follows the calendar. A tree carries its whole year at once (leaves, blossom, berries,
// bare twigs) and the crown material shows what belongs to the day, tree by tree. What each vertex is,
// is written in its `dab` attribute (`GROWS`). (`params.solid` 1 builds a crown of plain lumps instead of
// cards, for a material that knows none of this: a ghost. `params.afar` 1 with the far level is what is
// left of it across the valley, where a bough is thinner than a pixel: `AFAR`.)
import { Float32BufferAttribute, type BufferGeometry } from 'three';
import {
  crownNormal,
  ico,
  leafSprays,
  lumpRadius,
  type CardCrown,
  type ClumpSpec,
  type Lobe,
  type SprayStyle,
} from '../crown';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import {
  FORMS,
  GROWN_SHAPES,
  SHAPE,
  youngForm,
  type Bough,
  type Fan,
  type LobeSeed,
  type Mark,
  type TreeForm,
  type TreeShape,
  type Whip,
} from './treeForms';
import type { Kit, KitBuildOptions } from './types';

const STAGE_SCALE = [0.32, 0.52, 0.76, 1];

function stageOf(opts: KitBuildOptions | undefined): number {
  const st = opts?.stage ?? 3;
  return Math.min(3, Math.max(0, Math.round(st)));
}

/** The season's thinning a build asks for (`params.thin`, 1 full to 0 bare): hedges and bushes. */
export function thinOf(opts: KitBuildOptions | undefined): number {
  const t = opts?.params?.['thin'];
  return typeof t === 'number' ? Math.min(1, Math.max(0, t)) : 1;
}

/** Whether a build asks for leaf cards (`params.cards`: the caller draws with the crown material). */
export function cardsOf(opts: KitBuildOptions | undefined): boolean {
  return opts?.params?.['cards'] === 1;
}

/** The deep shade of a fruit tree's core, seen through the gaps between its leaves. */
export const CORE_SHADE = 0x2f5f50;

/**
 * What a vertex of a tree is, the whole part of its `dab` attribute; the rest of it (0 to 0.99) is how
 * much light its place in the crown gives it. The crown material shows each in its season.
 */
export const GROWS = {
  /** The tree's own leaf: out in spring, fallen by winter (an evergreen's stays). */
  leaf: 0,
  /** Blossom, for a few days of spring. */
  petal: 1,
  /** Berries, late in the year. */
  berry: 2,
  /** Fine wood that only shows when the leaves are off. */
  twig: 3,
  /** Stem and boughs, always there. */
  wood: 4,
  /** Somebody else's leaf that stays all winter: ivy, mistletoe, moss. */
  guest: 5,
  /** A flower of the woods in spring, before the leaves close over it: bluebells. */
  spring: 6,
  /** A flower of early summer: foxgloves, the bramble's. */
  summer: 7,
  /** What fell: last year's leaves, thin on the ground, and this year's over them from late autumn. */
  fallen: 8,
  /** Fungi: up through autumn. */
  fungus: 9,
  /** Fruit that has come down and lies under its tree till the frost. */
  windfall: 10,
} as const;

/** What a card is, the size of its corner's place (`card.zw`), as the crown material reads it. */
export const PLACE = {
  /** A near spray of leaves. */
  spray: 1,
  /** Lying flat on the ground. */
  flat: 2,
  /** A lobe seen from afar. */
  puff: 3,
  /** The same in a near crown, which grows in as the sprays shrink away. */
  nearPuff: 3.25,
  /** A curtain of whips, turning about its own stem only. */
  strand: 4,
  /** A spray of bare twigs. */
  twigs: 5,
  /** A fern or a bramble spray, turning about its own stem only. */
  frond: 6,
  /** A pine's bough: a card along the bough's own line, turning about it to face the eye. */
  bough: 7,
  /** A foxglove's spike and a clump of bluebells, turning about their own stems. */
  spike: 8,
  bell: 9,
  /** Lying flat, a soft mass: a carpet of moss. */
  moss: 2.25,
} as const;

/** How much wider than its lobe a puff is drawn: its leafy rim stands out of the lobe a little. */
const PUFF = 1.16;

/** `card.z` of wood's vertices, whose `card` holds the coordinates its bark is painted by (`TreeBuilder.limb`). */
const WOOD_MARK = 0.12;
/** `card.z` of fine wood drawn as a line of its own thickness, whichever way it is seen (`TreeBuilder.ribbon`). */
const RIBBON_MARK = 0.3;

/** A card's two triangles, counterclockwise as the camera sees them. */
const CARD_CORNERS: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];

/** The same of one length of a ribbon: which end, and which side of the line. */
const RIBBON_CORNERS: readonly [number, number][] = [
  [0, -1],
  [0, 1],
  [1, 1],
  [0, -1],
  [1, 1],
  [1, -1],
];

function unit(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export interface CardSpec {
  p: V3;
  n: V3;
  hex: number;
  /** The color of its two upper corners, where that is another. */
  top?: number;
  /** Half its width and half its height. */
  w: number;
  h: number;
  /** `PLACE`. */
  place: number;
  /** `GROWS`, and the light its place gives it (0 to 1). */
  grows: number;
  level: number;
  /** The lobe it takes its light from: its middle and mean radius. */
  lobe?: { c: V3; r: number };
}

/** A crown for the crown material: its lobes, the light they share, and how near sprays hang on them. */
export interface PaintedCrown {
  lobes: readonly Lobe[];
  heart: V3;
  radii: V3;
  seed: number;
  style: SprayStyle;
  /** `GROWS.leaf` unless it is a guest's. */
  grows?: number;
}

const meanRadius = (l: ClumpSpec): number => (l.r[0] + l.r[1] + l.r[2]) / 3;

/**
 * Builds trees, bushes and what grows under them for the crown material: a ShapeBuilder's faces, and
 * beside them the attributes that material reads (`dab`, `card`, `lobe`).
 */
export class TreeBuilder {
  readonly s = new ShapeBuilder();
  /** The classic height bake (darker at the foot); a tree painted by its lobes has none. */
  bake = true;
  /** Per run of vertices: what they are, and their lobe. */
  private readonly runs: { from: number; to: number; dab: number; lobe: [V3, number] | null }[] = [];
  private readonly placed: { at: number; c: CardSpec }[] = [];
  /** Wood's vertices: bark coordinates (round the limb, along it), moss, and the limb's own middle there. */
  private readonly bark: { at: number; u: number; v: number; moss: number; mid: V3 }[] = [];
  /** Ribbons' vertices: which side of the middle line each goes to, and how far. */
  private readonly lines: { at: number; half: number }[] = [];
  /** Pine boughs' vertices: the same, and their place on the card. */
  private readonly slats: { at: number; half: number; side: number; along: number }[] = [];

  private mark(from: number, dab: number, lobe: [V3, number] | null = null): void {
    this.runs.push({ from, to: this.s.triangles * 3, dab, lobe });
  }

  card(c: CardSpec): this {
    const from = this.s.triangles * 3;
    if (c.top === undefined) this.s.points(c.p, c.n, c.hex, 6);
    else for (const [, v] of CARD_CORNERS) this.s.points(c.p, c.n, v > 0 ? c.top : c.hex, 1);
    this.placed.push({ at: from, c });
    this.mark(from, c.grows + Math.min(0.99, Math.max(0, c.level)), [
      c.lobe?.c ?? c.p,
      c.lobe?.r ?? (c.w + c.h) / 2,
    ]);
    return this;
  }

  /**
   * A crown of lobes: a puff each and, near, sprays of leaves over it. All from the top down: the camera looks down on a crown, so what it sees is mostly
   * drawn first and what lies beneath fails the depth test before it is shaded.
   */
  crown(c: PaintedCrown, far: boolean): this {
    const grows = c.grows ?? GROWS.leaf;
    const from = (l: Lobe): number => (l.petal ? GROWS.petal : grows);
    if (!far) {
      const sprays = leafSprays(c.lobes, c.heart, c.radii, c.seed, c.style);
      for (const q of sprays.sort((a, b) => b.p[1] - a.p[1])) {
        const l = c.lobes[q.lobe]!;
        this.card({
          p: q.p,
          n: q.n,
          hex: l.color,
          w: q.size,
          h: q.size,
          place: PLACE.spray,
          grows: from(l),
          level: l.level,
          lobe: { c: l.c, r: meanRadius(l) },
        });
      }
    }
    for (const l of c.lobes.slice().sort((a, b) => b.c[1] - a.c[1])) {
      const n = crownNormal([l.c[0], l.c[1] + l.r[1] * 0.4, l.c[2]], l, c.heart, c.radii, 0.8);
      this.card({
        p: l.c,
        n,
        hex: l.color,
        w: (l.r[0] + l.r[2]) * 0.5 * PUFF,
        h: l.r[1] * PUFF,
        place: far ? PLACE.puff : PLACE.nearPuff,
        grows: from(l),
        level: l.level,
      });
    }
    return this;
  }

  /**
   * A crown as plain solid lumps, a lobe each: for a material that spreads no cards (the ghost of a tree that
   * is not planted yet).
   */
  lumps(c: PaintedCrown): this {
    const mesh = ico(1);
    c.lobes.forEach((l, k) =>
      this.part(c.grows ?? GROWS.leaf, l.level, (s) => {
        const p = mesh.verts.map((v, i): V3 => {
          const r = lumpRadius(v, c.seed * 31 + k * 7 + i, 0.12);
          return [l.c[0] + v[0] * l.r[0] * r, l.c[1] + v[1] * l.r[1] * r, l.c[2] + v[2] * l.r[2] * r];
        });
        for (const [a, b, d] of mesh.faces)
          s.triNv(p[a]!, p[b]!, p[d]!, mesh.verts[a]!, mesh.verts[b]!, mesh.verts[d]!, l.color);
      }),
    );
    return this;
  }

  /**
   * A crown in the older terms (`CardCrown`: clumps with a color each), for the shrubs that are built so:
   * each clump is a lobe, its light by its height in the crown. `petals` marks the clumps that are
   * blossom.
   */
  leafCrown(c: CardCrown, _rolls: readonly number[], _thin: number, _core: number): this {
    return this.crown(paintedOf(c), false);
  }

  /** The same from afar. */
  farCrown(c: CardCrown, _rolls: readonly number[], _thin: number, _sprays: number): this {
    return this.crown(paintedOf(c), true);
  }

  /**
   * A limb along a middle line, round and smooth-shaded, with the coordinates the bark is painted by.
   * `hex` is its color at the foot and `top` at its end; `moss` how green the north of it is at its foot;
   * `flare` pushes the foot out into buttresses.
   */
  limb(
    pts: readonly V3[],
    r: readonly number[],
    sides: number,
    hex: number,
    o: {
      top?: number;
      moss?: number;
      grows?: number;
      flare?: { n: number; turn: number; k: number };
      /** Its end rounds over to a point, where nothing else covers it. */
      closed?: boolean;
    } = {},
  ): this {
    if (o.closed) {
      const [a, b] = [pts[pts.length - 2]!, pts[pts.length - 1]!];
      const rr = r[r.length - 1]!;
      const t = unit(sub(b, a));
      const on = (k: number): V3 => [b[0] + t[0] * rr * k, b[1] + t[1] * rr * k, b[2] + t[2] * rr * k];
      return this.limb([...pts, on(0.55), on(0.8)], [...r, rr * 0.7, rr * 0.05], sides, hex, {
        ...o,
        closed: false,
      });
    }
    const from = this.s.triangles * 3;
    const rings: { p: V3; n: V3; u: number }[][] = [];
    const lines: number[] = [];
    let side: V3 = [1, 0, 0];
    let along = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      const t = unit(sub(b, a));
      // Carried along the line without twisting.
      const d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
      side = [side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d];
      if (Math.hypot(...side) < 0.2) side = Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : [1, 0, 0];
      side = unit(side);
      const up = cross(t, side);
      if (i > 0) along += Math.hypot(...sub(p, pts[i - 1]!));
      lines.push(along);
      const ring: { p: V3; n: V3; u: number }[] = [];
      for (let k = 0; k <= sides; k++) {
        const w = (k / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(w), Math.sin(w)];
        const n: V3 = [side[0] * c + up[0] * s, side[1] * c + up[1] * s, side[2] * c + up[2] * s];
        let rr = r[i]!;
        if (o.flare && i < 2) {
          // Buttresses: ridges running out into the roots, strongest at the ground.
          const ridge = Math.max(0, Math.cos((Math.atan2(n[2], n[0]) - o.flare.turn) * o.flare.n));
          rr *= 1 + o.flare.k * (i === 0 ? 0.55 + 0.9 * ridge : 0.1 + 0.3 * ridge);
        }
        // (Nothing goes into the ground: what lies on it has a flat side.)
        ring.push({
          p: [p[0] + n[0] * rr, Math.max(0, p[1] + n[1] * rr), p[2] + n[2] * rr],
          n,
          u: w * r[0]!,
        });
      }
      rings.push(ring);
    });
    const grows = o.grows ?? GROWS.wood;
    const total = along || 1;
    const tint = lines.map((v) => mixHex(hex, o.top ?? hex, v / total));
    const face = (corners: readonly [number, number][]): void => {
      // Turned outward here, so the builder keeps the corners in this order and each finds its bark.
      const at = corners.map(([i, k]) => rings[i]![k]!);
      const n = cross(sub(at[1]!.p, at[0]!.p), sub(at[2]!.p, at[0]!.p));
      const out: V3 = [0, 1, 2].map((q) => at[0]!.n[q]! + at[1]!.n[q]! + at[2]!.n[q]!) as V3;
      const c =
        n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [corners[0]!, corners[2]!, corners[1]!] : corners;
      const [p, q, w] = c.map(([i, k]) => rings[i]![k]!);
      const v = this.s.triangles * 3;
      this.s.triNv(
        p!.p,
        q!.p,
        w!.p,
        p!.n,
        q!.n,
        w!.n,
        tint[c[0]![0]]!,
        tint[c[1]![0]]!,
        tint[c[2]![0]]!,
        out,
      );
      if (this.s.triangles * 3 === v) return;
      c.forEach(([i, k], j) =>
        this.bark.push({
          at: v + j,
          u: rings[i]![k]!.u,
          v: lines[i]!,
          moss: (o.moss ?? 0) * Math.max(0, 1 - lines[i]! / (0.75 * total)),
          mid: pts[i]!,
        }),
      );
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        face([
          [i, k],
          [i, k + 1],
          [i + 1, k + 1],
        ]);
        face([
          [i, k],
          [i + 1, k + 1],
          [i + 1, k],
        ]);
      }
    this.mark(from, grows);
    return this;
  }

  /**
   * A limb too fine (or too far away) for sides of its own: its middle line, which the crown material
   * widens across the view and shades round. Two triangles a length, where a limb of three sides takes six.
   */
  ribbon(
    pts: readonly V3[],
    r: readonly number[],
    hex: number,
    o: { top?: number; grows?: number } = {},
  ): this {
    const from = this.s.triangles * 3;
    const last = pts.length - 1;
    const way = pts.map((_, i) => unit(sub(pts[Math.min(last, i + 1)]!, pts[Math.max(0, i - 1)]!)));
    const tint = pts.map((_, i) => mixHex(hex, o.top ?? hex, i / last));
    for (let i = 0; i < last; i++)
      for (const [end, side] of RIBBON_CORNERS) {
        const k = i + end;
        this.lines.push({ at: this.s.points(pts[k]!, way[k]!, tint[k]!, 1), half: side * r[k]! });
      }
    this.mark(from, o.grows ?? GROWS.wood);
    return this;
  }

  /**
   * A pine's bough along its middle line, as one card that turns about that line: `wide` to either side,
   * a color a point, its light from the stem to the tip.
   */
  bough(pts: readonly V3[], wide: number, hexes: readonly number[], level: readonly [number, number]): this {
    const last = pts.length - 1;
    const mid = lerp3(pts[0]!, pts[last]!, 0.6);
    for (let i = 0; i < last; i++)
      for (const [end, side] of RIBBON_CORNERS) {
        const k = i + end;
        const from = this.s.triangles * 3;
        const way = unit(sub(pts[Math.min(last, k + 1)]!, pts[Math.max(0, k - 1)]!));
        const at = this.s.points(pts[k]!, way, hexes[k]!, 1);
        this.slats.push({ at, half: side * wide, side, along: (k / last) * 2 - 1 });
        this.mark(from, GROWS.leaf + Math.min(0.99, level[0] + ((level[1] - level[0]) * k) / last), [
          mid,
          wide,
        ]);
      }
    return this;
  }

  /** Faces drawn straight into the builder, as wood or leaf of a kind. */
  part(grows: number, level: number, draw: (s: ShapeBuilder) => void, lobe?: [V3, number]): this {
    const from = this.s.triangles * 3;
    draw(this.s);
    this.mark(from, grows + Math.min(0.99, Math.max(0, level)), lobe ?? null);
    return this;
  }

  build(scale: number): BufferGeometry {
    const n = this.s.triangles * 3;
    this.s.scale(scale);
    const g = this.s.build(this.bake);
    const dab = new Float32Array(n);
    const card = new Float32Array(n * 4);
    const lobe = new Float32Array(n * 4);
    for (const r of this.runs) {
      dab.fill(r.dab, r.from, r.to);
      if (r.lobe)
        for (let v = r.from; v < r.to; v++)
          lobe.set(
            [r.lobe[0][0] * scale, r.lobe[0][1] * scale, r.lobe[0][2] * scale, r.lobe[1] * scale],
            v * 4,
          );
    }
    for (const b of this.bark) {
      card.set([b.u, b.v, WOOD_MARK, b.moss], b.at * 4);
      // Its own middle line, so fine wood can shrink out of sight while the leaves are on.
      lobe.set([b.mid[0] * scale, b.mid[1] * scale, b.mid[2] * scale, 0], b.at * 4);
    }
    for (const { at, half } of this.lines) card.set([0, 0, RIBBON_MARK, half * scale], at * 4);
    for (const { at, half, side, along } of this.slats)
      card.set([half * scale, 0, side * PLACE.bough, along * PLACE.bough], at * 4);
    for (const { at, c } of this.placed)
      for (let i = 0; i < 6; i++) {
        const [u, v] = CARD_CORNERS[i]!;
        card.set([u * c.w * scale, v * c.h * scale, u * c.place, v * c.place], (at + i) * 4);
      }
    g.setAttribute('dab', new Float32BufferAttribute(dab, 1));
    g.setAttribute('card', new Float32BufferAttribute(card, 4));
    g.setAttribute('lobe', new Float32BufferAttribute(lobe, 4));
    return g;
  }
}

/** An octahedron, a knuckle of wood from afar. */
const OCTA = {
  verts: [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, -1, 0],
  ] as V3[],
  faces: [
    [0, 2, 1],
    [0, 3, 2],
    [0, 4, 3],
    [0, 1, 4],
    [5, 1, 2],
    [5, 2, 3],
    [5, 3, 4],
    [5, 4, 1],
  ] as [number, number, number][],
};

/** A crown of clumps as a painted one: each clump a lobe, lit by where it sits. */
function paintedOf(c: CardCrown): PaintedCrown {
  return {
    lobes: c.clumps.map((l, i) => ({
      ...l,
      color: c.colors[i]!,
      level: lightOf(l.c, c.heart, c.radii),
      ...(c.petals?.[i] ? { petal: true } : {}),
    })),
    heart: c.heart,
    radii: c.radii,
    seed: c.seed,
    style: {
      per: Math.max(6, Math.round(c.perClump * 1.1)),
      size: c.sizeK,
      ...(c.wrap ? { wrap: c.wrap } : {}),
    },
  };
}

/** The light a place in a crown gets: by its height, and a little for standing out from the heart. */
export function lightOf(p: V3, heart: V3, radii: V3): number {
  const up = Math.min(1, Math.max(0, (p[1] - (heart[1] - radii[1])) / (2 * radii[1])));
  const out = Math.min(1, Math.hypot((p[0] - heart[0]) / radii[0], (p[2] - heart[2]) / radii[2]));
  return Math.min(1, Math.max(0, 0.06 + 0.72 * up + 0.2 * out));
}

/**
 * A straight-sided limb from `a` (radius r0) to `b` (radius r1), open at both ends (they sit inside a
 * trunk or a crown), smooth-shaded round its axis. For the kit material's fruit trees and shrubs; the
 * forest's limbs are `TreeBuilder.limb`.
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
  const d = unit(sub(b, a));
  // Two axes across the limb.
  const u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const v = cross(d, u);
  const way = (t: number): V3 => {
    const [c, w] = [Math.cos(t), Math.sin(t)];
    return [u[0] * c + v[0] * w, u[1] * c + v[1] * w, u[2] * c + v[2] * w];
  };
  const on = (p: V3, r: number, n: V3): V3 => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
  for (let i = 0; i < seg; i++) {
    const n0 = way((i / seg) * Math.PI * 2);
    const n1 = way(((i + 1) / seg) * Math.PI * 2);
    const mid: V3 = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, (n0[2] + n1[2]) / 2];
    s.triN(on(a, r0, n0), on(a, r0, n1), on(b, r1, n1), mid, hex, hex, top, mid);
    s.triN(on(a, r0, n0), on(b, r1, n1), on(b, r1, n0), mid, hex, top, top, mid);
  }
}

/**
 * A small tree's trunk into `s` (fruit trees): root spurs and a darker flare at the foot, then a bole of
 * two limbs bending a little (the bend's way from `seed`), tapering from `r` to 0.6 of it at `h`.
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
  // The upper limb starts a little down inside the lower one: open ends that only touch at a bend
  // leave a slit of daylight through the bole.
  const back = 0.09;
  limb(s, lerp3(mid, top, -back), top, r * 0.79, r * 0.6, hex, seg);
  // Root spurs: low wedges running out from the foot.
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

/** Wood that died standing: silver, the bark long gone. */
export const DEAD_WOOD = 0xbfb7aa;
export const SPLIT_WOOD = 0xe3c79a;
const HOLLOW = 0x2c1e1c;
const IVY = 0x3f6b3c;
const MISTLETOE = 0xa9b95c;
/** Bare twigs in a mass: a warm violet brown, what a winter wood is from across a valley. */
const TWIG_HAZE = 0x9a827c;

/** What a species is made of, where its form leaves off. */
export interface Species {
  seed: number;
  /** Its leaves, and how far a lobe's own color strays from them. */
  leaf: number;
  stray?: number;
  /** Bark at the foot and toward the ends. */
  bark: number;
  limb: number;
  twig?: number;
  style: SprayStyle;
  /** The whole tree's size beside the oak's. */
  size: number;
  /** How green the north side of its foot goes. */
  moss: number;
  berries?: number;
  blossom?: number;
  cones?: boolean;
}

const SPECIES: Readonly<Record<string, Species>> = {
  birch: {
    seed: 11,
    leaf: palette.birchLeaf,
    bark: palette.birchBark,
    limb: 0xd9cdbd,
    twig: 0x9d7a74,
    style: { per: 13, size: 0.62, wrap: 1.9, loose: 0.34 },
    size: 1,
    moss: 0.25,
    blossom: 0xfdf3ee,
  },
  maple: {
    seed: 31,
    leaf: palette.mapleLeaf,
    bark: 0x988a7a,
    limb: 0x877868,
    style: { per: 15, size: 0.52, loose: 0.16 },
    size: 1,
    moss: 0.7,
  },
  oak: {
    seed: 7,
    leaf: palette.oakLeaf,
    bark: 0x8c7a68,
    limb: 0x7f6d5c,
    style: { per: 16, size: 0.5, loose: 0.22 },
    size: 1,
    moss: 1,
  },
  pine: {
    seed: 13,
    leaf: palette.pine,
    bark: 0x866e5e,
    limb: 0xb77a54,
    style: { per: 19, size: 0.42, wrap: 1.5 },
    size: 1,
    moss: 0.5,
    cones: true,
  },
  poplar: {
    seed: 37,
    leaf: palette.poplarLeaf,
    bark: palette.poplarBark,
    limb: 0x8d8172,
    style: { per: 11, size: 0.62, wrap: 1.9, loose: 0.3 },
    size: 1,
    moss: 0.4,
  },
  rowan: {
    seed: 41,
    leaf: palette.rowanLeaf,
    bark: palette.rowanBark,
    limb: 0x85766b,
    style: { per: 12, size: 0.62, wrap: 1.8, loose: 0.34 },
    size: 0.82,
    moss: 0.6,
    berries: palette.rowanBerry,
    blossom: 0xfbf4dd,
  },
  willow: {
    seed: 29,
    leaf: palette.willowLeaf,
    bark: palette.willowBark,
    limb: 0x9a8258,
    twig: 0xc2a564,
    style: { per: 13, size: 0.56, wrap: 1.6, loose: 0.3 },
    size: 1,
    moss: 0.9,
  },
};

/** Which grown shape a build is asked for: `params.shape`, else the seed's, else the species at its plainest. */
function shapeFor(opts: KitBuildOptions | undefined): TreeShape {
  const asked = opts?.params?.['shape'];
  const v =
    typeof asked === 'number'
      ? asked
      : opts?.seed === undefined
        ? SHAPE.round
        : Math.abs(Math.floor(opts.seed)) % GROWN_SHAPES;
  return Math.min(SHAPE.veteran, Math.max(0, Math.floor(v))) as TreeShape;
}

/** A lobe's own green: the tree's, nudged toward sunny yellow-green, deep green or olive. */
function lobeColor(leaf: number, seed: LobeSeed, rnd: () => number, stray: number): number {
  if (seed.guest === 'ivy') return vary(IVY, rnd, 1);
  if (seed.guest === 'mistletoe') return vary(MISTLETOE, rnd, 0.6);
  const roll = rnd();
  const toward = roll < 0.42 ? 0xb5c653 : roll < 0.72 ? 0x3f7a4a : 0x8fa043;
  return vary(mixHex(leaf, toward, (0.05 + rnd() * 0.12) * stray), rnd, 0.6 * stray);
}

/** The parts of one crown (the tree's own leaf, or a guest's) with their light worked out. */
function paint(
  form: TreeForm,
  lobes: readonly LobeSeed[],
  S: Species,
  leaf: number,
  seed: number,
  rnd: () => number,
): PaintedCrown {
  let [x, z, w, y0, y1] = [0, 0, 0, Infinity, -Infinity];
  for (const l of form.lobes) {
    if (l.guest) continue;
    const k = l.r[0] * l.r[0];
    x += l.c[0] * k;
    z += l.c[2] * k;
    w += k;
    y0 = Math.min(y0, l.c[1] - l.r[1]);
    y1 = Math.max(y1, l.c[1] + l.r[1]);
  }
  const heart: V3 = [x / (w || 1), y0 + (y1 - y0) * 0.44, z / (w || 1)];
  let out = 0.2;
  for (const l of form.lobes)
    if (!l.guest) out = Math.max(out, Math.hypot(l.c[0] - heart[0], l.c[2] - heart[2]) + l.r[0]);
  const radii: V3 = [out, Math.max(0.2, (y1 - y0) / 2), out];
  return {
    lobes: lobes.map((l) => ({
      c: l.c,
      r: l.r,
      color: lobeColor(leaf, l, rnd, S.stray ?? 1),
      level: Math.min(1, Math.max(0, lightOf(l.c, heart, radii) + (rnd() - 0.5) * 0.16)),
    })),
    heart,
    radii,
    seed,
    style: S.style,
  };
}

/** One bough of a pine: it leaves the stem in the dark, arches a little and comes out into the light. */
function fan(t: TreeBuilder, f: Fan, hex: number, light: number, level: number, far: boolean): void {
  const len = Math.hypot(...sub(f.tip, f.from));
  const arch = lerp3(f.from, f.tip, 0.55);
  arch[1] += len * 0.07;
  const deep = mixHex(hex, 0x1d4c50, 0.4);
  t.bough(
    far ? [f.from, f.tip] : [f.from, arch, f.tip],
    f.wide * 1.3,
    far ? [deep, light] : [deep, hex, light],
    [Math.max(0, level - 0.26), Math.min(0.95, level + 0.16)],
  );
}

/** A pine's bough as two plain faces, where no material turns it to the eye (`TreeBuilder.lumps`). */
function slat(s: ShapeBuilder, f: Fan, hex: number): void {
  const d = sub(f.tip, f.from);
  const side = unit([-d[2], 0, d[0]]);
  const mid = lerp3(f.from, f.tip, 0.6);
  const edge = (k: number): V3 => [mid[0] + side[0] * f.wide * k, mid[1], mid[2] + side[2] * f.wide * k];
  const up: V3 = [0, 1, 0];
  s.tri(f.from, edge(1), f.tip, hex, up);
  s.tri(f.from, f.tip, edge(-1), hex, up);
}

/** What only one tree has: its hollow, its fungus, its scar, its broken top. */
export function drawMark(t: TreeBuilder, m: Mark, bark: number, far: boolean, rnd: () => number): void {
  const out = unit(m.out);
  const side = unit(cross([0, 1, 0], Math.abs(out[1]) > 0.95 ? [1, 0, 0] : out));
  const up = cross(out, side);
  const at = (a: number, b: number, o: number): V3 => [
    m.at[0] + side[0] * a + up[0] * b + out[0] * o,
    m.at[1] + side[1] * a + up[1] * b + out[1] * o,
    m.at[2] + side[2] * a + up[2] * b + out[2] * o,
  ];
  const k = m.size;
  if (m.kind === 'hollow') {
    // A dark doorway with a rolled lip of bark, narrow at the top.
    const n = far ? 5 : 9;
    t.part(GROWS.wood, 0, (s) => {
      const rim = (i: number, r: number, o: number): V3 => {
        const a = (i / n) * Math.PI * 2;
        return at(Math.sin(a) * k * 0.62 * r * (1 - 0.3 * Math.cos(a)), Math.cos(a) * k * 1.35 * r, o);
      };
      for (let i = 0; i < n; i++) {
        s.triN(at(0, 0, 0.012), rim(i, 1, 0.014), rim(i + 1, 1, 0.014), out, HOLLOW, HOLLOW, HOLLOW, out);
        if (far) continue;
        const lip = mixHex(bark, 0xe8d6bd, 0.3);
        s.triN(rim(i, 1, 0.016), rim(i, 1.24, 0.03), rim(i + 1, 1.24, 0.03), out, lip, lip, lip, out);
        s.triN(rim(i, 1, 0.016), rim(i + 1, 1.24, 0.03), rim(i + 1, 1, 0.016), out, lip, lip, lip, out);
      }
    });
  } else if (m.kind === 'bracket') {
    if (far) return;
    // A shelf of fungus: a half moon, banded cream and ochre on top, white beneath.
    const n = 6;
    t.part(GROWS.wood, 0, (s) => {
      const rim = (i: number, r: number, y: number): V3 => {
        const a = -Math.PI / 2 + (i / n) * Math.PI;
        return at(Math.sin(a) * k * r, y, Math.cos(a) * k * r * 0.85);
      };
      for (let i = 0; i < n; i++) {
        s.triN(
          at(0, k * 0.34, 0),
          rim(i, 0.62, k * 0.22),
          rim(i + 1, 0.62, k * 0.22),
          [0, 1, 0],
          0x9c6a42,
          0xc08a52,
          0xc08a52,
          [0, 1, 0],
        );
        s.quad(rim(i, 0.62, k * 0.22), rim(i, 1, 0), rim(i + 1, 1, 0), rim(i + 1, 0.62, k * 0.22), 0xf0dcb2, [
          out[0],
          0.9,
          out[2],
        ]);
        s.triN(
          at(0, -k * 0.1, 0),
          rim(i, 1, 0),
          rim(i + 1, 1, 0),
          [0, -1, 0],
          0xf6eedb,
          0xf6eedb,
          0xf6eedb,
          [0, -1, 0],
        );
      }
    });
  } else if (m.kind === 'scar') {
    // Where the lightning ran down: the bark thrown off, pale wood under it, burned at the edges.
    const n = far ? 1 : 6;
    t.part(GROWS.wood, 0, (s) => {
      for (let i = 0; i < n; i++) {
        const y = (q: number): number => (q / n) * k;
        const wide = (q: number): number => 0.034 * (1 - 0.55 * (q / n)) * (far ? 1.2 : 0.8 + 0.4 * rnd());
        const sway = (q: number): number => 0.03 * Math.sin((q / n) * 5);
        const depth = (q: number): number => 0.094 * (1 - 0.72 * (y(q) / 1.5));
        const [a, b] = [i, i + 1];
        const p = (q: number, w: number, o: number): V3 => at(sway(q) + w, y(q), depth(q) + o - 0.05);
        const [wa, wb] = [wide(a), wide(b)];
        s.quad(p(a, -wa, 0.012), p(a, wa, 0.012), p(b, wb, 0.012), p(b, -wb, 0.012), SPLIT_WOOD, out);
        if (far) continue;
        for (const q of [-1, 1])
          s.quad(
            p(a, q * wa, 0.013),
            p(a, q * wa * 1.5, 0),
            p(b, q * wb * 1.5, 0),
            p(b, q * wb, 0.013),
            0x4a3a38,
            out,
          );
      }
    });
  } else if (m.kind === 'snapped') {
    // Splinters round a pale break.
    const n = far ? 3 : 6;
    t.part(GROWS.wood, 0, (s) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        const h = k * (1.1 + rnd() * 1.9);
        const p = (w: number): V3 => [
          m.at[0] + Math.cos(w) * k * 0.95,
          m.at[1],
          m.at[2] + Math.sin(w) * k * 0.95,
        ];
        const c = (a + b) / 2;
        const top: V3 = [m.at[0] + Math.cos(c) * k * 0.7, m.at[1] + h, m.at[2] + Math.sin(c) * k * 0.7];
        const n1: V3 = [Math.cos(c), 0.3, Math.sin(c)];
        s.triN(
          p(a),
          p(b),
          top,
          n1,
          mixHex(bark, SPLIT_WOOD, 0.4),
          mixHex(bark, SPLIT_WOOD, 0.4),
          SPLIT_WOOD,
          n1,
        );
        const inn: V3 = [-n1[0], 0.6, -n1[2]];
        s.triN(p(a), p(b), top, inn, SPLIT_WOOD, SPLIT_WOOD, SPLIT_WOOD, inn);
      }
    });
  } else {
    const mesh = far ? OCTA : ico(0);
    t.part(GROWS.wood, 0, (s) => {
      const p = mesh.verts.map((v): V3 => {
        const r = k * lumpRadius(v, Math.floor(k * 900 + m.at[0] * 300), 0.2);
        return [m.at[0] + v[0] * r, m.at[1] + v[1] * r, m.at[2] + v[2] * r];
      });
      for (const [a, b, c] of mesh.faces)
        s.triNv(
          p[a]!,
          p[b]!,
          p[c]!,
          mesh.verts[a]!,
          mesh.verts[b]!,
          mesh.verts[c]!,
          mixHex(bark, 0xcdbb9c, 0.16 + 0.3 * Math.max(0, mesh.verts[a]![1])),
        );
    });
  }
}

/**
 * What of its year a tree is built with (`params.year`, these added up; everything when it is not asked).
 * A leaf that is off and a twig hidden by leaves draw nothing but still cost their vertices, so the far
 * level of a whole wood is built with only what today can show.
 */
export const TREE_YEAR = { leaf: 1, bare: 2, petal: 4, berry: 8 } as const;
export const WHOLE_YEAR = TREE_YEAR.leaf | TREE_YEAR.bare | TREE_YEAR.petal | TREE_YEAR.berry;

/**
 * What a tree keeps at the farthest level (`params.afar`, with `lod` 'low'), where a bough is thinner than
 * a pixel and a lobe a few of them: so many lobes, boughs in winter, bunches of fruit, and one in two of a
 * pine's boughs and a willow's curtains. What is left is drawn that much larger, so the crown stands as
 * full and as tall as it did.
 */
const AFAR = { lobes: 13, boughs: 4, fruit: 5, fan: 1.5, curtain: 1.8, grow: 1.22 } as const;

/** A crown's largest lobes and always its highest, grown to cover for the rest. */
function fewLobes(c: PaintedCrown, most: number): PaintedCrown {
  if (c.lobes.length <= most) return c;
  const area = (l: Lobe): number => (l.r[0] + l.r[2]) * l.r[1];
  const top = Math.max(...c.lobes.map((l) => l.c[1] + l.r[1]));
  const weigh = (l: Lobe): number => (l.c[1] + l.r[1] === top ? Infinity : area(l) * (1 + 0.25 * l.level));
  const kept = [...c.lobes].sort((a, b) => weigh(b) - weigh(a)).slice(0, most);
  const all = c.lobes.reduce((q, l) => q + area(l), 0);
  const k = Math.min(AFAR.grow, Math.sqrt(all / kept.reduce((q, l) => q + area(l), 0)));
  return { ...c, lobes: kept.map((l) => ({ ...l, r: [l.r[0] * k, l.r[1] * k, l.r[2] * k] as V3 })) };
}

/** Draws a form: wood, then leaf. Returns the crown it painted, for whoever hangs more on it. */
export function drawTree(
  t: TreeBuilder,
  form: TreeForm,
  S: Species,
  leaf: number,
  seed: number,
  stage: number,
  far: boolean,
  year: number,
  solid: boolean,
  afar: boolean,
): PaintedCrown | null {
  const rnd = seeded(seed * 13 + 5);
  // The leaves have dice of their own: near and far draw different wood and must paint the same crown.
  const hue = seeded(seed * 13 + 6);
  const pine = form.fans.length > 0;
  t.s.surface(SURFACE.timber);
  let stems = 0;
  // From farthest off the wood is its stems, what stands dead over the crown, and in winter the few boughs
  // that give it its shape.
  const few = (dead: boolean, by: (b: Bough) => number): Bough[] =>
    form.boughs
      .filter((b) => b.rank === 1 && (b.dead ?? false) === dead)
      .sort((a, b) => by(b) - by(a))
      .slice(0, AFAR.boughs);
  const shown = afar
    ? [...few(true, (b) => b.pts.at(-1)![1]), ...(year & TREE_YEAR.bare ? few(false, (b) => b.r[0]!) : [])]
    : [];
  for (const b of form.boughs) {
    if (far && b.rank === 2) continue;
    if (afar && b.rank !== 0 && !shown.includes(b)) continue;
    if (b.dead) {
      const top = mixHex(DEAD_WOOD, 0xffffff, 0.3);
      if (afar) t.ribbon([b.pts[0]!, b.pts.at(-1)!], [b.r[0]!, b.r.at(-1)!], DEAD_WOOD, { top });
      else if (far) t.ribbon(b.pts, b.r, DEAD_WOOD, { top });
      else t.limb(b.pts, b.r, 4, DEAD_WOOD, { top });
      continue;
    }
    if (b.rank === 0) {
      const foot = mixHex(S.bark, 0x3a2d28, 0.16);
      const flare =
        stage >= 2 && !far ? { n: Math.max(3, form.roots), turn: rnd() * 6.28, k: 0.5 } : undefined;
      // The foot opens out over the ground: a first ring close to it.
      const pts = stage >= 2 ? [b.pts[0]!, lerp3(b.pts[0]!, b.pts[1]!, 0.34), ...b.pts.slice(1)] : b.pts;
      const r = stage >= 2 ? [b.r[0]! * (far ? 1.35 : 1), b.r[0]! * 0.94, ...b.r.slice(1)] : b.r;
      const use = afar
        ? [0, pts.length - 1]
        : far && pts.length > 4
          ? [0, 1, pts.length - 2, pts.length - 1]
          : pts.map((_, i) => i);
      const line = use.map((i) => pts[i]!);
      const last = line.length - 1;
      // From afar a stem stops short of the crest: nothing there but a dark spike for the pen to find.
      if (far && b.pts.length > 3) line[last] = lerp3(line[last - 1]!, line[last]!, 0.35);
      const thick = use.map((i) => r[i]!);
      // (A pine's stem stands in its boughs' dark, unless they are gone and it has weathered silver.)
      const bare = form.marks.some((m) => m.kind === 'scar');
      const top = bare
        ? mixHex(S.bark, DEAD_WOOD, 0.85)
        : pine
          ? mixHex(S.bark, 0x1c3a38, 0.8)
          : stems
            ? S.limb
            : mixHex(S.bark, S.limb, 0.5);
      if (far) t.ribbon(line, thick, foot, { top });
      else t.limb(line, thick, stage >= 2 ? 8 : 5, foot, { top, moss: S.moss, ...(flare ? { flare } : {}) });
      if (stage >= 2 && !far && stems === 0)
        for (let i = 0; i < form.roots; i++) {
          const a = (i / form.roots) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
          const run = b.r[0]! * form.spread * (0.86 + rnd() * 0.3);
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const q = b.r[0]!;
          t.limb(
            [
              [b.pts[0]![0] + c * q * 0.7, q * 0.62, b.pts[0]![2] + s * q * 0.7],
              [b.pts[0]![0] + c * q * 1.4, q * 0.26, b.pts[0]![2] + s * q * 1.4],
              [b.pts[0]![0] + c * run, q * 0.05, b.pts[0]![2] + s * run],
            ],
            [q * 0.34, q * 0.24, q * 0.05],
            4,
            foot,
            { moss: S.moss },
          );
        }
      stems++;
      continue;
    }
    // From afar the finer boughs show only in winter too: over the leaves they are scratches.
    const twig = b.rank === 2 || (far && b.r[0]! < 0.04);
    if (twig && (solid || !(year & TREE_YEAR.bare))) continue;
    const grows = twig ? GROWS.twig : GROWS.wood;
    if (far && (twig || afar)) t.ribbon([b.pts[0]!, b.pts[3]!], [b.r[0]! * 1.1, b.r[3]!], S.limb, { grows });
    else if (far) t.ribbon([b.pts[0]!, b.pts[2]!, b.pts[3]!], [b.r[0]! * 1.1, b.r[2]!, b.r[3]!], S.limb);
    else if (twig) t.ribbon(b.pts, b.r, S.limb, { grows });
    else t.limb(b.pts, b.r, b.r[0]! < 0.034 ? 3 : 5, S.limb, { moss: S.moss * 0.4 });
  }
  if (!afar) for (const m of form.marks) drawMark(t, m, S.bark, far, rnd);
  t.s.surface(SURFACE.leaf);
  const light = mixHex(leaf, 0xb9d080, 0.3);
  const crest = Math.max(...form.fans.map((f) => f.tip[1]));
  form.fans.forEach((f, i) => {
    const up = Math.min(1, Math.max(0, f.from[1] / 1.7));
    const hex = vary(leaf, hue, 0.8);
    const level = 0.24 + 0.5 * up + 0.16 * hue();
    const lit = mixHex(hex, light, 0.75 + 0.25 * hue());
    if (solid) t.part(GROWS.leaf, level, (s) => slat(s, f, hex));
    else if (!afar) fan(t, f, hex, lit, level, far);
    else if (i % 2 === 0 || f.tip[1] === crest)
      fan(t, { ...f, wide: f.wide * AFAR.fan }, hex, lit, level, true);
  });
  const own = form.lobes.filter((l) => !l.guest);
  const guests = form.lobes.filter((l) => l.guest);
  let crown: PaintedCrown | null = null;
  if (own.length) {
    const whole = paint(form, own, S, leaf, seed * 7 + 3, hue);
    crown = afar ? fewLobes(whole, AFAR.lobes) : whole;
    if (solid) {
      t.lumps(crown);
      return crown;
    }
    // (The old pine of the hilltops has tables of needles in place of boughs, and keeps them all year too.)
    if (pine || S.cones || year & TREE_YEAR.leaf) t.crown(crown, far);
    if (!pine && year & TREE_YEAR.bare) winterTwigs(t, crown, S, far, rnd);
    fruit(t, afar ? fewLobes(crown, AFAR.fruit) : crown, S, far, year, rnd);
  }
  if (guests.length) {
    const guest = { ...paint(form, guests, S, leaf, seed * 5 + 1, hue), grows: GROWS.guest };
    t.crown(afar ? fewLobes(guest, AFAR.fruit) : guest, far);
  }
  if (year & TREE_YEAR.leaf)
    curtains(t, form.whips, mixHex(leaf, 0xd9e08a, 0.12), GROWS.leaf, far, rnd, afar);
  // A bare willow is still a fountain, a gold one.
  if (S.twig !== undefined && form.whips.length > 8 && year & TREE_YEAR.bare)
    curtains(t, form.whips, mixHex(S.twig, 0xe2b04e, 0.4), GROWS.twig, far, rnd, afar);
  if (S.cones && !far && stage === 3)
    for (let i = 0; i < 6 && form.fans.length; i++) {
      const f = form.fans[Math.floor(rnd() * form.fans.length * 0.7)]!;
      const p = lerp3(f.from, f.tip, 0.72);
      t.part(
        GROWS.wood,
        0,
        (s) => void s.blob(p[0], p[1] - 0.03, p[2], 0.012, 0.024, 0.012, 0x84603f, 0, undefined, 0, 0xa37a50),
      );
    }
  return crown;
}

/** The fine twigs that fill each lobe of a bare crown, over the boughs and branches that lead to it. */
export function winterTwigs(
  t: TreeBuilder,
  c: PaintedCrown,
  o: { twig?: number; sprays?: number },
  far: boolean,
  rnd: () => number,
): void {
  for (const l of c.lobes) {
    const r = (l.r[0] + l.r[1]) / 2;
    // Each spray stands on the end of its bough (its foot is the card's), and a second a little way back
    // along it, so none hangs in the air.
    for (let i = 0; i < (far ? 1 : (o.sprays ?? 2)); i++) {
      const k = (0.92 + rnd() * 0.2) * (i ? 0.86 : 1);
      const back = 0.42 * i;
      const p: V3 = [
        l.c[0] + (c.heart[0] - l.c[0]) * back,
        l.c[1] + r * k * 0.72 - r * 0.2 * i,
        l.c[2] + (c.heart[2] - l.c[2]) * back,
      ];
      t.card({
        p,
        n: crownNormal(p, l, c.heart, c.radii, 0.8),
        hex: vary(o.twig ?? TWIG_HAZE, rnd, 0.8),
        w: r * k,
        h: r * k,
        place: PLACE.twigs,
        grows: GROWS.twig,
        level: l.level,
      });
    }
  }
}

/** Berries under a crown's lobes and blossom on top of them, each shown in its own days. */
export function fruit(
  t: TreeBuilder,
  c: PaintedCrown,
  o: { berries?: number; blossom?: number; bunches?: number; size?: number },
  far: boolean,
  year: number,
  rnd: () => number,
): void {
  const n = far ? 1 : (o.bunches ?? 3);
  const k = (o.size ?? 1) * (far ? 1.72 : 1);
  const bunch = (l: Lobe, a: number, up: number, size: number, hex: number, grows: number): void => {
    const ring = Math.sqrt(Math.max(0, 1 - up * up));
    const p: V3 = [
      l.c[0] + Math.cos(a) * ring * l.r[0] * 1.02,
      l.c[1] + up * l.r[1] * 1.04,
      l.c[2] + Math.sin(a) * ring * l.r[2] * 1.02,
    ];
    t.card({
      p,
      n: crownNormal(p, l, c.heart, c.radii, 0.2),
      hex,
      w: size,
      h: size * 0.8,
      place: PLACE.puff,
      grows,
      level: 0.5 + 0.4 * l.level,
      lobe: { c: p, r: size },
    });
  };
  // From afar the upper lobes carry it for the rest.
  const lobes =
    far && c.lobes.length > 8 ? [...c.lobes].sort((a, b) => b.c[1] - a.c[1]).slice(0, 8) : c.lobes;
  for (const l of lobes) {
    if (o.berries !== undefined && year & TREE_YEAR.berry)
      for (let i = 0; i < n; i++)
        bunch(l, rnd() * 6.28, -0.1 - rnd() * 0.5, (0.05 + rnd() * 0.02) * k, o.berries, GROWS.berry);
    if (o.blossom !== undefined && year & TREE_YEAR.petal)
      for (let i = 0; i < n; i++)
        bunch(l, rnd() * 6.28, 0.35 + rnd() * 0.55, (0.075 + rnd() * 0.03) * k, o.blossom, GROWS.petal);
  }
}

/** A willow's (or a birch's) hanging whips: curtains that turn about their own stems and thin with the leaf. */
export function curtains(
  t: TreeBuilder,
  whips: readonly Whip[],
  hex: number,
  grows: number,
  far: boolean,
  rnd: () => number,
  afar = false,
): void {
  whips.forEach((w, i) => {
    const wide = w.wide * (afar ? AFAR.curtain : far ? 1.3 : 1);
    if (afar && i % 2) return;
    if (far && !afar && whips.length > 12 && i % 3 === 2) return;
    t.card({
      p: [w.p[0], w.p[1] - w.drop * 0.46, w.p[2]],
      n: unit(w.out),
      hex: vary(hex, rnd, 0.9),
      w: wide,
      h: w.drop * 0.56,
      place: PLACE.strand,
      grows,
      level: 0.2 + 0.34 * rnd(),
    });
  });
}

function tree(id: string): Kit {
  const S = SPECIES[id]!;
  return {
    id,
    kind: 'tree',
    build: (opts) => {
      const seed = opts?.seed ?? S.seed;
      const rnd = seeded(seed);
      const leaf = vary(S.leaf, rnd, 0.8);
      const stage = stageOf(opts);
      const form = stage === 3 ? FORMS[id]!(shapeFor(opts), rnd) : youngForm(id, stage, seeded(S.seed));
      const t = new TreeBuilder();
      t.bake = false;
      const year = opts?.params?.['year'];
      drawTree(
        t,
        form,
        S,
        leaf,
        stage === 3 ? seed : S.seed,
        stage,
        opts?.lod === 'low',
        typeof year === 'number' ? year : WHOLE_YEAR,
        opts?.params?.['solid'] === 1,
        opts?.params?.['afar'] === 1,
      );
      return t.build(STAGE_SCALE[stage]! * S.size);
    },
  };
}

/**
 * A tree on boughs of its own, near, for the crown material: a species' bark, leaves and year on a form that
 * is not one of its shapes (the young oak on the green, duetSapling.ts). From `stage` 2 it has a foot with
 * roots to it; no moss yet.
 */
export function treeOf(id: string, form: TreeForm, seed: number, stage: 1 | 2): BufferGeometry {
  const S: Species = { ...SPECIES[id]!, moss: 0 };
  const t = new TreeBuilder();
  t.bake = false;
  drawTree(t, form, S, vary(S.leaf, seeded(seed), 0.8), seed, stage, false, WHOLE_YEAR, false, false);
  return t.build(1);
}

export const birch: Kit = tree('birch');
export const maple: Kit = tree('maple');
export const oak: Kit = tree('oak');
export const pine: Kit = tree('pine');
export const poplar: Kit = tree('poplar');
export const rowan: Kit = tree('rowan');
export const willow: Kit = tree('willow');

/**
 * A hedgerow segment along a field edge, one tile long on local x: a low run of overlapping lobes of
 * leaf, its ends matching its neighbors'. With `params.cards` it is drawn for the crown material and
 * thins with the season (`params.thin`: bare, its stems); without, a plain mass of the same outline.
 */
export const hedgerow: Kit = {
  id: 'hedgerow',
  kind: 'nature',
  build: (opts) => {
    const seed = opts?.seed ?? 19;
    const rnd = seeded(seed);
    const leaf = vary(mixHex(palette.oakLeaf, 0x3f6234, 0.25), rnd, 0.8);
    const low = opts?.lod === 'low';
    const thin = thinOf(opts);
    const parts = Array.from({ length: 3 }, (_, i) => ({
      x: -0.5 + (i + 0.5) / 3 + (rnd() - 0.5) * 0.06,
      h: 0.22 + rnd() * 0.08,
      hex: vary(leaf, rnd, 1.2),
    }));
    const t = new TreeBuilder();
    t.bake = false;
    if (thin <= 0) {
      t.s.surface(SURFACE.timber);
      for (const { x, h } of parts)
        for (let i = 0; i < 4; i++) {
          const a = rnd() * Math.PI * 2;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          t.limb(
            [
              [x + c * 0.04, 0, s * 0.04],
              [x + c * 0.08, h + 0.12, s * 0.08],
            ],
            [0.012, 0.005],
            3,
            palette.bark,
          );
        }
      return t.build(1);
    }
    const k = 0.75 + 0.25 * thin;
    const lobes = parts.map(({ x, h, hex }) => ({
      c: [x, (h * 0.62 + 0.03) * k, 0] as V3,
      r: [0.25, h * 0.62 * k, 0.17 * k] as V3,
      color: hex,
      level: 0.62,
    }));
    if (cardsOf(opts)) {
      t.s.surface(SURFACE.leaf);
      t.crown(
        {
          lobes,
          heart: [0, 0.12, 0],
          radii: [0.6, 0.24, 0.22],
          seed: seed * 3 + 4,
          style: { per: 13, size: 0.5, wrap: 1.4 },
        },
        low,
      );
      return t.build(1);
    }
    t.s.surface(SURFACE.leaf);
    t.part(GROWS.leaf, 0.6, (s) => {
      for (const l of lobes)
        s.blob(
          l.c[0],
          l.c[1],
          l.c[2],
          l.r[0],
          l.r[1],
          l.r[2],
          l.color,
          low ? 0 : 1,
          rnd,
          0.08,
          mixHex(l.color, 0xc8e070, 0.16),
        );
    });
    return t.build(1);
  },
};
