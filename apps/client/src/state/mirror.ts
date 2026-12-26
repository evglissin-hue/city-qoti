import { signal } from '@preact/signals';
import { content } from '@qoti/content';
import {
  DecorGrid,
  Flags,
  SHOW_YEARS_KEPT,
  defaultSettings,
  decorClosed,
  decorShutsDoor,
  doorReached,
  gateTiles,
  inBounds,
  placedReaches,
  pondShutsDoor,
  townReach,
  townSources,
  type Rot4,
  INT32_LAYERS,
  LAYER_NAMES,
  MAP_SIZE,
  pasteRect,
  type AchievementView,
  type BalancesView,
  type BusinessView,
  type ChronicleSnapshot,
  type CommissionView,
  type DemandView,
  type DockView,
  type FestivalResultView,
  type FestivalView,
  type FieldGuideEntryView,
  type GatheringView,
  type AgreementView,
  type DistrictView,
  type EraView,
  type TourismView,
  type GuideView,
  type RaidResultView,
  type RaidView,
  type RenownView,
  type FinishedProjectView,
  type ProjectView,
  type SeasonCardView,
  type ShowResultView,
  type SeasonReportView,
  type SuppliesView,
  type ThreatView,
  type TownBookView,
  type TrialView,
  type WatchView,
  type WeatherView,
  type BudgetView,
  type CharterView,
  type InnovationView,
  type LetterView,
  type LeversView,
  type LifeEventKind,
  type LoansView,
  type LotView,
  type MarketView,
  type PlanView,
  type RankId,
  type RequestView,
  type StoryView,
  type TradeView,
  type BuildingView,
  type ChronicleEntryView,
  type ClockView,
  type HouseholdView,
  type PatternView,
  type ResidentView,
  type StocksView,
  type TownView,
  type WishView,
  type DecorView,
  type EntityId,
  type EveningView,
  type FootfallView,
  type TurnOutView,
  type ShelterView,
  type MarksView,
  type WatchedView,
  type GapsView,
  type PlaceId,
  type PlaceView,
  type PlacesView,
  type StreetView,
  type LayerName,
  type MapReader,
  type NoteView,
  type Rect,
  type RejectReason,
  type SeatView,
  type ValleySettings,
  type ViewSnapshot,
  type WorldMeta,
  type DuetsView,
  type HandView,
  type MeetingView,
  type RiddleView,
  type TableView,
  type WalkView,
  type WildsView,
  type SimEvent,
} from '@qoti/sim';
import type { WorkerUpdate } from '../worker/host';
import { keepSeats } from './keepSeats';
import { padLevel } from './pads';

export interface Rejection {
  seat: number;
  seq: number;
  reason: RejectReason;
  detail?: string;
}

/** What changed in one update, so the renderer and UI touch only what they must. */
export interface MirrorChange {
  /** Changed rects per layer (chunk rects from LayerPatches). */
  rects: Map<LayerName, Rect[]>;
  buildings: boolean;
  decor: boolean;
  notes: boolean;
  seats: boolean;
  rejections: Rejection[];
  /** Entities that appeared in this update, as 'building:12' style keys. */
  added: string[];
  full: boolean;
  residents: boolean;
  households: boolean;
  wishes: boolean;
  patterns: boolean;
  /** Wishes granted in this update (residentId), for hops and letters. */
  granted: { id: number; residentId: number }[];
  /** Notify events in this update (letters, thanks, farewells). */
  notices: { kind: string; text: string; seat?: number; at?: [number, number] }[];
  /** Lots, plans, requests, innovations or stories changed. */
  village: boolean;
  /** Story letters that arrived in this update. */
  letters: LetterView[];
  /** Life events in this update (couples, weddings, births...). */
  life: { kind: LifeEventKind; residents: EntityId[]; text: string }[];
  /** The rank-up moment, when it happened in this update. */
  rankUp: { rank: RankId; text: string } | null;
  /** Any I3 signal or map changed (weather, festival, renown, the Watch...). */
  seasons: boolean;
  /** Notable Chronicle entries to photograph (the lowest connected seat captures, C5E and C5F). */
  snapshots: { id: EntityId; snapshot: ChronicleSnapshot }[];
  /** Together moments in this update (the closing dance, fireworks). */
  together: string[];
  /** What was told at places that remember, in this update (one regular to somebody new to it). */
  told?: Omit<Extract<SimEvent, { e: 'memory.told' }>, 'e'>[];
  /** First sightings in this update. */
  sightings: FieldGuideEntryView[];
  /** Raiders captured in this update, waiting for bandit.decide. */
  captures: { id: EntityId; at: [number, number] }[];
  /** The season card or report, when one arrived in this update. */
  seasonCard: SeasonCardView | null;
  seasonReport: SeasonReportView | null;
  /** A raid ended in this update. */
  raidResult: RaidResultView | null;
  // The evening round.
  places: boolean;
  gaps: boolean;
  streets: boolean;
  footfall: boolean;
  /** The watched flags arrived in this update. */
  watched?: boolean;
  /** The bank's shelter arrived in this update. */
  shelter?: boolean;
  /** The districts' rows arrived in this update (the district wash follows their tiles). */
  districts?: boolean;
  /** The evening edition, when evening.closed arrived in this update (21:00). */
  evening: EveningView | null;
}

