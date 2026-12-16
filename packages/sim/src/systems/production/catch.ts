// P12H: a fishery's catch reads the water in its reach (docs/build/cycle-p12-one-valley.md, P12H): 1000
// permille on today's three-tile river, rising to 1500 on broad water (a River valley's river is
// twice as wide). How it measures: river tiles (river and deep river; never a pond or a canal) in the
// square CATCH_REACH tiles out from the footprint on every side, against BROAD_FROM times the box's
// length along the river's flow. The river is cut a row at a time across its flow, so a three-tile
// river can never hold more than three tiles a row: on it the catch is exactly 1000, wherever the
// fishery stands, and a valley with no lean fishes as it always did.
import type { BuildingDef, ProductionMethod } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, WorldState } from '../../contracts';
import { Water } from '../../map/layers';
import { footprintSize } from '../../rules/footprint';

/** Tiles out from the footprint the fishers work. */
export const CATCH_REACH = 6;
/** River tiles a row (across the flow) where the catch starts to rise: today's river. */
export const NARROW_ROW = 3;
/** River tiles a row at which the catch is at its best. */
export const BROAD_ROW = 6;
/** The catch on broad water, permille. */
export const BROAD_CATCH = 1500;

/** River tiles in the fishery's reach, and the reach's length along the flow. */
export function waterInReach(
  state: WorldState,
  b: Building,
  def: BuildingDef,
): { tiles: number; rows: number } {
  const S = MAP_SIZE;
  const [w, d] = footprintSize(def, b.rot);
  const x0 = Math.max(0, b.x - CATCH_REACH);
  const z0 = Math.max(0, b.z - CATCH_REACH);
  const x1 = Math.min(S - 1, b.x + w - 1 + CATCH_REACH);
  const z1 = Math.min(S - 1, b.z + d - 1 + CATCH_REACH);
  const water = state.map.water;
  let tiles = 0;
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const v = water[z * S + x];
      if (v === Water.river || v === Water.riverDeep) tiles++;
    }
  const rows = state.meta.flow === 'ns' ? z1 - z0 + 1 : x1 - x0 + 1;
  return { tiles, rows };
}

/** The catch for broad water, permille: 1000 up to NARROW_ROW tiles a row, BROAD_CATCH from BROAD_ROW. */
export function catchPermille(tiles: number, rows: number): number {
  const narrow = NARROW_ROW * rows;
  const broad = BROAD_ROW * rows;
  if (rows <= 0 || tiles <= narrow) return 1000;
  if (tiles >= broad) return BROAD_CATCH;
  return 1000 + Math.floor(((BROAD_CATCH - 1000) * (tiles - narrow)) / (broad - narrow));
}

/** Yield hook: a fishery on broad water lands more fish. */
export function broadWater(
  state: WorldState,
  b: Building,
  def: BuildingDef,
  method: ProductionMethod,
): number {
  if (!def.placement?.some((p) => p.kind === 'waterEdge')) return 1000;
  if (!method.outputs.some(([g]) => g === 'fish')) return 1000;
  const { tiles, rows } = waterInReach(state, b, def);
  return catchPermille(tiles, rows);
}
