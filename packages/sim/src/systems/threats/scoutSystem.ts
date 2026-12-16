// The scout system (P12C): once a day at 20:30 judges the stranger who walked the raid's way at dusk
// on its eve (systems/threats/pressure.ts, `judgeScout`). Returns at once on every other tick, in
// sandbox valleys and on Peaceful; his walk itself is view only (systems/threats/scout.ts).
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { dailyOffset } from '../economy/time';
import { judgeScout } from './pressure';
import { SCOUT_JUDGED } from './scout';

export const scout: System = {
  id: 'scout',
  // After the Watch has posted (82), before a raid would move (84): the ground he is judged on is
  // the evening's as it stands.
  order: 83,
  every: TICKS_PER_DAY,
  offset: dailyOffset(20, SCOUT_JUDGED - 20 * TICKS_PER_HOUR),
  tick(state, ctx) {
    if (!isStandard(state) || state.settings.threat === 'peaceful') return;
    judgeScout(state, ctx);
  },
};
