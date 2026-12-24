// Contracts: the zones-first Ledger. docs/spec/20-architecture.md, "R1 contracts", and
// docs/spec/13-ledger.md; who writes and reads what at runtime is in docs/build/r1-wave-notes.md.
// Additive changes only during the R1 wave. Per-family values are arrays indexed by GOOD_FAMILIES;
// per-good values by good index; per-bar values by DEMAND_KINDS. Content ids are strings, never keys.
import type { GoodFamily } from '@qoti/content';
import type { EntityId, SeatId } from './ids';

export type { GoodFamily };

// --- The carrier -------------------------------------------------------------------------------

/**
 * The carrier's rule for a family (docs/spec/13-ledger.md, The carrier and trade): Always buys up to
 * the reserve; Essentials only what a household, an open site or a resting business would otherwise
 * go without today (never Wares or Treats themselves); Never.
 */
export type CarrierRule = 'always' | 'essentials' | 'never';

/** The Ledger's terms for one family (carrier.setRule, carrier.setReserve). */
export interface CarrierFamily {
  rule: CarrierRule;
  /**
   * Days of cover to hold (Food, Fuel, Wares, Treats), or units beyond what open sites need
   * (Materials). From Summer day 4 to the thaw the season plan's winter marks stand in for Food and Fuel.
   */
  reserve: number;
  /** Sell what is over twice the reserve (never what a festival put by, nor under a winter mark). */
  sell: boolean;
  /** The Ledger set this family's rule by hand; until then the rule follows the rank's default. */
  set?: true;
  /**
   * The carrier buys for places too (carrier.setRule's `places`; 19-evenings.md, Supplies):
   * within the day's budget and never on the County tab. Absent or false: places draw only on what
   * the town holds above the reserve and the winter mark.
   */
  places?: boolean;
  /** The seat that last set `places` and the tick (credit for the fourth gap). */
  placesSet?: { seat: SeatId; tick: number };
}

/** A neighbor's terms for one family this season (R1A offers them; the season plan takes one). */
export interface DealOffer {
  /** Stable within the season: `${neighbor}:${family}:${side}`. */
  id: string;
  neighbor: string;
  family: GoodFamily;
  /** The carrier buys this family from them, or sells it to them. */
  side: 'buy' | 'sell';
  /** Percent of the neighbor's regional price, for the season. */
  percent: number;
}

/** The carrier: the peddler grown up, a cart at the valley gate at 10:00 and the boat. */
export interface CarrierState {
  /** One per family, in GOOD_FAMILIES order. */
  families: CarrierFamily[];
  /** Most pennies a day it may spend on imports (carrier.setBudget). */
  budget: number;
  /** Pennies spent on imports today, against the budget. */
  spentToday: number;
  /**
   * Pennies owed on the County tab: Food and Fuel carried for households that would otherwise go
   * without while the treasury could not pay. Works as the bank's loans do; capped a resident.
   */
  tab: number;
  /** Units bought by good index, for the last CARRIER_DAYS days, oldest first (today last). */
  bought: number[][];
  /** Units sold by good index, likewise. */
  sold: number[][];
  /** This season's deal offers, in neighbor order. */
  offers: DealOffer[];
  // R1A additions, absent until used.
  /**
   * Days of cover per family in hundredths (GOOD_FAMILIES order) at each day's end, oldest first,
   * a year's worth: the Balances book's history.
   */
  history?: number[][];
  /** Day index of the boat's last call at the River Dock; absent before its first. */
  boatDay?: number;
  // P12 (save version 13; P12I writes). docs/build/cycle-p12-one-valley.md, The trade page.
  /** Units the town has ever sold out of the valley, by good index: what a good's standing is counted from. */
  shipped: number[];
  /** Goods put first (good indexes, in the order they leave when the room out runs short); empty for today's order. */
  first: number[];
}

// --- The season plan ---------------------------------------------------------------------------

