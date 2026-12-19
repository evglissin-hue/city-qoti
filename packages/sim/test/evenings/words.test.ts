// A share of the town and an evening's score, in words a newspaper reader needs no key for.
import { describe, expect, it } from 'vitest';
import { eveningMood, shareWord } from '../../src/view/words';

describe('words for numbers', () => {
  it('reads a share as the nearest plain fraction, with the ends said outright', () => {
    expect([0, 3, 10, 22, 30, 45, 54, 66, 80, 90, 100].map(shareWord)).toEqual([
      'none',
      'hardly any',
      'about a tenth',
      'about a fifth',
      'about a third',
      'about half',
      'about half',
      'about two thirds',
      'about three quarters',
      'nearly all',
      'all',
    ]);
  });

  it("reads an evening's score as how folk came home, never as a number", () => {
    const moods = [20, 40, 55, 70, 90].map((a) => eveningMood(a));
    expect(moods).toEqual([
      'most came home early',
      'it was an ordinary sort of evening',
      'folk came home pleased enough',
      'folk came home in good spirits',
      'half the town came home singing',
    ]);
    for (const m of moods) expect(m).not.toMatch(/\d/);
    expect(eveningMood(90, true)).toBe('came home singing');
  });
});
