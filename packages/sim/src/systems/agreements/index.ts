// The trade contracts system (docs/build/i4-wave-notes.md, The order of a day): hourly at 54 minutes
// past. At 09:54 on the offer days, before the cart at 10:00, the neighbors' offers come; at 23:54 the
// day's deadlines are judged, kept or short.
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';

export const agreements: System = {
  id: 'agreements',
  order: 47,
  every: TICKS_PER_HOUR,
  // 54 minutes past the hour.
  offset: Math.floor((TICKS_PER_HOUR * 54) / 60),
  tick() {
    // I4 stand-in (I4D): no contracts offered, none judged.
  },
};