/** The Ledger's answers on the season card (docs/spec/13-ledger.md, The season plan; season.setPlan). */
export interface SeasonPlan {
  /** Days of every family the town uses to hold by the first day of winter (8 by default). */
  reserve: number;
  /** Food and Fuel set apart, or null to follow `reserve`. */
  food: number | null;
  fuel: number | null;
  /** This season's deal: a DealOffer id, or null for none. */
  deal: string | null;
  /** Where the builders go first: a zone id (a district from I4), or null. */
  buildFirst: string | null;
}

/** What season.setPlan carries: only the answers given change. */
export type SeasonPlanInput = Partial<SeasonPlan>;

// --- Demand ------------------------------------------------------------------------------------

/** The four demand bars, in DEMAND_KINDS order (Homes, Shops, Workshops, Farmland). */
export type DemandKind = 'homes' | 'shops' | 'workshops' | 'farmland';

/** Why a bar stands where it does; the view words it (docs/spec/13-ledger.md, Demand). */
export type DemandReasonCode =
  /** Homes: households would come (the town's pull is 25+) and jobs are open. */
  | 'newcomers'
  /**
   * Homes: newcomers hold back for want of good evenings: past `PlacesTuning.growthFreeHouseholds`
   * homes come only as fast as recent fair evenings send folk out (`value`: the percent out).
   */
  | 'quietEvenings'
  /**
   * Homes, at nothing: `value` homes stand empty with jobs open, and no family moves in (`want`: 'pull',
   * 'larder' or 'food', what they wait for). Worked out in the view, never saved.
   */
  | 'emptyHomes'
  /** Shops: households no outlet reaches (`value` of them). */
  | 'noOutlet'
  /** Shops: more than eight households an outlet. */
  | 'crowded'
  /** Workshops: `good` is short, and its raw good `from` is plentiful (or comes by carrier). */
  | 'short'
  /** Workshops: a made good no business makes yet while its raw good is made here (need 0.25). */
  | 'firstMaker'
  /** Farmland: Food under four days of cover. */
  | 'foodCover'
  /** Farmland: more than a third of `good`'s use came by carrier. */
  | 'imported'
  /** Any bar: the town needs more zoned land for it (the bar is lit). */
  | 'needsLand'
  /**
   * Any bar: a free, suitable lot exists, so growth is on its way (the bar is quiet). `value`
   * is the hour of the next growth pass that may start on it (9 to 16 by day, or the night's 1).
   */
  | 'lotWaiting'
  /**
   * Shops before Village rank, when the Shops zone is closed: a Market Stall placed by hand is
   * how to answer the bar (docs/build/cycle-r1b-land-businesses.md, design note b).
   */
  | 'marketStall'
  /**
   * Workshops, Farmland or Shops: businesses already stand built with nobody at work, so new
   * ones wait for newcomers to fill them (the bar is quiet; Homes come first).
   */
  | 'hands'
  /**
   * The R1 playtest: any bar: land of the kind is zoned, but no lot of it fronts a road (lots
   * are cut along roads), so nothing can start there (the bar is lit).
   */
  | 'noRoad'
  /** Any bar: free lots exist, but beyond every storehouse's porters (the bar is lit). */
  | 'outOfReach'
  /**
   * Workshops, Farmland: free lots exist, but none suits the trade the town wants (`good` is
   * what it makes, `want` the site want no lot meets; the bar is lit).
   */
  | 'unsuitable'
  /** Any bar: a lot waits, but the stores are short of `good` to start on it (the bar is quiet). */
  | 'materials'
  /**
   * Any bar: a lot waits its turn behind `value` grown sites going up already: the most at once,
   * the day's starts used on other land, or one business of its kind at a time (quiet).
   */
  | 'sitesBusy'
  /**
   * Shops: `value` places drew `PLACES.unservedVisitors` or more of an evening with
   * nothing to sell them and no outlet at their door (19-evenings.md, Shops follow the walkers).
   */
  | 'unservedPlaces';

export interface DemandReason {
  code: DemandReasonCode;
  /** The good it names, by id. */
  good?: string;
  /** The raw good behind a 'short' made good, by id. */
  from?: string;
  /** A count or amount the words use (households, days of cover in hundredths, an hour, sites). */
  value?: number;
  /** The site want behind an 'unsuitable' lot, as content names it (a trade's `wants` key). */
  want?: string;
}

