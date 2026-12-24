// The Town's services: the clinic, the library and the post office, at both levels and in both
// eras, with the things that tell them apart from a house.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './index';
import type { KitBuildOptions } from './types';

const IDS = ['clinic', 'library', 'post-office'] as const;
const ERAS: KitBuildOptions[] = [{}, { params: { era: 'steam' } }];
const FAR_MAX = 600;
// Near, up to 30 percent more than the plain boxes took: roofs laid in courses, the matron's gable, the
// bell and the planted physic beds on the clinic, the pigeon loft on the post office; and the slats and
// raked legs of the bench outside. (A few in the hundred more since their windows stand in frames with a
// reveal and their doors are boards.)
const NEAR_MAX = 6800;

function each(fn: (id: (typeof IDS)[number], o: KitBuildOptions, label: string) => void): void {
  for (const id of IDS)
    for (const era of ERAS)
      for (let seed = 1; seed <= 6; seed++)
        fn(id, { ...era, seed }, `${id} ${era.params ? 'steam' : 'old'} ${seed}`);
}

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

function highest(g: BufferGeometry): number {
  g.computeBoundingBox();
  return g.boundingBox!.max.y;
}

/** Vertices whose glow is exactly `value`. */
const glowing = (g: BufferGeometry, value: number): number =>
  Array.from(g.getAttribute('glow').array).filter((v) => v === value).length;

describe('town services', () => {
  it('keep both levels inside their triangle budgets', () => {
    each((id, o, label) => {
      const kit = kitById.get(id)!;
      const near = tris(kit.build(o));
      const far = tris(kit.build({ ...o, lod: 'low' }));
      expect(near, label).toBeLessThanOrEqual(NEAR_MAX);
      expect(far, label).toBeLessThanOrEqual(FAR_MAX);
      expect(far, label).toBeLessThan(near);
    });
  });

  it('smoke from the same chimneys at both levels, and stand on the ground inside their lot', () => {
    each((id, o, label) => {
      const kit = kitById.get(id)!;
      const near = kit.anchors!(o);
      const far = kit.anchors!({ ...o, lod: 'low' });
      expect(far.smoke, label).toEqual(near.smoke);
      expect(far.stacks, label).toEqual(near.stacks);
      const [w, d] = kit.footprint!.size;
      for (const lod of ['high', 'low'] as const) {
        const g = kit.build({ ...o, lod });
        g.computeBoundingBox();
        const b = g.boundingBox!;
        expect(b.min.y, label).toBeCloseTo(0, 3);
        expect(b.min.x, label).toBeGreaterThanOrEqual(0);
        expect(b.min.z, label).toBeGreaterThanOrEqual(0);
        expect(b.max.x, label).toBeLessThanOrEqual(w);
        expect(b.max.z, label).toBeLessThanOrEqual(d);
      }
    });
  });

  it('light their lamps and windows from afar', () => {
    each((id, o, label) => {
      const g = kitById.get(id)!.build({ ...o, lod: 'low' });
      expect(glowing(g, 1) + glowing(g, 2), label).toBeGreaterThan(0);
      // The doctor's lamp, and the library's lantern and standards, burn every night.
      if (id !== 'post-office') expect(glowing(g, 2), label).toBeGreaterThan(0);
    });
  });

  it('hang a sign at the post office', () => {
    for (const era of ERAS)
      for (let seed = 1; seed <= 6; seed++)
        expect(kitById.get('post-office')!.anchors!({ ...era, seed }).sign).toBeDefined();
  });

  it('crown the library with its lantern, well over any eaves', () => {
    for (const era of ERAS)
      for (let seed = 1; seed <= 6; seed++) {
        const kit = kitById.get('library')!;
        for (const lod of ['high', 'low'] as const)
          expect(highest(kit.build({ ...era, seed, lod }))).toBeGreaterThan(2.6);
      }
  });
});
