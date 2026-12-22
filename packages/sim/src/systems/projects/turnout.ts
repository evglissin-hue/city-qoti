// Turn-out days (docs/build/cycle-p12-one-valley.md). When a flood, an early frost or a raid
// is forecast, either seat may call the town out once a season (`turnOut.call`). The hands come as a
// Village project's volunteers do (`planVolunteers`, an ask of TURN_OUT_ASK), from 09:00 to 16:00 on
// the eve, and their work accrues through the day so the player watches it happen:
//
// - a flood: two hands sandbag one floodplain building over the full day, the richest store first;
//   the flood asks `sandbagged` (weather/spared.ts) and spares what is in `active.buildings`;
// - an early frost: a hand covers TURN_OUT_STRAW field tiles in the full day, the ripest crop first;
//   `frostFields` skips the tiles in `active.tiles`;
// - a raid: on the raid's own day the hands keep the door of the richest store the Watch has no guard
//   point at, from dusk (18:00), after the work day, so no workplace loses an hour; `keptDoor` gives the
//   raid's start the held spot.
//
// A call made on the eve after 09:00 gets the hours left, and spares in proportion. `active` is
// cleared the morning after the trouble came (or quietly if the trouble is called off); the season's
// one call is spent either way. Everything here but `turnOutHour` and `callTurnOut` is pure.
import { TURN_OUT_KINDS, MAP_SIZE, START_HOUR, TICKS_PER_HOUR, DAYS_PER_SEASON } from '../../constants';
import type {
  Building,
  EntityId,
  RaidHeld,
  RejectReason,
  SeatId,
  TickCtx,
  TurnOut,
  TurnOutKind,
  TurnOutOffer,
  TurnOutView,
  WeatherEvent,
  WorldState,
} from '../../contracts';
import type { ProjectStage } from '@qoti/content';
import { content } from '@qoti/content';
import { Flags } from '../../map/layers';
import { footprintSize } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { dayIndex, hourOf } from '../economy/time';
import {
  DUSK_HOUR,
  frontOf,
  guardedDoor,
  heldValue,
  isValuable,
  raidDay,
  raidStartTick,
  richestStores,
  tickOn,
} from '../threats/api';
import { planVolunteers, WORK_FROM, WORK_TO } from './api';

/** Hands asked for (planVolunteers adds a few for a happy town, up to its cap). _(tune)_ */
export const TURN_OUT_ASK = 8;
/** Hands that sandbag one floodplain building over the full day. _(tune)_ */
export const TURN_OUT_PAIR = 2;
/** Field tiles one hand covers with straw over the full day. _(tune)_ */
export const TURN_OUT_STRAW = 12;
/** Sandbags a building takes, for the edition's words only. */
export const TURN_OUT_SANDBAGS = 10;
/** The door's reach: tiles within this of the tile before the door are held. */
export const TURN_OUT_DOOR_REACH = 1;
/** The full day's work, in ticks (09:00 to 16:00). */
export const TURN_OUT_DAY_TICKS = (WORK_TO - WORK_FROM) * TICKS_PER_HOUR;
/** The hands keep the door from dusk. */
export const TURN_OUT_DOOR_FROM = DUSK_HOUR;

/** The stage planVolunteers reads: only its ask matters. */
const TURN_OUT_STAGE: ProjectStage = { name: 'Turn-out', goods: [], volunteers: TURN_OUT_ASK };

/** The turn-out called and not yet past its trouble, or null. */
export function activeTurnOut(state: WorldState): TurnOut | null {
  return state.projects.turnOut.active;
}

/** The absolute season of a tick (year * 4 + season). */
export function absoluteSeason(tick: number): number {
  return Math.floor(dayIndex(tick) / DAYS_PER_SEASON);
}

// --- The troubles ------------------------------------------------------------------------------

/** A trouble forecast that a turn-out could answer. */
export interface Trouble {
  kind: TurnOutKind;
  /** The day it comes, and the day the hands turn out (the eve; a raid's own day). */
  troubleDay: number;
  day: number;
}

