// The Top End and the Bottom End: every evening's visits counted for the end of town they were at, and the
// thinner end in a mood about it all the next day. Nobody should win.
import { MAP_SIZE, TICKS_PER_DAY } from '../../../constants';
import type { Place, Undertaken, WorldState } from '../../../contracts';
import { addMoodModifier } from '../../residents/api';
import { homeDoor, lastCrowd, openPlaces, seasonNow } from '../measure';
import { doorOf } from '../../residents/places';
import { EVENING_OVER } from './crowd';
import type { CardRule } from './rule';

/** What `data` holds: the line between them (0 a line of x, 1 of z; and where), and the visits of each so far. */
const AXIS = 0;
const LINE = 1;
const TOP = 2;
const BOTTOM = 3;

function along(tile: number, axis: number): number {
  return axis === 0 ? tile % MAP_SIZE : Math.floor(tile / MAP_SIZE);
}

/** The line down the middle of the homes, across the way the town is longest. */
function line(state: WorldState): [axis: number, at: number] {
  const doors = state.households.map((h) => doorOf(state, h.homeId)).filter((t) => t >= 0);
  let best: [number, number] = [0, 0];
  let widest = -1;
  for (const axis of [0, 1]) {
    const at = doors.map((t) => along(t, axis)).sort((a, b) => a - b);
    const spread = (at[at.length - 1] ?? 0) - (at[0] ?? 0);
    if (spread > widest) {
      widest = spread;
      best = [axis, at[Math.floor(at.length / 2)] ?? 0];
    }
  }
  return best;
}

function isTop(tile: number, data: readonly number[]): boolean {
  return along(tile, data[AXIS]!) < data[LINE]!;
}

/** Last evening's visits (or this one's), top and bottom. */
function visits(state: WorldState, places: readonly Place[], data: readonly number[]): [number, number] {
  let top = 0;
  let bottom = 0;
  for (const p of places) {
    if (isTop(p.tile, data)) top += lastCrowd(state, p.id);
    else bottom += lastCrowd(state, p.id);
  }
  return [top, bottom];
}

/** Which end is behind, by name. */
export function endBehind(u: Pick<Undertaken, 'data'>): string {
  return u.data[TOP]! < u.data[BOTTOM]! ? 'Top End' : 'Bottom End';
}

export const twoEnds: CardRule = {
  ask(state, def) {
    const [axis, at] = line(state);
    const data = [axis, at, 0, 0];
    const [top, bottom] = visits(state, openPlaces(state), data);
    if (Math.min(top, bottom) < 5) return null;
    // Within a few evenings of what the two do anyway, less than they would come apart by if let alone.
    const target = Math.max(def.n.least!, Math.round(((top + bottom) * def.n.percent!) / 100));
    return { target, data };
  },
  hour(state, _ctx, u, def, hour) {
    if (hour !== EVENING_OVER) return;
    const [top, bottom] = visits(state, openPlaces(state), u.data);
    u.data[TOP]! += top;
    u.data[BOTTOM]! += bottom;
    if (top === bottom) return;
    for (const r of state.residents) {
      const door = homeDoor(state, r);
      if (door >= 0 && isTop(door, u.data) === top < bottom)
        addMoodModifier(state, r.id, { kind: 'two-ends', value: def.n.sulk!, ticks: TICKS_PER_DAY });
    }
  },
  count: (_state, u) => Math.abs(u.data[TOP]! - u.data[BOTTOM]!),
  // A draw at the end of it, not before it has begun.
  met: (state, u) => u.value <= u.target && u.data[TOP]! + u.data[BOTTOM]! > 0 && seasonNow(state).day > 1,
  words: (_state, u) => [
    ['behind', endBehind(u)],
    ['ahead', endBehind(u) === 'Top End' ? 'Bottom End' : 'Top End'],
  ],
};
