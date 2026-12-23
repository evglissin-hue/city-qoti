// Where a plaque stands (docs/spec/23-two-at-the-table.md, Afterward): as near as there is room to where the
// act would like it, on open ground or a road's edge, never in a doorway. It is a piece like any other, so
// it can be moved; it is nobody's in particular, so taking it down asks (the client's guardrail).
import { content, DUETS } from '@qoti/content';
import { DECOR_CAP, MAP_SIZE, TILE_FP } from '../../constants';
import type { Decor, EntityId, SeatId, TickCtx, WorldState } from '../../contracts';
import { decorShutsDoor } from '../../rules/doorShut';
import { canPlaceDecor } from '../../rules/decor';
import { reachOf } from '../../state/reach';
import { worldIndex } from '../../state/worldIndex';
import { decorView } from '../../view';
import { markCharmDirty, markCharmSoon } from '../hearth/charm/dirty';
import { bumpPlaceInputs } from '../places/inputs';

/** Steps the search takes, in sub-tile units: half a tile. */
const STEP = TILE_FP / 2;

/** The piece's content id for an act. */
export const plaqueDef = (act: string): string => `plaque-${act}`;

/** Puts an act's plaque up near a point (tiles, fractional) and returns its id, or 0 when there is no room. */
export function putPlaque(
  state: WorldState,
  ctx: TickCtx,
  act: string,
  at: { x: number; z: number; rot: number },
  seat: SeatId,
): EntityId {
  const def = content.decorById.get(plaqueDef(act));
  if (!def || state.decor.length >= DECOR_CAP) return 0;
  const { reader } = worldIndex(state);
  const cx = Math.round(at.x * TILE_FP);
  const cz = Math.round(at.z * TILE_FP);
  const reach = Math.floor((DUETS.plaqueReach * TILE_FP) / STEP);
  let best: { fx: number; fz: number } | null = null;
  let least = Infinity;
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) {
      const far = i * i + j * j;
      if (far >= least) continue;
      const fx = cx + i * STEP;
      const fz = cz + j * STEP;
      if (!canPlaceDecor(reader, def, fx, fz, at.rot).ok) continue;
      // Not on a plot somebody is about to build on, nor in a field.
      const tile = Math.floor(fz / TILE_FP) * MAP_SIZE + Math.floor(fx / TILE_FP);
      if (state.map.lot[tile] !== 0 || state.map.fieldOwner[tile] !== 0) continue;
      if (
        decorShutsDoor(
          reader,
          state.buildings,
          state.decor,
          [{ def: def.id, fx, fz }],
          undefined,
          reachOf(state),
        )
      )
        continue;
      least = far;
      best = { fx, fz };
    }
  if (!best) return 0;
  const d: Decor = { id: state.nextId++, def: def.id, fx: best.fx, fz: best.fz, rot: at.rot, builtBy: seat };
  state.decor.push(d);
  bumpPlaceInputs(state);
  worldIndex(state).decorGrid.add(d);
  ctx.events.push({ e: 'decor.added', d: decorView(d) });
  const x = Math.floor(d.fx / TILE_FP);
  const z = Math.floor(d.fz / TILE_FP);
  markCharmDirty(state, [x - 1, z - 1, x + 1, z + 1]);
  markCharmSoon(state);
  return d.id;
}
