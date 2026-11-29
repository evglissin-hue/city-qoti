// P1: fuller, more varied trees: three mature shapes per species, cheap far levels.
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';

const SPECIES = ['oak', 'birch', 'pine'];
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
        expect(tl, `${id} ${v} far`).toBeLessThan(100);
        expect(th, `${id} ${v} near`).toBeLessThan(900);
        expect(tl, `${id} ${v}`).toBeLessThan(th / 4);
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

  it('P4E: crown normals point away from the crown center (spherized)', () => {
    for (const id of ['oak', 'birch']) {
      const g = kitById.get(id)!.build({ stage: 3, seed: seedOf(1, 0) });
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const surf = g.getAttribute('surface');
      // The crown's middle: the mean of its leaf vertices.
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let n = 0;
      for (let i = 0; i < pos.count; i++)
        if (surf.getX(i) === 13) {
          cx += pos.getX(i);
          cy += pos.getY(i);
          cz += pos.getZ(i);
          n++;
        }
      expect(n, id).toBeGreaterThan(100);
      cx /= n;
      cy /= n;
      cz /= n;
      let out = 0;
      for (let i = 0; i < pos.count; i++) {
        if (surf.getX(i) !== 13) continue;
        const d =
          (pos.getX(i) - cx) * nor.getX(i) +
          (pos.getY(i) - cy) * nor.getY(i) +
          (pos.getZ(i) - cz) * nor.getZ(i);
        if (d > 0) out++;
      }
      expect(out / n, `${id} outward share`).toBeGreaterThan(0.93);
    }
  });

  it('P4E: a bare deciduous tree is branches with no crown, and the far level thins too', () => {
    for (const id of ['oak', 'birch']) {
      const kit = kitById.get(id)!;
      const bare = kit.build({ stage: 3, seed: seedOf(1, 0), params: { thin: 0 } });
      const surf = bare.getAttribute('surface');
      let leaf = 0;
      for (let i = 0; i < surf.count; i++) if (surf.getX(i) === 13) leaf++;
      expect(leaf, `${id} bare leaf vertices`).toBe(0);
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
