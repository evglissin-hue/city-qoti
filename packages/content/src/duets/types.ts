// What each of the things that take two is made of, in words (docs/spec/23-two-at-the-table.md, 8).

/** What an act is called, how it is offered, and what is said of it after. */
export interface DuetDef {
  id: string;
  /** On its tag and its plaque: "Raise the frame". */
  name: string;
  /** The plaque's own line, over the names: "This frame was raised by". */
  plaque: string;
  /** On the tag at the spot: what is lying there, in a line, and what it asks. */
  here: readonly string[];
  /** How one goes about it, in a line. */
  how: string;
  /** The hand's button: "Take a rope". */
  take: string;
  /** What the partner reads when a hand is on it already. */
  invite: readonly string[];
  /** The town's news when its moment comes, and when it comes to a town where that moment is long past. */
  news: readonly string[];
  late?: readonly string[];
  /** The hours of the day it can be done in, from the first to before the last, and the seasons (all, when none is named). */
  hours: readonly [from: number, to: number];
  seasons?: readonly number[];
  /** What the tag says at any other time. */
  notNow: string;
  /** The card's line: what is there, and what would do it. */
  ask: readonly string[];
  closes: { pair: readonly string[]; solo: readonly string[] };
  /** What people say about it afterward, for the plaque and the round. {years}: "three years". */
  said: readonly string[];
}

/**
 * How a place remembers one: a memory kind's row as the keepsakes have them. {who} and {other} are the two
 * whose hands they were, {thing} what it was done to, {n} the number it took, {when} the season and the year.
 */
export interface DuetMemory {
  kind: string;
  weight: number;
  /** The small thing left on the spot, by its shape, and what a label on it would say. */
  keepsake: 'braid' | 'cork' | 'flower' | 'paper' | 'ribbon' | 'rope';
  leaves: string;
  says: readonly string[];
  /** How somebody who was there tells it, by temper. */
  tells: { gruff: string; warm: string; quiet: string };
  /** And how whoever lent a hand does. */
  mine: { gruff: string; warm: string; quiet: string };
}
