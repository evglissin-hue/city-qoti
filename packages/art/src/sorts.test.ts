// What a gardener puts in for a color: a flower of the sheet that is that color, as high as its row, and
// something for spring and for the autumn beside it.
import { describe, expect, it } from 'vitest';
import { HERB_SHAPES, HERBS } from './herbs';
import { POSIES } from './kits/blooms';
import { bulbOf, hueOf, lateOf, sortOf, type Sort } from './kits/sorts';

const COLORS = [...new Set(POSIES.flat())];
const rolls = [0, 0.2, 0.45, 0.7, 0.95];

function real(s: Sort): void {
  const herb = HERBS.find((h) => h.id === s.herb);
  expect(herb, s.herb).toBeDefined();
  expect(s.shape).toBeLessThan(HERB_SHAPES);
  expect(s.tall).toBe(herb!.tall);
}

describe('what a color is in a border', () => {
  it('names every color a border is planned in', () => {
    expect(hueOf(0xe4728a)).toBe('pink');
    expect(hueOf(0xfaf1e4)).toBe('white');
    expect(hueOf(0xa58bd0)).toBe('violet');
    expect(hueOf(0x5f86cf)).toBe('blue');
    expect(hueOf(0xf3c542)).toBe('gold');
    expect(hueOf(0xef8a3c)).toBe('orange');
    expect(hueOf(0xdd4b3c)).toBe('red');
    // (And the colors a player may choose for the window boxes.)
    expect(hueOf(0xe2503f)).toBe('red');
    expect(hueOf(0x6c96e2)).toBe('blue');
    expect(hueOf(0xfdfaf2)).toBe('white');
    expect(hueOf(0xf6c4cf)).toBe('pink');
  });

  it('is a flower of the sheet in every row, the back of a border over its front', () => {
    for (const hex of COLORS) {
      for (const roll of rolls) for (const row of [0, 1, 2] as const) real(sortOf(hex, row, roll));
      const tall = (row: 0 | 1 | 2): number => sortOf(hex, row, 0).tall;
      expect(tall(2), hex.toString(16)).toBeGreaterThan(tall(0) * 1.8);
    }
  });

  it('has something before it in spring and after it in the autumn', () => {
    for (const hex of COLORS)
      for (const roll of rolls) {
        real(bulbOf(hex, roll));
        real(lateOf(hex, roll));
      }
  });
});
