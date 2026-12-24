// Decor that blocks walking may not shut a door in, and nor may a pond (the last part of the P7 dead-end
// hunt's door finding). The walk grid closes every tile holding such a piece, so a building whose every way onto
// its door is closed would wait for its builders, or for its porters, forever. Pure over a
// MapReader, so decor.place, decor.placeRun and decor.move validate with it and the client's ghosts
// say the same before the click. Standard valleys only; the caller decides.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import type { MapReader } from '../contracts';
import { Water } from '../map/layers';
import { decorClosed, doorReached, townReach, townSources, type ReachBuilding } from './reach';
import { gateTiles, isWallDef } from './wall';

/** A decor piece as far as reach cares (Decor and DecorView both fit). */
export interface ReachDecor {
  def: string;
  fx: number;
  fz: number;
}

/**
 * Would these decor pieces shut in a door the town walks to now? `standing` is the decor standing
 * now, counted per tile (blocking pieces can share one, so a tile reopens only when its last piece
 * leaves); `adding` are the pieces that would stand (only those whose def blocks walking count);
 * `removing` are the pieces leaving (a move opens its old tile). A building counts when the town
 * reaches its door now and would not afterwards; a finished wall piece has no business at its
 * door. `before` is the town's current reach when the caller has it cached.
 */
export function decorShutsDoor(
  reader: MapReader,
  buildings: readonly ReachBuilding[],
  standing: Iterable<ReachDecor>,
  adding: Iterable<ReachDecor>,
  removing?: Iterable<ReachDecor>,
  before?: Uint8Array,
): boolean {
  const addTiles = decorClosedTiles(adding);
  // Removing alone can never shut a door.
  if (addTiles.length === 0) return false;
  // Blocking pieces can share a tile, so count per tile: a tile reopens only when its count is zero.
  const count = new Map<number, number>();
  for (const t of decorClosedTiles(standing)) count.set(t, (count.get(t) ?? 0) + 1);
  const closedNow = new Set(count.keys());
  if (removing) for (const t of decorClosedTiles(removing)) count.set(t, (count.get(t) ?? 0) - 1);
  for (const t of addTiles) count.set(t, (count.get(t) ?? 0) + 1);
  const closedAfter = new Set<number>();
  for (const [t, n] of count) if (n > 0) closedAfter.add(t);
  let changed = false;
  for (const t of closedAfter) if (!closedNow.has(t)) changed = true;
  if (!changed) return false;
  const through = gateTiles(buildings);
  const sources = townSources(buildings);
  const reachBefore = before ?? townReach(reader, sources, through, closedNow);
  if (!reachBefore.some((v) => v === 1)) return false;
  const reachAfter = townReach(reader, sources, through, closedAfter);
  return anyShut(buildings, [reachBefore, reader], [reachAfter, reader]);
}

/**
 * Would a pond on these tiles shut in a door the town walks to now? Dug across the only way to a step, or
 * where the step is, it does what a hedge does, and nobody can stand in it either.
 */
export function pondShutsDoor(
  reader: MapReader,
  buildings: readonly ReachBuilding[],
  standing: Iterable<ReachDecor>,
  tiles: readonly (readonly [x: number, z: number])[],
  before?: Uint8Array,
): boolean {
  const wet = new Set(tiles.map(([x, z]) => z * MAP_SIZE + x));
  const closed = decorClosed(standing);
  const through = gateTiles(buildings);
  const sources = townSources(buildings);
  const reachBefore = before ?? townReach(reader, sources, through, closed);
  // Ground nobody walks on now is nobody's way anywhere.
  if (![...wet].some((t) => reachBefore[t])) return false;
  const dug: MapReader = {
    size: reader.size,
    height: (x, z) => (wet.has(z * MAP_SIZE + x) ? 0 : reader.height(x, z)),
    terrain: (x, z) => reader.terrain(x, z),
    water: (x, z) => (wet.has(z * MAP_SIZE + x) ? Water.pond : reader.water(x, z)),
    road: (x, z) => reader.road(x, z),
    tree: (x, z) => reader.tree(x, z),
    occupant: (x, z) => reader.occupant(x, z),
    deposit: (x, z) => reader.deposit(x, z),
    fertility: (x, z) => reader.fertility(x, z),
    parcelUnlocked: (x, z) => reader.parcelUnlocked(x, z),
    decorNear: (fx, fz, r) => reader.decorNear(fx, fz, r),
  };
  return anyShut(buildings, [reachBefore, reader], [townReach(dug, sources, through, closed), dug]);
}

type Reading = readonly [reach: Uint8Array, reader: MapReader];

/** Whether any door that can be walked to in the one reading of the ground cannot be in the other. */
function anyShut(buildings: readonly ReachBuilding[], now: Reading, then: Reading): boolean {
  for (const b of buildings) {
    if (!content.buildingById.has(b.def)) continue;
    if (isWallDef(b.def) && b.stage === 'built') continue;
    if (doorReached(...then, b)) continue;
    if (doorReached(...now, b)) return true;
  }
  return false;
}

/** One entry per blocking piece: the tile it closes (duplicates kept). */
function decorClosedTiles(decor: Iterable<ReachDecor>): number[] {
  const out: number[] = [];
  for (const d of decor) for (const t of decorClosed([d])) out.push(t);
  return out;
}
