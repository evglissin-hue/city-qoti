// The Top End and the Bottom End: every evening's visits counted for the end of town they were at, the end
// that is ahead drawing all the more for it, and the other in a mood about it all the next day. Nobody
// should win, and nothing succeeds like success.
import { MAP_SIZE, PLACE_EVENINGS, TICKS_PER_DAY } from '../../../constants';
import type { Asked, Place, Undertaken, WorldState } from '../../../contracts';
import { addMoodModifier } from '../../residents/api';
import { crowdsLately, homeDoor, lastCrowd, openPlaces, seasonNow } from '../measure';
import { doorOf } from '../../residents/places';
import { drawAt, EVENING_OVER } from './crowd';
import type { CardRule } from './rule';

/** What `data` holds: the line between them (0 a line of x, 1 of z; and where), and the visits of each so far. */
const AXIS = 0;
const LINE = 1;
const TOP = 2;
const BOTTOM = 3;

function along(tile: number, axis: number): number {
  return axis === 0 ? tile % MAP_SIZE : Math.floor(tile / MAP_SIZE);
}

/** The line down the middle of the homes, across one way or the other. */
function middle(state: WorldState, axis: number): number {
  const at = state.households
    .map((h) => doorOf(state, h.homeId))
    .filter((t) => t >= 0)
    .map((t) => along(t, axis))
    .sort((a, b) => a - b);
  return at[Math.floor(at.length / 2)] ?? 0;
}

function isTop(tile: number, data: readonly number[]): boolean {
  return along(tile, data[AXIS]!) < data[LINE]!;
}

/** The visits of an evening, top and bottom: this one's (or the last that is over), or all those remembered. */
function visits(
  state: WorldState,
  places: readonly Place[],
  data: readonly number[],
  of: (state: WorldState, id: string) => number = lastCrowd,
): [number, number] {
  let top = 0;
  let bottom = 0;
  for (const p of places) {
    if (isTop(p.tile, data)) top += of(state, p.id);
    else bottom += of(state, p.id);
  }
  return [top, bottom];
}

/** Which end is behind, by name. */
export function endBehind(u: Pick<Undertaken, 'data'>): string {
  return u.data[TOP]! < u.data[BOTTOM]! ? 'Top End' : 'Bottom End';
}

export const twoEnds: CardRule = {
  ask(state, def) {
    // The town is cut across the way its two halves are least alike: what is asked for is a draw, and a
    // town that comes out level by itself has no top end and no bottom end.
    let best: Asked | null = null;
    let apart = 0;
    for (const axis of [0, 1]) {
      const data = [axis, middle(state, axis), 0, 0];
      const [top, bottom] = visits(state, openPlaces(state), data, crowdsLately);
      if (Math.min(top, bottom) < 5 * PLACE_EVENINGS) continue;
      const evening = (top + bottom) / PLACE_EVENINGS;
      const target = Math.max(def.n.least!, Math.round((evening * def.n.percent!) / 100));
      const by = Math.abs(top - bottom);
      if (by < target * def.n.apart! || by <= apart) continue;
      // Nor is there anything to play for where nearly everybody goes to one end every evening.
      if (by / PLACE_EVENINGS > (evening * def.n.lopsided!) / 100) continue;
      apart = by;
      best = { target, data };
    }
    return best;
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
  bends(state, u, def) {
    const [top, bottom] = [u.data[TOP]!, u.data[BOTTOM]!];
    if (top === bottom) return [];
    return drawAt(
      openPlaces(state).filter((p) => isTop(p.tile, u.data) === top > bottom),
      def.n.ahead!,
    );
  },
  // A draw at the end of it, not before it has begun.
  met: (state, u) => u.value <= u.target && u.data[TOP]! + u.data[BOTTOM]! > 0 && seasonNow(state).day > 1,
  words: (_state, u) => [
    ['behind', endBehind(u)],
    ['ahead', endBehind(u) === 'Top End' ? 'Bottom End' : 'Top End'],
  ],
};
