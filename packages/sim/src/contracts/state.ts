// World state (docs/spec/20-architecture.md, Simulation). Later iterations add per-system
// slices; any change to the saved shape bumps SAVE_VERSION and adds a migration (from version 6,
// R1's fresh start: older valleys are refused, docs/spec/21-networking-and-saves.md).
import type { Era } from '@qoti/content';
import type {
  AchievementState,
  BuildingRuntime,
  ChronicleEntry,
  EconomyState,
  HearthState,
  Household,
  LogisticsState,
  Resident,
  SeenStats,
  TownStats,
  Wish,
} from './hamlet';
import type { ProjectsState, ShowState, WishMemory } from './community';
import type { GatheringsState } from './gatherings';
import type { EntityId, Lens, Rect, Rot4, SeatId, Speed } from './ids';
import type {
  CommissionsState,
  DockState,
  FestivalState,
  GuideState,
  LiveRaid,
  NatureState,
  RenownState,
  SeasonsStats,
  ThreatState,
  TrialState,
  WarmthStats,
  WatchState,
  WeatherState,
} from './seasons';
import type { EveningsState, GapsState, PlaceState, Street } from './evenings';
import type { MastersState, SuppliesState, ThreadsState, TownBookState } from './masters';
import type { Mark } from './onevalley';
import type { ValleySettings } from './settings';
import type { AgreementsState, DistrictsState, EraState, TourismState } from './town';
import type { DuetsState } from './duets';
import type { HandState } from './hand';
import type { KeepsakesState } from './keepsakes';
import type { MeetingState } from './meeting';
import type { RiddleState } from './riddle';
import type { TableState } from './table';
import type { WalkState } from './walk';
import type { WildsState } from './wilds';
import type {
  Cart,
  CharterState,
  InnovationState,
  LeversState,
  LoansState,
  Lot,
  MarketState,
  Plan,
  SeatRequest,
  StoryState,
  TradeState,
  VillageStats,
} from './village';
import type { BusinessCounters, CarrierState, DemandState, SeasonPlan } from './zones';

/** Typed arrays of length size * size, index i = z * size + x (docs/spec/10-world-and-building.md). */
export interface MapLayers {
  height: Uint8Array;
  terrain: Uint8Array;
  water: Uint8Array;
  fertility: Uint8Array;
  deposit: Uint8Array;
  road: Uint8Array;
  tree: Uint8Array;
  occupant: Int32Array;
  zone: Uint8Array;
  parcel: Uint8Array;
  flags: Uint8Array;
  // I1. Charm 0..100 and its five categories (noise as a magnitude, 0 = quiet), stored
  // because charm is recomputed hourly per dirty chunk, so it depends on history.
  charm: Uint8Array;
  charmNature: Uint8Array;
  charmComfort: Uint8Array;
  charmLight: Uint8Array;
  charmView: Uint8Array;
  charmNoise: Uint8Array;
  /** Wheat field tiles: the farmhouse id that tends them, else 0. */
  fieldOwner: Int32Array;
  /** Crop growth on field tiles, 0 (bare) to 255 (ripe). */
  crop: Uint8Array;
  // I2. `zone` (above, since I0) holds zone layer values 0 to 5 (content.zones).
  /** Lot id per tile (state.lots), else 0. */
  lot: Int32Array;
  /** Cart passes over the tile in the last in-game hour, capped at 255. */
  traffic: Uint8Array;
  /** Desire path wear from residents walking off-road, 0 to 255. */
  wear: Uint8Array;
  // I4. The district each tile is in: 0 none, else a DistrictRow's id (1 to DistrictTuning.max).
  district: Uint8Array;
  // Footfall (19-evenings.md, Footfall), saturating at 65535, both halved at 04:00.
  // Uint16LayerName, not LayerName: hashed and saved, never patched to clients (FootfallView).
  /** Steps taken on the tile by anyone walking, but on an evening round. */
  footfallDay: Uint16Array;
  /** Steps on the way to a stop or between the stops of a round (the walk home does not count). */
  footfallEve: Uint16Array;
}

export interface WorldMeta {
  startArea: Rect;
  valleyGate: [number, number];
  flow: 'ns' | 'we';
}

export interface SeatState {
  seat: SeatId;
  name: string;
  color: number;
  lens: Lens;
  lastSeenTick: number;
  /** Stats when the seat last left, for the while-you-were-away letter. */
  seen?: SeenStats;
}

