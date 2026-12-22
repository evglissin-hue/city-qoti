// The tourism system (docs/build/i4-wave-notes.md, The order of a day): hourly, last in the tick.
// Guests leave by the gate at 09:00, arrive and take rooms at 16:00, pay the night's room and plan
// their stops at 18:00 on the room the residents left, and are counted at each stop (and buy there)
// when its hour is done, after the town's own folk. With no guests and none due it returns at once.
import { content } from '@qoti/content';
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { seasonAt } from '../../state/seasons';
import { tourismView } from '../../view/tourism';
import { hourOf } from '../economy/time';
import { arrive, leave, leaveLostInns } from './arrivals';
import { guestsOpen } from './inns';
import { planGuests, stopHours } from './plan';
import { payRooms, startGuestEvening, visitStops } from './stops';

const T = content.tourism;
const P = content.places;

export const tourism: System = {
  id: 'tourism',
  order: 101,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    const t = state.tourism;
    const hour = hourOf(state.tick);
    // The new evening on the rows guests stopped at (the rows only: nobody is looked for).
    if (hour === P.eveningHour) startGuestEvening(state);
    let changed = false;
    // A new season starts its own count of guests and takings.
    if (hour === 0 && seasonAt(state.tick).day === 1 && (t.season.guests !== 0 || t.season.pennies !== 0)) {
      t.season = { guests: 0, pennies: 0 };
      changed = true;
    }
    if (t.guests.length > 0) {
      if (leaveLostInns(state) > 0) changed = true;
      if (hour === T.leaveHour && leave(state) > 0) changed = true;
    }
    if (hour === T.arriveHour && guestsOpen(state) && arrive(state) > 0) changed = true;
    if (t.guests.length > 0) {
      if (hour === T.planHour) {
        payRooms(state);
        planGuests(state);
        changed = true;
      }
      const [first, last] = stopHours();
      if (hour > first && hour <= last + 1 && visitStops(state, hour - 1)) changed = true;
    }
    if (changed) ctx.events.push({ e: 'tourism.updated', t: tourismView(state) });
  },
};
