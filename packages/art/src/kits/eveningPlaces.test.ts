// The theater, the inn and the Lighthouse: their budgets at both levels, and the features that
// make each one what it is.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './index';
import type { KitBuildOptions } from './types';

const SEEDS = [1, 2, 3, 4, 5, 6];
const ERAS: Record<string, string>[] = [{}, { era: 'steam' }];

const KITS = [
  { id: 'theater', size: [4, 3] as const },
  { id: 'inn', size: [3, 3] as const },
  { id: 'lighthouse', size: [2, 2] as const },
];

/** Every seed and era of one kit, both levels built. */
function each(
  id: string,
  check: (near: BufferGeometry, far: BufferGeometry, o: KitBuildOptions, name: string) => void,
): void {
  const kit = kitById.get(id)!;
  for (const params of ERAS)
    for (const seed of SEEDS) {
      const o: KitBuildOptions = { seed, params };
      check(kit.build(o), kit.build({ ...o, lod: 'low' }), o, `${id} ${params.era ?? 'old'} ${seed}`);
    }
}

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

function bounds(g: BufferGeometry): { min: number[]; max: number[] } {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return { min: b.min.toArray(), max: b.max.toArray() };
}

const glows = (g: BufferGeometry, value: number): boolean =>
  Array.from(g.getAttribute('glow').array).some((v) => v === value);

describe.each(KITS)('$id', ({ id, size }) => {
  it('keeps both levels inside their budgets, the far one the leaner', () => {
    each(id, (near, far, _, name) => {
      // The inn's gallery in flower, right across its front, and its coach bell take 1,300 more, the benches
      // and the casks before its door another 400. (All of them have a few in the hundred more since their
      // windows stand in frames with a reveal and their doors are boards.)
      expect(tris(near), name).toBeLessThanOrEqual(id === 'inn' ? 6900 : 5300);
      expect(tris(far), name).toBeLessThanOrEqual(600);
      expect(tris(far), name).toBeLessThan(tris(near));
    });
  });

  it('stands on the ground, inside its lot, the far level inside the near', () => {
    each(id, (near, far, _, name) => {
      const n = bounds(near);
      const f = bounds(far);
      expect(Math.abs(n.min[1]!), name).toBeLessThan(0.03);
      expect(n.min[0], name).toBeGreaterThanOrEqual(0.05);
      expect(n.min[2], name).toBeGreaterThanOrEqual(0.05);
      expect(n.max[0], name).toBeLessThanOrEqual(size[0] - 0.05);
      expect(n.max[2], name).toBeLessThanOrEqual(size[1] - 0.05);
      for (let i = 0; i < 3; i++) {
        expect(f.min[i], `${name} axis ${i}`).toBeGreaterThanOrEqual(n.min[i]! - 0.02);
        expect(f.max[i], `${name} axis ${i}`).toBeLessThanOrEqual(n.max[i]! + 0.02);
      }
    });
  });

  it('smokes from the same chimneys and lights the same lamps at both levels', () => {
    each(id, (_near, far, o, name) => {
      const kit = kitById.get(id)!;
      const a = kit.anchors!(o);
      const b = kit.anchors!({ ...o, lod: 'low' });
      expect(b.smoke, name).toEqual(a.smoke);
      expect(b.stacks, name).toEqual(a.stacks);
      expect(a.lights!.length, name).toBeGreaterThan(0);
      expect(glows(far, 1) || glows(far, 2), name).toBe(true);
    });
  });
});

describe('the theater', () => {
  it('has lamps under its canopy at both levels, a sign to letter and a fly tower', () => {
    each('theater', (near, far, o, name) => {
      expect(glows(near, 2), name).toBe(true);
      expect(glows(far, 2), name).toBe(true);
      expect(kitById.get('theater')!.anchors!(o).sign, name).toBeDefined();
      expect(bounds(far).max[1], name).toBeGreaterThanOrEqual(2.6);
      // The tower, and near, the flag on it.
      expect(bounds(far).max[1], name).toBeLessThanOrEqual(3.1);
      expect(bounds(near).max[1], name).toBeLessThanOrEqual(3.6);
    });
  });
});

describe('the inn', () => {
  it('has two chimneys and a painted board out in front', () => {
    each('inn', (_near, _far, o, name) => {
      const a = kitById.get('inn')!.anchors!(o);
      expect(a.smoke!.length, name).toBeGreaterThanOrEqual(2);
      expect(a.sign!.width, name).toBeGreaterThan(0.3);
      expect(a.sign!.center[2], name).toBeGreaterThan(2.6);
    });
  });

  it('has a carriage arch open from the street to the yard', () => {
    each('inn', (near, far, _, name) => {
      for (const g of [near, far]) {
        // No face of the building stands across the passage at head height, front to back.
        const p = g.getAttribute('position');
        const [x, y] = [2.3, 0.4];
        let blocked = 0;
        for (let t = 0; t < p.count; t += 3) {
          const ax = p.getX(t);
          const ay = p.getY(t);
          const bx = p.getX(t + 1);
          const by = p.getY(t + 1);
          const cx = p.getX(t + 2);
          const cy = p.getY(t + 2);
          const z = p.getZ(t);
          if (z < 0.6 || z > 2.5) continue;
          const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          if (Math.abs(d) < 1e-9) continue;
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
          if (u >= 0 && v >= 0 && u + v <= 1) blocked++;
        }
        expect(blocked, name).toBe(0);
      }
    });
  });
});

describe('the Lighthouse', () => {
  it('stands tall with its lamp at the top, listed first', () => {
    each('lighthouse', (near, far, o, name) => {
      expect(bounds(near).max[1], name).toBeGreaterThanOrEqual(3.6);
      expect(bounds(near).max[1], name).toBeLessThanOrEqual(4);
      expect(bounds(far).max[1], name).toBeGreaterThanOrEqual(3.6);
      expect(glows(far, 2), name).toBe(true);
      expect(kitById.get('lighthouse')!.anchors!(o).lights![0]![1], name).toBeGreaterThan(3);
    });
  });
});
