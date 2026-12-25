// What the board outside the hall says to a resting pointer (ui/peekWords.ts): the petition on it and how
// things stand, how the last one was settled, or that it is waiting for the season to turn.
import { customById } from '@qoti/content';
import { DAYS_PER_SEASON, type Meeting, type MeetingView } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import type { PeekWords } from '../peekWords';
import { dayOf, filled, titleOf, whenWords } from './meetingState';

/** How things stand with the petition that is up: when the hall opens, or whose hand is on what. */
function standing(m: Mirror, now: Meeting, view: MeetingView): string {
  if (!view.open) return `The hall opens at two ${whenWords(now.opens, dayOf(m.tick.value))}.`;
  if (now.hands.length === 0) return 'The hall is open, and nobody has laid a hand on it yet.';
  const [seat, side] = now.hands[0]!;
  const who = m.seats.value.find((s) => s.seat === seat)?.name || `Player ${seat + 1}`;
  if (now.hands.length > 1) return 'The hall is open. There is a hand on each side.';
  const name = customById.get(now.sides[side].custom)?.def.name ?? '';
  return `The hall is open. ${who} has a hand on ${filled(name, now.words, m.settings.value.townName)}.`;
}

export function boardWords(m: Mirror): PeekWords | null {
  const view = m.meeting.value;
  if (!view) return null;
  const town = m.settings.value.townName;
  const title = 'The board outside the hall';
  const { now, last } = view;
  if (now) {
    const [a, b] = now.sides;
    return {
      glyph: 'notes',
      title,
      lines: [`${titleOf(now, town)}. ${a.name} and ${b.name} would like a word.`, standing(m, now, view)],
    };
  }
  const season = Math.floor(dayOf(m.tick.value) / DAYS_PER_SEASON);
  const row = last?.season === season ? view.settled.find((r) => r.petition === last.petition) : undefined;
  if (row) {
    const name = filled(customById.get(row.id)?.def.name ?? '', row.words, town);
    return { glyph: 'notes', title, lines: [`Settled this season: ${name}.`, `${row.by} asked for it.`] };
  }
  const n = view.settled.length;
  return {
    glyph: 'notes',
    title,
    lines: [
      'Four old nails and a corner of paper. The next petition goes up when the season turns.',
      n === 1 ? 'One custom was settled here.' : `${n} customs were settled here.`,
    ],
  };
}
