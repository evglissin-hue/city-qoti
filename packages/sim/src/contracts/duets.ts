// Contracts: things that take two (docs/spec/23-two-at-the-table.md, 8). An act both seats do at the same
// moment, once in a valley's life, with a plaque and a date. It keeps a clock of its own, a count a turn
// (a tenth of a second) from the moment both hands are on it, so the beat is the same at noon, in the slow
// of the evening and on both screens; a hand's word carries the count its own screen stood at, so a relay
// half an ocean away costs nobody a heave. Every number is in content (`DUETS`). Save version 15 adds the
// slice, empty.
import type { EntityId, SeatId } from './ids';

/** A hand on the act: a seat, -1 for the resident who lent theirs, null while it is free. */
export type DuetHand = SeatId | -1 | null;

/** What a hand did: the count it did it on, by its own screen, and what (the act says what the number is). */
export type DuetWord = [count: number, value: number];

/** How a beat came out: both hands dead on it, both near enough, one too soon or too late, or nobody's. */
export type DuetWhy = 'true' | 'good' | 'early' | 'late' | 'none';

/** The last beat, as it was judged. */
export interface DuetStroke {
  /** The count it was judged on. */
  count: number;
  why: DuetWhy;
  /** Whose it was when it did not land: a hand, or 2 for both. */
  hand?: 0 | 1 | 2;
  /** How far from the beat each hand was, in counts (before it, less than nothing); null for one that never spoke. */
  off: [number | null, number | null];
}

export interface Duet {
  /** A content duet id. */
  act: string;
  /** Where it happens, and the building it is done to (0 with none). */
  tile: number;
  subject: EntityId;
  hands: [DuetHand, DuetHand];
  /** The resident who lent a hand, or 0. */
  helper: EntityId;
  /**
   * Counts since both hands were on it, while the clock runs and nobody has dropped; -1 while a hand is
   * still wanted. Every beat is judged in these.
   */
  count: number;
  /** The turn `count` was true at, so a screen can carry it on between two updates. */
  turn: number;
  /** Beats landed, how many it takes, and beats missed (each costs a laugh). */
  beat: number;
  beats: number;
  missed: number;
  /** The count the present call falls due, or the end of it once every beat has landed; -1 between two. */
  call: number;
  /** What each hand has said to the present call. */
  said: [DuetWord | null, DuetWord | null];
  struck: DuetStroke | null;
  /** Turns a hand's own seat has been gone: everything holds, and then somebody takes it. */
  slack: number;
  /** Calls in a row that nobody answered. */
  idle: number;
  /** What the act keeps of its own (which call it is, the phrase to ring back, how far it leans). */
  data: number[];
  /** Who or what it is done with, in its own order (the foreman, the lamps along the way). */
  things: number[];
}

/** An act done: its plaque, its date and whose hands. */
export interface DuetDone {
  act: string;
  /** Day index. */
  day: number;
  /** The seats whose hands they were, first hand first. */
  seats: SeatId[];
  /** The resident who lent the other hand, by name. */
  helper?: string;
  /** Where, the building it was done to (0 with none), and what that is in words ("the village sign"). */
  tile: number;
  subject: EntityId;
  thing?: string;
  missed: number;
  /** Tenths of a second it took. */
  took: number;
  /** The plaque (a decor id), while it stands. */
  plaque?: EntityId;
  /** The Chronicle's entry, whose picture it keeps. */
  entry?: EntityId;
  /**
   * What an act left that is its own. The bells: the last phrase of it, a pair a note, the bell (1 the big one)
   * and the counts since the first, which the tower rings of an evening from then on. The bridge: how much of
   * each hand's loop is in the bow, of a hundred, for the one on the plate is the one they tied.
   */
  kept?: number[];
}

/** An act whose moment has come: the act, the day index it came, where, and what it is done to. */
export type DuetReady = [act: string, day: number, tile: number, subject: EntityId];

export interface DuetsState {
  now: Duet | null;
  /** The last act as its last beat left it, so both screens can see it out. */
  over: Duet | null;
  /** Sorted by act. */
  ready: DuetReady[];
  /** Oldest first. */
  done: DuetDone[];
  /** Moments that have come, ever: the first brings a letter. */
  came: number;
}

/** `duets.updated` and the snapshot's duets. */
export interface DuetsView extends Omit<DuetsState, 'came'> {
  /** Who would lend the other hand today. */
  lender: { id: EntityId; name: string } | null;
}
