// Contracts: things that take two (docs/spec/23-two-at-the-table.md, 8). An act both seats do at the same
// moment, once in a valley's life, with a plaque and a date. Beats are judged in ticks, in the sim, so
// both screens see the same heave. Every number is in content (`DUET`, `duets`). Save version 15 adds the
// slice, empty.
import type { EntityId, SeatId } from './ids';

/** A hand on the act: a seat, -1 for the resident who took the other, null while it is free. */
export type DuetHand = SeatId | -1 | null;

export interface Duet {
  /** A content duet id. */
  act: string;
  /** Where it happens, and the building or piece it is done to (0 with none). */
  tile: number;
  subject: EntityId;
  /** The tick both hands were on it; -1 while one is still wanted. */
  since: number;
  hands: [DuetHand, DuetHand];
  /** The resident who took the other hand, or 0. */
  helper: EntityId;
  /** Beats landed, and how many it takes. */
  beat: number;
  beats: number;
  /** Beats missed (each costs a laugh). */
  missed: number;
  /** The tick the present call began, and what each hand last did in answer to it: [tick, value], or null. */
  call: number;
  said: [[tick: number, value: number] | null, [tick: number, value: number] | null];
  /** What the act keeps of its own (the phrase to ring back, the lamps lit from each end). */
  data: number[];
}

/** An act done: its plaque, its date and whose hands. */
export interface DuetDone {
  act: string;
  /** Day index. */
  day: number;
  seats: SeatId[];
  /** The resident who took the other hand, by name. */
  helper?: string;
  tile: number;
  /** The plaque (a decor id), while it stands. */
  plaque?: EntityId;
}

export interface DuetsState {
  now: Duet | null;
  /** Acts whose moment has come, sorted by act: [act, the day index it came, where, what it is done to]. */
  ready: [act: string, day: number, tile: number, subject: EntityId][];
  /** Oldest first. */
  done: DuetDone[];
}

/** `duets.updated` and the snapshot's duets. */
export interface DuetsView {
  now: Duet | null;
  ready: DuetsState['ready'];
  done: DuetDone[];
}
