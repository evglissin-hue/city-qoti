// What somebody has planted in a piece: every planting of a bed, a pot, a box or a drift is its own, the same
// every time it is built, and in the same made part, so it costs no draw.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { plantingOf } from './geometry';
import { HERB_SHAPES, HERBS } from './herbs';
import { kitById } from './kits';
import { PLANTINGS, POT_LOOKS } from './kits/beds';
import { SURFACE } from './surface';

const build = (id: string, params: Record<string, number>, lod?: 'low'): BufferGeometry =>
  kitById.get(id)!.build({ params, ...(lod ? { lod } : {}) });
const made = (g: BufferGeometry): string => Array.from(g.getAttribute('position').array).join(',');
const sown = (g: BufferGeometry): string => JSON.stringify(plantingOf(g));
const surfaces = (g: BufferGeometry): Set<number> => {
  const a = g.getAttribute('surface');
  return new Set(Array.from({ length: a.count }, (_, i) => a.getX(i)));
};

describe('what is planted in a piece', () => {
  for (const [id, n] of Object.entries(PLANTINGS))
    it(`${id}: ${n} plantings, each its own and the same every time`, () => {
      const seen = new Set<string>();
      for (let planting = 0; planting < n; planting++) {
        const g = build(id, { planting });
        expect(sown(g), `${id} ${planting} is stable`).toBe(sown(build(id, { planting })));
        seen.add(sown(g));
        for (const p of plantingOf(g).sown) {
          expect(
            HERBS.some((h) => h.id === p.herb),
            `${id}: ${p.herb}`,
          ).toBe(true);
          expect(p.shape).toBeLessThan(HERB_SHAPES);
          // It grows where its piece is: inside a tile, on it or a little over its edge.
          expect(Math.abs(p.at[0])).toBeLessThan(0.55);
          expect(Math.abs(p.at[2])).toBeLessThan(0.32);
        }
        // Two dozen cards or so to a piece, all year together (an arch and a trellis have a climber besides).
        const { sown: cards, woody } = plantingOf(g);
        expect(cards.length + woody.length, `${id} ${planting}`).toBeGreaterThan(4);
        expect(cards.length, `${id} ${planting}`).toBeLessThan(72);
      }
      expect(seen.size).toBe(n);
    });

  it('a pot is one of three, whoever planted it', () => {
    const pots = new Set<string>();
    for (let variant = 0; variant < POT_LOOKS; variant++) {
      const plain = build('planter', { variant });
      pots.add(made(plain));
      expect(plain.getAttribute('position').count / 3, `pot ${variant}`).toBeLessThan(420);
      const far = build('planter', { variant }, 'low');
      expect(far.getAttribute('position').count).toBeLessThan(plain.getAttribute('position').count);
    }
    expect(pots.size).toBe(POT_LOOKS);
  });

  it('a bed keeps its ring of stones, and what is sown wild has nothing made in it', () => {
    expect(surfaces(build('flower-bed', { planting: 3 })).has(SURFACE.stone)).toBe(true);
    for (const id of ['wildflower-drift', 'wildflower-verge'])
      expect(build(id, { planting: 2 }).getAttribute('position').count).toBe(0);
  });
});
