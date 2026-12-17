// P12 contracts (P12.0): one valley. docs/build/cycle-p12-one-valley.md and docs/build/p12-wave-notes.md.
// Watched ground (derived, never saved), the valley's lean, turn-out days, marks, and the reasons a
// flood spares a building. Additive changes only during the P12 waves. Lists are sorted as each field
// says (ids compared with `<`, never localeCompare); every number that tunes play is in content or in
// the system that owns the rule, never here. Save version 13 adds the saved fields, all empty.
import type { RejectReason } from './commands';
import type { ShelterKind } from '@qoti/content';
import type { EntityId, SeatId } from './ids';

// --- Watched ground (P12.0; P12A, P12B and P12C read it) ---------------------------------------

/**
 * Why a tile is watched, as bit flags in one byte a tile (`watchedTiles`, `WatchedView`):
 * - `lit` (1): on or next to a lantern lit tonight;
 * - `folk` (2): within reach of a place with a crowd on its seats right now;
 * - `post` (4): within reach of a Watch member at their guard point during a raid;
 * - `tower` (8): in the range of a tower with a crew during a raid;
 * - `usual` (16): within reach of a place that drew a crowd on the last closed evening. Not eyes right
 *   now: what the town expects of tonight, for a judgment made before the evening fills (P12B).
 * The values live in `WATCHED` (src/constants.ts).
 */
export type WatchedFlags = number;

/**
 * `watched.updated` (P12.0): a copy of the watched flags for the Threat overlay's wash, one byte a
 * tile (index z * MAP_SIZE + x), replaced whole like `footfall.updated` and never patched. Sent hourly
 * from 17:00 to 21:00, hourly through a raid, and at 06:00.
 */
export interface WatchedView {
  flags: Uint8Array;
}

// --- Holding ground on a raid night (P12A; P12D's kept door) -------------------------------------

/**
 * A spot that holds through a raid: judged once as the raid starts (P12A) and kept on the live raid
 * (`LiveRaid.held`), so both seats and a seat that joins mid-raid read the same night. Its folk stay
 * out and take no fright; raiders skirt its tiles and lose heart on them.
 */
export interface RaidHeld {
  /** A place's id (`PlaceId`), or `door:<building id>` for the door a turn-out keeps (P12D). */
  id: string;
  /** The tiles it holds, sorted. */
  tiles: number[];
  /** The residents holding it, sorted by id. */
  folk: EntityId[];
}

/** A held spot as the client sees it (`RaidView.held`). */
export interface RaidHeldView {
  id: string;
  /** Its name for the raid's card ("the Benches by the Well", "the storehouse door"). */
  name: string;
  tiles: number[];
  folk: number;
}

// --- The lean (P12H) ---------------------------------------------------------------------------

/**
 * What a valley leans to: an abundance the generator turns up and an invitation, never a lock. Fixed
 * at founding (`ValleySettings.lean`); a valley from before save version 13 has none. The values live
 * in `LEAN_IDS` (src/constants.ts); content's `LeanDef` rows say what each means.
 */
export type LeanId = 'river' | 'plain' | 'works' | 'garden' | 'shrine';

// --- Turn-out days (P12D) ----------------------------------------------------------------------

/** What a turn-out answers: a flood, an early frost or a raid, forecast and not yet come. */
export type TurnOutKind = 'flood' | 'frost' | 'raid';

/** The turn-out called: the town's hands for a day, and what they will spare. */
export interface TurnOut {
  kind: TurnOutKind;
  /** The seat that called it. */
  calledBy: SeatId;
  calledTick: number;
  /** The day the hands turn out (days since the valley began): the eve of the trouble. */
  day: number;
  /** The day the trouble comes (days since the valley began). */
  troubleDay: number;
  /** Residents who turned out, sorted by id (empty until the day's first hour of work). */
  volunteers: EntityId[];
  /**
   * What the hands have made safe so far, sorted by id: buildings sandbagged (a flood), or the store
   * whose door they keep (a raid). Empty for a frost.
   */
  buildings: EntityId[];
  /** Field tiles covered with straw (a frost), sorted. Empty otherwise. */
  tiles: number[];
}

export interface TurnOutState {
  /** The turn-out called and not yet past its trouble, or null. */
  active: TurnOut | null;
  /** The absolute season (year * 4 + season) of the last call, or -1: one a season. */
  lastSeason: number;
}

/**
 * A trouble forecast that a turn-out could answer (P12D), and what calling one now would do: the
 * preview the alert shows before the button is pressed.
 */
export interface TurnOutOffer {
  kind: TurnOutKind;
  /** The day the trouble comes, and the day the hands would turn out (the eve; a raid's own day). */
  troubleDay: number;
  day: number;
  /** Why it cannot be called now (`turnOut.call`'s own reject reason), absent when it can. */
  blocked?: RejectReason;
  /** Who would come, sorted by id. */
  volunteers: EntityId[];
  /** Workplaces that would lose hands for the day, [building, hands] by building id (none for a raid). */
  losing: [EntityId, number][];
  /** Hours of work the hands would get (seven for a full day; fewer once the day is under way). */
  hours: number;
  /** What would be spared: buildings sandbagged (a flood), the store whose door is kept (a raid). */
  buildings: EntityId[];
  /** Field tiles that would be covered (a frost). */
  tiles: number;
  /** What would not be: floodplain buildings left to the water, or standing tiles left to the frost. */
  left: number;
}

