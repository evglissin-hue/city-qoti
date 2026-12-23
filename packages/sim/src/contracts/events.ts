// I0 contract (docs/spec/20-architecture.md). Additive changes only during parallel waves.
import type { RejectReason } from './commands';
import type { FinishedProjectView, ProjectView, ShowResultView } from './community';
import type { DuetsView } from './duets';
import type { MemoryTeller, PlaceId } from './evenings';
import type { GatheringView } from './gatherings';
import type { HandView } from './hand';
import type { MeetingView } from './meeting';
import type { RiddleView } from './riddle';
import type { TableView } from './table';
import type { WalkView } from './walk';
import type { WildsView } from './wilds';
import type { AgreementView, DistrictView, EraView, TourismView } from './town';
import type { MarksView, ShelterView, TurnOutView, WatchedView } from './onevalley';
import type { EntityId, LayerName, Rect, SeatId } from './ids';
import type { ValleySettings } from './settings';
import type {
  AchievementView,
  BudgetView,
  BuildingView,
  CharterView,
  ChronicleEntryView,
  ClockView,
  DecorView,
  HouseholdView,
  InnovationView,
  LetterView,
  LeversView,
  LifeEventKind,
  LoansView,
  LotView,
  MarketView,
  NoteView,
  PatternView,
  PlanView,
  RequestView,
  ResidentView,
  SeatView,
  StocksView,
  StoryView,
  TownView,
  TradeView,
  WishView,
} from './views';
import type { RankId } from './village';
import type { BalancesView, BusinessView, DemandView } from './zones';
import type { EveningView, FootfallView, GapsView, PlacesView, StreetView } from './evenings';
import type { SuppliesView, TownBookView } from './masters';
import type {
  ChronicleSnapshot,
  CommissionView,
  DockView,
  FestivalResultView,
  FestivalView,
  FieldGuideEntryView,
  GuideView,
  RaidResultView,
  RaidView,
  RenownView,
  SeasonCardView,
  SeasonReportView,
  ThreatView,
  TrialView,
  WatchView,
  WeatherEventView,
  WeatherView,
} from './seasonViews';

