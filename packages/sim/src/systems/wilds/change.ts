// How the ground changes under a town without the town being any the worse for it. A move says what each
// tile becomes; this writes it, and sees to everything that stood on it or read it: pieces are carried off
// and laid by, folk caught out on it are stood on the nearest dry ground, and the walk grid, the charm, the
// habitats, the places, the steps in the paths and the skaters' spots follow, the way they do when a seat
// digs a pond.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { Decor, LayerName, TickCtx, TileWas, WorldState } from '../../contracts';
import { Flags, tilesRect, Water } from '../../map/layers';
import { circleHitsTile } from '../../rules/geometry';
import { removeById } from '../../state/entities';
import { FLOODPLAIN_MAX_HEIGHT } from '../../state/seasons';
import { worldIndex } from '../../state/worldIndex';
import { markCharmSoon, markChunks } from '../hearth/charm/dirty';
import { SKATING_COMFORT } from '../hearth/charm/sources';
import { bumpPlaceInputs } from '../places/inputs';
import { atTheIce } from '../seasons/place';
import { soilChanged } from '../townbook/achievable';
import { refreshStairs } from '../traffic/streets';
import { worldChanged } from '../../commands/util';
import { decorView } from '../../view';
import { walkable } from '../movement/grid';
import { apart, isRiver } from './land';
import { around as tilesRound } from './turns/round';

const S = MAP_SIZE;

/** What one tile becomes: only what is named changes. */
export interface TileEdit {
  tile: number;
  terrain?: number;
  water?: number;
  height?: number;
  tree?: number;
  road?: number;
  deposit?: number;
  fertility?: number;
  /** A field tile that is nobody's from now on. */
  unsown?: true;
  /** The path here is stepping stones, over water the river keeps. */
  ford?: true;
  /** What stands in the middle of the tile afterward: a decor id, and which way it is turned (0 to 63). */
  piece?: { def: string; rot?: number };
}

const LAYERS = ['terrain', 'water', 'height', 'tree', 'road', 'deposit', 'fertility'] as const;

/** The tile as it lies, for the page to draw it by afterward. */
function was(state: WorldState, i: number): TileWas {
  const m = state.map;
  return [m.terrain[i]!, m.water[i]!, m.height[i]!, m.tree[i]!, m.road[i]!, m.fieldOwner[i] ? 1 : 0];
}

function tileOf(d: Pick<Decor, 'fx' | 'fz'>): number {
  return Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);
}

/** Whether a piece would be standing in water, or on ground that has moved under it, once these are made. */
function mustGo(d: Decor, edits: ReadonlyMap<number, TileEdit>): boolean {
  const def = content.decorById.get(d.def);
  if (!def) return false;
  const own = edits.get(tileOf(d));
  if (own && (own.height !== undefined || own.tree || own.deposit || own.piece) && !def.onWater) return true;
  if (def.onWater) return own?.water === Water.none;
  const x = Math.floor(d.fx / TILE_FP);
  const z = Math.floor(d.fz / TILE_FP);
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const e = edits.get((z + dz) * S + x + dx);
      if (e?.water && circleHitsTile(d.fx, d.fz, def.radius, x + dx, z + dz)) return true;
    }
  return false;
}

/** The pieces a change would move, by id. */
export function piecesOn(state: WorldState, edits: readonly TileEdit[]): Decor[] {
  const byTile = new Map(edits.map((e) => [e.tile, e]));
  return state.decor.filter((d) => mustGo(d, byTile));
}

/** Pieces that are simply gone: snow, when it melts. */
export function liftPieces(state: WorldState, ctx: TickCtx, pieces: readonly Decor[]): void {
  for (const d of pieces) lift(state, ctx, d);
}

function lift(state: WorldState, ctx: TickCtx, d: Decor): void {
  removeById(state.decor, d.id);
  worldIndex(state).decorGrid.remove(d);
  state.festival.pieces = state.festival.pieces.filter((p) => p !== d.id);
  ctx.events.push({ e: 'decor.removed', id: d.id });
}

function layBy(state: WorldState, ctx: TickCtx, d: Decor): void {
  lift(state, ctx, d);
  const list = state.wilds.laidBy;
  let at = 0;
  while (at < list.length && list[at]![0] < d.def) at++;
  if (list[at]?.[0] === d.def) list[at]![1] += 1;
  else list.splice(at, 0, [d.def, 1]);
}

/**
 * Stands a piece in the middle of a tile. It is the valley's own doing: it is written down as the first
 * founder's only because a piece always is somebody's.
 */
function setDown(state: WorldState, ctx: TickCtx, tile: number, def: string, rot: number): void {
  if (!content.decorById.has(def)) return;
  const mid = (v: number): number => v * TILE_FP + (TILE_FP >> 1);
  const d: Decor = {
    id: state.nextId++,
    def,
    fx: mid(tile % S),
    fz: mid(Math.floor(tile / S)),
    rot,
    builtBy: state.seats[0]?.seat ?? 0,
  };
  state.decor.push(d);
  worldIndex(state).decorGrid.add(d);
  ctx.events.push({ e: 'decor.added', d: decorView(d) });
}

