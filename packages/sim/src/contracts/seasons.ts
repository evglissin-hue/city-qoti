// State contracts: seasons and weather, warmth, festivals, renown, commissions, the River
// Dock, nature and the Field Guide, threats, the Watch, raids and trials; plus the first days guide
// . docs/spec/20-architecture.md, "I3 contracts", and docs/build/i3-wave-notes.md for who owns
// what at runtime. Additive changes only during the I3 wave. Per-good values are arrays (or
// [good, qty] pairs) by good index; content ids are strings, never object keys. Nobody is ever
// hurt (P35): there is no state for injuries or destroyed homes, only goods, condition, mood
// and morale, all recoverable.
import type { MoveState } from './hamlet';
import type { EntityId, Rect, SeatId } from './ids';
import type { RaidHeld } from './onevalley';
import type { TradeLogEntry } from './village';

/** Season index: 0 spring, 1 summer, 2 autumn, 3 winter (SEASON_IDS in constants). */
export type SeasonIndex = 0 | 1 | 2 | 3;

// --- Weather -----------------------------------------------------------------------------

/** Daily weather kinds (content.weather ids). */
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' | 'heat';

export interface WeatherDay {
  /** Absolute day index (0 = Spring day 1, year 1). */
  day: number;
  kind: WeatherKind;
}

/** A weather event (content.events id: flood, drought, early-frost, cold-snap, circus). */
export interface WeatherEvent {
  id: EntityId;
  event: string;
  /** Tick it starts and the tick it ends (exclusive). */
  start: number;
  end: number;
  /** Tick it was first forecast (the barometer and the season card show it from then). */
  forecastTick: number;
}

export interface WeatherState {
  /** Today's weather. */
  today: WeatherKind;
  /** The next days, up to WEATHER_FORECAST_DAYS (2), nearest first. */
  forecast: WeatherDay[];
  /** Scheduled and running events, sorted by start then id. */
  events: WeatherEvent[];
  river: {
    frozen: boolean;
    /** Tick it froze, or -1 while open. */
    frozenTick: number;
    /**
     * The skating spots, fixed at the freeze (tile indexes, row-major), so a seat joining
     * mid-freeze sees the spots its partner sees whatever was built on the bank since. Absent while open.
     */
    spots?: number[];
  };
}

// --- Warmth ------------------------------------------------------------------------------

/** A household's winter (Household.warmth). Absent outside winter and in valleys before I3. */
export interface HouseholdWarmth {
  /** Firewood burned today (units). */
  burnedToday: number;
  /** Hours cold so far today. */
  coldHours: number;
  /** Days cold this winter. */
  coldDays: number;
}

/** The town's warmth counters, for the winter trial and the Warm Hearths achievement. */
export interface WarmthStats {
  /** Year index of the winter being counted (0 = year 1), -1 before the first. */
  winter: number;
  /** Household-days cold this winter. */
  coldHouseholdDays: number;
  /** Households cold for a whole day this winter (sorted ids). */
  coldHouseholds: EntityId[];
}

// --- Festivals, renown, commissions and the River Dock -----------------------------------

/** Where a festival is held: a rect of open ground (6x6 or more) or a pattern site. */
export type FestivalSite = { rect: Rect } | { pattern: string; anchor: number };

export interface FestivalPlan {
  /** Content festival id (one per season). */
  festival: string;
  season: SeasonIndex;
  /** Year index (0 = year 1). */
  year: number;
  site: FestivalSite | null;
  /** Up to FESTIVAL_MENU_MAX goods: [good index, qty] wanted, and what is reserved so far. */
  menu: [good: number, qty: number][];
  reserved: [good: number, qty: number][];
  /** Content twist id, '' for none. */
  twist: string;
  /** 'none', a resident musician (`musician`) or a bandstand. */
  music: 'none' | 'resident' | 'bandstand';
  musician: EntityId;
  /** Seat that last changed the plan, and when. */
  by: SeatId;
  tick: number;
}

export interface FestivalOutcome {
  attendance: number;
  /** Joy parts, each 0 to 100 (12-hearth.md, Festivals). */
  joy: { site: number; variety: number; menu: number; music: number; twist: number };
  /** 1 to 5. */
  stars: number;
  // C5B additions (absent in valleys before them).
  /** Residents within walking reach of the site (attendance is out of these). */
  invited?: number;
  /** The score stars come from: joy x turnout, 0 to 100. */
  score?: number;
  /** Menu units eaten. */
  eaten?: number;
}

export interface FestivalRecord {
  season: SeasonIndex;
  year: number;
  festival: string;
  stars: number;
  twist: string;
}

