// The valley takes a turn (docs/spec/23-two-at-the-table.md, 7): counts the year's deeds, foretells in autumn, moves at midwinter.
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';

export const wilds: System = {
  id: 'wilds',
  order: 13,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
