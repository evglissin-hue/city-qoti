// Contracts: the valley takes a turn (docs/spec/23-two-at-the-table.md, 7). The river, the wood and the
// hill each keep a regard for the town, moved by what it did; each foretells one move in autumn and
// makes it at midwinter. Every number is in content (`WILDS`, `deeds`, `turns`). Save version 15 adds the
// slice: no regard either way and nothing foretold.

/** The three, in WILD_POWERS order. */
export type WildPower = 'river' | 'wood' | 'hill';

/** 'foretold': coming at midwinter. 'made': done. 'stayed': something changed its mind. */
export type WildStanding = 'foretold' | 'made' | 'stayed';

/** What a tile was before a move: enough of it to draw the ground as it lay. */
export type TileWas = [
  terrain: number,
  water: number,
  height: number,
  tree: number,
  road: number,
  field: number,
];

/** One kind of thing the town did, or how a thing stood, since the last midwinter. */
export interface WildDeed {
  /** A content deed id. */
  id: string;
  /** How many times, or how many of them there were at the last look. */
  n: number;
  /** The day index of the first. */
  since: number;
  /** What it has moved a regard by this year. */
  points: number;
}

export interface WildMove {
  power: WildPower;
  /** A content turn id. */
  turn: string;
  /** The tiles it changes, sorted, and the one it is marked at. */
  tiles: number[];
  tile: number;
  /** What becomes of each of `tiles`, in the same order (the turn's own numbering: content `WILD_PARTS`). */
  parts: number[];
  /** Day indexes: foretold, and the day it is made on (the night before it). */
  told: number;
  due: number;
  standing: WildStanding;
  /** It gives more than it takes. */
  gift: boolean;
  /** What would change its mind has been done (told as it stands, judged at midwinter). */
  answered: boolean;
  /** The count the answer goes by: as it stood when the move was foretold, now, and what is wanted. */
  count: [from: number, now: number, want: number];
  /** From the night it is made: the ground as it lay before, a row a tile of `tiles`. */
  was?: TileWas[];
  /** What the place is called from then on. */
  name?: string;
}

/** A move of a year gone by, and what is left to say of it. */
export interface WildPast {
  /** Year index (0 is Year 1). */
  year: number;
  power: WildPower;
  turn: string;
  tile: number;
  standing: WildStanding;
  /** What the place has been called since, when it was made. */
  name?: string;
  /** Why it did it, in the words of that morning. */
  why?: string;
}

export interface WildsState {
  /** -100 to 100 each, in WILD_POWERS order. */
  regard: [river: number, wood: number, hill: number];
  /** What this month's deeds come to so far, in the same order: into the regard when the month turns. */
  pending: [river: number, wood: number, hill: number];
  /** What the town did since the last midwinter, sorted by id. */
  deeds: WildDeed[];
  /** This year's moves, in WILD_POWERS order (empty from the thaw until autumn). */
  moves: WildMove[];
  /** Moves of years gone by, oldest first. */
  past: WildPast[];
  /** Where the river has moved: each tile it took or left, and what its water was when the valley began. */
  bed: [tile: number, water: number][];
  /** Pieces carried off ground that went, by decor id, sorted: each can be put down again for nothing. */
  laidBy: [def: string, n: number][];
}

/** `wilds.updated` and the snapshot's wilds. */
export interface WildsView {
  /** How each regards the town, in a word (content), and why, the heaviest deed first. */
  powers: {
    power: WildPower;
    word: string;
    because: string[];
    /** The mood its portrait is painted in (content `wildMoods`), and what people say of it. */
    face: string;
    says: string;
  }[];
  moves: (WildMove & {
    /** What is coming, in a sentence, and what would change its mind. */
    text: string;
    answer: string;
  })[];
  past: WildsState['past'];
  bed: WildsState['bed'];
  laidBy: WildsState['laidBy'];
}
