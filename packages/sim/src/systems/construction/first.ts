// Where to build first (docs/spec/13-ledger.md, The season plan): builders and the porters bringing
// materials favor the sites the plan names (state.seasonPlan.buildFirst): those standing on a lot of
// a zone (a zone id), or those standing in a district (`district:<id>`), grown and hand-placed alike.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { buildingDistrict } from '../districts/api';

const DISTRICT = 'district:';

/** True when a site is one the season plan says to build first. */
export function buildsFirst(state: WorldState, b: Building): boolean {
  const plan = state.seasonPlan.buildFirst;
  if (!plan || b.stage !== 'construction') return false;
  if (plan.startsWith(DISTRICT)) {
    return buildingDistrict(state, b)?.id === Number(plan.slice(DISTRICT.length));
  }
  if (!b.lot) return false;
  const lot = findById(state.lots, b.lot);
  return !!lot && content.zoneByValue.get(lot.zone)?.id === plan;
}