const EVENT_KIND: readonly [string, TurnOutKind][] = [
  ['flood', 'flood'],
  ['early-frost', 'frost'],
];

function kindIndex(k: TurnOutKind): number {
  return TURN_OUT_KINDS.indexOf(k);
}

/**
 * Troubles forecast and not yet come, nearest first (then flood, frost, raid). A flood or a frost is
 * forecast from its `forecastTick` until it starts; a raid once its signs are out, until dusk on its
 * day. Never a raid on Peaceful.
 */
export function troubles(state: WorldState): Trouble[] {
  const out: Trouble[] = [];
  if (!isStandard(state)) return out;
  for (const v of state.weather.events) {
    let kind: TurnOutKind | null = null;
    for (const [id, k] of EVENT_KIND) if (v.event === id) kind = k;
    if (!kind || v.forecastTick > state.tick || v.start <= state.tick) continue;
    if (out.some((t) => t.kind === kind)) continue;
    const troubleDay = dayIndex(v.start);
    out.push({ kind, troubleDay, day: troubleDay - 1 });
  }
  const s = state.threats.scheduled;
  if (
    s &&
    s.signs.length > 0 &&
    state.settings.threat !== 'peaceful' &&
    !state.raid &&
    state.tick < raidStartTick(s)
  ) {
    const d = raidDay(s);
    out.push({ kind: 'raid', troubleDay: d, day: d });
  }
  out.sort((a, b) => a.troubleDay - b.troubleDay || kindIndex(a.kind) - kindIndex(b.kind));
  return out;
}

function troubleOf(state: WorldState, kind: TurnOutKind): Trouble | null {
  for (const t of troubles(state)) if (t.kind === kind) return t;
  return null;
}

// --- What a turn-out would spare ---------------------------------------------------------------

function onFloodplain(state: WorldState, b: Building): boolean {
  const def = content.buildingById.get(b.def);
  if (!def) return false;
  const [w, d] = footprintSize(def, b.rot);
  for (let tz = b.z; tz < b.z + d; tz++) {
    for (let tx = b.x; tx < b.x + w; tx++)
      if (state.map.flags[tz * MAP_SIZE + tx]! & Flags.floodplain) return true;
  }
  return false;
}

/**
 * Floodplain buildings in the order the hands sandbag them: stores first, the richest (by
 * `heldValue`) first, then every other floodplain building by value; ties by id.
 */
export function floodRanking(state: WorldState): Building[] {
  const rows: { b: Building; store: number; v: number }[] = [];
  for (const b of state.buildings) {
    if (!b.rt || !onFloodplain(state, b)) continue;
    rows.push({ b, store: isValuable(b.def) && b.stage === 'built' ? 0 : 1, v: heldValue(b) });
  }
  rows.sort((a, b) => a.store - b.store || b.v - a.v || a.b.id - b.b.id);
  return rows.map((r) => r.b);
}

/** Field tiles with a crop standing, ripest first; ties by tile. */
export function frostRanking(state: WorldState): number[] {
  const m = state.map;
  const out: number[] = [];
  for (let i = 0; i < m.crop.length; i++) if (m.fieldOwner[i] && m.crop[i]! > 0) out.push(i);
  out.sort((a, b) => m.crop[b]! - m.crop[a]! || a - b);
  return out;
}

/** The store raiders would make for first: the richest with anything in it, or null. */
export function richestStore(state: WorldState): Building | null {
  return richestStores(state, 1)[0] ?? null;
}

/**
 * The door the hands of a raid's turn-out keep: the richest store's with no guard point at it, so they
 * and the Watch never stand at one door with another left open; with every store posted, the richest.
 */
export function doorToKeep(state: WorldState): Building | null {
  const posted = state.watch.posture.map((t) => guardedDoor(state, t));
  return richestStores(state, 1, (b) => !posted.includes(frontOf(b)))[0] ?? richestStore(state);
}

/**
 * The door the hands of a turn-out called against a raid will be at when the gang comes, as things stand:
 * the one they keep, or before dusk the one they would. Null with none called.
 */
