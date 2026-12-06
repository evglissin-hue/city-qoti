// Samples the Mirror around the camera focus into an AmbienceScene (C5G): a coarse grid of tiles
// for water, woods and grass, and the working buildings nearby. About 300 tile reads and one pass
// over the buildings, every half second.
import { content } from '@qoti/content';
import { MAP_SIZE, MAX_HEIGHT, Terrain, Water, type BuildingView, type PatternView } from '@qoti/sim';
import type { LoopPlace } from './tracks';
import { WORK_SOUNDS, emptyPlaces, emptyPresence, type AmbienceScene, type Presence } from './ambience';

/** Tiles around the focus that are heard, from the zoom. */
export function hearingRadius(zoom: number): number {
  return Math.max(12, Math.min(48, zoom * 0.5));
}

export interface SceneLayers {
  terrain: ArrayLike<number>;
  water: ArrayLike<number>;
  tree: ArrayLike<number>;
  height: ArrayLike<number>;
  occupant: ArrayLike<number>;
}

function addTo(p: Presence, dx: number, dz: number, w: number): void {
  p.amount += w;
  p.dx += dx * w;
  p.dz += dz * w;
}

function finish(p: Presence, total: number): void {
  if (p.amount > 0) {
    p.dx /= p.amount;
    p.dz /= p.amount;
  }
  if (total > 0) p.amount /= total;
}

/** The town musicians' places by building (M1, Direction 10). A windmill counts only when it is working. */
export const MUSIC_PLACES: ReadonlyMap<string, LoopPlace> = new Map([
  ['farmstead', 'fields'],
  ['market-square', 'market'],
  ['market-stall', 'market'],
  ['tavern', 'tavern'],
  ['trading-post', 'market'],
  ['well', 'green'],
  ['windmill', 'windmill'],
]);

export function sampleScene(
  layers: SceneLayers,
  buildings: Iterable<BuildingView>,
  fx: number,
  fz: number,
  zoom: number,
  size = MAP_SIZE,
  patterns: Iterable<PatternView> = [],
): AmbienceScene {
  const radius = hearingRadius(zoom);
  const step = Math.max(1, Math.floor(radius / 8));
  const water = emptyPresence();
  const forest = emptyPresence();
  const grass = emptyPresence();
  let heightSum = 0;
  let samples = 0;
  for (let dz = -radius; dz <= radius; dz += step) {
    for (let dx = -radius; dx <= radius; dx += step) {
      const x = Math.floor(fx + dx);
      const z = Math.floor(fz + dz);
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const i = z * size + x;
      samples++;
      heightSum += layers.height[i]!;
      if (layers.water[i]! !== Water.none) addTo(water, dx, dz, 1);
      else if (layers.tree[i]! > 0 || layers.terrain[i] === Terrain.forestFloor) addTo(forest, dx, dz, 1);
      else if (
        (layers.terrain[i] === Terrain.grass || layers.terrain[i] === Terrain.meadow) &&
        layers.occupant[i] === 0
      )
        addTo(grass, dx, dz, 1);
    }
  }
  finish(water, samples);
  finish(forest, samples);
  finish(grass, samples);

  const hammer = emptyPresence();
  const anvil = emptyPresence();
  const saw = emptyPresence();
  const market = emptyPresence();
  const homes = emptyPresence();
  const by = { hammer, anvil, saw, market };
  const places = emptyPlaces();
  for (const b of buildings) {
    const dx = b.x - fx;
    const dz = b.z - fz;
    if (Math.abs(dx) > radius || Math.abs(dz) > radius) continue;
    const present = b.rt?.present ?? 0;
    if (b.stage === 'construction') {
      if (present > 0) addTo(hammer, dx, dz, 1);
      continue;
    }
    if (content.buildingById.get(b.def)?.tags?.includes('home')) {
      addTo(homes, dx, dz, 1);
      addTo(places.cottage, dx, dz, 1);
    }
    const place = MUSIC_PLACES.get(b.def);
    if (place && (place !== 'windmill' || present > 0)) addTo(places[place], dx, dz, 1);
    const sound = WORK_SOUNDS.get(b.def);
    if (!sound) continue;
    // Stalls and taverns murmur when open even with nobody counted inside; workshops only at work.
    if (sound === 'market') addTo(market, dx, dz, b.def === 'tavern' || b.def === 'trading-post' ? 2 : 1);
    else if (present > 0) addTo(by[sound], dx, dz, 1);
  }
  // The village green is a pattern, found at its site (the lawn's anchor tile).
  for (const p of patterns)
    if (p.id === 'village-green')
      for (const site of p.sites) {
        const dx = site.x - fx;
        const dz = site.z - fz;
        if (Math.abs(dx) <= radius && Math.abs(dz) <= radius) addTo(places.green, dx, dz, 1);
      }
  for (const p of [hammer, anvil, saw, market, homes, ...Object.values(places)]) finish(p, 1);
  return {
    water,
    forest,
    grass,
    height: samples ? heightSum / samples / MAX_HEIGHT : 0,
    hammer,
    anvil,
    saw,
    market,
    homes,
    places,
    radius,
  };
}