export interface Building {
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
  /** Runtime state in standard valleys. */
  rt?: BuildingRuntime;
  // I2, absent on hand-placed buildings.
  /** The lot it grew on. */
  lot?: EntityId;
  /** District style id it was grown in (C4E draws it). */
  style?: string;
  // A business (docs/spec/13-ledger.md, Zoning and growth). Absent on every other building.
  /** Its trade (content trade id): what grows on a Workshops, Farmland or Shops lot, or the Apiary's hives. */
  trade?: string;
  /** The resident who keeps it (the family name goes on the sign), or 0 while it has none. */
  keeperId?: EntityId;
  /** 1 to 3: each a bigger building with a larger crew, never a multiplier. Absent means 1. */
  level?: number;
  /** The Ledger pinned its trade (build.pinRecipe): it never retools, unless its site fails. */
  pinned?: true;
  /** What its level and retooling read. */
  counters?: BusinessCounters;
  // Floors by tier and row (i4-visual-planning-notes.md, V2 item 4; V3B draws it as
  // `params.storeys`). Absent on hand-placed buildings.
  /**
   * Storeys of a grown building, in half-storey steps (1, 1.5, 2 up to 4): chosen by the sim from its
   * tier (homes) or level (businesses) and its row, saved so both seats see one skyline.
   */
  storeys?: number;
  /**
   * A shop that has put tables out and become a cafe (19-evenings.md, Shops follow the
   * walkers): set and cleared by the levels pass at 23:30 (a shop of `PLACES.cafeLevel` whose door
   * is within `cafeRadius` of `cafeSeats` seats); `cafeTables` reads it for the place pass.
   */
  cafe?: true;
  /**
   * Residents who bought a Treat at its door on the round on evening `day` (stops and
   * passing trade, counted once a sale by recordSale): the per-outlet evening customers R2C's "a shop
   * nobody passes" lacked. Reads 0 for any other day. Absent until its first round sale.
   */
  roundSales?: { day: number; customers: number };
  /**
   * The master on its crew (a business or specialized building), kept in step by R3B's
   * masters system: the sign over the door (BuildingView.master). Absent while none works there.
   */
  masterId?: EntityId;
  // I4, absent until used (docs/build/i4-wave-notes.md, Rulings 12, 21 and 29).
  /**
   * The era it was built in (18-eras.md, Rules: eras layer, never replace): set when its site is
   * created, from the valley's era, and changed only by a restyle. Absent reads 'old'.
   */
  era?: Era;
  /** A restyle has finished on it (an Old Town's members were never restyled). */
  restyled?: true;
  /** A works' smoke for the day, 0 to 100, settled each morning from yesterday's burn (I4B). */
  smoke?: number;
}

export interface Decor {
  id: EntityId;
  def: string;
  fx: number;
  fz: number;
  rot: number;
  builtBy: SeatId;
  /** A temporary festival piece; `kept` once a seat chose to keep it as decor. */
  festival?: { kept: boolean };
}

export interface Note {
  id: EntityId;
  x: number;
  z: number;
  text: string;
  by: SeatId;
  tick: number;
}

