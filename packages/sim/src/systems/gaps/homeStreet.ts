// The street a home stands on (the nowhere-to-go gap's street, and P12B's kept-in households'): its
// lot's frontage, else the lowest-id street beside its footprint. Pure: reads saved state.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { EntityId, Rot4, Street, WorldState } from '../../contracts';
import { footprintTiles } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { streetTiles } from '../places/streets';

/** The street a home stands on: its lot's frontage, else the lowest-id street beside its footprint. */
export function homeStreet(
  state: WorldState,
  home: number,
  byTile: ReadonlyMap<number, EntityId>,
): EntityId | undefined {
  const b = findById(state.buildings, home);
  if (!b) return undefined;
  const lot = b.lot !== undefined ? findById(state.lots, b.lot) : undefined;
  if (lot) {
    const onFront = byTile.get(lot.frontage);
    if (onFront !== undefined) return onFront;
  }
  const bdef = content.buildingById.get(b.def);
  if (!bdef) return undefined;
  let best: EntityId | undefined;
  for (const [x, z] of footprintTiles(bdef, b.x, b.z, b.rot as Rot4)) {
    for (const [dx, dz] of [
      [0, -1],
      [-1, 0],
      [1, 0],
      [0, 1],
    ] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE) continue;
      const s = byTile.get(nz * MAP_SIZE + nx);
      if (s !== undefined && (best === undefined || s < best)) best = s;
    }
  }
  return best;
}

/** Every street's tiles to its id (the lowest-listed street wins a shared tile). */
export function streetsByTile(state: WorldState): Map<number, EntityId> {
  const byTile = new Map<number, EntityId>();
  for (const street of state.streets)
    for (const t of streetTiles(state, street)) if (!byTile.has(t)) byTile.set(t, street.id);
  return byTile;
}

/** The street a home stands on, or undefined (maps every street's tiles: for a view, not a tick). */
export function streetOfHome(
  state: WorldState,
  home: EntityId,
  byTile: ReadonlyMap<number, EntityId> = streetsByTile(state),
): Street | undefined {
  const id = homeStreet(state, home, byTile);
  return id === undefined ? undefined : findById(state.streets, id);
}
