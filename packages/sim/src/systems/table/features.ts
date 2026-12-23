// What has opened (docs/spec/23-two-at-the-table.md, How they arrive): the hand of undertakings, the town
// meeting and the riddle open one at a time from Village rank, a couple of days apart at the least, so a
// town that has been away for a while is not handed everything at once.
import type { TableFeature, WorldState } from '../../contracts';

/** The day index a feature opened, or -1 while it has not. */
export function openedOn(state: WorldState, feature: TableFeature): number {
  for (const [f, day] of state.table.opened) if (f === feature) return day;
  return -1;
}

export function hasOpened(state: WorldState, feature: TableFeature): boolean {
  return openedOn(state, feature) >= 0;
}
