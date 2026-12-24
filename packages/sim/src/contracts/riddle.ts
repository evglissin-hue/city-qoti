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
  /** The day index it can first be found: until then it is a plan, and says nothing. */
  from: number;
  /** What it says, once found. True when it was written (the morning it was dealt); empty before that. */
  text: string;
  /** Where it is found. */
  ref?: AskRef;
  /** The suspects it leaves standing, sorted by id. */
  leaves: EntityId[];
  /** Who found it, and when; `by` names whoever brought it in for a partner who was away. */
  found?: { seat: SeatId; tick: number; by?: string };
}

/** 'open': being puzzled at. 'named': the right one, waiting on the choice. 'settled' and 'stopped': over. */
export type RiddleStage = 'open' | 'named' | 'settled' | 'stopped';
export type RiddleAnswer = 'tell' | 'keep';

/** Why a night was missed: the weather, trouble in the town, no way there, nothing there to do it to, or nobody up. */
export type RiddleSkip = 'weather' | 'trouble' | 'way' | 'nothing' | 'asleep';

/** A night of the errand, as it went. */
export interface RiddleNight {
  /** The day index the night began on: the errand is in the small hours after it. */
  night: number;
  /** Ticks they left the house, did it and were in again; -1 for what has not happened, or never did. */
  out: number;
  did: number;
  home: number;
  /** When a loaf was put down on the step it was for, on the way back. */
  left?: number;
  skipped?: RiddleSkip;
}

/** The errand of the night: planned an hour or so before they go, then under way until they are in again. */
export interface RiddleErrand {
  night: number;
  /** The tick they set out (their window is lit a little before it). */
  start: number;
  /** The stops: [tile, ticks they stay], in order, and which of them it is done at. After the last they go home. */
  legs: [tile: number, stay: number][];
  at: number;
  /** The stop they are bound for or stand at: -1 before they set out, `legs.length` on the way home. */
  leg: number;
  /** The tick they got to it, or -1 on the way. */
  since: number;
}

export interface Riddle {
  /** A content riddle id, and which of its reasons is the true one. */
  id: string;
  reason: string;
  /** Absolute season index. */
  season: number;
  /** The day index its question went up, the morning after the first night of it; -1 before that. */
  opened: number;
  /** Who it is, and who it is for when it is for somebody (0 with nobody). */
  culprit: EntityId;
  other: EntityId;
  /** Where it happens (a tile), and what it is done to (a store, an empty house, a fence: 0 for none). */
  tile: number;
  thing: EntityId;
  /** The names in it, as they stood when it began: what its page and its lines are filled with. */
  words: [name: string, value: string][];
  /** Who could have done it, sorted by id. */
  suspects: EntityId[];
  /** The half each seat holds, sorted by seat (a solo founder holds both). */
  halves: [seat: SeatId, half: RiddleHalf][];
  /** Sorted by id. */
  clues: RiddleClue[];
  /** The day indexes whose night the errand is run on, sorted; and how each went, oldest first. */
  nights: number[];
  been: RiddleNight[];
  /** The errand under way, or null. */
  out: RiddleErrand | null;
  /** Who was asked, when, by whom, what they said to it, and who that leaves standing. */
  asked: {
    who: EntityId;
    day: number;
    by: SeatId;
    says: string;
    leaves: EntityId[];
    /** The clue kind of what else they said, when they said something. */
    kind?: string;
  }[];
  /** Who each seat has crossed out in pencil, sorted by seat, then resident. */
  crossed: [seat: SeatId, who: EntityId][];
  stage: RiddleStage;
  /** The hands on the choice, sorted by seat. */
  hands: [seat: SeatId, answer: RiddleAnswer][];
  /** Who lent the second hand, when the other seat was away or there is none. */
  lent?: string;
  answer?: RiddleAnswer;
}

/** A riddle that is over: enough of it to read its page again. */
export interface RiddleRecord {
  id: string;
  season: number;
  /** Who it was, by name, once known. */
  who?: string;
  answer?: RiddleAnswer;
  /** The day index it was over, and which of its reasons it was (absent for one nobody solved). */
  day?: number;
  reason?: string;
  words?: [name: string, value: string][];
  tile?: number;
}

export interface RiddleState {
  now: Riddle | null;
  /** Oldest first. */
  past: RiddleRecord[];
  /** Secrets kept and not yet paid back: who, which riddle, and the day index from which they may, sorted by id. */
  owed: { who: EntityId; riddle: string; from: number }[];
}

/** The page somebody tells you, once they are named (its paragraphs, filled). */
export interface RiddlePage {
  title: string;
  paragraphs: string[];
}

/** What there is of it to see on the ground now, whoever looks (the riddle's render layer draws it). */
export interface RiddleScene {
  /** A content riddle id, what is done and to what. */
  riddle: string;
  deed: string;
  tile: number;
  thing: EntityId;
  /** The ticks of the nights it was done, oldest first; and the nights (day indexes) it is still to be. */
  did: number[];
  nights: number[];
  /** The home whose window is lit before the errand and after it, and when they set out and came in (-1 still out). */
  home: EntityId;
  out: number;
  back: number;
  /** The step a loaf goes to (a tile), and the last time one was put down there. */
  to?: number;
  left?: number;
  /** Who is on the errand now (0 with nobody), and whether they stand at the spot. */
  who: EntityId;
  there: boolean;
  /** Whether they have in their hands what goes somewhere tonight: the flowers, the loaf. */
  has?: true;
  /** Told: the piece it left is up, and nothing more is drawn. */
  told?: true;
}

/** `riddle.updated` and the snapshot's riddle. The board shows a seat its own half and counts the other. */
export interface RiddleView {
  /** The riddle of the season once its question is up (absent while the first night is still ahead). */
  now: Riddle | null;
  past: RiddleRecord[];
  /** What there is to see of it, from the first night on. */
  scene?: RiddleScene;
  /** What is asked about it in town today, by how many nights it has been seen. */
  question?: string;
  /** The page of the one just named, or of the last one settled until the next opens. */
  page?: RiddlePage;
  /** How it ended: what the town did about it, what only the two of you know, or that it stopped. */
  end?: string;
  /** Who lends the second hand while the other seat is away (and its owner has not laid one). */
  lender?: { id: EntityId; name: string };
}
