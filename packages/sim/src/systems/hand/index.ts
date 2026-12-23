// A hand of undertakings (docs/spec/23-two-at-the-table.md, 6): deals the season's draft, plays for whoever is not there, keeps the count and judges.
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';

export const hand: System = {
  id: 'hand',
  order: 105,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // Nothing of it yet.
  },
};
