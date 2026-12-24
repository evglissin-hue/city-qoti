// The clipped trees: every form is there at both levels, inside the budget, whole and closed, with its nap of
// leaves near and none far off, and green whatever the month.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { plantingOf } from './geometry';
import { kitById } from './kits';
import { CLIPPED, CLIPPED_SHAPES } from './kits/clippedBox';
import { GROWS } from './kits/trees';

const build = (shape: number, lod: 'high' | 'low' = 'high'): BufferGeometry =>
  kitById.get('clipped-box')!.build({ seed: 61 + shape * 13, lod, params: { shape } });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const high = (g: BufferGeometry): number => {
  g.computeBoundingBox();
  return g.boundingBox!.max.y;
};

describe('clipped box', () => {
  it('is lean in every form, and an eighth of that far off', () => {
    for (let shape = 0; shape < CLIPPED_SHAPES; shape++) {
      expect(tris(build(shape)), `form ${shape}`).toBeLessThanOrEqual(740);
      expect(tris(build(shape, 'low')), `form ${shape} far`).toBeLessThanOrEqual(104);
      expect(high(build(shape, 'low')), `form ${shape} far`).toBeGreaterThan(high(build(shape)) * 0.82);
    }
  });

  it('is all leaf, no flower, no fruit and nothing bare: it looks the same in January', () => {
    for (let shape = 0; shape < CLIPPED_SHAPES; shape++) {
      const dab = build(shape).getAttribute('dab');
      for (let i = 0; i < dab.count; i++) {
        const what = Math.floor(dab.getX(i));
        expect(what === GROWS.leaf || what === GROWS.wood, `form ${shape}: ${what}`).toBe(true);
      }
    }
  });

  it('stands in the urn and sits in the bed', () => {
    const of = (id: string): (number | undefined)[] =>
      plantingOf(kitById.get(id)!.build({})).woody.map((p) => p.shape);
    expect(of('ornamental-tree')).toEqual([CLIPPED.spiral]);
    expect(of('topiary')).toEqual([CLIPPED.hare]);
  });
});
