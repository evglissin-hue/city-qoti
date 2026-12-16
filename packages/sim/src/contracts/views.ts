// I0 contract (docs/spec/20-architecture.md). Additive changes only during parallel waves.
import type { HistoryItem, LifeStage, MoodBand, TierId } from './hamlet';
import type { EntityId, LayerName, Lens, Rot4, SeatId, Speed } from './ids';
import type { FinishedProjectView, ProjectView, ShowResultView } from './community';
import type { GatheringView } from './gatherings';
import type { ValleySettings } from './settings';
import type { WorldState } from './state';
import type {
  CommissionView,
  DockView,
  FestivalResultView,
  FestivalView,
  FieldGuideEntryView,
  FieldGuideHintView,
  GuideView,
  RaidView,
  RenownView,
  SeasonCardView,
  ThreatView,
  TrialView,
  WatchView,
  WeatherView,
} from './seasonViews';
import type { LotKind, PlanItem, RankId, RequestAsk } from './village';
import type { BalancesView, BusinessView, DemandView } from './zones';
import type { EveningView, FootfallView, GapsView, PlacesView, RoundStopView, StreetView } from './evenings';
import type { SuppliesView, TownBookView } from './masters';
import type {
  BuildingBankView,
  BuildingMarkView,
  MarksView,
  ShelterView,
  TurnOutView,
  WatchedView,
} from './onevalley';

export interface BuildingView {
  id: EntityId;
  def: string;
  x: number;
  z: number;
  rot: Rot4;
  builtBy: SeatId;
  handmade: boolean;
  stage: 'construction' | 'built';
  foundation: boolean;
  custom?: Record<string, string | boolean>;
  /** I2 (C4.0): grown buildings, their lot and district style. */
  lot?: EntityId;
  style?: string;
  /** I3 (C5C, additive): modules fitted, [slot, module id], for the art. */
  modules?: [slot: string, module: string][];
  /** I1: runtime summary in standard valleys (sent on building.updated). */
  rt?: BuildingRuntimeView;
  // R1 (R1.0): businesses, for the art (R1E draws trades and levels) and the inspector.
  /** The trade (content trade id). */
  trade?: string;
  /** 1 to 3; absent means 1. */
  level?: number;
  /** The keeper, whose family name goes on the sign. */
  keeperId?: EntityId;
  /** R2 (R2.0): a grown building's storeys, in half-storey steps (Building.storeys; V3B's params.storeys). */
  storeys?: number;
  /** R2 (R2B): the shop has put tables out (Building.cafe), for the art and the inspector. */
  cafe?: true;
  /** R3 (R3.0): a master works here: the sign over the door (R3B sets it; R3F draws it). */
  master?: true;
}

export interface DecorView {
  id: EntityId;
  def: string;
  fx: number;
  fz: number;
  rot: number;
  builtBy: SeatId;
}

export interface NoteView {
  id: EntityId;
  x: number;
  z: number;
  text: string;
  by: SeatId;
  tick: number;
}

export interface SeatView {
  seat: SeatId;
  name: string;
  color: number;
  lens: Lens;
  connected: boolean;
  desiredSpeed: Speed;
  lastSeenTick: number;
}

export interface ClockView {
  tick: number;
  /** Effective speed. */
  speed: Speed;
  year: number;
  season: 0 | 1 | 2 | 3;
  day: number;
  hour: number;
  minute: number;
  /**
   * R2 (R2B): dusk lingers now: from 17:00 to 21:00 each turn runs `PLACES.lingerPercent` of the
   * effective speed's ticks (19-evenings.md, The evening lingers). Absent otherwise.
   */
  lingering?: true;
}

