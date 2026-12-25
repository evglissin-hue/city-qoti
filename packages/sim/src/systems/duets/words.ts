// The words of the things that take two, filled (content's `duets` and `duetWords`).
import { type DuetDef, duetById } from '@qoti/content';
import type { Duet, DuetReady, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { fillText, residentName } from '../../view/hamlet';
import { soloValley } from '../guide/tasks';
import { otherHand } from '../table/standIn';
import { actById } from './acts';
import type { Moment } from './act';

export function sentence(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** What an act is done to, in words. */
export function thingOf(state: WorldState, act: string, m: Moment): string {
  return actById.get(act)?.thing(state, m) ?? '';
}

export const momentOf = (r: DuetReady): Moment => ({ tile: r[2], subject: r[3] });

/** One of a def's lines, the same all day, with the names a line of it can hold. */
export function lineOf(
  state: WorldState,
  def: DuetDef,
  list: readonly string[],
  name: string,
  day: number,
  words: readonly [string, string][],
): string {
  const line = list[roll(state, `duet-${name}-${def.id}`, list.length, day)] ?? '';
  return sentence(fillText(line, words));
}

/** The names a line about a waiting act can hold: what it is done to, and who would lend a hand today. */
export function waitingWords(state: WorldState, r: DuetReady): [string, string][] {
  const who = otherHand(state);
  return [
    ['thing', thingOf(state, r[0], momentOf(r))],
    ['helper', who ? residentName(who) : 'somebody'],
    ['town', state.settings.townName],
  ];
}

export { soloValley };

export const defOf = (d: Pick<Duet, 'act'> | { act: string }): DuetDef => duetById.get(d.act)!;
