// Whoever comes along on a walk nobody else is on (docs/spec/23-two-at-the-table.md, Solo is first class).
// A real resident on a real errand: while the walk is out their evening is this, by a schedule override,
// they are where the walk is, and it counts for them as an evening out does.
import { WALK } from '@qoti/content';
import { ResidentFlags, RoundFlags } from '../../constants';
import type { Activity, Resident, Walk, WorldState } from '../../contracts';
import { rollBits } from '../../rng/roll';
import { findById } from '../../state/entities';
import { dayIndex, tickOfDay } from '../economy/time';
import { setInside } from '../movement/api';
import { placeById, placeDraw } from '../places/api';
import { otherHand } from '../table/standIn';
import { walkStep } from './pace';

/** Above the festival (50), under the lamplighter (60), a storm and the bell. */
export const WALK_PRIORITY = 55;

/** Doings nobody is called away from. */
const BUSY: ReadonlySet<Activity['kind']> = new Set(['arrive', 'leave', 'stuck', 'task']);

/** Free of an evening: grown up, staying, with nothing in hand and no lamps to light. */
function free(state: WorldState, r: Resident): boolean {
  return (
    r.stage !== 'child' &&
    (r.flags & ResidentFlags.leaving) === 0 &&
    !BUSY.has(r.activity.kind) &&
    !state.supplies.lamplighters.includes(r.id)
  );
}

/**
 * Who would come: whoever wrote to say they would, the first time; else the one who lends a hand today, or
 * whoever thinks best of you and is free.
 */
export function companionFor(state: WorldState): Resident | null {
  const wrote = state.walk.walks === 0 ? findById(state.residents, state.walk.told) : undefined;
  if (wrote && free(state, wrote)) return wrote;
  const first = otherHand(state);
  if (first && free(state, first)) return first;
  let best: Resident | null = null;
  let whim = 0;
  for (const r of state.residents) {
    if (!free(state, r)) continue;
    const w = rollBits(state, 'other-hand', r.id);
    if (best && (r.bond < best.bond || (r.bond === best.bond && w >= whim))) continue;
    best = r;
    whim = w;
  }
  return best;
}

/** The walk's schedule override: whoever came along is where the walk is, and nowhere else. */
export function walkCompanion(state: WorldState, r: Resident): Activity | null {
  const w = state.walk.now;
  if (!w || w.companion !== r.id || w.stage === 'way') return null;
  return { kind: 'leisure', tile: r.activity.kind === 'leisure' ? r.activity.tile : r.tile };
}

/** Puts them on the step the walk is at. */
export function keepBeside(state: WorldState, w: Walk): void {
  const r = w.companion === undefined ? undefined : findById(state.residents, w.companion);
  if (!r) {
    delete w.companion;
    return;
  }
  const tile = w.way[Math.floor(walkStep(w, state.tick))]!;
  if (r.inside) setInside(state, r, 0);
  r.move = null;
  r.tile = tile;
  if (r.activity.kind !== 'leisure' || r.activity.tile !== tile) r.activity = { kind: 'leisure', tile };
}

/** What an evening on foot is worth to somebody, when it ends on no seat. */
const STROLL_DRAW = 60;

/** The walk is over for them: it was their evening, and a stop on their round says so. */
export function thankCompanion(state: WorldState, w: Walk): void {
  const r = w.companion === undefined ? undefined : findById(state.residents, w.companion);
  if (!r) return;
  const day = dayIndex(state.tick);
  if (r.roundDay !== day || !r.round) {
    r.round = [];
    r.roundDay = day;
  }
  r.roundEvening ??= r.round.length;
  const place = w.end === undefined ? undefined : placeById(state, w.end);
  r.round.push({
    place: w.end ?? 'walk',
    kind: place?.kinds[0] ?? 'walk',
    tile: r.tile,
    draw: place ? placeDraw(state, place) : STROLL_DRAW,
    flags: RoundFlags.arrived | (w.sat >= 0 && place ? RoundFlags.seated : 0),
    arrived: state.tick,
    at: tickOfDay(state.tick),
  });
}

/** How many of the things passed by whoever came along has pointed at, this evening. */
export function pointedAt(state: WorldState, day: number): number {
  let n = 0;
  for (const s of state.walk.noticed) if (s.by === -1 && s.day === day) n++;
  return Math.min(n, WALK.each);
}