export interface ViewSnapshot {
  simVersion: string;
  saveVersion: number;
  size: number;
  lastTurn: number;
  layers: Record<LayerName, Uint8Array | Int32Array>;
  buildings: BuildingView[];
  decor: DecorView[];
  notes: NoteView[];
  seats: SeatView[];
  settings: ValleySettings;
  clock: ClockView;
  meta: WorldState['meta'];
  // I1 (C3.0): present in every valley (empty in sandbox).
  residents?: ResidentView[];
  households?: HouseholdView[];
  stocks?: StocksView;
  budget?: BudgetView;
  wishes?: WishView[];
  patterns?: PatternView[];
  chronicle?: ChronicleEntryView[];
  achievements?: AchievementView[];
  town?: TownView;
  // I2 (C4.0)
  market?: MarketView;
  levers?: LeversView;
  loans?: LoansView;
  lots?: LotView[];
  trade?: TradeView;
  charter?: CharterView;
  innovations?: InnovationView[];
  plans?: PlanView[];
  requests?: RequestView[];
  stories?: StoryView[];
  // I3 (C5.0)
  seasonCard?: SeasonCardView;
  weather?: WeatherView;
  festival?: FestivalView;
  festivalResult?: FestivalResultView | null;
  renown?: RenownView;
  commissions?: CommissionView[];
  dock?: DockView;
  fieldGuide?: FieldGuideEntryView[];
  /** C5C (additive): the three species the Field Guide hints at, and their hints. */
  fieldGuideHints?: FieldGuideHintView[];
  /** C5C (additive): habitat scores, habitat h of chunk c at h * 144 + c (as NatureState). */
  habitats?: number[];
  threat?: ThreatView;
  watch?: WatchView;
  raid?: RaidView | null;
  trial?: TrialView | null;
  guide?: GuideView;
  // R1 (R1.0)
  demand?: DemandView;
  balances?: BalancesView;
  /** Every business and specialized building, sorted by id. */
  businesses?: BusinessView[];
  // R2 (R2.0)
  places?: PlacesView;
  gaps?: GapsView;
  /** The last evening's tally and edition, null before the first. */
  evening?: EveningView | null;
  streets?: StreetView[];
  footfall?: FootfallView;
  /** P12 (P12.0): watched ground, for the Threat overlay's wash. */
  watched?: WatchedView;
  /** P12 (P12D): the turn-out offered and under way. */
  turnOut?: TurnOutView;
  /** P12 (P12F): the bank's shelter per chunk, for the Floodplain overlay. */
  shelter?: ShelterView;
  /** P12 (P12E): the valley's marks, their memorials and anniversaries. */
  marks?: MarksView;
  // R3 (R3.0)
  /** Tonight's lamps, resting pieces and candle-lit homes (R3A; R3F draws them). */
  supplies?: SuppliesView;
  /** The Town Book's pages, hints and callings (R3C). */
  townBook?: TownBookView;
  // P7 (P7.0)
  /** The Village project under way, null with none (P7I). */
  project?: ProjectView | null;
  /** Finished Village projects, in the order they were finished (P7I). */
  projectsDone?: FinishedProjectView[];
  /** The County Show's results, oldest first, at most eight years (P7J). */
  show?: ShowResultView[];
  // P9 (P9I)
  /** Gatherings set out, under way and just over, sorted by id. */
  gatherings?: GatheringView[];
}

// ---------------------------------------------------------------------------------------------
// I1 views (C3.0). Coarse views travel with events; full detail comes from the worker's
// `inspect` request (ResidentDetail, BuildingDetail, AwayLetter).

/** Coarse resident data: enough for the renderer (species, look) and lists. */
export interface ResidentView {
  id: EntityId;
  given: string;
  family: string;
  species: string;
  stage: LifeStage;
  traits: string[];
  householdId: EntityId;
  homeId: EntityId;
  jobId: EntityId;
  tier: TierId;
  wishId: EntityId;
  moodBand: MoodBand;
  /** 0 to 5. */
  bond: number;
  /** Look seed for fur and clothes. */
  look: number;
  /** ResidentFlags bits. */
  flags: number;
  /** I2 (C4.0): their partner, so couples can walk together. */
  partner?: EntityId;
  /** I2 (C4E): children only, the absolute day they were born, so the renderer can tell babies. */
  bornDay?: number;
}

export interface HouseholdView {
  id: EntityId;
  family: string;
  members: EntityId[];
  homeId: EntityId;
  tier: TierId;
  /** Food units in the pantry (all food goods). */
  pantryFood: number;
  /** I2 (C4.0): pennies saved. */
  savings?: number;
}