/** What the town wants grown, from the growth passes (R1B at 01:00; P2 adds 13:00). */
export interface DemandState {
  /** 0 to 100 per bar, in DEMAND_KINDS order. */
  bars: number[];
  /** Per bar: lit when the town needs more zoned land, quiet while a free suitable lot exists. */
  lit: boolean[];
  /** Per bar, up to three reasons, strongest first. */
  reasons: DemandReason[][];
  /**
   * Save version 7: grown sites started on day `day` (the tick's day index), so the day's two
   * growth passes share one allowance (GROWTH_PER_DAY). A stale day reads as none started.
   */
  starts: { day: number; n: number };
}

// --- Businesses --------------------------------------------------------------------------------

/**
 * What a business's level and retooling read (docs/spec/13-ledger.md, Levels and Choosing a
 * trade; R1B keeps them). Days count at each day's end; "today" fields reset at midnight.
 */
export interface BusinessCounters {
  /** Days in a row meeting the next level's terms (positive) or failing this level's (negative). */
  levelDays: number;
  /** Units made and sold today (steady custom: four fifths of what it made). */
  madeToday: number;
  soldToday: number;
  /** Shops: customers served today. */
  customersToday: number;
  /** It went without its raw good at some point today (reliable inputs; the carrier's counting). */
  shortToday: boolean;
  /** Days its own good has been in surplus (it retools after six when another is short). */
  surplusDays: number;
  /** Days its site wants have not been met (it retools after three, pinned or not). */
  siteDays: number;
  /** Working days its keeper has kept it (level 3 until R3's masters). */
  keeperDays: number;
  /**
   * The day index its last master left or retired (19-evenings.md, Masters: losing one): it
   * keeps its level `MASTERY.graceDays` days from then, then slides as the levels pass slides any
   * business. Absent while it has a master, or never had one.
   */
  masterGone?: number;
  /**
   * The 8-to-9 migration: it reached level 3 on its keeper's working days before masters
   * existed, and keeps level 3 without a master (13-ledger.md, Levels); it can still slide for the
   * other reasons. Cleared once a master works there.
   */
  levelKept?: true;
}

// --- Views -------------------------------------------------------------------------------------

export interface DemandBarView {
  kind: DemandKind;
  /** 0 to 100. */
  value: number;
  lit: boolean;
  reasons: DemandReason[];
  /** The hover text, one line per reason ("Cloth is short and wool is plentiful"). */
  why: string[];
}

/** `demand.updated`: the four bars, in DEMAND_KINDS order. */
export interface DemandView {
  bars: DemandBarView[];
  /**
   * Pattern sites calling a trade the town needs to the free lots near them (the Zones
   * overlay's glyph, a lot's peek, a place's card), sorted by place then trade. Absent when none.
   */
  calls?: TradeCallView[];
}

/**
 * A pattern site a Town Book specialty pairs with a good a trade (or its master) makes,
 * while the town needs that trade: it calls the trade to the free lots near it (13-ledger.md,
 * Choosing a trade: place).
 */
export interface TradeCallView {
  /** The site's place id (`site:<pattern>:<anchor>`). */
  place: string;
  pattern: string;
  /** The site's anchor tile. */
  anchor: number;
  /** The trade called (content trade id). */
  trade: string;
  /** The good the specialty pairs the pattern with (its icon). */
  good: string;
  /** Free lots of the trade's zone within PLACE_CALL_TILES whose ground suits the trade, sorted ids. */
  lots: EntityId[];
}

/** A flavor of a family, as the Balances book shows it. */
export interface FlavorView {
  good: string;
  /** On a shelf in reach of some home, or in a pantry, in the last three days (variety). */
  onOffer: boolean;
  /** Made in the valley: a business or specialized building makes it. */
  made: boolean;
  /** Units in store. */
  stock: number;
}

