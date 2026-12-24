// How the valley lies on the night one of the three looks it over: where the town stands and what it is
// using, so that no move ever touches it; how near each tile is to somebody's door; and the river as a run
// of rows across its flow. Read from the map and the town as they are, for one choosing, and then let go.
import { content, WILDS } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../constants';
import type { WorldState } from '../../contracts';
import { Road, Terrain, Water } from '../../map/layers';
import { entranceTiles, footprintSize } from '../../rules/footprint';
import { placeIndex } from '../places/index';

const S = MAP_SIZE;

/** Tiles round a building nobody else may touch: its walls, its door and the step in front of it. */
const ROUND_BUILDING = 2;
/** The same for one that works the river: its bank, and the water its nets and wheel are in. */
const ROUND_WATERSIDE = 4;
/** Tiles left alone at the map's rim. */
const RIM = 9;
/** How far `home` counts. */
export const FAR = 60;

export interface Land {
  state: WorldState;
  /** Ground the town stands on or uses (1), which no move may touch. */
  kept: Uint8Array;
  /** The ground round every front step (1): even a field gives a door room. */
  doors: Uint8Array;
  /** Tiles to the nearest building (the larger of the two axes), `FAR` past that. */
  home: Uint8Array;
  river: RiverRows | null;
}

/**
 * The river a row at a time: a row is one step along the flow, and `lo` and `hi` its first and last water
 * across it (-1 where the river does not run). `split` marks a row with an island in it.
 */
export interface RiverRows {
  /** The flow runs along z, so a row is a z and `across` an x; else the other way round. */
  ns: boolean;
  lo: Int16Array;
  hi: Int16Array;
  split: Uint8Array;
}

/** The tile at `a` along the flow and `c` across it. */
export function tileAt(rows: Pick<RiverRows, 'ns'>, a: number, c: number): number {
  return rows.ns ? a * S + c : c * S + a;
}

export function isRiver(w: number): boolean {
  return w === Water.river || w === Water.riverDeep;
}

/** The river's rows, or null in a valley without one. */
export function riverRows(state: WorldState): RiverRows | null {
  const water = state.map.water;
  const rows: RiverRows = {
    ns: state.meta.flow === 'ns',
    lo: new Int16Array(S).fill(-1),
    hi: new Int16Array(S).fill(-1),
    split: new Uint8Array(S),
  };
  let any = false;
  for (let a = 0; a < S; a++) {
    let last = -1;
    for (let c = 0; c < S; c++) {
      if (!isRiver(water[tileAt(rows, a, c)]!)) continue;
      any = true;
      if (rows.lo[a]! < 0) rows.lo[a] = c;
      else if (last !== c - 1) rows.split[a] = 1;
      rows.hi[a] = c;
      last = c;
    }
  }
  return any ? rows : null;
}

function mark(kept: Uint8Array, x0: number, z0: number, x1: number, z1: number): void {
  for (let z = Math.max(0, z0); z <= Math.min(S - 1, z1); z++)
    for (let x = Math.max(0, x0); x <= Math.min(S - 1, x1); x++) kept[z * S + x] = 1;
}

function round(kept: Uint8Array, tile: number, by: number): void {
  const x = tile % S;
  const z = (tile - x) / S;
  mark(kept, x - by, z - by, x + by, z + by);
}

