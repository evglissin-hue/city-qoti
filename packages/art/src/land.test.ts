import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { V3 } from './geometry';
import { kitById } from './kits';
import { LAND, LAND_LINE } from './kits/land';

/** Triangles each may take, near and far. */
const BUDGET = {
  anthill: [140, 20],
  'field-stone': [320, 50],
  haycock: [160, 40],
  ledge: [330, 70],
  scree: [540, 110],
  'standing-stone': [100, 26],
  swath: [60, 20],
} as const;
const KITS = Object.keys(BUDGET) as (keyof typeof BUDGET)[];
const build = (id: string, seed: number, lod: 'high' | 'low'): BufferGeometry =>
  kitById.get(id)!.build({ seed, lod });

const point = (g: BufferGeometry, name: string, i: number): V3 => {
  const a = g.getAttribute(name);
  return [a.getX(i), a.getY(i), a.getZ(i)];
};
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the pieces of the open land', () => {
  it('keep their budgets, stand at the ground and hold nothing broken, near and far', () => {
    for (const id of KITS)
      for (let seed = 71; seed < 71 + 13 * 6; seed += 13)
        for (const [k, lod] of (['high', 'low'] as const).entries()) {
          const g = build(id, seed, lod);
          const n = g.getAttribute('position').count;
          expect(n / 3, `${id} ${lod}`).toBeLessThanOrEqual(BUDGET[id][k]!);
          expect(n).toBeGreaterThan(0);
          for (const name of ['position', 'normal', 'color', 'tkind'])
            expect([...g.getAttribute(name).array].every(Number.isFinite), `${id} ${name}`).toBe(true);
          for (let i = 0; i < n; i += 7) expect(Math.hypot(...point(g, 'normal', i))).toBeCloseTo(1, 3);
          const box = g.boundingBox!;
          expect(box.min.y, id).toBeGreaterThanOrEqual(0);
          // Some of it under the ground's line and the most of it over.
          expect(box.min.y, id).toBeLessThan(LAND_LINE);
          expect(box.max.y, id).toBeGreaterThan(LAND_LINE + 0.02);
          g.dispose();
        }
  });

  it('is the same piece every time, and its far level lies within the near one', () => {
    for (const id of KITS) {
      const [a, b, far] = [build(id, 84, 'high'), build(id, 84, 'high'), build(id, 84, 'low')];
      expect([...a.getAttribute('position').array]).toEqual([...b.getAttribute('position').array]);
      const [n, f] = [a.boundingBox!, far.boundingBox!];
      expect(f.max.y, id).toBeLessThan(n.max.y * 1.35 + 0.03);
      expect(f.max.x - f.min.x, id).toBeLessThan((n.max.x - n.min.x) * 1.35 + 0.05);
    }
  });

  it('faces outward: from over it and all round, a face is seen before any back', () => {
    for (const id of ['ledge', 'field-stone', 'standing-stone', 'haycock'] as const)
      for (const seed of [71, 84, 97]) {
        const g = build(id, seed, 'high');
        const n = g.getAttribute('position').count;
        const box = g.boundingBox!;
        for (let k = 0; k < 40; k++) {
          const a = k * 2.4;
          const lift = 0.35 + 0.6 * ((k * 0.618) % 1);
          const dir: V3 = [Math.cos(a) * (1 - lift), lift, Math.sin(a) * (1 - lift)];
          const to: V3 = [
            box.min.x + (box.max.x - box.min.x) * (0.3 + 0.4 * ((k * 0.37) % 1)),
            box.max.y * 0.45,
            box.min.z + (box.max.z - box.min.z) * (0.3 + 0.4 * ((k * 0.73) % 1)),
          ];
          let nearest = -Infinity;
          let faces = true;
          for (let i = 0; i < n; i += 3) {
            const [p, q, r] = [
              point(g, 'position', i),
              point(g, 'position', i + 1),
              point(g, 'position', i + 2),
            ];
            const [u, v] = [minus(q, p), minus(r, p)];
            const h = cross(dir, v);
            const det = dot(u, h);
            if (Math.abs(det) < 1e-9) continue;
            const s = minus(to, p);
            const uu = dot(s, h) / det;
            const w = cross(s, u);
            const vv = dot(dir, w) / det;
            const t = dot(v, w) / det;
            if (uu < 0 || vv < 0 || uu + vv > 1 || t <= nearest) continue;
            nearest = t;
            faces = dot(cross(u, v), dir) > 0;
          }
          if (nearest > -Infinity) expect(faces, `${id} ${seed} from ${k}`).toBe(true);
        }
      }
  });

  it('says what it is made of', () => {
    const stuff = (id: string): number => build(id, 71, 'high').getAttribute('tkind').getX(0);
    expect(stuff('ledge')).toBe(LAND.rock);
    expect(stuff('anthill')).toBe(LAND.turf);
    expect(stuff('haycock')).toBe(LAND.hay);
    expect(stuff('swath')).toBeCloseTo(LAND.swath, 5);
  });
});