export interface WorldState {
  saveVersion: number;
  seed: string;
  settings: ValleySettings;
  /** Last applied turn number. */
  lastTurn: number;
  /** Total ticks elapsed. */
  tick: number;
  /** desired: speed per seat, indexed by seat. connected: sorted seat ids. */
  time: { desired: Speed[]; connected: SeatId[] };
  /** 4 words per RngStream. */
  rng: Uint32Array;
  nextId: EntityId;
  map: MapLayers;
  meta: WorldMeta;
  /** Sorted by seat. */
  seats: SeatState[];
  /** Sorted by id. */
  buildings: Building[];
  /** Sorted by id. */
  decor: Decor[];
  /** Sorted by id. */
  notes: Note[];
  // I1 slices. Sandbox valleys keep them empty.
  /** Sorted by id. */
  residents: Resident[];
  /** Sorted by id. */
  households: Household[];
  economy: EconomyState;
  logistics: LogisticsState;
  hearth: HearthState;
  /** Active wishes, sorted by id. */
  wishes: Wish[];
  /** Sorted by id (oldest first). */
  chronicle: ChronicleEntry[];
  /** Unlocked achievements in unlock order. */
  achievements: AchievementState[];
  stats: TownStats;
  /** Increments whenever roads, buildings or walkability change (path cache key). */
  networkVersion: number;
  // I2 slices. docs/spec/20-architecture.md, "I2 contracts". Sandbox valleys keep them
  // neutral (base prices, no lots, Hamlet rank).
  market: MarketState;
  levers: LeversState;
  loans: LoansState;
  /** Sorted by id. */
  lots: Lot[];
  trade: TradeState;
  /** Sorted by id. */
  carts: Cart[];
  charter: CharterState;
  /** One per content innovation, sorted by id. */
  innovations: InnovationState[];
  /** Sorted by id. */
  plans: Plan[];
  /** Sorted by id. */
  requests: SeatRequest[];
  /** One per content story arc, sorted by arc id; the stories pass adds a row for an arc added to content later. */
  stories: StoryState[];
  village: VillageStats;
  // I3 slices. docs/spec/20-architecture.md, "I3 contracts". Sandbox valleys keep them
  // neutral (clear weather, no festival, no threats).
  weather: WeatherState;
  warmth: WarmthStats;
  festival: FestivalState;
  renown: RenownState;
  commissions: CommissionsState;
  dock: DockState;
  nature: NatureState;
  threats: ThreatState;
  watch: WatchState;
  /** The live raid, null outside one. */
  raid: LiveRaid | null;
  /** The trial on hand (the Village Charter's first winter), null when none. */
  trial: TrialState | null;
  /** The first days guide. */
  guide: GuideState;
  seasons: SeasonsStats;
  // R1 slices. docs/spec/20-architecture.md, "R1 contracts". Sandbox valleys keep them neutral.
  /** The carrier: its rules, reserves, budget, the County tab and what it carried. */
  carrier: CarrierState;
  /** The Ledger's answers on the season card (season.setPlan; R1B reads the reserve and where to build). */
  seasonPlan: SeasonPlan;
  /** The four demand bars and their reasons, from the 01:00 growth pass. */
  demand: DemandState;
  // R2 slices. docs/spec/20-architecture.md, "R2 contracts"; docs/spec/19-evenings.md, Data and
  // budgets. Sandbox valleys keep them empty.
  /** What the town remembers of each place, by stable id, sorted by id (R2A writes; R2B and R2C read). */
  places: PlaceState[];
  /** Open and lately closed gaps, their streaks and credits. */
  gaps: GapsState;
  /** Street names by road run, sorted by id (road.rename). */
  streets: Street[];
  /** The evening under way and the last few, for the edition, the Charter and the feats. */
  evenings: EveningsState;
  // R3 slices. docs/spec/20-architecture.md, "R3 contracts"; docs/spec/19-evenings.md, Data and
  // budgets. Sandbox valleys keep them empty.
  /** Lit bits and reach ticks, supplied pieces' records, what places drew, the lamplighters. */
  supplies: SuppliesState;
  /** The season each trade last made a master, and masters ever made. */
  masters: MastersState;
  /** Pages found, hints and the callings earned. */
  townBook: TownBookState;
  /** The door-pair counts behind Follow the thread. */
  threads: ThreadsState;
  /**
   * The first calling earned (`townBook.callings[0]`), for readers that ask for one calling as
   * P1's did; absent until one is earned. R3C keeps it in step.
   */
  calling?: string;
  // P7 slices (save version 10). docs/build/cycle-p7-voice-and-village.md. Sandbox valleys keep
  // them empty.
  /** What the town remembers of each wish template, sorted by template id. */
  wishMemory: WishMemory[];
  /** The Village project under way and those finished. */
  projects: ProjectsState;
  /** The County Show's results. */
  show: ShowState;
  // P9 slice (save version 12). Sandbox valleys keep it empty.
  /** Picnics and tea parties: those set out and under way, and the log of kinds held. */
  gatherings: GatheringsState;
  // P12 slice (save version 13). docs/build/cycle-p12-one-valley.md. Sandbox valleys keep it empty.
  /** What the valley keeps of its troubles, one mark a kind, in MARK_KINDS order. */
  marks: Mark[];
  // I4 slices (save version 14). docs/build/i4-wave-notes.md. Sandbox valleys keep them neutral.
  /** The valley's era: the Old Age from founding until the Town Charter is sealed. */
  era: EraState;
  /** The districts drawn (their tiles are the `district` map layer). */
  districts: DistrictsState;
  /** Trade contracts: offers, those under way and their results. */
  agreements: AgreementsState;
  /** Guests at the inns. */
  tourism: TourismState;
  // Two at the table (save version 15). docs/spec/23-two-at-the-table.md. Sandbox valleys keep them
  // empty. What a place remembers is on its row (`PlaceState.memories`).
  /** The card on the table: today's lines, what was put away, and what has opened. */
  table: TableState;
  /** The evening walk: the one being laid or under way, the last, and what was noticed. */
  walk: WalkState;
  /** Memories left by places taken down since dawn. */
  keepsakes: KeepsakesState;
  /** The season's riddle, those before it, and the secrets still owed. */
  riddle: RiddleState;
  /** The petition on the board, and the customs settled. */
  meeting: MeetingState;
  /** The draft on the table, the season's undertakings and those of seasons gone. */
  hand: HandState;
  /** What the river, the wood and the hill think of the town, and what they mean to do. */
  wilds: WildsState;
  /** The things that take two: the one under way, those whose moment has come, those done. */
  duets: DuetsState;
}
