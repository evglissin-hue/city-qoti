// A card's words, filled with this town's own (docs/spec/23-two-at-the-table.md, 6). Content writes the
// sentences with {gaps}; a rule says what goes in them; here they are put together. In a sentence a small
// number is a word ("nine folk"), on a count it is a figure ("2 of 3").
import { suitById, type UndertakingDef } from '@qoti/content';
import { SEASON_NAMES } from '../../constants';
import type { Asked, Resident, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { fillText, residentName } from '../../view/hamlet';
import { listJoin, numberWord } from '../chronicle/text';
import { dayIndex } from '../economy/time';
import { seasonOn } from './measure';
import { ruleOf } from './rules';
import type { Words } from './rules/rule';

/** Everything a card's lines may be filled with, for this town as it stands. */
export function wordsOf(state: WorldState, u: Asked & { value?: number }, def: UndertakingDef): Words {
  const season = SEASON_NAMES[seasonOn(dayIndex(state.tick)).season]!;
  const base: Words = [
    ['n', String(u.target)],
    ['value', String(u.value ?? 0)],
    ['season', season.toLowerCase()],
    ['Season', season],
    ['town', state.settings.townName],
  ];
  return [...(ruleOf(def.id)?.words?.(state, u, def) ?? []), ...base];
}

/** A sentence: small numbers in words, a capital at the start of each. */
export function sentence(line: string, words: Words): string {
  const text = fillText(
    line,
    words.map(([name, value]): [string, string] => [name, inWords(value)]),
  );
  return text.replace(/(^|[.?] )([a-z])/g, (_m, before: string, c: string) => before + c.toUpperCase());
}

/** A count: figures as they are. */
export function figures(line: string, words: Words): string {
  const text = fillText(line, words);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function inWords(value: string): string {
  return /^\d{1,2}$/.test(value) ? numberWord(Number(value)) : value;
}

/** "Hazel, Bram and four more": names by id, a few of them. */
export function someNames(state: WorldState, ids: readonly number[], most = 3): string {
  const names: string[] = [];
  for (const id of ids) {
    const r = findById(state.residents, id);
    if (r) names.push(r.given);
  }
  if (names.length === 0) return 'nobody';
  if (names.length <= most) return listJoin(names);
  return `${names.slice(0, most).join(', ')} and ${numberWord(names.length - most)} more`;
}

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'] as const;

/** A day index as the season counts it: "the fourth day". */
export function dayText(today: number): string {
  return `the ${ORDINAL[seasonOn(today).day - 1] ?? 'last'} day`;
}

/** "one star", "four stars". */
export function starsText(n: number): string {
  return n === 1 ? 'one star' : `${n === 0 ? 'no' : numberWord(n)} stars`;
}

/** "Two Spoons": what a pairing is called, by its suit. */
export function pairText(suit: string): string {
  const def = suitById.get(suit);
  return def ? `Two ${def.many}` : '';
}

export function fullName(r: Pick<Resident, 'given' | 'family'> | undefined): string {
  return r ? residentName(r) : 'somebody';
}
