// The town meeting's shapes (docs/spec/23-two-at-the-table.md, 5): a petition is two sides of one
// question, and a side is somebody who asks, what they ask, what it gives, what it costs, what you will
// see change, and the facts its brief can argue with. The petitions are in petitions.ts, what can be read
// off a town in petitionReadings.ts.
import type { TownEffect } from './effects';
import type { EffectWhen } from './effectWords';
import type { ReadingId } from './petitionReadings';

/** How somebody talks, by their first trait (`tempers`): short with it, warm, or quiet. */
export type Temper = 'gruff' | 'warm' | 'quiet';

/** One thing said three ways, a temper each. */
export type Sayings = Readonly<Record<Temper, string>>;

/** Somebody who would bring a side: everything the row names has to fit. The first row with anybody wins. */
export interface Bringer {
  trait?: string;
  /** A folk by its kept id (`SpeciesDef.id`). */
  folk?: string;
  stage?: 'child' | 'young' | 'adult' | 'elder';
  /** Works at one: a trade id, a building's def id or one of its tags. */
  works?: string;
  /** Lives by the spot the petition is about. */
  near?: true;
}

export type CustomEffect = TownEffect & EffectWhen;

/** A fact for the brief: something read off the town that morning, said three ways. True, and dry about it. */
export interface PetitionFact {
  reads: ReadingId;
  says: readonly [string, string, string];
}

export interface PetitionSide {
  /** The custom it makes: the id saves keep, never changed once shipped. */
  custom: string;
  /** The custom's name, as the town would say it. */
  name: string;
  by: readonly Bringer[];
  /** What they ask, nailed to the board. */
  asks: Sayings;
  /** What it gives and what it costs, in words (the rules' own lines come from `effects`). */
  gives: string;
  costs: string;
  effects: readonly CustomEffect[];
  /** What you will see change. */
  seen: string;
  /** How the Town Book keeps it. */
  book: string;
  /** What they say when it goes their way, and when it does not. */
  won: string;
  lost: Sayings;
  /** What the brief may argue with, the strongest first; those the town has nothing to say to are passed over. */
  facts: readonly PetitionFact[];
}

/** What a town must have before a petition means anything to it. */
export type PetitionNeed =
  /** Somewhere to be late at. */
  | 'tavern'
  /** An old tree beside a lane in town. */
  | 'lane-tree'
  | 'farm'
  | 'baker'
  /** Bandits come to this valley at all. */
  | 'bandits'
  /** A street with homes facing each other across it. */
  | 'facing-homes'
  /** A stall or a shop. */
  | 'stalls'
  /** Water within a walk of the Town Hall. */
  | 'river'
  /** Porters or carts on the lanes. */
  | 'barrows'
  | 'lanterns'
  | 'orchard'
  /** An inn, with its rooms open. */
  | 'inn'
  /** A town gate. */
  | 'gate'
  /** A bench or two already. */
  | 'benches';

export interface PetitionDef {
  /** The id saves keep, never changed once shipped. */
  id: string;
  /** "Eleven o'clock, or nine": the heading on the board. */
  title: string;
  /** What it is about, for a sentence: "how late the tavern stays open". */
  about: string;
  needs: readonly PetitionNeed[];
  /** Seasons it can go up in (0 spring to 3 winter); absent in any. */
  seasons?: readonly number[];
  /** The side that warms the Hearth, then the side that suits the Ledger. */
  sides: readonly [PetitionSide, PetitionSide];
}

/** The meeting's numbers, all (tune). */
export interface MeetingTuning {
  /** Days of the season: heard from this one at this hour, to the end of that one; the last day one may go up. */
  openDay: number;
  openHour: number;
  closeDay: number;
  postLatest: number;
  /** The first petition a town ever hears is one of these, the first of them it can. */
  first: readonly string[];
  /** Hearts a petitioner has for the town, when anybody has them. */
  hearts: number;
  /** Facts in a brief, picked from this many of the strongest that have something to say. */
  facts: number;
  among: number;
  /** The one who lost is put out: mood points, wearing off over these days; and the one who won is not. */
  put: number;
  putDays: number;
  pleased: number;
  pleasedDays: number;
  /** The bench of the season, where two people ask: the morning it goes up, and the farthest from half way. */
  bench: { day: number; hour: number; within: number };
}