export interface FestivalState {
  /** This season's plan, or null before anyone plans it. */
  plan: FestivalPlan | null;
  /** Temporary festival pieces placed for it (decor ids, sorted). */
  pieces: EntityId[];
  /** True from 18:00 to 22:00 on the festival day. */
  live: boolean;
  /** The last festival's outcome, until the next one starts. */
  outcome: FestivalOutcome | null;
  /** Last FESTIVAL_HISTORY_MAX festivals, oldest first. */
  history: FestivalRecord[];
  /** Residents going to tonight's festival (chosen at 18:00, sorted), absent outside one. */
  guests?: EntityId[];
}

export interface RenownEntry {
  tick: number;
  /** What earned it: 'festival', 'raid', 'pattern', 'story', 'send-off', 'commission'. */
  source: string;
  points: number;
}

export interface RenownState {
  points: number;
  /** 0 to 5 (content.renown thresholds). */
  level: number;
  /** Last RENOWN_LOG_MAX entries, oldest first. */
  log: RenownEntry[];
}

export interface Commission {
  id: EntityId;
  /** Content commission id. */
  def: string;
  /** Who asks: a neighbor id or a visitor name. */
  from: string;
  status: 'offered' | 'accepted' | 'done' | 'declined' | 'expired';
  offeredTick: number;
  /** Tick it must be done by (from acceptance); 0 while offered. */
  deadlineTick: number;
  /** 0 to 100. */
  progress: number;
}

export interface CommissionsState {
  /** Offered, accepted and recently closed, sorted by id. */
  list: Commission[];
}

/** A boat at or bound for the River Dock (an entity from nextId). The carrier sails it. */
export interface Boat {
  id: EntityId;
  /** Neighbor id it trades for. */
  neighbor: string;
  selling: [good: number, qty: number][];
  buying: [good: number, qty: number][];
  arriveTick: number;
  departTick: number;
  /** Tile it moors at (the dock's water edge), -1 while away. */
  tile: number;
}

export interface DockState {
  /** Sorted by id. */
  boats: Boat[];
  /** Last TRADE_LOG_MAX entries, oldest first. */
  log: TradeLogEntry[];
}

// --- Nature and the Field Guide ----------------------------------------------------------

/** The six habitats, in HABITAT_IDS order (12-hearth.md, Nature). */
export type HabitatId = 'pollinator' | 'wetland' | 'hedgerow' | 'woodland' | 'meadow' | 'garden';

export interface FieldGuideEntry {
  /** Content wildlife id. */
  species: string;
  firstTick: number;
  /**
   * Seats credited with the first sighting: those who placed the pieces that made the
   * habitat where it was seen, like pattern credit; the seats connected then for wild places.
   */
  seats: SeatId[];
  /** Sightings so far. */
  count: number;
}

export interface NatureState {
  /**
   * Habitat scores 0 to 255, HABITAT_IDS.length x CHUNKS (6 x 144): habitat h of chunk c at
   * h * CHUNKS + c. A plain array so it saves and hashes as JSON like the other slices.
   */
  habitats: number[];
  /** Sorted by species id. */
  guide: FieldGuideEntry[];
  /** Up to 3 species ids whose hints the Field Guide shows. */
  hints: string[];
  /**
   * Save version 16: hours each species not in the Field Guide yet could have been seen and was not, sorted by
   * species. Every one of them makes the next hour likelier; the first sighting takes the row away.
   */
  missed: [species: string, hours: number][];
  /** Summer pests per farm: [building id, permille of yield lost], sorted by id. */
  pests: [farm: EntityId, permille: number][];
  /**
   * Chunks changed since the last habitats pass, sorted; absent when none, so a
   * valley that never changed hashes as before. The 02:00 pass recomputes these plus a rolling sixth.
   */
  dirty?: number[];
}

// --- Threats, the Watch, raids and trials -------------------------------------------

export type RaidBand = 'small' | 'medium' | 'large';
/** The map edge a raid comes from. */
export type RaidSide = 'n' | 'e' | 's' | 'w';

export interface ScheduledRaid {
  season: SeasonIndex;
  year: number;
  /** Day of the season (1 to 6) it comes, at dusk. */
  day: number;
  side: RaidSide;
  band: RaidBand;
  /** Raiders it will bring. */
  strength: number;
  /** Tick the signs appear (two days before, three with a watchtower, less in fog). */
  telegraphTick: number;
  /** Sign ids shown so far: 'tracks', 'crows', 'letter'; P12C adds 'scout' or 'scout-seen'. */
  signs: string[];
}

export interface RaidRecord {
  tick: number;
  band: RaidBand;
  side: RaidSide;
  /** Units taken and not recovered. */
  stolen: number;
  captured: number;
  repelled: boolean;
}

