// A hand of undertakings (docs/spec/23-two-at-the-table.md, 6): the deck. On the first morning of a
// season each side of the table is dealt four printed cards, keeps one and passes the rest across, three
// times round, and lays one of its three; the two laid are the season. A card is a season's terms, never a
// chore: one real change to how the town works with an edge you like and an edge you do not, one thing to
// bring off by the last evening, one thing left behind if you do.
//
// What a card bends is in `effects` (a number: content/effects.ts) and `terms` (more than a number: one
// reader each, in the system whose rule it is, through `seasonTerm`). What it asks of this town, how it is
// counted and what its season does by the hour is its own file in packages/sim/src/systems/hand/rules.
// Everything a card says is here, and every number: `n` holds each card's own.
//
// Words: {Season} and {season} are the season's name. The rest a rule fills with this town's own: {n} what
// it takes, {value} how it stands, {folk} a crowd's size, {place}, {name}. A card is read by one founder
// and by two, so none of them speaks to a pair. Ids are stored in saves and never change once shipped.
import type { TownEffect } from './effects';
import {
  askNicely,
  drySummer,
  earlyIce,
  ghost,
  hedges,
  lanternsOut,
  longStory,
  nobodyStands,
  openDoors,
  riversTurn,
  swarm,
  wedding,
  wetPaint,
} from './undertakingsHearth';
import {
  hillFair,
  honestPound,
  lastApples,
  nightMarket,
  nothingBoughtIn,
  noWheels,
  oldDebt,
  raiseTheRoof,
  sledgeRoad,
  soup,
  toolsDown,
  wager,
} from './undertakingsLedger';
import {
  bigPlant,
  dayOff,
  goose,
  homeAtTen,
  lamplightersHoliday,
  marrow,
  onePudding,
  oneRoof,
  parliament,
  passClosed,
  players,
  strongWind,
  twoEnds,
  writer,
} from './undertakingsTown';

export { laws, type Law } from './undertakingsTown';

/** The suits of the deck: every card is of two. Two cards that share one belong together. */
export type Suit =
  'drop' | 'road' | 'spoon' | 'feather' | 'moon' | 'leaf' | 'key' | 'hammer' | 'kite' | 'penny' | 'fiddle';

export interface SuitDef {
  id: Suit;
  /** "Two Spoons": what a pair of them is called. */
  many: string;
  /** What the suit is about, for whoever hovers it. */
  about: string;
}

/** The suits, in the order a hand is sorted. */
export const suits: readonly SuitDef[] = [
  { id: 'drop', many: 'Drops', about: 'the river, the wells and the weather' },
  { id: 'road', many: 'Roads', about: 'strangers, and what goes up and down the hill' },
  { id: 'spoon', many: 'Spoons', about: 'suppers' },
  { id: 'feather', many: 'Feathers', about: 'peace and quiet' },
  { id: 'moon', many: 'Moons', about: 'the hours after the lamps are lit' },
  { id: 'leaf', many: 'Leaves', about: 'whatever grows' },
  { id: 'key', many: 'Keys', about: 'neighbors and their doors' },
  { id: 'hammer', many: 'Hammers', about: 'work' },
  { id: 'kite', many: 'Kites', about: 'the young, and the young at heart' },
  { id: 'penny', many: 'Pennies', about: 'money, and the lack of it' },
  { id: 'fiddle', many: 'Fiddles', about: 'music and showing off' },
];

/** The rules of its own a season can have in force: each has one reader (`seasonTerm`). */
export type SeasonTerm =
  /** The lodges fell nothing: they plant. */
  | 'axes-hung-up'
  /** The carrier buys nothing for the town. */
  | 'empty-cart'
  /** A gale every day of it. */
  | 'gale'
  /** An evening at a friend's draws as a good place does. */
  | 'latch-up'
  /** Evenings run an hour later and work begins an hour later. */
  | 'late-nights'
  /** Four wishes a morning, kept two days. */
  | 'many-wishes'
  /** Nobody lights a lamp. */
  | 'no-lamps'
  /** No rain and no storm. */
  | 'no-rain'
  /** No standing room anywhere. */
  | 'no-standing'
  /** Carts stay in their sheds. */
  | 'no-wheels'
  /** One mouth in four is fed out of the pot, and every breakfast is the same. */
  | 'one-pot'
  /** Only the lamps by somebody's door are lit. */
  | 'own-lamps'
  /** A light purse pays half, a heavy one half again. */
  | 'pay-by-purse'
  /** The valley road is shut whatever the weather. */
  | 'pass-shut'
  /** The valley road stays open whatever the weather. */
  | 'pass-open'
  /** Nobody works at all today. */
  | 'day-off'
  /** The sky has something on: folk walk twice as far for it, and nowhere is as good as the dark. */
  | 'star-gazing'
  /** Work stops at four for everybody. */
  | 'tools-down'
  /** Couples come sooner, and every wedding waits for the festival. */
  | 'wedding-season'
  /** The nets come up half as full again. */
  | 'good-fishing'
  /** The orchards give double, and what is left at midnight goes over. */
  | 'windfall'
  /** The road pays more for the first of a kind. */
  | 'first-of-a-kind';

