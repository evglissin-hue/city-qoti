// The season's riddle (docs/spec/23-two-at-the-table.md, 4): opens it, sends the one behind it out at night, deals the clues.
import type { System } from '../../contracts';

export const riddle: System = {
  id: 'riddle',
  order: 51,
  every: 10,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
