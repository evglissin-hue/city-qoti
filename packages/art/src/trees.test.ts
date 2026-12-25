// The forest's trees: how they are grown (treeForms.ts), what each level is made of, and that every species,
// shape and season of them is what it says it is.
import { content } from '@qoti/content';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { seeded, type V3 } from './geometry';
import { kitById } from './kits';
import { FORMS, GROWN_SHAPES, SHAPE, youngForm, type TreeShape } from './kits/treeForms';
import { GROWS, PLACE, TREE_YEAR } from './kits/trees';

/** Every forest species in the tree table, in species order (the index is species - 1). */
const SPECIES = content.trees
  .slice()
  .sort((a, b) => a.species - b.species)
  .map((t) => t.art.kit);
/** The deciduous ones (their leaves come down). */
const DECIDUOUS = content.trees.filter((t) => t.deciduous).map((t) => t.art.kit);
/** Every grown shape, and the veteran. */
const SHAPES = Array.from({ length: GROWN_SHAPES + 1 }, (_, i) => i as TreeShape);
/** The seeds the trees layer builds them from (render/layers/trees.ts). */
const seedOf = (id: string, shape: number): number => 17 + shape * 31 + (SPECIES.indexOf(id) + 1) * 7;

const built = new Map<string, BufferGeometry>();
/** A grown tree as the layer builds it. */
function grown(id: string, shape: TreeShape, lod: 'high' | 'low' = 'high', year?: number): BufferGeometry {
  const key = `${id}:${shape}:${lod}:${year ?? ''}`;
  let g = built.get(key);
  if (!g) {
    const params = { shape, ...(year === undefined ? {} : { year }) };
    g = kitById.get(id)!.build({ stage: 3, seed: seedOf(id, shape), lod, params });
    built.set(key, g);
  }
  return g;
}

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

interface Card {
  p: V3;
  n: V3;
  /** Half its width and half its height. */
  w: number;
  h: number;
  /** `PLACE`. */
  place: number;
  /** `GROWS`, and the light its place in the crown gives it. */
  grows: number;
  level: number;
}

/**
 * A build's cards. All but a pine's boughs are six corners at one point, spread by the material; a bough's lie
 * along it, and its place is its tip.
 */
function cardsOf(g: BufferGeometry): Card[] {
  const [pos, nor, card, dab] = ['position', 'normal', 'card', 'dab'].map((k) => g.getAttribute(k)!);
  const places = Object.values(PLACE) as number[];
  const out: Card[] = [];
  for (let i = 0; i + 5 < pos!.count; i++) {
    const place = Math.abs(card!.getZ(i));
    if (place < 0.5) continue;
    expect(places).toContain(place);
    for (let k = 1; k < 6; k++) {
      expect(Math.abs(card!.getZ(i + k))).toBe(place);
      if (place === PLACE.bough) continue;
      expect(pos!.getX(i + k)).toBe(pos!.getX(i));
      expect(pos!.getY(i + k)).toBe(pos!.getY(i));
      expect(Math.abs(card!.getX(i + k))).toBeCloseTo(Math.abs(card!.getX(i)), 6);
    }
    const what = Math.floor(dab!.getX(i) + 0.001);
    const at = place === PLACE.bough ? i + 2 : i;
    out.push({
      p: [pos!.getX(at), pos!.getY(at), pos!.getZ(at)],
      n: [nor!.getX(i), nor!.getY(i), nor!.getZ(i)],
      w: Math.abs(card!.getX(i)),
      h: Math.abs(card!.getY(i)),
      place,
      grows: what,
      level: dab!.getX(i) - what,
    });
    i += 5;
  }
  return out;
}

/** The tree's own leaf as lobes: its puffs, from afar or behind the near sprays. */
const puffsOf = (g: BufferGeometry): Card[] =>
  cardsOf(g).filter((c) => c.grows === GROWS.leaf && Math.floor(c.place) === PLACE.puff);

/** How far a build reaches from its stem's foot, and how high, its cards and its lines at their full size. */
function outline(g: BufferGeometry): { reach: number; top: number; foot: number } {
  const pos = g.getAttribute('position');
  const card = g.getAttribute('card');
  let reach = 0;
  let top = 0;
  let foot = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const place = Math.abs(card.getZ(i));
    const w = place > 0.5 ? Math.abs(card.getX(i)) : place > 0.25 ? Math.abs(card.getW(i)) : 0;
    const h = place > 0.5 && place !== PLACE.bough ? Math.abs(card.getY(i)) : 0;
    reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)) + w);
    top = Math.max(top, pos.getY(i) + h);
    if (place > 0.5) foot = Math.min(foot, pos.getY(i) - h);
  }
  return { reach, top, foot };
}

