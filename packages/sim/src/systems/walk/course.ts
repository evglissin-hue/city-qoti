// The course of an evening walk (docs/spec/23-two-at-the-table.md, 3): the way as it is laid, setting off,
// coming along, sitting down and going home. The commands and the walk's own pass both come through here,
// and whatever changes is told to both screens at once.
import { WALK } from '@qoti/content';
import type { SeatId, TickCtx, Walk, WalkEnd, WalkPoint, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { residentName } from '../../view/hamlet';
import { walkView } from '../../view/walk';
import { dayIndex } from '../economy/time';
import { alone } from '../table/standIn';
import { companionFor, keepBeside, thankCompanion } from './companion';
import { stepsLeft, tickAt } from './hours';
import { finishLap, lapDue } from './noticed';
import { walkArrives, walkStep } from './pace';
import { sightsAlong } from './sights';
import { canWalk, layWay, seatBy, standBy, usualWay, wayLength, type Way } from './way';

export function changed(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'walk.updated', w: walkView(state) });
}

/** The walk under way, if there is one: not one still being laid. */
export function walkOut(state: WorldState): Walk | null {
  const w = state.walk.now;
  return w && w.stage !== 'way' ? w : null;
}

// --- Laying the way -----------------------------------------------------------------------------------

function blank(state: WorldState): Walk {
  return {
    day: dayIndex(state.tick),
    stage: 'way',
    points: [],
    way: [],
    since: -1,
    sat: -1,
    walkers: [],
    went: [],
    sights: [],
  };
}

function take(w: Walk, way: Way): void {
  w.way = way.way;
  delete w.end;
  delete w.seat;
  if (way.end !== undefined && way.seat !== undefined) {
    w.end = way.end;
    w.seat = way.seat;
  }
}

/** What one more point at (x, z) would make of the way, or why it will not do. */
export function withPoint(
  state: WorldState,
  x: number,
  z: number,
): { tile: number; way: Way } | 'NO_WAY' | 'TOO_FAR' | 'TOO_MANY' {
  const points = state.walk.now?.points ?? [];
  if (points.length >= WALK.points) return 'TOO_MANY';
  const tile = standBy(state, x, z);
  if (tile < 0) return 'NO_WAY';
  const last = points[points.length - 1];
  if (last?.tile === tile) return 'NO_WAY';
  const way = layWay(state, [...points.map((p) => p.tile), tile]);
  if (!way) return 'NO_WAY';
  return wayLength(way) > WALK.tiles ? 'TOO_FAR' : { tile, way };
}

/** Puts down points; the way through them is known to be good. */
export function lay(state: WorldState, points: WalkPoint[], way: Way): void {
  const w = state.walk.now ?? blank(state);
  w.points = points;
  take(w, way);
  state.walk.now = w;
}

/** Takes up the last point, and the way with the last of them. */
export function unlay(state: WorldState): void {
  const w = state.walk.now!;
  const points = w.points.slice(0, -1);
  const way = layWay(
    state,
    points.map((p) => p.tile),
  );
  if (points.length === 0) {
    // Whoever has a coat on keeps it on: the next point goes on from there.
    if (w.walkers.length === 0) state.walk.now = null;
    else lay(state, [], { points: [], way: [] });
    return;
  }
  lay(state, points, way ?? { points: [], way: [] });
}

/** Lays the usual way in the seat's color. False in a town with nowhere to walk. */
export function layUsual(state: WorldState, seat: SeatId): boolean {
  const way = usualWay(state);
  if (!way) return false;
  lay(
    state,
    way.points.map((tile) => ({ tile, seat })),
    way,
  );
  return true;
}

// --- Out ------------------------------------------------------------------------------------------------

/** Everybody who is here has a coat on. */
function allHere(state: WorldState, w: Walk): boolean {
  return state.time.connected.every((s) => w.walkers.some((x) => x.seat === s));
}

function comeIn(w: Walk, seat: SeatId, from: number): void {
  if (w.walkers.some((x) => x.seat === seat)) return;
  w.walkers.push({ seat, from });
  w.walkers.sort((a, b) => a.seat - b.seat);
}

/** Notes who has been out on it, for the edition: whoever goes home half way was there. */
function noteWent(w: Walk): void {
  for (const x of w.walkers) if (!w.went.includes(x.seat)) w.went.push(x.seat);
  w.went.sort((a, b) => a - b);
}

/**
 * Sets off, with the way that is laid or the usual one. A way longer than what is left of the evening is
 * joined part way along, so that it always ends where it was meant to. Where the other of you is about,
 * the first step waits a moment for a coat; where nobody is, somebody comes along.
 */