/** Building runtime summary (I1). Goods as [good id, qty] pairs. */
export interface BuildingRuntimeView {
  jobs: number;
  workers: number;
  present: number;
  /** BuildingStatus bits. */
  status: number;
  condition: number;
  paused: boolean;
  /** 0 to 1 through the current production cycle. */
  progress: number;
  input: [good: string, qty: number][];
  output: [good: string, qty: number][];
  store: [good: string, qty: number][];
  construction?: {
    /** 0 staked, 1 foundation, 2 frame, 3 roof (see constructionStage). */
    stage: 0 | 1 | 2 | 3;
    /** 0 to 1 over materials and work together. */
    progress: number;
    needs: [good: string, qty: number][];
    delivered: [good: string, qty: number][];
    priority: boolean;
  };
  /**
   * I2 (C4E): the production method's id. R1: a specialized building's one method, or a business's
   * trade's method; the art reads BuildingView.trade for a business's look from R1E.
   */
  method?: string;
  /** I2 (C4E): a home upgrade is under way (materials still to come), for the scaffolding. */
  upgrading?: boolean;
  /** I3 (C5E, additive): wall pieces and traps, hit points left in percent of the most (absent when whole). */
  hp?: number;
  /** I3 (C5E, additive): gates, false while shut (absent when open). */
  open?: boolean;
  /** I3 (C5E, additive): standing in flood water, until this tick. */
  flooded?: number;
}

export interface StockLine {
  good: string;
  /** Units in storehouses, stalls and output buffers. */
  stock: number;
  producedToday: number;
  consumedToday: number;
  producedYesterday: number;
  consumedYesterday: number;
  /** Stock at the end of each of the last days, oldest first (sparkline). */
  history: number[];
}

export interface StocksView {
  lines: StockLine[];
}

export interface BudgetView {
  /** Pennies. */
  treasury: number;
  leanTimes: boolean;
  /** [category, pennies] in LEDGER_CATEGORIES order; `kind` says income or expense. */
  today: BudgetLine[];
  yesterday: BudgetLine[];
  season: BudgetLine[];
  lastSeason: BudgetLine[] | null;
}

export interface BudgetLine {
  category: string;
  kind: 'income' | 'expense';
  pennies: number;
}

export interface WishView {
  id: EntityId;
  template: string;
  residentId: EntityId;
  /** Rendered text (name and place filled in). */
  text: string;
  lane: 'hearth' | 'ledger';
  homeId: EntityId;
  /** Soft target area to highlight, or null when the wish is not spatial. */
  area: { x: number; z: number; radius: number } | null;
  createdTick: number;
  expiresTick: number;
}

export interface PatternView {
  id: string;
  discovered: boolean;
  /** Hint visible (one of the 3 shown hints). */
  hinted: boolean;
  tick?: number;
  seat?: SeatId;
  together?: boolean;
  /** Valid site instances: anchor tile and member ids. */
  sites: { x: number; z: number; members: EntityId[]; tiles: number[] }[];
}

/**
 * Playtest round six addition: the closest attempt at a Pattern Book page not yet found, and what
 * it still wants, in plain words (inspect kind 'progress').
 */
export interface PatternProgressView {
  pattern: string;
  /** Where to look: a tile of the attempt. */
  x: number;
  z: number;
  /** What it still wants, one short clause each. */
  wants: string[];
  /** 0 to 100. */
  progress: number;
}

/** Playtest round six addition: what a voiced wish still wants, in plain words. */
export interface WishProgressView {
  id: EntityId;
  wants: string;
}

/** Playtest round six addition: inspect kind 'progress', for the Pattern Book and the Wishes. */
export interface ProgressList {
  patterns: PatternProgressView[];
  wishes: WishProgressView[];
}

export interface ChronicleEntryView {
  id: EntityId;
  tick: number;
  kind: string;
  text: string;
  refs: EntityId[];
  seats: SeatId[];
  /** I3 (C5.0): set on notable entries; C5F stores the client's picture with the valley. */
  snapshot?: { focus: [number, number]; radius: number };
}

export interface AchievementView {
  id: string;
  unlocked: boolean;
  tick?: number;
  seats?: SeatId[];
}

