// The card's lines and its days (docs/spec/23-two-at-the-table.md, 1): what the deal, the sources and the
// command all ask of them.
import { content, TABLE } from '@qoti/content';
import { DAYS_PER_SEASON, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { TableLane, TableLine, WorldState } from '../../contracts';

/** Whose day it is for the card: the day index, changing at the deal (06:00) and not at midnight. */
export function tableDay(tick: number): number {
  return Math.floor((tick + (START_HOUR - TABLE.dealHour) * TICKS_PER_HOUR) / TICKS_PER_DAY);
}

/** The absolute season a day of the card's falls in. */
export function tableSeason(day: number): number {
  return Math.floor(day / DAYS_PER_SEASON);
}

/** The line lying under a key, stamped or not. */
export function lineOf(state: WorldState, key: string): TableLine | undefined {
  for (const l of state.table.lines) if (l.key === key) return l;
  return undefined;
}

/** The open line a seat would put away: the lane's, or the one it names when a lane holds several. */
export function openLine(state: WorldState, lane: TableLane, key?: string): TableLine | undefined {
  for (const l of state.table.lines) {
    if (l.lane === lane && l.done === undefined && (key === undefined || l.key === key)) return l;
  }
  return undefined;
}

/** The Charter on the board is still counting something (`what`, a goal's measure). */
export function charterCounts(state: WorldState, what: string): boolean {
  const c = state.charter;
  const goals = content.charterById.get(c.charter)?.goals ?? [];
  return goals.some((g, i) => g.measure.what === what && (c.progress[i] ?? 0) < g.target);
}

/** The source an ask or a line belongs to. */
export function sourceId(key: string): string {
  return key.slice(0, key.indexOf(':'));
}

/** What a line is really about: its own word for it, else its source. */
export function topicOf(ask: { key: string; about?: string }): string {
  return ask.about ?? sourceId(ask.key);
}
