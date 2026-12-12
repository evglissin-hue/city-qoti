import { describe, expect, it } from 'vitest';
import { dogGaitFor, type DogGait } from './dogMotion';
import { dogArt } from './kits/dogs';
import { quadHeight } from './quadGait';

const CAP: Record<DogGait, number> = { walk: 1.9, trot: 2.6, gallop: 2.9 };

describe('dogGaitFor (P11G)', () => {
  const legs = dogArt(0, 'far').quad.legs;
  const h = quadHeight(legs);

  it('walks slowly, trots at heel, and keeps each gait within its cadence', () => {
    expect(dogGaitFor(legs, 1 * h, CAP, 'trot').gait).toBe('walk');
    expect(dogGaitFor(legs, 5 * h, CAP, 'trot').gait).toBe('trot');
    for (let r = 0.5; r < 15; r += 0.5) {
      const g = dogGaitFor(legs, r * h, CAP, 'trot');
      expect(g.rate).toBeLessThanOrEqual(CAP[g.gait] + 1e-9);
      // The feet keep up (no slide) until the gallop's own cap.
      if (g.gait !== 'gallop') expect(r * h - g.rate * g.stride).toBeLessThan(1e-9);
    }
  });

  it('goes up a gait when the cadence is spent, rather than letting the stride outrun the feet', () => {
    // At 9 leg heights a second the trot would pass its cap: a gallop, even with a trot asked for.
    expect(dogGaitFor(legs, 9 * h, CAP, 'trot').gait).toBe('gallop');
  });
});