/** `turnOut.updated` (P12D): the turn-out offered, called and under way. Sent hourly. */
export interface TurnOutView {
  /** Troubles forecast that a turn-out could answer, nearest first. */
  offers: TurnOutOffer[];
  /** The turn-out called and not yet past its trouble, or null. */
  active: TurnOut | null;
  /** The absolute season of the last call, or -1. */
  lastSeason: number;
  /**
   * While the hands work: where each stands and the tile they work at (the door, the building's front,
   * the field tile), [resident, stand tile, work tile], by resident id (the poses).
   */
  at: [EntityId, number, number][];
}

// --- Marks (P12E) ------------------------------------------------------------------------------

/** The troubles that leave a mark: one mark a kind. */
export type MarkKind = 'flood' | 'raid' | 'wolves';

/**
 * Why a later trouble of a mark's kind cost nothing (P12E): sandbags or the bank's shelter kept a
 * flood off, the town repelled a raid with nothing lost, or every farm was fenced or lit for the wolves.
 */
export type MarkSpared = SparedBy | 'repelled' | 'guarded';

/** One trouble on a mark: the day it came (days since the valley began). */
export interface MarkLine {
  day: number;
  /** P12E: the trouble came and the town turned it away (a mark's later lines only; absent: it cost). */
  spared?: MarkSpared;
}

/** What a spot keeps of a trouble that cost something. */
export interface Mark {
  kind: MarkKind;
  /** Where it happened. */
  tile: number;
  /** The building that says so on its card, or 0 (none, or gone since). */
  buildingId: EntityId;
  /** One line a trouble, oldest first; a later trouble of the kind adds a line, never a mark. */
  lines: MarkLine[];
  /** The memorial piece standing for it (a Decor id), or 0 until the Hearth places one. */
  memorialId: EntityId;
  /** Years whose anniversary was kept, oldest first (years since the valley began). */
  kept: number[];
}

// --- What a flood spares (P12.0's hook; P12D and P12F answer it) -------------------------------

/** Why the water left a building alone: a turn-out's sandbags, or the bank's shelter. */
export type SparedBy = 'sandbags' | 'shelter';

// --- Water meadows (P12F) ----------------------------------------------------------------------

/**
 * `shelter.updated` and `WorldView.shelter` (P12F): the bank's shelter, 0 to the content's `full`
 * (100), for every chunk with floodplain in it, sorted by chunk. Derived, never saved; sent whole when
 * any chunk's reading moves (checked on the hour), for the Floodplain overlay.
 */
export interface ShelterView {
  chunks: [chunk: number, shelter: number][];
}

/** A building on the floodplain that a coming flood would reach: neither sandbagged nor sheltered. */
export interface FloodExposedView {
  id: EntityId;
  /** Its name for the words ("the sawmill", "the Underbank bakery"). */
  name: string;
  /** Its chunk's shelter now, 0 to 100. */
  shelter: number;
  /** Reed beds more that would shelter it (the most points a piece gives), at least 1. */
  reeds: number;
}

/** A building on the floodplain, for its card (`BuildingDetail.bank`). */
export interface BuildingBankView {
  /** Its chunk's shelter, 0 to 100. */
  shelter: number;
  /** The water would leave it alone now: sandbags (a turn-out) or the bank's shelter; null on bare bank. */
  spared: SparedBy | null;
  /** What shelters its chunk: [kind, pieces or pond tiles], largest share first, nothing at 0. */
  guards: [kind: ShelterKind, n: number][];
  /** Reed beds more that would shelter it, 0 when it is sheltered. */
  reeds: number;
}

// --- Scars and anniversaries (P12E) -------------------------------------------------------------

/** A mark as both lenses see it (`marks.updated`, `WorldView.marks`): enough for the feed and the picker. */
export interface MarkView {
  kind: MarkKind;
  /** Where it happened (the memorial stands within `MARK_REACH` tiles of it). */
  tile: number;
  /** The building that says so on its card, or 0 (none, or gone since). */
  buildingId: EntityId;
  /** The card's words, one a trouble, oldest first. */
  lines: string[];
  /** The memorial piece's decor def id for this kind (it is unlocked while the mark stands). */
  piece: string;
  /** The memorial standing for it, or 0; and its tile, or -1. */
  memorialId: EntityId;
  memorialTile: number;
  /** The place the memorial belongs to (the nearest, within reach), or null. */
  placeId: string | null;
  placeName: string | null;
  /** The day of its first trouble: its day comes round each year after (days since the valley began). */
  first: number;
  /** The next day it will be remembered (today until its evening closes), or -1 with no memorial or place. */
  next: number;
  /** Years kept (years since the valley began), oldest first. */
  kept: number[];
  /** Two years kept: it has a page at the back of the Town Book. */
  page: boolean;
}

/** `marks.updated` (P12E): every mark, in MARK_KINDS order, sent whole when any reading moves (hourly). */
export interface MarksView {
  marks: MarkView[];
}

/** A building's mark, for its card (`BuildingDetail.mark`). */
export interface BuildingMarkView {
  kind: MarkKind;
  /** One a trouble, oldest first ("The water stood here, Spring 3 of year 2."). */
  lines: string[];
  /** The anniversary's standing: what would make one, when the next is, and the years kept. */
  standing: string[];
}

/**
 * An anniversary's page (`TownBookView.anniversaries`): read from a mark with two years kept, never
 * stored among the book's pages, so it sits outside the count, the hints and the callings.
 */
export interface AnniversaryPageView {
  /** The content anniversary id. */
  def: string;
  kind: MarkKind;
  name: string;
  /** Its words, with the day of the year and the place filled. */
  text: string;
  placeName: string;
  /** Years kept, oldest first. */
  kept: number[];
}
