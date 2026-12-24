// The pieces a Town page unlocks are drawn with kits of their own: each builds at both levels, the
// same every time, stands on the ground inside its tile and keeps to a small budget.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { artKitId, kitById } from './kits';
import { ROWING_BOAT_DRAFT } from './kits/boats';

/** Each piece and the height it should read as. */
const PIECES: Readonly<Record<string, readonly [min: number, max: number]>> = {
  'cold-frame': [0.18, 0.27],
  'deck-chairs': [0.26, 0.32],
  'festival-pole': [1.18, 1.32],
  'garden-gate': [0.5, 0.62],
  'hanging-basket': [0.55, 0.66],
  'owl-box': [0.75, 0.86],
  'rowing-boat': [0.14, 0.2],
};

/** What a piece may take near: a bench's worth, but for the two with the most joinery in them. */
const NEAR: Readonly<Record<string, number>> = { 'garden-gate': 1000, 'rowing-boat': 900 };

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
function boundsOf(g: BufferGeometry): { min: number[]; max: number[] } {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
}

describe('the Town pieces', () => {
  it('every decor def names a registered kit', () => {
    for (const d of content.decor) {
      expect(kitById.has(d.art.kit), `${d.id} art.kit ${d.art.kit}`).toBe(true);
      expect(kitById.has(artKitId(d.art)), d.id).toBe(true);
    }
  });

  for (const [id, [lo, hi]] of Object.entries(PIECES)) {
    it(`${id}: a kit of its own, lean far off and inside its tile`, () => {
      const def = content.decorById.get(id)!;
      expect(artKitId(def.art)).toBe(id);
      const kit = kitById.get(id)!;
      expect(kit.kind).toBe('decor');
      for (let seed = 1; seed <= 5; seed++) {
        const near = kit.build({ seed });
        const far = kit.build({ seed, lod: 'low' });
        expect(tris(near), 'near').toBeLessThanOrEqual(NEAR[id] ?? 700);
        expect(tris(far), 'far').toBeGreaterThan(0);
        expect(tris(far), 'far').toBeLessThanOrEqual(tris(near) * 0.45);
        const a = boundsOf(near);
        const b = boundsOf(far);
        expect(a.min[1]).toBeGreaterThanOrEqual(-0.001);
        expect(a.min[1]).toBeLessThanOrEqual(0.02);
        expect(a.max[1]).toBeGreaterThanOrEqual(lo);
        expect(a.max[1]).toBeLessThanOrEqual(hi);
        for (const k of [0, 2]) {
          expect(a.min[k]).toBeGreaterThanOrEqual(-0.5);
          expect(a.max[k]).toBeLessThanOrEqual(0.5);
        }
        for (let k = 0; k < 3; k++) {
          expect(Math.abs(a.min[k]! - b.min[k]!), `${id} min ${k}`).toBeLessThanOrEqual(0.07);
          expect(Math.abs(a.max[k]! - b.max[k]!), `${id} max ${k}`).toBeLessThanOrEqual(0.07);
        }
        expect(Array.from(kit.build({ seed }).getAttribute('position').array)).toEqual(
          Array.from(near.getAttribute('position').array),
        );
      }
    });
  }

  it('the rowing boat floats with its keel at the ground and its gunwale well above the water', () => {
    const g = kitById.get('rowing-boat')!.build({ seed: 2 });
    const { min, max } = boundsOf(g);
    expect(min[1]).toBeCloseTo(0, 3);
    expect(ROWING_BOAT_DRAFT).toBeGreaterThan(0);
    expect(ROWING_BOAT_DRAFT).toBeLessThan(max[1]! / 2);
    expect(max[0]! - min[0]!).toBeGreaterThan(0.55);
  });
});