/** Everything the town stands on, sits at, sows, means to build on or has put a line round; and its doors. */
function keep(state: WorldState): Pick<Land, 'kept' | 'doors'> {
  const m = state.map;
  const kept = new Uint8Array(S * S);
  const doors = new Uint8Array(S * S);
  mark(kept, 0, 0, S - 1, RIM - 1);
  mark(kept, 0, S - RIM, S - 1, S - 1);
  mark(kept, 0, 0, RIM - 1, S - 1);
  mark(kept, S - RIM, 0, S - 1, S - 1);
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const [w, d] = footprintSize(def, b.rot);
    const by = def.placement?.some((p) => p.kind === 'waterEdge') ? ROUND_WATERSIDE : ROUND_BUILDING;
    mark(kept, b.x - by, b.z - by, b.x + w - 1 + by, b.z + d - 1 + by);
    const { front } = entranceTiles(def, b.x, b.z, b.rot);
    round(kept, front[1] * S + front[0], ROUND_BUILDING);
    round(doors, front[1] * S + front[0], ROUND_BUILDING);
  }
  for (let i = 0; i < S * S; i++) {
    const road = m.road[i]!;
    // A bridge, with the ends it stands on; a lane or a street, with its verge.
    if (road && m.water[i]) round(kept, i, 3);
    else if (road >= Road.lane) round(kept, i, 1);
    if (m.lot[i] || m.zone[i]) kept[i] = 1;
  }
  // Where folk sit or gather round, whatever happened there: a seat is a place, and a place is somebody's.
  for (const p of placeIndex(state).places) for (const t of p.tiles) round(kept, t, 1);
  for (const site of state.hearth.sites) for (const t of site.tiles) kept[t] = 1;
  for (const mark1 of state.marks) round(kept, mark1.tile, 2);
  const site = state.festival.plan?.site;
  if (site && 'rect' in site)
    mark(kept, site.rect[0] - 1, site.rect[1] - 1, site.rect[2] + 1, site.rect[3] + 1);
  // What stands with a memory of its own, and anything the valley gave before.
  for (const d of state.decor) {
    const def = content.decorById.get(d.def);
    if (!def || !(def.seats || def.standing || def.tags.includes('lean-landmark'))) continue;
    round(kept, Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP), 1);
  }
  return { kept, doors };
}

/** Tiles to the nearest footprint, by the larger of the two axes (two sweeps over the map). */
export function homeDistance(state: WorldState): Uint8Array {
  const occupant = state.map.occupant;
  const d = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) d[i] = occupant[i] ? 0 : FAR;
  const least = (i: number, j: number): void => {
    if (d[j]! + 1 < d[i]!) d[i] = d[j]! + 1;
  };
  for (let z = 0; z < S; z++)
    for (let x = 0; x < S; x++) {
      const i = z * S + x;
      if (x > 0) least(i, i - 1);
      if (z > 0) least(i, i - S);
      if (x > 0 && z > 0) least(i, i - S - 1);
      if (x < S - 1 && z > 0) least(i, i - S + 1);
    }
  for (let z = S - 1; z >= 0; z--)
    for (let x = S - 1; x >= 0; x--) {
      const i = z * S + x;
      if (x < S - 1) least(i, i + 1);
      if (z < S - 1) least(i, i + S);
      if (x < S - 1 && z < S - 1) least(i, i + S + 1);
      if (x > 0 && z < S - 1) least(i, i + S - 1);
    }
  return d;
}

export function readLand(state: WorldState): Land {
  return { state, ...keep(state), home: homeDistance(state), river: riverRows(state) };
}

/** Bare, dry, unused ground: nobody's, with nothing on it but grass, sand or trees. */
export function isFree(land: Land, i: number): boolean {
  const m = land.state.map;
  return (
    i >= 0 &&
    i < S * S &&
    !land.kept[i] &&
    !m.occupant[i] &&
    !m.road[i] &&
    !m.water[i] &&
    !m.fieldOwner[i] &&
    m.terrain[i] !== Terrain.mountain &&
    m.terrain[i] !== Terrain.water
  );
}

/** How good a spot is for being seen: best a short walk out of town, nothing past `WILDS.near`. */
export function nearness(land: Land, i: number): number {
  const d = land.home[i]!;
  if (d > WILDS.near) return 0;
  return d < 6 ? 20 + d * 2 : 34 - Math.floor((d - 6) / 2);
}

/** Tiles between two tiles, the larger of the two axes. */
export function apart(a: number, b: number): number {
  return Math.max(Math.abs((a % S) - (b % S)), Math.abs(Math.floor(a / S) - Math.floor(b / S)));
}

/** The four tiles beside one, those on the map. */
export function beside(i: number): number[] {
  const x = i % S;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < S - 1) out.push(i + 1);
  if (i >= S) out.push(i - S);
  if (i < S * (S - 1)) out.push(i + S);
  return out;
}
