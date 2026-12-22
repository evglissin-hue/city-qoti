// The raids system, every tick: shows a raid's signs the moment it is telegraphed, starts the
// raid at dusk on its day, runs it tick by tick to the end (run.ts), tells through that day which doors
// it would make for, and on wolf nights lets the wolves prowl on the hour (wolves.ts). Outside those it
// returns after a few comparisons.
import type { System } from '../../contracts';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import { isStandard } from '../../state/hamlet';
import { threatView } from '../../view/seasons';
import { raidStartTick } from '../threats/api';
import { raidsPossible, telegraph } from '../threats/pressure';
import { RAID_TICKS, raidTick, startRaid } from './run';
import { wolvesTick } from './wolves';

/** True in the hours of a raid's own day before it starts (from six, twelve hours before dusk). */
function onRaidDay(tick: number, start: number): boolean {
  return tick < start && start - tick <= TICKS_PER_DAY / 2;
}

export const raids: System = {
  id: 'raids',
  order: 84,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const s = state.threats.scheduled;
    if (s) {
      if (s.signs.length === 0) telegraph(state, ctx);
      if (!state.raid) {
        const start = raidStartTick(s);
        if (state.tick >= start && state.tick < start + RAID_TICKS && raidsPossible(state))
          startRaid(state, ctx);
        // The stores fill and empty through the day: the doors the gang would make for are told again
        // each hour of its own day, so the ones a player posts the Watch at are right by dusk.
        else if (state.tick % TICKS_PER_HOUR === 0 && s.signs.length > 0 && onRaidDay(state.tick, start))
          ctx.events.push({ e: 'threat.updated', t: threatView(state) });
      }
    }
    if (state.raid) raidTick(state, ctx);
    if (state.threats.wolves.length > 0) wolvesTick(state, ctx);
  },
};