/** Something a card leaves behind, when it is brought off. The first that the town has not got is the one. */
export type Leaving =
  /** Pieces of the decor shelf opened for good: the first still locked. */
  | { kind: 'piece'; ids: readonly string[] }
  /** Goods in the stores. */
  | { kind: 'goods'; good: string; n: number }
  /** Coins, from outside. */
  | { kind: 'coins'; n: number }
  /** A heart from up to `most` people the rule names. */
  | { kind: 'hearts'; most: number }
  /** A memory at the place or places the rule names (a content memory kind). */
  | { kind: 'memory'; memory: string }
  /** Somebody who came for the season stays, when there is a home for them. */
  | { kind: 'stays' }
  /** A page of the Pattern Book nobody had a hint of. */
  | { kind: 'page' };

export interface UndertakingDef {
  id: string;
  name: string;
  /** A season's name is made of two cards: one gives the front half, the other the back. */
  lead: string;
  tail: string;
  /** What it is called after an "and", when the two do not belong together. */
  thing: string;
  /** Seasons it fits, 0 spring to 3 winter. */
  seasons: readonly (0 | 1 | 2 | 3)[];
  /** Whose work it leans on. */
  lane: 'hearth' | 'ledger' | 'both';
  suits: readonly [Suit, Suit];
  /** The line under the painting. */
  says: string;
  /** What you will like about it, and what you will not. */
  edge: string;
  snag: string;
  /** What is undertaken, how the count reads, and what would help. */
  ask: string;
  count: string;
  how: string;
  /**
   * What it leaves behind, as printed on the card: a line for each thing it can be, in the order of
   * `leaves` (a `piece` counts once for each of its ids). A last line over is for a town that has them all.
   */
  left: readonly string[];
  leaves: readonly Leaving[];
  /** Renown for bringing it off. */
  renown: number;
  /** What it bends for the whole season. */
  effects: readonly TownEffect[];
  terms: readonly SeasonTerm[];
  /** Fewer is better: brought off while the count is at or under what it takes. */
  fewer?: true;
  /** Hard on a town whose people are not looking: whoever plays an empty chair never lays it. */
  rough?: true;
  /** Its own numbers, by name (tune). */
  n: Readonly<Record<string, number>>;
  /** The Chronicle, when it was brought off and when it was not. */
  kept: readonly [string, string];
  missed: readonly [string, string];
  /** Somebody across the table: why they passed it, and why they laid it. */
  passed: readonly [string, string];
  laid: string;
}

/** The draft's numbers, and what every card shares. */
export const HAND = {
  /** The hour of the season's first day the hand is dealt. */
  dealHour: 6,
  /** Cards to a side. */
  cards: 4,
  /** Rounds of keep one, pass the rest. */
  rounds: 3,
  /** The day of the season, and the hour of it, a stand-in takes the chair of whoever is not here. */
  waitDay: 2,
  waitHour: 6,
  /** And the hour of that day everything still unchosen is chosen. */
  lastHour: 12,
  /** Seasons a card that was played stays in the drawer. */
  rest: 4,
  /** What a pairing makes of what both leave behind, in percent. */
  pairing: 150,
  /** The hour of the last day it is judged, after the festival. */
  judgeHour: 23,
  /** Seasons of the past that are kept. */
  past: 24,
  /** Evenings a crowd's record is taken over. */
  record: 6,
} as const;

/** The deck, one line each in id order. */
// prettier-ignore
export const undertakings: readonly UndertakingDef[] = [
  askNicely,
  bigPlant,
  dayOff,
  drySummer,
  earlyIce,
  ghost,
  goose,
  hedges,
  hillFair,
  homeAtTen,
  honestPound,
  lamplightersHoliday,
  lanternsOut,
  lastApples,
  longStory,
  marrow,
  nightMarket,
  noWheels,
  nobodyStands,
  nothingBoughtIn,
  oldDebt,
  onePudding,
  oneRoof,
  openDoors,
  parliament,
  passClosed,
  players,
  raiseTheRoof,
  riversTurn,
  sledgeRoad,
  soup,
  strongWind,
  swarm,
  toolsDown,
  twoEnds,
  wager,
  wedding,
  wetPaint,
  writer,
];

export const undertakingById: ReadonlyMap<string, UndertakingDef> = new Map(
  undertakings.map((u) => [u.id, u]),
);

export const suitById: ReadonlyMap<string, SuitDef> = new Map(suits.map((s) => [s.id, s]));
