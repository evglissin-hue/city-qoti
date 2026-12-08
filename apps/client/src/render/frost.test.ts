import { describe, expect, it } from 'vitest';
import { frostAt } from './frost';

describe('P7E frost and icicles', () => {
  it('come only in winter or a hard frost', () => {
    for (const season of [0, 1, 2])
      for (let h = 0; h < 24; h += 3)
        expect(frostAt({ season, day: 3, hour: h, frozen: false, today: 'clear' })).toEqual({
          panes: 0,
          icicles: 0,
          drip: 0,
        });
    const hard = frostAt({ season: 2, day: 6, hour: 7, frozen: true, today: 'clear' });
    expect(hard.icicles).toBeGreaterThan(0.5);
    expect(hard.panes).toBeGreaterThan(0.8);
  });

  it('hang more icicles as the winter goes on', () => {
    let last = 0;
    for (let day = 1; day <= 6; day++) {
      const f = frostAt({ season: 3, day, hour: 7, frozen: false, today: 'snow' });
      expect(f.icicles).toBeGreaterThan(last);
      expect(f.drip).toBe(0);
      last = f.icicles;
    }
    expect(last).toBeCloseTo(1, 6);
  });

  it('thin and drip on a thaw, and frost the panes most in the cold hours', () => {
    const cold = frostAt({ season: 3, day: 5, hour: 13, frozen: false, today: 'snow' });
    const rain = frostAt({ season: 3, day: 5, hour: 13, frozen: false, today: 'rain' });
    const noon = frostAt({ season: 3, day: 5, hour: 13, frozen: false, today: 'clear' });
    expect(rain.icicles).toBeLessThan(cold.icicles * 0.5);
    expect(rain.drip).toBe(1);
    expect(noon.icicles).toBeLessThan(cold.icicles);
    expect(noon.drip).toBeGreaterThan(0.9);
    // A hard frost holds through a clear noon.
    expect(frostAt({ season: 3, day: 5, hour: 13, frozen: true, today: 'clear' }).drip).toBe(0);
    const dawn = frostAt({ season: 3, day: 5, hour: 6, frozen: false, today: 'snow' });
    expect(dawn.panes).toBeGreaterThan(cold.panes);
  });
});
