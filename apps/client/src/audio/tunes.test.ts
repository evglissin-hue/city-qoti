import { describe, expect, it } from 'vitest';
import { TRACKS } from './tracks.data';
import { LOOP_PLACES, tunesOf, tuneOfTurn, turnOf } from './tunes';

describe("the town's tunes in the shipped library", () => {
  // P7's three a place, P9M's fourth outdoors, P9M2's fifths (and the market's sixth), P9M3's
  // fourths, fifths and sixths for the tavern and the cottage, and the green's and the fields' sixth.
  // The windmill's sixth failed its tonal gate and was dropped, so it keeps five.
  const COUNTS = new Map([
    ['cottage', 6],
    ['fields', 6],
    ['green', 6],
    ['market', 6],
    ['tavern', 6],
    ['windmill', 5],
  ]);

  it('gives every place at least as many Old Age tunes as it has had recorded', () => {
    for (const place of LOOP_PLACES)
      expect(tunesOf(TRACKS, 'old', place).length, place).toBeGreaterThanOrEqual(COUNTS.get(place)!);
    for (const id of [
      'old-loop-tavern-4',
      'old-loop-tavern-5',
      'old-loop-cottage-4',
      'old-loop-cottage-5',
      'old-loop-green-6',
      'old-loop-fields-6',
      'old-loop-tavern-6',
      'old-loop-cottage-6',
    ])
      expect(
        TRACKS.some((t) => t.id === id && t.kind === 'loop'),
        id,
      ).toBe(true);
  });

  it("plays each of a place's tunes once in as many days running", () => {
    for (const place of LOOP_PLACES) {
      const tunes = tunesOf(TRACKS, 'old', place);
      const heard = new Set<string>();
      for (let d = 30; d < 30 + tunes.length; d++)
        heard.add(tuneOfTurn(TRACKS, 'old', place, turnOf(place, d))!.id);
      expect(heard.size, place).toBe(tunes.length);
    }
  });

  it("keeps the indoor places' hours, seasons and roof on their new tunes", () => {
    for (const place of ['tavern', 'cottage'] as const) {
      const [first, ...rest] = tunesOf(TRACKS, 'old', place) as (typeof TRACKS)[number][];
      for (const t of rest) {
        expect(t.hours, t.id).toEqual(first!.hours);
        expect(t.seasons, t.id).toEqual(first!.seasons);
        expect(t.indoor, t.id).toBe(first!.indoor);
      }
    }
  });
});

describe('tunes across the eras', () => {
  it('hands a place to a later era only once it has a tune of that era', () => {
    const tune = (id: string, place: 'market' | 'green', era: string) => ({ id, kind: 'loop', place, era });
    const book = [tune('old-market', 'market', 'old'), tune('old-green', 'green', 'old')];
    expect(tunesOf(book, 'steam', 'market').map((t) => t.id)).toEqual(['old-market']);
    const added = [...book, tune('steam-market', 'market', 'steam')];
    expect(tunesOf(added, 'steam', 'market').map((t) => t.id)).toEqual(['steam-market']);
    expect(tunesOf(added, 'bright', 'market').map((t) => t.id)).toEqual(['steam-market']);
    expect(tunesOf(added, 'old', 'market').map((t) => t.id)).toEqual(['old-market']);
    // The green has none of the Age of Steam's: its players stay.
    expect(tunesOf(added, 'steam', 'green').map((t) => t.id)).toEqual(['old-green']);
  });
});
