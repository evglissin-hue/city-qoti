// I3 view contracts (C5.0): what the worker sends the client about seasons, weather, festivals,
// renown, commissions, the River Dock, nature, threats, the Watch, raids, trials and the guide.
// docs/spec/20-architecture.md, "I3 contracts". Views name goods and content by id, never by index.
import type { EntityId, SeatId } from './ids';
import type { FloodExposedView, RaidHeldView } from './onevalley';
import type { RaidBand, RaidSide, SeasonIndex, WeatherKind } from './seasons';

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
   * P12 (P12F): a flood still to come: the buildings on the floodplain it would reach (neither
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
}

/**
 * P12 (P12B, additive): the threat pressure as a band, for words in both lenses: calm, rising (half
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
  /** C5F (additive): captured raiders waiting for bandit.decide, either seat deciding. */
  captives?: EntityId[];
  /**
   * P12C (additive): the unseen scout's way, from the raid's side to the richest store's door (tiles,
   * z * MAP_SIZE + x), while the signs hold 'scout' and until the raid comes: his footprints.
   */
  scoutPath?: number[];
  /**
   * P12 (P12B, additive): the pressure as a band, for both lenses (`band` above is the coming raid's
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
  /** R2 (R2C, additive): 'evening', the evenings and gaps, on the cross-lane page. */
  track: 'weather' | 'festival' | 'nature' | 'threat' | 'evening';
  text: string;
  /** A number worth showing beside the line (stars, species, units lost). */
  value?: number;
  /** R2 (R2C, additive): seats a cross-lane line credits by name. */
  seats?: SeatId[];
}

/** The two-page season report that closes a season. */
export interface SeasonReportView {
  season: SeasonIndex;
  year: number;
  hearth: SeasonReportLine[];
  ledger: SeasonReportLine[];
  /**
   * R2 (R2C, additive): the cross-lane lines, first on the joint spread (17-presentation.md, the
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
  /** R1 (R1D): twist ids that may be planned now (in season, every good they name to be had). */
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
  // C5B additions.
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
  // C5B additions.
  /** A River Dock stands. */
  built?: boolean;
}

/** C5C (additive): a Field Guide hint for a species not found yet. */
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
}

/** The live raid, for its few controls (C5F). */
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
  /** P12 (P12A, additive): the spots holding tonight, sorted by id; absent or empty when none. */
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
  /** P12 (P12A, additive): the spots that held as the raid began, sorted by id; absent or empty when none. */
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

/** P8: one task on the first days guide's lists. */
export interface GuideTaskView {
  id: string;
  /** Whose list it is on; 'both' is on both. */
  lens: 'hearth' | 'ledger' | 'both';
  /** A few words, something to do. The surveyor's note is content: `content.guide.steps`, by id. */
  title: string;
  /** What counts. */
  hint: string;
  /** Where Show me points, resolved to this valley. */
  point?: { tool?: string; panel?: string; overlay?: string; tile?: [number, number] };
  done: boolean;
  /** Left off the lists for now: the together task while only one seat has ever joined. */
  skipped?: boolean;
}

/**
 * The first days guide (C5H). P8: the guide is two task lists done in any order, in `tasks`; `id`,
 * `lens`, `letter`, `hint` and `point` are the first open task in list order (the farewell once all
 * are done), kept for readers of the one-step guide.
 */
export interface GuideView {
  /** P8: tasks done (skipped ones not counted). Before it, the index of the open step. */
  step: number;
  /** P8: tasks that count (skipped ones left out). */
  of: number;
  id: string;
  lens: 'hearth' | 'ledger' | 'both';
  letter: string;
  hint: string;
  point?: { tool?: string; panel?: string; overlay?: string; tile?: [number, number] };
  /** By task, in the content guide's order: done. */
  done: boolean[];
  /** P8: every task, in the content guide's order. */
  tasks?: GuideTaskView[];
  /** P8: the ids of the tasks ticked by the check that sent this view (a guide.step event). */
  fresh?: string[];
  /** Per seat: hidden by that seat. */
  hidden: boolean[];
  over: boolean;
}

/** A snapshot the lowest connected seat's client captures for a notable Chronicle entry (C5E, C5F). */
export interface ChronicleSnapshot {
  /** World tile to center on. */
  focus: [number, number];
  /** Tiles around it to frame. */
  radius: number;
}