/** The nearest tile somebody can stand on, looking outward ring by ring. */
function dryGround(state: WorldState, from: number): number {
  const x = from % S;
  const z = (from - x) / S;
  for (let r = 1; r < 24; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
        if (walkable(state, nz * S + nx)) return nz * S + nx;
      }
  return from;
}

/** What the river's water was on a tile before it ever moved, noted the first time it does. */
function noteBed(state: WorldState, tile: number, water: number): void {
  const bed = state.wilds.bed;
  let at = 0;
  while (at < bed.length && bed[at]![0] < tile) at++;
  if (bed[at]?.[0] !== tile) bed.splice(at, 0, [tile, water]);
}

/**
 * Makes the change, and answers what each of `tiles` was before it. The caller has seen to it that none of
 * this is anybody's (./safety.ts).
 */
export function changeGround(
  state: WorldState,
  ctx: TickCtx,
  tiles: readonly number[],
  edits: readonly TileEdit[],
): TileWas[] {
  const m = state.map;
  const before = tiles.map((t) => was(state, t));
  const pieces = piecesOn(state, edits);
  for (const d of pieces) layBy(state, ctx, d);
  const moved = new Set<LayerName>();
  const set = (layer: LayerName, i: number, v: number): void => {
    if (m[layer][i] === v) return;
    m[layer][i] = v;
    moved.add(layer);
  };
  for (const e of edits) {
    const i = e.tile;
    if (e.water !== undefined && isRiver(e.water) !== isRiver(m.water[i]!)) noteBed(state, i, m.water[i]!);
    for (const layer of LAYERS) if (e[layer] !== undefined) set(layer, i, e[layer]);
    if (e.unsown) {
      set('fieldOwner', i, 0);
      set('crop', i, 0);
      set('zone', i, 0);
    }
    if (e.water) {
      set('zone', i, 0);
      set('district', i, 0);
      set('crop', i, 0);
    }
    if (e.water || e.height !== undefined || e.road === 0) {
      set('wear', i, 0);
      set('traffic', i, 0);
    }
    let flags = m.flags[i]!;
    if (e.road === 0) flags &= ~(Flags.stairs | Flags.evening | Flags.ford);
    if (e.ford) flags |= Flags.ford;
    // The high-water line stays where it was: nobody's doorstep is ever on the plain who was not before.
    if (e.water) flags &= ~Flags.floodplain;
    else if (e.water === Water.none && m.height[i]! <= FLOODPLAIN_MAX_HEIGHT) flags |= Flags.floodplain;
    set('flags', i, flags);
  }
  for (const e of edits) if (e.piece) setDown(state, ctx, e.tile, e.piece.def, e.piece.rot ?? 0);
  const all = edits.map((e): [number, number] => [e.tile % S, Math.floor(e.tile / S)]);
  const rect = tilesRect(all);
  if (!rect) return before;
  if (moved.has('fertility')) soilChanged(state);
  for (const layer of moved) ctx.dirty.mark(layer, rect);
  ctx.events.push({ e: 'tiles.changed', rect, layers: [...moved] });
  const around: [number, number, number, number] = [rect[0] - 1, rect[1] - 1, rect[2] + 1, rect[3] + 1];
  worldChanged(state, around);
  refreshStairs(state, ctx, around);
  bumpPlaceInputs(state);
  markCharmSoon(state);
  for (const r of state.residents) {
    if (r.inside || walkable(state, r.tile)) continue;
    r.tile = dryGround(state, r.tile);
    r.move = null;
  }
  keepSkaters(state, tiles);
  return before;
}

/** How far along the new bank a skaters' spot is looked for, when the old one has gone. */
const NEW_SPOT = 10;

/**
 * The skaters' spots were fixed at the freeze, and each is a place like any other. One that these tiles put
 * under the ice, or left high and dry, is found again at the nearest bit of the new bank; every other one
 * on the river stays where somebody first fell over.
 */
function keepSkaters(state: WorldState, tiles: readonly number[]): void {
  const river = state.weather.river;
  const { spots } = river;
  if (!river.frozen || !spots) return;
  const gone = spots.filter((t) => !atTheIce(state, t) && tiles.some((c) => apart(c, t) <= 1));
  if (gone.length === 0) return;
  const kept = spots.filter((t) => !gone.includes(t));
  for (const t of gone) {
    let next = -1;
    for (const i of tilesRound([t], NEW_SPOT))
      if (atTheIce(state, i) && !kept.includes(i) && (next < 0 || steps(i, t) < steps(next, t))) next = i;
    if (next >= 0) kept.push(next);
  }
  river.spots = kept.sort((a, b) => a - b);
  // Their little comfort goes and comes with them.
  const r = SKATING_COMFORT.radius;
  for (const t of [...gone, ...kept.filter((i) => !spots.includes(i))]) {
    const x = t % S;
    const z = (t - x) / S;
    markChunks(state, [x - r, z - r, x + r, z + r]);
  }
}

function steps(a: number, b: number): number {
  return Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));
}
