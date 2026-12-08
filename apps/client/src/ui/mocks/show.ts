// P7J: a made-up County Show result for the results card (debug and tests).
import type { ShowResultView } from '@qoti/sim';

export const mockShowResult: ShowResultView = {
  year: 1,
  tick: 33 * 4800 + 15 * 200,
  classes: [
    { cls: 'harvest', raw: 3017, value: 2815, rosette: 3 },
    { cls: 'bake', raw: 44, value: 44, rosette: 1 },
    { cls: 'stall', raw: 12, value: 12, rosette: 2 },
    { cls: 'trades', raw: 11, value: 11, rosette: 0 },
    { cls: 'gardens', raw: 30, value: 12, rosette: 4 },
    { cls: 'evenings', raw: 26, value: 20, rosette: 4 },
    { cls: 'naturalist', raw: 17, value: 17, rosette: 3 },
    { cls: 'village', raw: 21, value: 21, rosette: 4 },
  ],
  prize: 'county-cup',
};
