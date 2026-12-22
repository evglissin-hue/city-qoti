import { kitById, SHRUB_BLOOMS } from '@qoti/art';
import { calendar, CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, Terrain, TILE_FP, Water } from '@qoti/sim';
import {
  PerspectiveCamera,
  type BufferGeometry,
  type Material,
  type MeshDepthMaterial,
  type MeshLambertMaterial,
  type MeshStandardMaterial,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { driftHue, flowerDrift } from '../drifts';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import { reedClump, shingleAt } from '../banks';
import { homeDistance, meadowAmount, mownAmount, MOWN, patch } from '../ground';
import {
  addInstance,
  createFoliageMaterial,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { SurfaceTiles, surfaceY, WATER_Y } from '../surface';
import { StepCache, thinStep } from '../thin';
import { createCrownDepthMaterial, createCrownMaterial } from '../treeMaterial';
import type { LayerContext, RenderLayer } from './types';

/**
 * Nature: the small life between things, scattered from the map with a seeded hash (never
 * sim state, the same on both laptops): grass tufts and wildflowers on open ground, bushes and ferns
 * at the forest's edge and under its trees, mushrooms and the odd fallen log in the woods, reeds at
 * the water line, rocks on stony ground. Nothing grows on roads, under buildings or around decor.
 * Small props fade out with the quality preset's detail distance.
 */

interface PropSpec {
  kit: string;
  variants: number;
  /** Camera distance (at Medium) where the prop has shrunk away, and where the low mesh starts. */
  max: number;
  lod?: number;
  shadows: boolean;
}

/** The green bushes, and after them one variant for each shrub that flowers (`SHRUB_BLOOMS`). */
const GREEN_BUSHES = 2;

/** The boulder set on end: rare, or a field of them stops being a wonder. */
const STANDING_STONE = 4;

const PROPS: readonly PropSpec[] = [
  { kit: 'boulder', variants: STANDING_STONE + 1, max: 220, lod: 70, shadows: true },
  { kit: 'bush', variants: GREEN_BUSHES + SHRUB_BLOOMS.length, max: 140, lod: 60, shadows: true },
  { kit: 'fallen-log', variants: 2, max: 90, shadows: true },
  { kit: 'fern', variants: 2, max: 72, shadows: false },
  { kit: 'grass-tuft', variants: 2, max: 72, lod: 40, shadows: false },
  { kit: 'hedgerow', variants: 3, max: 200, lod: 60, shadows: true },
  { kit: 'lily-pads', variants: 3, max: 90, lod: 45, shadows: false },
  { kit: 'marsh-flower', variants: 1, max: 60, shadows: false },
  { kit: 'meadow-tuft', variants: 3, max: 72, lod: 40, shadows: false },
  { kit: 'mushrooms', variants: 2, max: 40, shadows: false },
  { kit: 'pebbles', variants: 3, max: 60, lod: 30, shadows: false },
  { kit: 'reeds', variants: 2, max: 80, shadows: false },
  { kit: 'rock', variants: 2, max: 140, lod: 60, shadows: true },
  { kit: 'rushes', variants: 1, max: 60, shadows: false },
  { kit: 'sedge', variants: 1, max: 60, shadows: false },
  { kit: 'wildflowers', variants: 5, max: 76, shadows: false },
];

/** How thick the noise must be for a thicket of flowering shrubs to stand in open country. */
const THICKET = 0.74;

/** Spots tried on an open tile (the tuft count wanted is spread over them). */
const TUFT_TRIES = 6;

const PROP_BY_KIT = new Map(PROPS.map((p) => [p.kit, p]));

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** How far in from the field's edge a field hedge stands, on average (tiles from the tile's middle). */
const FIELD_HEDGE_IN = 0.36;
/** The chance a field hedge stops short at a corner, and the noise under which it has a gap. */
export const CORNER_GAP = 0.65;
const HEDGE_HOLE = 0.27;

/**
 * Whether a field's hedge has a gap on this tile's side (dx, dz) facing the field: at a run's
 * end (a corner of the field) it mostly stops short, and along the run it comes and goes in soft
 * stretches. A pure function of the map and the tile, as everything in this layer.
 */
export function fieldHedgeGap(
  terrain: ArrayLike<number>,
  x: number,
  z: number,
  dx: number,
  dz: number,
): boolean {
  const field = (tx: number, tz: number): boolean =>
    tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && terrain[tz * MAP_SIZE + tx] === Terrain.field;
  // Along the edge: the neighbors a quarter turn from the field, if they face the field too.
  const on = (s: number): boolean =>
    field(x + dz * s + dx, z + dx * s + dz) && !field(x + dz * s, z + dx * s);
  if ((!on(1) || !on(-1)) && hash2(x * 4 + dx + 2, z * 4 + dz + 2, 168) < CORNER_GAP) return true;
  return patch(x + dx * 0.5, z + dz * 0.5, 3.5, 169) < HEDGE_HOLE;
}

/** Reeds a shade deeper and more olive than the lawn's tufts, so a clump sits in the bank. */
const REED_TINT: [number, number, number] = [0.84, 0.88, 0.76];
/** The chance a bed carries a flag iris, and a bare stretch of bank a sedge tuft. */
export const IRIS_CHANCE = 0.45;
const SEDGE_CHANCE = 0.2;
/** How many pebble spots a tile of shingle bank tries along its waterline. */
const PEBBLE_SPOTS = 3;

/**
 * How far from a bank point (tiles, towards the water at (dx, dz)) the ground meets the water
 * surface, or null when it does not within a tile (a cliff, a quay).
 */
export function waterline(
  tiles: SurfaceTiles,
  px: number,
  pz: number,
  dx: number,
  dz: number,
): number | null {
  let prev = surfaceY(tiles, px, pz);
  if (prev <= WATER_Y) return null;
  for (let step = 1; step <= 10; step++) {
    const t = step / 10;
    const y = surfaceY(tiles, px + dx * t, pz + dz * t);
    if (y <= WATER_Y) return t - 0.1 * ((WATER_Y - y) / Math.max(1e-4, prev - y));
    prev = y;
  }
  return null;
}

/** The deciduous props, whose near geometry thins with the season (their kits read `params.thin`; P8F the bank's plants dry and the iris flowers by it). */
const DECIDUOUS_PROPS = new Set(['bush', 'hedgerow', 'marsh-flower', 'reeds', 'rushes', 'sedge']);

/** A dev or ?debug session logs each thinning swap. */
const logSwaps =
  typeof location !== 'undefined' && (import.meta.env?.DEV === true || location.search.includes('debug'));

/** The props that are foliage of leaf cards (`params.cards`), drawn with the crown material. */
const CARD_PROPS = new Set(['bush', 'hedgerow']);

export function propKinds(
  thin: number,
  crown?: { material: Material; depthMaterial: Material },
): {
  kinds: ScatterKind[];
  caches: (StepCache<BufferGeometry> | null)[];
  owned: BufferGeometry[];
} {
  const kinds: ScatterKind[] = [];
  const caches: (StepCache<BufferGeometry> | null)[] = [];
  const owned: BufferGeometry[] = [];
  for (const p of PROPS) {
    const kit = kitById.get(p.kit)!;
    for (let v = 0; v < p.variants; v++) {
      const seed = 101 + v * 13;
      const carded = crown !== undefined && CARD_PROPS.has(p.kit);
      const cards: Record<string, number> = {
        ...(carded ? { cards: 1 } : {}),
        ...(p.kit === 'bush' && v >= GREEN_BUSHES ? { bloom: v - GREEN_BUSHES } : {}),
        ...(p.kit === 'boulder' ? { form: v === STANDING_STONE ? 2 : v % 2 } : {}),
      };
      const cache = DECIDUOUS_PROPS.has(p.kit)
        ? new StepCache<BufferGeometry>((t) => kit.build({ seed, params: { thin: t, ...cards } }))
        : null;
      // Each wildflower variant is one drift color (`driftHue`).
      const own = p.kit === 'wildflowers' ? { ...cards, hue: v } : cards;
      const high = cache ? cache.get(thin) : kit.build({ seed, params: own });
      if (!cache) owned.push(high);
      const low = p.lod !== undefined ? kit.build({ seed, lod: 'low', params: cards }) : undefined;
      if (low) owned.push(low);
      caches.push(cache);
      kinds.push({
        id: `${p.kit}:${v}`,
        high,
        ...(low ? { low, lodDistance: p.lod } : {}),
        maxDistance: p.max,
        shadows: p.shadows,
        ...(carded ? crown : {}),
      });
    }
  }
  return { kinds, caches, owned };
}

class Placer {
  constructor(
    private readonly field: ScatterField,
    private readonly chunk: ScatterChunk,
    private readonly tiles: SurfaceTiles,
  ) {}

  put(
    kit: string,
    x: number,
    z: number,
    salt: number,
    scale = 1,
    sink = 0,
    tint: [number, number, number] = [1, 1, 1],
    at?: { y?: number; yaw?: number },
    variant?: number,
  ): void {
    const spec = PROP_BY_KIT.get(kit)!;
    const v = variant ?? Math.floor(hash2(Math.floor(x * 7), Math.floor(z * 7), salt) * spec.variants);
    const kind = this.field.kindIndex(`${kit}:${v}`);
    const y = at?.y ?? surfaceY(this.tiles, x, z) - sink * scale;
    const yaw = at?.yaw ?? hash2(Math.floor(x * 11), Math.floor(z * 11), salt + 1) * Math.PI * 2;
    addInstance(this.chunk, kind, x, y, z, yaw, scale, 0, 0, tint[0], tint[1], tint[2], 0.4);
  }
}

/**
 * The life on one bank tile (a land tile with water beside it), from the map alone: its reed
 * bed's clump (`reedClump`, five to twelve reeds gathered at the waterline) with rushes at its foot,
 * sedge and now and then a flag iris; on a bend's outside shingle; elsewhere a bare bank, grass down
 * to the water and the odd sedge tuft.
 */
function bankLife(place: Placer, tiles: SurfaceTiles, water: ArrayLike<number>, x: number, z: number): void {
  const h = (salt: number) => hash2(x, z, salt);
  const inMap = (tx: number, tz: number) => tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE;
  // The side the water lies on (the first of the four, from a turn of its own per tile).
  const turn = Math.floor(h(590) * 4);
  let side = -1;
  for (let k = 0; k < 4 && side < 0; k++) {
    const [dx, dz] = SIDES[(turn + k) % 4]!;
    if (inMap(x + dx, z + dz) && water[(z + dz) * MAP_SIZE + x + dx]) side = (turn + k) % 4;
  }
  if (side < 0) return;
  const [dx, dz] = SIDES[side]!;
  const mid = (h(591) - 0.5) * 0.4;
  const line = waterline(tiles, x + 0.5 + dz * mid, z + 0.5 + dx * mid, dx, dz);
  if (line === null) return;
  // The waterline at the tile's middle, and the bank's two directions: along it and up it.
  const wx = x + 0.5 + dz * mid + dx * line;
  const wz = z + 0.5 + dx * mid + dz * line;
  const at = (along: number, up: number): [number, number] => [
    wx + dz * along - dx * up,
    wz + dx * along - dz * up,
  ];
  const clump = reedClump(water, x, z);
  if (clump > 0) {
    for (let k = 0; k < clump; k++) {
      // Gathered round the waterline, thickest at the middle, a few standing out in the shallows.
      const along = (h(600 + k) + h(630 + k) - 1) * 0.42;
      const up = (h(660 + k) - 0.6) * 0.28;
      const [px, pz] = at(along, up);
      const y = surfaceY(tiles, px, pz);
      if (y < WATER_Y - 0.22) continue;
      place.put('reeds', px, pz, 700 + k, 0.9 + h(720 + k) * 0.5, 0, REED_TINT, { y: y - 0.01 });
    }
    // Rushes and sedge at the bed's landward foot.
    const rushes = 1 + Math.floor(h(740) * 2);
    for (let k = 0; k < rushes; k++) {
      const [px, pz] = at((h(741 + k) - 0.5) * 0.9, 0.16 + h(745 + k) * 0.2);
      place.put('rushes', px, pz, 750 + k, 0.85 + h(755 + k) * 0.4);
    }
    if (h(760) < 0.5) {
      const [px, pz] = at((h(761) - 0.5) * 1.0, 0.3 + h(762) * 0.2);
      place.put('sedge', px, pz, 763, 0.9 + h(764) * 0.4);
    }
    if (h(770) < IRIS_CHANCE) {
      // A flag iris at the bed's front, where its yellow shows against the reeds.
      const [px, pz] = at((h(771) - 0.5) * 0.7, 0.05 + h(772) * 0.1);
      place.put('marsh-flower', px, pz, 773, 0.9 + h(774) * 0.35);
    }
    return;
  }
  if (shingleAt(water, x, z)) {
    for (let k = 0; k < PEBBLE_SPOTS; k++) {
      const along = ((k + 0.15 + h(780 + k) * 0.7) / PEBBLE_SPOTS - 0.5) * 0.95;
      const [px, pz] = at(along, 0.06 + h(785 + k) * 0.22);
      const y = surfaceY(tiles, px, pz);
      if (y > WATER_Y + 0.01 && y < WATER_Y + 0.2)
        place.put('pebbles', px, pz, 790 + k, 0.8 + h(795 + k) * 0.6, 0, [1, 1, 1], { y: y - 0.014 });
    }
    return;
  }
  if (h(800) < SEDGE_CHANCE) {
    const [px, pz] = at((h(801) - 0.5) * 0.8, 0.12 + h(802) * 0.3);
    place.put('sedge', px, pz, 803, 0.85 + h(804) * 0.4);
  }
}

export function buildNatureChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  mirror: Mirror,
  cx: number,
  cz: number,
  /** Tiles with decor on or next to them (nothing grows there). */
  decorTiles: ReadonlySet<number>,
  /** Tiles of the meadow carpet's reach (`env.meadowCarpet`); above 0 it replaces the grass tufts. */
  carpet = 0,
): ScatterChunk {
  const chunk = emptyScatterChunk(field.kinds.length);
  const L = mirror.layers;
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  const place = new Placer(field, chunk, tiles);
  const at = (x: number, z: number) => z * MAP_SIZE + x;
  const inMap = (x: number, z: number) => x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE;
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      const i = at(x, z);
      // Lily pads on still water near a bank (ponds and the river's slow edges).
      if (L.water[i] && !L.road[i] && !L.occupant[i]) {
        let bank = false;
        for (let dz = -1; dz <= 1 && !bank; dz++)
          for (let dx = -1; dx <= 1 && !bank; dx++)
            if (inMap(x + dx, z + dz) && !L.water[at(x + dx, z + dz)]) bank = true;
        const still = L.water[i] === Water.pond || L.water[i] === Water.canal;
        if ((still || bank) && hash2(x, z, 150) < (still ? 0.4 : 0.22)) {
          const px = x + 0.15 + hash2(x, z, 151) * 0.7;
          const pz = z + 0.15 + hash2(x, z, 152) * 0.7;
          if (surfaceY(tiles, px, pz) < WATER_Y - 0.08)
            place.put('lily-pads', px, pz, 153, 0.9 + hash2(x, z, 154) * 0.6, 0, [1, 1, 1], {
              y: WATER_Y + 0.002,
            });
        }
        continue;
      }
      if (L.water[i] || L.road[i] || L.occupant[i]) continue;
      if (decorTiles.has(i)) continue;
      const terrain = L.terrain[i]!;
      if (terrain === Terrain.field) continue;
      // Hedgerows along the edges this tile shares with a field, just inside this tile. P8F:
      // never a neat box: the hedge often stops short of a corner, comes and goes in gaps, rises
      // and dips along its run, and stands a little in or out from the field's edge.
      for (const [dx, dz] of SIDES) {
        if (!inMap(x + dx, z + dz) || L.terrain[at(x + dx, z + dz)] !== Terrain.field) continue;
        const hh = (salt: number) => hash2(x * 4 + dx + 2, z * 4 + dz + 2, salt);
        if (hh(160) > 0.88) continue;
        if (fieldHedgeGap(L.terrain, x, z, dx, dz)) continue;
        const ex = hash2(x, z, 163) - 0.5;
        const back = FIELD_HEDGE_IN + (patch(x + dz * 0.5, z + dx * 0.5, 3, 164) - 0.5) * 0.2 + ex * 0.06;
        // Along the edge (a quarter turn from the field): a small slide, so neighbors do not line up.
        const slide = (hh(165) - 0.5) * 0.22;
        const hx = x + 0.5 + dx * back + dz * slide;
        const hz = z + 0.5 + dz * back + dx * slide;
        const tall = 0.72 + patch(x, z, 4, 166) * 0.55 + hh(162) * 0.12;
        place.put('hedgerow', hx, hz, 161, tall, 0, [1, 1, 1], {
          yaw: (dx !== 0 ? Math.PI / 2 : 0) + (hh(167) - 0.5) * 0.3,
        });
      }
      let trees = 0;
      let wet = 0;
      let roadSide = 0;
      let tx = 0;
      let tz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!(dx || dz) || !inMap(x + dx, z + dz)) continue;
          const j = at(x + dx, z + dz);
          if (L.tree[j]) {
            trees++;
            tx += dx;
            tz += dz;
          }
          if (L.water[j]) wet++;
          if (L.road[j] || L.occupant[j]) roadSide++;
        }
      }
      const h = (salt: number) => hash2(x, z, salt);
      const spot = (salt: number): [number, number] => [
        x + 0.12 + h(salt) * 0.76,
        z + 0.12 + h(salt + 1) * 0.76,
      ];
      const greenBush = (px: number, pz: number, salt: number, scale: number): void =>
        place.put('bush', px, pz, salt, scale, 0, [1, 1, 1], undefined, h(salt + 1000) < 0.5 ? 0 : 1);
      const forest = L.tree[i]! > 0;
      const warm = patch(x, z, 9, 3);
      const grassTint: [number, number, number] = [0.94 + warm * 0.14, 1, 0.9 + (1 - warm) * 0.1];

      // The bank: reeds in beds (on a river, gathered on the insides of bends; on a pond, along
      // one side), with rushes at their foot and now and then a flag iris; shingle and pebbles on a
      // bend's outside; elsewhere grass down to the water with the odd sedge tuft. Not on the town's
      // dressed stone.
      if (wet) {
        if (h(50) < 0.08) place.put('rock', ...spot(51), 52, 0.5 + h(53) * 0.4, 0.2);
        if (mownAmount(homeDistance(L.occupant, x, z)) <= 0.3) bankLife(place, tiles, L.water, x, z);
      }

      if (forest) {
        // Under the trees: ferns, the odd bush, mushrooms and now and then a fallen log.
        if (h(60) < 0.4) place.put('fern', ...spot(61), 62, 0.8 + h(63) * 0.5);
        if (h(64) < 0.08) greenBush(...spot(65), 66, 0.7 + h(67) * 0.4);
        if (h(68) < 0.07) place.put('mushrooms', ...spot(69), 70, 0.9 + h(71) * 0.5);
        if (h(72) < 0.02 && trees >= 4) place.put('fallen-log', ...spot(73), 74, 0.9 + h(75) * 0.3);
        continue;
      }

      if (trees >= 2 && terrain !== Terrain.mountain) {
        // The forest's edge: bushes leaning in towards the trees, ferns in their shade.
        const len = Math.hypot(tx, tz) || 1;
        const bx = x + 0.5 + (tx / len) * 0.3 + (h(80) - 0.5) * 0.3;
        const bz = z + 0.5 + (tz / len) * 0.3 + (h(81) - 0.5) * 0.3;
        if (h(82) < 0.55) greenBush(bx, bz, 83, 0.75 + h(84) * 0.5);
        // No ferns on a mown lawn (a lone bright fern by an orchard tree read as litter).
        if (h(85) < 0.3 && mownAmount(homeDistance(L.occupant, x, z)) < 0.3)
          place.put('fern', ...spot(86), 87, 0.8 + h(88) * 0.4);
      }

      switch (terrain) {
        case Terrain.rock:
          if (h(90) < 0.7) place.put('rock', ...spot(91), 92, 0.8 + h(93) * 0.9, 0.25);
          if (h(94) < 0.3) place.put('rock', ...spot(95), 96, 0.5 + h(97) * 0.5, 0.25);
          if (h(98) < 0.35) place.put('grass-tuft', ...spot(99), 100, 0.9, 0, grassTint);
          if (h(183) < 0.07)
            place.put(
              'boulder',
              ...spot(184),
              185,
              0.9 + h(186) * 0.9,
              0.06,
              [1, 1, 1],
              undefined,
              Math.floor(h(189) * STANDING_STONE),
            );
          break;
        case Terrain.mountain:
          if (h(90) < 0.35) place.put('rock', ...spot(91), 92, 1 + h(93) * 1.2, 0.3);
          break;
        case Terrain.sand: {
          // The river's sandy bank is drawn as grass down to the water (shingle only on a
          // bend's outside, at the waterline): short tufts, a little sparser than the field above.
          const [px, pz] = spot(111);
          if (h(110) < 0.45 && surfaceY(tiles, px, pz) > WATER_Y + 0.03)
            place.put('grass-tuft', px, pz, 112, 0.85 + h(117) * 0.3, 0, grassTint, undefined, 1);
          if (h(113) < 0.04) place.put('rock', ...spot(114), 115, 0.5 + h(116) * 0.4, 0.25);
          break;
        }
        default: {
          // Open grass and meadow: tufts clump with a soft noise, flowers bloom in patches.
          const meadow = terrain === Terrain.meadow;
          const clump = patch(x, z, 4, 120);
          // About 5 tufts on a meadow tile and 2 to 3 on plain grass, clumped by the noise; lawns
          // near homes a touch sparser and neat. Tall fluffy tufts stand where the ground paints
          // long grass (the same weight as the ground shader), a few among wild grass; short ones
          // elsewhere.
          const mown = mownAmount(homeDistance(L.occupant, x, z));
          const long = meadowAmount(terrain, x, z, mown);
          const tall = long + (1 - mown) * (1 - long) * 0.5;
          const want = (2.5 + long * 2.5) * (0.75 + clump * 0.5) * (1 - mown * 0.2) + (roadSide ? 0.6 : 0);
          for (let k = 0; k < (carpet > 0 ? 0 : TUFT_TRIES); k++) {
            if (h(200 + k * 6) >= want / TUFT_TRIES) continue;
            const [px, pz] = spot(201 + k * 6);
            // On a bank, no tuft below the waterline.
            if (wet && surfaceY(tiles, px, pz) < WATER_Y + 0.03) continue;
            if (h(203 + k * 6) < tall)
              place.put('meadow-tuft', px, pz, 204 + k * 6, 0.9 + h(205 + k * 6) * 0.6, 0, grassTint);
            else place.put('grass-tuft', px, pz, 204 + k * 6, 0.8 + h(205 + k * 6) * 0.6, 0, grassTint);
          }
          const bloom = patch(x, z, 7, 9);
          // Flowers grow in drifts (the ground's painted dots take the same mask), a drift all
          // one color with the odd stray.
          const flowers = (meadow ? 0.25 + bloom * 0.4 : Math.max(0, bloom - 0.6) * 0.8) * flowerDrift(x, z);
          const bloomHue = (salt: number) => (h(salt) < 0.85 ? driftHue(x, z) : Math.floor(h(salt + 1) * 5));
          if (h(131) < flowers)
            place.put(
              'wildflowers',
              ...spot(132),
              133,
              0.9 + h(134) * 0.4,
              0,
              [1, 1, 1],
              undefined,
              bloomHue(147),
            );
          if (meadow && h(135) < flowers * 0.6)
            place.put(
              'wildflowers',
              ...spot(136),
              137,
              0.8 + h(138) * 0.4,
              0,
              [1, 1, 1],
              undefined,
              bloomHue(149),
            );
          if (h(139) < 0.015) greenBush(...spot(140), 141, 0.6 + h(142) * 0.4);
          if (h(143) < 0.01) place.put('rock', ...spot(144), 145, 0.5 + h(146) * 0.5, 0.25);
          // Out in the open, clear of the village: thickets of gorse, hawthorn or wild rose, each
          // thicket one kind, and now and then a great stone that no one has ever moved.
          if (mown < 0.1 && !roadSide && !wet) {
            const thicket = patch(x, z, 6, 171);
            if (thicket > THICKET && h(172) < 0.42) {
              const kind = Math.floor(patch(x, z, 26, 173) * 2.99 * 1.6) % SHRUB_BLOOMS.length;
              place.put(
                'bush',
                ...spot(174),
                175,
                0.85 + (thicket - THICKET) * 3.2 + h(176) * 0.35,
                0,
                [1, 1, 1],
                undefined,
                h(177) < 0.72 ? GREEN_BUSHES + kind : Math.floor(h(178) * GREEN_BUSHES),
              );
            }
            if (h(179) < 0.0026)
              place.put(
                'boulder',
                ...spot(180),
                181,
                0.9 + h(182) * 0.8,
                0.05,
                [1, 1, 1],
                undefined,
                h(187) < 0.12 ? STANDING_STONE : Math.floor(h(188) * STANDING_STONE),
              );
          }
        }
      }
    }
  }
  tiles.uncache();
  return chunk;
}