export function doorTheyKeep(state: WorldState): Building | null {
  const t = state.projects.turnOut.active;
  if (!t || t.kind !== 'raid') return null;
  const kept = t.buildings[0];
  return kept === undefined ? doorToKeep(state) : (findById(state.buildings, kept) ?? null);
}

/**
 * The doors a coming gang would make for as things stand: the three richest, less the one a called
 * turn-out's hands will be at (a kept door is never robbed). A player is told of these, and a Watch with
 * no guard points gathers at the first.
 */
export function comingDoors(state: WorldState): Building[] {
  const kept = doorTheyKeep(state);
  return richestStores(state, 3, (b) => b.id !== kept?.id);
}

/** Who would come for a turn-out on `day`: a raid's door never takes a Watch member, nor a working hour. */
export function planHands(
  state: WorldState,
  kind: TurnOutKind,
  day: number,
): { ids: EntityId[]; losing: [EntityId, number][] } {
  const plan = planVolunteers(state, TURN_OUT_STAGE, day);
  if (kind !== 'raid') return { ids: plan.ids, losing: plan.losing };
  const watch = state.watch.members;
  return { ids: plan.ids.filter((id) => !watch.includes(id)), losing: [] };
}

/** Work done by `hands` from `from` to `to` (ticks), as buildings sandbagged or tiles covered. */
export function spareCount(kind: TurnOutKind, hands: number, ticks: number): number {
  if (hands <= 0 || ticks <= 0) return 0;
  if (kind === 'flood') return Math.floor((hands * ticks) / (TURN_OUT_PAIR * TURN_OUT_DAY_TICKS));
  if (kind === 'frost') return Math.floor((hands * ticks * TURN_OUT_STRAW) / TURN_OUT_DAY_TICKS);
  return 0;
}

/** A late call's hands start on the half hour it came in (so a call at 12:30 gets three and a half hours). */
export const TURN_OUT_START_STEP = TICKS_PER_HOUR / 2;

/** The tick a call's hands start from: the half hour it came in. */
export function startOf(tick: number): number {
  return Math.floor(tick / TURN_OUT_START_STEP) * TURN_OUT_START_STEP;
}

/** The ticks of work left on `day` from `now` (the whole day before 09:00, none after 16:00). */
export function workTicksFrom(day: number, now: number): number {
  const from = Math.max(tickOn(day, WORK_FROM), startOf(now));
  return Math.max(0, tickOn(day, WORK_TO) - from);
}

/** The tick a call for this trouble comes too late: 16:00 on the eve (a raid: on its own day). */
export function callDeadline(t: Trouble): number {
  return tickOn(t.day, WORK_TO);
}

/** What calling a turn-out against `t` now would do (the alert's preview), with why it cannot be called. */
export function offerFor(state: WorldState, t: Trouble): TurnOutOffer {
  const hands = planHands(state, t.kind, t.day);
  const offer: TurnOutOffer = {
    kind: t.kind,
    troubleDay: t.troubleDay,
    day: t.day,
    volunteers: hands.ids,
    losing: hands.losing,
    hours: 0,
    buildings: [],
    tiles: 0,
    left: 0,
  };
  if (t.kind === 'raid') {
    const store = doorToKeep(state);
    offer.hours = 24 - TURN_OUT_DOOR_FROM;
    if (store && hands.ids.length > 0) offer.buildings = [store.id];
  } else {
    const ticks = workTicksFrom(t.day, state.tick);
    offer.hours = Math.floor(ticks / TICKS_PER_HOUR);
    const n = spareCount(t.kind, hands.ids.length, ticks);
    if (t.kind === 'flood') {
      const ranked = floodRanking(state);
      const spared = ranked.slice(0, Math.min(n, ranked.length));
      offer.buildings = spared.map((b) => b.id).sort((a, b) => a - b);
      offer.left = ranked.length - spared.length;
    } else {
      const ranked = frostRanking(state);
      offer.tiles = Math.min(n, ranked.length);
      offer.left = ranked.length - offer.tiles;
    }
  }
  const blocked = blockedFor(state, t, offer);
  if (blocked) offer.blocked = blocked;
  return offer;
}

