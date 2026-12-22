// The inns and their rooms (docs/build/i4-wave-notes.md, Ruling 38): a built building whose host has
// rooms takes guests, one a room. Read from the buildings and the guests' rows each time, never kept.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { rankAtLeast } from '../../state/village';

/** Rooms by def id, found once (0 for a def that takes no guests). */
const roomsByDef = new Map<string, number>();

/** The rooms a building of this def has for guests. */
export function roomsOfDef(def: string): number {
  let n = roomsByDef.get(def);
  if (n === undefined) {
    n = Math.max(0, content.buildingById.get(def)?.host?.rooms ?? 0);
    roomsByDef.set(def, n);
  }
  return n;
}

/** Guests come to a standard valley from Town rank (with an inn standing: `innsStanding`). */
export function guestsOpen(state: WorldState): boolean {
  return isStandard(state) && rankAtLeast(state, 'town');
}

/** The built inns, in id order (the buildings' own order). */
export function innsStanding(state: WorldState): Building[] {
  const out: Building[] = [];
  for (const b of state.buildings) if (b.stage === 'built' && roomsOfDef(b.def) > 0) out.push(b);
  return out;
}

/** Rooms in every inn standing. */
export function roomsStanding(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings) if (b.stage === 'built') n += roomsOfDef(b.def);
  return n;
}

/** Guests staying at an inn now. */
export function guestsAt(state: WorldState, inn: number): number {
  let n = 0;
  for (const g of state.tourism.guests) if (g.inn === inn) n++;
  return n;
}
