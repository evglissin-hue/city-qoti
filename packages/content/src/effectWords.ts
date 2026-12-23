// A town effect in plain words, for whatever is about to put one in force: the small print on a petition,
// the terms on a season's card. One row a key, so a rule and its line can never tell two stories.
import { PERCENT_EFFECTS, type EffectWhere, type TownEffect, type TownEffectKey } from './effects';

/** When an effect holds, if not always: a season (0 spring to 3 winter), a day of every season (1 to 6). */
export interface EffectWhen {
  season?: number;
  day?: number;
}

interface EffectWord {
  /** The line with more of it, and with less. {n} is the amount, with its percent sign; {where} where it holds. */
  more: string;
  less: string;
  /** More of it is better for the town (a mark on the line; what the players make of it is theirs). */
  good: boolean;
}

const WORDS: Record<TownEffectKey, EffectWord> = {
  arrivals: {
    more: '{n} more families come up the valley road',
    less: '{n} fewer families come up the valley road',
    good: true,
  },
  building: { more: 'builders work {n} faster', less: 'builders work {n} slower', good: true },
  candles: {
    more: 'the lanterns burn {n} more candles',
    less: 'the lanterns burn {n} fewer candles',
    good: false,
  },
  carting: { more: 'carts and barrows go {n} faster', less: 'carts and barrows go {n} slower', good: true },
  crops: { more: 'every crop comes on {n} faster', less: 'every crop comes on {n} slower', good: true },
  draw: { more: '{where} draw {n} more', less: '{where} draw {n} less', good: true },
  festival: { more: 'festivals score {n} higher', less: 'festivals score {n} lower', good: true },
  firewood: { more: 'homes burn {n} more firewood', less: 'homes burn {n} less firewood', good: false },
  friendship: { more: 'friendships grow {n} faster', less: 'friendships grow {n} slower', good: true },
  guests: { more: '{n} more guests at the inn', less: '{n} fewer guests at the inn', good: true },
  making: { more: 'workshops make {n} more', less: 'workshops make {n} less', good: true },
  mood: { more: "everybody's mood is {n} higher", less: "everybody's mood is {n} lower", good: true },
  noise: {
    more: 'streets and workshops are {n} louder',
    less: 'streets and workshops are {n} quieter',
    good: false,
  },
  prices: { more: 'prices swing {n} wider', less: 'prices swing {n} less', good: false },
  snow: { more: 'snow slows everybody {n} more', less: 'snow slows everybody {n} less', good: false },
  threat: { more: 'trouble gathers {n} faster', less: 'trouble gathers {n} slower', good: false },
  treats: {
    more: 'people want {n} more treats of an evening',
    less: 'people want {n} fewer treats of an evening',
    good: true,
  },
  trees: { more: 'saplings grow {n} faster', less: 'saplings grow {n} slower', good: true },
  upkeep: { more: "the town's upkeep is {n} dearer", less: "the town's upkeep is {n} cheaper", good: false },
  wildlife: {
    more: 'first sightings are {n} likelier',
    less: 'first sightings are {n} less likely',
    good: true,
  },
};

const HOSTS: Record<string, string> = { inn: 'inns', tavern: 'taverns', well: 'wells' };
const KINDS: Record<string, string> = {
  eat: 'places to eat',
  meet: 'squares and greens',
  play: 'places to play',
  sit: 'places to sit',
  view: 'places with a view',
  walk: 'streets and walks',
};
const SEASONS = ['in spring', 'in summer', 'in autumn', 'in winter'];
const DAYS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

function whereWords(w: EffectWhere | undefined): string {
  if (!w) return 'all places';
  if (w.host) return HOSTS[w.host] ?? w.host.split('-').join(' ');
  if (w.by) return w.by === 'water' ? 'places by the water' : 'places under an old tree';
  if (w.kind) return KINDS[w.kind] ?? 'places';
  return 'one place';
}

const PERCENT: ReadonlySet<TownEffectKey> = new Set(PERCENT_EFFECTS);

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Workshops make 5% less", "On the sixth day of a season friendships grow 40% faster". */
export function effectLine(e: TownEffect & EffectWhen): string {
  const w = WORDS[e.key];
  const n = `${Math.abs(e.n)}${PERCENT.has(e.key) ? '%' : ''}`;
  const line = (e.n >= 0 ? w.more : w.less).replace('{n}', n).replace('{where}', whereWords(e.where));
  const when =
    e.day !== undefined
      ? `on the ${DAYS[e.day - 1] ?? 'last'} day of a season `
      : e.season !== undefined
        ? `${SEASONS[e.season] ?? ''} `
        : '';
  return capital(`${when}${line}`);
}

/** Whether an effect is one the town would thank you for. */
export function effectIsGift(e: TownEffect): boolean {
  return e.n >= 0 === WORDS[e.key].good;
}
