// The watched system (P12.0): sends the watched flags to the clients on the hour, from the evening's
// first hour to the walk home, through a raid, and at 06:00 (the night's last word). It changes no
// state: watched ground is derived (./watched.ts). Returns at once in sandbox valleys.
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { tickOfDay } from '../economy/time';
import { watchedHour, watchedView } from './watched';

export const watched: System = {
  id: 'watched',
  // After the raid has moved (84) and the defenses have answered (86): the hour's reading is the
  // one the next tick's raiders meet.
  order: 85,
  tick(state, ctx) {
    if (!isStandard(state) || tickOfDay(state.tick) % TICKS_PER_HOUR !== 0) return;
    if (!watchedHour(state)) return;
    ctx.events.push({ e: 'watched.updated', w: watchedView(state) });
  },
};
