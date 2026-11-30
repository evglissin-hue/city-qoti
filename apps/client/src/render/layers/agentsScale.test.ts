import { describe, expect, it } from 'vitest';
import { FIGURE_HEAD_TOP, FIGURE_SCALE } from './agents';

describe('the folk scale (P4F)', () => {
  it('puts a grown-up head at about 75% of a door (0.62 tiles)', () => {
    const head = FIGURE_HEAD_TOP * FIGURE_SCALE;
    expect(head / 0.62).toBeGreaterThan(0.68);
    expect(head / 0.62).toBeLessThan(0.82);
  });
});
