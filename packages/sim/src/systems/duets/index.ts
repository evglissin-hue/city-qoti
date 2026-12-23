// Things that take two (docs/spec/23-two-at-the-table.md, 8): sees their moment come, keeps the beat while hands are on.
import type { System } from '../../contracts';

export const duets: System = {
  id: 'duets',
  order: 55,
  every: 1,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