/** Top-bar numbers. */
export interface TownView {
  population: number;
  households: number;
  /** Pennies. */
  treasury: number;
  leanTimes: boolean;
  attractiveness: number;
  /** Unlocked content ids (Pattern Book). */
  unlocked: string[];
  wishesGranted: number;
  // I2 (C4.0)
  rank?: RankId;
  /** Charter goals met of total, and whether the claim is open. */
  charter?: { done: number; total: number; ready: boolean };
  /** Residents per tier, in TIERS order. */
  tiers?: number[];
  // I3 (C5.0)
  /** Season index, year index and day of the season (1 to 6). */
  season?: { season: number; year: number; day: number };
  weather?: string;
  renownLevel?: number;
  /** Households cold right now (winter). */
  coldHouseholds?: number;
  /** A telegraphed raid's band, or null. */
  threatBand?: string | null;
  /** P1 (playtest item 13): festivals held (Chronicle pages) and the best stars so far, for the chapter card. */
  festivals?: { held: number; bestStars: number };
  /** The first days guide, while it is open (C5H). */
  guide?: GuideView;
  /** R2 (R2.0): the Hearth's strip, how evenings are going: the last evening's share out and average score. */
  evenings?: {
    out: number;
    grownups: number;
    average: number;
    /**
     * R2X (additive): set while tonight's evening is under way (17:00 to 21:00, before it is scored):
     * `out` and `grownups` count tonight so far, and `average` is the last scored evening's (0 with
     * none), so the strip never calls an evening quiet before it is over.
     */
    live?: boolean;
  };
}

/** Full resident detail for the inspector (worker `inspect`). */
export interface ResidentDetail {
  r: ResidentView;
  mood: number;
  /** [need, satisfaction 0..100] in NEED_IDS order. */
  needs: [need: string, value: number][];
  /** Mood breakdown: need contributions and modifiers, as readable lines. */
  moodLines: { label: string; value: number }[];
  friends: { id: EntityId; name: string; level: number }[];
  householdMembers: { id: EntityId; name: string }[];
  /** Readable current activity ("At work at the bakery"). */
  doing: string;
  bio: string;
  history: (HistoryItem & { text: string })[];
  wish?: WishView;
  age: { years: number; stage: LifeStage };
  // I2 (C4.0), present when they apply.
  partner?: { id: EntityId; name: string; married: boolean };
  parents?: { id: EntityId; name: string }[];
  children?: { id: EntityId; name: string }[];
  apprenticeship?: { at: EntityId; trade: string; untilDay: number };
  retired?: boolean;
  /** Story characters: their arc and where it stands. */
  story?: StoryView;
  /** Household savings in pennies and the next tier's progress. */
  savings?: number;
  /** C4C adds `missing`: readable names of what the household still lacks for the next tier. */
  tierProgress?: { next: TierId; days: number; needed: number; missing?: string[] };
  // I3 (C5.0), present when they apply.
  /** Winter: firewood burned today and cold hours (C5A). */
  warmth?: { burnedToday: number; coldHours: number; coldDays: number };
  /** Watch members: next duty day and shaken (C5D). */
  watch?: { dutyDay: number; shaken: boolean };
  reformed?: boolean;
  // R2 (R2.0), present once they have had an evening.
  /** Today's round as a line of stops (drawn on the ground through the highlight API). */
  round?: RoundStopView[];
  /**
   * R2X (additive): set when `round` was planned on an earlier day (the last one they made: grown-ups
   * plan at 17:00, builders and porters at 19:00), so it is never read as tonight's.
   */
  roundEarlier?: boolean;
  /** The evenings need and the last evening's score. */
  evening?: { need: number; score: number };
  // R3 (R3.0), present when they apply (R3B).
  /** Working days by trade, most first. */
  craft?: { trade: string; days: number }[];
  /** The trade they are master of, and its title ("master baker"). */
  master?: { trade: string; title: string };
  /** The master an apprentice serves under. */
  apprenticeOf?: { id: EntityId; name: string };
}