/** One family's balance (docs/spec/13-ledger.md, Reports: Balances). */
export interface BalanceLine {
  family: GoodFamily;
  /** Units in store across the town (stores, shelves, output buffers). */
  stock: number;
  /** Units the town uses a day (yesterday's use, or the baskets' want if that is more). */
  use: number;
  /** Days of cover, in hundredths: the amount. */
  cover: number;
  /** Its flavors, in goods order: the variety. */
  flavors: FlavorView[];
  /** Pennies: the average of its flavors' prices, weighted by what was bought yesterday. */
  price: number;
  /** Units the carrier brought in and took out, today and yesterday. */
  carriedIn: number;
  carriedOut: number;
  carriedInYesterday: number;
  carriedOutYesterday: number;
  rule: CarrierRule;
  reserve: number;
  sell: boolean;
  /** The season plan's winter mark, from Summer day 4 to the thaw; else null. */
  mark: number | null;
  /** Days of cover in hundredths at each day's end, oldest first, up to a year (R1A keeps it). */
  history: number[];
  /** Units places drew last night and the night before (lanterns, fires, cloth); absent before R3A. */
  drawnByPlaces?: { lastNight: number; before: number };
  /** The carrier buys this family for places too (CarrierFamily.places). */
  forPlaces?: boolean;
}

/** `balances.updated`: the five families and the carrier's purse, for the Ledger's top bar and book. */
export interface BalancesView {
  /** In GOOD_FAMILIES order. */
  lines: BalanceLine[];
  /** Pennies: the carrier's daily budget and what it spent today. */
  budget: number;
  spentToday: number;
  /** Pennies on the County tab, and its cap. */
  tab: number;
  tabCap: number;
  /** The valley road is closed by snow today: the carrier does not come. */
  passClosed: boolean;
  /** And it is shut by choice, for the season, not by snow. */
  passBarred?: true;
  plan: SeasonPlan;
  offers: DealOffer[];
  /** The trade page (the Balances book's first tab). Optional for the contract's sake; the sim always fills it. */
  trade?: TradePageView;
}

// --- The trade page ------------------------------------------------------------------------
// docs/build/cycle-p12-one-valley.md, The trade page. Derived on every read from saved state (the
// carrier's record, `shipped`, `first`, the lean and the masters); nothing here is saved.

/** The trade page's three lists: what leaves the valley, what comes in, what stays. */
export type TradeList = 'sell' | 'buy' | 'keep';

/**
 * Why a good stays: selling its family is off ('switch'), its family's rule is Never ('never'), no
 * neighbor buys it ('nobody'), or it is only ever a maker's raw good ('input').
 */
export type TradeKept = 'switch' | 'never' | 'nobody' | 'input';

/** Why a good cannot be put first now: a Hamlet, a good the town does not sell, or the list is full. */
export type FirstRefusal = 'hamlet' | 'notSold' | 'full';

/** One good on the trade page. */
export interface TradeGoodView {
  good: string;
  list: TradeList;
  /** Why it is kept (keep rows only). */
  kept?: TradeKept;
  /** Units the cart, the boat and the buyer's cart took at the last visit, and the pennies they left. */
  sold: number;
  soldPennies: number;
  /** Units the carrier brought at the last visit, and the pennies it took for them. */
  bought: number;
  boughtPennies: number;
  /** Units in the town now. */
  stock: number;
  /** A good on sale: units over what its family keeps, waiting for room on the cart. */
  over: number;
  /** Units ever shipped out of the valley, and the standing they make. */
  shipped: number;
  standing: number;
  /** What a unit shipped counts for: 1, 2 for a lean good or a master's good, 4 for both. */
  factor: number;
  /** A lean good, and a master's good. */
  lean: boolean;
  master: boolean;
  /** Asked for by name (standing at `TradePageView.askedAt`), and one of the goods the town is known for. */
  asked: boolean;
  known: boolean;
  /** Made in the valley: a built business or specialized building makes it. */
  made: boolean;
  /** Its place among the goods put first (0 leads), or -1. */
  first: number;
  /** Why it cannot be put first now; null when it can, or already is. */
  refusal: FirstRefusal | null;
  /** Units still owed on contracts taken on (absent with none): they go before any other sale. */
  contract?: number;
}

