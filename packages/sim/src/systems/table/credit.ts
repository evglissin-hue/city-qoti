// Whose doing it was (docs/spec/23-two-at-the-table.md, 1). A line remembers the next entity id as it was
// when it was dealt, so what was put down since is told by its id alone: a piece belongs to the seat that
// laid it, a building to the seat that marked it out, and one that grew on a lot to the seats in the
// Ledger lens, as the gaps find their closers (systems/gaps/credit.ts).
import { content, type BuildingDef, type DecorDef } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { AskTool, Building, Decor, EntityId, Rect, SeatId, WorldState } from '../../contracts';
import { buildingRect, decorTileX, decorTileZ, rectGap2, tileGap2, within } from '../../conditions/geo';
import { canPlaceDecor } from '../../rules/decor';
import { isStandard } from '../../state/hamlet';
import { worldIndex } from '../../state/worldIndex';
import { decorBlocked } from '../economy/decorCost';
import { buildingCredit } from '../gaps/credit';

const S = MAP_SIZE;

/** How many of something were put down since, and by whom (sorted, each once). */
export interface Doing {
  n: number;
  by: SeatId[];
}

function seat(out: SeatId[], s: SeatId): void {
  if (!out.includes(s)) out.push(s);
}

/** The pieces laid since `from` that fit. */
export function laidSince(
  state: WorldState,
  from: EntityId,
  fits: (d: Decor, def: DecorDef) => boolean,
): Doing {
  const by: SeatId[] = [];
  let n = 0;
  const list = state.decor;
  for (let i = list.length - 1; i >= 0 && list[i]!.id >= from; i--) {
    const d = list[i]!;
    const def = content.decorById.get(d.def);
    if (!def || !fits(d, def)) continue;
    n++;
    seat(by, d.builtBy);
  }
  return { n, by: by.sort((a, b) => a - b) };
}

/** The buildings put down since `from` that fit, sites and all: marking one out is the deed. */
export function raisedSince(
  state: WorldState,
  from: EntityId,
  fits: (b: Building, def: BuildingDef) => boolean,
): Doing {
  const ids: EntityId[] = [];
  const list = state.buildings;
  for (let i = list.length - 1; i >= 0 && list[i]!.id >= from; i--) {
    const b = list[i]!;
    const def = content.buildingById.get(b.def);
    if (def && fits(b, def)) ids.push(b.id);
  }
  return { n: ids.length, by: ids.length > 0 ? buildingCredit(state, ids) : [] };
}

/** Steps from a piece to a tile, as places and shops measure their reach (across and down, never aslant). */
export function stepsFrom(d: Decor, tile: number): number {
  const x = tile % S;
  return Math.abs(decorTileX(d) - x) + Math.abs(decorTileZ(d) - (tile - x) / S);
}

/** True when a piece stands within `n` steps of a rect. */
export function pieceNear(d: Decor, r: Rect, n: number): boolean {
  return within(tileGap2(decorTileX(d), decorTileZ(d), r), n);
}

/** True when a building stands within `n` steps of a rect. */
export function buildingNear(b: Building, def: BuildingDef, r: Rect, n: number): boolean {
  return within(rectGap2(buildingRect(b, def), r), n);
}

/** A tile as a rect. */
export function tileRect(tile: number): Rect {
  const x = tile % S;
  const z = (tile - x) / S;
  return [x, z, x, z];
}

/** The rect round a list of tiles. */
export function tilesRect(tiles: readonly number[]): Rect {
  let x0 = S;
  let z0 = S;
  let x1 = -1;
  let z1 = -1;
  for (const t of tiles) {
    const x = t % S;
    const z = (t - x) / S;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

const byTag = new Map<string, DecorDef[]>();

function tagged(tag: string): DecorDef[] {
  let list = byTag.get(tag);
  if (!list) {
    list = content.decor.filter((d) => d.tags.includes(tag) && !d.festival);
    byTag.set(tag, list);
  }
  return list;
}

/** The pieces with a tag that the town can put down now, and can pay for. */
export function piecesOpen(state: WorldState, tag: string): DecorDef[] {
  const open = !isStandard(state);
  return tagged(tag).filter(
    (d) => (open || !d.locked || state.hearth.unlocked.includes(d.id)) && decorBlocked(state, d) === null,
  );
}

/** The piece a sentence means by a tag, where it is not the one of that name. */
const PLAIN = new Map([
  ['flower', 'flower-bed'],
  ['seat', 'bench'],
]);

/** The plainest piece with a tag that the town has, to have in hand (`Ask.take`). */
export function pieceToTake(state: WorldState, tag: string): AskTool | null {
  const open = piecesOpen(state, tag);
  const def = open.find((d) => d.id === (PLAIN.get(tag) ?? tag)) ?? open[0];
  return def ? { tool: 'decor', variant: def.id } : null;
}

/**
 * How many tiles within `n` steps of the rect would take a piece with this tag that the town has, counted
 * up to `most`. Nothing is asked for on the card that there is no room for.
 */
export function tilesFor(
  state: WorldState,
  tag: string,
  r: Rect,
  n: number,
  most: number,
  /** Only on a tile this accepts (by the water, say). */
  only?: (x: number, z: number) => boolean,
): number {
  const defs = piecesOpen(state, tag);
  if (defs.length === 0) return 0;
  const reader = worldIndex(state).reader;
  let found = 0;
  for (let z = Math.max(0, r[1] - n); z <= Math.min(S - 1, r[3] + n); z++) {
    for (let x = Math.max(0, r[0] - n); x <= Math.min(S - 1, r[2] + n); x++) {
      if (!within(tileGap2(x, z, r), n) || (only && !only(x, z))) continue;
      const mid = TILE_FP / 2;
      if (!defs.some((def) => canPlaceDecor(reader, def, x * TILE_FP + mid, z * TILE_FP + mid, 0).ok))
        continue;
      if (++found >= most) return found;
    }
  }
  return found;
}

/** True when there is a tile for one more of them. */
export function roomFor(
  state: WorldState,
  tag: string,
  r: Rect,
  n: number,
  only?: (x: number, z: number) => boolean,
): boolean {
  return tilesFor(state, tag, r, n, 1, only) > 0;
}
