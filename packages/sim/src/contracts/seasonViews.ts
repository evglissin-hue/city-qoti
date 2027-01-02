// View contracts: what the worker sends the client about seasons, weather, festivals,
// renown, commissions, the River Dock, nature, threats, the Watch, raids, trials and the guide.
// docs/spec/20-architecture.md, "I3 contracts". Views name goods and content by id, never by index.
import type { EntityId, SeatId } from './ids';
import type { FloodExposedView, RaidHeldView } from './onevalley';
import type { RaidBand, RaidSide, SeasonIndex, WeatherKind } from './seasons';
import type { WindView } from './town';

export interface WeatherEventView {
  id: EntityId;
  /** Content event id. */
  event: string;
  name: string;
  start: number;
  end: number;
  forecastTick: number;
  /** Running now. */
  active: boolean;
  /**
   * A flood still to come: the buildings on the floodplain it would reach (neither
   * sandbagged nor sheltered), richest in stored goods first.
   */
  exposed?: FloodExposedView[];
}

/** Weather in the top bar and the barometer. */
export interface WeatherView {
  today: WeatherKind;
  /** Up to 2 days ahead, nearest first: [absolute day, kind]. */
  forecast: [day: number, kind: WeatherKind][];
  events: WeatherEventView[];
  frozen: boolean;
  /** The day's wind (`windOf`), which a works' smoke drifts with; V5B's one wind follows it. */
  wind?: WindView;
}

/**
 * The threat pressure as a band, for words in both lenses: calm, rising (half
 * way to a raid) or high (a raid is due). The Hearth reads this, never the number.
 */
export type PressureBand = 'calm' | 'rising' | 'high';

/** What a seat sees of a coming raid. The Hearth lens never shows raw pressure (P36). */
export interface ThreatView {
  /** Telegraphed raid, or null when none is coming. */
  band: RaidBand | null;
  side: RaidSide | null;
  /** Whole days until it comes (0 = tonight). */
  daysLeft: number | null;
  /** Signs seen so far: 'tracks', 'crows', 'letter'; P12C adds 'scout' and 'scout-seen'. */
  signs: string[];
  /** Wolves are expected tonight. */
  wolvesTonight: boolean;
  /** Ledger lens only: pressure in permille of the threshold. */
  pressure?: number;
  /** Captured raiders waiting for bandit.decide, either seat deciding. */
  captives?: EntityId[];
  /**
   * The unseen scout's way, from the raid's side to the richest store's door (tiles,
   * z * MAP_SIZE + x), while the signs hold 'scout' and until the raid comes: his footprints.
   */
  scoutPath?: number[];
  /**
   * The stores the coming raid would make for, the richest first (three at most), as they stood when
   * this was sent: a door to post the Watch at. Only while a raid is telegraphed.
   */
  doors?: EntityId[];
  /**
   * The pressure as a band, for both lenses (`band` above is the coming raid's
   * size). Absent while raids cannot come (Peaceful, or before Village rank).
   */
  pressureBand?: PressureBand;
}

/** The season card that opens each evening (C5F draws it). */
export interface SeasonCardView {
  season: SeasonIndex;
  year: number;
  name: string;
  /** This season's festival and its absolute day. */
  festival: { id: string; name: string; day: number };
  /** Lines for the Charter or trial steps that matter this season. */
  steps: string[];
  weather: WeatherView;
  threat: ThreatView;
}

/** One line of the season report, from one track's builder in view/season/. */
export interface SeasonReportLine {
  /** 'evening', the evenings and gaps, and 'hand', the season's undertakings, on the cross-lane page. */
  track: 'weather' | 'festival' | 'nature' | 'threat' | 'evening' | 'hand';
  text: string;
  /** A number worth showing beside the line (stars, species, units lost). */
  value?: number;
  /** Seats a cross-lane line credits by name. */
  seats?: SeatId[];
}

