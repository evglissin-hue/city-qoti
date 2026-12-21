// Guests and the evening's performances (docs/build/i4-wave-notes.md, Rulings 37 to 41): what other
// systems ask of tourism. I4E writes the bodies. The draw asks `performanceAt` for every place each
// tick, so it must stay cheap.
import type { Place, WorldState } from '../../contracts';
import type { Binding } from '../../conditions';

/** What tonight's show or band night adds to a host's draw (DrawParts.performance). */
export function performanceAt(_state: WorldState, _place: Place): number {
  // I4 stand-in (I4E): no performances.
  return 0;
}

/** An inn stands by the river (the captain's step: Rook comes ashore to one). */
export function innByRiver(
  _state: WorldState,
  _bind: Binding,
  _params: readonly [string, number][],
  _ref?: string,
): boolean {
  // I4 stand-in (I4E): no inn is looked for.
  return false;
}
