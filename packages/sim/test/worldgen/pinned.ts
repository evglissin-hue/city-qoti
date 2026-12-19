// P12H: a valley with no lean generates exactly as before the lean existed. The hashes in
// `nolean.snapshot.json` were taken with worldgen as it stood before P12H touched it.
import type { MapLayers, WorldMeta } from '../../src/contracts';
import { LAYER_NAMES } from '../../src/map/layers';
import { generateValley } from '../../src/map/worldgen';
import { defaultSettings } from '../../src/state/create';
import { fnv64Hex } from '../../src/state/hash';

export const PINNED_SEEDS = [
  'alpha',
  'beta',
  'gamma',
  'delta',
  'orchard',
  'millpond',
  'hazel',
  'prop-3',
  'prop-17',
  'qoti',
  'riverbend',
  'w7k2',
];

export interface PinnedValley {
  layers: Record<string, string>;
  meta: WorldMeta;
  rng: number[];
}

export function layerHashes(map: MapLayers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of LAYER_NAMES) {
    const layer = map[n];
    out[n] = fnv64Hex(new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength));
  }
  return out;
}

export function pin(seed: string): PinnedValley {
  const v = generateValley(seed, defaultSettings());
  return { layers: layerHashes(v.map), meta: v.meta, rng: [...v.worldgenRng] };
}