/** The latest agent frames, for interpolation between turns. */
export interface AgentFrames {
  /** Previous and latest frame (stride AGENT_STRIDE) and when each arrived (performance.now()). */
  prev: Float32Array;
  prevAt: number;
  latest: Float32Array;
  latestAt: number;
  /** Turn of the latest frame. */
  t: number;
}

function emptyChange(full = false): MirrorChange {
  return {
    rects: new Map(),
    buildings: full,
    decor: full,
    notes: full,
    seats: full,
    rejections: [],
    added: [],
    full,
    residents: full,
    households: full,
    wishes: full,
    patterns: full,
    granted: [],
    notices: [],
    village: full,
    letters: [],
    life: [],
    rankUp: null,
    seasons: full,
    snapshots: [],
    together: [],
    sightings: [],
    captures: [],
    seasonCard: null,
    seasonReport: null,
    raidResult: null,
    places: full,
    gaps: full,
    streets: full,
    footfall: full,
    evening: null,
  };
}

const EMPTY_FRAME = new Float32Array(0);

const START_CLOCK: ClockView = { tick: 0, speed: 0, year: 1, season: 0, day: 1, hour: 6, minute: 0 };

/**
 * The client's copy of the view: layers patched by LayerPatch, entity maps, seats, clock and a
 * decor spatial hash. Implements MapReader so the client runs the sim's placement rules on it.
 */
export class Mirror implements MapReader {
  readonly size = MAP_SIZE;
  layers = {} as Record<LayerName, Uint8Array | Int32Array>;
  readonly buildings = new Map<EntityId, BuildingView>();
  readonly decor = new Map<EntityId, DecorView>();
  readonly notes = new Map<EntityId, NoteView>();
  private grid = new DecorGrid<DecorView>(MAP_SIZE);
  meta: WorldMeta = { startArea: [0, 0, 0, 0], valleyGate: [0, 0], flow: 'ns' };
  simVersion = '';

