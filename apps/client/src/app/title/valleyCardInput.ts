// P12H: a New Valley card's painted map is the endpaper map's drawing (worker/endpaperDraw.ts) of the
// generated valley as founded, before a single building: the land, the water, the woods and the
// valley road, and the lean's landmark as a small roof. Pure, so it is tested without a worker.
import type { GeneratedValley } from '@qoti/sim';
import type { EndpaperInput } from '../../render/endpaper';

/** The endpaper input for a freshly generated valley. */
export function cardInput(valley: GeneratedValley): EndpaperInput {
  const { map } = valley;
  const n = map.height.length;
  const tiles = Math.round(Math.sqrt(n));
  const mark = valley.landmark;
  return {
    tiles,
    heights: map.height,
    water: map.water,
    woods: map.tree,
    fields: new Uint8Array(n),
    roads: map.road,
    terrain: map.terrain,
    roofs: mark ? [{ x: mark.x - 1, z: mark.z - 1, w: 2, d: 2, rot: 0 }] : [],
    plans: [],
    labels: [],
    inks: {},
  };
}