/** The two-page season report that closes a season. */
export interface SeasonReportView {
  season: SeasonIndex;
  year: number;
  /** What the season was called for its two undertakings ("The Dry Summer of the Traveling Players"). */
  name?: string;
  hearth: SeasonReportLine[];
  ledger: SeasonReportLine[];
  /**
   * The cross-lane lines, first on the joint spread (17-presentation.md, the
   * season report as one spread): where one lane's work fed the other's, the gaps closed and the
   * season's evenings. The same data in both lenses; absent before R2C and in a season with none.
   */
  together?: SeasonReportLine[];
}

export interface FestivalPlanView {
  festival: string;
  /** 'rect' with x0, z0, x1, z1, or 'pattern' with its id and anchor tile. */
  site: { rect: [number, number, number, number] } | { pattern: string; anchor: number } | null;
  /** Goods by id: [good, wanted, reserved]. */
  menu: [good: string, qty: number, reserved: number][];
  twist: string;
  music: 'none' | 'resident' | 'bandstand';
  musician: EntityId;
  by: SeatId;
}

export interface FestivalView {
  /** This season's festival. */
  festival: { id: string; name: string; season: SeasonIndex };
  /** Absolute day it is held. */
  day: number;
  plan: FestivalPlanView | null;
  pieces: EntityId[];
  live: boolean;
  /** Twist ids that may be planned now (in season, every good they name to be had). */
  offered?: string[];
}

export interface FestivalResultView {
  festival: string;
  season: SeasonIndex;
  year: number;
  attendance: number;
  joy: { site: number; variety: number; menu: number; music: number; twist: number };
  stars: number;
  twist: string;
  /** Residents in walking reach (attendance is out of these). */
  invited?: number;
  /** Joy x turnout, 0 to 100: what the stars come from. */
  score?: number;
}

export interface RenownView {
  points: number;
  level: number;
  name: string;
  /** Points needed for the next level, null at the top. */
  next: number | null;
  log: { tick: number; source: string; points: number }[];
}

export interface CommissionView {
  id: EntityId;
  def: string;
  name: string;
  from: string;
  status: 'offered' | 'accepted' | 'done' | 'declined' | 'expired';
  offeredTick: number;
  deadlineTick: number;
  progress: number;
  /** Readable ask ("12 pies to Millhaven"). */
  ask: string;
}

export interface DockView {
  boats: {
    id: EntityId;
    neighbor: string;
    selling: [good: string, qty: number][];
    buying: [good: string, qty: number][];
    arriveTick: number;
    departTick: number;
    moored: boolean;
  }[];
  /** The river is frozen: no boats until spring. */
  frozen: boolean;
  /** A River Dock stands. */
  built?: boolean;
}

/** A Field Guide hint for a species not found yet. */
export interface FieldGuideHintView {
  species: string;
  name: string;
  kind: string;
  hint: string;
}

export interface FieldGuideEntryView {
  species: string;
  name: string;
  kind: string;
  firstTick: number;
  seats: SeatId[];
  count: number;
  flavor: string;
}

export interface WatchView {
  members: EntityId[];
  target: number;
  training: number;
  morale: number;
  /** Guard tiles as [x, z]. */
  posture: [number, number][];
  duty: EntityId[];
  /** Coins a day. */
  budget: number;
  /** Members x training x morale, as a whole number for the panel. */
  strength: number;
  /** The last raids its morale counts (three at most), oldest first: true where the town saw them off. Absent before the first. */
  raids?: boolean[];
}

/** The live raid, for its few controls. */
export interface RaidView {
  id: EntityId;
  side: RaidSide;
  band: RaidBand;
  raiders: number;
  fled: number;
  captured: number;
  bell: boolean;
  lanterns: boolean;
  /** Captured raiders waiting for bandit.decide. */
  captures: EntityId[];
  /** The spots holding tonight, sorted by id; absent or empty when none. */
  held?: RaidHeldView[];
}