export interface ThreatState {
  /** Pressure in permille of the raid threshold (1000 = a raid is due next season). */
  pressure: number;
  /** Today's deterrence parts, permille each: walls, towers, lanterns, the Watch. */
  deterrence: { walls: number; towers: number; lanterns: number; watch: number };
  scheduled: ScheduledRaid | null;
  /** Absolute day indexes of this winter's wolf nights (howling the evening before). */
  wolves: number[];
  /** Last RAID_HISTORY_MAX raids, oldest first. */
  history: RaidRecord[];
  /** Captured raiders waiting for bandit.decide, kept after the raid ends (raider ids, sorted). */
  captives: EntityId[];
}

export interface WatchState {
  /** Volunteers, sorted by id. */
  members: EntityId[];
  /** The Ledger's target size. */
  target: number;
  /** 100 to 160 (strength factor in percent). */
  training: number;
  /** 0 to 100. */
  morale: number;
  /** Up to 3 guard tiles (tile indexes). */
  posture: number[];
  /** Members on duty today, sorted by id. */
  duty: EntityId[];
  /** Pennies a day for training and gear. */
  budget: number;
}

export interface Raider {
  id: EntityId;
  tile: number;
  move: MoveState | null;
  /** 0 to 10. */
  morale: number;
  load: [good: number, qty: number][];
  state: 'approach' | 'loot' | 'flee' | 'captured' | 'gone';
  /** Building it is heading for, 0 when none. */
  target: EntityId;
}

export interface WatchInRaid {
  resident: EntityId;
  state: 'guard' | 'intercept' | 'shaken' | 'home';
  /** 0 to 10. */
  morale: number;
}

export interface LiveRaid {
  id: EntityId;
  startTick: number;
  side: RaidSide;
  band: RaidBand;
  /** Sorted by id. */
  raiders: Raider[];
  /** Sorted by resident id. */
  watch: WatchInRaid[];
  bell: boolean;
  lanterns: boolean;
  /**
   * The spots that hold tonight, sorted by id, written at the raid's start.
   * Absent on a raid begun before save version 13, which plays out as raids did.
   */
  held?: RaidHeld[];
}

export interface TrialState {
  kind: 'winter' | 'raid' | 'flood';
  /** The Charter it seals. */
  charter: string;
  season: SeasonIndex;
  year: number;
  status: 'upcoming' | 'running' | 'passed' | 'failed';
  /** What it measured so far, as [name, value] pairs. */
  measured: [name: string, value: number][];
}

// --- The first days guide ----------------------------------------------------------------

/**
 * What one of the two founding families asked for as it came in at the gate (docs/spec/12-hearth.md, The first
 * asks), and what has come of it. It stands in the Wishes book as a wish like any other (`wishId`).
 */
export interface FirstAsk {
  /** Whose lens it is a job for: each family asks one of a pair. */
  lens: 'hearth' | 'ledger';
  /** The wish's template: one of content's `wishes` or `foundingWishes`. */
  wish: string;
  /** The open wish, or 0 once they have it or have let it go. */
  wishId: EntityId;
  residentId: EntityId;
  householdId: EntityId;
  /** The tick they got it, -1 until then. */
  had: number;
  /** The tile of what they got (the bench, the tree, the far end of the path, their new work's door), -1 until then. */
  at: number;
  /** The tick one of the family first spent an evening there, -1 until then. */
  evening: number;
}

export interface GuideState {
  /** What the founding families asked for, the Hearth's first; empty in a valley nobody was shown round. Save version 16. */
  asks: FirstAsk[];
  /** Save version 11: how many tasks are done. Before it, the index of the open step. */
  step: number;
  /**
   * Save version 11: by task, in the content guide's order: the tick it was done, 0 or absent
   * while it is open, -1 when the guide finished without it (the together task in a valley one seat
   * ever joined). Before it, the done ticks of the finished steps, in step order.
   */
  doneTicks: number[];
  /** Per seat: the seat hid the guide (guide.setHidden). Indexed by seat. */
  hidden: boolean[];
  /** Finished, timed out (GUIDE_LAST_DAY) or never shown (migrated valleys, sandbox, settings.guide off). */
  over: boolean;
}

// --- Town counters ------------------------------------------------------------------------

/** Town counters added in I3 (achievements, the Charter trial, together moments). */
export interface SeasonsStats {
  /** Raids repelled with nothing stolen (The Gate Held). */
  raidsHeld: number;
  /** Winters where nobody was cold (Warm Hearths). */
  warmWinters: number;
  /**
   * Optional so saves stay at version 6: winters where the carrier brought no Food or Fuel
   * and nobody went hungry or cold (A Winter Without Imports). Absent until the first one closes.
   */
  importFreeWinters?: number;
  /** This winter's tally, written each morning of winter: true once anything was imported or anyone was hungry. Absent outside winter. */
  winterImported?: boolean;
  /** Best festival stars so far (Five Stars). */
  bestStars: number;
  /** Together moments that happened, by kind: [kind, count], sorted by kind. */
  together: [kind: string, count: number][];
}
