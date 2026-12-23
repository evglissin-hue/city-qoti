import { kitById } from '@qoti/art';
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { landAt, type LandPiece } from './land';
import { LAND_ROOM, landKinds } from './landField';
import { Sward } from './sward';
import { hillMap } from './hillFixture';

const N = MAP_SIZE;

describe('what stands on the open land', () => {
  const m = hillMap();
  for (let z = 60; z < 70; z++) for (let x = 164; x < 172; x++) m.occupant[z * N + x] = 4;
  const sward = new Sward(m);
  const none = new Set<number>();
  const on: (LandPiece & { tx: number; tz: number })[] = [];
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) for (const p of landAt(m, sward, x, z, none)) on.push({ ...p, tx: x, tz: z });

  it('is rock on the rocky hill and next to none in the valley', () => {
    const ledges = on.filter((p) => p.kit === 'ledge');
    expect(ledges.length).toBeGreaterThan(40);
    expect(ledges.every((p) => p.x > 110)).toBe(true);
    const low = on.filter((p) => p.x < 110 && p.kit === 'field-stone');
    expect(low.length).toBeGreaterThan(5);
    expect(low.length).toBeLessThan(100);
  });

  it('has scree below its steps, never above', () => {
    const scree = on.filter((p) => p.kit === 'scree');
    expect(scree.length).toBeGreaterThan(8);
    for (const p of scree) {
      const l = on.find((q) => q.kit === 'ledge' && q.tx === p.tx && q.tz === p.tz)!;
      const up = (p.x - l.x) * Math.sin(l.yaw) + (p.z - l.z) * Math.cos(l.yaw);
      expect(up).toBeLessThan(-0.3);
    }
  });

  it('gives way to buildings, water, roads, trees and decor', () => {
    for (const p of on)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const i = (p.tz + dz) * N + p.tx + dx;
          expect(m.occupant[i]! + m.water[i]! + m.road[i]! + m.tree[i]!).toBe(0);
          expect(m.terrain[i]).not.toBe(Terrain.field);
        }
    const p = on.find((q) => q.kit === 'ledge')!;
    expect(landAt(m, sward, p.tx, p.tz, new Set([p.tz * N + p.tx + 1]))).toEqual([]);
  });
});

describe('the pieces in their pools', () => {
  it('fit their rows, near and far', () => {
    for (const k of landKinds)
      for (const lod of ['high', 'low'] as const) {
        const g = kitById.get(k.kit)!.build({ seed: k.seed, lod });
        expect(g.getAttribute('position').count, `${k.id} ${lod}`).toBeLessThanOrEqual(LAND_ROOM[lod]);
        g.dispose();
      }
  });
});
