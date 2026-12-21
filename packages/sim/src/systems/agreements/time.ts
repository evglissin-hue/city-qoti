// A contract's days as the letters and views name them (days since the valley began).
import { DAYS_PER_SEASON, SEASON_NAMES } from '../../constants';

/** "Summer 3": a day as the calendar names it. */
export function dayText(day: number): string {
  const season = Math.floor(day / DAYS_PER_SEASON) % SEASON_NAMES.length;
  return `${SEASON_NAMES[season]} ${(day % DAYS_PER_SEASON) + 1}`;
}

/** True when a day falls in winter, when snow may shut the pass and stop the cart. */
export function winterDay(day: number): boolean {
  return Math.floor(day / DAYS_PER_SEASON) % SEASON_NAMES.length === 3;
}
