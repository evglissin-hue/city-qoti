// Contracts: a hand of undertakings (docs/spec/23-two-at-the-table.md, 6). A draft of three rounds
// across the table, one card laid down each and turned over together, and what the season is called for
// it. What a card bends is content's (`TownEffect`). Every number is in content (`HAND`,
// `undertakings`). Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';

/** Who sits at a side of the table: a seat, or -1 for the resident playing the other hand. */
export type Sitter = SeatId | -1;

/** Rounds 1 to 3 keep a card and pass the rest; round 4 lays one of the three kept face down. */
export type DraftRound = 1 | 2 | 3 | 4;

export interface Draft {
  /** The absolute season index it is for, and the day index it opened. */
  season: number;
  opened: number;
  round: DraftRound;
  sits: [Sitter, Sitter];
  /** The resident playing the other hand, or 0. */
  helper: EntityId;
  /** Content card ids in each hand now, and those each has kept. */
  hands: [string[], string[]];
  kept: [string[], string[]];
  /** What each has chosen this round, waiting for the other. */
  picked: [string | null, string | null];
  /** Why the helper passed what they passed, in their words. */
  says?: string;
}

/** An undertaking of the season. */
export interface Undertaken {
  card: string;
  by: Sitter;
  /** How it stands, and what would bring it off. */
  value: number;
  target: number;
  /** Counters the card's own rule keeps (whole numbers; the rule says what each is). */
  data: number[];
  /** Judged on the last evening: brought off or not. */
  kept?: boolean;
}

export interface SeasonHand {
  /** Absolute season index. */
  season: number;
  /** What the season is called. */
  name: string;
  /** The tag the two cards share, when they belong together. */
  pairing?: string;
  cards: Undertaken[];
}

export interface HandState {
  draft: Draft | null;
  season: SeasonHand | null;
  /** Seasons gone by, oldest first. */
  past: { season: number; name: string; cards: [card: string, kept: boolean][] }[];
}

/** `hand.updated` and the snapshot's hand. */
export interface HandView {
  draft: Draft | null;
  season: SeasonHand | null;
  past: HandState['past'];
}