/** The buyer's cart: what it takes a day of the goods the town is known for, outside the cart's room. */
export interface BuyerView {
  /** Units a day, at the next visit. */
  units: number;
  /** Units a day with a lively place by the Trading Post (to say so when there is none). */
  livelyUnits: number;
  /** Last evening drew `livelyFolk` folk to a place within `reach` tiles of the post. */
  lively: boolean;
  /** The liveliest place by the post last evening: its name and visitors, or null with none in reach. */
  place: string | null;
  folk: number;
  livelyFolk: number;
  reach: number;
}

/** A master's good the valley leans to that no master in town makes yet. */
export interface MasterHintView {
  good: string;
  /** The master who makes it ("master fisher"). */
  title: string;
  /** The good the master's trade makes before a master comes ("fish"). */
  from: string | null;
}

/** `BalancesView.trade`: the steward's page. */
export interface TradePageView {
  /** In list order (sell, buy, keep); within a list the asked-for and known-for goods first, then by coins at the last visit. */
  goods: TradeGoodView[];
  /** The last visit: units out by the cart, the boat and the buyer's cart, and the room they had. */
  out: number;
  room: number;
  /** The cart's own room out, and whether the boat called at the last visit. */
  cartRoom: number;
  boat: boolean;
  /** A Trading Post stands; units another cart would add (0 with none, or with the carts full). */
  post: boolean;
  nextCart: number;
  /** Rank 'hamlet' or later (the head's words differ before a Trading Post). */
  rank: string;
  /** The buyer's cart, while the town is known for something and a Trading Post stands; else null. */
  buyer: BuyerView | null;
  /** Goods that may be put first at this rank (0 in a Hamlet). */
  firstLimit: number;
  /** The thresholds, for the words: asked for, known for. */
  askedAt: number;
  knownAt: number;
  /** The valley's lean's goods (ids), empty with no lean. */
  leanGoods: string[];
  /** Masters' goods the valley leans to that no master makes yet. */
  masterHints: MasterHintView[];
  /** Trade contracts taken on with goods still to send, oldest first (absent with none): they load first. */
  contracts?: TradeContractView[];
}

/** A trade contract under way, as the trade page's orders list it. */
export interface TradeContractView {
  id: number;
  neighborName: string;
  /** A content good id. */
  good: string;
  amount: number;
  /** Units sent so far, and still to send. */
  delivered: number;
  left: number;
  /** Pennies a unit sent, and a unit short at the deadline. */
  price: number;
  fee: number;
  /** The day it is judged (days since the valley began). */
  deadline: number;
  /** Units the town holds of the good now above its reserve and winter mark (what the cart may load). */
  holds: number;
  /** The deadline falls in winter. */
  winter: boolean;
}

/** `business.updated`: a business or specialized building, for the Businesses book. */
export interface BusinessView {
  id: EntityId;
  def: string;
  /** The trade, or null for a specialized building. */
  trade: string | null;
  /** 1 to 3 (specialized buildings are 1). */
  level: number;
  /** The keeper, or 0 while it has none. */
  keeperId: EntityId;
  pinned: boolean;
  /** Hands at work and the crew its level wants. */
  hands: number;
  crew: number;
  /** Its state in words ("Baking", "Resting: no grain; the carrier brings some at ten"). */
  status: string;
  /** Days toward the next level (positive) or toward sliding back (negative). */
  levelDays: number;
  /** Specialized buildings with a capacity: businesses (or homes) served in reach, and how many it may serve. */
  served?: { count: number; capacity: number };
  /**
   * What the business takes and pays on a work day with the full crew, in pennies (goods made at
   * market price; goods used, wages and upkeep): the profit line of the book. Built businesses only;
   * computed where the view is built, never stored.
   */
  profit?: { takes: number; pays: number };
  // R3, absent until they apply (19-evenings.md, Masters).
  /** The master on its crew, or absent. */
  masterId?: EntityId;
  /** The master's good it makes while a master is on the crew (a good id). */
  masterGood?: string;
  /** Apprentices serving under its master, sorted. */
  apprentices?: EntityId[];
  /** Days left of the grace after its last master went, before it slides. */
  graceDays?: number;
}