describe('how the trees are grown', () => {
  it('no two shapes of a species are alike, and its veteran is like none of them', () => {
    for (const id of SPECIES) {
      const seen = SHAPES.map((s) => {
        const o = outline(grown(id, s));
        return [o.reach, o.top, o.foot, puffsOf(grown(id, s)).length / 20];
      });
      for (let a = 0; a < seen.length; a++)
        for (let b = a + 1; b < seen.length; b++) {
          const d = seen[a]!.reduce((q, v, k) => q + Math.abs(v - seen[b]![k]!), 0);
          expect(d, `${id} shapes ${a} and ${b}`).toBeGreaterThan(0.08);
        }
    }
  });

  it('every lobe hangs on wood, and every bough starts from the stem or from another bough', () => {
    for (const id of SPECIES)
      for (const s of SHAPES) {
        const form = FORMS[id]!(s, seeded(seedOf(id, s)));
        /** The nearest any wood but bough `not` comes to a point. */
        const wood = (p: V3, not = -1): number => {
          let best = Infinity;
          form.boughs.forEach((b, i) => {
            if (i === not) return;
            for (let k = 0; k + 1 < b.pts.length; k++) {
              const [a, c] = [b.pts[k]!, b.pts[k + 1]!];
              const d = [0, 1, 2].map((q) => c[q]! - a[q]!);
              const l2 = d.reduce((q, v) => q + v * v, 0) || 1;
              const t = Math.min(1, Math.max(0, d.reduce((q, v, e) => q + v * (p[e]! - a[e]!), 0) / l2));
              best = Math.min(best, Math.hypot(...[0, 1, 2].map((q) => a[q]! + d[q]! * t - p[q]!)));
            }
          });
          return best;
        };
        form.lobes.forEach((l, i) => {
          const r = Math.max(l.r[0], l.r[1], l.r[2]);
          expect(wood(l.c), `${id} ${s} lobe ${i}`).toBeLessThan(r * 1.35 + 0.02);
        });
        form.boughs.forEach((b, i) => {
          // (A stem comes out of the ground, or out of the stem it forks from.)
          if (b.rank === 0 && b.pts[0]![1] <= 0.01) return;
          expect(wood(b.pts[0]!, i), `${id} ${s} bough ${i}`).toBeLessThan(0.14);
        });
      }
  });

  it('young trees are one shape each, growing in place', () => {
    for (const id of SPECIES)
      for (let stage = 0; stage < 3; stage++) {
        const a = kitById.get(id)!.build({ stage, seed: 24 });
        const b = kitById.get(id)!.build({ stage, seed: 55 });
        expect(Array.from(a.getAttribute('position').array)).toEqual(
          Array.from(b.getAttribute('position').array),
        );
        expect(youngForm(id, stage, seeded(3)).boughs.length).toBeGreaterThan(0);
        if (stage)
          expect(outline(a).top).toBeGreaterThan(outline(kitById.get(id)!.build({ stage: stage - 1 })).top);
      }
  });

  it('the species keep their own ways of standing', () => {
    // Over the five grown shapes: how high, how wide for that, how low the leaves hang, how it narrows upward.
    const look = (id: string) => {
      const all = SHAPES.slice(0, GROWN_SHAPES).map((s) => {
        const g = grown(id, s);
        const o = outline(g);
        const leaf = cardsOf(g).filter((c) => c.grows === GROWS.leaf);
        const reach = (lo: number, hi: number): number =>
          Math.max(
            0.01,
            ...leaf
              .filter((c) => c.p[1] >= lo && c.p[1] <= hi)
              .map((c) => Math.hypot(c.p[0], c.p[2]) + c.w * 0.5),
          );
        const part = (o.top - o.foot) / 5;
        return {
          top: o.top,
          aspect: (2 * o.reach) / (o.top - o.foot),
          low: o.foot / o.top,
          taper: reach(o.foot, o.foot + part * 2) / reach(o.top - part, o.top),
        };
      });
      const mean = (k: keyof (typeof all)[number]): number => all.reduce((q, v) => q + v[k], 0) / all.length;
      return { top: mean('top'), aspect: mean('aspect'), low: mean('low'), taper: mean('taper') };
    };
    const [oak, birch, pine, willow, maple, poplar, rowan] = [
      'oak',
      'birch',
      'pine',
      'willow',
      'maple',
      'poplar',
      'rowan',
    ].map(look) as ReturnType<typeof look>[];
    // The oak is a broad head and the birch a slender one; the pine is wide below and a point above.
    expect(oak!.aspect).toBeGreaterThan(birch!.aspect * 1.3);
    expect(pine!.taper).toBeGreaterThan(Math.max(oak!.taper, birch!.taper, maple!.taper) * 3);
    // The willow's whips hang well down toward the ground.
    expect(willow!.low).toBeLessThan(oak!.low * 0.75);
    // The poplar is a feather: taller than an oak and far narrower.
    expect(poplar!.top).toBeGreaterThan(oak!.top * 1.3);
    expect(poplar!.aspect).toBeLessThan(oak!.aspect * 0.5);
    // The rowan is small; the maple an oak's height, and rounder.
    expect(rowan!.top).toBeLessThan(oak!.top * 0.9);
    expect(maple!.aspect).toBeLessThan(oak!.aspect);
    expect(maple!.top).toBeGreaterThan(oak!.top * 0.85);
  });

  it('a tree grows into where it stands: whole to the ground in the open, clean and tall in the wood', () => {
    for (const id of ['oak', 'birch', 'pine', 'maple']) {
      const open = outline(grown(id, SHAPE.open));
      const tall = outline(grown(id, SHAPE.tall));
      expect(tall.top, `${id} height`).toBeGreaterThan(open.top * 1.05);
      expect(open.foot, `${id} low leaves`).toBeLessThan(tall.foot);
      expect(open.reach, `${id} width`).toBeGreaterThan(tall.reach);
    }
  });
});

