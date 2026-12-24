// How a riddle is written (docs/spec/23-two-at-the-table.md, 4; riddles.ts holds the list). A riddle says
// what somebody does at night and to what; each of its three reasons says who that could be and why; its
// clue kinds (riddleClues.ts) say what there is to find. The sim picks the person, the reason and the clues,
// and fills the words: `{who}` is whoever it was, `{other}` whoever it was for.

/** What the errand does to the town, each night it is run (systems/riddle/deeds.ts). */
export type RiddleDeed = 'posy' | 'candle' | 'loaf' | 'bell' | 'dance' | 'mend' | 'coin' | 'light';

/** What the town must have for it: somewhere to do it and something to do it to (systems/riddle/deeds.ts). */
export type RiddleNeed = 'well' | 'candles' | 'bread' | 'town-hall' | 'open-grass' | 'fence' | 'empty-home';

/** Who a reason could be true of: every part given must hold (systems/riddle/behind.ts). */
export interface ReasonWho {
  /** Has one of these traits. */
  traits?: readonly string[];
  stage?: readonly ('young' | 'adult' | 'elder')[];
  /** Works at one of these: a trade, a building, a tag or the part its hands play (`isWork`). */
  works?: readonly string[];
  /** Has no work to go to. */
  idle?: true;
  /** Came to town at most this many days ago; or at least this many. */
  newer?: number;
  older?: number;
  /** A child at home. */
  child?: true;
  /** Lives alone; or in a home of this many or more. */
  alone?: true;
  crowd?: number;
  /** Has somebody (married or not); or has somebody who lives under another roof. */
  paired?: true;
  apart?: true;
  /** Has nobody. */
  single?: true;
  /** Coins put by at home, at least. */
  savings?: number;
  /** Lives this many steps from the spot, at most. */
  within?: number;
  /** Walks this many steps to work, at least. */
  commute?: number;
}

/** Who it is for, when it is for somebody. */
export interface ReasonOther {
  /** A friend of theirs, of at least this level; unattached when `single`. */
  friend?: number;
  single?: true;
  /** Whoever they are a couple with. */
  partner?: true;
  /** Somebody in another home at most this many steps away. */
  neighbor?: number;
  /** At least this many steps away. */
  far?: number;
  /** Of those it could be, the one whose home has least put by. */
  poorest?: true;
  /** The youngest child of their own house. */
  ownChild?: true;
}

export interface RiddleReason {
  id: string;
  who: ReasonWho;
  other?: ReasonOther;
  /** Only where the spot is a storehouse: somewhere with a roof and a door, and sacks to sit on. */
  indoors?: true;
  /** What they tell you, a page of it: paragraphs. The first says how they take being asked. */
  page: readonly string[];
  /** Told: what the town did about it, for good. One or two sentences, for the Chronicle and the Storybook. */
  told: string;
  /** Kept: what you know and nobody else does (read by one founder or by two: never "you both"). */
  kept: string;
}

/** What telling leaves for good. */
export interface RiddleTold {
  /** A piece that goes up at the spot, by the town's doing. */
  piece: string;
  /** What the place remembers: a sentence, filled. */
  says: readonly string[];
}

export interface RiddleDef {
  id: string;
  /** What it is called on the board and in the Storybook. */
  title: string;
  /** What is asked about it in town: after the first night of it, and once it has happened again. */
  question: readonly [once: string, again: string];
  /** What the card says there is something new about ("the candles"). */
  about: string;
  /** What it leaves or takes, in a clue ("the posy"). */
  thing: string;
  /** What a secret kept about it is paid back for, in a note ("the well"). */
  thanks: string;
  /** What the Chronicle says when nobody has solved it by the season's end. */
  stopped: string;
  /** The spot in a clue ("the well"): filled from the building when it is one. */
  spot: string;
  deed: RiddleDeed;
  needs: readonly RiddleNeed[];
  /** The nights it is done, counted from the first. */
  nights: readonly number[];
  /** When they are there and do it, in the small hours: [hour, minute]. */
  at: readonly [number, number];
  /** Ticks they are at it. */
  stay: number;
  /** The clue kinds it can use, by half. */
  numbers: readonly string[];
  sights: readonly string[];
  reasons: readonly [RiddleReason, RiddleReason, RiddleReason];
  told: RiddleTold;
}

/** A clue kind's words: what is found, and what somebody asked wrongly might add to it. */
export interface RiddleClueWords {
  id: string;
  half: 'numbers' | 'sights';
  /** What it is about, so a riddle never says one thing twice ('work', 'home'). */
  about: string;
  says: readonly string[];
  /** The same thing, said by somebody who was asked and was not it. */
  aside: readonly string[];
}

export interface RiddleTuning {
  /** People who could have done it, the culprit with them. */
  suspects: number;
  /** How many either half of the clues may leave standing. */
  leave: readonly [least: number, most: number];
  /** Clues in a half. */
  clues: readonly [least: number, most: number];
  /** Days over which they are dealt. */
  dealDays: number;
  /** The day of the season it stops by itself, at `stopHour`. */
  lastDay: number;
  /** When the next one is picked (the evening before its first night), when its question goes up, when it stops. */
  pickHour: number;
  openHour: number;
  stopHour: number;
  /** The latest day of a season one may still begin. */
  latest: number;
  /** Farthest the spot may be from their door, in steps. */
  reach: number;
  /** Tries at a fair arrangement for one person, and people tried for one reason, so many of them at a time. */
  tries: number;
  people: number;
  atOnce: number;
  /** People looked over at the most when the others are drawn. */
  pool: number;
  /** What the person feels about it: told (a little shy, for a season), kept (a heart). */
  shy: { value: number; days: number };
  heart: number;
  /** A secret kept is paid back this many seasons later at the least; when a need arises, or by `kindly` seasons. */
  owed: { from: number; kindly: number };
  /** Payback by purse: when the town has under `lean` coins and they have `least` put by; at most `most`. */
  purse: { lean: number; least: number; most: number };
  /** Payback by a cake: mood for whoever is near the hall. */
  cake: { value: number; hours: number; radius: number };
}
