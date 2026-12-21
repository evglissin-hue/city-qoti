// The districts system (docs/build/i4-wave-notes.md, The order of a day): daily at 06:10, before the
// builders' day, it hands the day's restyle jobs to the builders and moves each restyle on.
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { dailyOffset } from '../economy/time';

export const districts: System = {
  id: 'districts',
  order: 25,
  every: TICKS_PER_DAY,
  // 06:10.
  offset: dailyOffset(6, Math.floor(TICKS_PER_HOUR / 6)),
  tick() {
    // I4 stand-in (I4C): nothing restyles.
  },
};
