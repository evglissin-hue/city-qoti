// Things that take two (docs/spec/23-two-at-the-table.md, 8): the numbers every act is judged by and every
// word that is said while hands are on it, before and after. Times are in counts, a tenth of a second each
// (the act keeps its own clock: contracts/duets.ts).
//
// Placeholders: {who} and {other} the two whose hands they are (a founder's name, or the given name of the
// resident who lent one), {helper} that resident's whole name, {thing} what it is done to ("the village
// sign"), {foreman} who calls it, {town}, {n} a number. A line that would speak of two founders to a
// founder alone has a `solo` wording. Nobody's kind is named, and nobody shouts.
import { bellsDuet, bellsMemory } from './bells';
import { bridgeDuet, bridgeMemory } from './bridge';
import { frameDuet, frameMemory } from './frame';
import { lampsDuet, lampsMemory } from './lamps';
import { oakDuet, oakMemory } from './oak';
import type { DuetDef, DuetMemory } from './types';

export * from './bells';
export * from './bridge';
export * from './frame';
export * from './lamps';
export * from './oak';
export type { DuetDef, DuetMemory } from './types';

export const DUETS = {
  /** A hand is on the beat this many counts either side of it: a second and a bit from end to end. */
  window: 6,
  /** And dead on it this near. */
  true: 2,
  /** A hand's word is judged by the count on its own screen, this far back at most: the longest wire. */
  lag: 12,
  /** From the second hand on it to the first word of the first call: the camera comes down. */
  settle: 36,
  /** From the last beat to the end of it: everybody stands back and looks. */
  close: 46,
  /** Turns everything holds for a founder who has dropped, before somebody takes the hand. */
  slack: 60,
  /** Calls in a row nobody answers before everybody goes home. It keeps. */
  idle: 5,
  /** The hand a resident lends is late one time in this many. */
  late: 8,
  /** Days between one moment and the next, but for a moment that passes by itself. */
  apart: 2,
  /** Tiles round the spot a plaque looks for room in, and how far where there is none so near. */
  plaqueReach: 4,
  plaqueFar: 10,
  /** Days the card leaves it alone once it was put away: it keeps, so it can be asked again. */
  askRest: 4,
} as const;

// --- All of them -----------------------------------------------------------------------------------------

// prettier-ignore
export const duets: readonly DuetDef[] = [
  bellsDuet,
  bridgeDuet,
  frameDuet,
  lampsDuet,
  oakDuet,
];

export const duetById: ReadonlyMap<string, DuetDef> = new Map(duets.map((d) => [d.id, d]));

/** What is said of any of them. */
export const duetWords = {
  /** The letter with the first moment a valley ever has. */
  letter: {
    pair: 'There are a few things in the life of a town that one pair of hands cannot do. You will know them when you see them: there will be two of something lying about. Take one, and the other will be told. It keeps, so nobody need run. When it is done we put up a small plate with the names on it, and then for some years people lean on it. {name}',
    solo: 'There are a few things in the life of a town that one pair of hands cannot do. You will know them when you see them: there will be two of something lying about. Take one, and I or somebody like me will take the other. It keeps, so nobody need run. When it is done we put up a small plate with the names on it, and then for some years people lean on it. {name}',
    nobody: 'The Town Hall',
  },
  /** One of them let go. */
  letGo: ['{who} let go. It keeps.', '{who} put it down for now. It will still be here.'],
  /** Everybody went home. */
  idle: ['Everybody has gone home for their supper. It keeps.'],
  /** Something else came up: the bell, a flood, the thing itself gone. */
  broken: ['That will have to wait. It keeps.'],
  /** A founder dropped, and somebody took the hand. */
  stoodIn: ['{helper} has taken the other end.'],
} as const;

/** What a place remembers of them, a kind each (docs/spec/23-two-at-the-table.md, 2). */
export const duetMemories: readonly DuetMemory[] = [
  bellsMemory,
  bridgeMemory,
  frameMemory,
  lampsMemory,
  oakMemory,
];
