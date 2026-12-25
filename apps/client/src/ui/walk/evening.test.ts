// When there is a walk to go on tonight, as the lantern, the key and the light under the clock ask it.
import { signal } from '@preact/signals';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import { walkDeed, walkTonight } from './evening';

/** A page at an hour of the tenth day, with a card dealt that morning unless told otherwise. */
function at(hour: number, over: Partial<Record<string, unknown>> = {}): Session {
  const mirror = {
    settings: { mode: 'standard' },
    weather: { today: 'clear' },
    raid: null,
    tick: 10 * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR,
    walk: { now: null, last: null, noticed: [] },
    table: { day: 10, lines: [] },
    seats: [],
    ...over,
  };
  return {
    seat: 0,
    mirror: Object.fromEntries(Object.entries(mirror).map(([k, v]) => [k, signal(v)])),
  } as unknown as Session;
}

describe('a walk to go on', () => {
  it('has a way to lay from four and is off from five', () => {
    expect(walkTonight(at(12))).toBe(false);
    expect(walkDeed(at(16))).toBe('lay');
    expect(walkDeed(at(18))).toBe('off');
    expect(walkDeed(at(22))).toBe(null);
  });

  it('waits for the first card: what is noticed is the next morning’s, and there would be none to put it on', () => {
    expect(walkTonight(at(18, { table: { day: -1, lines: [] } }))).toBe(false);
    expect(walkDeed(at(18, { table: { day: -1, lines: [] } }))).toBe(null);
    expect(walkDeed(at(18, { table: null }))).toBe(null);
  });

  it('is not one for a night to stay in', () => {
    expect(walkTonight(at(18, { weather: { today: 'storm' } }))).toBe(false);
  });
});
