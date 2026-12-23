// The card on the table (docs/spec/23-two-at-the-table.md, 1): dealt at 06:00 from what the sources ask for, read again on the hour.
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';

export const table: System = {
  id: 'table',
  order: 103,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
