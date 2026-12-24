// What each of the three thinks of the town: a number nobody is shown, made up when a month turns from
// what was done in it and how things stood, and wearing away toward no opinion at all if nobody gives it
// a reason. What is shown is a word, and the reasons.
import {
  MONTHS,
  WILD_POWERS,
  wildDeedById,
  wildMoods,
  wildNothing,
  WILDS,
  type WildMood,
} from '@qoti/content';
import { DAYS_PER_YEAR } from '../../constants';
import type { WildDeed, WildMove, WildPower, WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { roll } from '../../rng/roll';
import { dayIndex } from '../economy/time';
import { fillWords } from '../meeting/words';
import { lookRound } from './looks';

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export function powerIndex(power: WildPower): number {
  return WILD_POWERS.indexOf(power);
}

/** The first of a month: what was done in the last one goes in, and a little of what was there wears away. */
export function turnOfMonth(state: WorldState): void {
  lookRound(state);
  const w = state.wilds;
  for (let k = 0; k < WILD_POWERS.length; k++) {
    const r = w.regard[k]!;
    const wears = r === 0 ? 0 : Math.max(1, Math.floor((Math.abs(r) * WILDS.drift) / 100));
    const worn = r > 0 ? r - wears : r + wears;
    w.regard[k] = clamp(worn + clamp(w.pending[k]!, -WILDS.monthMost, WILDS.monthMost), -100, 100);
    w.pending[k] = 0;
  }
}

/** How a regard shows. */
export function moodOf(power: WildPower, regard: number): WildMood {
  const moods = wildMoods[power];
  let out = moods[0]!;
  for (const m of moods) if (regard >= m.from) out = m;
  return out;
}

/** "June", for a day index. */
export function monthOf(day: number): string {
  return MONTHS[Math.floor((day % DAYS_PER_YEAR) / WILDS.monthDays)]!;
}

/** The year's deeds that are this power's, the heaviest first, and of two that answer each other only the heavier. */
export function reasons(state: WorldState, power: WildPower): WildDeed[] {
  const rows = state.wilds.deeds.filter((d) => wildDeedById.get(d.id)?.power === power && d.points !== 0);
  const kept = rows.filter((d) => {
    const other = rows.find((o) => o.id === wildDeedById.get(d.id)?.against);
    if (!other) return true;
    const by = Math.abs(d.points) - Math.abs(other.points) || d.n - other.n;
    return by > 0 || (by === 0 && d.id < other.id);
  });
  return kept.sort((a, b) => Math.abs(b.points) - Math.abs(a.points) || (a.id < b.id ? -1 : 1));
}

/** A deed as the page gives it: "eleven trees felled since June, and not one put back". */
export function tellDeed(state: WorldState, d: WildDeed): string {
  const def = wildDeedById.get(d.id);
  if (!def) return '';
  const other = def.against ? state.wilds.deeds.find((o) => o.id === def.against) : undefined;
  const w = def.because;
  const list = other && other.n > 0 && w.met ? w.met : d.n === 1 ? w.one : w.many;
  const year = Math.floor(dayIndex(state.tick) / DAYS_PER_YEAR);
  const said = list[roll(state, 'wilds-because', list.length, cyrb128(d.id)[0] | 0, year)] ?? '';
  return fillWords(said, [
    ['n', d.n],
    ['m', other?.n ?? 0],
    ['since', monthOf(d.since)],
  ]);
}

/** Why, in at most three sentences. */
export function because(state: WorldState, power: WildPower, most = 3): string[] {
  const list = reasons(state, power).slice(0, most);
  return list.length > 0 ? list.map((d) => tellDeed(state, d)) : [wildNothing[power]];
}

/** The one thing a move is remembered for: the heaviest of what was held against the town if it took, of what it liked if it gave. */
export function whyOf(state: WorldState, move: Pick<WildMove, 'power' | 'gift'>): string | undefined {
  const d = reasons(state, move.power).find((r) => (move.gift ? r.points > 0 : r.points < 0));
  return d && tellDeed(state, d);
}

/** It has had its say, or was talked round: what is left of the regard it moved on. */
export function spend(state: WorldState, power: WildPower, by: number): void {
  const k = powerIndex(power);
  const r = state.wilds.regard[k]!;
  if (r < 0) state.wilds.regard[k] = Math.min(0, r + by);
}
