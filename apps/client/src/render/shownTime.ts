// P7E: the time the picture shows, to the tick. `env.shown` steps a quarter hour at a time (the
// light's step); a clock's hands, a stork's spell and a skein's crossing want the hour between.
import { calendar, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import type { WorldEnv } from './env';

export interface ShownTime {
  year: number;
  season: number;
  day: number;
  /** The hour with its fraction: the Mirror's own, or the pinned hour when the picture shows another. */
  hour: number;
  /** A debug or photo mode pin holds the picture at another hour, day or season than the Mirror's. */
  pinned: boolean;
}

/** The hour of the day at a tick, with its fraction. */
export function hourAt(tick: number): number {
  return (
    ((((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY) /
    TICKS_PER_HOUR
  );
}

export function shownTime(tick: number, shown: WorldEnv['shown']): ShownTime {
  const cal = calendar(tick);
  const exact = hourAt(tick);
  const pinned = Math.abs(exact - shown.hour) > 0.26 || cal.season !== shown.season || cal.day !== shown.day;
  return { year: cal.year, season: shown.season, day: shown.day, hour: pinned ? shown.hour : exact, pinned };
}
