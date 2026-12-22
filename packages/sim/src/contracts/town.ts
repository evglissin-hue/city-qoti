// Contracts: the Town (I4 wave one). docs/build/cycle-i4-0-contracts.md and docs/build/i4-wave-notes.md.
// The era, districts, trade contracts (agreements, so they never read as this folder) and guests at the
// inn, with their views. Additive changes only during the I4 wave. Lists are sorted as each field says
// (ids compared with `<`); every number that tunes play lives in content (EraContent, DistrictTuning,
// AgreementTuning, TourismTuning, SteamTuning) or in the system that owns the rule. Save version 14
// adds the saved slices, all empty until a cycle writes them.
import type { DistrictPolicyId, Era } from '@qoti/content';
import type { EntityId, SeatId } from './ids';

// --- The era (18-eras.md, Data) ------------------------------------------------------------------

/** The valley's era: the Old Age from founding until the Town Charter is sealed (I4A turns it). */
export interface EraState {
  now: Era;
  /** The day it began (days since the valley began; 0 for the Old Age from founding). */
  since: number;
}

/** `era.changed`, and the snapshot's era: what the era is and what it opened in both lanes. */
export interface EraView {
  era: Era;
  since: number;
  /** One short line each, from content's `EraDef.opens`. */
  opens: { hearth: string[]; ledger: string[] };
}

// --- The wind (the steam mill's smoke drifts with it; V5B's one wind follows it) -----------------

/** The day's wind: one of eight directions it blows toward (0 north, then clockwise) and a strength 0 to 3. */
export interface WindView {
  dir: number;
  strength: number;
}

// --- Districts (13-ledger.md, Districts; the wave notes, Rulings 26 to 31) ------------------------

/** A district: painted tiles in the `district` map layer (its id, 1 to the content max) and this row. */
export interface DistrictRow {
  /** 1 to `DistrictTuning.max`; the layer holds it on each tile. */
  id: number;
  /** Generated from what stands there, or a seat's name for it (`renamedBy`). */
  name: string;
  renamedBy?: SeatId;
  /** The seat that first painted it (the guardrail asks before the other seat removes it). */
  drawnBy: SeatId;
  policy: DistrictPolicyId | null;
  /** A content style id (DistrictStyleDef); null leans by the calling, else the land. */
  style: string | null;
  /**
   * A restyle under way: the style the builders are turning it to, since when, and the jobs handed
   * out and paid for (the 06:10 pass opens them): each a building and the builder-ticks done on it
   * so far. `jobs` is sorted by building id and absent when none is open.
   */
  restyle?: { style: string; startedTick: number; jobs?: RestyleJob[] };
}

/** A restyle job on one building: paid for when it opened, worked by a builder as a task. */
export interface RestyleJob {
  building: EntityId;
  /** Builder-ticks done so far. */
  work: number;
}

export interface DistrictsState {
  /** Sorted by id. */
  list: DistrictRow[];
}

/** `districts.updated` (every district, sorted by id) and the snapshot's districts. */
export interface DistrictView {
  id: number;
  name: string;
  renamedBy?: SeatId;
  drawnBy: SeatId;
  policy: DistrictPolicyId | null;
  style: string | null;
  /** The era of its style, else the valley's (lamps and street furniture follow it). */
  era: Era;
  /** Tiles painted. */
  tiles: number;
  /**
   * The restyle under way: buildings in the style, and still to do (those being worked on among
   * them). `short` names what the next one waits for while no job is open: a good id, 'coins', or
   * 'builders' when the town has no builder who can walk to any of them.
   */
  restyle?: { style: string; done: number; left: number; short?: string };
}

// --- Trade contracts (the wave notes, Rulings 32 to 34) ------------------------------------------

export type AgreementStatus = 'offered' | 'accepted' | 'kept' | 'short' | 'declined' | 'lapsed';

/** A neighbor's contract: deliver `amount` of a good by the deadline at `price` a unit, or pay `fee` a unit short. */
export interface Agreement {
  id: number;
  /** A content neighbor id. */
  neighbor: string;
  /** A good index. */
  good: number;
  amount: number;
  /** Pennies a unit delivered. */
  price: number;
  /** Pennies a unit short at the deadline. */
  fee: number;
  /** The day it was offered (days since the valley began). */
  offeredDay: number;
  /** The day it is judged, at 23:54 (days since the valley began). */
  deadline: number;
  status: AgreementStatus;
  /** Units sent so far. */
  delivered: number;
  /** The seat that took it on, once accepted. */
  acceptedBy?: SeatId;
}

export interface AgreementsState {
  /** Offers, those under way and the last results, sorted by id. */
  list: Agreement[];
  /** The next id. */
  next: number;
  /** Contracts kept and missed, ever. */
  kept: number;
  short: number;
}

/** `agreements.updated` (every contract on the list) and the snapshot's agreements. */
export interface AgreementView {
  id: number;
  neighbor: string;
  neighborName: string;
  /** A content good id. */
  good: string;
  amount: number;
  delivered: number;
  price: number;
  fee: number;
  offeredDay: number;
  deadline: number;
  status: AgreementStatus;
  /** Units the cart could load of the good now, above its family's reserve and winter mark. */
  holds: number;
  /** Units more it could load and keeps back: that reserve, that mark, what places want tonight (absent when none). */
  keeps?: number;
  acceptedBy?: SeatId;
  /** The deadline falls in winter, when snow may shut the pass and stop the cart (absent otherwise). */
  winter?: boolean;
}

// --- Guests at the inn (the wave notes, Rulings 38 and 39) ---------------------------------------

/** A guest staying at an inn: drawn as a walker, planned after the town's own folk. */
export interface Guest {
  id: number;
  /** The inn (a building id). */
  inn: EntityId;
  /** The day it arrived (days since the valley began). */
  arrived: number;
  /** Nights it stays. */
  nights: number;
  /** Tonight's stops, planned at the planning hour: [place id, hour], in order. */
  stops: [place: string, hour: number][];
}

export interface TourismState {
  /** Sorted by id. */
  guests: Guest[];
  /** The next id. */
  next: number;
  /** This season's guests and their pennies (rooms and Treats), for the bench and the books. */
  season: { guests: number; pennies: number };
}

/** `tourism.updated` and the snapshot's tourism. */
export interface TourismView {
  /** Guests staying tonight. */
  guests: number;
  /** Rooms in every inn standing. */
  rooms: number;
  /** Guests by inn, [inn id, guests], sorted by inn. */
  byInn: [inn: EntityId, guests: number][];
  season: { guests: number; pennies: number };
}
