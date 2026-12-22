// Fuller, more varied trees: three mature shapes per species, cheap far levels.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';

/** Every forest species in the tree table, in species order (the index is species - 1). */
const SPECIES = content.trees
  .slice()
  .sort((a, b) => a.species - b.species)
  .map((t) => t.art.kit);
/** The deciduous ones (they thin to bare branches in winter). */
const DECIDUOUS = content.trees.filter((t) => t.deciduous).map((t) => t.art.kit);
/** The seeds the trees layer builds its three mature variants from (render/layers/trees.ts). */
const seedOf = (species: number, v: number): number => 17 + v * 31 + species * 7;

describe('forest trees (P1)', () => {
  it('come in three distinct mature shapes per species', () => {
    SPECIES.forEach((id, i) => {
      const kit = kitById.get(id)!;
      const shapes = [0, 1, 2].map((v) => {
        const g = kit.build({ stage: 3, seed: seedOf(i + 1, v) });
        const b = g.boundingBox!;
        return { w: b.max.x - b.min.x, h: b.max.y, tris: g.getAttribute('position').count / 3 };
      });
      for (let a = 0; a < 3; a++)
        for (let b = a + 1; b < 3; b++) {
          const d = Math.abs(shapes[a]!.w - shapes[b]!.w) + Math.abs(shapes[a]!.h - shapes[b]!.h);
          expect(d, `${id} shapes ${a} and ${b}`).toBeGreaterThan(0.04);
        }
    });
  });

  it('keep the far level cheap and inside the near silhouette', () => {
    SPECIES.forEach((id, i) => {
      const kit = kitById.get(id)!;
      for (let v = 0; v < 3; v++) {
        const o = { stage: 3, seed: seedOf(i + 1, v) };
        const high = kit.build(o);
        const low = kit.build({ ...o, lod: 'low' });
        const th = high.getAttribute('position').count / 3;
        const tl = low.getAttribute('position').count / 3;
        expect(tl, `${id} ${v} far`).toBeLessThan(200);
        expect(th, `${id} ${v} near`).toBeLessThan(900);
        expect(tl, `${id} ${v}`).toBeLessThan(th / 3);
        expect(low.boundingBox!.max.y, `${id} ${v} height`).toBeLessThanOrEqual(
          high.boundingBox!.max.y + 0.08,
        );
        expect(low.boundingBox!.max.x, `${id} ${v} width`).toBeLessThanOrEqual(
          high.boundingBox!.max.x + 0.15,
        );
      }
    });
  });

  it('give oak clumps their own tints', () => {
    const g = kitById.get('oak')!.build({ stage: 3, seed: seedOf(1, 0) });
    const col = g.getAttribute('color');
    const pos = g.getAttribute('position');
    // Distinct green values among the canopy vertices (above the trunk).
    const seen = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.6) continue;
      seen.add([col.getX(i), col.getY(i), col.getZ(i)].map((c) => Math.round(c * 40)).join(','));
    }
    expect(seen.size).toBeGreaterThan(8);
  });

  it('keep young stages as they were (one shape, growing in place)', () => {
    for (const id of SPECIES) {
      const kit = kitById.get(id)!;
      for (let stage = 0; stage < 3; stage++) {
        const a = kit.build({ stage, seed: 24 });
        const b = kit.build({ stage, seed: 55 });
        expect(Array.from(a.getAttribute('position').array.slice(0, 30))).toEqual(
          Array.from(b.getAttribute('position').array.slice(0, 30)),
        );
      }
    }
  });

  /** A build's leaf cards: center, half width, shading normal and linear luminance. */
  const cardsOf = (g: ReturnType<NonNullable<ReturnType<typeof kitById.get>>['build']>) => {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const col = g.getAttribute('color');
    const card = g.getAttribute('card');
    const out: { p: [number, number, number]; size: number; n: [number, number, number]; lum: number }[] = [];
    for (let i = 0; i + 5 < pos.count; i++) {
      if (Math.abs(card.getZ(i)) < 0.5) continue;
      // Six corners at one point, spread by the material: offsets are plus or minus the half width.
      for (let k = 1; k < 6; k++) {
        expect(pos.getX(i + k)).toBe(pos.getX(i));
        expect(pos.getY(i + k)).toBe(pos.getY(i));
        expect(Math.abs(card.getX(i + k))).toBeCloseTo(Math.abs(card.getX(i)), 6);
        // The corner's place, times the card's sort: 1 a near crown's card, 3 a far crown's.
        expect([1, 3]).toContain(Math.abs(card.getZ(i + k)));
        expect(Math.abs(card.getZ(i + k))).toBe(Math.abs(card.getZ(i)));
      }
      out.push({
        p: [pos.getX(i), pos.getY(i), pos.getZ(i)],
        size: Math.abs(card.getX(i)),
        n: [nor.getX(i), nor.getY(i), nor.getZ(i)],
        lum: 0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i),
      });
      i += 5;
    }
    return out;
  };

  it('P5B: crowns are leaf cards over cores, lit from the crown outward', () => {
    SPECIES.forEach((id, i) => {
      for (let v = 0; v < 3; v++) {
        const g = kitById.get(id)!.build({ stage: 3, seed: seedOf(i + 1, v) });
        const cards = cardsOf(g);
        expect(cards.length, `${id} ${v} cards`).toBeGreaterThan(40);
        const c = [0, 0, 0];
        for (const k of cards) for (let a = 0; a < 3; a++) c[a]! += k.p[a]! / cards.length;
        let out = 0;
        for (const k of cards)
          if ((k.p[0] - c[0]!) * k.n[0] + (k.p[1] - c[1]!) * k.n[1] + (k.p[2] - c[2]!) * k.n[2] > 0) out++;
        expect(out / cards.length, `${id} ${v} outward share`).toBeGreaterThan(0.85);
      }
    });
  });

  it('P5B: a crown reads in values: sunlit cards well over twice as bright as shaded ones', () => {
    for (const id of DECIDUOUS) {
      const i = SPECIES.indexOf(id);
      const lum = cardsOf(kitById.get(id)!.build({ stage: 3, seed: seedOf(i + 1, 1) }))
        .map((k) => k.lum)
        .sort((a, b) => a - b);
      const lo = lum[Math.floor(lum.length * 0.1)]!;
      const hi = lum[Math.floor(lum.length * 0.9)]!;
      expect(hi / lo, id).toBeGreaterThan(2);
    }
  });

  it('P5B: nothing repeats: every card has its own place (its leaf spray comes from it) and size', () => {
    SPECIES.forEach((id, i) => {
      const cards = cardsOf(kitById.get(id)!.build({ stage: 3, seed: seedOf(i + 1, 0) }));
      const places = new Set(cards.map((k) => k.p.map((x) => x.toFixed(4)).join(',')));
      expect(places.size, id).toBe(cards.length);
      const sizes = new Set(cards.map((k) => k.size.toFixed(4)));
      expect(sizes.size, id).toBeGreaterThan(cards.length * 0.6);
    });
  });

  it('P5B: the species keep their own silhouettes', () => {
    const shape = (id: string, species: number) => {
      // Over the three variants: the crown's width over its height, and how much it narrows upward.
      let aspect = 0;
      let taper = 0;
      for (let v = 0; v < 3; v++) {
        const cards = cardsOf(kitById.get(id)!.build({ stage: 3, seed: seedOf(species, v) }));
        const ys = cards.map((k) => k.p[1]);
        const y0 = Math.min(...ys);
        const y1 = Math.max(...ys);
        const reach = (lo: number, hi: number): number =>
          Math.max(
            0.01,
            ...cards.filter((k) => k.p[1] >= lo && k.p[1] <= hi).map((k) => Math.hypot(k.p[0], k.p[2])),
          );
        aspect += (2 * reach(y0, y1)) / (y1 - y0) / 3;
        taper += reach(y0, y0 + (y1 - y0) / 3) / reach(y1 - (y1 - y0) / 3, y1) / 3;
      }
      return { aspect, taper };
    };
    const o = shape('oak', 1);
    const b = shape('birch', 2);
    const p = shape('pine', 3);
    // Oaks are broad heads, birches slender, pines cones (wide below, a point above).
    expect(o.aspect).toBeGreaterThan(b.aspect * 1.4);
    expect(p.taper).toBeGreaterThan(o.taper * 1.3);
    expect(p.taper).toBeGreaterThan(b.taper * 1.3);
  });

  it('P9G: the four newer trees each read as themselves beside the old three', () => {
    // Over the three mature variants: top height, crown width over height, and how low the leaves hang.
    const look = (id: string) => {
      const sp = SPECIES.indexOf(id) + 1;
      let top = 0;
      let aspect = 0;
      let low = 0;
      for (let v = 0; v < 3; v++) {
        const g = kitById.get(id)!.build({ stage: 3, seed: seedOf(sp, v) });
        const cards = cardsOf(g);
        const ys = cards.map((k) => k.p[1]);
        const y0 = Math.min(...ys);
        const y1 = Math.max(...ys);
        const reach = Math.max(...cards.map((k) => Math.hypot(k.p[0], k.p[2])));
        top += g.boundingBox!.max.y / 3;
        aspect += (2 * reach) / (y1 - y0) / 3;
        low += y0 / g.boundingBox!.max.y / 3;
      }
      return { top, aspect, low };
    };
    const oak = look('oak');
    const willow = look('willow');
    const maple = look('maple');
    const poplar = look('poplar');
    const rowan = look('rowan');
    // The willow: wide and low, its leaves hanging well down toward the ground.
    expect(willow.aspect).toBeGreaterThan(oak.aspect);
    expect(willow.low).toBeLessThan(oak.low * 0.75);
    // The poplar: a column, much taller than an oak and far narrower.
    expect(poplar.top).toBeGreaterThan(oak.top * 1.35);
    expect(poplar.aspect).toBeLessThan(oak.aspect * 0.4);
    // The rowan: small. The maple: an oak's height, rounder (no broader than tall).
    expect(rowan.top).toBeLessThan(oak.top * 0.85);
    expect(maple.aspect).toBeLessThan(oak.aspect);
    expect(maple.top).toBeGreaterThan(oak.top * 0.85);
  });

  it('the far level is the same tree: its own clumps in full light, a few sprays, inside the near outline', () => {
    SPECIES.forEach((id, i) => {
      for (let v = 0; v < 3; v++) {
        const o = { stage: 3, seed: seedOf(i + 1, v) };
        const highG = kitById.get(id)!.build(o);
        const lowG = kitById.get(id)!.build({ ...o, lod: 'low' });
        const near = cardsOf(highG);
        const far = cardsOf(lowG);
        const reach = (cs: typeof near): number =>
          Math.max(0, ...cs.map((k) => Math.hypot(k.p[0], k.p[2]) + k.size));
        const top = (cs: typeof near): number => Math.max(0, ...cs.map((k) => k.p[1] + k.size));
        expect(reach(far), `${id} ${v} reach`).toBeLessThanOrEqual(reach(near) + 0.12);
        expect(top(far), `${id} ${v} top`).toBeLessThanOrEqual(top(near) + 0.12);
        // A pine keeps its ragged skirts and needs no sprays; every other crown has some, and few.
        if (id === 'pine') expect(far.length).toBe(0);
        else {
          expect(far.length, `${id} ${v}`).toBeGreaterThan(5);
          expect(far.length, `${id} ${v}`).toBeLessThan(near.length / 3);
        }
        // Full: the leafy surface itself fills most of the near crown's width, with no loose pads.
        const wide = (g: typeof lowG): number => {
          const pos = g.getAttribute('position');
          const surf = g.getAttribute('surface');
          const card = g.getAttribute('card');
          let w = 0;
          for (let k = 0; k < pos.count; k++)
            if (surf.getX(k) === 13 && Math.abs(card.getZ(k)) < 0.5)
              w = Math.max(w, Math.hypot(pos.getX(k), pos.getZ(k)));
          return w;
        };
        expect(wide(lowG), `${id} ${v} body`).toBeGreaterThan(reach(near) * 0.6);
      }
    });
  });

  it('a near crown carries what its cores look like in full light, for when it sheds its leaves', () => {
    for (const id of DECIDUOUS) {
      const g = kitById.get(id)!.build({ stage: 3, seed: seedOf(SPECIES.indexOf(id) + 1, 0) });
      const card = g.getAttribute('card');
      const col = g.getAttribute('color');
      let cores = 0;
      let brighter = 0;
      for (let k = 0; k < card.count; k++) {
        if (card.getZ(k) !== 0.25) continue;
        cores++;
        const lit = 0.2126 * card.getX(k) + 0.7152 * card.getY(k) + 0.0722 * card.getW(k);
        const deep = 0.2126 * col.getX(k) + 0.7152 * col.getY(k) + 0.0722 * col.getZ(k);
        if (lit > deep) brighter++;
      }
      expect(cores, `${id} core vertices`).toBeGreaterThan(200);
      expect(brighter / cores, `${id} brighter`).toBeGreaterThan(0.85);
    }
  });

  it('P5B: the forest floor is litter lying flat and a few sprays standing in it', () => {
    const g = kitById.get('forest-floor')!.build({ seed: 41 });
    const card = g.getAttribute('card');
    const pos = g.getAttribute('position');
    let flat = 0;
    let upright = 0;
    for (let i = 0; i < card.count; i += 6) {
      if (Math.abs(card.getZ(i)) === 2) {
        flat++;
        // On the ground, under a hand's breadth of it.
        expect(pos.getY(i)).toBeLessThan(0.04);
      } else if (Math.abs(card.getZ(i)) === 1) upright++;
    }
    expect(flat).toBeGreaterThanOrEqual(3);
    expect(upright).toBeGreaterThanOrEqual(2);
    expect(pos.count / 3).toBeLessThanOrEqual(16);
  });

  it('P4E: a bare deciduous tree is branches with no crown, and the far level thins too', () => {
    for (const id of DECIDUOUS) {
      const kit = kitById.get(id)!;
      const bare = kit.build({ stage: 3, seed: seedOf(1, 0), params: { thin: 0 } });
      const surf = bare.getAttribute('surface');
      let leaf = 0;
      for (let i = 0; i < surf.count; i++) if (surf.getX(i) === 13) leaf++;
      expect(leaf, `${id} bare leaf vertices`).toBe(0);
      expect(cardsOf(bare).length, `${id} bare cards`).toBe(0);
      const full = kit.build({ stage: 3, seed: seedOf(1, 0) });
      // Twigs fill the volume the crown had: as wide as most of it, and as tall.
      expect(bare.boundingBox!.max.y).toBeGreaterThan(full.boundingBox!.max.y * 0.8);
      const dab = bare.getAttribute('dab');
      let twigs = 0;
      for (let i = 0; i < dab.count; i++) if (dab.getX(i) === 3) twigs++;
      expect(twigs, `${id} twig vertices`).toBeGreaterThan(60);
      const far = kit.build({ stage: 3, seed: seedOf(1, 0), lod: 'low', params: { thin: 0 } });
      expect(far.getAttribute('position').count / 3).toBeLessThan(100);
    }
  });
});
