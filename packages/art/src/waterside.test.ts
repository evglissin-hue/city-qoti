// The pieces at the water (kits/waterside.ts): their budgets near and far, their far level inside the near
// one's outline, and the solid ones closed.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import * as waterside from './kits/waterside';
import type { Kit } from './kits/types';
import { SURFACE } from './surface';

const KITS = Object.values(waterside).filter((k): k is Kit => 'build' in k);
const SEEDS = [101, 114, 127, 140];
/** Seasons and how much is in leaf, as the client asks for them. */
const TIMES = [
  { season: 0, thin: 1 },
  { season: 1, thin: 1 },
  { season: 2, thin: 0.5 },
  { season: 3, thin: 0 },
];
/** The most triangles a piece may take near and far: a reach of river holds some hundreds of them. */
const MOST = { near: 160, far: 60 };

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
function box(g: BufferGeometry): { min: number[]; max: number[] } {
  g.computeBoundingBox();
  return { min: g.boundingBox!.min.toArray(), max: g.boundingBox!.max.toArray() };
}

/** How often each edge of a geometry is used, by its ends' places (only faces of a surface, if given). */
function edges(g: BufferGeometry, surface: number): Map<string, { n: number; y: number }> {
  const p = g.getAttribute('position');
  const s = g.getAttribute('surface');
  const key = (i: number): string =>
    [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(',');
  const out = new Map<string, { n: number; y: number }>();
  for (let i = 0; i < p.count; i += 3) {
    if (s.getX(i) !== surface) continue;
    for (let k = 0; k < 3; k++) {
      const a = i + k;
      const b = i + ((k + 1) % 3);
      const id = [key(a), key(b)].sort().join(' ');
      const e = out.get(id) ?? { n: 0, y: Math.max(p.getY(a), p.getY(b)) };
      e.n++;
      out.set(id, e);
    }
  }
  return out;
}

describe('the pieces at the water', () => {
  it('are all here', () => {
    expect(KITS.map((k) => k.id).sort()).toEqual([
      'bank-fern',
      'bank-grass',
      'bank-spires',
      'bank-turf',
      'cress-raft',
      'drift-log',
      'edge-flowers',
      'flag-iris',
      'lily-raft',
      'meadowsweet',
      'mooring-piles',
      'reed-stand',
      'reedmace',
      'river-stone',
      'shingle',
      'turf-lip',
      'water-crowfoot',
    ]);
  });

  for (const kit of KITS)
    it(`${kit.id}: keeps its budget in every season, the far level within the near one's outline`, () => {
      const seen: string[] = [];
      for (const seed of SEEDS)
        for (const kind of [0, 1])
          for (const params of TIMES) {
            const near = kit.build({ seed, params: { ...params, kind, flat: kind } });
            const far = kit.build({ seed, lod: 'low', params: { ...params, kind, flat: kind } });
            for (const g of [near, far]) {
              for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
              // Like every kit, on its own lowest point.
              expect(box(g).min[1]!, `${seed} ${params.season}`).toBeGreaterThanOrEqual(-0.001);
            }
            expect(tris(near)).toBeLessThanOrEqual(MOST.near);
            expect(tris(far)).toBeLessThanOrEqual(MOST.far);
            expect(tris(far)).toBeGreaterThan(0);
            const a = box(near);
            const b = box(far);
            const slack = 0.06 + 0.12 * Math.max(...a.max.map((v, i) => v - a.min[i]!));
            for (let i = 0; i < 3; i++) {
              expect(b.min[i]!, `${seed} ${params.season}`).toBeGreaterThan(a.min[i]! - slack);
              expect(b.max[i]!, `${seed} ${params.season}`).toBeLessThan(a.max[i]! + slack);
            }
            if (seed === SEEDS[0] && kind === 0 && params.season === 1)
              seen.push(`${tris(near)} / ${tris(far)}`);
          }
      console.log(`${kit.id}: ${seen.join(' ')} triangles near / far`);
    });

  it('has no hole in a stone but at its foot, which is in the bed', () => {
    for (const lod of ['high', 'low'] as const)
      for (const seed of SEEDS)
        for (const flat of [0, 1])
          for (const [id, e] of edges(
            waterside.riverStone.build({ seed, lod, params: { flat } }),
            SURFACE.stone,
          ))
            if (e.n < 2) expect(e.y, `stone ${seed} ${id}`).toBeCloseTo(0, 3);
  });
});
