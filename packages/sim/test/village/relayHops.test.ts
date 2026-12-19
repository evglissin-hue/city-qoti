// P7 merge, found by the dead-end hunt: a relay of more than one hop. A site whose only storehouse
// holds none of a good, with the good two storehouses away, used to wait for good: each storehouse
// relayed only to one that itself reached the site (oak's Village, autoplay.long.test.ts: four sites at
// the north end waited up to 28 days for timber while the town's store of it climbed from 139 to
// 695, and growth stopped behind them). Now the goods go one storehouse nearer along the fewest
// hops, and on from there.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { insertBuilding } from '../../src/state/place';
import { LOGISTICS_RANGE } from '../../src/systems/logistics/range';
import { doorTile } from '../../src/systems/movement/api';
import { tileDistance } from '../../src/systems/logistics/stores';
import { ticks, toWork } from '../ledger/helpers';
import { villageWith } from './helpers';

const TIMBER = content.goodIndex.get('timber')!;

/** A built storehouse with two porters from the households at hand. */
function storehouse(state: WorldState, x: number, z: number, porters: number[]): Building {
  const s = insertBuilding(state, null, content.buildingById.get('storehouse')!, x, z, 0, 0, { site: false });
  for (const r of state.residents.filter((x) => x.stage === 'adult' && !x.jobId).slice(0, 2)) {
    r.jobId = s.id;
    s.rt!.workers.push(r.id);
    porters.push(r.id);
  }
  return s;
}

describe('P7 merge: relays of more than one hop', () => {
  it(
    'carry timber along a chain of storehouses to a site beyond all but the last',
    { timeout: 120_000 },
    () => {
      const { state, b } = villageWith();
      // Storehouse B on street B holds the town's nearest timber; A, far up lane A, holds the rest.
      const first = findById(state.buildings, b.storehouses[1])!;
      expect(first.rt!.store[TIMBER]).toBeGreaterThan(0);
      const porters = [...first.rt!.workers];
      // South over the open ground: two more storehouses and a cottage's site, each a hop apart.
      const mid = storehouse(state, 84, 86, porters);
      const last = storehouse(state, 84, 106, porters);
      const site = insertBuilding(state, null, content.buildingById.get('cottage')!, 84, 126, 0, 0);
      const near = (a: Building, c: Building) => tileDistance(doorTile(a), doorTile(c)) <= LOGISTICS_RANGE;
      expect([near(first, mid), near(mid, last), near(last, site)]).toEqual([true, true, true]);
      expect([near(first, last), near(mid, site), near(first, site)]).toEqual([false, false, false]);
      // No other timber within the middle or last storehouse's range.
      for (const x of state.buildings) {
        if (x === first || !x.rt) continue;
        if ((x.rt.store[TIMBER] ?? 0) + (x.rt.output[TIMBER] ?? 0) === 0) continue;
        expect(near(x, mid) || near(x, last), x.def).toBe(false);
      }
      toWork(state, porters);
      state.tick = 2 * TICKS_PER_HOUR;
      ticks(state, 16 * TICKS_PER_HOUR);
      expect(state.logistics.flows.some(([f, t]) => f === first.id && t === mid.id)).toBe(true);
      expect(site.rt!.construction!.delivered[TIMBER]).toBeGreaterThan(0);
    },
  );
});
