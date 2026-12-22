// Shared pieces for the pattern detectors: the detector contract, parameter lookup, decor tag
// queries, lantern coverage and flood fills over tile sets. Scratch buffers are module-level.
import { content, type PatternDef } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../../constants';
import type { Decor, EntityId, Rect, WorldState } from '../../../contracts';
import { decorInRect } from '../../../conditions/geo';
import { Road, Water } from '../../../map/layers';

const S = MAP_SIZE;
const N = S * S;

/** One valid instance a detector found. Members and tiles need not be sorted. */
export interface SiteCandidate {
  anchor: number;
  members: EntityId[];
  tiles: number[];
}

export type Detector = (state: WorldState, def: PatternDef) => SiteCandidate[];

export function param(def: PatternDef, name: string, fallback: number): number {
  for (const [k, v] of def.params) if (k === name) return v;
  return fallback;
}

export function hasTag(defId: string, tag: string): boolean {
  return content.decorById.get(defId)?.tags.includes(tag) ?? false;
}

export function buildingHasTag(defId: string, tag: string): boolean {
  return content.buildingById.get(defId)?.tags?.includes(tag) ?? false;
}

/** Decor with a tag in an inclusive tile rect, sorted by id. */
export function taggedIn(state: WorldState, rect: Rect, tag: string): Decor[] {
  const out = decorInRect(state, rect).filter((d) => hasTag(d.def, tag));
  out.sort((a, b) => a.id - b.id);
  return out;
}

/** Decor with a tag anywhere, in id order. */
export function tagged(state: WorldState, tag: string): Decor[] {
  return state.decor.filter((d) => hasTag(d.def, tag));
}

export function tileOf(d: Pick<Decor, 'fx' | 'fz'>): number {
  return Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);
}

/** Squared distance between two fixed-point points, in tiles squared. */
export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = (ax - bx) / TILE_FP;
  const dz = (az - bz) / TILE_FP;
  return dx * dx + dz * dz;
}

// --- Tile sets --------------------------------------------------------------------------------

const mask = new Uint8Array(N);
const seen = new Uint32Array(N);
const dist = new Int32Array(N);
let gen = 0;

function nextGen(): number {
  gen = (gen + 1) >>> 0;
  if (gen === 0) {
    seen.fill(0);
    gen = 1;
  }
  return gen;
}

const STEPS = [1, -1, S, -S] as const;

function neighbor(i: number, k: number): number {
  const x = i % S;
  if (k === 0 && x === S - 1) return -1;
  if (k === 1 && x === 0) return -1;
  const j = i + STEPS[k]!;
  return j < 0 || j >= N ? -1 : j;
}

/** 4-connected components of a tile set, each sorted, in order of their smallest tile. */
export function components(tiles: readonly number[]): number[][] {
  for (const t of tiles) mask[t] = 1;
  const g = nextGen();
  const sorted = [...tiles].sort((a, b) => a - b);
  const out: number[][] = [];
  for (const start of sorted) {
    if (seen[start] === g) continue;
    const comp: number[] = [start];
    seen[start] = g;
    for (let h = 0; h < comp.length; h++) {
      const i = comp[h]!;
      for (let k = 0; k < 4; k++) {
        const j = neighbor(i, k);
        if (j >= 0 && mask[j] && seen[j] !== g) {
          seen[j] = g;
          comp.push(j);
        }
      }
    }
    comp.sort((a, b) => a - b);
    out.push(comp);
  }
  for (const t of tiles) mask[t] = 0;
  return out;
}

/** Tiles in the longest shortest walk through a component (double BFS), so 1 for a single tile. */
export function spanLength(comp: readonly number[]): number {
  if (comp.length <= 2) return comp.length;
  for (const t of comp) mask[t] = 1;
  const far = (start: number): [number, number] => {
    const g = nextGen();
    const queue = [start];
    seen[start] = g;
    dist[start] = 0;
    let best = start;
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h]!;
      if (dist[i]! > dist[best]! || (dist[i] === dist[best] && i < best)) best = i;
      for (let k = 0; k < 4; k++) {
        const j = neighbor(i, k);
        if (j >= 0 && mask[j] && seen[j] !== g) {
          seen[j] = g;
          dist[j] = dist[i]! + 1;
          queue.push(j);
        }
      }
    }
    return [best, dist[best]!];
  };
  const [u] = far(comp[0]!);
  const [, d] = far(u);
  for (const t of comp) mask[t] = 0;
  return d + 1;
}

/** Decor ids with a tag standing on a component tile or one of its eight neighbors, sorted. */
export function taggedAlong(state: WorldState, comp: readonly number[], tag: string): EntityId[] {
  let x0 = S;
  let z0 = S;
  let x1 = -1;
  let z1 = -1;
  for (const t of comp) {
    const x = t % S;
    const z = (t - x) / S;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  for (const t of comp) mask[t] = 1;
  const ids: EntityId[] = [];
  for (const d of taggedIn(state, [x0 - 1, z0 - 1, x1 + 1, z1 + 1], tag)) {
    const t = tileOf(d);
    const x = t % S;
    const z = (t - x) / S;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) {
      for (let dx = -1; dx <= 1 && !near; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nz >= 0 && nx < S && nz < S && mask[nz * S + nx]) near = true;
      }
    }
    if (near) ids.push(d.id);
  }
  for (const t of comp) mask[t] = 0;
  return ids;
}

// --- Per-pass scan ---------------------------------------------------------------------------
// Detectors look for the same few kinds of tile over the whole map, so one walk gathers them all.
// Inside a patterns pass the lists are shared; outside one (tests calling a detector directly) they
// are made fresh. A detector that walked the map by itself would cost the pass more than all the
// rest of its looking.

interface MapScan {
  /** Path and lane tiles. */
  roads: number[];
  /** Road tiles of every kind. */
  anyRoads: number[];
  /** Road tiles over water: the decks of bridges. */
  decks: number[];
  ponds: number[];
  trees: number[];
}

let pass: { scan: MapScan | null } | null = null;

export function beginPass(): void {
  pass = { scan: null };
}

export function endPass(): void {
  pass = null;
}

function scanMap(state: WorldState): MapScan {
  if (pass?.scan) return pass.scan;
  const { road, tree, water } = state.map;
  const { pond } = Water;
  const { lane } = Road;
  const scan: MapScan = { roads: [], anyRoads: [], decks: [], ponds: [], trees: [] };
  for (let i = 0; i < N; i++) {
    const r = road[i]!;
    const w = water[i]!;
    if (r) {
      scan.anyRoads.push(i);
      if (r <= lane) scan.roads.push(i);
      if (w) scan.decks.push(i);
    }
    if (w === pond) scan.ponds.push(i);
    if (tree[i]) scan.trees.push(i);
  }
  if (pass) pass.scan = scan;
  return scan;
}

/** Path and lane tiles anywhere on the map, ascending. */
export function roadTiles(state: WorldState): readonly number[] {
  return scanMap(state).roads;
}

/** Tiles of a road of any kind, ascending. */
export function anyRoadTiles(state: WorldState): readonly number[] {
  return scanMap(state).anyRoads;
}

/** Road tiles over water, ascending. */
export function deckTiles(state: WorldState): readonly number[] {
  return scanMap(state).decks;
}

/** Pond tiles, ascending. */
export function pondTiles(state: WorldState): readonly number[] {
  return scanMap(state).ponds;
}

/** Tiles with a tree of any age, ascending. */
export function treeTiles(state: WorldState): readonly number[] {
  return scanMap(state).trees;
}
