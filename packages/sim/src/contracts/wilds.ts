// Contracts: the valley takes a turn (docs/spec/23-two-at-the-table.md, 7). The river, the wood and the
// hill each keep a regard for the town, moved by what it did; each foretells one move in autumn and
// makes it at midwinter. Every number is in content (`WILDS`, `deeds`, `turns`). Save version 15 adds the
// slice: no regard either way and nothing foretold.

/** The three, in WILD_POWERS order. */
export type WildPower = 'river' | 'wood' | 'hill';

/** 'foretold': coming at midwinter. 'made': done. 'stayed': something changed its mind. */
export type WildStanding = 'foretold' | 'made' | 'stayed';

export interface WildMove {
  power: WildPower;
  /** A content turn id. */
  turn: string;
  /** The tiles it changes, sorted, and the one it is marked at. */
  tiles: number[];
  tile: number;
  /** Day indexes: foretold, and the day it is made on (the night before it). */
  told: number;
  due: number;
  standing: WildStanding;
  /** It gives more than it takes. */
  gift: boolean;
  /** What would change its mind has been done (told as it stands, judged at midwinter). */
  answered: boolean;
}

export interface WildsState {
  /** -100 to 100 each, in WILD_POWERS order. */
  regard: [river: number, wood: number, hill: number];
  /** What the town did since the last midwinter: [content deed id, how much], sorted by id. */
  deeds: [deed: string, n: number][];
  /** This year's moves, in WILD_POWERS order (empty from midwinter's thaw until autumn). */
  moves: WildMove[];
  /** Moves of years gone by, oldest first. */
  past: { year: number; power: WildPower; turn: string; tile: number; standing: WildStanding }[];
}

/** `wilds.updated` and the snapshot's wilds. */
export interface WildsView {
  /** How each regards the town, in a word (content), and why, the heaviest deed first. */
  powers: { power: WildPower; word: string; because: string[] }[];
  moves: (WildMove & {
    /** What is coming, in a sentence, and what would change its mind. */
    text: string;
    answer: string;
  })[];
  past: WildsState['past'];
}
