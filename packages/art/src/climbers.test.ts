// What climbs: every shape of every kind is there at both levels, lean, rooted at the ground and close to the
// thing it climbs, and flowers in the months it should.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './kits';
import { ARCH, CLIMB, CLIMB_SHAPES, IVY } from './kits/climbers';
import { GROWS } from './kits/trees';

const KINDS = ['climbing-rose', 'creeper', 'wisteria'] as const;
const build = (id: string, shape: number, lod: 'high' | 'low' = 'high', solid = false): BufferGeometry =>
  kitById.get(id)!.build({ seed: 61 + shape * 13, lod, params: { shape, ...(solid ? { solid: 1 } : {}) } });
const what = (g: BufferGeometry): Set<number> => {
  const a = g.getAttribute('dab');
  return new Set(Array.from({ length: a.count }, (_, i) => Math.floor(a.getX(i))));
};

describe('what climbs', () => {
  for (const id of KINDS)
    it(`${id}: every shape is lean, and far off a tenth of that`, () => {
      for (let shape = 0; shape < CLIMB_SHAPES; shape++) {
        const [high, low] = [build(id, shape), build(id, shape, 'low')];
        expect(high.getAttribute('position').count / 3, `${id} ${shape}`).toBeLessThanOrEqual(320);
        expect(low.getAttribute('position').count / 3, `${id} ${shape} far`).toBeLessThanOrEqual(48);
        expect(low.getAttribute('position').count).toBeGreaterThan(0);
        // It is rooted (a trellis has its trough), and its stem is wood in January.
        high.computeBoundingBox();
        const root = shape >= CLIMB.fan && shape < CLIMB.left ? 0.1 : 0.05;
        expect(high.boundingBox!.min.y, `${id} ${shape} is rooted`).toBeLessThan(root);
        expect(what(high).has(GROWS.wood)).toBe(true);
        expect(what(high).has(GROWS.twig)).toBe(true);
      }
    });

  it('only what flowers has flowers, near and far', () => {
    for (const lod of ['high', 'low'] as const) {
      expect(what(build('climbing-rose', CLIMB.arch, lod)).has(GROWS.petal)).toBe(true);
      expect(what(build('wisteria', CLIMB.left, lod)).has(GROWS.petal)).toBe(true);
      expect(what(build('creeper', CLIMB.corner, lod)).has(GROWS.petal)).toBe(false);
    }
  });

  it('keeps to what it climbs: over the hoop of an arch, flat on a wall', () => {
    const arch = build('climbing-rose', CLIMB.arch);
    arch.computeBoundingBox();
    expect(arch.boundingBox!.max.y).toBeGreaterThan(ARCH.spring + ARCH.rise - 0.03);
    expect(arch.boundingBox!.max.y).toBeLessThan(ARCH.spring + ARCH.rise + 0.14);
    for (const shape of [CLIMB.left, CLIMB.right, CLIMB.corner]) {
      const g = build('wisteria', shape);
      g.computeBoundingBox();
      // (The wall is at z 0: nothing grows into the room behind it.)
      expect(g.boundingBox!.min.z, `shape ${shape}`).toBeGreaterThan(-0.06);
      expect(g.boundingBox!.max.z, `shape ${shape}`).toBeLessThan(0.16);
    }
  });

  it('ivy is a patch flat on a wall, wider at its foot, that keeps its leaves', () => {
    for (let shape = 0; shape < IVY.shapes; shape++) {
      const [high, low] = [build('ivy', shape), build('ivy', shape, 'low')];
      expect(high.getAttribute('position').count / 3).toBeLessThanOrEqual(320);
      expect(low.getAttribute('position').count / 3).toBeLessThanOrEqual(48);
      high.computeBoundingBox();
      const { min, max } = high.boundingBox!;
      expect(min.y).toBeLessThan(0.05);
      expect(max.y).toBeGreaterThan(IVY.high - 0.1);
      expect(max.y).toBeLessThan(IVY.high + 0.1);
      expect(max.x - min.x).toBeGreaterThan(IVY.wide * 0.8);
      expect(max.x - min.x).toBeLessThan(IVY.wide * 1.6);
      expect(min.z).toBeGreaterThan(-0.06);
      expect(max.z).toBeLessThan(0.16);
      expect(what(high).has(GROWS.petal)).toBe(false);
    }
  });

  it('is plain lumps for a material that knows no cards', () => {
    const g = build('climbing-rose', CLIMB.fan, 'high', true);
    expect(what(g).size).toBeLessThanOrEqual(1);
    expect(g.getAttribute('position').count).toBeGreaterThan(0);
  });
});