function blockedFor(state: WorldState, t: Trouble, offer: TurnOutOffer): RejectReason | null {
  const o = state.projects.turnOut;
  if (o.active) return 'ALREADY_SET';
  if (o.lastSeason === absoluteSeason(state.tick)) return 'SEASON_SPENT';
  if (state.tick >= callDeadline(t)) return 'TOO_LATE';
  if (offer.volunteers.length === 0) return 'NOTHING_TO_SPARE';
  if (offer.buildings.length === 0 && offer.tiles === 0) return 'NOTHING_TO_SPARE';
  return null;
}

/**
 * Why a turn-out against `kind` cannot be called now, or null: 'NOT_ALLOWED' outside a standard
 * valley; 'NOT_FOUND' with no such trouble forecast (never a raid on Peaceful); 'ALREADY_SET' with
 * one under way; 'SEASON_SPENT' with one called this season; 'TOO_LATE' past 16:00 on the eve (or
 * the trouble is today); 'NOTHING_TO_SPARE' when the hands would save nothing, or none would come.
 */
export function turnOutBlocked(state: WorldState, kind: TurnOutKind): RejectReason | null {
  if (!isStandard(state)) return 'NOT_ALLOWED';
  const t = troubleOf(state, kind);
  if (!t) return 'NOT_FOUND';
  return offerFor(state, t).blocked ?? null;
}

// --- The view ----------------------------------------------------------------------------------

/** The turn-out offered, called and under way (`turnOut.updated`, the snapshot). */
export function turnOutView(state: WorldState): TurnOutView {
  const o = state.projects.turnOut;
  const a = o.active;
  const offers = a || !isStandard(state) ? [] : troubles(state).map((t) => offerFor(state, t));
  const at: [EntityId, number, number][] = [];
  for (const [id, spot] of workSpots(state)) at.push([id, spot.stand, spot.work]);
  at.sort((x, y) => x[0] - y[0]);
  return {
    offers,
    active: a
      ? { ...a, volunteers: [...a.volunteers], buildings: [...a.buildings], tiles: [...a.tiles] }
      : null,
    lastSeason: o.lastSeason,
    at,
  };
}

export function emitTurnOut(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'turnOut.updated', o: turnOutView(state) });
}

// --- Readers the other systems ask ---------------------------------------------------------------

/** True when a turn-out's hands sandbagged the building against the flood coming (the `spared` hook). */
export function sandbagged(state: WorldState, b: Building, _v: WeatherEvent): boolean {
  const t = state.projects.turnOut.active;
  if (!t || t.kind !== 'flood') return false;
  return hasSorted(t.buildings, b.id);
}

/** True when a turn-out's straw covers the field tile against the frost (`frostFields`). */
export function strawed(state: WorldState, tile: number): boolean {
  const t = state.projects.turnOut.active;
  if (!t || t.kind !== 'frost') return false;
  return hasSorted(t.tiles, tile);
}

/** The tiles a door holds: the tile before it and those within TURN_OUT_DOOR_REACH of it, sorted. */
export function doorTiles(store: Building): number[] {
  const front = frontOf(store);
  const fx = front % MAP_SIZE;
  const fz = Math.floor(front / MAP_SIZE);
  const out: number[] = [];
  const r = TURN_OUT_DOOR_REACH;
  for (let z = Math.max(0, fz - r); z <= Math.min(MAP_SIZE - 1, fz + r); z++)
    for (let x = Math.max(0, fx - r); x <= Math.min(MAP_SIZE - 1, fx + r); x++) out.push(z * MAP_SIZE + x);
  return out;
}

/**
 * The door a turn-out keeps on a raid night, as a held spot (`door:<building id>`, the tiles before
 * the door, the hands who stand there), or null when no turn-out answers tonight's raid. P12A's raid
 * start asks it and adds it to `LiveRaid.held`.
 */
