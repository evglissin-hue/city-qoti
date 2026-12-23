// The town meeting (docs/spec/23-two-at-the-table.md, 5): posts the season's petition, opens the hall, puts off what nobody settled.
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';

export const meeting: System = {
  id: 'meeting',
  order: 104,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
