// The steam system (docs/build/i4-wave-notes.md, The order of a day): daily in the weather's tick,
// after the weather (14) has settled the day and its wind. Each works' smoke for the day from
// yesterday's burn and today's wind; the charm under the plumes marked to be worked out again.
import { TICKS_PER_DAY } from '../../constants';
import type { System } from '../../contracts';
import { WEATHER_OFFSET } from '../weather';

export const steam: System = {
  id: 'steam',
  order: 31,
  every: TICKS_PER_DAY,
  offset: WEATHER_OFFSET,
  tick() {
    // I4 stand-in (I4B): no works burns, so nothing smokes.
  },
};