  readonly clock = signal<ClockView>(START_CLOCK);
  readonly tick = signal(0);
  readonly lastTurn = signal(0);
  readonly seats = signal<SeatView[]>([]);
  readonly settings = signal<ValleySettings>(defaultSettings());
  /** Bumps whenever entities change, for UI lists. */
  readonly revision = signal(0);
  // Hamlet state, kept from the snapshot and I1 events.
  readonly residents = new Map<EntityId, ResidentView>();
  readonly households = new Map<EntityId, HouseholdView>();
  readonly wishes = new Map<EntityId, WishView>();
  readonly patterns = new Map<string, PatternView>();
  readonly achievements = new Map<string, AchievementView>();
  readonly chronicle = signal<ChronicleEntryView[]>([]);
  readonly stocks = signal<StocksView | null>(null);
  readonly budget = signal<BudgetView | null>(null);
  readonly town = signal<TownView | null>(null);
  /** Bumps whenever residents, households, wishes, patterns or achievements change. */
  readonly hamletRevision = signal(0);
  // Village state, kept from the snapshot and I2 events.
  readonly market = signal<MarketView | null>(null);
  readonly levers = signal<LeversView | null>(null);
  readonly loans = signal<LoansView | null>(null);
  readonly trade = signal<TradeView | null>(null);
  readonly charter = signal<CharterView | null>(null);
  // Tonight's supplies and the Town Book, from the snapshot and their events.
  readonly supplies = signal<SuppliesView | null>(null);
  readonly townBook = signal<TownBookView | null>(null);
  // The Village project under way, the finished ones and the County Show's results.
  readonly project = signal<ProjectView | null>(null);
  readonly projectsDone = signal<FinishedProjectView[]>([]);
  readonly show = signal<ShowResultView[]>([]);
  /** Picnics and tea parties set out, under way and just over, sorted by id. */
  readonly gatherings = signal<GatheringView[]>([]);
  // The Town: the era and what it opened, the districts, the neighbors' trade contracts and the
  // guests at the inns (null or empty in a valley that has none).
  readonly era = signal<EraView | null>(null);
  readonly districts = signal<DistrictView[]>([]);
  readonly agreements = signal<AgreementView[]>([]);
  readonly tourism = signal<TourismView | null>(null);
  // Two at the table: the card, the walk, the riddle, the meeting, the hand of undertakings, what the
  // river, the wood and the hill mean to do, and the things that take two. Each is replaced whole.
  readonly table = signal<TableView | null>(null);
  readonly walk = signal<WalkView | null>(null);
  readonly riddle = signal<RiddleView | null>(null);
  readonly meeting = signal<MeetingView | null>(null);
  readonly hand = signal<HandView | null>(null);
  readonly wilds = signal<WildsView | null>(null);
  readonly duets = signal<DuetsView | null>(null);
  readonly lots = new Map<EntityId, LotView>();
  readonly innovations = new Map<string, InnovationView>();
  readonly plans = new Map<EntityId, PlanView>();
  readonly requests = new Map<EntityId, RequestView>();
  readonly stories = new Map<string, StoryView>();
  /** Story letters received this session, oldest first (the story panel keeps the rest in state). */
  readonly letters = signal<LetterView[]>([]);
  /** Bumps whenever lots, plans, requests, innovations or stories change. */
  readonly villageRevision = signal(0);
  // Seasons and the Watch, kept from the snapshot and I3 events.
  readonly seasonCard = signal<SeasonCardView | null>(null);
  readonly seasonReport = signal<SeasonReportView | null>(null);
  readonly weather = signal<WeatherView | null>(null);
  readonly festival = signal<FestivalView | null>(null);
  readonly festivalResult = signal<FestivalResultView | null>(null);
  readonly renown = signal<RenownView | null>(null);
  readonly commissions = new Map<EntityId, CommissionView>();
  readonly dock = signal<DockView | null>(null);
  readonly fieldGuide = new Map<string, FieldGuideEntryView>();
  /** Habitat scores per chunk (six, in HABITAT_IDS order), from habitats.updated. */
  readonly habitats = new Map<number, number[]>();
  readonly threat = signal<ThreatView | null>(null);
  readonly watch = signal<WatchView | null>(null);
  readonly raid = signal<RaidView | null>(null);
  readonly raidResult = signal<RaidResultView | null>(null);
  readonly trial = signal<TrialView | null>(null);
  readonly guide = signal<GuideView | null>(null);
  // The zones-first Ledger's views. A business changing bumps villageRevision.
  readonly demand = signal<DemandView | null>(null);
  readonly balances = signal<BalancesView | null>(null);
  /** Every business and specialized building, by id. */
  readonly businesses = new Map<EntityId, BusinessView>();
  /** Bumps whenever commissions, the Field Guide or habitats change. */
  readonly seasonsRevision = signal(0);
  // The evening round, from the snapshot and its events. Panels read these, never the sim.
  /** Every place by id (a string: `seats:12`, `host:40`), from places.updated, replaced whole. */
  readonly places = new Map<PlaceId, PlaceView>();
  readonly placesRevision = signal(0);
  /** Open and lately closed gaps (gaps.updated). */
  readonly gaps = signal<GapsView | null>(null);
  /** The last evening's tally and edition (evening.closed), null before the first. */
  readonly evening = signal<EveningView | null>(null);
  /** Named street runs by id (streets.updated), replaced whole. */
  readonly streets = new Map<EntityId, StreetView>();
  readonly streetsRevision = signal(0);
  /** The two footfall layers, replaced whole on footfall.updated (never patched). */
  readonly footfall = signal<FootfallView | null>(null);
  /** The watched flags, replaced whole on watched.updated (the Threat overlay's wash). */
  readonly watched = signal<WatchedView | null>(null);
  /** The turn-out offered and under way, replaced whole on turnOut.updated (hourly). */
  readonly turnOut = signal<TurnOutView | null>(null);
  /** The bank's shelter per chunk (0 to 100), replaced whole on shelter.updated (the Floodplain overlay). */
  readonly shelter = signal<ShelterView | null>(null);
  /** The valley's marks, their memorials and anniversaries, replaced whole on marks.updated. */
  readonly marks = signal<MarksView | null>(null);
  private placeTiles: { rev: number; at: Map<number, PlaceId>; members: Map<EntityId, PlaceId> } | null =
    null;
  private streetTiles: { rev: number; at: Map<number, EntityId> } | null = null;
  agents: AgentFrames = { prev: EMPTY_FRAME, prevAt: 0, latest: EMPTY_FRAME, latestAt: 0, t: 0 };
  /** The villagers as this screen draws them, each at a walk of their own (render/pace.ts); null until it has. */
  drawn: Float32Array | null = null;
  /** Bumps on every layer patch and snapshot, for caches derived from the map (the town's reach). */
  layerRevision = 0;
  /** Bumps whenever decor is added, removed or moved (a move arrives as remove then add). */
  decorRevision = 0;
  private reachCache: {
    rev: number;
    decorRev: number;
    buildings: number;
    reach: Uint8Array;
    closed: Set<number>;
  } | null = null;
  /** Pad levels by building id, until the map or the buildings change. */
  private pads = new Map<EntityId, number>();
  private padsRev = -1;
  private readonly listeners: ((c: MirrorChange) => void)[] = [];

  constructor() {
    for (const name of LAYER_NAMES) {
      this.layers[name] = INT32_LAYERS.has(name)
        ? new Int32Array(MAP_SIZE * MAP_SIZE)
        : new Uint8Array(MAP_SIZE * MAP_SIZE);
    }
  }

