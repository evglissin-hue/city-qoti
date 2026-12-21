// The styles a valley may grow in follow its era: the four Old Age starters keep their order, and
// the Steam styles open only once the era has turned.
import { describe, expect, it } from 'vitest';
import { createWorld, defaultSettings } from '../../src/state/create';
import { stylesOpen } from '../../src/systems/growth/desirability';

describe('stylesOpen', () => {
  it('is exactly brick, plaster, stone, timber on a fresh valley', () => {
    const state = createWorld('styles-open', defaultSettings());
    expect(stylesOpen(state).map((s) => s.id)).toEqual(['brick', 'plaster', 'stone', 'timber']);
  });

  it('adds the two Steam styles after the starters once the era has turned', () => {
    const state = createWorld('styles-open', defaultSettings());
    state.era = { now: 'steam', since: 1 };
    expect(stylesOpen(state).map((s) => s.id)).toEqual([
      'brick',
      'plaster',
      'stone',
      'timber',
      'terrace',
      'crescent',
    ]);
  });
});
