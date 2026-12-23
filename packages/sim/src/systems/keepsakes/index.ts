// Places that remember (docs/spec/23-two-at-the-table.md, 2): on the hour, the memories of a spot nobody sits at any more go, and those of a place taken down wait till dawn.
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';

export const keepsakes: System = {
  id: 'keepsakes',
  order: 102,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