  onChange(cb: (c: MirrorChange) => void): () => void {
    this.listeners.push(cb);
    return () => {
      const i = this.listeners.indexOf(cb);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private emit(change: MirrorChange): void {
    for (const cb of this.listeners) cb(change);
  }

  load(view: ViewSnapshot): void {
    for (const name of LAYER_NAMES) this.layers[name] = view.layers[name];
    this.layerRevision++;
    this.decorRevision++;
    this.buildings.clear();
    this.decor.clear();
    this.notes.clear();
    this.grid = new DecorGrid<DecorView>(MAP_SIZE);
    for (const b of view.buildings) this.buildings.set(b.id, b);
    for (const d of view.decor) {
      this.decor.set(d.id, d);
      this.grid.add(d);
    }
    for (const n of view.notes) this.notes.set(n.id, n);
    this.meta = view.meta;
    this.simVersion = view.simVersion;
    this.seats.value = view.seats;
    this.settings.value = view.settings;
    this.clock.value = view.clock;
    this.tick.value = view.clock.tick;
    this.lastTurn.value = view.lastTurn;
    this.residents.clear();
    this.households.clear();
    this.wishes.clear();
    this.patterns.clear();
    this.achievements.clear();
    for (const r of view.residents ?? []) this.residents.set(r.id, r);
    for (const h of view.households ?? []) this.households.set(h.id, h);
    for (const w of view.wishes ?? []) this.wishes.set(w.id, w);
    for (const p of view.patterns ?? []) this.patterns.set(p.id, p);
    for (const a of view.achievements ?? []) this.achievements.set(a.id, a);
    this.chronicle.value = view.chronicle ?? [];
    this.stocks.value = view.stocks ?? null;
    this.budget.value = view.budget ?? null;
    this.town.value = view.town ?? null;
    this.market.value = view.market ?? null;
    this.levers.value = view.levers ?? null;
    this.loans.value = view.loans ?? null;
    this.trade.value = view.trade ?? null;
    this.charter.value = view.charter ?? null;
    this.supplies.value = view.supplies ?? null;
    this.townBook.value = view.townBook ?? null;
    this.project.value = view.project ?? null;
    this.projectsDone.value = view.projectsDone ?? [];
    this.show.value = view.show ?? [];
    this.gatherings.value = view.gatherings ?? [];
    this.era.value = view.era ?? null;
    this.districts.value = view.districts ?? [];
    this.agreements.value = view.agreements ?? [];
    this.tourism.value = view.tourism ?? null;
    this.table.value = view.table ?? null;
    this.walk.value = view.walk ?? null;
    this.riddle.value = view.riddle ?? null;
    this.meeting.value = view.meeting ?? null;
    this.hand.value = view.hand ?? null;
    this.wilds.value = view.wilds ?? null;
    this.duets.value = view.duets ?? null;
    this.lots.clear();
    this.innovations.clear();
    this.plans.clear();
    this.requests.clear();
    this.stories.clear();
    for (const l of view.lots ?? []) this.lots.set(l.id, l);
    for (const i of view.innovations ?? []) this.innovations.set(i.id, i);
    for (const p of view.plans ?? []) this.plans.set(p.id, p);
    for (const r of view.requests ?? []) this.requests.set(r.id, r);
    for (const st of view.stories ?? []) this.stories.set(st.arc, st);
    this.demand.value = view.demand ?? null;
    this.balances.value = view.balances ?? null;
    this.businesses.clear();
    for (const b of view.businesses ?? []) this.businesses.set(b.id, b);
    this.villageRevision.value++;
    this.seasonCard.value = view.seasonCard ?? null;
    this.weather.value = view.weather ?? null;
    this.festival.value = view.festival ?? null;
    this.festivalResult.value = view.festivalResult ?? null;
    this.renown.value = view.renown ?? null;
    this.dock.value = view.dock ?? null;
    this.threat.value = view.threat ?? null;
    this.watch.value = view.watch ?? null;
    this.raid.value = view.raid ?? null;
    this.trial.value = view.trial ?? null;
    this.guide.value = view.guide ?? null;
    this.commissions.clear();
    this.fieldGuide.clear();
    this.habitats.clear();
    for (const c of view.commissions ?? []) this.commissions.set(c.id, c);
    for (const g of view.fieldGuide ?? []) this.fieldGuide.set(g.species, g);
    this.seasonsRevision.value++;
    this.setPlaces(view.places ?? { places: [] });
    this.setStreets(view.streets ?? []);
    this.gaps.value = view.gaps ?? null;
    this.evening.value = view.evening ?? null;
    this.footfall.value = view.footfall ?? null;
    this.watched.value = view.watched ?? null;
    this.turnOut.value = view.turnOut ?? null;
    this.shelter.value = view.shelter ?? null;
    this.marks.value = view.marks ?? null;
    this.agents = { prev: EMPTY_FRAME, prevAt: 0, latest: EMPTY_FRAME, latestAt: 0, t: view.lastTurn };
    this.drawn = null;
    this.revision.value++;
    this.hamletRevision.value++;
    this.emit(emptyChange(true));
  }

  /** Who is out of doors, and where one sees them (an agent frame's rows): for whoever hears, meets or shies at them. */
  get folk(): Float32Array {
    return this.drawn ?? this.agents.latest;
  }

  /** A new agent frame from the worker. `now` is performance.now() on arrival. */
  applyAgents(t: number, data: Float32Array, now: number): void {
    keepSeats(this.agents.latest, data);
    this.agents = { prev: this.agents.latest, prevAt: this.agents.latestAt, latest: data, latestAt: now, t };
  }

  apply(u: WorkerUpdate): MirrorChange {
    const change = emptyChange();
    if (u.patches.length) this.layerRevision++;
    for (const p of u.patches) {
      pasteRect(this.layers[p.layer], p.rect, p.data);
      const list = change.rects.get(p.layer) ?? [];
      list.push(p.rect);
      change.rects.set(p.layer, list);
    }
    let seats: SeatView[] | null = null;
    for (const e of u.events) {
      switch (e.e) {
        case 'building.added':
        case 'building.updated':
          if (e.e === 'building.added') change.added.push(`building:${e.b.id}`);
          this.buildings.set(e.b.id, e.b);
          this.pads.delete(e.b.id);
          change.buildings = true;
          break;
        case 'building.removed':
          this.buildings.delete(e.id);
          this.pads.delete(e.id);
          if (this.businesses.delete(e.id)) change.village = true;
          change.buildings = true;
          break;
        case 'decor.added':
          this.decor.set(e.d.id, e.d);
          this.decorRevision++;
          this.grid.add(e.d);
          change.decor = true;
          change.added.push(`decor:${e.d.id}`);
          break;
        case 'decor.removed': {
          const d = this.decor.get(e.id);
          if (d) this.grid.remove(d);
          this.decor.delete(e.id);
          this.decorRevision++;
          change.decor = true;
          break;
        }
        case 'note.added':
          this.notes.set(e.n.id, e.n);
          change.notes = true;
          change.added.push(`note:${e.n.id}`);
          break;
        case 'note.removed':
          this.notes.delete(e.id);
          change.notes = true;
          break;
        case 'seat.updated': {
          seats ??= [...this.seats.value];
          const i = seats.findIndex((s) => s.seat === e.s.seat);
          if (i >= 0) seats[i] = e.s;
          else seats.push(e.s);
          seats.sort((a, b) => a.seat - b.seat);
          change.seats = true;
          break;
        }
        case 'settings.updated':
          this.settings.value = e.settings;
          break;
        case 'clock':
          this.clock.value = e.c;
          break;
        case 'command.rejected':
          change.rejections.push(
            e.detail === undefined
              ? { seat: e.seat, seq: e.seq, reason: e.reason }
              : { seat: e.seat, seq: e.seq, reason: e.reason, detail: e.detail },
          );
          break;
        case 'notify':
          change.notices.push(
            e.seat === undefined && e.at === undefined
              ? { kind: e.kind, text: e.text }
              : {
                  kind: e.kind,
                  text: e.text,
                  ...(e.seat !== undefined && { seat: e.seat }),
                  ...(e.at && { at: e.at }),
                },
          );
          break;
        case 'resident.added':
        case 'resident.updated':
          this.residents.set(e.r.id, e.r);
          change.residents = true;
          if (e.e === 'resident.added') change.added.push(`resident:${e.r.id}`);
          break;
        case 'resident.removed':
          this.residents.delete(e.id);
          change.residents = true;
          break;
        case 'household.added':
        case 'household.updated':
          this.households.set(e.h.id, e.h);
          change.households = true;
          break;
        case 'household.removed':
          this.households.delete(e.id);
          change.households = true;
          break;
        case 'stocks.updated':
          this.stocks.value = e.s;
          break;
        case 'budget.updated':
          this.budget.value = e.b;
          break;
        case 'town.updated':
          this.town.value = e.t;
          break;
        case 'wish.added':
          this.wishes.set(e.w.id, e.w);
          change.wishes = true;
          break;
        case 'wish.granted':
          this.wishes.delete(e.id);
          change.wishes = true;
          change.granted.push({ id: e.id, residentId: e.residentId });
          break;
        case 'wish.expired':
          this.wishes.delete(e.id);
          change.wishes = true;
          break;
        case 'pattern.discovered':
        case 'pattern.siteAdded':
        case 'pattern.siteRemoved':
        case 'pattern.updated':
          this.patterns.set(e.p.id, e.p);
          change.patterns = true;
          break;
        case 'chronicle.added':
          this.chronicle.value = [...this.chronicle.value, e.c];
          if (e.snapshot) change.snapshots.push({ id: e.c.id, snapshot: e.snapshot });
          break;
        case 'achievement.unlocked':
          this.achievements.set(e.a.id, e.a);
          change.patterns = true;
          break;
        case 'tiles.changed':
          break;
        case 'market.updated':
          this.market.value = e.m;
          break;
        case 'levers.updated':
          this.levers.value = e.l;
          break;
        case 'loans.updated':
          this.loans.value = e.l;
          break;
        case 'trade.updated':
          this.trade.value = e.t;
          break;
        case 'charter.updated':
          this.charter.value = e.c;
          break;
        case 'supplies.updated':
          this.supplies.value = e.s;
          break;
        case 'townBook.updated':
          this.townBook.value = e.t;
          break;
        case 'project.updated':
          this.project.value = e.p;
          break;
        case 'gathering.updated':
          this.gatherings.value = e.g;
          break;
        case 'era.changed':
          this.era.value = e.v;
          break;
        case 'districts.updated':
          this.districts.value = e.d;
          change.districts = true;
          break;
        case 'agreements.updated':
          this.agreements.value = e.a;
          break;
        case 'tourism.updated':
          this.tourism.value = e.t;
          break;
        case 'table.updated':
          this.table.value = e.t;
          break;
        case 'walk.updated':
          this.walk.value = e.w;
          break;
        case 'riddle.updated':
          this.riddle.value = e.r;
          break;
        case 'meeting.updated':
          this.meeting.value = e.m;
          break;
        case 'hand.updated':
          this.hand.value = e.h;
          break;
        case 'wilds.updated':
          this.wilds.value = e.w;
          break;
        case 'duets.updated':
          this.duets.value = e.d;
          break;
        case 'project.done':
          this.projectsDone.value = [...this.projectsDone.value, e.d];
          break;
        case 'show.judged': {
          // One result a year: a new judging replaces its year's; the newest eight are kept, oldest first.
          const kept = this.show.value.filter((r) => r.year !== e.r.year);
          kept.push(e.r);
          kept.sort((a, b) => a.year - b.year);
          this.show.value = kept.slice(-SHOW_YEARS_KEPT);
          break;
        }
        case 'rank.up':
          change.rankUp = { rank: e.rank, text: e.text };
          break;
        case 'lot.added':
        case 'lot.updated':
          this.lots.set(e.l.id, e.l);
          change.village = true;
          break;
        case 'lot.removed':
          this.lots.delete(e.id);
          change.village = true;
          break;
        case 'innovation.updated':
        case 'innovation.unlocked':
          this.innovations.set(e.i.id, e.i);
          change.village = true;
          break;
        case 'plan.added':
        case 'plan.updated':
          this.plans.set(e.p.id, e.p);
          change.village = true;
          break;
        case 'plan.removed':
          this.plans.delete(e.id);
          change.village = true;
          break;
        case 'request.added':
        case 'request.updated':
          this.requests.set(e.r.id, e.r);
          change.village = true;
          break;
        case 'story.step':
          this.stories.set(e.s.arc, e.s);
          this.letters.value = [...this.letters.value, e.letter];
          change.letters.push(e.letter);
          change.village = true;
          break;
        case 'story.updated':
          // A part of the open step was done; the Letters panel's ticks follow.
          this.stories.set(e.s.arc, e.s);
          change.village = true;
          break;
        case 'life.event':
          change.life.push({ kind: e.kind, residents: e.residents, text: e.text });
          break;
        case 'memory.told':
          (change.told ??= []).push(e);
          break;
        case 'season.started':
          this.seasonCard.value = e.c;
          this.weather.value = e.c.weather;
          this.threat.value = e.c.threat;
          change.seasonCard = e.c;
          change.seasons = true;
          break;
        case 'season.report':
          this.seasonReport.value = e.r;
          change.seasonReport = e.r;
          change.seasons = true;
          break;
        case 'weather.updated':
          this.weather.value = e.w;
          change.seasons = true;
          break;
        case 'event.forecast':
        case 'event.started':
        case 'event.ended': {
          const w = this.weather.value;
          if (w) {
            const events = w.events.filter((v) => v.id !== e.v.id);
            if (e.e !== 'event.ended') events.push(e.v);
            events.sort((a, b) => a.start - b.start || a.id - b.id);
            this.weather.value = { ...w, events };
          }
          change.seasons = true;
          break;
        }
        case 'festival.updated':
        case 'festival.started': {
          // A poster newly pinned up or changed (not the menu being put by, nor a new season's
          // empty view): the session tells the planner it was accepted.
          const before = this.festival.value?.plan;
          const after = e.f.plan;
          if (e.e === 'festival.updated' && after && before !== undefined && !samePlan(before, after)) {
            change.notices.push({ kind: 'festival.planned', text: '' });
          }
          this.festival.value = e.f;
          change.seasons = true;
          break;
        }
        case 'festival.ended':
          this.festivalResult.value = e.r;
          change.seasons = true;
          break;
        case 'together.moment':
          change.together.push(e.kind);
          break;
        case 'renown.updated':
          this.renown.value = e.r;
          change.seasons = true;
          break;
        case 'commission.added':
        case 'commission.updated':
          this.commissions.set(e.c.id, e.c);
          change.seasons = true;
          break;
        case 'commission.removed':
          this.commissions.delete(e.id);
          change.seasons = true;
          break;
        case 'dock.updated':
          this.dock.value = e.d;
          change.seasons = true;
          break;
        case 'species.sighted':
          this.fieldGuide.set(e.s.species, e.s);
          change.sightings.push(e.s);
          change.seasons = true;
          break;
        case 'habitats.updated':
          for (const [chunk, scores] of e.chunks) this.habitats.set(chunk, scores);
          change.seasons = true;
          break;
        case 'threat.updated':
          this.threat.value = e.t;
          change.seasons = true;
          break;
        case 'watch.updated':
          this.watch.value = e.w;
          change.seasons = true;
          break;
        case 'raid.started':
        case 'raid.updated':
          this.raid.value = e.r;
          change.seasons = true;
          break;
        case 'raid.ended':
          this.raid.value = null;
          this.raidResult.value = e.r;
          change.raidResult = e.r;
          change.seasons = true;
          break;
        case 'bandit.captured':
          change.captures.push({ id: e.id, at: e.at });
          break;
        case 'trial.updated':
          this.trial.value = e.t;
          change.seasons = true;
          break;
        case 'guide.step':
          this.guide.value = e.g;
          change.seasons = true;
          break;
        case 'demand.updated':
          this.demand.value = e.d;
          break;
        case 'balances.updated':
          this.balances.value = e.b;
          break;
        case 'business.updated':
          this.businesses.set(e.b.id, e.b);
          change.village = true;
          break;
        case 'places.updated':
          this.setPlaces(e.p);
          change.places = true;
          break;
        case 'streets.updated':
          this.setStreets(e.s);
          change.streets = true;
          break;
        case 'gaps.updated':
          this.gaps.value = e.g;
          change.gaps = true;
          break;
        case 'evening.closed':
          this.evening.value = e.v;
          change.evening = e.v;
          break;
        case 'footfall.updated':
          this.footfall.value = e.f;
          change.footfall = true;
          break;
        case 'watched.updated':
          this.watched.value = e.w;
          change.watched = true;
          break;
        case 'turnOut.updated':
          this.turnOut.value = e.o;
          break;
        case 'shelter.updated':
          this.shelter.value = e.s;
          change.shelter = true;
          break;
        case 'marks.updated':
          this.marks.value = e.m;
          break;
      }
    }
    if (change.residents || change.households || change.wishes || change.patterns) {
      this.hamletRevision.value++;
    }
    if (change.village) this.villageRevision.value++;
    if (change.seasons) this.seasonsRevision.value++;
    if (seats) this.seats.value = seats;
    if (u.tick !== undefined) this.tick.value = u.tick;
    this.lastTurn.value = u.t;
    if (change.buildings || change.decor || change.notes) this.revision.value++;
    this.emit(change);
    return change;
  }

  /** Replaces every place (places.updated carries the whole list). */
  setPlaces(view: PlacesView): void {
    this.places.clear();
    for (const p of view.places) this.places.set(p.id, p);
    this.placesRevision.value++;
  }

  /** Replaces every street (streets.updated carries the whole list). */
  setStreets(list: readonly StreetView[]): void {
    this.streets.clear();
    for (const st of list) this.streets.set(st.id, st);
    this.streetsRevision.value++;
  }

  /** The place covering a tile (tile index z * size + x), if any. Indexed until places change. */
  placeAt(tile: number): PlaceView | undefined {
    const id = this.placeIndex().at.get(tile);
    return id === undefined ? undefined : this.places.get(id);
  }

  /** The place a decor piece or building belongs to (a bench in a sitting spot, a tavern host). */
  placeOf(member: EntityId): PlaceView | undefined {
    const id = this.placeIndex().members.get(member);
    return id === undefined ? undefined : this.places.get(id);
  }

  private placeIndex(): { at: Map<number, PlaceId>; members: Map<EntityId, PlaceId> } {
    const rev = this.placesRevision.peek();
    if (this.placeTiles?.rev === rev) return this.placeTiles;
    const at = new Map<number, PlaceId>();
    const members = new Map<EntityId, PlaceId>();
    // Places are sorted by id; a tile or member two places share goes to the smaller one (a porch
    // never overlaps a site, but a bench may sit in both a site's reach and a sitting spot's).
    for (const p of this.places.values()) {
      for (const t of p.tiles) if (!at.has(t)) at.set(t, p.id);
      if (!at.has(p.tile)) at.set(p.tile, p.id);
      for (const id of p.members) if (!members.has(id)) members.set(id, p.id);
    }
    this.placeTiles = { rev, at, members };
    return this.placeTiles;
  }

  /** The named street whose run holds a tile (tile index), if any. */
  streetAt(tile: number): StreetView | undefined {
    const rev = this.streetsRevision.peek();
    if (this.streetTiles?.rev !== rev) {
      const at = new Map<number, EntityId>();
      for (const st of this.streets.values()) {
        for (const t of st.tiles) if (!at.has(t)) at.set(t, st.id);
        if (!at.has(st.anchor)) at.set(st.anchor, st.id);
      }
      this.streetTiles = { rev, at };
    }
    const id = this.streetTiles.at.get(tile);
    return id === undefined ? undefined : this.streets.get(id);
  }

  /** True when a road tile is marked for evening strolling (Flags.evening in the flags layer). */
  eveningStreet(x: number, z: number): boolean {
    return (this.read('flags', x, z) & Flags.evening) !== 0;
  }

  /** True where the way over the water is stepping stones the river left, and no bridge (Flags.ford). */
  ford(x: number, z: number): boolean {
    return (this.read('flags', x, z) & Flags.ford) !== 0;
  }

  /** Effective speed right now (the minimum desired speed over connected seats). */
  get speed(): number {
    return this.clock.value.speed;
  }

  /** Where the river has moved since the valley began (render/river.ts draws it from its first course). */
  get riverBed(): readonly (readonly [tile: number, water: number])[] {
    return this.wilds.peek()?.bed ?? [];
  }

  treeCount(): number {
    let n = 0;
    for (const v of this.layers.tree) if (v) n++;
    return n;
  }

  roadCount(): number {
    let n = 0;
    for (const v of this.layers.road) if (v) n++;
    return n;
  }

  private read(name: LayerName, x: number, z: number): number {
    return inBounds(x, z, MAP_SIZE) ? this.layers[name][z * MAP_SIZE + x]! : 0;
  }

  height(x: number, z: number): number {
    return this.read('height', x, z);
  }
  terrain(x: number, z: number): number {
    return this.read('terrain', x, z);
  }
  water(x: number, z: number): number {
    return this.read('water', x, z);
  }
  road(x: number, z: number): number {
    return this.read('road', x, z);
  }
  tree(x: number, z: number): number {
    return this.read('tree', x, z);
  }
  /** Growth stage of the tree on a tile: 0 sapling to 3 mature (0 when there is no tree). */
  treeStage(x: number, z: number): number {
    return this.read('tree', x, z) & 7;
  }
  occupant(x: number, z: number): number {
    return this.read('occupant', x, z);
  }
  deposit(x: number, z: number): number {
    return this.read('deposit', x, z);
  }
  fertility(x: number, z: number): number {
    return this.read('fertility', x, z);
  }
  /** Charm 0..100 on a tile (or one of its categories). */
  charm(x: number, z: number, layer: LayerName = 'charm'): number {
    return this.read(layer, x, z);
  }
  parcelUnlocked(x: number, z: number): boolean {
    return inBounds(x, z, MAP_SIZE);
  }
  /**
   * Playtest round three: true when the town can walk to this door (the sim refuses sites it
   * cannot, as CUT_OFF). The flood is cached until the map or the buildings change.
   */
  townReaches(b: { def: string; x: number; z: number; rot: Rot4 }): boolean {
    const reach = this.reachState().reach;
    if (!reach.some((v) => v === 1)) return true;
    return doorReached(reach, this, b);
  }

  /** The tiles decor that blocks walking closes (the sim's decorClosed), cached with the reach. */
  decorClosedTiles(): ReadonlySet<number> {
    return this.reachState().closed;
  }

  /** The town's current reach, as the sim's reachOf has it (decor that blocks walking is closed). */
  currentReach(): Uint8Array {
    return this.reachState().reach;
  }

  /**
   * As townReaches, for a building about to stand: decor that blocks walking counts and its own
   * footprint is no way in (the sim's placedReaches; build.place and project.start say CUT_OFF).
   */
  placedReaches(b: { def: string; x: number; z: number; rot: Rot4 }): boolean {
    return placedReaches(this, [...this.buildings.values()], b.def, b.x, b.z, b.rot, this.decorClosedTiles());
  }

  /**
   * True when these decor pieces would shut in a door the town walks to now (the sim says CUT_OFF).
   * `removing` are pieces leaving, for a move. Standard valleys only.
   */
  decorShutsDoor(
    adding: readonly { def: string; fx: number; fz: number }[],
    removing?: readonly { def: string; fx: number; fz: number }[],
  ): boolean {
    if (this.settings.value.mode !== 'standard') return false;
    const s = this.reachState();
    return decorShutsDoor(this, [...this.buildings.values()], this.decor.values(), adding, removing, s.reach);
  }

  /** True when a pond on these tiles would shut in a door the town walks to now (the sim says CUT_OFF). */
  pondShutsDoor(tiles: readonly [number, number][]): boolean {
    if (this.settings.value.mode !== 'standard') return false;
    const s = this.reachState();
    return pondShutsDoor(this, [...this.buildings.values()], this.decor.values(), tiles, s.reach);
  }

  private reachState() {
    const n = this.buildings.size;
    const c = this.reachCache;
    if (c && c.rev === this.layerRevision && c.decorRev === this.decorRevision && c.buildings === n) return c;
    const closed = decorClosed(this.decor.values());
    const sources = townSources(this.buildings.values());
    this.reachCache = {
      rev: this.layerRevision,
      decorRev: this.decorRevision,
      buildings: n,
      reach: townReach(this, sources, gateTiles(this.buildings.values()), closed),
      closed,
    };
    return this.reachCache;
  }

  /**
   * The level the ground is drawn at under a built-on tile: its building's flat pad (see
   * `padLevel`), or the tile's own level when nothing stands on it. Render only.
   */
  padLevel(x: number, z: number): number {
    const id = this.occupant(x, z);
    if (!id) return this.height(x, z);
    if (this.padsRev !== this.layerRevision) {
      this.pads.clear();
      this.padsRev = this.layerRevision;
    }
    let level = this.pads.get(id);
    if (level === undefined) {
      const b = this.buildings.get(id);
      const def = b && content.buildingById.get(b.def);
      if (b && def) level = padLevel(this, def, b.x, b.z, b.rot);
      else if (b) level = this.highestOf(id, b.x, b.z);
      else level = this.height(x, z);
      this.pads.set(id, level);
    }
    return level;
  }

  /** The highest level under a building content does not know (debug stand-ins), from its corner. */
  private highestOf(id: EntityId, x0: number, z0: number): number {
    let hi = this.height(x0, z0);
    for (let z = z0; z < MAP_SIZE && this.occupant(x0, z) === id; z++)
      for (let x = x0; x < MAP_SIZE && this.occupant(x, z) === id; x++) hi = Math.max(hi, this.height(x, z));
    return hi;
  }

  decorNear(fx: number, fz: number, radius: number): DecorView[] {
    return this.grid.near(fx, fz, radius);
  }

  /** MapReader: the tile where the valley's road comes in. */
  get valleyGate(): readonly [number, number] {
    return this.meta.valleyGate;
  }

  /** MapReader: bumps when any layer patch lands (roads included). */
  get roadVersion(): number {
    return this.layerRevision;
  }

  /** MapReader: the def of the building on the tile, for a windmill's clearance. */
  occupantDef(x: number, z: number): string | undefined {
    const id = this.occupant(x, z);
    return id ? this.buildings.get(id)?.def : undefined;
  }
}

/** Two festival plans that say the same thing (what is put by does not count). */
export function samePlan(a: FestivalView['plan'], b: FestivalView['plan']): boolean {
  if (!a || !b) return a === b;
  return (
    JSON.stringify(a.site) === JSON.stringify(b.site) &&
    JSON.stringify(a.menu.map(([g, q]) => [g, q])) === JSON.stringify(b.menu.map(([g, q]) => [g, q])) &&
    a.twist === b.twist &&
    a.music === b.music
  );
}
