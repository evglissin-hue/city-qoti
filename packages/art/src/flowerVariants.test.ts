// P8G: the flower pieces' looks: each variant of the bed and of the wildflower drift is its own
// geometry, built the same every time, and the drift is a loose patch without the bed's stone.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './kits';
import { FLOWER_BED_VARIANTS } from './kits/decor';
import { WILDFLOWER_DRIFT_VARIANTS } from './kits/garden';
import { SURFACE } from './surface';

const build = (id: string, variant: number, lod?: 'low'): BufferGeometry =>
  kitById.get(id)!.build({ params: { variant }, ...(lod ? { lod } : {}) });
const sig = (g: BufferGeometry): string =>
  Array.from(g.getAttribute('position').array).join(',') +
  '|' +
  Array.from(g.getAttribute('color').array).join(',');
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

describe('flower variants (P8G)', () => {
  for (const [id, n] of [
    ['flower-bed', FLOWER_BED_VARIANTS],
    ['wildflower-drift', WILDFLOWER_DRIFT_VARIANTS],
  ] as const) {
    it(`${id}: ${n} looks, each stable and each its own`, () => {
      const seen = new Set<string>();
      for (let v = 0; v < n; v++) {
        expect(sig(build(id, v)), `${id} ${v} is stable`).toBe(sig(build(id, v)));
        seen.add(sig(build(id, v)));
      }
      expect(seen.size).toBe(n);
    });

    it(`${id}: every look has a lean far level`, () => {
      for (let v = 0; v < n; v++) {
        const hi = build(id, v);
        const lo = build(id, v, 'low');
        expect(tris(lo), `${id} ${v}`).toBeGreaterThan(0);
        expect(tris(lo), `${id} ${v}`).toBeLessThan(tris(hi));
      }
    });
  }

  it('the bed keeps its stone edge in every look', () => {
    for (let v = 0; v < FLOWER_BED_VARIANTS; v++) {
      const a = build('flower-bed', v).getAttribute('surface');
      const has = Array.from({ length: a.count }, (_, i) => a.getX(i)).includes(SURFACE.stone);
      expect(has, `bed ${v}`).toBe(true);
    }
  });

  it('the drift has no stone and no soil, and is about 0.45 tile across', () => {
    for (let v = 0; v < WILDFLOWER_DRIFT_VARIANTS; v++) {
      const g = build('wildflower-drift', v);
      const a = g.getAttribute('surface');
      const surfaces = new Set(Array.from({ length: a.count }, (_, i) => a.getX(i)));
      expect(surfaces.has(SURFACE.stone), `drift ${v} stone`).toBe(false);
      expect(surfaces.has(SURFACE.dirt), `drift ${v} soil`).toBe(false);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const across = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      expect(across, `drift ${v} width`).toBeGreaterThan(0.25);
      expect(across, `drift ${v} width`).toBeLessThan(0.5);
      expect(b.max.y, `drift ${v} height`).toBeLessThan(0.25);
    }
  });
});
