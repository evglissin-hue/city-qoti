// Contracts: a hand of undertakings (docs/spec/23-two-at-the-table.md, 6). A draft of three rounds
// across the table, one card laid down each and turned over together, and what the season is called for
// it. What a card bends, asks and leaves behind is content's (`undertakings`, `HAND`); what it makes of
// this town is its rule's (systems/hand/rules). Save version 15 adds the slice, empty.
import type { SeasonTerm, TownEffect } from '@qoti/content';
import type { PlaceId } from './evenings';
import type { EntityId, SeatId } from './ids';

/** Who sits at a side of the table: a seat, or -1 for the resident playing the other hand. */
export type Sitter = SeatId | -1;

/** Rounds 1 to 3 keep a card and pass the rest; round 4 lays one of the three kept face down. */
export type DraftRound = 1 | 2 | 3 | 4;

/** What a card asks of this town: worked out the morning it is dealt, and held to from then on. */
export interface Asked {
  /** What would bring it off. */
  target: number;
  /** Counters the card's own rule keeps (whole numbers; the rule says what each is). */
  data: number[];
  /** The place it is about now, the places it has been to, and the residents it is about, where there are any. */
  place?: PlaceId;
  places?: PlaceId[];
  who?: EntityId[];
  /** `place` as it was chosen, and the tile it stood on: seats laid by a well may make another place of it by noon. */
  spot?: [place: PlaceId, tile: number];
}

/** A card on the table, as it is printed for this town. */
export interface DealtCard extends Asked {
  card: string;
}

export interface Draft {
  /** The absolute season index it is for, and the day index it opened. */
  season: number;
  opened: number;
  round: DraftRound;
  sits: [Sitter, Sitter];
  /** The resident playing the other hand, or 0. */
  helper: EntityId;
  /** Seats whose chair the helper keeps warm, sorted: they have not come to the table, and it is theirs when they do. */
  lent: SeatId[];
  /** Content card ids in each hand now, and those each has kept. */
  hands: [string[], string[]];
  kept: [string[], string[]];
  /** What each has chosen this round, waiting for the other. */
  picked: [string | null, string | null];
  /** The card the helper has just passed across and has something to say about. */
  says?: string;
  /** Every card dealt, sorted by id, as it is printed for this town. */
  dealt: DealtCard[];
}

/** An undertaking of the season. */
export interface Undertaken extends Asked {
  card: string;
  by: Sitter;
  /** How it stands. */
  value: number;
  /** It cannot be brought off any more this season. */
  broken?: true;
  /** Judged on the last evening: brought off or not. */
  kept?: boolean;
  /** What it left behind: the line of the card's `left` that applied. */
  left?: number;
}

export interface SeasonHand {
  /** Absolute season index, and the day index the cards were turned over. */
  season: number;
  laid: number;
  /** What the season is called. */
  name: string;
  /** The suit the two cards share, when they belong together. */
  pairing?: string;
  /** Who played the other hand, by name, when it was a resident. */
  helper?: string;
  cards: Undertaken[];
  /** What the two bend as things stand (a new list whenever it changes, never edited in place). */
  force: TownEffect[];
  /** The rules of their own in force as things stand, sorted. */
  terms: SeasonTerm[];
}

/** A season gone by: what it was called, and how its two undertakings ended. */
export interface PastHand {
  season: number;
  name: string;
  cards: [card: string, kept: boolean][];
}

export interface HandState {
  draft: Draft | null;
  season: SeasonHand | null;
  /** Seasons gone by, oldest first. */
  past: PastHand[];
  /** The cards of the last deal, sorted: the next one leaves them in the drawer when it can. */
  seen: string[];
}

/** A card's face, printed for this town: every line filled in. */
export interface CardFace {
  card: string;
  says: string;
  edge: string;
  snag: string;
  ask: string;
  left: string;
  /** Where it plays out (tiles), for the map to point at. */
  at?: [x: number, z: number];
}

/** The draft as a client sees it. */
export interface DraftView {
  season: number;
  opened: number;
  round: DraftRound;
  sits: [Sitter, Sitter];
  hands: [string[], string[]];
  kept: [string[], string[]];
  picked: [string | null, string | null];
  lent: SeatId[];
  /** Every card dealt, printed, sorted by id. */
  faces: CardFace[];
  /** The resident at the table or who would sit down at it: who they are, what they last said, and of which card. */
  helper?: { id: EntityId; name: string; says?: string; about?: string };
  /** The tick a helper takes an empty chair, and the tick everything still unchosen is chosen. */
  sitsIn: number;
  closes: number;
}

/** An undertaking of the season as a client sees it. */
export interface UndertakenView extends CardFace {
  by: Sitter;
  value: number;
  target: number;
  /** Fewer is better. */
  fewer?: true;
  /** How it stands, and what would help, in words. */
  count: string;
  how: string;
  /** It would be brought off if it were judged now. */
  met: boolean;
  broken?: true;
  kept?: boolean;
  /** What can be given toward it from the card: the good's family or 'coins', by how much at a time, and what is left to give. */
  give?: { what: 'coins' | 'food' | 'basket'; step: number; most: number };
}

export interface SeasonHandView {
  season: number;
  laid: number;
  name: string;
  pairing?: string;
  helper?: string;
  cards: UndertakenView[];
  /** The tick it is judged. */
  judged: number;
}

/** `hand.updated` and the snapshot's hand. */
export interface HandView {
  draft: DraftView | null;
  season: SeasonHandView | null;
  past: PastHand[];
}
