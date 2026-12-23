// What the page and the thing on the table say about the valley's turn, around the words the sim sends: how
// long there is, what is left of the asking, and which of it this seat has seen. Plain functions of the
// Mirror's view, so they can be tested without a screen.
import { WILDS, wildTurnById } from '@qoti/content';
import { DAYS_PER_YEAR, SEASON_NAMES, type WildPower, type WildsView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { today } from '../seasons';

export type Turn = WildsView['moves'][number];

export const POWER_NAMES: Record<WildPower, string> = {
  river: 'the river',
  wood: 'the wood',
  hill: 'the hill',
};

/** A power's name at the head of a sentence. */
export function named(power: WildPower): string {
  return POWER_NAMES[power].replace('the', 'The');
}

const COUNT = 'no one two three four five six seven eight nine ten'.split(' ');

/** The night it is done in, from here: "in four days", "the night after next", "tonight". */
export function whenNight(due: number, day: number): string {
  const nights = due - 1 - day;
  if (nights <= 0) return 'tonight';
  if (nights === 1) return 'tomorrow night';
  return `in ${COUNT[nights] ?? nights} nights`;
}

/** How far the answer has come, of what is wanted. */
export function answerCount(m: Pick<Turn, 'count'>): { have: number; want: number } {
  const [from, now, want] = m.count;
  return { have: Math.max(0, Math.min(want, now - from)), want };
}

/** What stands over a move: its day, or what became of it. */
export function moveHead(m: Turn, tick: number): string {
  if (m.standing === 'made') return m.name ?? wildTurnById.get(m.turn)?.name ?? '';
  if (m.standing === 'stayed') return 'It stayed at home';
  return `Midwinter, ${whenNight(m.due, today(tick))}`;
}

/** What stands over the answer. */
export function answerHead(m: Turn): string {
  if (m.answered) return 'As it stands';
  return m.gift ? 'What would please it' : 'What would change its mind';
}

/** The line under the page's title, by the time of year. */
export function lead(view: WildsView): string {
  const { moves } = view;
  if (moves.length === 0)
    return view.past.length === 0
      ? `They make up their minds on the second of autumn, and move at midwinter.`
      : `Nothing is meant yet. They make up their minds on the second of autumn.`;
  if (moves.some((m) => m.standing === 'foretold'))
    return 'It is marked on the ground, where it will happen. Go and look.';
  return 'It was a long night. This is what there was in the morning.';
}

/** "The winter of year 3". */
export function yearText(year: number): string {
  return `${SEASON_NAMES[3]} of year ${year + 1}`;
}

/** Whether it lies on the table: from the morning it is foretold until the day after it is found. */
export function turnShown(session: Session): boolean {
  const moves = session.mirror.wilds.value?.moves ?? [];
  if (moves.length === 0) return false;
  return (
    moves.some((m) => m.standing === 'foretold') || today(session.mirror.tick.value) <= moves[0]!.due + 1
  );
}

export function turnTitle(session: Session): string {
  const moves = session.mirror.wilds.value?.moves ?? [];
  const coming = moves.filter((m) => m.standing === 'foretold');
  if (coming.length === 0) return 'The valley has taken its turn. Come and see what it did.';
  const who = coming.map((m) => POWER_NAMES[m.power]);
  const list = who.length === 1 ? who[0]! : `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}`;
  const one = who.length === 1;
  const text = `${list} ${one ? 'means' : 'mean'} to do something at midwinter, ${whenNight(coming[0]!.due, today(session.mirror.tick.value))}.`;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** What would make it worth picking up again: another meaning, an answer that has told, the morning after. */
export function turnNews(session: Session): string {
  const moves = session.mirror.wilds.value?.moves ?? [];
  return moves
    .map((m) => `${m.told}:${m.power}:${m.turn}:${m.tile}:${m.standing}:${m.answered ? 1 : 0}`)
    .join('|');
}

export function openTurn(session: Session): void {
  session.ui.guidePage.value = TURN_PAGE;
  session.ui.panel.value = 'field-guide';
}

/** The Field Guide's page of it, by the name `guidePage` knows it by (no creature is called this). */
export const TURN_PAGE = 'the-valleys-turn';

/** The day of the year the page counts to, for a year index. */
export function foundOn(year: number): number {
  return year * DAYS_PER_YEAR + 3 * 6 + WILDS.madeDay - 1;
}