/** Full building detail for the inspector (worker `inspect`). */
export interface BuildingDetail {
  b: BuildingView;
  workers: { id: EntityId; name: string; present: boolean }[];
  /** Homes: the household living here. */
  household?: { id: EntityId; family: string; members: { id: EntityId; name: string }[] };
  /** Readable status lines ("Missing flour", "No porters in range"). */
  status: string[];
  /** Production: method name and cycle in hours. */
  method?: { name: string; hours: number };
  /** Water and food coverage: residents served and capacity. */
  served?: { residents: number; capacity: number };
  /** I1 (C3C): goods per work day with the full crew, after condition and any height bonus. */
  rates?: { inputs: [good: string, perDay: number][]; outputs: [good: string, perDay: number][] };
  /** I1 (C3C): units made today. */
  producedToday?: [good: string, qty: number][];
  // I2 (C4.0)
  /** Output at market price minus wages, upkeep and inputs at market price, per work day (pennies). */
  profit?: { perDay: number; lines: { label: string; pennies: number }[] };
  /** R1: businesses, the trades the Ledger may pin here (its zone's, its site allowing), and whether it is pinned. */
  trades?: { id: string; name: string }[];
  pinned?: boolean;
  /**
   * R1B: a specialized building's reach (walking tiles along roads), the businesses of the trades it
   * enables standing in it, and how many it may serve (the Windmill's raised capacity, the frozen
   * Sawmill's one fewer). Absent for buildings with no reach.
   */
  reach?: { tiles: number; served: number; capacity: number };
  /** Grown buildings: their lot. */
  lot?: LotView;
  /** Homes: the tier housed and an upgrade under way. */
  tier?: TierId;
  upgrade?: { to: string; waiting: [good: string, qty: number][] };
  // I3 (C5.0), present when they apply.
  /** Modules fitted: [slot, module id] (C5C). */
  modules?: [slot: string, module: string][];
  /** C5C (additive): a module ordered and waiting for its materials. */
  moduleWork?: { slot: string; module: string; waiting: [good: string, qty: number][] };
  /** Wall pieces: hit points and the most (C5D). */
  hp?: { now: number; max: number };
  /** Gates: open or closed (C5D). */
  gate?: { open: boolean };
  /** Under flood water (C5A). */
  flooded?: boolean;
  // R3 (R3.0), present when they apply.
  /** A business or specialized building with a master: who, the trade, and their apprentices (R3B). */
  master?: {
    id: EntityId;
    name: string;
    trade: string;
    title: string;
    apprentices: { id: EntityId; name: string }[];
  };
  /** The Town Hall: the lamplighter's jobs, who holds them, lanterns supplied tonight and the candles they took (R3A). */
  lamplighter?: { jobs: number; held: { id: EntityId; name: string }[]; lanterns: number; candles: number };
  /** A home: nights of candlelight left (R3A). */
  candle?: number;
  /** A specialized building that climbs levels: how its climb stands (R3H). */
  climb?: SpecializedClimbView;
  /** P12 (P12F): a building on the floodplain: what keeps a flood off it, or what would. */
  bank?: BuildingBankView;
  /** P12 (P12E): the mark a trouble left on it, and its anniversary's standing. */
  mark?: BuildingMarkView;
}

/**
 * R3 (R3H): a specialized building's climb, for the inspector's level line ("Two more good days of
 * timber carried off and the Lodge takes on a fourth hand"). Numbers only; the client words them.
 */
export interface SpecializedClimbView {
  /** 1 to `max`. */
  level: number;
  /** Its top level (the length of its def's levels). */
  max: number;
  /** Good days running toward the next level (positive), or failing days toward a slide (negative). */
  days: number;
  /** Good days running that climb a level, and failing days that slide one (the businesses' own). */
  upDays: number;
  downDays: number;
  /** What a good day is (`SpecializedLevelsDef.good`). */
  good: 'carried' | 'customers' | 'served' | 'full';
  /**
   * Today so far: units carried off of those made (`carried`), customers of the mark (`customers`),
   * businesses served without going short of those served (`served`), goods in store of the mark (`full`).
   */
  today: { have: number; need: number };
  /** What the next level brings, in words ("a fourth hand", "its woods out to 10 tiles"); empty at the top. */
  next: string[];
  /** What the level below has that this one gives up on a slide (empty at level 1). */
  lose: string[];
  /** It rests today (a frozen river): its days wait for the thaw. */
  resting?: true;
  /** The town holds more of what it makes than it can use (`carried`): no good day comes of it. */
  surplus?: true;
  /** A mill (`served`): the places taken and its room; a good day wants every place taken. */
  places?: { taken: number; room: number };
}

