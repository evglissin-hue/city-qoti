// The hedges people plant: every part of all three at both levels inside its budget, lengths that all meet at
// their ends, and a year on the two that have one.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './kits';
import { HEDGE_LENGTHS, HEDGE_PART, HEDGE_SHAPES } from './kits/hedges';
import { GROWS } from './kits/trees';

const HEDGES = ['hedge-box', 'hedge-rose', 'hedge-thorn'];
const build = (id: string, shape: number, lod: 'high' | 'low' = 'high'): BufferGeometry =>
  kitById.get(id)!.build({ seed: 61 + shape * 13, lod, params: { shape } });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const grows = (g: BufferGeometry): Set<number> =>
  new Set(Array.from(g.getAttribute('dab').array as Float32Array, (v) => Math.floor(v + 0.001)));

describe('the hedges people plant', () => {
  it('keep to their budgets: 420 triangles a tile near, 60 far', () => {
    for (const id of HEDGES)
      for (let shape = 0; shape < HEDGE_SHAPES; shape++) {
        expect(tris(build(id, shape)), `${id} ${shape}`).toBeLessThanOrEqual(320);
        expect(tris(build(id, shape, 'low')), `${id} ${shape} far`).toBeLessThanOrEqual(48);
      }
  });

  it('box ends every length in the same section, near and far, so a run has no step in it', () => {
    /** The points of the clipped body (no cards) at one end of a length. */
    const section = (shape: number, lod: 'high' | 'low', x: number): string[] => {
      const g = build('hedge-box', shape, lod);
      const [p, card] = [g.getAttribute('position'), g.getAttribute('card')];
      const out = new Set<string>();
      for (let i = 0; i < p.count; i++)
        if (card.getZ(i) === 0 && Math.abs(p.getX(i) - x) < 1e-6)
          out.add(`${p.getY(i).toFixed(4)} ${p.getZ(i).toFixed(4)}`);
      return [...out].sort();
    };
    for (const lod of ['high', 'low'] as const) {
      const first = section(0, lod, -0.5);
      expect(first.length).toBeGreaterThan(5);
      for (let shape = 0; shape < HEDGE_LENGTHS; shape++)
        for (const x of [-0.5, 0.5]) expect(section(shape, lod, x)).toEqual(first);
    }
  });

  it('box is green all year; a rose hedge flowers and has hips, hawthorn may and haws, both on stems', () => {
    for (const lod of ['high', 'low'] as const) {
      expect([...grows(build('hedge-box', 1, lod))]).toEqual([GROWS.leaf]);
      for (const id of ['hedge-rose', 'hedge-thorn'])
        for (const what of [GROWS.leaf, GROWS.petal, GROWS.berry, GROWS.twig])
          expect(grows(build(id, 0, lod)), `${id} ${lod}`).toContain(what);
    }
  });

  it('stands a taller pier by a gate than on a corner', () => {
    for (const id of HEDGES) {
      const top = (shape: number): number => {
        const g = build(id, shape);
        g.computeBoundingBox();
        return g.boundingBox!.max.y;
      };
      expect(top(HEDGE_PART.pier)).toBeGreaterThan(top(HEDGE_PART.post) + 0.05);
    }
  });
});
