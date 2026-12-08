// I1 state contracts (C3.0): residents, households, building runtime, economy, logistics, Hearth,
// wishes, Chronicle and achievements. docs/spec/20-architecture.md, "I1 contracts".
// Additive changes only during the I1 wave. Per-good quantities are arrays indexed by good index
// (content.goods order, append-only); per-need values are arrays indexed by NEED_IDS order.
import type { EntityId, SeatId } from './ids';
import type { ResidentEvening, RoundStop } from './evenings';
import type { HouseholdWarmth } from './seasons';
import type { Apprenticeship } from './village';

/** Settlers in I1; the rest arrive in I2 to I4. */
export type TierId = 'settler' | 'craftsfolk' | 'merchant' | 'patron';
export type LifeStage = 'child' | 'young' | 'adult' | 'elder';
/** Index order of Resident.needs (see NEED_IDS in constants). I2 appends the tier needs. */
export type NeedId =
  | 'food'
  | 'water'
  | 'shelter'
  | 'belonging'
  | 'beauty'
  // I2 (C4.0): the tier basket bought at the market, then service access.
  | 'goods'
  | 'social'
  | 'health'
  | 'education'
  // R2 (R2.0): how good their evenings are; takes beauty's weight in mood and the tavern's social need
  // for Craftsfolk (19-evenings.md, Good evenings). Beauty and social stay in the union, unused by tiers.
  | 'evenings';
/** 0 Miserable, 1 Unhappy, 2 Meh, 3 Content, 4 Glowing. */
export type MoodBand = 0 | 1 | 2 | 3 | 4;

/** What a resident is doing. C3A owns the schedule; C3C drives porters and builders through `task`. */
export type Activity =
  | { kind: 'arrive' }
  | { kind: 'home' }
  | { kind: 'sleep' }
  | { kind: 'commute'; to: EntityId }
  | { kind: 'work'; at: EntityId }
  | { kind: 'shop'; outlet: EntityId; carrying: number }
  | { kind: 'leisure'; tile: number }
  | { kind: 'visit'; friend: EntityId }
  | { kind: 'play'; tile: number }
  | { kind: 'stroll'; tile: number }
  | { kind: 'goHome' }
  | { kind: 'stuck'; since: number }
  | { kind: 'leave' }
  /** A logistics or construction task (C3C): porter trips and builder work. */
  | { kind: 'task'; taskId: number };

/**
 * Why a resident walks. R2 (R2A, additive): 'round' is a walk to or between the stops of an evening
 * round: it takes the evening route grid (pathFor's 'round' mode) and its steps count for the
 * evening footfall layer instead of the day's.
 */
export type MoveReason = 'schedule' | 'task' | 'arrive' | 'leave' | 'shop' | 'leisure' | 'round';

/** Path progress when walking. Tiles are indexes z * size + x. */
export interface MoveState {
  /** Remaining path including the current target tile; path[step] is the next tile. */
  path: number[];
  step: number;
  /** Progress from the current tile toward path[step], 0 to 255. */
  progress: number;
  /** Final destination tile. */
  target: number;
  reason: MoveReason;
  /** networkVersion the path was planned on. */
  version: number;
}

export interface MoodModifier {
  /** Stable kind id ('wish-granted', 'new-friend', 'lean-times'...); same-kind modifiers refresh. */
  kind: string;
  /** Mood points at the start; decays linearly to 0 at `until` (or holds while `until` is 0). */
  value: number;
  from: number;
  /** Tick it ends; 0 = held until removed. */
  until: number;
}

export interface Friend {
  id: EntityId;
  /** 0 to 5. */
  level: number;
  points: number;
  /** Day index the two last met. */
  lastMet: number;
}

export interface HistoryItem {
  day: number;
  kind: string;
  ref?: EntityId;
}

