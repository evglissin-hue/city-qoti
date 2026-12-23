// Contracts: the town meeting (docs/spec/23-two-at-the-table.md, 5). Two residents bring opposite
// petitions once a season; each seat is dealt a side to argue and lays a hand on a side; two hands on
// one side seal it, and it is the custom for good. What a custom bends is content's (`TownEffect`).
// Every number is in content (`MEETING`, `petitions`). Save version 15 adds the slice, empty.
import type { BetweenId, Temper } from '@qoti/content';
import type { EntityId, SeatId } from './ids';

/** Words a petition's sentences are filled with ("street": "Mill Lane"), kept from the day it was posted. */
export type MeetingWords = [name: string, value: string][];

/** A side of the petition on the table. */
export interface MeetingSide {
  /** The content custom it would make. */
  custom: string;
  /** Who brings it. */
  by: EntityId;
  /** Their name, and how they talk: they may have moved away before it is settled. */
  name: string;
  temper: Temper;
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
  /** The side each seat is dealt to argue, sorted by seat; nobody is dealt one in a valley of one seat. */
  dealt: [seat: SeatId, side: 0 | 1][];
  /** The hands on the table, sorted by seat. */
  hands: [seat: SeatId, side: 0 | 1][];
  /** What its sentences are filled with, when it is about a spot. */
  words: MeetingWords;
  /** The spot (the oak, the lane): a tile index. */
  tile?: number;
  /** How the two who bring it stand to each other, and the steps between their doors. */
  between?: { kind: BetweenId; n: number };
  /** Times it was put off before this, and the day index it first went up. Absent the first time. */
  again?: { times: number; since: number };
}

/** A petition settled: a custom the town keeps for good. */
export interface SettledCustom {
  /** The content custom and the petition it came from. */
  id: string;
  petition: string;
  /** Day index it was sealed. */
  day: number;
  /** Who asked for it and who asked for the other, by name, and by id while they live here. */
  by: string;
  against: string;
  people: [by: EntityId, against: EntityId];
  /** The seats whose hands were on it. */
  seats: SeatId[];
  /** Who lent the second hand, when a partner had been gone too long to ask. */
  lent?: string;
  words: MeetingWords;
  tile?: number;
}

/** A petition nobody settled, waiting for the next season. */
export interface PetitionBack {
  petition: string;
  people: [EntityId, EntityId];
  times: number;
  /** The day index it first went up. */
  since: number;
  tile?: number;
}

export interface MeetingState {
  now: Meeting | null;
  /** Oldest first. */
  settled: SettledCustom[];
  /** Petitions settled, sorted: none comes twice. */
  heard: string[];
  /** The one that was put off last season, first in line for this one. */
  back: PetitionBack | null;
  /**
   * The last one settled, as it lay when the hands met: both sheets, both briefs and the hands. Kept until
   * the next one goes up, so that whoever was away can come in and see the seal. Absent before the first.
   */
  last?: Meeting;
}

/** `meeting.updated` and the snapshot's meeting. */
export interface MeetingView {
  now: Meeting | null;
  settled: SettledCustom[];
  /** The last one settled, as it lay when the hands met, until the next goes up. */
  last?: Meeting;
  /** It can be settled now: its hour has come and its last day has not gone. */
  open: boolean;
  /** The other seat has been gone since the petition first went up: who lends the second hand. */
  lender?: { id: EntityId; name: string };
}