/** I1 (C3C): the Workforce report. Jobs per building and the town's totals. */
export interface WorkforceView {
  lines: {
    id: EntityId;
    def: string;
    role: string;
    jobs: number;
    workers: number;
    present: number;
  }[];
  jobs: number;
  employed: number;
  /** Adults and young residents without a job. */
  unemployed: number;
  vacancies: number;
}

/** The while-you-were-away letter (docs/spec/16-coop.md). */
export interface AwayLetter {
  seat: SeatId;
  since: number;
  days: number;
  entries: ChronicleEntryView[];
  /** [label, before, after]. */
  stats: [label: string, before: number, after: number][];
  notes: NoteView[];
  /** C3B: the letter's opening ("Dear Ada, you were away for three days..."), lines split by \n. */
  opening?: string;
  /** C3B: notable Chronicle entries since `since` that did not fit in `entries` (it keeps the newest). */
  more?: number;
}

// ---------------------------------------------------------------------------------------------
// I2 views (C4.0). Pennies throughout; goods as content ids.

export interface MarketLine {
  good: string;
  /** Today's price and the base price, pennies. */
  price: number;
  base: number;
  /** Units households wanted yesterday. */
  demand: number;
  /** Days of cover (stock / demand), one decimal. */
  cover: number;
  /** Daily prices, oldest first (up to 24 days). */
  history: number[];
  /** Price cap (0 = none) and subsidy percent. */
  cap: number;
  subsidy: number;
  // I2 (C4A), additive: what lies behind the price.
  /** Units in storehouses, stalls and output buffers now. */
  stock?: number;
  /** Where today's cover is pulling the price (base x the curve), pennies. */
  target?: number;
  /** One line on why the price is where it is ("Shelves are thin..."). */
  why?: string;
}

/** I2 (C4A): one building's profit per work day on the market page (a signal, not a cash flow). */
export interface ProfitLine {
  id: EntityId;
  def: string;
  /** Pennies per work day: output at market price less inputs, wages and upkeep. */
  perDay: number;
}

/** I2 (C4A): how one tier's households are faring with their basket. */
export interface TierBasketView {
  tier: TierId;
  households: number;
  /** Average savings per household, pennies. */
  savings: number;
  /** Basket groups in basket order, satisfaction 0 to 100 averaged over the tier's households. */
  groups: { id: string; name: string; satisfaction: number }[];
}

/** The Ledger's market page (prices, history, levers). */
export interface MarketView {
  lines: MarketLine[];
  // I2 (C4A), additive.
  /** Day index (0 = Spring day 1, year 1) of each line's history[0]. */
  firstDay?: number;
  /** Buildings with work or methods, most profitable first. */
  profits?: ProfitLine[];
  /** Needs satisfaction by tier, for tiers with households. */
  tiers?: TierBasketView[];
}

export interface LeversView {
  wageLevel: number;
  taxRate: number;
  /** Wages per day per job tier at the current level, pennies, in TIERS order. */
  wages: number[];
  // I3 (C5.0, C5B)
  marketDay?: number | null;
  quietHours?: boolean;
}

export interface LoansView {
  loans: { id: EntityId; principal: number; balance: number; rate: number; takenTick: number }[];
  /** Total owed and what can still be borrowed, pennies. */
  owed: number;
  available: number;
}

export interface LotView {
  id: EntityId;
  /** Zone content id. */
  zone: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rot: Rot4;
  desirability: number;
  style: string;
  buildingId: EntityId;
  // R2 (R2.0): the lot fields V3 draws (rows, gardens, corners, storeys). Optional in the view so a
  // view written before them still reads; the sim always fills `row` and `kind`.
  /** The road tile in front of the entrance (tile index). */
  frontage?: number;
  /** An id shared by the lots cut from one frontage run; 0 for none. */
  row?: EntityId;
  /** 'garden' for the tiles inside a block, never built on; absent reads 'plot'. */
  kind?: LotKind;
  /** A corner lot, fronting `frontage` (the entrance) and `frontage2`. */
  corner?: true;
  frontage2?: number;
  /** The storeys of the building grown on it (BuildingView.storeys), absent while empty. */
  storeys?: number;
}

