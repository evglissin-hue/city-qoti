// P12E: both seats read the same marks, and a valley never troubled runs none of it
// (docs/build/cycle-p12-one-valley.md; p12-wave-notes.md, Checks that belong to everyone).
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { withoutSystems } from '../../src/systems';
import { decorTile, memorialPlace } from '../../src/systems/marks/api';
import { createTickCtx, runTick } from '../../src/turn';
import { buildView } from '../../src/view';
import { marksView } from '../../src/view/marks';
import { villageFixture } from '../fixtures/village';
import { anniversaryTick, benchBy, markedTown, placeAt } from './helpers';

const PIECES = ['high-water-post', 'gate-plaque', 'wolf-stone'];

function runTicks(s: WorldState, n: number, hashes?: string[]): void {
  const ctx = createTickCtx(s);
  for (let i = 0; i < n; i++) {
    runTick(s, ctx);
    if (hashes && s.tick % TICKS_PER_HOUR === 0) hashes.push(hashState(s));
  }
}

describe('a valley never troubled', () => {
  it(
    'has no marks, no memorial unlocked, and the same hash stream with the marks system off',
    { timeout: 60000 },
    () => {
      const a = villageFixture().state;
      a.settings.threat = 'peaceful';
      const b = deserialize(serialize(a));
      const ha: string[] = [];
      const hb: string[] = [];
      runTicks(a, TICKS_PER_DAY, ha);
      withoutSystems(['marks'], () => runTicks(b, TICKS_PER_DAY, hb));
      expect(ha.length).toBeGreaterThan(20);
      expect(ha).toEqual(hb);
      expect(a.marks).toEqual([]);
      for (const p of PIECES) expect(a.hearth.unlocked).not.toContain(p);
      expect(buildView(a).marks).toEqual({ marks: [] });
    },
  );
});

describe('both seats', () => {
  it(
    'a seat that loads mid-year reads the same marks and day, and hashes alike through the evening',
    { timeout: 60000 },
    () => {
      const { state, mark } = markedTown();
      const memorial = placeAt(state, 'high-water-post', mark.tile, 2, 1);
      const place = benchBy(state, decorTile(findById(state.decor, memorial)!));
      // Mid-year, then the afternoon of the anniversary.
      state.tick = anniversaryTick(mark, 1, 12) - 10 * TICKS_PER_DAY;
      const partner = deserialize(serialize(state));
      expect(marksView(partner)).toEqual(marksView(state));
      expect(memorialPlace(partner, partner.marks[0]!)?.id).toBe(place);
      runTicks(state, 10 * TICKS_PER_DAY + 10 * TICKS_PER_HOUR);
      runTicks(partner, 10 * TICKS_PER_DAY + 10 * TICKS_PER_HOUR);
      expect(marksView(partner)).toEqual(marksView(state));
      expect(hashState(partner)).toBe(hashState(state));
    },
  );
});