export function natureLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let material: MeshStandardMaterial | null = null;
  let crownMaterial: MeshLambertMaterial | null = null;
  let crownDepth: MeshDepthMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  /** Decor positions by chunk, to rebuild only the chunks whose decor changed. */
  let decorKeys = new Map<number, string>();
  let decorTiles = new Set<number>();
  let caches: (StepCache<BufferGeometry> | null)[] = [];
  let owned: BufferGeometry[] = [];
  let onScreen = 1;
  let carpet = 0;

  /** Decor fingerprints by chunk, and the tiles decor keeps clear (on it and around it). */
  function decorByChunk(): Map<number, string> {
    const out = new Map<number, string>();
    const tiles = new Set<number>();
    decorTiles = tiles;
    if (!ctx) return out;
    for (const d of ctx.mirror.decor.values()) {
      const cx = Math.floor(d.fx / TILE_FP / CHUNK_SIZE);
      const cz = Math.floor(d.fz / TILE_FP / CHUNK_SIZE);
      const i = cz * CHUNKS_PER_SIDE + cx;
      out.set(i, `${out.get(i) ?? ''}${d.id}@${d.fx},${d.fz};`);
      const tx = Math.floor(d.fx / TILE_FP);
      const tz = Math.floor(d.fz / TILE_FP);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx;
          const z = tz + dz;
          if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE) tiles.add(z * MAP_SIZE + x);
        }
    }
    return out;
  }

  function rebuildChunk(i: number): void {
    if (!ctx || !field || !tiles) return;
    field.setChunk(
      i,
      buildNatureChunk(
        field,
        tiles,
        ctx.mirror,
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
        decorTiles,
        carpet,
      ),
    );
  }

  return {
    id: 'nature',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createFoliageMaterial(env);
      // The renderer sets `env.shown` on its first frame; until then the Mirror's calendar is the
      // best guess (a debug season pin swaps once on that frame).
      const cal = calendar(c.mirror.tick.value);
      onScreen = thinStep(cal.season, cal.day);
      crownMaterial = createCrownMaterial(env, { skirt: false });
      crownDepth = createCrownDepthMaterial();
      const made = propKinds(onScreen, { material: crownMaterial, depthMaterial: crownDepth });
      caches = made.caches;
      owned = made.owned;
      carpet = env.meadowCarpet;
      field = new ScatterField(c.scene, material, made.kinds, env);
      tiles = new SurfaceTiles(c.mirror);
      decorKeys = decorByChunk();
      dirt.markAll();
      // Small props only show up close, so only the start's neighborhood is built up front.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water', 'occupant', 'road', 'terrain'] as const) {
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(rect, layer === 'occupant' ? MOWN : 1);
      }
      if (change.decor || change.full) {
        // Decor clears the ground under it: rebuild the chunks (and their neighbors) that changed.
        const next = decorByChunk();
        for (const i of new Set([...next.keys(), ...decorKeys.keys()])) {
          if (next.get(i) === decorKeys.get(i)) continue;
          const cx = (i % CHUNKS_PER_SIDE) * CHUNK_SIZE;
          const cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE;
          dirt.markRect([cx, cz, cx + CHUNK_SIZE - 1, cz + CHUNK_SIZE - 1], 1);
        }
        decorKeys = next;
      }
    },
    frame() {
      if (!field || !env) return false;
      // A quality change moves the carpet's reach, and with it where the tufts stand.
      if (env.meadowCarpet !== carpet) {
        carpet = env.meadowCarpet;
        dirt.markAll();
      }
      if (ctx) for (const i of dirt.take(3, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      // The season's thinning of hedgerows and bushes, a static-layer event once a day at most.
      const step = thinStep(env.shown.season, env.shown.day);
      let swapped = false;
      if (step !== onScreen) {
        let built = 0;
        let reused = 0;
        caches.forEach((cache, i) => {
          if (!cache) return;
          const before = cache.builds;
          const g = cache.get(step);
          if (cache.builds > before) built++;
          else reused++;
          field!.setGeometry(i, g);
        });
        onScreen = step;
        swapped = true;
        if (logSwaps) console.info(`[v2b] nature thinning ${step}: ${built} built, ${reused} reused`);
      }
      const redrew = field.update(env.camera);
      return swapped || redrew;
    },
    dispose() {
      for (const cache of caches) if (cache) for (const g of cache.values()) g.dispose();
      for (const g of owned) g.dispose();
      field?.dispose();
      material?.dispose();
      crownMaterial?.dispose();
      crownDepth?.dispose();
    },
  };
}
