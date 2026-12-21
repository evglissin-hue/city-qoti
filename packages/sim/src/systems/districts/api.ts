// Districts (docs/spec/13-ledger.md, Districts; docs/build/i4-wave-notes.md, Rulings 26 to 31): what
// other systems ask of a district. Every answer is a pure function of saved state (the `district`
// layer and the rows), worked out when asked, so a seat joining from a snapshot reads what its
// partner reads. Each hook returns at once in a valley with no district, and in one with no
// district of the policy it asks about: several are called for every resident and every job.
//
// This file stays light (content, the era, footprints): the residents' schedule, the porters and the
// evening streets import it, so it must not pull in growth.
//
// Where a thing stands: a lot is in the district its middle tile is painted into, a building in the
// district under the middle of its footprint (both rounded toward the low corner), a road tile in its
// own.
import { content, type DistrictPolicyId, type Era } from '@qoti/content';
import { MAP_SIZE, Zone } from '../../constants';
import type { Building, DistrictRow, Lot, Resident, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { eraIndex, valleyEra } from '../era/api';
import { nameFor } from './names';

const S = MAP_SIZE;

/** The district a tile is painted into, or null outside every district. */
export function districtAt(state: WorldState, tile: number): DistrictRow | null {
  const id = state.map.district[tile] ?? 0;
  if (id === 0) return null;
  for (const d of state.districts.list) if (d.id === id) return d;
  return null;
}

/** True when some district holds the policy (the hooks' way out for every valley without one). */
export function hasPolicy(state: WorldState, policy: DistrictPolicyId): boolean {
  for (const d of state.districts.list) if (d.policy === policy) return true;
  return false;
}

/** The tile a lot answers for: its middle. */
export function lotTile(lot: Pick<Lot, 'x' | 'z' | 'w' | 'd'>): number {
  return (lot.z + ((lot.d - 1) >> 1)) * S + lot.x + ((lot.w - 1) >> 1);
}

/** The tile a building answers for: the middle of its footprint. */
export function buildingTile(b: Building): number {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
  return (b.z + ((d - 1) >> 1)) * S + b.x + ((w - 1) >> 1);
}

/** The district a lot is in, or null. */
export function lotDistrict(state: WorldState, lot: Lot): DistrictRow | null {
  return state.districts.list.length === 0 ? null : districtAt(state, lotTile(lot));
}

/** The district a building stands in, or null. */
export function buildingDistrict(state: WorldState, b: Building): DistrictRow | null {
  return state.districts.list.length === 0 ? null : districtAt(state, buildingTile(b));
}

/** A workshop, for the mill quarter's late shift and the porters' first call: any works the content tags one. */
export function isWorkshop(b: Building): boolean {
  return content.buildingById.get(b.def)?.tags?.includes('workshop') ?? false;
}

/**
 * The lot's district policy lets `trade` (a business trade id, '' for a home) grow there. A garden
 * quarter refuses every trade of the Workshops zone.
 */
export function policyAllows(state: WorldState, lot: Lot, trade: string): boolean {
  if (trade === '' || lotDistrict(state, lot)?.policy !== 'garden') return true;
  return content.tradeById.get(trade)?.zone !== 'crafts';
}

/**
 * False for a lot nothing may grow on under its district's policy: a Workshops lot in a garden
 * quarter. Growth, the demand bars, the trade calls and the health readers leave such a lot out, so
 * nothing says it is waiting.
 */
export function lotGrows(state: WorldState, lot: Lot): boolean {
  return lot.zone !== Zone.crafts || lotDistrict(state, lot)?.policy !== 'garden';
}

/** True when a tile is zoned Workshops inside a garden quarter (land the Workshops bar does not count). */
export function gardenWorkshopTile(state: WorldState, tile: number): boolean {
  return state.map.zone[tile] === Zone.crafts && districtAt(state, tile)?.policy === 'garden';
}

/** What the lot's district policy adds to its desirability: a market quarter's Shops lots, a garden quarter's homes. */
export function policyDesirability(state: WorldState, lot: Lot): number {
  const policy = lotDistrict(state, lot)?.policy;
  if (policy === 'market') return lot.zone === Zone.shops ? content.districts.marketShops : 0;
  if (policy === 'garden')
    return lot.zone === Zone.homesLow || lot.zone === Zone.homesMedium ? content.districts.gardenHomes : 0;
  return 0;
}

/** A Shops lot in a market quarter: growth takes it before the Shops lots outside one. */
export function shopsFirst(state: WorldState, lot: Lot): boolean {
  return lot.zone === Zone.shops && lotDistrict(state, lot)?.policy === 'market';
}

/** The era a building grown on the lot takes: the Old Age in an old town, else the valley's. */
export function growsInEra(state: WorldState, lot: Lot): Era {
  const now = valleyEra(state);
  if (now !== 'old' && lotDistrict(state, lot)?.policy === 'old-town') return 'old';
  return now;
}

/** True when a style may be grown in `era`: it belongs to that era or an earlier one. */
export function styleInEra(style: string, era: Era): boolean {
  const def = content.styleById.get(style);
  return !!def && eraIndex(def.era ?? 'old') <= eraIndex(era);
}

/**
 * The lot's district's style, when it has one that may be grown in the era the lot grows in (an old
 * town in the Age of Steam keeps to the Old Age's styles), else null.
 */
export function districtStyle(state: WorldState, lot: Lot): string | null {
  const style = lotDistrict(state, lot)?.style;
  return style && styleInEra(style, growsInEra(state, lot)) ? style : null;
}

/**
 * The style a building grown on the lot takes: its district's, else the lot's own. Growth reads it
 * when a building grows, and leans a lot with no district style to the callings the town has earned
 * (growth/api.ts, `grownStyle`).
 */
export function styleFor(state: WorldState, lot: Lot): string {
  return districtStyle(state, lot) ?? lot.style;
}

/** By workplace, once a tick and turn: many hands work at each. */
const lateMemo = new WeakMap<WorldState, { tick: number; turn: number; byJob: Map<number, boolean> }>();

/** True when a building is a workshop in a mill quarter. */
function inMillQuarter(state: WorldState, b: Building): boolean {
  return isWorkshop(b) && districtAt(state, buildingTile(b))?.policy === 'mill';
}

/** A resident's workshop keeps late hours (a mill quarter, to DistrictTuning.millLateHour). */
export function worksLate(state: WorldState, r: Resident): boolean {
  if (r.jobId === 0 || state.districts.list.length === 0 || !hasPolicy(state, 'mill')) return false;
  let m = lateMemo.get(state);
  if (!m || m.tick !== state.tick || m.turn !== state.lastTurn) {
    m = { tick: state.tick, turn: state.lastTurn, byJob: new Map() };
    lateMemo.set(state, m);
  }
  let late = m.byJob.get(r.jobId);
  if (late === undefined) {
    const job = findById(state.buildings, r.jobId);
    late = !!job && inMillQuarter(state, job);
    m.byJob.set(r.jobId, late);
  }
  return late;
}

/** A building's deliveries go first on the porters' list (a mill quarter's workshops). */
export function deliveryFirst(state: WorldState, b: Building): boolean {
  if (state.districts.list.length === 0 || !hasPolicy(state, 'mill')) return false;
  return inMillQuarter(state, b);
}

/**
 * The market quarters by district id (1 where the row's policy is market), or null when the valley
 * has none: for readers that walk many tiles and should not look the row up for each.
 */
export function marketQuarters(state: WorldState): Uint8Array | null {
  let table: Uint8Array | null = null;
  for (const d of state.districts.list) {
    if (d.policy !== 'market') continue;
    table ??= new Uint8Array(256);
    table[d.id] = 1;
  }
  return table;
}

/** A tile is on a market quarter's evening street (walkers welcome, carts kept off after dark): any road in one. */
export function eveningStreetAt(state: WorldState, tile: number): boolean {
  if (state.districts.list.length === 0 || !state.map.road[tile]) return false;
  return districtAt(state, tile)?.policy === 'market';
}

/** A district's name, from what stands in it (the commands name a district no seat has renamed). */
export function districtName(state: WorldState, id: number): string {
  return nameFor(state, id);
}