export function setOff(state: WorldState, seat: SeatId): void {
  const w = state.walk.now!;
  const most = Math.max(1, stepsLeft(state));
  if (w.way.length - 1 > most) w.way = w.way.slice(w.way.length - 1 - most);
  w.day = dayIndex(state.tick);
  w.stage = 'out';
  for (const x of w.walkers) x.from = 0;
  comeIn(w, seat, 0);
  noteWent(w);
  w.since = state.tick + (allHere(state, w) ? WALK.coatsAlone : WALK.coats);
  if (alone(state)) {
    const friend = companionFor(state);
    if (friend) w.companion = friend.id;
  }
  if (lapDue(state)) w.lap = true;
  w.sights = sightsAlong(state, w.way);
  keepBeside(state, w);
}

/** Comes along: with a coat on before it sets off, or from wherever the walk has got to. */
export function joinIn(state: WorldState, seat: SeatId): void {
  const w = state.walk.now!;
  if (w.stage === 'way') return comeIn(w, seat, 0);
  comeIn(w, seat, Math.floor(walkStep(w, state.tick)));
  noteWent(w);
  if (state.tick < w.since && allHere(state, w)) w.since = Math.min(w.since, state.tick + WALK.coatsAlone);
  // Whoever came to keep one of you company leaves the two of you to it.
  if (w.companion !== undefined && w.walkers.length > 1) {
    thankCompanion(state, w);
    delete w.companion;
  }
}

/** Goes home. The walk is over with its last walker. */
export function goHome(state: WorldState, ctx: TickCtx, seat: SeatId): void {
  const w = state.walk.now!;
  w.walkers = w.walkers.filter((x) => x.seat !== seat);
  if (w.stage !== 'way' && w.walkers.length === 0) return over(state, ctx, 'home');
  if (w.stage === 'way' && w.walkers.length === 0 && w.points.length === 0) state.walk.now = null;
  changed(state, ctx);
}

/** The way ahead has been built over or taken up: another one to the same end, or it ends here. */
export function mendWay(state: WorldState, w: Walk): boolean {
  if (w.seat !== undefined && !findById(state.decor, w.seat)) {
    const other = seatBy(state, w.way[w.way.length - 1]!);
    delete w.end;
    delete w.seat;
    if (other) {
      w.end = other.place.id;
      w.seat = other.piece.id;
    }
  }
  const step = walkStep(w, state.tick);
  if (canWalk(state, w.way, Math.floor(step) + 1)) return false;
  const next = Math.ceil(step);
  const at = canWalk(state, w.way.slice(0, next + 1), next) ? next : Math.floor(step);
  const ahead = w.points.map((p) => p.tile).filter((t) => w.way.lastIndexOf(t) > at);
  const here = w.way[at]!;
  const last = ahead[ahead.length - 1];
  const way =
    (ahead.length > 0 ? layWay(state, [here, ...ahead]) : null) ??
    (last !== undefined ? layWay(state, [here, last]) : null);
  const walked = w.way.slice(0, at);
  if (way && walked.length + way.way.length - 1 <= WALK.tiles * 2)
    take(w, { ...way, way: [...walked, ...way.way] });
  else {
    const seat = seatBy(state, here);
    take(w, { points: [], way: [...walked, here], ...(seat && { end: seat.place.id, seat: seat.piece.id }) });
  }
  w.sights = sightsAlong(
    state,
    w.way,
    at + 1,
    w.sights.filter((s) => s.at <= at),
  );
  return true;
}

/** The end of the way: they sit down, or stand and look about them where there is nothing to sit on. */
export function sitDown(w: Walk): void {
  w.stage = 'sat';
  w.sat = walkArrives(w);
}

/** Ticks somebody sits at the least, however late it was when they sat down. */
const SIT_LEAST = 60;

/** The tick the evening is over for a walk. */
export function lastTick(w: Walk): number {
  return Math.max(tickAt(w.day, WALK.homeHour), (w.sat >= 0 ? w.sat : walkArrives(w)) + SIT_LEAST);
}

/** A walk of fewer steps than this was somebody looking out of the door. */
const A_WALK = 6;

/** The walk is over: what it was is written down, and whoever came along has had their evening. */
export function over(state: WorldState, ctx: TickCtx, why: WalkEnd): void {
  const w = state.walk.now!;
  const got = Math.floor(walkStep(w, state.tick));
  const friend = w.companion === undefined ? undefined : findById(state.residents, w.companion);
  const row = w.end === undefined || w.sat < 0 ? undefined : placeState(state, w.end);
  thankCompanion(state, w);
  if (got >= A_WALK) {
    state.walk.walks += 1;
    state.walk.last = {
      day: w.day,
      points: w.points.map((p) => p.tile),
      way: w.way,
      got,
      walkers: w.went,
      ...(friend && { companion: residentName(friend) }),
      noticed: state.walk.noticed.filter((n) => n.day === w.day).length,
      ...(row && { end: shownName(row) }),
      why,
      ...(w.lap && { lap: true }),
    };
  }
  if (w.lap) finishLap(state, ctx, w);
  state.walk.now = null;
  changed(state, ctx);
}