export function keptDoor(state: WorldState): RaidHeld | null {
  const t = state.projects.turnOut.active;
  if (!t || t.kind !== 'raid' || t.volunteers.length === 0 || t.buildings.length === 0) return null;
  if (dayIndex(state.tick) !== t.day || hourOf(state.tick) < TURN_OUT_DOOR_FROM) return null;
  const store = findById(state.buildings, t.buildings[0]!);
  if (!store || store.stage !== 'built') return null;
  const folk = t.volunteers.filter((id) => !!findById(state.residents, id));
  if (folk.length === 0) return null;
  return { id: `door:${store.id}`, tiles: doorTiles(store), folk };
}

// --- The call and the day ----------------------------------------------------------------------

/** `turnOut.call`: the turn-out is set for the trouble's eve; on the eve after 09:00 the hands come now. */
export function callTurnOut(state: WorldState, ctx: TickCtx, seat: SeatId, kind: TurnOutKind): void {
  const t = troubleOf(state, kind)!;
  const o = state.projects.turnOut;
  spotsChanged();
  o.lastSeason = absoluteSeason(state.tick);
  o.active = {
    kind,
    calledBy: seat,
    calledTick: state.tick,
    day: t.day,
    troubleDay: t.troubleDay,
    volunteers: [],
    buildings: [],
    tiles: [],
  };
  const today = dayIndex(state.tick);
  if (kind !== 'raid' && today === t.day && hourOf(state.tick) >= WORK_FROM) turnOutBegins(state, ctx);
  else
    ctx.events.push({
      e: 'notify',
      kind: 'project',
      text: CALLED_WORDS[kind](today === t.day ? 'today' : 'tomorrow'),
    });
  emitTurnOut(state, ctx);
}

const CALLED_WORDS: Record<TurnOutKind, (when: string) => string> = {
  flood: (when) => `A turn-out is called. Hands will be on the bank with sandbags ${when}, from nine.`,
  frost: (when) => `A turn-out is called. Hands will be out with the straw ${when}, from nine.`,
  raid: (when) =>
    `A turn-out is called. Hands will keep the richest door the Watch has not taken, ${when === 'today' ? 'this' : when} evening from dusk.`,
};

/** The hands come: who, from the plan, and the note that says so. */
function turnOutBegins(state: WorldState, ctx: TickCtx): void {
  const t = state.projects.turnOut.active!;
  spotsChanged();
  const plan = planHands(state, t.kind, t.day);
  t.volunteers = plan.ids;
  const n = plan.ids.length;
  if (t.kind === 'raid') {
    const store = doorToKeep(state);
    t.buildings = store && n > 0 ? [store.id] : [];
  }
  const what =
    t.kind === 'flood'
      ? 'to sandbag the bank'
      : t.kind === 'frost'
        ? 'to spread straw over the wheat'
        : 'to keep the door tonight';
  ctx.events.push({
    e: 'notify',
    kind: 'project',
    text:
      n === 0
        ? 'Nobody turned out. The town has its reasons, and most of them are in a sulk.'
        : `${capitalize(handsText(n))} turned out ${what}.`,
  });
  accrue(state);
}

/** The work done so far on the eve: buildings sandbagged or tiles covered, filled in as the hours pass. */
export function accrue(state: WorldState): void {
  const t = state.projects.turnOut.active;
  if (!t || t.kind === 'raid' || t.volunteers.length === 0) return;
  spotsChanged();
  const from = Math.max(tickOn(t.day, WORK_FROM), startOf(t.calledTick));
  const to = Math.min(state.tick, tickOn(t.day, WORK_TO));
  let hands = 0;
  for (const id of t.volunteers) if (findById(state.residents, id)) hands++;
  const n = spareCount(t.kind, hands, to - from);
  if (t.kind === 'flood') {
    if (t.buildings.length >= n) return;
    for (const b of floodRanking(state)) {
      if (t.buildings.length >= n) break;
      if (!hasSorted(t.buildings, b.id)) insertSorted(t.buildings, b.id);
    }
  } else {
    if (t.tiles.length >= n) return;
    for (const i of frostRanking(state)) {
      if (t.tiles.length >= n) break;
      if (!hasSorted(t.tiles, i)) insertSorted(t.tiles, i);
    }
  }
}