export interface RaidResultView {
  tick: number;
  band: RaidBand;
  side: RaidSide;
  stolen: [good: string, qty: number][];
  /** Condition points lost across buildings. */
  damage: number;
  captured: number;
  repelled: boolean;
  renown: number;
  /** Watch morale change. */
  morale: number;
  /** The spots that held as the raid began, sorted by id; absent or empty when none. */
  held?: RaidHeldView[];
}

export interface TrialView {
  kind: 'winter' | 'raid' | 'flood';
  name: string;
  blurb: string;
  charter: string;
  season: SeasonIndex;
  year: number;
  status: 'upcoming' | 'running' | 'passed' | 'failed';
  measured: [name: string, value: number][];
}

/** One task on the first days guide's lists. */
export interface GuideTaskView {
  id: string;
  /** Whose list it is on; 'both' is on both. */
  lens: 'hearth' | 'ledger' | 'both';
  /** A few words, something to do. The surveyor's note is content: `content.guide.steps`, by id. */
  title: string;
  /** What counts. */
  hint: string;
  /** Where Show me points, resolved to this valley. */
  point?: GuidePointView;
  done: boolean;
  /**
   * Left off the lists for now: another kind of valley's task, or the together task while only one seat has ever
   * joined.
   */
  skipped?: boolean;
  /** Its place in the order this valley takes its tasks up in, from 0. Absent for another kind of valley's. */
  place?: number;
  /** How far along it is while it is open, [so far, wanted], when it is a number of something. */
  count?: [number, number];
}

/** What a task points at, on this valley's map. `variant` is the piece the tool is to hold. */
export interface GuidePointView {
  tool?: string;
  variant?: string;
  panel?: string;
  overlay?: string;
  tile?: [number, number];
}

/**
 * What one of the two founding families asked for as it came in (docs/spec/12-hearth.md, The first asks): who stands
 * there wanting what, in their own words, and how it stands now.
 */
export interface FirstAskView {
  /** Whose job it is: of a pair, whoever has this lens is the one who was asked. */
  lens: 'hearth' | 'ledger';
  /** The task it is asked for in. */
  task: string;
  residentId: EntityId;
  /** Their given name, which is all anybody gives at a gate. */
  name: string;
  /** What it is (the wish's template), and the home it is wanted by. */
  wish: string;
  homeId: EntityId;
  /** What they say while they wait, and what they say once they have it. */
  said: string;
  thanks: string;
  /** They have it: the tile it is on. */
  at?: [number, number];
  /** One of the family has spent an evening there. */
  evening: boolean;
}

/**
 * The first days guide. The guide is two task lists done in any order, in `tasks`; `id`,
 * `lens`, `letter`, `hint` and `point` are the first open task in list order (the farewell once all
 * are done), kept for readers of the one-step guide.
 */
export interface GuideView {
  /** Tasks done (skipped ones not counted). Before it, the index of the open step. */
  step: number;
  /** Tasks that count (skipped ones left out). */
  of: number;
  id: string;
  lens: 'hearth' | 'ledger' | 'both';
  letter: string;
  hint: string;
  point?: GuidePointView;
  /** By task, in the content guide's order: done. */
  done: boolean[];
  /** Every task, in the content guide's order. */
  tasks?: GuideTaskView[];
  /** What the founding families asked for, while it stands: the Hearth's first. Absent where nobody asked. */
  asks?: FirstAskView[];
  /** The ids of the tasks ticked by the check that sent this view (a guide.step event). */
  fresh?: string[];
  /** Per seat: hidden by that seat. */
  hidden: boolean[];
  over: boolean;
}

/** A snapshot the lowest connected seat's client captures for a notable Chronicle entry. */
export interface ChronicleSnapshot {
  /** World tile to center on. */
  focus: [number, number];
  /** Tiles around it to frame. */
  radius: number;
}
