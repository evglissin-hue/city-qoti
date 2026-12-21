// A year in a Town with all seven of its pages laid out hashes the same twice, and the pages are
// found and stay found through it (the detectors run every hour on a live town).
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, SEASONS_PER_YEAR, TICKS_PER_DAY } from '../../src/constants';
import { hashState } from '../../src/state/hash';
import { advanceTo, createTickCtx } from '../../src/turn';
import { townFixture } from './townScenes';

const YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR * TICKS_PER_DAY;

function year() {
  const w = townFixture();
  advanceTo(w, w.lastTurn + YEAR, createTickCtx(w));
  return w;
}

describe('a Town year with its pages', () => {
  it('hashes the same twice, and finds the Town pages', { timeout: 600_000 }, () => {
    const a = year();
    const b = year();
    expect(hashState(b)).toBe(hashState(a));
    const found = a.hearth.discovered.map((d) => d.pattern);
    for (const id of [
      'allotments',
      'arcade-street',
      'bandstand-on-green',
      'festival-ground',
      'old-tree-sanctuary',
      'quiet-lane',
      'riverside-steps',
    ]) {
      expect(found, id).toContain(id);
      expect(
        a.hearth.sites.some((x) => x.pattern === id),
        `${id} stands at the year's end`,
      ).toBe(true);
    }
  });
});