export type SimEvent =
  | { e: 'tiles.changed'; rect: Rect; layers: LayerName[] }
  | { e: 'building.added'; b: BuildingView }
  | { e: 'building.updated'; b: BuildingView }
  | { e: 'building.removed'; id: EntityId }
  | { e: 'decor.added'; d: DecorView }
  | { e: 'decor.removed'; id: EntityId }
  | { e: 'note.added'; n: NoteView }
  | { e: 'note.removed'; id: EntityId }
  | { e: 'seat.updated'; s: SeatView }
  | { e: 'settings.updated'; settings: ValleySettings }
  /** On speed change and each in-game hour. */
  | { e: 'clock'; c: ClockView }
  | { e: 'command.rejected'; seat: SeatId; seq: number; reason: RejectReason; detail?: string }
  | { e: 'notify'; kind: string; text: string; seat?: SeatId; at?: [number, number] }
  // I1. Resident updates are coarse (home, job, tier, wish, mood band); detail comes from
  // the worker's inspect request.
  | { e: 'resident.added'; r: ResidentView }
  | { e: 'resident.updated'; r: ResidentView }
  | { e: 'resident.removed'; id: EntityId }
  | { e: 'household.added'; h: HouseholdView }
  | { e: 'household.updated'; h: HouseholdView }
  | { e: 'household.removed'; id: EntityId }
  /** Daily and when stock moves by a meaningful amount (at most hourly). */
  | { e: 'stocks.updated'; s: StocksView }
  | { e: 'budget.updated'; b: BudgetView }
  | { e: 'town.updated'; t: TownView }
  | { e: 'wish.added'; w: WishView }
  | { e: 'wish.granted'; id: EntityId; residentId: EntityId }
  | { e: 'wish.expired'; id: EntityId }
  | { e: 'pattern.discovered'; p: PatternView }
  | { e: 'pattern.siteAdded'; p: PatternView }
  | { e: 'pattern.siteRemoved'; p: PatternView }
  /** Hints and unlocks changed. */
  | { e: 'pattern.updated'; p: PatternView }
  /** Notable entries carry a snapshot for the lowest connected seat's client to capture. */
  | { e: 'chronicle.added'; c: ChronicleEntryView; snapshot?: ChronicleSnapshot }
  | { e: 'achievement.unlocked'; a: AchievementView }
  // I2. docs/build/i2-wave-notes.md lists who emits each. Traffic, wear, lot and zone
  // tiles travel as layer patches (tiles.changed plus dirty chunks), never as events.
  /** Daily after the price pass, and when a lever changes prices. */
  | { e: 'market.updated'; m: MarketView }
  | { e: 'levers.updated'; l: LeversView }
  | { e: 'loans.updated'; l: LoansView }
  /** Orders, caravans and the log. */
  | { e: 'trade.updated'; t: TradeView }
  | { e: 'lot.added'; l: LotView }
  | { e: 'lot.updated'; l: LotView }
  | { e: 'lot.removed'; id: EntityId }
  | { e: 'charter.updated'; c: CharterView }
  /** The rank-up moment (P40). */
  | { e: 'rank.up'; rank: RankId; text: string }
  | { e: 'innovation.updated'; i: InnovationView }
  | { e: 'innovation.unlocked'; i: InnovationView }
  | { e: 'plan.added'; p: PlanView }
  | { e: 'plan.updated'; p: PlanView }
  | { e: 'plan.removed'; id: EntityId }
  | { e: 'request.added'; r: RequestView }
  | { e: 'request.updated'; r: RequestView }
  /** A story arc moved on (arrival, a step done, the finale), with the letter to show. */
  | { e: 'story.step'; s: StoryView; letter: LetterView }
  /** A part of an arc's open step was done (or undone): the view again, with no letter. */
  | { e: 'story.updated'; s: StoryView }
  /** Couples, weddings, births, apprenticeships, retiring, moving to the seaside. */
  | { e: 'life.event'; kind: LifeEventKind; residents: EntityId[]; text: string }
  // I3. docs/build/i3-wave-notes.md lists who emits each.
  /** The first evening of a season (00:02, C5A). */
  | { e: 'season.started'; c: SeasonCardView }
  /** The last evening of a season, after the festival (C5A composes view/season/). */
  | { e: 'season.report'; r: SeasonReportView }
  | { e: 'weather.updated'; w: WeatherView }
  | { e: 'event.forecast'; v: WeatherEventView }
  | { e: 'event.started'; v: WeatherEventView }
  | { e: 'event.ended'; v: WeatherEventView }
  | { e: 'festival.updated'; f: FestivalView }
  | { e: 'festival.started'; f: FestivalView }
  | { e: 'festival.ended'; r: FestivalResultView }
  /** Something that happens only while both seats are connected (the closing dance, fireworks). */
  | { e: 'together.moment'; kind: string }
  | { e: 'renown.updated'; r: RenownView }
  | { e: 'commission.added'; c: CommissionView }
  | { e: 'commission.updated'; c: CommissionView }
  | { e: 'commission.removed'; id: EntityId }
  | { e: 'dock.updated'; d: DockView }
  /** A first sighting: a new Field Guide page for both seats. */
  | { e: 'species.sighted'; s: FieldGuideEntryView }
  /** Habitat scores per chunk changed: [chunk index, six scores in HABITAT_IDS order]. */
  | { e: 'habitats.updated'; chunks: [chunk: number, scores: number[]][] }
  | { e: 'threat.updated'; t: ThreatView }
  | { e: 'watch.updated'; w: WatchView }
  | { e: 'raid.started'; r: RaidView }
  | { e: 'raid.updated'; r: RaidView }
  | { e: 'raid.ended'; r: RaidResultView }
  /** A raider was captured: either seat decides with bandit.decide. */
  | { e: 'bandit.captured'; id: EntityId; at: [number, number] }
  | { e: 'trial.updated'; t: TrialView }
  /** The first days guide moved on. */
  | { e: 'guide.step'; g: GuideView }
  // The zones-first Ledger's views (docs/spec/20-architecture.md, R1 contracts).
  /** The four demand bars, after the 01:00 growth pass and when a zone is painted. */
  | { e: 'demand.updated'; d: DemandView }
  /** The five families and the carrier's purse: at 00:00, after the carrier, and on carrier and plan commands. */
  | { e: 'balances.updated'; b: BalancesView }
  /** A business or specialized building's level, keeper, trade or status changed. */
  | { e: 'business.updated'; b: BusinessView }
  // The evening round's views (docs/spec/20-architecture.md, R2 contracts).
  /** Places found, changed or gone (the place pass, when something changed), and their counts at 21:00. */
  | { e: 'places.updated'; p: PlacesView }
  /** Of an evening a regular told somebody beside them one of the things that happened there. */
  | { e: 'memory.told'; place: PlaceId; teller: MemoryTeller; listener: EntityId; kind: string; day: number }
  /** The evening's tally and the edition's lines, at 21:00. */
  | { e: 'evening.closed'; v: EveningView }
  /** Gaps opened, refreshed or closed. */
  | { e: 'gaps.updated'; g: GapsView }
  /** Street names: a run named, renamed or gone. */
  | { e: 'streets.updated'; s: StreetView[] }
  /** The footfall layers, hourly from 17:00 to 21:00 and after the 04:00 halving. */
  | { e: 'footfall.updated'; f: FootfallView }
  // Masters and the Town Book (docs/spec/20-architecture.md, R3 contracts).
  /** Tonight's lamps, resting pieces and candle-lit homes: at the settling (17:30), at 07:00, and on a change. */
  | { e: 'supplies.updated'; s: SuppliesView }
  /** A page found, the hints moved on, a calling earned. */
  | { e: 'townBook.updated'; t: TownBookView }
  // Village projects and the County Show (docs/build/cycle-p7-voice-and-village.md).
  /** The project under way changed: started, materials in, a work day called or worked, cancelled (null). */
  | { e: 'project.updated'; p: ProjectView | null }
  /** A project was finished. */
  | { e: 'project.done'; d: FinishedProjectView }
  /** The County Show was judged. */
  | { e: 'show.judged'; r: ShowResultView }
  // gatherings.
  /** The gatherings changed: one set out, begun, ended, called off or cleared. Every gathering, sorted by id. */
  | { e: 'gathering.updated'; g: GatheringView[] }
  // One valley (docs/build/cycle-p12-one-valley.md).
  /** Watched ground: hourly from 17:00 to 21:00, hourly through a raid, and at 06:00. */
  | { e: 'watched.updated'; w: WatchedView }
  /** The turn-out offered, called and under way: hourly. */
  | { e: 'turnOut.updated'; o: TurnOutView }
  /** The bank's shelter per chunk moved: checked on the hour, the whole reading. */
  | { e: 'shelter.updated'; s: ShelterView }
  /** The valley's marks moved: one made or added to, a memorial placed or taken up, a year kept. */
  | { e: 'marks.updated'; m: MarksView }
  // I4 (docs/build/i4-wave-notes.md, Events).
  /** The valley entered a new era (I4A, at the seal of the Town Charter). */
  | { e: 'era.changed'; v: EraView }
  /** Every district, sorted by id (the district commands; I4C as a restyle moves on). */
  | { e: 'districts.updated'; d: DistrictView[] }
  /** Every trade contract on the list, sorted by id (I4D: an offer, an acceptance, a delivery, a result). */
  | { e: 'agreements.updated'; a: AgreementView[] }
  /** The guests at the inns (I4E: arrivals, departures, tonight's plans). */
  | { e: 'tourism.updated'; t: TourismView }
  // Two at the table (docs/spec/23-two-at-the-table.md): each the whole view, when it changes.
  /** The card dealt at 06:00, a line's count moved, a line stamped, put away or turned out. */
  | { e: 'table.updated'; t: TableView }
  /** The way being laid, a walk set off, joined, left or over, a sight noticed or put right. */
  | { e: 'walk.updated'; w: WalkView }
  /** A riddle opened, a clue found, somebody asked, a hand laid, the choice made. */
  | { e: 'riddle.updated'; r: RiddleView }
  /** A petition posted, opened, a hand laid or lifted, a custom sealed, a meeting put off. */
  | { e: 'meeting.updated'; m: MeetingView }
  /** The draft: dealt, a card chosen, passed, laid, turned over; the season's undertakings as they stand. */
  | { e: 'hand.updated'; h: HandView }
  /** Regard moved a word, a move foretold, answered, made or stayed. */
  | { e: 'wilds.updated'; w: WildsView }
  /** Something that takes two: its moment come, a hand on it, a beat landed or missed, done. */
  | { e: 'duets.updated'; d: DuetsView };

export interface LayerPatch {
  layer: LayerName;
  rect: Rect;
  /** Row-major copy of the rect, (x1 - x0 + 1) * (z1 - z0 + 1) entries. */
  data: Uint8Array | Int32Array;
}
