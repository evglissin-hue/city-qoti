import { WALK } from '@qoti/content';
import { START_HOUR, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { eveningHour } from './evening';
import { BY_TRAIT, GREETINGS } from './voices';
import { doorWords } from './WalkDoor';
import { clockWords, endsAt, longWords, shortPlace, tomorrowWords } from './words';

/** The tick of an hour on the first day. */
const at = (hour: number): number => Math.round((hour - START_HOUR) * TICKS_PER_HOUR);
const way = (n: number): number[] => Array.from({ length: n }, (_, i) => 50 * 192 + 40 + i);

describe('the hours', () => {
  it('offer a way to lay from four, a walk from five, and nothing once it is too late to go', () => {
    expect([15.9, 16, 16.9, 17, 20.4, 20.6, 23].map((h) => eveningHour(at(h)))).toEqual([
      'day',
      'lay',
      'lay',
      'go',
      'go',
      'late',
      'late',
    ]);
  });

  it('are said to five minutes, and an evening in quarters of an hour', () => {
    expect(clockWords(at(18.35))).toBe('18:20');
    expect(clockWords(at(9))).toBe('09:00');
    expect(longWords(1)).toBe('a quarter of an hour');
    expect(longWords(34)).toBe('an hour');
    expect(longWords(50)).toBe('an hour and a half');
    expect(longWords(WALK.tiles)).toMatch(/^three hours/);
  });

  it('say when a way would end, from five while it is not five yet', () => {
    expect(endsAt(way(35), at(16.5))).toBe(endsAt(way(35), at(17)));
    expect(endsAt(way(35), at(18))).not.toBe(endsAt(way(35), at(17)));
  });
});

describe('what is said', () => {
  it('of somebody who is out goes by how far they have got', () => {
    const w = { stage: 'out' as const, since: 1000, way: way(41) };
    const said = [900, 1010, 1000 + 20 * WALK.pace, 1000 + 38 * WALK.pace].map((t) => doorWords(w, 'Bo', t));
    expect(new Set(said).size).toBe(4);
    expect(doorWords({ ...w, stage: 'sat' }, 'Bo', 2000)).toBe('Bo is sitting down at the end of the way.');
    for (const s of said) expect(s).toMatch(/^Bo .+\.$/);
  });

  it('leaves the cottage off a long name, and nothing off a short one', () => {
    expect(shortPlace('the Corner Cafe by the Greenwold cottage')).toBe('the Corner Cafe');
    expect(shortPlace('the pond by the mill')).toBe('the pond by the mill');
  });

  it('of tomorrow is one thing with something to do in the morning and another without', () => {
    expect(tomorrowWords(3, false)).toBe('That is tomorrow, then.');
    expect(new Set([tomorrowWords(1, false), tomorrowWords(0, false), tomorrowWords(0, true)]).size).toBe(3);
  });

  it('in the street is short, and nobody shouts', () => {
    const all = [...GREETINGS, ...[...BY_TRAIT.values()].flat()];
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) {
      expect(line.length).toBeLessThanOrEqual(72);
      expect(line).toMatch(/[.?]$/);
      expect(line).not.toMatch(/[!\u2013\u2014\u2018\u2019\u201c\u201d]/);
    }
  });
});