/**
 * The hourly pass (from the projects system): the hands turn out at 09:00 on the eve (a raid's at
 * 16:00 on its day), the work accrues to 16:00, and `active` is cleared the morning after the trouble
 * came, or as soon as the trouble is called off. Sends the view every hour in a standard valley.
 */
export function turnOutHour(state: WorldState, ctx: TickCtx): void {
  const t = state.projects.turnOut.active;
  spotsChanged();
  if (t) {
    const today = dayIndex(state.tick);
    const hour = hourOf(state.tick);
    if (today > t.troubleDay) {
      if (hour >= START_HOUR && !state.raid) state.projects.turnOut.active = null;
    } else if (state.tick < troubleTick(t) && !stillComing(state, t)) {
      state.projects.turnOut.active = null;
    } else if (today === t.day) {
      if (t.kind === 'raid') {
        if (hour === WORK_TO && t.volunteers.length === 0) turnOutBegins(state, ctx);
      } else if (hour === WORK_FROM && t.volunteers.length === 0) {
        turnOutBegins(state, ctx);
      } else if (hour > WORK_FROM && hour <= WORK_TO) {
        accrue(state);
      }
    }
  }
  emitTurnOut(state, ctx);
}

/** The tick the trouble comes: the flood or frost at the start of its day, the raid at dusk. */
function troubleTick(t: TurnOut): number {
  return t.kind === 'raid' ? tickOn(t.troubleDay, DUSK_HOUR) : tickOn(t.troubleDay, 0);
}

/** True while the trouble a turn-out answers is still on its way. */
function stillComing(state: WorldState, t: TurnOut): boolean {
  if (t.kind === 'raid') {
    const s = state.threats.scheduled;
    return !!s && raidDay(s) === t.troubleDay;
  }
  const id = t.kind === 'flood' ? 'flood' : 'early-frost';
  for (const v of state.weather.events) if (v.event === id && dayIndex(v.start) === t.troubleDay) return true;
  return false;
}

// --- Where the hands stand ---------------------------------------------------------------------

/** Where a hand stands, and the tile they work at (the building's front, the door, the field tile). */
export interface WorkSpot {
  stand: number;
  work: number;
}

let spotsMemo: { state: WorldState; key: string; spots: Map<EntityId, WorkSpot> } | null = null;

/** Drops the memo: every write to the turn-out calls it, so a read later in the same tick is fresh. */
function spotsChanged(): void {
  spotsMemo = null;
}

/**
 * Where each hand works this hour, by resident id: beside the building being sandbagged (two to a
 * building), at the field tiles still to cover, or before the kept door from dusk. Empty outside the
 * turn-out's hours. Memoized by tick and turn, and dropped on every write to the turn-out (a seat's view may read it
 * between a command and the tick that follows): a pure function of saved state.
 */
export function workSpots(state: WorldState): Map<EntityId, WorkSpot> {
  // The key holds everything the spots read that can change inside a tick: the raid starting or
  // ending, and the schedule clearing.
  const sch = state.threats.scheduled;
  const key = `${state.tick}:${state.lastTurn}:${state.raid ? 1 : 0}:${sch ? raidDay(sch) : -1}`;
  if (spotsMemo && spotsMemo.state === state && spotsMemo.key === key) return spotsMemo.spots;
  const spots = computeSpots(state);
  spotsMemo = { state, key, spots };
  return spots;
}

/**
 * The hands are at the door: from dusk on the raid's day while the raid is still to start, and for as
 * long as it runs (a door kept is kept until the last raider is gone, past midnight if need be).
 */
function doorKeptNow(state: WorldState, t: TurnOut): boolean {
  if (state.raid) return true;
  const s = state.threats.scheduled;
  return hourOf(state.tick) >= TURN_OUT_DOOR_FROM && !!s && raidDay(s) === t.troubleDay;
}

