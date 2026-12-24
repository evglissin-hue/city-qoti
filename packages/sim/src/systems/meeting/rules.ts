// What a meeting's rules say of the state as it stands (docs/spec/23-two-at-the-table.md, 5): whether the
// hall is open, who argues what, whose hands agree. Pure readers: the course of a meeting (course.ts), the
// view and the card all ask here.
import { MEETING } from '@qoti/content';
import { DAYS_PER_SEASON } from '../../constants';
import type { Meeting, Resident, WorldState } from '../../contracts';
import { dayIndex, hourOf } from '../economy/time';
import { soloValley } from '../guide/tasks';
import { otherHand } from '../table/standIn';

export const seasonIndex = (day: number): number => Math.floor(day / DAYS_PER_SEASON);
/** The day of the season, 1 to 6. */
export const dayOfSeason = (day: number): number => (day % DAYS_PER_SEASON) + 1;

/** Whether it can be settled now: from its hour on its first day to the end of its last. */
export function isOpen(state: WorldState, m: Meeting | null = state.meeting.now): m is Meeting {
  if (!m) return false;
  const day = dayIndex(state.tick);
  if (day < m.opens || day > m.closes) return false;
  return day > m.opens || hourOf(state.tick) >= MEETING.openHour;
}

/** Whether this season has had its meeting, or is having it. */
export function hasMet(state: WorldState, day: number): boolean {
  const m = state.meeting;
  if (m.now) return true;
  const last = m.settled[m.settled.length - 1];
  return last !== undefined && seasonIndex(last.day) === seasonIndex(day);
}

/**
 * The side each seat argues: the Ledger's lens the one that warms the Hearth, and the other way about;
 * two in one lens take turns by the season. A seat that joins once it is up is dealt what the other was
 * not. Nobody is dealt one in a valley of one seat, who hears both.
 */
export function deals(state: WorldState, m: Meeting): Meeting['dealt'] {
  if (soloValley(state)) return [];
  const crosswise = new Set(state.seats.map((s) => s.lens)).size > 1;
  const out: Meeting['dealt'] = [];
  for (const [i, s] of state.seats.entries()) {
    const kept = m.dealt.find(([seat]) => seat === s.seat);
    if (kept) {
      out.push(kept);
      continue;
    }
    const other = m.dealt[0] ?? out[0];
    const side: 0 | 1 = other
      ? other[1] === 0
        ? 1
        : 0
      : crosswise
        ? s.lens === 'ledger'
          ? 0
          : 1
        : (m.season + i) % 2 === 0
          ? 0
          : 1;
    out.push([s.seat, side]);
  }
  return out;
}

/**
 * Who lends the second hand when a partner has been gone since before the petition first went up and it
 * has already come round again: a petition waits for somebody, and never for good.
 */
export function lender(state: WorldState, m: Meeting | null = state.meeting.now): Resident | null {
  if (!m?.again || soloValley(state)) return null;
  const gone = state.seats.filter((s) => !state.time.connected.includes(s.seat));
  if (gone.length === 0 || gone.length === state.seats.length) return null;
  if (gone.some((s) => dayIndex(s.lastSeenTick) >= m.again!.since)) return null;
  return otherHand(state);
}

/** The side everybody's hand is on, or null: every seat that has ever joined, but for one whose hand is lent. */
export function agreed(state: WorldState, m: Meeting): 0 | 1 | null {
  const first = m.hands[0];
  if (!first || m.hands.some(([, side]) => side !== first[1])) return null;
  const lent = m.hands.length < state.seats.length && lender(state, m) !== null;
  const wanted = lent ? state.seats.filter((s) => state.time.connected.includes(s.seat)) : state.seats;
  return wanted.every((s) => m.hands.some(([seat]) => seat === s.seat)) ? first[1] : null;
}
