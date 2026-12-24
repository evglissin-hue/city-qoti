// The evening walk as both screens see it (docs/spec/23-two-at-the-table.md, 3): the slice as it stands,
// the places the way goes by, by name, and who would come along. Where the walkers are is not in it: the
// client asks systems/walk/pace.ts of the way and the tick, as the sim does.
import { WALK } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import type { WalkPass, WalkView, WorldState } from '../contracts';
import { placeState, shownName } from '../state/evenings';
import { companionFor } from '../systems/walk/companion';
import { alone } from '../systems/table/standIn';
import { placeIndex } from '../systems/places';
import { residentName } from './hamlet';

/** The places a way goes by, each at the step nearest to it, in walking order: porches are people's own. */
function passes(state: WorldState, way: readonly number[]): WalkPass[] {
  if (way.length < 2) return [];
  const out: WalkPass[] = [];
  for (const p of placeIndex(state).places) {
    if (p.source === 'porch') continue;
    const x = p.tile % MAP_SIZE;
    const z = (p.tile - x) / MAP_SIZE;
    let at = -1;
    let near: number = WALK.passes + 1;
    for (let i = 0; i < way.length; i++) {
      const wx = way[i]! % MAP_SIZE;
      const d = Math.max(Math.abs(wx - x), Math.abs((way[i]! - wx) / MAP_SIZE - z));
      if (d < near) {
        near = d;
        at = i;
      }
    }
    const row = at < 0 ? undefined : placeState(state, p.id);
    if (row) out.push({ id: p.id, name: shownName(row), at });
  }
  return out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}

export function walkView(state: WorldState): WalkView {
  const w = JSON.parse(JSON.stringify(state.walk)) as WorldState['walk'];
  const view: WalkView = {
    now: w.now,
    last: w.last,
    noticed: w.noticed,
    walks: w.walks,
    putRight: w.putRight,
    passes: w.now ? passes(state, w.now.way) : [],
  };
  const end = w.now?.end === undefined ? undefined : placeState(state, w.now.end);
  if (end) view.endName = shownName(end);
  if (alone(state)) {
    const friend = companionFor(state);
    if (friend) view.lends = { id: friend.id, name: residentName(friend) };
  }
  return view;
}
