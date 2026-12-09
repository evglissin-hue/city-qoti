// The gathering's schedule override (P9I; the schedule hook, priority 30). While a picnic or a tea
// party runs, each guest walks to the tile under their seat and stays until it ends (finishing a
// shopping trip first); then the day table takes them on. It sits under the project's work day (35),
// the barn dance (38), Watch duty (40), the festival (50) and the bell and storms, so a festival
// evening and a work day win over a gathering, and over skating (20), the rain (15) and the day table:
// a guest leaves work for the afternoon, which is rather the point. Rain at its hour calls it off.
import type { Activity, Resident, WorldState } from '../../contracts';
import { dayIndex } from '../economy/time';
import { gatheringDef, guestAt, seatTile } from './api';

export const GATHERING_PRIORITY = 30;

export function gatheringGuest(state: WorldState, r: Resident, hour: number): Activity | null {
  if (state.gatherings.list.length === 0) return null;
  const at = guestAt(state, r.id);
  if (!at) return null;
  const def = gatheringDef(at.g.kind);
  if (!def || at.g.day !== dayIndex(state.tick) || hour < def.from || hour >= def.to) return null;
  // An errand under way is finished first: the pantry still wants filling.
  if (r.activity.kind === 'shop') return null;
  const tile = seatTile(state, at.g, def, at.seat);
  return tile < 0 ? null : { kind: 'leisure', tile };
}

/** What a guest at a gathering is doing ("At the picnic", or "Off to the picnic" on the way), or null. */
export function gatheringDoing(state: WorldState, r: Resident): string | null {
  if (state.gatherings.list.length === 0 || r.inside || r.activity.kind !== 'leisure') return null;
  const at = guestAt(state, r.id);
  const def = at && gatheringDef(at.g.kind);
  if (!at || !def || r.activity.tile !== seatTile(state, at.g, def, at.seat)) return null;
  return r.move ? def.going : def.doing;
}
