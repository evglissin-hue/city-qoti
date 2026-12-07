// Samples the Mirror around the camera focus into an AmbienceScene (C5G): a coarse grid of tiles
// for water, woods and grass, and the working buildings nearby. About 300 tile reads and one pass
// over the buildings, every half second.
import { content } from '@qoti/content';
import { MAP_SIZE, MAX_HEIGHT, Terrain, Water, type BuildingView, type PatternView } from '@qoti/sim';
import type { LoopPlace } from './tracks';
import { WORK_SOUNDS, emptyPlaces, emptyPresence, type AmbienceScene, type Presence } from './ambience';
import { streetHearing } from './street';

/**
 * Tiles around the focus that are heard, from the zoom. P7A: the floor follows the street curve,
 * 12 tiles from 20 out narrowing to 5 at the street (4.5).
 */
export function hearingRadius(zoom: number): number {
  return Math.max(streetHearing(zoom), Math.min(48, zoom * 0.5));
}

/**
 * P7A: the beds' sampling radius (water, woods and grass), as before the street curve: the valley's
 * beds stay where they are at the street and settle back a few dB instead (ambience.ts).
 */
export function bedRadius(zoom: number): number {
  return Math.max(12, Math.min(48, zoom * 0.5));
}

/** P7A: the buildings heard (work, hearths, the musicians' places): the hearing and a fading edge. */
export function buildingRadius(zoom: number): number {
  return hearingRadius(zoom) + 3;
}

/**
 * P7A: the songbirds the critters layer draws (count and center, world tiles), published every frame
 * it draws them, so the birds bed rises where they are seen. Zero: none drawn.
 */
export const songbirds = { n: 0, x: 0, z: 0 };

export function setSongbirds(n: number, x: number, z: number): void {
  songbirds.n = n;
  songbirds.x = x;
  songbirds.z = z;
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
  const radius = bedRadius(zoom);
  const near = buildingRadius(zoom);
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
  // P7A: the visible songbirds count as a patch of wood where they are (up to 15% of the samples).
  if (songbirds.n > 0 && samples > 0) {
    const dx = songbirds.x - fx;
    const dz = songbirds.z - fz;
    if (Math.abs(dx) <= radius && Math.abs(dz) <= radius)
      addTo(forest, dx, dz, Math.min(1, songbirds.n / 8) * samples * 0.15);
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
    if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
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
        if (Math.abs(dx) <= near && Math.abs(dz) <= near) addTo(places.green, dx, dz, 1);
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
