// What one of the acts is to the machine (course.ts): when its moment comes, what a hand may do, how each
// count goes by, and what is different in town when it is done. One file an act in ./acts.
import type { Duet, DuetDone, EntityId, TickCtx, WorldState } from '../../contracts';
import type { HandIndex } from './hands';

/** Where an act's moment has come, and what it is done to. */
export interface Moment {
  tile: number;
  subject: EntityId;
}

/** What an act leaves behind, for its row, its plaque and the Chronicle. */
export interface Left {
  /** What it was done to, in words ("the village sign"). */
  thing?: string;
  /** Where the plaque would like to stand (tiles, fractional), and which way it faces (a decor rotation). */
  plaque: { x: number; z: number; rot: number };
  /** What the Chronicle's picture shows. */
  picture: { focus: [number, number]; radius: number };
  /** Words of its own for its page, beside the names. */
  words?: [string, string][];
  /** People in it beside the two (the foreman). */
  refs?: EntityId[];
}

export interface DuetAct {
  id: string;
  /** Where its moment has come, or null. Asked once an hour while it is neither done nor under way. */
  moment(state: WorldState): Moment | null;
  /** A moment that passes by itself (timber on the ground): it does not wait its turn. */
  passing?: true;
  /** Whether it can be begun at this hour. */
  open(state: WorldState): boolean;
  /** What it is done to, in words, for the tag and the news. */
  thing(state: WorldState, m: Moment): string;
  /** Both hands are on: lays out what it needs. `beats` is set here. */
  begin(state: WorldState, d: Duet): void;
  /** Whether a hand may do `n` now. */
  may(state: WorldState, d: Duet, hand: HandIndex, n: number): boolean;
  /** A hand did `n` at count `at` of its own screen. */
  does(state: WorldState, ctx: TickCtx, d: Duet, hand: HandIndex, n: number, at: number): void;
  /** A count has gone by. Returns true when there is something new to show. */
  tick(state: WorldState, ctx: TickCtx, d: Duet): boolean;
  /** What it is done to still stands. */
  stands(state: WorldState, d: Duet): boolean;
  /** It is done: makes it true in the town, and says what it leaves. */
  finish(state: WorldState, ctx: TickCtx, d: Duet): Left;
}

/** The done row of an act, or undefined. */
export function doneRow(state: WorldState, act: string): DuetDone | undefined {
  return state.duets.done.find((d) => d.act === act);
}
