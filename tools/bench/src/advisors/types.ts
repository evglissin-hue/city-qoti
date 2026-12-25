// What an advisor is. An advisor minds one area of the town (homes and food, money, the
// Village chains, wishes and decor, a season's needs) and proposes wants to the planner; it never
// keeps its own build queue, labor count or money reserve. The planner visits the advisors in play
// at 09:00 and 15:00 in `slot` order, like one person dropping in twice a day.
import type { Turn, ValleySettings, WorldState } from '@qoti/sim';
import type { DayLine } from '../autoplay';
import type { Hamlet } from '../hamlet';
import type { Planner } from '../planner';

/** The two seats' lanes: the Ledger's (seat 0) and the Hearth's (seat 1). */
export type PlayLane = 'ledger' | 'hearth';
/** An advisor's lane; a `both` advisor's commands count by the seat that sends them. */
export type Lane = PlayLane | 'both';

/** The `autoplay` options an advisor may read to decide whether it plays. */
export interface AutoplayOptions {
  economy?: ValleySettings['economy'];
  hearth?: boolean;
  /** Tuning: on this morning the County grants Village rank whether or not the Charter is done. */
  villageDay?: number;
  /** Lanes test: from this day on the Hearth lane sends nothing. */
  hearthOffFrom?: number;
  /** Lanes test: from this day on the Ledger lane sends nothing. */
  ledgerOffFrom?: number;
  /** From this day on the players only watch (does growth stop when demand does?). */
  handsOff?: number;
  /**
   * Until C4C's Trading Post was in content: from Village rank the storehouses doubled as one
   * (the 'trading-post' tag is lent to their def for the run). A no-op now the post is in content.
   */
  standInPost?: boolean;
  /** The two players also work together at 15:00 (requests, plans, the Charter). */
  together?: boolean;
  /** Both seats also read the story characters' letters and do their parts (`storyfolk.ts`; the audit's runs). */
  storyfolk?: boolean;
  /** The threat dial for the run (default Peaceful, as a new valley's): raids and the Watch play when on. */
  threat?: ValleySettings['threat'];
  /** Record every turn the players send, and start from createValley plus a seat join alone (golden year). */
  record?: Turn[];
  /** Play the Village chains, services and tiers (and claim the Charter when ready). */
  village?: boolean;
  /** Found the valley with this lean (TUNE_LEAN for `npm run tune`); absent, no lean. */
  lean?: ValleySettings['lean'];
  /**
   * Play on from this valley (a deserialized save) instead of founding one: `days` more days, the day
   * lines carrying on its count. The advisors read back what they would remember (`Advisor.resume`).
   */
  from?: WorldState;
  /**
   * Play as a newcomer pair, not the tuned player (`newcomer.ts`): workplaces before homes,
   * zoning late and in lumps, no places for the first evenings, several sites at once, no labor sums.
   */
  newcomer?: boolean;
  /** Called after each day's line is recorded (tuning scripts read the books here). */
  onDay?: (w: WorldState, line: DayLine) => void;
  /** Called at every hourly look, where the health watch also looks (the playability audit reads here). */
  onHour?: (w: WorldState) => void;
  /**
   * Two people who play what is on the table on top of the town these advisors build (`pair/`). Absent,
   * nobody sits down to it and the run is what it always was.
   */
  pair?: Pair;
}

/** What the run asks of the two at the table: to sit down once, and to look up after every turn. */
export interface Pair {
  sitDown(h: Hamlet): void;
  turn(h: Hamlet): void;
}

export interface Visit {
  /** The 15:00 visit (tidying sites, decorating, working together); false at 09:00. */
  afternoon: boolean;
}

export interface Advisor {
  /** A run that starts from a save, before its first visit: read back from the town what a founding run remembers. */
  resume?(): void;
  /** Runs within the hour a raid begins, for what the pair drops in to do that night. */
  raidStarted?(): void;
  /** The first morning at Village rank, before that morning's visit. */
  rankUp?(): void;
  /** One visit: read the town, propose wants, pull levers. */
  visit(v: Visit): void;
}

export interface AdvisorDef {
  id: string;
  /** Whose work it is, for the lanes test (a `both` advisor's commands count by the seat that sends them). */
  lane: Lane;
  /** Visit order (lower first). The I2 order: village 10, then the Ledger (street, charter, money, hamlet), the Hearth, together. */
  slot: number;
  /** Whether it plays this run: the system it minds exists (in content or state) and the options allow it. */
  plays(opts: AutoplayOptions, w: WorldState): boolean;
  /** `opts` is passed too (an advisor may play part of its area only in some runs). */
  create(p: Planner, opts?: AutoplayOptions): Advisor;
}
