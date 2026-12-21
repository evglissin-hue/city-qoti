// The districts system (docs/build/i4-wave-notes.md, The order of a day): daily at 06:10, before the
// builders' day, it hands the day's restyle jobs to the builders and moves each restyle on (./restyle).
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { dailyOffset } from '../economy/time';
import { restylePass } from './restyle';

export const districts: System = {
  id: 'districts',
  order: 25,
  every: TICKS_PER_DAY,
  // 06:10.
  offset: dailyOffset(6, Math.floor(TICKS_PER_HOUR / 6)),
  tick(state, ctx) {
    if (state.districts.list.length === 0) return;
    restylePass(state, ctx);
  },
};