export interface Resident {
  id: EntityId;
  given: string;
  family: string;
  /** Species content id. */
  species: string;
  stage: LifeStage;
  /** Absolute day index. */
  bornDay: number;
  /** Trait content ids, 2 in I1. */
  traits: string[];
  householdId: EntityId;
  /** Workplace building, or 0. */
  jobId: EntityId;
  tier: TierId;
  /** 0 to 100. */
  mood: number;
  /** Satisfaction 0 to 100 per need, in NEED_IDS order. */
  needs: number[];
  modifiers: MoodModifier[];
  /** 0 to 5 hearts. */
  bond: number;
  /** Max 5, sorted by id. */
  friends: Friend[];
  activity: Activity;
  move: MoveState | null;
  /** Current tile index (z * size + x). Meaningful when outdoors. */
  tile: number;
  /** Building the resident is inside, or 0 when outdoors. */
  inside: EntityId;
  /** Carried goods [goodIndex, qty], or null. */
  carry: [good: number, qty: number] | null;
  wishId: EntityId;
  /** Last 20. */
  history: HistoryItem[];
  /** ResidentFlags bits. */
  flags: number;
  /** Generated seed for looks (fur, clothes); never changes. */
  look: number;
  // I2 (C4.0), absent until they apply, so older residents hash and save as before.
  /** The resident they are a couple with. */
  partner?: EntityId;
  /** Day they married (0 or absent: not married). */
  marriedDay?: number;
  /** Parents, for residents born in the valley. */
  parents?: EntityId[];
  apprentice?: Apprenticeship;
  /** Elders who stopped working. */
  retired?: true;
  /** Story arc id for story characters (ResidentFlags.story is set too). */
  story?: string;
  // I3 (C5.0), absent until they apply.
  /** A captured bandit offered a home (the Reformed trait is set too). */
  reformed?: true;
  /** Watch members: the absolute day of their next duty, and the tick they are shaken until. */
  watch?: { dutyDay: number; shakenUntil: number };
  // R2 (R2.0), absent until their first evening (19-evenings.md, The round and Good evenings).
  /** Their last evening: its score and this season's good evenings (the need is needs[evenings]). */
  evening?: ResidentEvening;
  /** Today's round: the plan and what happened at each stop, kept until the next evening's plan. */
  round?: RoundStop[];
  /**
   * R2 (R2A, additive): the day index `round` was planned on, absent before their first plan. Elders
   * and residents without work plan an afternoon round and the unemployed add an evening one to it,
   * so the day's stops are one list and their best outing of the day counts.
   */
  roundDay?: number;
  /**
   * R2 (R2A, additive): where tonight's evening stops begin in `round` (the afternoon's stops come
   * first), set when the evening is planned on `roundDay` and absent until then; equal to the length
   * when they stayed in.
   */
  roundEvening?: number;
  // R3 (R3.0), absent until they apply (docs/spec/19-evenings.md, Masters; 11-residents.md).
  /**
   * Working days by trade, sorted by trade (a trade id, or a specialized building's def id): a day
   * worked adds one, `MASTERY.apprenticeWeight` for an apprentice under a master. Kept across winters
   * and changes of work; a day resting out of season counts nothing and loses nothing.
   */
  craft?: [trade: string, days: number][];
  /** The trade they are master of (ResidentFlags.master is set too). */
  mastery?: string;
}

export interface Household {
  id: EntityId;
  family: string;
  /** Sorted by id. */
  members: EntityId[];
  homeId: EntityId;
  /** Food and other goods by good index; pantry capacity is 8 food units. */
  pantry: number[];
  /** Food good indexes eaten in the last 3 days (variety bonus), newest last. */
  recentFoods: number[];
  /** Pennies [I2]. */
  savings: number;
  tier: TierId;
  arrivedDay: number;
  /** Consecutive days with average mood below the departure threshold. */
  lowMoodDays: number;
  // I2 (C4.0), absent until used.
  /** Consecutive days meeting the next tier's needs (positive) or failing this tier's (negative). */
  tierDays?: number;
  /** Satisfaction 0 to 100 per need group of the tier's basket, in basket order. */
  basket?: number[];
  /** Hundredths of a unit still owed per basket group (fractional needs like cloth 0.1 a day). */
  owed?: number[];
  /** I3 (C5.0, C5A): this winter's warmth; absent outside winter. */
  warmth?: HouseholdWarmth;
  /**
   * R1 (R1A): variety. By good index, the last day index the good was on a shelf in reach of the
   * home or in the pantry, -1 never; a family's flavors on offer are those seen in the last three
   * days. Absent until the first household pass.
   */
  seen?: number[];
  /**
   * R2 (R2B): hundredths of a Treat the doorstep errand has put toward a unit (19-evenings.md,
   * Evening trade: a household that bought nothing on the round sends at 21:30 for a third of what
   * it is owed, in hundredths, as the basket accrues). Absent until its first errand.
   */
  doorstep?: number;
  /**
   * R3 (R3.0): nights of candlelight left (19-evenings.md, Supplies: Windows). A unit of candles
   * bought within its Wares adds `SUPPLIES.candleNights`; the settling burns one a night. While some
   * are left every window of its home is lit until bedtime. Absent or 0: today's share of windows.
   */
  candle?: number;
}

