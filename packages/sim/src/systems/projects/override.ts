// The work day's schedule override (P7I; the schedule hook, priority 45: under the festival and
// storms, over Watch duty, skating and the day table). The day's volunteers stand round the site
// from 09:00 to 16:00 instead of going to work or out; an errand under way is finished first.
import type { Activity, Resident, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { MAP_SIZE } from '../../constants';
import { dayIndex } from '../economy/time';
import { standTile } from '../festivals/site';
import { defOf } from '../logistics/stores';
import { activeSite, WORK_FROM, WORK_TO } from './api';

export const PROJECT_PRIORITY = 45;

export function volunteerAtSite(state: WorldState, r: Resident, hour: number): Activity | null {
  const p = state.projects.active;
  if (!p || p.volunteers.length === 0 || hour < WORK_FROM || hour >= WORK_TO) return null;
  if (p.workDay !== dayIndex(state.tick) || !hasId(p.volunteers, r.id)) return null;
  if (r.activity.kind === 'shop') return null;
  const site = activeSite(state);
  const def = site && defOf(site);
  if (!site || !def) return null;
  const [w, d] = footprintSize(def, site.rot);
  const ring: [number, number, number, number] = [
    Math.max(0, site.x - 2),
    Math.max(0, site.z - 2),
    Math.min(MAP_SIZE - 1, site.x + w + 1),
    Math.min(MAP_SIZE - 1, site.z + d + 1),
  ];
  const tile = standTile(state, ring, r.id);
  return tile < 0 ? null : { kind: 'leisure', tile };
}

function hasId(list: readonly number[], id: number): boolean {
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = list[mid]!;
    if (v === id) return true;
    if (v < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}
