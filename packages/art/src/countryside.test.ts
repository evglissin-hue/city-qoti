// P6B: the field wall and gate: one tile long, on the ground, and cheap far away.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { fieldGate, fieldWall } from './kits/countryside';

const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

function bounds(g: BufferGeometry): { min: number[]; max: number[] } {
  g.computeBoundingBox();
  return { min: g.boundingBox!.min.toArray(), max: g.boundingBox!.max.toArray() };
}

describe('the field wall and gate', () => {
  it('are one tile long on x, stand on the ground and stay under a resident', () => {
    for (const kit of [fieldWall, fieldGate])
      for (const lod of ['high', 'low'] as const) {
        const b = bounds(kit.build({ seed: 101, lod }));
        expect(b.min[0]!).toBeGreaterThanOrEqual(-0.52);
        expect(b.max[0]!).toBeLessThanOrEqual(0.52);
        expect(b.max[0]! - b.min[0]!).toBeGreaterThan(0.9);
        expect(b.min[1]!).toBeGreaterThanOrEqual(0);
        expect(b.max[1]!).toBeLessThan(0.3);
        expect(Math.max(-b.min[2]!, b.max[2]!)).toBeLessThan(0.08);
      }
  });

  it('keep to a budget: a near wall under 200 triangles, a far one under 12, a far gate under 30', () => {
    expect(tris(fieldWall.build({ seed: 101 }))).toBeLessThan(200);
    expect(tris(fieldWall.build({ seed: 101, lod: 'low' }))).toBeLessThanOrEqual(12);
    expect(tris(fieldGate.build({ seed: 101 }))).toBeLessThan(120);
    expect(tris(fieldGate.build({ seed: 101, lod: 'low' }))).toBeLessThan(30);
  });

  it('build the same wall for the same seed', () => {
    const a = fieldWall.build({ seed: 5 }).getAttribute('position').array;
    const b = fieldWall.build({ seed: 5 }).getAttribute('position').array;
    expect(Array.from(b)).toEqual(Array.from(a));
  });
});
