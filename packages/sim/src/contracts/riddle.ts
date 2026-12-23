// Contracts: the season's riddle (docs/spec/23-two-at-the-table.md, 4). Something true and slightly odd
// goes on: one resident really gets up and does it. Half the clues are numbers and half are sights, a
// half to a seat; together they leave one person. Every number is in content (`RIDDLE`, `riddles`).
// Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';
import type { AskRef } from './table';

/** Which half a clue belongs to: the books' numbers, or what is seen and said about town. */
export type RiddleHalf = 'numbers' | 'sights';

export interface RiddleClue {
  /** Its place in the riddle's list, from 1. */
  id: number;
  half: RiddleHalf;
  /** A content clue kind. */
  kind: string;
  /** The day index it can first be found. */
  from: number;
  /** What it says, once found. True when it was written. */
  text: string;
  /** Where it is found. */
  ref?: AskRef;
  /** The suspects it leaves standing, sorted by id. */
  leaves: EntityId[];
  found?: { seat: SeatId; tick: number };
}

/** 'open': being puzzled at. 'named': the right one, waiting on the choice. 'settled' and 'stopped': over. */
export type RiddleStage = 'open' | 'named' | 'settled' | 'stopped';
export type RiddleAnswer = 'tell' | 'keep';

export interface Riddle {
  /** A content riddle id. */
  id: string;
  /** Absolute season index, and the day index it opened. */
  season: number;
  opened: number;
  /** Who it is, and who it is for when it is for somebody (0 with nobody). */
  culprit: EntityId;
  other: EntityId;
  /** Where it happens (a tile). */
  tile: number;
  /** Who could have done it, sorted by id. */
  suspects: EntityId[];
  /** The half each seat holds, sorted by seat (a solo founder holds both). */
  halves: [seat: SeatId, half: RiddleHalf][];
  /** Sorted by id. */
  clues: RiddleClue[];
  /** The day indexes whose night the errand is run on, sorted. */
  nights: number[];
  /** Who was asked, when, by whom, and what they said to it. */
  asked: { who: EntityId; day: number; by: SeatId; says: string }[];
  stage: RiddleStage;
  /** The hands on the choice, sorted by seat. */
  hands: [seat: SeatId, answer: RiddleAnswer][];
  answer?: RiddleAnswer;
}

/** A riddle that is over. */
export interface RiddleRecord {
  id: string;
  season: number;
  /** Who it was, by name, once known. */
  who?: string;
  answer?: RiddleAnswer;
}

export interface RiddleState {
  now: Riddle | null;
  /** Oldest first. */
  past: RiddleRecord[];
  /** Secrets kept and not yet paid back: who, which riddle, and the day index from which they may, sorted by id. */
  owed: { who: EntityId; riddle: string; from: number }[];
}

/** `riddle.updated` and the snapshot's riddle. The board shows a seat its own half and counts the other. */
export interface RiddleView {
  now: Riddle | null;
  past: RiddleRecord[];
}