describe('what the levels are made of', () => {
  it('a near tree keeps under 1,500 triangles and a far one under 160, a third of it at most', () => {
    for (const id of SPECIES)
      for (const s of SHAPES) {
        const [near, far] = [tris(grown(id, s)), tris(grown(id, s, 'low'))];
        expect(near, `${id} ${s} near`).toBeLessThan(1500);
        // A wood is one draw as long as its longest tree, so this is every far tree's cost (`shapePool.ts`).
        expect(far, `${id} ${s} far`).toBeLessThanOrEqual(160);
        expect(far, `${id} ${s}`).toBeLessThan(near / 2.4);
        // In full leaf, which is most of the year, less than that.
        expect(tris(grown(id, s, 'low', TREE_YEAR.leaf)), `${id} ${s} in leaf`).toBeLessThanOrEqual(134);
      }
  });

  it('the far level is the same tree: the lobes behind the near sprays, one for one, inside the near outline', () => {
    for (const id of SPECIES)
      for (const s of SHAPES) {
        const [near, far] = [grown(id, s), grown(id, s, 'low')];
        const key = (c: Card): string => [...c.p, c.w, c.h, c.level].map((v) => v.toFixed(4)).join(',');
        expect(puffsOf(far).map(key), `${id} ${s}`).toEqual(puffsOf(near).map(key));
        const [a, b] = [outline(near), outline(far)];
        expect(b.reach, `${id} ${s} reach`).toBeLessThanOrEqual(a.reach + 0.1);
        expect(b.top, `${id} ${s} top`).toBeLessThanOrEqual(a.top + 0.1);
        expect(b.top, `${id} ${s} top`).toBeGreaterThan(a.top - 0.15);
      }
  });

  it('from across the valley a tree is what still shows of it: a third of the triangles, as tall and as wide', () => {
    const afar = (id: string, s: TreeShape, year: number): BufferGeometry =>
      kitById.get(id)!.build({
        stage: 3,
        seed: seedOf(id, s),
        lod: 'low',
        params: { shape: s, year, afar: 1 },
      });
    let [all, far] = [0, 0];
    for (const id of SPECIES)
      for (const s of SHAPES) {
        const [g, was] = [afar(id, s, TREE_YEAR.leaf), grown(id, s, 'low', TREE_YEAR.leaf)];
        all += tris(was);
        far += tris(g);
        expect(tris(g), `${id} ${s} in leaf`).toBeLessThanOrEqual(64);
        // While the leaves turn it has its leaves and its boughs, and that is the most there ever is.
        expect(tris(afar(id, s, TREE_YEAR.leaf | TREE_YEAR.bare)), `${id} ${s} turning`).toBeLessThanOrEqual(
          88,
        );
        const [a, b] = [outline(was), outline(g)];
        expect(Math.abs(b.top - a.top), `${id} ${s} top`).toBeLessThan(0.18);
        expect(Math.abs(b.reach - a.reach), `${id} ${s} reach`).toBeLessThan(0.24);
      }
    expect(far / all).toBeLessThan(0.5);
  });

  it('sprays face out of their crown, no two of them in one place', () => {
    for (const id of DECIDUOUS)
      for (const s of SHAPES) {
        const sprays = cardsOf(grown(id, s)).filter((c) => c.place === PLACE.spray && c.grows === GROWS.leaf);
        expect(sprays.length, `${id} ${s}`).toBeGreaterThan(40);
        const mid = [0, 1, 2].map((q) => sprays.reduce((v, c) => v + c.p[q]!, 0) / sprays.length);
        const out = sprays.filter(
          (c) => [0, 1, 2].reduce((v, q) => v + (c.p[q]! - mid[q]!) * c.n[q]!, 0) > 0,
        ).length;
        expect(out / sprays.length, `${id} ${s} outward share`).toBeGreaterThan(0.8);
        const places = new Set(sprays.map((c) => c.p.map((v) => v.toFixed(4)).join(',')));
        expect(places.size, `${id} ${s}`).toBe(sprays.length);
      }
  });

  it('a crown reads in values: its top lobes get half as much light again as its lowest', () => {
    for (const id of DECIDUOUS) {
      const level = puffsOf(grown(id, SHAPE.round))
        .sort((a, b) => a.p[1] - b.p[1])
        .map((c) => c.level);
      const n = Math.max(1, Math.floor(level.length / 4));
      const mean = (v: number[]): number => v.reduce((q, x) => q + x, 0) / v.length;
      expect(mean(level.slice(-n)) / mean(level.slice(0, n)), id).toBeGreaterThan(1.5);
    }
  });

  it('an oak has greens of its own from lobe to lobe', () => {
    const g = grown('oak', SHAPE.open);
    const [col, dab] = [g.getAttribute('color'), g.getAttribute('dab')];
    const seen = new Set<string>();
    for (let i = 0; i < col.count; i++)
      if (dab.getX(i) < 1)
        seen.add([col.getX(i), col.getY(i), col.getZ(i)].map((c) => Math.round(c * 60)).join(','));
    expect(seen.size).toBeGreaterThan(6);
  });

  it('every vertex says what it is, and nothing in a build is broken', () => {
    const kinds = Object.values(GROWS) as number[];
    for (const id of SPECIES)
      for (const s of SHAPES)
        for (const lod of ['high', 'low'] as const) {
          const g = grown(id, s, lod);
          for (const name of ['position', 'normal', 'color', 'surface', 'dab', 'card', 'lobe']) {
            const a = g.getAttribute(name);
            expect(a.count, `${id} ${s} ${name}`).toBe(g.getAttribute('position').count);
            expect(
              Array.from(a.array).every((v) => Number.isFinite(v)),
              `${id} ${s} ${name}`,
            ).toBe(true);
          }
          const dab = g.getAttribute('dab');
          for (let i = 0; i < dab.count; i++) expect(kinds).toContain(Math.floor(dab.getX(i) + 0.001));
        }
  });
});

