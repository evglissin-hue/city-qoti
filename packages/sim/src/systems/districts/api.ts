// Districts (docs/spec/13-ledger.md, Districts; docs/build/i4-wave-notes.md, Rulings 26 to 31): what
// other systems ask of a district. `districtAt` is real; the policies, styles and names are I4C's,
// and until then no policy does anything, a lot keeps its own style and a district is "District N".
import type { Era } from '@qoti/content';
import type { Building, DistrictRow, Lot, Resident, WorldState } from '../../contracts';
import { valleyEra } from '../era/api';

/** The district a tile is painted into, or null outside every district. */
export function districtAt(state: WorldState, tile: number): DistrictRow | null {
  const id = state.map.district[tile] ?? 0;
  if (id === 0) return null;
  for (const d of state.districts.list) if (d.id === id) return d;
  return null;
}

/** The lot's district policy lets `trade` (a business trade id, '' for a home) grow there. */
export function policyAllows(_state: WorldState, _lot: Lot, _trade: string): boolean {
  // I4 stand-in (I4C): every policy allows everything.
  return true;
}

/** What the lot's district policy adds to its desirability (the garden quarter's homes). */
export function policyDesirability(_state: WorldState, _lot: Lot): number {
  // I4 stand-in (I4C): policies add nothing.
  return 0;
}

/** The style a building grown on the lot takes: its district's, else the lot's own. */
export function styleFor(_state: WorldState, lot: Lot): string {
  // I4 stand-in (I4C): the lot's own style.
  return lot.style;
}

/** The era a building grown on the lot takes (an Old Town grows the Old Age). */
export function growsInEra(state: WorldState, _lot: Lot): Era {
  // I4 stand-in (I4C): the valley's era.
  return valleyEra(state);
}

/** A resident's workshop keeps late hours (a mill quarter, to DistrictTuning.millLateHour). */
export function worksLate(_state: WorldState, _r: Resident): boolean {
  // I4 stand-in (I4C): no workshop keeps late hours.
  return false;
}

/** A building's deliveries go first on the porters' list (a mill quarter's workshops). */
export function deliveryFirst(_state: WorldState, _b: Building): boolean {
  // I4 stand-in (I4C): no building goes first.
  return false;
}

/** A tile is on a market quarter's evening street (walkers welcome, carts kept off after dark). */
export function eveningStreetAt(_state: WorldState, _tile: number): boolean {
  // I4 stand-in (I4C): no evening streets.
  return false;
}

/** A new district's name, from what stands in it. */
export function districtName(_state: WorldState, id: number): string {
  // I4 stand-in (I4C): "District N".
  return `District ${id}`;
}
