// The season's riddle (docs/spec/23-two-at-the-table.md, 4): picks it on the evening before its first night
// (course.ts), sends the one behind it out in the small hours (errand.ts), puts its question up and deals its
// clues in the mornings, and stops it when its season is out. With nothing on, a tick is one look at the state.
import { RIDDLE } from '@qoti/content';
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';
import { isStandard } from '../../state/hamlet';
import { tickOfDay } from '../economy/time';
import { riddleHour, searchOn } from './course';
import { errandTick } from './errand';

const EVERY = 10;

export const riddle: System = {
  id: 'riddle',
  order: 51,
  every: EVERY,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    errandTick(state, ctx);
    // The clock has moved on a tick by the time this runs: the first pass of the hour is the one.
    if (state.tick % TICKS_PER_HOUR < EVERY) riddleHour(state, ctx);
    // From nine in the evening the search for the next one goes on a piece a pass, until there is one.
    searchOn(state, Math.floor((tickOfDay(state.tick) - RIDDLE.pickHour * TICKS_PER_HOUR) / EVERY));
  },
};
