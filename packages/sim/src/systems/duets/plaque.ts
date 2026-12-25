// Where a plaque stands (docs/spec/23-two-at-the-table.md, Afterward): as near as there is room to where the
// act would like it, on open ground or a road's edge, never in a doorway, and where it can be read: with
// nothing in front of it, and room at either side for the two whose names are on it. It is a piece like any
// other, so it can be moved; it is nobody's in particular, so taking it down asks (the client's guardrail).
import { content, type DecorDef, DUETS } from '@qoti/content';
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
/** The way it faces, a quarter turn at a time (rot 0 is +z). */
const FACING = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
] as const;
/** The ground somebody reading it wants: this far behind it and in front, and to either side (sub-tile units). */
const READ = { back: 40, front: 340, side: 150 } as const;
/** What a thing in the way of that is worth, in steps gone further squared. */
const IN_THE_WAY = 5;

/** How many things stand where somebody would, to read a plate at a spot: pieces, trees and walls. */
function inTheWay(state: WorldState, fx: number, fz: number, rot: number): number {
  const [ox, oz] = FACING[(rot >> 4) & 3]!;
  let n = 0;
  for (const p of worldIndex(state).decorGrid.near(fx, fz, READ.front + READ.side)) {
    const out = (p.fx - fx) * ox + (p.fz - fz) * oz;
    const side = Math.abs((p.fx - fx) * oz - (p.fz - fz) * ox);
    if (out > -READ.back && out < READ.front && side < READ.side) n++;
  }
  const { map } = state;
  const own = tileAt(fx, fz);
  let last = own;
  for (const out of [TILE_FP / 2, TILE_FP, READ.front]) {
    const t = tileAt(fx + ox * out, fz + oz * out);
    if (t === last || t === own) continue;
    last = t;
    if (map.tree[t] !== 0 || map.occupant[t] !== 0) n++;
  }
  return n;
}

const tileAt = (fx: number, fz: number): number =>
  Math.floor(fz / TILE_FP) * MAP_SIZE + Math.floor(fx / TILE_FP);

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
  // In a corner of town where every step of it is a plot or a road, it is looked for further off.
  const spot =
    roomForPlate(state, def, at, DUETS.plaqueReach) ?? roomForPlate(state, def, at, DUETS.plaqueFar);
  return spot ? standPiece(state, ctx, def.id, spot.fx, spot.fz, at.rot, seat) : 0;
}

/** The nearest spot within `tiles` of a point where a plate could stand and be read, or null. */
function roomForPlate(
  state: WorldState,
  def: DecorDef,
  at: { x: number; z: number; rot: number },
  tiles: number,
): { fx: number; fz: number } | null {
  const { reader } = worldIndex(state);
  const cx = Math.round(at.x * TILE_FP);
  const cz = Math.round(at.z * TILE_FP);
  const reach = Math.floor((tiles * TILE_FP) / STEP);
  let best: { fx: number; fz: number } | null = null;
  let least = Infinity;
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) {
      let far = i * i + j * j;
      if (far >= least) continue;
      const fx = cx + i * STEP;
      const fz = cz + j * STEP;
      if (!canPlaceDecor(reader, def, fx, fz, at.rot).ok) continue;
      // Not on a plot somebody is about to build on, nor in a field.
      const tile = tileAt(fx, fz);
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
      far += inTheWay(state, fx, fz, at.rot) * IN_THE_WAY;
      if (far >= least) continue;
      least = far;
      best = { fx, fz };
    }
  return best;
}

/** Stands a piece of the town's own at a spot that has been found for it, and returns its id. */
export function standPiece(
  state: WorldState,
  ctx: TickCtx,
  def: string,
  fx: number,
  fz: number,
  rot: number,
  seat: SeatId,
): EntityId {
  const d: Decor = { id: state.nextId++, def, fx, fz, rot, builtBy: seat };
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
