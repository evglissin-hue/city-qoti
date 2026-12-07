// Decor that blocks walking may not shut a door in (the last part of the P7 dead-end hunt's door
// finding). The walk grid closes every tile holding such a piece, so a building whose every way onto
// its door is closed would wait for its builders, or for its porters, forever. Pure over a
// MapReader, so decor.place, decor.placeRun and decor.move validate with it and the client's ghosts
// say the same before the click. Standard valleys only; the caller decides.
import { content } from '@qoti/content';
import type { MapReader } from '../contracts';
import { decorClosed, doorReached, townReach, townSources, type ReachBuilding } from './reach';
import { gateTiles, isWallDef } from './wall';

/** A decor piece as far as reach cares (Decor and DecorView both fit). */
export interface ReachDecor {
  def: string;
  fx: number;
  fz: number;
}

/**
 * Would these decor pieces shut in a door the town walks to now? `closedNow` is decorClosed of the
 * standing decor; `adding` are the pieces that would stand (only those whose def blocks walking
 * count); `removing` are the pieces leaving (a move opens its old tile). A building counts when the
 * town reaches its door now and would not afterwards; a finished wall piece has no business at its
 * door. `before` is the town's current reach when the caller has it cached.
 */
export function decorShutsDoor(
  reader: MapReader,
  buildings: readonly ReachBuilding[],
  closedNow: ReadonlySet<number>,
  adding: Iterable<ReachDecor>,
  removing?: Iterable<ReachDecor>,
  before?: Uint8Array,
): boolean {
  const closedAfter = new Set(closedNow);
  if (removing) for (const t of decorClosed(removing)) closedAfter.delete(t);
  let changed = false;
  for (const t of decorClosed(adding)) {
    if (!closedAfter.has(t)) changed = true;
    closedAfter.add(t);
  }
  if (!changed) return false;
  const through = gateTiles(buildings);
  const sources = townSources(buildings);
  const reachBefore = before ?? townReach(reader, sources, through, closedNow);
  if (!reachBefore.some((v) => v === 1)) return false;
  const reachAfter = townReach(reader, sources, through, closedAfter);
  for (const b of buildings) {
    if (!content.buildingById.has(b.def)) continue;
    if (isWallDef(b.def) && b.stage === 'built') continue;
    if (doorReached(reachAfter, reader, b)) continue;
    if (doorReached(reachBefore, reader, b)) return true;
  }
  return false;
}
