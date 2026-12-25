import { MAP_SIZE } from '../constants';
import { content } from '@qoti/content';
import type { LayerName, MapLayers, Rect, TreeSpecies, Uint16LayerName } from '../contracts';

/** Fixed iteration order for layers (hashing, serialization, patches). */
export const LAYER_NAMES: readonly LayerName[] = [
  'height',
  'terrain',
  'water',
  'fertility',
  'deposit',
  'road',
  'tree',
  'occupant',
  'zone',
  'parcel',
  'flags',
  'charm',
  'charmNature',
  'charmComfort',
  'charmLight',
  'charmView',
  'charmNoise',
  'fieldOwner',
  'crop',
  'lot',
  'traffic',
  'wear',
  // Save version 14: appended, so every older layer keeps its place in the hash.
  'district',
];

/**
 * The 16-bit layers, hashed and saved after LAYER_NAMES in this order (append-only). Never
 * in layer patches or ViewSnapshot.layers: the client gets them as a FootfallView.
 */
export const UINT16_LAYERS: readonly Uint16LayerName[] = ['footfallDay', 'footfallEve'];

/** Layers stored as Int32Array; all others are Uint8Array. */
export const INT32_LAYERS: ReadonlySet<LayerName> = new Set<LayerName>(['occupant', 'fieldOwner', 'lot']);

export const Terrain = {
  grass: 0,
  meadow: 1,
  forestFloor: 2,
  sand: 3,
  rock: 4,
  mountain: 5,
  water: 6,
  field: 7,
} as const;

export const Water = { none: 0, river: 1, riverDeep: 2, pond: 3, canal: 4 } as const;

export const Deposit = { none: 0, stone: 1, clay: 2, sand: 3, coal: 4 } as const;

export const Road = { none: 0, path: 1, lane: 2, street: 3, avenue: 4 } as const;

/**
 * `stairs` on a path tile that climbs one level. `evening` on a road tile
 * marked an evening street (road.setEvening; 19-evenings.md, Evening streets). It lives here, beside
 * `stairs`, not in the road layer's spare bits: the road layer's value is compared and indexed as a
 * road kind in over a hundred places. road.remove clears it with the road. `ford` on a path tile over water
 * that is stepping stones the river left, and no bridge anybody built (systems/wilds/turns/stones.ts).
 */
export const Flags = {
  floodplain: 1,
  valleyGate: 2,
  startArea: 4,
  stairs: 8,
  evening: 16,
  ford: 32,
} as const;

/**
 * Tree layer value: species * 8 + stage, stage 0 sapling to 3 mature. The species numbers are
 * the tree table's (content `trees`: 1 oak, 2 birch, 3 pine, 4 willow, 5 maple, 6 poplar, 7 rowan);
 * this map is read from it, so a new species needs no edit here.
 */
export const TREE_SPECIES: Readonly<Record<TreeSpecies, number>> = (() => {
  const out = {} as Record<TreeSpecies, number>;
  for (const t of content.trees) out[t.id as TreeSpecies] = t.species;
  return out;
})();
export const TREE_MATURE = 3;

export function treeValue(species: number, stage: number): number {
  return species * 8 + stage;
}

export function treeSpecies(value: number): number {
  return value >> 3;
}

export function treeStage(value: number): number {
  return value & 7;
}

export function createLayers(size = MAP_SIZE): MapLayers {
  const n = size * size;
  return {
    height: new Uint8Array(n),
    terrain: new Uint8Array(n),
    water: new Uint8Array(n),
    fertility: new Uint8Array(n),
    deposit: new Uint8Array(n),
    road: new Uint8Array(n),
    tree: new Uint8Array(n),
    occupant: new Int32Array(n),
    zone: new Uint8Array(n),
    parcel: new Uint8Array(n),
    flags: new Uint8Array(n),
    charm: new Uint8Array(n),
    charmNature: new Uint8Array(n),
    charmComfort: new Uint8Array(n),
    charmLight: new Uint8Array(n),
    charmView: new Uint8Array(n),
    charmNoise: new Uint8Array(n),
    fieldOwner: new Int32Array(n),
    crop: new Uint8Array(n),
    lot: new Int32Array(n),
    traffic: new Uint8Array(n),
    wear: new Uint8Array(n),
    district: new Uint8Array(n),
    footfallDay: new Uint16Array(n),
    footfallEve: new Uint16Array(n),
  };
}

export function inBounds(x: number, z: number, size = MAP_SIZE): boolean {
  return x >= 0 && z >= 0 && x < size && z < size;
}

export function clampRect(rect: Rect, size = MAP_SIZE): Rect {
  return [
    Math.max(0, rect[0]),
    Math.max(0, rect[1]),
    Math.min(size - 1, rect[2]),
    Math.min(size - 1, rect[3]),
  ];
}

/** Bounding rect of a tile list, or null when empty. */
export function tilesRect(tiles: readonly (readonly [number, number])[]): Rect | null {
  if (tiles.length === 0) return null;
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [x, z] of tiles) {
    if (x < x0) x0 = x;
    if (z < z0) z0 = z;
    if (x > x1) x1 = x;
    if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

/** Row-major copy of a rect of a layer (the data of a LayerPatch). */
export function copyRect(
  layer: Uint8Array | Int32Array,
  rect: Rect,
  size = MAP_SIZE,
): Uint8Array | Int32Array {
  const [x0, z0, x1, z1] = rect;
  const w = x1 - x0 + 1;
  const out =
    layer instanceof Int32Array ? new Int32Array(w * (z1 - z0 + 1)) : new Uint8Array(w * (z1 - z0 + 1));
  for (let z = z0; z <= z1; z++) {
    const start = z * size + x0;
    out.set(layer.subarray(start, start + w), (z - z0) * w);
  }
  return out;
}

/** Writes a row-major rect copy back into a layer (applies a LayerPatch). */
export function pasteRect(
  layer: Uint8Array | Int32Array,
  rect: Rect,
  data: Uint8Array | Int32Array,
  size = MAP_SIZE,
): void {
  const [x0, z0, x1, z1] = rect;
  const w = x1 - x0 + 1;
  for (let z = z0; z <= z1; z++) {
    layer.set(data.subarray((z - z0) * w, (z - z0 + 1) * w), z * size + x0);
  }
}
