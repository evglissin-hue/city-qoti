// The steam system (docs/build/i4-wave-notes.md, The order of a day): daily in the weather's tick,
// after the weather (14) has settled the day and its wind. Each works' smoke for the day from
// yesterday's burn (`rt.burned`, then cleared); the charm under the old and the new plumes marked to
// be worked out again.
import { content } from '@qoti/content';
import { TICKS_PER_DAY } from '../../constants';
import type { System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { buildingView } from '../../view';
import { WEATHER_OFFSET } from '../weather';
import { forgetPlumes, markPlume } from './api';

/** The morning's settling (exported for tests). Returns the works whose smoke changed. */
export function settleSmoke(state: WorldState, ctx: TickCtx | null): number {
  const per = content.steam.smokePerCoal;
  let changed = 0;
  for (const b of state.buildings) {
    const burned = b.rt?.burned ?? 0;
    const was = b.smoke ?? 0;
    if (burned <= 0 && was <= 0) continue;
    const now = Math.min(100, burned * per);
    // Yesterday's plume and today's: both may differ from what charm last read.
    markPlume(state, b, true);
    if (now > 0) b.smoke = now;
    else delete b.smoke;
    markPlume(state, b);
    if (b.rt) delete b.rt.burned;
    if (now !== was) {
      changed++;
      ctx?.events.push({ e: 'building.updated', b: buildingView(b) });
    }
  }
  forgetPlumes(state);
  return changed;
}

export const steam: System = {
  id: 'steam',
  order: 31,
  every: TICKS_PER_DAY,
  offset: WEATHER_OFFSET,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    settleSmoke(state, ctx);
  },
};