/** Construction progress of a site (standard valleys). */
export interface ConstructionState {
  /** Materials still needed, by good index. */
  needs: number[];
  /** Materials delivered so far, by good index. */
  delivered: number[];
  /** Builder-ticks needed (def.work hours x TICKS_PER_HOUR). */
  work: number;
  workDone: number;
  /** Raised by build.setPriority. */
  priority: boolean;
  /** Coins paid, refunded on cancel. In pennies. */
  paid: number;
}

/** Runtime state for buildings in standard valleys. Sandbox buildings have none. */
export interface BuildingRuntime {
  /** Assigned residents, sorted by id. */
  workers: EntityId[];
  /** Workers inside right now. */
  present: number;
  /** Input buffer by good index. */
  input: number[];
  /** Output buffer by good index. */
  output: number[];
  /** Storage by good index (storehouses and market stalls). */
  store: number[];
  /** Units reserved by porters: incoming (space) and outgoing (goods), by good index. */
  reservedIn: number[];
  reservedOut: number[];
  /** Index into def.methods; always 0 since R1 (a business runs its trade's method instead). */
  method: number;
  /** Work toward the current cycle, in worker-ticks. */
  progress: number;
  /** Construction state while stage is 'construction'. */
  construction: ConstructionState | null;
  /** 0 to 100 (percent). Lean times lower it; builders repair it. */
  condition: number;
  paused: boolean;
  /** BuildingStatus bits, refreshed by the owning systems. */
  status: number;
  /** Producing buildings: units produced today, by good index (reports). */
  producedToday: number[];
  // I2 (C4.0), absent until used.
  /** Homes: the tier it houses now (upgrades in place). */
  tier?: TierId;
  /** Materials still to deliver for a home upgrade, by good index (null when none is under way). */
  upgrade?: number[] | null;
  // I3 (C5.0), absent until used.
  /** Wall pieces (palisade, stone wall, gate): hit points left (C5D). */
  hp?: number;
  /** Gates: open for residents and carts (C5D). */
  open?: boolean;
  /** Customization phase 2 modules: [slot id, module id], sorted by slot (C5C). */
  modules?: [slot: string, module: string][];
  /** Materials still to deliver for a module, by good index, like `upgrade` (C5C). */
  moduleWork?: number[] | null;
  /** C5C (additive): the module waiting for those materials, [slot id, module id]. */
  moduleNext?: [slot: string, module: string];
  /** Under flood water until this tick (C5A). */
  flooded?: number;
  // R3 (R3B), absent until used.
  /**
   * Work toward the master's own cycle (19-evenings.md, Masters: the master's good), in worker-ticks:
   * while a master of the building's trade is inside, their own work goes to the master's recipe
   * (`MasterDef.method`) instead of the trade's, so the master's good is made in the same building
   * from the same raw good, never as a multiplier. Absent until a master first works there.
   */
  masterProgress?: number;
}

export interface PorterJob {
  id: number;
  porter: EntityId;
  from: EntityId;
  to: EntityId;
  good: number;
  qty: number;
  /** 0 walking to the source, 1 carrying to the destination. */
  stage: 0 | 1;
  /** Priority class it was matched under (lower is more urgent). */
  priority: number;
}

export interface LogisticsState {
  /** Sorted by id. */
  jobs: PorterJob[];
  nextJobId: number;
  /** Deliveries per day between building pairs, for the flows overlay: [from, to, units]. */
  flows: [from: EntityId, to: EntityId, units: number][];
}

/** One day or season of the books. Arrays are indexed by LEDGER_CATEGORIES and by good index. */
export interface LedgerPeriod {
  /** Pennies by ledger category (income positive, expenses positive too; the category says which). */
  money: number[];
  /** Units produced by good index. */
  produced: number[];
  /** Units consumed (eaten or used as inputs or construction) by good index. */
  consumed: number[];
}

