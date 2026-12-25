// Contracts: the card on the table (docs/spec/23-two-at-the-table.md, 1). One card, the same on both
// screens: a line for the Hearth, one for the Ledger and one for both, chosen each morning from what
// the town is short of. Sources (systems/table/asks) offer asks; the deal picks. Every number is in
// content (`TABLE`). Save version 15 adds the slice, empty.
import type { EntityId, SeatId } from './ids';

/** Whose work a line is: the Hearth's, the Ledger's, or something that wants both. */
export type TableLane = 'hearth' | 'ledger' | 'both';

/** The features that open one a season from Village rank (docs/spec/23-two-at-the-table.md, How they arrive). */
export type TableFeature = 'hand' | 'meeting' | 'riddle';

/** What a line is about: hovering it lights this on the ground, a click goes there or opens it. */
export type AskRef =
  | { kind: 'building'; id: EntityId }
  | { kind: 'place'; id: string }
  | { kind: 'tile'; tile: number; radius?: number }
  | { kind: 'street'; id: EntityId }
  | { kind: 'wish'; id: EntityId }
  | { kind: 'resident'; id: EntityId }
  /** A book or a card, by its panel id, on a page of it. */
  | { kind: 'panel'; panel: string; page?: string }
  /** A tool to pick up, by its id, on a variant of it. */
  | { kind: 'tool'; tool: string; variant?: string };

/** A tool to have in hand, by its id, on a variant of it. */
export interface AskTool {
  tool: string;
  variant?: string;
}

/** Something the town could do with: an ask a source offers, before the deal. */
export interface Ask {
  /** Stable while the situation lasts: `<source id>:<subject>`. */
  key: string;
  lane: TableLane;
  /** How much it matters today, 0 to 100 (90 and over may turn a line out in the middle of a day). */
  weight: number;
  /** What is wanted, one sentence. */
  text: string;
  /** What would do it, one sentence. */
  closes: string;
  /** A count to watch, when there is one ("2 of 5"). */
  value?: number;
  target?: number;
  ref?: AskRef;
  /**
   * What to have in hand when one gets there, where `ref` says where and one tool would do it (a lantern
   * for a dark street): a click on the line goes there with it.
   */
  take?: AskTool;
  /**
   * What it is really about ('food', 'evenings', 'light'), when another source could ask for the same
   * thing in other words: no two lines of a card are about one thing. Absent, it is its source's own.
   */
  about?: string;
  /**
   * What the source counted when it asked (tiles zoned, pages found), so `look` can tell a change since.
   * The deal keeps the first one while the line lies.
   */
  base?: number;
}

/** How a dealt line stands: still wanted, done, or gone for reasons of its own. */
export type AskStanding = 'open' | 'done' | 'gone';

/** A line on the card: the ask as it was dealt, its count as it stands, and its stamp. */
export interface TableLine extends Ask {
  /** Day index it was dealt. */
  day: number;
  /**
   * The tick it was dealt, and the next entity id as it was: a piece or a building with that id or a
   * later one was put down since, which is how a line knows whose doing its end was.
   */
  since: number;
  from: EntityId;
  /** The tick it was stamped. Absent while it is open. */
  done?: number;
  /** The seats whose doing it was (none when the town did it by itself). */
  by?: SeatId[];
}

export interface TableState {
  /** Day index of the last deal, -1 before the first. */
  day: number;
  /**
   * What lies on the table, by lane in TABLE_LANES order: at most one a lane, but the morning after a
   * walk, when it is everything that was noticed.
   */
  lines: TableLine[];
  /**
   * Asks that rest: put away with "not tonight", stamped, or left lying longer than the card will nag:
   * [key, the day index they may come back], sorted by key.
   */
  aside: [key: string, until: number][];
  /**
   * What lay in each lane over the last few days, oldest first, so a day does not repeat the last:
   * [lane, a source's id or what its line was about, day index].
   */
  lately: [lane: TableLane, kind: string, day: number][];
  /** The day index each feature first opened, sorted by feature: one opens at a time. */
  opened: [feature: TableFeature, day: number][];
  /** Lines stamped, ever; days on which every line dealt was stamped, ever and this season. */
  stamped: number;
  clear: number;
  clearSeason: { season: number; days: number };
  /** Day index of the last clear table, -1 before the first: a day is counted once. */
  cleared: number;
}

/** `table.updated` and the snapshot's table: the card as both screens show it. */
export interface TableView {
  day: number;
  lines: TableLine[];
  /** Every line dealt today is stamped. */
  clear: boolean;
  /** Clear days this season. */
  clearDays: number;
  opened: [feature: TableFeature, day: number][];
}
