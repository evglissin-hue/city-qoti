// The evening walk (docs/spec/23-two-at-the-table.md, 3): minds the walk under way and what was noticed.
import type { System } from '../../contracts';

export const walk: System = {
  id: 'walk',
  order: 53,
  every: 10,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