/** The neighbors and the trade log (R1: the carrier trades; BalancesView carries its terms). */
export interface TradeView {
  /** Neighbors trading now, with the carrier's prices (buy and sell, pennies, by its current terms). */
  neighbors: {
    id: string;
    name: string;
    blurb: string;
    prices: { good: string; buy: number | null; sell: number | null }[];
  }[];
  /** Newest last. */
  log: { tick: number; neighbor: string; good: string; qty: number; pennies: number }[];
  /** The Trading Post building, or 0 when the valley has none. */
  postId: EntityId;
}

export interface CharterView {
  rank: RankId;
  /** The rank being worked toward, or null at the top. */
  next: RankId | null;
  charter: string;
  goals: {
    id: string;
    text: string;
    lane: 'hearth' | 'ledger' | 'shared';
    value: number;
    target: number;
    done: boolean;
  }[];
  ready: boolean;
  history: { rank: RankId; tick: number; seats: SeatId[] }[];
  /** R3 (R3.0): callings earned, in order (R3C; the board and the goal pill show them). */
  callings?: { id: string; name: string }[];
}

export interface InnovationView {
  id: string;
  name: string;
  blurb: string;
  /** 0 to 100. */
  progress: number;
  unlocked: boolean;
  tick?: number;
}

export interface PlanView {
  id: EntityId;
  name: string;
  by: SeatId;
  tick: number;
  items: PlanItem[];
  comments: { by: SeatId; tick: number; text: string }[];
  seenBy: SeatId[];
  status: 'open' | 'approved' | 'discarded';
  applied?: number;
  skipped?: number;
}

export interface RequestView {
  id: EntityId;
  from: SeatId;
  ask: RequestAsk;
  /** Readable ("12 bread at the market by Summer day 3"). */
  text: string;
  tick: number;
  status: 'open' | 'done' | 'withdrawn';
  closedTick: number;
  /** Goods and charm requests: how close they are. */
  progress?: { value: number; target: number };
}

export interface StoryView {
  arc: string;
  /** The character's full name. */
  name: string;
  species: string;
  residentId: EntityId;
  /** -1 before arrival; steps once the finale is done. */
  step: number;
  steps: number;
  /** The open step's hint, if any. */
  hint?: string;
  /** P7 (P7H): the open step's parts, when it is told in parts, each with whether it is done now. */
  parts?: { lane: 'hearth' | 'ledger' | 'either'; text: string; done: boolean }[];
}

/** A letter from a story character (arrival, each step, the finale). */
export interface LetterView {
  arc: string;
  from: string;
  residentId: EntityId;
  /** Lines split by \n. */
  text: string;
  tick: number;
  /** -1 hello, 0.. step letters, steps for the finale. */
  step: number;
}

export type LifeEventKind =
  | 'couple'
  | 'wedding'
  | 'birth'
  | 'apprentice'
  | 'retired'
  | 'seaside'
  /** R3 (R3.0): a resident became a master (R3B: the sign, a Chronicle line and a letter). */
  | 'master'
  /** R3: a master's household left the valley, or the master retired. */
  | 'masterLost';

// ---------------------------------------------------------------------------------------------
// R2 (R2.0): agents on the round.

/**
 * How a resident on the round is posed, for V3 to draw (folk sit at the places they chose, stand at
 * the stalls, and carry what they bought): read from an agent row by `agentPose` (view/agents.ts).
 * 'sit' is the row's anim AgentAnim.sit; 'carry' a row whose carry field holds a good (a mug, a slice).
 */
export type AgentPose = 'stand' | 'sit' | 'carry';

/** One agent row decoded ([id, x, z, y, heading, anim, carryGood + 1, flags]; readAgentRow in view/agents.ts). */
export interface AgentView {
  id: EntityId;
  x: number;
  z: number;
  y: number;
  heading: number;
  /** AgentAnim value. */
  anim: number;
  /** Good index carried, or -1. */
  carry: number;
  /** AgentFlags bits. */
  flags: number;
  pose: AgentPose;
}