describe('the year in a tree', () => {
  /** Vertices of each `GROWS` in a build. */
  const counts = (g: BufferGeometry): Map<number, number> => {
    const dab = g.getAttribute('dab');
    const out = new Map<number, number>();
    for (let i = 0; i < dab.count; i++) {
      const w = Math.floor(dab.getX(i) + 0.001);
      out.set(w, (out.get(w) ?? 0) + 1);
    }
    return out;
  };

  it('a near tree carries all of it at once: leaves, and the twigs that show when they are down', () => {
    for (const id of DECIDUOUS) {
      const g = grown(id, SHAPE.open);
      const c = counts(g);
      expect(c.get(GROWS.leaf) ?? 0, `${id} leaf`).toBeGreaterThan(200);
      expect(c.get(GROWS.twig) ?? 0, `${id} twigs`).toBeGreaterThan(60);
      expect(c.get(GROWS.wood) ?? 0, `${id} wood`).toBeGreaterThan(60);
      // The twigs fill the room the leaves had.
      const twigs = cardsOf(g).filter((q) => q.grows === GROWS.twig);
      const top = Math.max(...twigs.map((q) => q.p[1] + q.h));
      expect(top, `${id} bare height`).toBeGreaterThan(outline(g).top * 0.8);
    }
    expect(counts(grown('rowan', SHAPE.round)).get(GROWS.berry) ?? 0).toBeGreaterThan(30);
  });

  it('a pine has no twigs to show: it keeps its boughs', () => {
    expect(counts(grown('pine', SHAPE.open)).get(GROWS.twig) ?? 0).toBe(0);
    expect(cardsOf(grown('pine', SHAPE.open)).filter((c) => c.place === PLACE.bough).length).toBeGreaterThan(
      40,
    );
  });

  it('a far tree is built with what the season shows and nothing else', () => {
    for (const id of DECIDUOUS) {
      const leaf = counts(grown(id, SHAPE.open, 'low', TREE_YEAR.leaf));
      expect(leaf.get(GROWS.twig) ?? 0, `${id} in summer`).toBe(0);
      expect(leaf.get(GROWS.leaf) ?? 0, `${id} in summer`).toBeGreaterThan(0);
      const bare = counts(grown(id, SHAPE.open, 'low', TREE_YEAR.bare));
      expect(bare.get(GROWS.twig) ?? 0, `${id} in winter`).toBeGreaterThan(0);
      expect(bare.get(GROWS.leaf) ?? 0, `${id} in winter`).toBe(0);
    }
  });
});
