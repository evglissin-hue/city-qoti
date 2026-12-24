// Puts a building into state: footprint occupancy, trees cleared, runtime in standard valleys.
// Shared by build.place, the standard starting town and test fixtures.
import { emptyCounters } from './zones';
import type { BuildingDef, Era } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import type { Building, Rot4, SeatId, TickCtx, WorldState } from '../contracts';
import { tilesRect } from '../map/layers';
import { footprintTiles } from '../rules/footprint';
import { markCharmDirty } from '../systems/hearth/charm/dirty';
import { buildingView } from '../view';
import { createRuntime, isStandard } from './hamlet';
import { bumpPlaceInputs } from '../systems/places/inputs';
import { builtDeed } from '../systems/wilds/deeds';
import { valleyEra } from '../systems/era/api';

export interface InsertOptions {
  /** Standard valleys: start as a construction site (default true for player placements). */
  site?: boolean;
  foundation?: boolean;
  handmade?: boolean;
  /** Grown on this lot, in this district style (growLot). */
  lot?: number;
  style?: string;
  /** A business of this trade (content trade id), at level 1 with no keeper yet. */
  trade?: string;
  /** A grown building's storeys (Building.storeys), chosen by the lot pass. */
  storeys?: number;
  /** The era it is raised in; absent: the valley's (an Old Town grows the Old Age: growsInEra). */
  era?: Era;
}

export function insertBuilding(
  state: WorldState,
  ctx: TickCtx | null,
  def: BuildingDef,
  x: number,
  z: number,
  rot: Rot4,
  seat: SeatId,
  opts: InsertOptions = {},
): Building {
  const site = isStandard(state) && (opts.site ?? true);
  const b: Building = {
    id: state.nextId++,
    def: def.id,
    x,
    z,
    rot,
    builtBy: seat,
    handmade: opts.handmade ?? false,
    stage: site ? 'construction' : 'built',
    foundation: opts.foundation ?? false,
  };
  if (opts.lot) b.lot = opts.lot;
  if (opts.style) b.style = opts.style;
  if (opts.storeys !== undefined) b.storeys = opts.storeys;
  // The era its site is laid out in, kept unless a restyle changes it (absent: the Old Age).
  const era = opts.era ?? valleyEra(state);
  if (era !== 'old') b.era = era;
  if (opts.trade) {
    b.trade = opts.trade;
    b.keeperId = 0;
    b.counters = emptyCounters();
  }
  if (isStandard(state)) b.rt = createRuntime(def, site);
  const tiles = footprintTiles(def, x, z, rot);
  if (ctx) builtDeed(state, tiles);
  for (const [tx, tz] of tiles) {
    state.map.occupant[tz * MAP_SIZE + tx] = b.id;
    state.map.tree[tz * MAP_SIZE + tx] = 0;
  }
  state.buildings.push(b);
  bumpPlaceInputs(state);
  state.networkVersion += 1;
  const rect = tilesRect(tiles);
  markCharmDirty(state, rect && [rect[0] - 1, rect[1] - 1, rect[2] + 1, rect[3] + 1]);
  if (ctx) {
    ctx.events.push({ e: 'building.added', b: buildingView(b) });
    ctx.events.push({ e: 'tiles.changed', rect: rect!, layers: ['occupant', 'tree'] });
    ctx.dirty.mark('occupant', rect!);
    ctx.dirty.mark('tree', rect!);
  }
  return b;
}