function computeSpots(state: WorldState): Map<EntityId, WorkSpot> {
  const out = new Map<EntityId, WorkSpot>();
  const t = state.projects.turnOut.active;
  if (!t || t.volunteers.length === 0 || dayIndex(state.tick) !== t.day) return out;
  const hour = hourOf(state.tick);
  if (t.kind === 'raid') {
    if (!doorKeptNow(state, t) || t.buildings.length === 0) return out;
    const store = findById(state.buildings, t.buildings[0]!);
    if (!store) return out;
    const front = frontOf(store);
    for (const id of t.volunteers) {
      const tile = standNear(state, front, TURN_OUT_DOOR_REACH, id);
      if (tile >= 0) out.set(id, { stand: tile, work: front });
    }
    return out;
  }
  if (hour < WORK_FROM || hour >= WORK_TO || state.tick < t.calledTick) return out;
  if (t.kind === 'flood') {
    const ranked = floodRanking(state);
    let pending = ranked.filter((b) => !hasSorted(t.buildings, b.id));
    if (pending.length === 0) pending = ranked.filter((b) => hasSorted(t.buildings, b.id));
    if (pending.length === 0) return out;
    t.volunteers.forEach((id, i) => {
      const front = frontOf(pending[(i >> 1) % pending.length]!);
      const tile = standNear(state, front, 1, id);
      if (tile >= 0) out.set(id, { stand: tile, work: front });
    });
    return out;
  }
  const ranked = frostRanking(state);
  let pending = ranked.filter((i) => !hasSorted(t.tiles, i));
  if (pending.length === 0) pending = t.tiles;
  if (pending.length === 0) return out;
  t.volunteers.forEach((id, i) => {
    const at = pending[(i * TURN_OUT_STRAW) % pending.length]!;
    const tile = standNear(state, at, 1, id);
    if (tile >= 0) out.set(id, { stand: tile, work: at });
  });
  return out;
}

/** A free tile within `r` of `tile`, picked by `seed` (the festival's standTile rule). */
function standNear(state: WorldState, tile: number, r: number, seed: number): number {
  const x = tile % MAP_SIZE;
  const z = Math.floor(tile / MAP_SIZE);
  const x0 = Math.max(0, x - r);
  const z0 = Math.max(0, z - r);
  const x1 = Math.min(MAP_SIZE - 1, x + r);
  const z1 = Math.min(MAP_SIZE - 1, z + r);
  const w = x1 - x0 + 1;
  const n = w * (z1 - z0 + 1);
  const m = state.map;
  const start = (Math.imul(seed, 2654435761) >>> 0) % n;
  for (let k = 0; k < n; k++) {
    const j = (start + k * 7) % n;
    const i = (z0 + Math.floor(j / w)) * MAP_SIZE + x0 + (j % w);
    if (!m.occupant[i] && !m.water[i] && !m.tree[i]) return i;
  }
  return -1;
}

// --- Words -------------------------------------------------------------------------------------

const UNITS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "one", "eight", "forty", "sixty-two", "140". */
export function turnOutNumber(n: number): string {
  if (n < 0) return String(n);
  if (n < 20) return UNITS[n]!;
  if (n < 100)
    return n % 10 === 0 ? TENS[Math.floor(n / 10)]! : `${TENS[Math.floor(n / 10)]}-${UNITS[n % 10]}`;
  return String(n);
}

/** "one pair of hands", "eight hands". */
export function handsText(n: number): string {
  return n === 1 ? 'one pair of hands' : `${turnOutNumber(n)} hands`;
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

// --- Sorted lists ------------------------------------------------------------------------------

function hasSorted(list: readonly number[], v: number): boolean {
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const x = list[mid]!;
    if (x === v) return true;
    if (x < v) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

function insertSorted(list: number[], v: number): void {
  let i = list.length;
  while (i > 0 && list[i - 1]! > v) i--;
  list.splice(i, 0, v);
}
