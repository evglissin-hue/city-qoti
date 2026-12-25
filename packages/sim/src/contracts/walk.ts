// Contracts: the evening walk (docs/spec/23-two-at-the-table.md, 3). A way laid together, two figures
// strolling it side by side (where they are is a pure function of the way and the tick, so both screens
// agree and nothing is sent while they walk), three sights each, and what was noticed. Every number is
// in content (`WALK`, `sights`). Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';
import type { AskRef, AskTool } from './table';

/** A point put down while the way is being laid, and whose it is. */
export interface WalkPoint {
  tile: number;
  seat: SeatId;
}

/** 'way': being laid. 'out': under way. 'sat': sitting (or standing about) at the end of it. */
export type WalkStage = 'way' | 'out' | 'sat';

/** Whose work a sight is: the Hearth's or the Ledger's. */
export type SightLane = 'hearth' | 'ledger';

/** Somebody out on the walk, and the step of the way they came in at. */
export interface Walker {
  seat: SeatId;
  from: number;
}

/**
 * Something there is to notice along the way: really there, in the state. Written down as the walk comes
 * to it, so that both screens, and a seat that joins half way, see the same ones in the same words.
 */
export interface Sight {
  /** A content sight id. */
  kind: string;
  lane: SightLane;
  /** Where it is. */
  tile: number;
  /** The step of the way that is nearest to it. */
  at: number;
  /** What it is about: a PlaceId, `building:<id>`, `street:<id>`, `resident:<id>` or `tile:<tile>`. */
  subject: string;
  /** What is seen and what would put it right, as they were written that evening. */
  text: string;
  closes: string;
  /** The resident it concerns (who says so when it is put right), or 0. */
  who: EntityId;
  /** What the rule counts from (visitors, charm, noise) when it needs to know. */
  n?: number;
  /** What the card lights and goes to in the morning, and the tool that would do it. */
  ref?: AskRef;
  take?: AskTool;
}

export interface Walk {
  /** Day index. */
  day: number;
  stage: WalkStage;
  points: WalkPoint[];
  /** The way through the points, tile by tile in walking order (empty until it has two points that meet). */
  way: number[];
  /** The tick of the first step, and the tick they sat down; -1 before. */
  since: number;
  sat: number;
  /** The seats out on it (or with a coat on, before it sets off), sorted by seat. */
  walkers: Walker[];
  /** Everybody who has been out on it, though they may have gone home since, sorted. */
  went: SeatId[];
  /** The resident who came along (a solo founder, or a partner away). */
  companion?: EntityId;
  /** The place at the end of the way with a seat for them (its PlaceId), and the piece they sit on. */
  end?: string;
  seat?: EntityId;
  /** What there is to notice, in walking order (empty until it sets off). */
  sights: Sight[];
  /** Everything noticed on the last walk was put right: the street comes out for this one. */
  lap?: true;
}

/** Something noticed on a walk, until it is put right or let go. */
export interface Noticed extends Sight {
  id: number;
  /** Who noticed it: a seat, or -1 for the resident who came along. */
  by: SeatId | -1;
  /** Day index it was noticed. */
  day: number;
  /** The next entity id as it was: a piece with that id or a later one was put down since. */
  from: EntityId;
  /** Put right: the day index and the seats whose doing it was (none when the town did it by itself). */
  done?: { day: number; by: SeatId[] };
}

/** How a walk ended. */
export type WalkEnd = 'home' | 'nine' | 'storm' | 'bell' | 'way';

/** A walk that is over, for the edition, the usual way and the next morning's card. */
export interface WalkRecord {
  day: number;
  /** The points it was laid by, and the way as it was walked. */
  points: number[];
  way: number[];
  /** The step they got to. */
  got: number;
  walkers: SeatId[];
  /** Who came along, by name. */
  companion?: string;
  noticed: number;
  /** The place they sat down at, by name. */
  end?: string;
  /** Why it was over. */
  why: WalkEnd;
  lap?: true;
}

export interface WalkState {
  now: Walk | null;
  last: WalkRecord | null;
  /** What was noticed and not yet let go, sorted by id. */
  noticed: Noticed[];
  /** The next id. */
  next: number;
  /** Walks taken and sights put right, ever. */
  walks: number;
  putRight: number;
  /** Who wrote to the two of you about it (a resident, or 0: the clerk, or no need of a letter); -1 before. */
  told: EntityId;
}

/** A place the way goes by, by name, at the step that is nearest to it. */
export interface WalkPass {
  id: string;
  name: string;
  at: number;
}

/** `walk.updated` and the snapshot's walk. */
export interface WalkView {
  now: Walk | null;
  last: WalkRecord | null;
  noticed: Noticed[];
  walks: number;
  putRight: number;
  /** The places the way goes by, in walking order (while there is a way). */
  passes: WalkPass[];
  /** The name of the place at the end of it with a seat for them. */
  endName?: string;
  /** Who would come along were a seat to set off now with nobody beside it, by name. */
  lends?: { id: EntityId; name: string };
}
