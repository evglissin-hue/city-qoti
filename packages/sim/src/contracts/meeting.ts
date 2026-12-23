// Contracts: the town meeting (docs/spec/23-two-at-the-table.md, 5). Two residents bring opposite
// petitions once a season; each seat is dealt a side to argue and lays a hand on a side; two hands on
// one side seal it, and it is the custom for good. What a custom bends is content's (`TownEffect`).
// Every number is in content (`MEETING`, `petitions`). Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';

/** A side of the petition on the table. */
export interface MeetingSide {
  /** The content custom it would make. */
  custom: string;
  /** Who brings it. */
  by: EntityId;
  /** What they ask, as posted. */
  asks: string;
  /** Three facts from the town, with the numbers of the morning it was posted: the brief. */
  facts: string[];
}

export interface Meeting {
  /** A content petition id. */
  petition: string;
  /** Absolute season index. */
  season: number;
  /** Day indexes: posted, first heard (from the meeting's hour), and the last day it is heard. */
  posted: number;
  opens: number;
  closes: number;
  sides: [MeetingSide, MeetingSide];
  /** The side each seat is dealt to argue, sorted by seat. */
  dealt: [seat: SeatId, side: 0 | 1][];
  /** The hands on the table, sorted by seat. */
  hands: [seat: SeatId, side: 0 | 1][];
  /** What it is about, when it is about a spot (the oak, the lane). */
  tile?: number;
  subject?: string;
}

/** A petition settled: a custom the town keeps for good. */
export interface SettledCustom {
  /** The content custom and the petition it came from. */
  id: string;
  petition: string;
  /** Day index it was sealed. */
  day: number;
  /** Who asked for it and who asked for the other, by name. */
  by: string;
  against: string;
  seats: SeatId[];
  tile?: number;
}

export interface MeetingState {
  now: Meeting | null;
  /** Oldest first. */
  settled: SettledCustom[];
  /** Petitions heard, sorted: none comes twice. */
  heard: string[];
}

/** `meeting.updated` and the snapshot's meeting. */
export interface MeetingView {
  now: Meeting | null;
  settled: SettledCustom[];
  /** It can be settled now: its hour has come and its last day has not gone. */
  open: boolean;
}
