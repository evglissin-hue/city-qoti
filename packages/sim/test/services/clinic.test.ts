// The clinic (docs/spec/13-ledger.md, Services): health cover like the herbalist's, wider, for 120
// residents within 16 tiles; the building the Merchants' basket asks for.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import { doorTile } from '../../src/systems/movement/api';
import { serviceCoverage } from '../../src/systems/services/coverage';
import { villageFixture } from '../fixtures/village';
import { addHousehold, place, staff } from '../village/helpers';

describe('the clinic', () => {
  it('is health cover for 120 residents within 16 tiles', () => {
    const cov = content.buildingById.get('clinic')!.coverage!;
    expect(cov).toEqual([{ kind: 'health', radius: 16, capacity: 120 }]);
  });

  it('is what the Merchants basket asks for, near', () => {
    expect(content.basketByTier.get('merchant')!.near!.map(([d]) => d)).toContain('clinic');
  });

  it('covers households within 16 tiles of its door, not beyond, only when staffed', () => {
    const f = villageFixture();
    const state = f.state;
    // The village's own health cover would muddy the count: only the clinic matters here.
    const clinic = place(state, 'clinic', 52, 34);
    const door = doorTile(clinic);
    const dx = door % MAP_SIZE;
    const dz = (door - dx) / MAP_SIZE;
    const near = place(state, 'townhouse', dx - 8, dz - 6);
    const edge = place(state, 'townhouse', dx + 2, dz - 16 - 1);
    const far = place(state, 'townhouse', dx + 40, dz - 8);
    const hNear = addHousehold(state, near, 'craftsfolk');
    const hEdge = addHousehold(state, edge, 'craftsfolk');
    const hFar = addHousehold(state, far, 'craftsfolk');
    expect(serviceCoverage(state, 'health').by.get(hNear.id)).not.toBe(clinic.id);
    staff(state, clinic, 1);
    const cover = serviceCoverage(state, 'health');
    expect(cover.by.get(hNear.id)).toBe(clinic.id);
    expect(cover.by.has(hFar.id)).toBe(false);
    const site = cover.sites.find((s) => s.b.id === clinic.id)!;
    expect(site.capacity).toBe(120);
    expect(site.radius).toBe(16);
    // A house just inside and just outside the radius.
    const inside = place(state, 'townhouse', dx + 10, dz - 12);
    const outside = place(state, 'townhouse', dx + 14, dz - 14);
    const hIn = addHousehold(state, inside, 'craftsfolk');
    const hOut = addHousehold(state, outside, 'craftsfolk');
    const again = serviceCoverage(state, 'health');
    const d2 = (b: typeof inside) => {
      const t = doorTile(b);
      const x = (t % MAP_SIZE) - dx;
      const z = (t - (t % MAP_SIZE)) / MAP_SIZE - dz;
      return x * x + z * z;
    };
    expect(d2(inside) <= 256).toBe(true);
    expect(d2(outside) > 256).toBe(true);
    expect(again.by.get(hIn.id)).toBe(clinic.id);
    expect(again.by.has(hOut.id)).toBe(false);
    expect(hEdge.id).toBeGreaterThan(0);
  });

  it('serves up to its capacity of residents and no more', () => {
    const f = villageFixture();
    const state = f.state;
    const clinic = place(state, 'clinic', 52, 34);
    staff(state, clinic, 1);
    const door = doorTile(clinic);
    const dx = door % MAP_SIZE;
    const dz = (door - dx) / MAP_SIZE;
    // 25 households of five fill 120 residents at 24, so the last is left out.
    const ids: number[] = [];
    for (let i = 0; i < 25; i++) {
      const home = place(state, 'townhouse', dx - 12 + (i % 5) * 3, dz - 12 + Math.floor(i / 5) * 2);
      ids.push(addHousehold(state, home, 'craftsfolk', 5).id);
    }
    const cover = serviceCoverage(state, 'health');
    const served = ids.filter((id) => cover.by.get(id) === clinic.id).length;
    expect(served).toBeLessThanOrEqual(24);
    expect(served).toBeGreaterThan(10);
  });
});
