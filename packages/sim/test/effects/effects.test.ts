// What bends the town's rules (docs/spec/23-two-at-the-table.md, Shared machinery): nothing in force bends
// nothing, and the sum is held whatever is stacked.
import { EFFECTS, PERCENT_EFFECTS } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { bend, placeEffect, townEffect } from '../../src/systems/effects/api';
import { placeIndex } from '../../src/systems/places';
import { hamletFixture } from '../fixtures/hamlet';

describe('town effects', () => {
  it('are nothing in a valley with no custom, no undertaking and no turn taken', () => {
    const { state } = hamletFixture();
    for (const key of PERCENT_EFFECTS) {
      expect(townEffect(state, key), key).toBe(0);
      expect(bend(state, key, 37), key).toBe(37);
    }
    for (const place of placeIndex(state).places) expect(placeEffect(state, place)).toBe(0);
  });

  it('are held to half either way, and points to fifteen', () => {
    expect(EFFECTS.percentMost).toBeLessThanOrEqual(50);
    expect(EFFECTS.pointsMost).toBeLessThanOrEqual(15);
  });
});
