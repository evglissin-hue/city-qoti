// A Town with districts over a year (the brief's determinism check): a real valley given Town rank,
// the Age of Steam and four districts, one of each policy, one of them being restyled
// (./districtTown). The year hashes the same twice and for a seat that joins halfway from a snapshot;
// the money invariant holds through the restyle's paint; and the policies did something on the way.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { buildingDistrict } from '../../src/systems/districts/api';
import { advanceTo, createTickCtx } from '../../src/turn';
import { districtViews } from '../../src/view/districts';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { districtTown } from './districtTown';

const YEAR_DAYS = 24;
const log = (globalThis as unknown as { console: { log(s: string): void } }).console;

function runDays(state: WorldState, days: number): void {
  const ctx = createTickCtx(state);
  const target = state.tick + days * TICKS_PER_DAY;
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    ctx.events.length = 0;
    if (++guard > 2_000_000) throw new Error('time does not pass');
  }
}

describe('a Town with districts over a year', () => {
  it(
    'hashes the same twice and for a seat joining halfway, and keeps the money invariant',
    { timeout: 900_000 },
    () => {
      const a = districtTown();
      const before = moneySnapshot(a);
      const builtBefore = a.buildings.length;
      runDays(a, YEAR_DAYS / 2);
      const half = serialize(a);
      const halfViews = districtViews(a);
      runDays(a, YEAR_DAYS / 2);
      expectMoneyInvariant(before, a);

      const b = districtTown();
      runDays(b, YEAR_DAYS);
      expect(hashState(b)).toBe(hashState(a));

      const c = deserialize(half);
      c.time.connected = [0, 1];
      // The seat that joins reads the districts, and any restyle job under way, as its partner did.
      expect(districtViews(c)).toEqual(halfViews);
      runDays(c, YEAR_DAYS / 2);
      expect(hashState(c)).toBe(hashState(a));

      // The year did something with them.
      const restyled = a.buildings.filter((x) => x.restyled);
      const market = a.districts.list.find((d) => d.policy === 'market')!;
      expect(restyled.length).toBeGreaterThan(0);
      for (const x of restyled) {
        expect(x.style).toBe('terrace');
        expect(x.era).toBe('steam');
      }
      // Nothing in the old town was restyled, and what grew there since grew in the Old Age.
      const old = a.districts.list.find((d) => d.policy === 'old-town')!;
      for (const x of a.buildings) {
        if (buildingDistrict(a, x)?.id !== old.id) continue;
        expect(x.restyled).toBeUndefined();
        if (x.lot && x.id > builtBefore) expect(x.era).toBeUndefined();
      }
      log.log(
        `district year: ${restyled.length} restyled in ${market.name}, restyle ${JSON.stringify(
          districtViews(a).find((v) => v.id === market.id)?.restyle ?? 'done',
        )}, buildings ${builtBefore} to ${a.buildings.length}`,
      );
    },
  );
});
