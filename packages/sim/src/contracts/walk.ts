// Contracts: the evening walk (docs/spec/23-two-at-the-table.md, 3). A way laid together, two figures
// strolling it side by side (where they are is a pure function of the way and the tick, so both screens
// agree and nothing is sent while they walk), three sights each, and what was noticed. Every number is
// in content (`WALK`, `sights`). Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';

/** A point put down while the way is being laid, and whose it is. */
export interface WalkPoint {
  tile: number;
  seat: SeatId;
}

/** 'way': being laid. 'out': under way. 'sat': sitting at the end of it. */
export type WalkStage = 'way' | 'out' | 'sat';

export interface Walk {
  /** Day index. */
  day: number;
  stage: WalkStage;
  points: WalkPoint[];
  /** The way through the points, tile by tile in walking order (empty until it has two points that meet). */
  way: number[];
  /** The tick it set off, and the tick they sat down; -1 before. */
  since: number;
  sat: number;
  /** The seats out on it, sorted by seat, with the step of the way each came in at. */
  walkers: { seat: SeatId; from: number }[];
  /** The resident who came along (a solo founder, or a partner away). */
  companion?: EntityId;
  /** The place at the end of the way with a seat for them (its PlaceId). */
  end?: string;
  /** Everything noticed on the last walk was put right: the street comes out for this one. */
  lap?: true;
}

/** Something noticed on a walk, until it is put right or let go. */
export interface Noticed {
  id: number;
  /** A content sight id. */
  kind: string;
  lane: 'hearth' | 'ledger';
  tile: number;
  /** What it is about: a PlaceId, `building:<id>`, `street:<id>`, `resident:<id>` or `tile:<tile>`. */
  subject: string;
  /** Who noticed it: a seat, or -1 for the resident who came along. */
  by: SeatId | -1;
  /** Day index it was noticed. */
  day: number;
  /** What was seen and what would put it right, as they were written that evening. */
  text: string;
  closes: string;
  /** The resident it concerned (who says so when it is put right), or 0. */
  who: EntityId;
  /** What the rule counts from (visitors, charm, seats) when it needs to know. */
  n?: number;
  /** Put right: the day index and the seats whose doing it was. */
  done?: { day: number; by: SeatId[] };
}

/** A walk that is over, for the edition, the usual way and the next morning's card. */
export interface WalkRecord {
  day: number;
  way: number[];
  walkers: SeatId[];
  /** Who came along, by name. */
  companion?: string;
  noticed: number;
  /** The place they sat down at, by name. */
  end?: string;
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
}

/** Something there is to notice along the way under way (`sightsAlong`): really there, in the state. */
export interface SightView {
  kind: string;
  lane: 'hearth' | 'ledger';
  tile: number;
  subject: string;
  text: string;
}

/** `walk.updated` and the snapshot's walk. */
export interface WalkView {
  now: Walk | null;
  last: WalkRecord | null;
  noticed: Noticed[];
  /** What there is to notice on the walk under way, in walking order (empty otherwise). */
  sights: SightView[];
  walks: number;
  putRight: number;
}
