// What a walk was (docs/spec/23-two-at-the-table.md, 3), as it is written down when it is over and as the
// evening edition tells one that is still sitting at nine.
import type { Walk, WalkEnd, WalkRecord, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { residentName } from '../../view/hamlet';
import { walkStep } from './pace';

export function recordOf(state: WorldState, w: Walk, why: WalkEnd): WalkRecord {
  const friend = w.companion === undefined ? undefined : findById(state.residents, w.companion);
  const row = w.end === undefined || w.sat < 0 ? undefined : placeState(state, w.end);
  return {
    day: w.day,
    points: w.points.map((p) => p.tile),
    way: w.way,
    got: Math.floor(walkStep(w, state.tick)),
    walkers: w.went,
    ...(friend && { companion: residentName(friend) }),
    noticed: state.walk.noticed.filter((n) => n.day === w.day).length,
    ...(row && { end: shownName(row) }),
    why,
    ...(w.lap && { lap: true }),
  };
}
