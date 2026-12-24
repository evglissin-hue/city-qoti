// The small things a memory leaves: every shape can be made, is worth a few triangles and no more, and
// hangs from where it says it does; and a piece knows where it can hold them.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { HOOK, KEEPSAKE_SHAPES, keepsakeKitId, kitById, perchesOn } from './index';

const make = (id: string) => kitById.get(id)!.build({ seed: 4 });

describe('the keepsakes', () => {
  it('are fourteen shapes, a kit each, small and hung by their top', () => {
    expect(KEEPSAKE_SHAPES.length).toBe(14);
    for (const shape of KEEPSAKE_SHAPES) {
      const g = make(keepsakeKitId(shape));
      const tris = g.getAttribute('position').count / 3;
      expect(tris, shape).toBeGreaterThan(20);
      expect(tris, shape).toBeLessThan(420);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.max.x - b.min.x, shape).toBeLessThan(0.16);
      expect(b.min.y, shape).toBeGreaterThanOrEqual(0);
      expect(b.max.y, shape).toBeLessThan(HOOK + 0.14);
      // Something of it is at the hook, or it would hang from nothing.
      expect(b.max.y, shape).toBeGreaterThan(HOOK - 0.03);
    }
  });

  it('hang three along the back of a bench from its ends in, and stand at its ends after that', () => {
    const bench = content.decorById.get('bench')!.art;
    const list = perchesOn(kitById.get(bench.kit)!.build({ seed: 1 }));
    expect(list.map((p) => p.stake)).toEqual([false, false, false, true, true]);
    expect(list.slice(0, 3).every((p) => p.y > 0.2)).toBe(true);
    expect(Math.abs(list[0]!.x - list[1]!.x)).toBeGreaterThan(0.21);
    // Clear of each other.
    const xs = list.map((p) => p.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(0.08);
  });

  it('hang all five along a rail with the room', () => {
    const wall = content.decorById.get('low-wall')!.art;
    const list = perchesOn(
      kitById.get(wall.kit)!.build({ seed: 1, ...(wall.params && { params: wall.params }) }),
    );
    expect(list.every((p) => !p.stake)).toBe(true);
  });

  it('have a stake each beside a thing with no rail to it', () => {
    for (const id of ['brazier', 'gazebo', 'ring-bench']) {
      const art = content.decorById.get(id)!.art;
      const g = kitById.get(art.kit)!.build({ seed: 1, ...(art.params && { params: art.params }) });
      const list = perchesOn(g);
      expect(
        list.every((p) => p.stake && p.y === 0),
        id,
      ).toBe(true);
    }
  });
});
