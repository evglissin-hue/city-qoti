// P6G: the figures' near level is chosen by distance to the camera, per preset: off on Low, and
// only inside its distance on the others, with the other levels' distances as they were.
import { describe, expect, it } from 'vitest';
import { animalNear } from './layers/animals';
import { residentLevel } from './layers/agents';
import { QUALITY_PRESETS } from './quality';

describe('the figures near level', () => {
  it('is off on Low, and inside the full level on every preset', () => {
    expect(QUALITY_PRESETS.low.figureNear).toBe(0);
    for (const p of Object.values(QUALITY_PRESETS)) expect(p.figureNear).toBeLessThan(p.residentDetail);
    expect([
      QUALITY_PRESETS.medium.figureNear,
      QUALITY_PRESETS.high.figureNear,
      QUALITY_PRESETS.ultra.figureNear,
    ]).toEqual([10, 14, 16]);
  });

  it('leaves Low as it was at every distance', () => {
    const { figureNear, residentDetail } = QUALITY_PRESETS.low;
    for (const d of [0, 1, 4.5, 12, 29, 31, 74, 76, 400]) {
      const level = residentLevel(d * d, figureNear, residentDetail);
      expect(level).toBe(d < 30 ? 'full' : d < 75 ? 'simple' : 'dot');
    }
  });

  it('draws the near level only inside its distance', () => {
    const { figureNear, residentDetail } = QUALITY_PRESETS.medium;
    expect(residentLevel(4.5 ** 2, figureNear, residentDetail)).toBe('near');
    expect(residentLevel(9.9 ** 2, figureNear, residentDetail)).toBe('near');
    expect(residentLevel(10.1 ** 2, figureNear, residentDetail)).toBe('full');
    expect(residentLevel(59 ** 2, figureNear, residentDetail)).toBe('full');
    expect(residentLevel(61 ** 2, figureNear, residentDetail)).toBe('simple');
    expect(residentLevel(151 ** 2, figureNear, residentDetail)).toBe('dot');
    // A near distance past the full level's never reaches beyond it.
    expect(residentLevel(40 ** 2, 80, 30)).toBe('simple');
  });

  it('draws an animal in the near make inside the same distance, the camera height counted', () => {
    expect(animalNear(3, 4, 0, 10)).toBe(true);
    expect(animalNear(6, 8, 1, 10)).toBe(false);
    expect(animalNear(6, 7, 3, 10)).toBe(true);
    expect(animalNear(0, 0, 0, 0)).toBe(false);
  });
});
