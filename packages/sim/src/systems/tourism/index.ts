// The tourism system (docs/build/i4-wave-notes.md, The order of a day): hourly, last in the tick.
// Guests leave by the gate at 09:00, arrive and take rooms at 16:00 and plan their stops at 18:00
// on the room the residents left; they buy at their stops after the town's own folk.
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';

export const tourism: System = {
  id: 'tourism',
  order: 101,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick() {
    // I4 stand-in (I4E): no guests come.
  },
};
