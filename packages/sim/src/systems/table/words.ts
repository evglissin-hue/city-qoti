// What the card says (docs/spec/23-two-at-the-table.md, 1). The sentences are content (`askWords`); here
// they are chosen and filled. Which of several is said goes by the ask and the day it was dealt, so a line
// keeps its words while it lies and both screens read the same; a sentence that came out too long for the
// card once its names were in gives way to another.
import { askWords, TABLE } from '@qoti/content';
import type { WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { roll } from '../../rng/roll';
import { soloValley } from '../guide/tasks';
import { lineOf, tableDay } from './lines';

/**
 * The names and numbers of a sentence: `{name}` by its name; a capital (`{Name}`) opens it with one. The
 * town's own name (`{town}`) needs no filling: `say` knows it.
 */
export type Fills = readonly (readonly [name: string, value: string | number])[];

export interface Said {
  text: string;
  closes: string;
}

const WORDS =
  'no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

/** A count as the card writes it: in words up to twenty ("fourteen"), in figures past it. */
export function countWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/** A count at the head of a sentence, where a figure looks like a mistake: in words up to ninety-nine. */
function headWord(n: number): string {
  if (n <= 20 || n > 99) return countWord(n);
  const tens = TENS[Math.floor(n / 10) - 2]!;
  return n % 10 === 0 ? tens : `${tens}-${WORDS[n % 10]!}`;
}

/** Money as the card says it: "one coin", "twelve coins", "128 coins". */
export function coinsWord(n: number): string {
  return `${countWord(n)} ${n === 1 ? 'coin' : 'coins'}`;
}

/** Days in hand, from hundredths of a day: "hardly a day", "a day", "a day and a half", "two days". */
export function daysWord(hundredths: number): string {
  const halves = Math.floor(hundredths / 50);
  if (halves <= 1) return 'hardly a day';
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (whole === 1) return half ? 'a day and a half' : 'a day';
  return `${countWord(whole)} ${half ? 'and a half ' : ''}days`;
}

/** "a", or "an" before a vowel: the way a piece or a building is asked for. */
export function article(noun: string): string {
  return /^[aeiou]/i.test(noun) ? 'an' : 'a';
}

function capital(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Longest a place's name may be on the card. */
const PLACE_CHARS = 34;

/**
 * A place's name as a sentence can carry it: a long one goes without the "by the Crabtree cottage" or the "on
 * Upper Well Walk (the second)" that tells it from its like, since the card lights the ground it means.
 */
export function placeWord(name: string): string {
  const at = Math.max(name.lastIndexOf(' by the '), name.search(/ on [A-Z][^(]*(\(.*\))?$/));
  return name.length > PLACE_CHARS && at > 0 ? name.slice(0, at) : name;
}

/**
 * A sentence with its names in. A name that opens a sentence starts with a capital whatever it is, and
 * so does one asked for with a capital; a number is written in words where a letter would be.
 */
export function fillAsk(text: string, fills: Fills): string {
  let out = '';
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    if (open < 0) break;
    const close = text.indexOf('}', open);
    if (close < 0) break;
    out += text.slice(at, open);
    const name = text.slice(open + 1, close);
    const lower = name.length > 0 ? name[0]!.toLowerCase() + name.slice(1) : name;
    const row = fills.find(([k]) => k === name) ?? fills.find(([k]) => k === lower);
    const head = name !== lower || out === '' || /[.?] $/.test(out);
    const raw = row === undefined ? '' : row[1];
    const value = typeof raw === 'string' ? raw : head ? headWord(raw) : countWord(raw);
    out += head ? capital(value) : value;
    at = close + 1;
  }
  return out + text.slice(at);
}

/** One of the sentences that fit within `most` characters, filled; the shortest when none does. */
function choose(list: readonly string[], fills: Fills, most: number, pick: (n: number) => number): string {
  let shortest = '';
  const fit: string[] = [];
  for (const raw of list) {
    const said = fillAsk(raw, fills);
    if (said.length <= most) fit.push(said);
    if (shortest === '' || said.length < shortest.length) shortest = said;
  }
  return fit.length > 0 ? fit[pick(fit.length)]! : shortest;
}

/**
 * What an ask says, by its row of the card's words. `lever` names the row that says what would do it, when
 * that is not the ask's own (one kind of want, several ways to meet it).
 */
export function say(state: WorldState, id: string, key: string, own: Fills, lever = id): Said {
  const fills: Fills = [...own, ['town', state.settings.townName]];
  const day = lineOf(state, key)?.day ?? tableDay(state.tick);
  const hash = cyrb128(key)[0] | 0;
  const solo = soloValley(state);
  const words = askWords.get(id);
  const wants = askWords.get(lever);
  const wanted = solo ? (words?.solo?.text ?? words?.text) : words?.text;
  const doing = solo ? (wants?.solo?.closes ?? wants?.closes) : wants?.closes;
  return {
    text: choose(wanted ?? [], fills, TABLE.most, (n) => roll(state, 'card-text', n, hash, day)),
    closes: choose(doing ?? [], fills, TABLE.mostCloses, (n) => roll(state, 'card-closes', n, hash, day)),
  };
}
