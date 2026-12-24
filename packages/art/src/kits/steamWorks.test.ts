// The Age of Steam's works: both levels stay in budget and agree on where the smoke goes, and each
// building keeps the thing that says what it is (the mill's stack, the cone, the north lights).
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { kitById } from './index';
import type { KitBuildOptions } from './types';

const FAR_MAX = 600;
// 400 more than it was: the mill's long slate roof is laid in courses, and its sacks are tied at the neck.
// (A few in the hundred more since their windows stand in frames with a reveal and their doors are boards.)
const NEAR_MAX = 5500;
const IDS = ['steam-mill', 'glassworks', 'printing-press'] as const;
const ERAS = [{ era: 'steam' }, {}] as const;
const SEEDS = [1, 2, 3, 4, 5, 6];

function* builds(id: string): Generator<[string, KitBuildOptions]> {
  const fp = kitById.get(id)!.footprint!;
  for (const params of ERAS)
    for (const seed of SEEDS)
      yield [
        `${id} ${JSON.stringify(params)} ${seed}`,
        { size: fp.size, entrance: fp.entrance, seed, params },
      ];
}

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const glowing = (g: BufferGeometry): number =>
  Array.from(g.getAttribute('glow').array).filter((v) => v > 0).length;

describe.each(IDS)('the %s', (id) => {
  const kit = kitById.get(id)!;

  it('stays in budget at both levels, on its lot and on the ground', () => {
    for (const [name, o] of builds(id)) {
      const near = kit.build(o);
      const far = kit.build({ ...o, lod: 'low' });
      expect(tris(near), name).toBeLessThanOrEqual(NEAR_MAX);
      expect(tris(far), name).toBeLessThanOrEqual(FAR_MAX);
      expect(tris(far), name).toBeLessThan(tris(near));
      for (const g of [near, far]) {
        g.computeBoundingBox();
        const b = g.boundingBox!;
        expect(b.min.y, name).toBeCloseTo(0, 2);
        expect(Math.min(b.min.x, b.min.z), name).toBeGreaterThanOrEqual(0);
        expect(b.max.x, name).toBeLessThanOrEqual(o.size![0]);
        expect(b.max.z, name).toBeLessThanOrEqual(o.size![1]);
      }
    }
  });

  it('keeps its smoke and stacks at both levels, and a light on far off', () => {
    for (const [name, o] of builds(id)) {
      const near = kit.anchors!(o);
      const far = kit.anchors!({ ...o, lod: 'low' });
      expect(far.smoke, name).toEqual(near.smoke);
      expect(far.stacks, name).toEqual(near.stacks);
      expect(glowing(kit.build({ ...o, lod: 'low' })), name).toBeGreaterThan(0);
    }
  });
});

/** The highest point of a build within `r` of (x, z). */
function topAt(g: BufferGeometry, x: number, z: number, r: number): number {
  const p = g.getAttribute('position');
  let top = 0;
  for (let i = 0; i < p.count; i++)
    if (Math.abs(p.getX(i) - x) <= r && Math.abs(p.getZ(i) - z) <= r) top = Math.max(top, p.getY(i));
  return top;
}

describe('what makes each works itself', () => {
  it('gives the mill one tall stack over everything else, and no hearth smoke', () => {
    for (const [name, o] of builds('steam-mill')) {
      for (const lod of ['high', 'low'] as const) {
        const kit = kitById.get('steam-mill')!;
        const a = kit.anchors!({ ...o, lod });
        const g = kit.build({ ...o, lod });
        expect(a.smoke, name).toEqual([]);
        expect(a.stacks, name).toHaveLength(1);
        const [x, y, z] = a.stacks![0]!;
        expect(y, name).toBeGreaterThanOrEqual(3.4);
        expect(y, name).toBeLessThanOrEqual(3.8);
        expect(topAt(g, x, z, 0.15), name).toBeCloseTo(y, 2);
        g.computeBoundingBox();
        expect(g.boundingBox!.max.y, name).toBeCloseTo(y, 2);
      }
    }
  });

  it('raises the Glassworks cone to an open top at both levels', () => {
    for (const [name, o] of builds('glassworks')) {
      for (const lod of ['high', 'low'] as const) {
        const kit = kitById.get('glassworks')!;
        const a = kit.anchors!({ ...o, lod });
        expect(a.smoke, name).toEqual([]);
        expect(a.stacks, name).toHaveLength(1);
        const [x, y, z] = a.stacks![0]!;
        expect(y, name).toBeGreaterThanOrEqual(2.4);
        expect(y, name).toBeLessThanOrEqual(2.8);
        expect(topAt(kit.build({ ...o, lod }), x, z, 0.3), name).toBeCloseTo(y, 2);
      }
    }
  });

  it('gives the Printing Press a sign, a chimney and glass in its north lights', () => {
    for (const [name, o] of builds('printing-press')) {
      const kit = kitById.get('printing-press')!;
      const a = kit.anchors!(o);
      expect(a.sign, name).toBeDefined();
      expect(a.smoke, name).toHaveLength(1);
      // Glass above the eaves: only the sawtooth roof has any up there.
      const g = kit.build({ ...o, lod: 'low' });
      const p = g.getAttribute('position');
      const glow = g.getAttribute('glow');
      let high = 0;
      for (let i = 0; i < p.count; i++) if (glow.getX(i) > 0 && p.getY(i) > 1.7) high++;
      expect(high, name).toBeGreaterThan(0);
    }
  });
});