export interface EconomyState {
  /** Pennies. Negative means lean times. */
  treasury: number;
  today: LedgerPeriod;
  yesterday: LedgerPeriod;
  season: LedgerPeriod;
  lastSeason: LedgerPeriod | null;
  /** Town stock at each day's end, by good index, last 14 days (oldest first). */
  stockHistory: number[][];
  leanTimes: boolean;
  /** Seasons that ended with income above expenses. */
  seasonsInSurplus: number;
  /** Total units ever produced, by good index (firsts and achievements). */
  everProduced: number[];
  /**
   * I2 (C4.0): net pennies that ever crossed the valley's edge, in positive. Everything `book()`
   * moves between the treasury and the outside world counts (taxes in I1, upkeep, construction,
   * trade, loans, the carrier); `pay()` between the treasury and households does not. So
   * `treasury + sum(savings) - external` never changes: the money invariant.
   */
  external: number;
}

export interface PatternSite {
  pattern: string;
  /** Tile index of the anchor; (pattern, anchor) is the stable instance key. */
  anchor: number;
  /** Member entity ids (decor and buildings), sorted. */
  members: EntityId[];
  /** Member tiles (road and tree tiles), sorted tile indexes. */
  tiles: number[];
  /** Seats that placed members. */
  seats: SeatId[];
  tick: number;
}

export interface DiscoveredPattern {
  pattern: string;
  tick: number;
  /** Credited seat (placed most members). */
  seat: SeatId;
  /** Both seats placed members of the discovering site. */
  together: boolean;
  anchor: number;
}

export interface HearthState {
  /** Sorted by (pattern, anchor). */
  sites: PatternSite[];
  /** In discovery order. */
  discovered: DiscoveredPattern[];
  /** Up to 3 undiscovered pattern ids whose hints are visible. */
  hints: string[];
  /** Unlocked content ids (decor, buildings). */
  unlocked: string[];
  /** Chunks waiting for a charm recompute, as chunk indexes (cz * CHUNKS_PER_SIDE + cx), sorted. */
  dirtyChunks: number[];
  /**
   * C3B: set by Hearth commands (decor, trees, customize) so the next tick recomputes the dirty
   * chunks instead of waiting for the hourly pass. Absent (never false) when nothing is due, so
   * saves from before it existed hash the same.
   */
  charmSoon?: true;
}

export interface Wish {
  id: EntityId;
  template: string;
  residentId: EntityId;
  /** Text variant picked at creation. */
  variant: number;
  /** Bound places: home and work building ids, nearest market (0 when none). */
  home: EntityId;
  work: EntityId;
  market: EntityId;
  createdTick: number;
  expiresTick: number;
}

export interface ChronicleEntry {
  id: EntityId;
  tick: number;
  kind: string;
  /** Rendered from a template at creation (deterministic). */
  text: string;
  refs: EntityId[];
  seats: SeatId[];
  /** I3 (C5.0): notable entries the client photographs: a tile to center on and a radius. */
  snapshot?: { focus: [number, number]; radius: number };
}

export interface AchievementState {
  id: string;
  tick: number;
  /** Seats credited (connected at the time, or the acting seat). */
  seats: SeatId[];
}

/** Town counters for achievements, the while-you-were-away letter and the Charter [I2]. */
export interface TownStats {
  wishesGranted: number;
  wishesExpired: number;
  arrivals: number;
  departures: number;
  /** Granted wishes since the last weekly digest: [residentId, template]. */
  digest: [EntityId, string][];
  /**
   * P7 (P7G, save version 10): seasonal wishes that left with their season since the last weekly
   * digest: [residentId, template]. The digest says a kind word for each and empties it.
   */
  digestGone: [EntityId, string][];
  /** Count of discoveries credited to both seats. */
  builtTogether: number;
  /** Attractiveness 0 to 100, recomputed each morning. */
  attractiveness: number;
}

/** What a seat saw last: kept when it disconnects, for the while-you-were-away letter. */
export interface SeenStats {
  tick: number;
  population: number;
  treasury: number;
  patterns: number;
  wishesGranted: number;
}
