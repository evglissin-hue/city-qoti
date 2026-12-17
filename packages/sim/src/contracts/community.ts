// P7 contracts (P7.0): the town's wish memory, Village projects and the County Show.
// docs/build/cycle-p7-voice-and-village.md (P7.0) and the track briefs that write the rules:
// cycle-p7g-wishes.md, cycle-p7i-projects.md, cycle-p7j-county-show.md. Additive changes only during
// the P7 wave. Lists are sorted as each field says (ids compared with `<`, never localeCompare);
// every number that tunes play is in content, never here. Save version 10 adds these slices.
import type { EntityId, Rot4, SeatId } from './ids';
import type { TurnOutState } from './onevalley';

// --- Wishes (P7G) ------------------------------------------------------------------------------

/**
 * What the town remembers of a wish template, from the first time it is offered. The pick at 07:00
 * reads it: a resting template is not offered, and one not offered for a long while weighs more.
 */
export interface WishMemory {
  template: string;
  /** The tick it was last offered, or -1. */
  offeredTick: number;
  /** Not offered again before this tick (granted, let go or gone with its season); 0 when not resting. */
  restsUntil: number;
}

// --- Village projects (P7I) --------------------------------------------------------------------

/**
 * The project under way. Its site is a building under construction (`siteId`, the def's
 * `building`): the materials of the stage arrive through the construction path, and the stage is
 * done on a work day the Hearth calls.
 */
export interface ActiveProject {
  /** ProjectDef id. */
  def: string;
  /** The site: a Building in `state.buildings`, under construction until the last stage is done. */
  siteId: EntityId;
  startedBy: SeatId;
  startedTick: number;
  /** Index into the def's stages. */
  stage: number;
  /** The day (days since the valley began) a work day is called for, or -1. */
  workDay: number;
  /** The seat that called it, or -1. */
  calledBy: SeatId | -1;
  /**
   * Residents turned out on today's work day, sorted by id (empty outside one). P7I: the hands that
   * came on the stage's earlier, short-handed days are counted on the site's `construction.workDone`.
   */
  volunteers: EntityId[];
}

export interface FinishedProject {
  /** ProjectDef id. */
  def: string;
  /** The finished building. */
  siteId: EntityId;
  tick: number;
}

export interface ProjectsState {
  /** The one project under way, or null. */
  active: ActiveProject | null;
  /** Finished projects in the order they were finished. */
  done: FinishedProject[];
  /** P12 (P12.0, save version 13; P12D writes): the turn-out called, and the season of the last call. */
  turnOut: TurnOutState;
}

/** The project under way as the client sees it (the site's materials are on its BuildingView). */
export interface ProjectView {
  def: string;
  siteId: EntityId;
  /** The site's footprint corner and turn, for the layer and the camera. */
  x: number;
  z: number;
  rot: Rot4;
  startedBy: SeatId;
  stage: number;
  workDay: number;
  calledBy: SeatId | -1;
  /** How many came on the stage's work day. */
  volunteers: number;
  /** P7I (additive): hands that have come on this stage's work days so far (the site's `workDone`). */
  hands?: number;
  /** P7I (additive): who came, sorted by id (the volunteers' poses). */
  volunteerIds?: EntityId[];
  /**
   * P7I (additive): workplaces that would lose hands if a work day were called now, [building, hands]
   * by building id; only while the stage's goods are in and no day is called.
   */
  losing?: [EntityId, number][];
}

export type FinishedProjectView = FinishedProject;

// --- The County Show (P7J) ---------------------------------------------------------------------

/** One class's result at a show. */
export interface ShowClassResult {
  /** ShowClass id. */
  cls: string;
  /** Its measure at the judging (the total), kept so next year's growth can be told. */
  raw: number;
  /** What was judged: the growth since the last show for a `growth` class, else the total. */
  value: number;
  /** 0 none, 1 highly commended, 2 third, 3 second, 4 first. */
  rosette: 0 | 1 | 2 | 3 | 4;
}

export interface ShowResult {
  /** Years since the valley began (0 the first year). */
  year: number;
  /** The tick it was judged. */
  tick: number;
  /** One per content class, in content order. */
  classes: ShowClassResult[];
  /** The decor id earned this year (Best Village), if any. */
  prize?: string;
}

export interface ShowState {
  /** Oldest first, at most SHOW_YEARS_KEPT; one a year at most. */
  results: ShowResult[];
}

export type ShowResultView = ShowResult;
