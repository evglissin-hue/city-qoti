// The hours of an evening walk (docs/spec/23-two-at-the-table.md, 3), and the nights there is none.
import { WALK } from '@qoti/content';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { WorldState } from '../../contracts';
import { dayIndex, tickOfDay } from '../economy/time';

/** The tick of day at an hour and minute. */
function clock(hour: number, minute = 0): number {
  return hour * TICKS_PER_HOUR + Math.floor((minute * TICKS_PER_HOUR) / 60);
}

/** The absolute tick of an hour and minute on a day index. */
export function tickAt(day: number, hour: number, minute = 0): number {
  return day * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR + clock(hour, minute);
}

/** A way may be laid now: from four, while there is still an evening to walk it in. */
export function layingHour(state: WorldState): boolean {
  const t = tickOfDay(state.tick);
  return t >= clock(WALK.layHour) && t < clock(...WALK.lastOff);
}

/** Too early to set off, too late, or neither. */
export function hourToSetOff(state: WorldState): 'early' | 'late' | null {
  const t = tickOfDay(state.tick);
  if (t < clock(WALK.fromHour)) return 'early';
  return t >= clock(...WALK.lastOff) ? 'late' : null;
}

/** A night to stay in: a storm over the valley, or raiders in it. */
export function badNight(state: WorldState): 'storm' | 'bell' | null {
  if (state.raid) return 'bell';
  return state.weather.today === 'storm' ? 'storm' : null;
}

/** Steps a walk setting off now has time for, with the coats still to put on. */
export function stepsLeft(state: WorldState): number {
  const last = tickAt(dayIndex(state.tick), ...WALK.lastSit);
  return Math.max(0, Math.floor((last - state.tick - WALK.coats) / WALK.pace));
}
