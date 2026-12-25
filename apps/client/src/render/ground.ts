import { palette, palette2 } from '@qoti/art';
import { content } from '@qoti/content';
import { entranceTiles, MAP_SIZE, Terrain, type Rect } from '@qoti/sim';
import {
  DataTexture,
  LinearFilter,
  MeshLambertMaterial,
  NearestFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type DataArrayTexture,
} from 'three';
import type { Mirror, MirrorChange } from '../state/mirror';
import { fpToWorld, hash2 } from './coords';
import { MAX_GROUND_LIGHTS, NOISE_GLSL, type WorldEnv } from './env';
import { LIGHT_LOOP, LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import { drawDef } from './defs';
import { floraOf, type Flora } from './flora';
import { haymakingOf, hayState, type Haymaking } from './haymaking';
import { GROUND_AO_GLSL, groundAoFor } from './groundAo';
import { PLAN_GLSL, planFor } from './planRead';
import { STICKER_GLSL, stickersFor } from './stickers';
import { buildWalk, RainMemory } from './groundPaths';
import { meadowPaint } from './meadowPaint';
import { fieldTone } from './patchwork';
import { CROWNS_GLSL, RIM_WOODS_GLSL } from './layers/horizon';
import { shingleAt } from './banks';
import { SNOW_GLSL, SNOWFIELD_GLSL } from './snowfield';
import { SNOW_LIE } from './snowLie';
import { WET_GLSL } from './wet';
import { WASH_GLSL } from './washes';
import { DOOR_KIND, ROAD_GLSL, roadShape } from './layers/roads';
import { DROWN_GLSL, riverSheets } from './riverPaint';
import { RIM_TILES, WATER_Y } from './surface';
import { homeDistance, mownAmount, patch, swardOf, type Sward } from './sward';
import { trailByte } from './trails';
import { FLOWER_LAYER, groundMaps, STONE_GLSL, SWARD_LAYER, TURF_GLSL, turfUniforms } from './turf';

/**
 * The painted ground. Two small textures cover the map, one texel per tile:
 * - color (filtered, so tile colors blend softly across edges): the base tint per tile with seeded
 *   variation, canopy shade under trees and sandy banks.
 * - data (exact): road kind (or a door, see DOOR_KIND), terrain, crop growth (off fields what is trodden,
 *   trails.ts) and flags, for roads, doorsteps, field furrows, crops and desire paths.
 * - detail (filtered, V1C): R mown grass (lawns within a few tiles of buildings), G worn earth (under
 *   benches and seats, in front of doors), B soil fertility (0 thin to 255 rich), A long grass.
 * - maps (filtered): what covers the open ground (`sward.ts`: heath, stone, wet, and how it lies), and the flowers.
 * The ground shader adds the detail on top: the turf's washes and dabs (washes.ts, turf.ts), the hill's
 * rock, flowers, worn earth, the soil showing through, furrows, roads with ruts, wet banks, the ground AO
 * texture (groundAo.ts), drifting cloud shade, lantern glow pools at night and mist at the valley's rim.
 */

export const GroundFlag = { water: 1, rowsAlongX: 2, built: 4, tree: 8 } as const;
/**
 * What a tile without a road says of itself and the eight round it, in the high bits a road's tile keeps for
 * its shape: that a path or an apron is on it, that a road or a door is near, that the ground near is worn.
 * Open country has none of the three, and its ground skips all three paints.
 */
const NEAR = { walk: 16, road: 64, wear: 128 } as const;
/**
 * A bank's shingle (`banks.ts` shingleAt), in the flags' high bits where no road is (a road's
 * tile keeps them for its shape, P8E): the ground's paint lays sand at the waterline only there.
 */
export const SHINGLE_BIT = 32;
export { homeDistance, MOWN, mownAmount, patch } from './sward';

const N = MAP_SIZE;
const WALK_LAYERS = ['road', 'occupant', 'water', 'tree', 'terrain', 'height'] as const;
type RGB = [number, number, number];
/** An sRGB hex as a GLSL vec3 in 0 to 1 (for qSrgb in the shader). */
const glslColor = (hex: number): string =>
  `vec3(${(((hex >> 16) & 255) / 255).toFixed(4)}, ${(((hex >> 8) & 255) / 255).toFixed(4)}, ${((hex & 255) / 255).toFixed(4)})`;
const rgb = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// The grass's own greens, before the washes (washes.ts): a fresh sap green, primrose where it is warm.
const GRASS = rgb(palette2.grass);
const GRASS_WARM = rgb(0xbccd6e);
const GRASS_LUSH = rgb(0x7bb163);
/** Thin soil reads dry and straw-pale, rich soil deep and lush. */
const GRASS_DRY = rgb(0xcdc985);
const GRASS_RICH = rgb(0x66a657);
/** A hayfield's stubble, and the grass that comes after. */
const STUBBLE = rgb(0xd2cc8c);
const AFTERMATH = rgb(0x85c057);
/** Hill turf: thin, wiry, paler and grayer than the valley's. */
const GRASS_HILL = rgb(0xafb573);
const MEADOW = rgb(palette2.meadow);
const FOREST = rgb(palette2.forestFloor);
const CANOPY = rgb(0x518762);
const SAND = rgb(palette.sand);
const FIELD = rgb(0xb18f68);
/** How far a field's shade moves the grass's brightness, each way. */
const FIELD_SHADE = 0.1;

/**
 * Whether a field tile's rows run along x: along the field's longer side, measured through this
 * tile, so every tile of a rectangular field agrees. The fields layer turns its wheat by the
 * same rule, so the stalks stand on the ridges the ground paints.
 */
export function fieldRowsAlongX(terrain: ArrayLike<number>, x: number, z: number): boolean {
  const N = MAP_SIZE;
  const run = (dx: number, dz: number) => {
    let n = 0;
    for (let k = 1; k <= 12; k++) {
      const nx = x + dx * k;
      const nz = z + dz * k;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N || terrain[nz * N + nx] !== Terrain.field) break;
      n++;
    }
    return n;
  };
  return run(1, 0) + run(-1, 0) >= run(0, 1) + run(0, -1);
}

/** The two ground textures, kept in step with the Mirror. */
export class GroundTextures {
  readonly color: DataTexture;
  readonly data: DataTexture;
  /** Mown, worn, soil and meadow (see the header). */
  readonly detail: DataTexture;
  /** What covers the open ground, and the flowers on it (turf.ts). */
  readonly maps: DataArrayTexture = groundMaps();
  readonly sward: Sward;
  readonly flora: Flora;
  readonly haymaking: Haymaking;
  private day = -1;
  private hayRevision = 0;
  /** Worn paths and cobble aprons (groundPaths.ts), exact, one texel a tile. */
  readonly walk: DataTexture;
  /** Puddles left by yesterday's rain, 0 to 1 (the weather's own wetness covers the rain itself). */
  readonly puddle = { value: 0 };
  private readonly walkBytes = new Uint8Array(N * N * 4);
  private readonly rain: RainMemory;
  private readonly stopChange: () => void;
  private readonly colorBytes = new Uint8Array(N * N * 4);
  private readonly dataBytes = new Uint8Array(N * N * 4);
  private readonly detailBytes = new Uint8Array(N * N * 4);
  /** Tiles worn by seats (decor tagged seat or bench): index to wear, 0 to 1. */
  private seats = new Map<number, number>();

  constructor(private readonly mirror: Mirror) {
    this.color = new DataTexture(this.colorBytes, N, N, RGBAFormat, UnsignedByteType);
    this.color.colorSpace = SRGBColorSpace;
    this.color.magFilter = LinearFilter;
    this.color.minFilter = LinearFilter;
    this.color.generateMipmaps = false;
    this.data = new DataTexture(this.dataBytes, N, N, RGBAFormat, UnsignedByteType);
    this.data.magFilter = NearestFilter;
    this.data.minFilter = NearestFilter;
    this.data.generateMipmaps = false;
    this.detail = new DataTexture(this.detailBytes, N, N, RGBAFormat, UnsignedByteType);
    this.detail.magFilter = LinearFilter;
    this.detail.minFilter = LinearFilter;
    this.detail.generateMipmaps = false;
    this.walk = new DataTexture(this.walkBytes, N, N, RGBAFormat, UnsignedByteType);
    this.walk.magFilter = NearestFilter;
    this.walk.minFilter = NearestFilter;
    this.walk.generateMipmaps = false;
    this.seats = this.readSeats();
    this.sward = swardOf(mirror.layers);
    this.flora = floraOf(mirror.layers, this.sward);
    this.haymaking = haymakingOf(mirror.layers, this.sward);
    buildWalk(mirror, this.walkBytes);
    this.walk.needsUpdate = true;
    this.refresh([0, 0, N - 1, N - 1]);
    this.stopChange = mirror.onChange((c) => this.onMirror(c));
    this.rain = new RainMemory(mirror, (v) => {
      this.puddle.value = v;
    });
  }

  /** Paths and aprons follow the buildings, roads and the ground they cross, at rest. */
  private onMirror(c: MirrorChange): void {
    // The land itself has changed: a field laid out, a pond dug, a bank raised.
    if (
      c.full ||
      c.rects.get('terrain')?.length ||
      c.rects.get('height')?.length ||
      c.rects.get('water')?.length
    ) {
      this.sward.refresh();
      this.flora.refresh();
      this.haymaking.refresh();
      this.refresh([0, 0, N - 1, N - 1], 0);
      this.bloom(this.day, true);
    }
    let stale = c.full || c.buildings;
    for (const layer of WALK_LAYERS) if (!stale && c.rects.get(layer)?.length) stale = true;
    if (stale) this.syncWalk();
  }

  /** Turns the open ground to a day of the year (`yearDay`): its flowers, its hay. True when it changed. */
  bloom(day: number, again = false): boolean {
    if ((day === this.day && !again) || day < 0) return false;
    const before = this.day;
    this.day = day;
    this.haymaking.turnTo(day);
    // The fields that are cut, stubble or green again by now; all of it when others are to be cut.
    if (this.haymaking.revision !== this.hayRevision) {
      this.hayRevision = this.haymaking.revision;
      this.refresh([0, 0, N - 1, N - 1], 0);
    } else if (this.haymaking.turned(Math.max(0, before), day)) {
      for (const i of this.haymaking.tiles) this.tile(i % N, Math.floor(i / N));
      this.color.needsUpdate = true;
      this.detail.needsUpdate = true;
    }
    const maps = this.maps.image.data as Uint8Array;
    this.flora.stain(day, maps.subarray(FLOWER_LAYER * N * N * 4, (FLOWER_LAYER + 1) * N * N * 4));
    this.maps.needsUpdate = true;
    return true;
  }

  /** Rebuilds the walk texture from the Mirror. */
  syncWalk(): void {
    buildWalk(this.mirror, this.walkBytes);
    this.walk.needsUpdate = true;
    const road = this.mirror.layers.road;
    for (let i = 0; i < N * N; i++) {
      if (road[i]) continue;
      const o = i * 4;
      const on = this.walkBytes[o]! | this.walkBytes[o + 1]! | this.walkBytes[o + 2]! ? NEAR.walk : 0;
      this.dataBytes[o + 3] = (this.dataBytes[o + 3]! & ~NEAR.walk) | on;
    }
    this.data.needsUpdate = true;
  }

  /** Where seats wear the grass: each seat's tile, a little on its neighbors. */
  private readSeats(): Map<number, number> {
    const out = new Map<number, number>();
    for (const d of this.mirror.decor.values()) {
      const def = content.decorById.get(d.def);
      if (!def || !(def.tags.includes('seat') || def.tags.includes('bench'))) continue;
      const x = Math.floor(fpToWorld(d.fx));
      const z = Math.floor(fpToWorld(d.fz));
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const v = dx === 0 && dz === 0 ? 0.8 : dx === 0 || dz === 0 ? 0.2 : 0;
          if (v === 0) continue;
          const i = nz * N + nx;
          out.set(i, Math.max(out.get(i) ?? 0, v));
        }
    }
    return out;
  }

  /** Decor changed: repaints the tiles around seats that came, went or moved. */
  syncDecor(): void {
    const next = this.readSeats();
    const changed: number[] = [];
    for (const [i, v] of next) if (this.seats.get(i) !== v) changed.push(i);
    for (const [i] of this.seats) if (!next.has(i)) changed.push(i);
    this.seats = next;
    for (const i of changed) this.refresh([i % N, Math.floor(i / N), i % N, Math.floor(i / N)], 0);
  }

  /** Recomputes the tiles of a rect (inclusive) plus the neighbors whose tint depends on them. */
  refresh(rect: Rect, pad = 2): void {
    const x0 = Math.max(0, rect[0] - pad);
    const z0 = Math.max(0, rect[1] - pad);
    const x1 = Math.min(N - 1, rect[2] + pad);
    const z1 = Math.min(N - 1, rect[3] + pad);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.tile(x, z);
    this.color.needsUpdate = true;
    this.data.needsUpdate = true;
    this.detail.needsUpdate = true;
    this.maps.needsUpdate = true;
  }

  private tile(x: number, z: number): void {
    const m = this.mirror;
    const L = m.layers;
    const i = z * N + x;
    const water = L.water[i]!;
    const road = L.road[i]!;
    // The banks come down inside the water's own tiles (surface.ts), so those are painted as the ground
    // beside them; what lies under the waterline is the shader's (qBed).
    const own = water ? this.landBeside(x, z) : i;
    // A river's sandy bank is grass down to the water; where it is shingle the shader lays a
    // strip of it at the waterline (SHINGLE_BIT), never a sandy tile color that blurs up the bank.
    const shingle = !road && !L.occupant[i] && shingleAt(L.water, x, z);
    const lies = own < 0 ? Terrain.grass : L.terrain[own]!;
    const terrain =
      lies === Terrain.sand || (water && (lies === Terrain.field || lies === Terrain.water))
        ? Terrain.grass
        : lies;
    let flags = shingle ? SHINGLE_BIT : 0;
    if (water) flags |= GroundFlag.water;
    if (L.occupant[i]) flags |= GroundFlag.built;
    if (L.tree[i]) flags |= GroundFlag.tree;

    // Neighborhood: trees for canopy shade, water for banks, fields for row direction, cliffs.
    const level = L.height[i]!;
    let cliff = false;
    let trees = 0;
    let wet = 0;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const j = nz * N + nx;
        const near = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
        if (near && L.tree[j]) trees += dx === 0 && dz === 0 ? 2 : 1;
        if (L.water[j]) wet = Math.max(wet, near ? 2 : 1);
        // The rim is drawn as a slope (surface.ts rimLevel), so a step onto it is no cliff.
        const rim = Math.min(nx, nz, N - 1 - nx, N - 1 - nz) < RIM_TILES;
        if (near && !rim && !L.water[j] && Math.abs(L.height[j]! - level) >= 2) cliff = true;
      }
    }
    // Lawns are mown within a few tiles of a building; long grass grows farther out.
    const homeDist = homeDistance(L.occupant, x, z);

    const warm = patch(x, z, 9, 3);
    const lush = patch(x, z, 23, 5);
    // Lawns near homes are mown short and even; the long grass, the heath and the hill's rock give way to them.
    const mown = mownAmount(homeDist);
    const at = own < 0 ? i : own;
    const field = hayState(this.haymaking.day[at]!, this.day);
    const hay = this.sward.hay[at]! * (1 - mown) * (1 - field.cut);
    const heath = this.sward.heath[at]! * (1 - 0.9 * mown);
    let stone = this.sward.stone[at]! * (1 - mown);
    // Stony ground by a rocky face, so a cliff reads as an outcrop, not a crack.
    if (cliff && !water) stone = Math.max(stone, 0.62);
    let c: RGB;
    let open = false;
    switch (terrain) {
      case Terrain.forestFloor:
        // Darker, mossier under the trees.
        c = mix(FOREST, GRASS, 0.08 + warm * 0.16);
        break;
      case Terrain.sand:
        // The shader paints the strip at the waterline; tiles only lend a warm sandy hint.
        c = mix(SAND, GRASS_WARM, 0.55);
        break;
      case Terrain.field:
        c = FIELD;
        break;
      default:
        // Turf, on the hill as in the valley: what grows in it, and the rock that breaks it, are the
        // shader's (turf.ts).
        open = true;
        c = mix(GRASS, GRASS_WARM, Math.max(0, warm - 0.35) * 0.8);
        c = mix(c, GRASS_LUSH, Math.max(0, lush - 0.55) * 0.5);
        c = mix(c, MEADOW, hay * 0.5);
        c = mix(c, GRASS_HILL, heath * 0.6);
        // A field whose hay is down: pale with stubble, then greener than anything round it.
        if (field.cut) {
          const all = Math.min(1, this.sward.hay[at]! * 1.6) * (1 - mown);
          c = mix(mix(c, STUBBLE, 0.62 * field.stubble * all), AFTERMATH, 0.6 * field.aftermath * all);
        }
        // Each old field a shade of its own (value only; the soil below owns the hue).
        {
          const k = 1 + fieldTone(x, z) * FIELD_SHADE * (1 - heath);
          c = [c[0] * k, c[1] * k, c[2] * k];
        }
    }
    if (mown > 0 && open) c = mix(c, GRASS_LUSH, mown * 0.22);
    // Playtest round six: the soil shows in the grass, so rich and thin ground look different
    // before a plot or farm is chosen (the shader adds clover on rich soil and bare specks on thin).
    const fertility = own < 0 ? 60 : (L.fertility[own] ?? 50);
    if (open || terrain === Terrain.forestFloor) {
      const soil = (fertility - 50) / 50;
      if (soil > 0) c = mix(c, GRASS_RICH, soil * 0.7);
      else c = mix(c, GRASS_DRY, -soil * 0.55);
    }
    if (!water && wet && terrain !== Terrain.sand && terrain !== Terrain.rock)
      c = mix(c, GRASS_WARM, wet === 2 ? 0.3 : 0.1);
    if (trees > 0 && !water) c = mix(c, CANOPY, Math.min(1, trees / 8) * 0.6);
    // A whisper of per-tile value jitter; the filter turns it into soft blotches, not a grid.
    const k = 0.975 + hash2(x, z, 21) * 0.05;

    const o = i * 4;
    this.colorBytes[o] = Math.min(255, c[0] * k);
    this.colorBytes[o + 1] = Math.min(255, c[1] * k);
    this.colorBytes[o + 2] = Math.min(255, c[2] * k);
    this.colorBytes[o + 3] = 255;
    const built = L.occupant[i] !== 0;
    let worn = water || built ? 0 : (this.seats.get(i) ?? 0);
    if (!water && !built && !road) worn = Math.max(worn, this.doorFront(x, z));
    this.detailBytes[o] = Math.round(mown * 255);
    this.detailBytes[o + 1] = Math.round(worn * 255);
    this.detailBytes[o + 2] = Math.round(Math.max(0, Math.min(100, fertility)) * 2.55);
    this.detailBytes[o + 3] = Math.round((open ? hay : hay * 0.6) * 255);
    const cover = this.maps.image.data as Uint8Array;
    cover[o] = Math.round(heath * 255);
    cover[o + 1] = Math.round((open || own < 0 ? stone : stone * 0.5) * 255);
    cover[o + 2] = Math.round(this.sward.wet[at]! * (1 - mown) * 255);
    cover[o + 3] = Math.round((0.5 + 0.5 * this.sward.lies[at]!) * 255);

    if (terrain === Terrain.field) {
      if (fieldRowsAlongX(L.terrain, x, z)) flags |= GroundFlag.rowsAlongX;
    }
    this.dataBytes[o] = road || this.door(x, z, L.occupant[i]!);
    this.dataBytes[o + 1] = terrain;
    // The third channel is crop growth on fields and, everywhere else, how trodden it is and where to (trails.ts).
    this.dataBytes[o + 2] = terrain === Terrain.field ? (L.crop?.[i] ?? 0) : trailByte(L, x, z);
    // The road's shape (a bend's corner, a junction) rides in the flags' high bits.
    this.dataBytes[o + 3] = flags | (road ? roadShape(L, x, z) : this.nearby(x, z));
  }

  /** The `NEAR` bits of a tile without a road. */
  private nearby(x: number, z: number): number {
    const L = this.mirror.layers;
    const w = (z * N + x) * 4;
    let bits = this.walkBytes[w]! | this.walkBytes[w + 1]! | this.walkBytes[w + 2]! ? NEAR.walk : 0;
    for (let nz = Math.max(0, z - 1); nz <= Math.min(N - 1, z + 1); nz++)
      for (let nx = Math.max(0, x - 1); nx <= Math.min(N - 1, x + 1); nx++) {
        const j = nz * N + nx;
        if (L.road[j] || this.door(nx, nz, L.occupant[j]!)) bits |= NEAR.road;
        if (L.wear?.[j]) bits |= NEAR.wear;
      }
    return bits;
  }

  /** The nearest land tile within three tiles of a water tile (its index), or -1. */
  private landBeside(x: number, z: number): number {
    const W = this.mirror.layers.water;
    let best = -1;
    let bestD = 99;
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        const d = dx * dx + dz * dz;
        if (d >= bestD || nx < 0 || nz < 0 || nx >= N || nz >= N || W[nz * N + nx]) continue;
        best = nz * N + nx;
        bestD = d;
      }
    return best;
  }

  /** Wear in front of a door that opens onto this tile (the doorstep fans out into the grass). */
  private doorFront(x: number, z: number): number {
    const L = this.mirror.layers;
    for (let r = 0; r < 4; r++) {
      // The way a door at rotation r faces (as ROAD_GLSL's door walks).
      const fx = r === 1 ? -1 : r === 3 ? 1 : 0;
      const fz = r === 0 ? 1 : r === 2 ? -1 : 0;
      const nx = x - fx;
      const nz = z - fz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      if (this.door(nx, nz, L.occupant[nz * N + nx]!) === DOOR_KIND + r) return 0.7;
    }
    return 0;
  }

  /** DOOR_KIND plus the building's rotation on the tile its door is in, else 0. */
  private door(x: number, z: number, occupant: number): number {
    if (!occupant) return 0;
    const b = this.mirror.buildings.get(occupant);
    const def = b && drawDef(b.def);
    if (!b || !def) return 0;
    const [ex, ez] = entranceTiles(def, b.x, b.z, b.rot).entrance;
    return ex === x && ez === z ? DOOR_KIND + b.rot : 0;
  }

  dispose(): void {
    this.color.dispose();
    this.data.dispose();
    this.detail.dispose();
    this.walk.dispose();
    this.maps.dispose();
    this.stopChange();
    this.rain.dispose();
  }
}

const GROUND_HELPERS = /* glsl */ `
float qGroundFetch(ivec2 t, int c) {
  vec4 d = texelFetch(uGroundData, clamp(t, ivec2(0), ivec2(${N - 1})), 0);
  return floor((c == 0 ? d.r : c == 1 ? d.g : c == 2 ? d.b : d.a) * 255.0 + 0.5);
}
bool qBit(float flags, float bit) { return mod(floor(flags / bit), 2.0) >= 1.0; }
// How much of a bank is shingle at a point: SHINGLE_BIT at the four tile middles round it,
// blended, its edge broken by a little noise.
float qShingleAt(ivec2 t) { return qBit(qGroundFetch(t, 3), ${SHINGLE_BIT.toFixed(1)}) && qGroundFetch(t, 0) < 0.5 ? 1.0 : 0.0; }
float qShingle(vec2 wp) {
  vec2 g = wp - 0.5;
  ivec2 b = ivec2(floor(g));
  vec2 f = g - floor(g);
  float s0 = mix(qShingleAt(b), qShingleAt(b + ivec2(1, 0)), f.x);
  float s1 = mix(qShingleAt(b + ivec2(0, 1)), qShingleAt(b + ivec2(1, 1)), f.x);
  return smoothstep(0.25, 0.75, mix(s0, s1, f.y) + (qNoise(wp * 2.1 + 9.0) - 0.5) * 0.35);
}
`;

const GROUND_FRAGMENT = /* glsl */ `
vec3 qGroundSeason(vec3 col, vec2 wp, QTurf turf, float road, float above, float ao, float grassy, float fade);
vec3 qFieldColor(vec2 wp, vec3 ground, float flags, float crop) {
  bool alongX = qBit(flags, 2.0);
  float across = alongX ? wp.y : wp.x;
  float along = alongX ? wp.x : wp.y;
  float row = fract(across * 4.0);
  float ridge = 1.0 - abs(row - 0.5) * 2.0;
  float g = crop / 255.0;
  vec3 soil = mix(qSrgb(vec3(0.47, 0.34, 0.27)), qSrgb(vec3(0.69, 0.53, 0.38)), smoothstep(0.1, 0.8, ridge));
  soil *= 0.92 + 0.12 * qNoise(wp * 6.0);
  // Plants sit on the ridges; shoots are dots that swell into full green rows, then turn gold.
  float plant = fract(along * 7.0 + floor(across * 4.0) * 0.5);
  float dotR = 0.12 + smoothstep(0.05, 0.55, g) * 0.5;
  float dots = 1.0 - smoothstep(dotR - 0.08, dotR, abs(plant - 0.5) * 2.0 * (1.0 - ridge * 0.3));
  float cover = smoothstep(0.05, 0.25, g) * smoothstep(0.15, 0.55, ridge) * mix(dots, 1.0, smoothstep(0.45, 0.7, g));
  vec3 green = qSrgb(vec3(0.53, 0.72, 0.33)) * (0.9 + 0.2 * qNoise(wp * 9.0));
  vec3 gold = qSrgb(vec3(0.95, 0.81, 0.45)) * (0.88 + 0.22 * qNoise(wp * 11.0 + 4.0));
  vec3 crops = mix(green, gold, smoothstep(0.68, 0.9, g));
  // A tall crop closes over its furrows (the standing blades do, kits/fields.ts), with the
  // rows left as a soft shade between the ridges, so a ripe field is one mass, not stripes on soil.
  float closed = smoothstep(0.42, 0.75, g);
  cover = mix(cover, 1.0, closed * 0.85);
  crops *= mix(1.0, 0.8, closed * (1.0 - smoothstep(0.1, 0.7, ridge)));
  return mix(soil, crops, cover);
}


// How much a path or apron wears this fragment (0 to 1), for the puddles and the snow, and
// how much puddle there is (0 to 1), for the roughness.
float gQWalk = 0.0;
float gQPud = 0.0;
// How this fragment shines wet (wet.ts), and the water over it a puddle's edge is worked out from.
float gQGloss = 0.0;
// How much of the sky a puddle here sees past the walls beside it.
float gQOpen = 1.0;
vec3 gQSky = vec3(0.6, 0.7, 0.8);
vec4 qWalkAt(ivec2 t) {
  return floor(texelFetch(uGroundWalk, clamp(t, ivec2(0), ivec2(${N - 1})), 0) * 255.0 + 0.5);
}
// Where a path crosses the edge between two tiles, along it; both tiles ask the same hash.
float qWalkEdge(ivec2 t, int k) {
  vec2 a = vec2(t);
  if (k == 2) a.x -= 1.0;
  else if (k == 3) a.y -= 1.0;
  float h = (k == 0 || k == 2) ? qHash(a + vec2(3.1, 1.7)) : qHash(a + vec2(8.3, 5.9));
  return (h - 0.5) * 0.3;
}
// A worn path: a narrow, slightly winding trodden line from this tile's middle to each edge it
// continues over (the neighbor draws its own half), thinning where it reaches a door.
vec3 qWalkPaint(vec2 wp, vec3 col, vec4 wk, ivec2 ti) {
  vec2 base = vec2(ti) + 0.5;
  vec2 c = base + (vec2(qHash(vec2(ti) + 1.3), qHash(vec2(ti) + 6.1)) - 0.5) * 0.2;
  float strength = wk.a / 255.0;
  float best = 9.0;
  float alpha = 1.0;
  float roadBits = floor(wk.r / 16.0);
  float pathBits = wk.r - roadBits * 16.0;
  for (int k = 0; k < 4; k++) {
    float bit = k == 0 ? 1.0 : k == 1 ? 2.0 : k == 2 ? 4.0 : 8.0;
    bool toPath = qBit(pathBits, bit);
    bool toRoad = qBit(roadBits, bit);
    bool toDoor = int(wk.g + 0.5) == k + 1;
    if (!toPath && !toRoad && !toDoor) continue;
    vec2 d = k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0);
    vec2 e = base + d * (toRoad ? 0.62 : 0.5) + vec2(-d.y, d.x) * qWalkEdge(ti, k);
    vec2 pa = wp - c;
    vec2 ba = e - c;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float halfw = (0.06 + 0.035 * strength) * (toDoor ? mix(1.0, 0.55, h) : 1.0);
    float ed = length(pa - ba * h) - halfw;
    if (ed < best) {
      best = ed;
      alpha = toDoor ? mix(1.0, 0.5, smoothstep(0.3, 1.0, h)) : 1.0;
    }
  }
  best += (qNoise(wp * 9.0) - 0.5) * 0.05 + (qNoise(wp * 3.0) - 0.5) * 0.04;
  float on = 1.0 - smoothstep(-0.015, 0.04, best);
  if (on <= 0.0) return col;
  float core = 1.0 - smoothstep(-0.06, 0.0, best);
  vec3 trod = mix(col * vec3(0.98, 0.94, 0.84), qSrgb(vec3(0.85, 0.74, 0.56)), 0.3 + 0.4 * core);
  trod *= 0.95 + 0.1 * qNoise(wp * 14.0);
  float tufts = smoothstep(0.5, 0.72, qNoise(wp * 10.0 + 3.0)) * (0.55 - 0.3 * core);
  float k = on * alpha;
  gQWalk = max(gQWalk, k);
  return mix(col, mix(trod, col, tufts), k * (0.62 + 0.28 * strength));
}
// A cobble apron at a shop door: a half round of rounded stones set in mortar from the doorstep,
// picked out by the sun, a little smoother and paler where feet cross it.
vec3 qApronPaint(vec2 wp, vec3 col, float rot, float fade) {
  vec2 f = rot < 1.5 ? vec2(0.0, 1.0) : rot < 2.5 ? vec2(-1.0, 0.0) : rot < 3.5 ? vec2(0.0, -1.0) : vec2(1.0, 0.0);
  vec2 q = wp - (floor(wp) + 0.5);
  float lat = dot(q, vec2(-f.y, f.x));
  float out_ = dot(q, f) + 0.5;
  // A small apron (0.38 of a tile), its edge broken and soft, not a slab.
  float sd = length(vec2(lat * 1.1, out_)) - 0.38 + (qNoise(wp * 11.0) - 0.5) * 0.09;
  float on = 1.0 - smoothstep(-0.05, 0.035, sd);
  if (on <= 0.0) return col;
  vec2 u = vec2(lat * 10.0, out_ * 10.0);
  float row = floor(u.y);
  u.x += mod(row, 2.0) * 0.5;
  vec2 cell = vec2(floor(u.x), row) + floor(wp) * 0.37;
  vec2 cf = fract(u) - 0.5;
  float h = qHash(cell + 0.7);
  vec2 qq = abs(cf) - vec2(0.33, 0.33);
  float sds = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - 0.1;
  float stone = 1.0 - smoothstep(-0.03, 0.05, sds);
  vec3 cob = mix(qSrgb(vec3(0.72, 0.68, 0.63)), qSrgb(vec3(0.86, 0.80, 0.71)), h);
  cob = mix(cob, qSrgb(vec3(0.78, 0.66, 0.60)), step(0.84, qHash(cell + 4.1)) * 0.6);
  // Domed, lit from the upper left; the middle is worn smoother and paler.
  cob *= 0.9 + 0.16 * (1.0 - length(cf) * 1.4) + 0.12 * dot(cf, vec2(-0.6, -0.8));
  float wear = (1.0 - smoothstep(0.0, 0.3, abs(lat))) * (1.0 - smoothstep(0.1, 0.7, out_));
  cob *= 1.0 + 0.1 * wear;
  vec3 mortar = mix(qSrgb(vec3(0.60, 0.54, 0.47)), qSrgb(vec3(0.75, 0.67, 0.56)), wear * 0.6);
  vec3 ap = mix(mortar, cob, stone);
  // Far off the stones melt into their average.
  ap = mix(mix(mortar, cob, 0.7), ap, fade);
  // Grass creeps in at the curved edge.
  float tuft = smoothstep(0.6, 0.78, qNoise(wp * 9.0 + 2.0)) * smoothstep(-0.1, 0.0, sd);
  gQWalk = max(gQWalk, on * 0.8);
  return mix(col, mix(ap, col, tuft * 0.6), on * 0.85);
}
// Puddles in the hollows while it rains and the day after (uWet is the rain itself, uPuddle what
// it leaves), none bigger than a tile. Water, not paint. They stand where feet and wheels wore
// the ground down (roads, wheel ruts, paths, worn earth), in the low places of a green, and seldom
// anywhere else in the grass. A puddle is a level sheet over uneven ground, so it dries from its edge
// inward and leaves a dark margin where it was; what it shows is the sky (qPudSheen).
vec3 qPuddles(vec3 col, vec2 wp, float ao, float road, float worn, float hollow, float fade) {
  float wetK = max(uPuddle, smoothstep(0.05, 0.6, uWet)) * (1.0 - uSnow);
  if (wetK < 0.01) return col;
  float basin = qNoise(wp * 1.1 + 41.0) * 0.62 + qNoise(wp * 2.9 + 13.0) * 0.38;
  float low = clamp((1.0 - ao) * 2.2, 0.0, 0.5);
  float tread = max(max(road, gQWalk * 0.8), worn * 0.6);
  float trod = smoothstep(0.1, 0.6, tread);
  // Off the trodden ground only the deepest hollows hold water (a lawn by a wall is not a pond).
  float depth = basin * mix(0.72, 1.0, trod) + low * mix(0.12, 0.26, trod) + trod * 0.2 + gQPave.w * 0.24 + hollow * 0.2 + (qNoise(wp * 6.0) - 0.5) * 0.02;
  float thr = mix(1.06, 0.84, wetK);
  float m = smoothstep(thr, thr + 0.05, depth) * (0.45 + 0.55 * fade);
  // The wet margin: darker earth round the water, wider the further it has dried back.
  float margin = smoothstep(thr - 0.05 - 0.1 * (1.0 - wetK), thr + 0.02, depth) * (1.0 - m);
  col *= 1.0 - 0.24 * margin * (0.4 + 0.6 * trod);
  gQPud = m;
  gQOpen = mix(0.4, 1.0, smoothstep(0.55, 0.95, ao));
  // Through the water: the ground, darker and a touch cooler, deepest in the middle.
  return mix(col, col * mix(vec3(0.62, 0.64, 0.68), vec3(0.4, 0.43, 0.5), smoothstep(thr + 0.02, thr + 0.2, depth)), m);
}

${DROWN_GLSL}
uniform sampler2D uBed;
uniform sampler2D uRipple;

// The stones of a river: a bank's shoal, a bed. \`uv\` in the current's own coordinates or a face's.
vec3 qStones(vec2 uv, vec2 gx, vec2 gy, out float body) {
  vec4 b = textureGrad(uBed, uv, gx, gy);
  body = b.b;
  vec3 stone = mix(qSrgb(vec3(0.68, 0.70, 0.71)), qSrgb(vec3(0.90, 0.80, 0.66)), b.g);
  // Between the stones, sand and grit.
  vec3 sand = qSrgb(vec3(0.83, 0.75, 0.58)) * (0.86 + 0.3 * b.a);
  return mix(sand, stone * 1.12, b.b) * (b.r * 2.0);
}

// How the world point and the place at the water (sh) change across a pixel, worked out once before
// anything branches: a texture read inside a branch has no slopes of its own on some GPUs.
vec3 gQDx, gQDy;
vec2 gQSx, gQSy;
${SNOW_GLSL}
${SNOWFIELD_GLSL}

// The bed under \`d\` of water. Clean gravel on shoals and riffles, sand in the runs, silt where the
// water is slack; weed combed out along the current, thickest in the runs. Then the water over it.
vec3 qBed(vec2 wp, vec3 sh, float d, bool pond) {
  vec2 dx = gQDx.xz;
  vec2 dy = gQDy.xz;
  float body;
  vec3 stones = qStones(wp * 0.5, dx * 0.5, dy * 0.5, body);
  vec4 soft = textureGrad(uBed, wp * 0.11 + 0.3, dx * 0.11, dy * 0.11);
  float kind = sh.z + (soft.a - 0.5) * 0.9;
  vec3 sand = qSrgb(vec3(0.84, 0.76, 0.58)) * (0.84 + 0.34 * soft.a);
  vec3 silt = qSrgb(vec3(0.52, 0.50, 0.36)) * (0.8 + 0.4 * soft.a);
  vec3 col = mix(silt, sand, smoothstep(-0.75, -0.25, kind));
  col = mix(col, stones, smoothstep(-0.3, 0.15, kind) * mix(0.45 + 0.55 * body, 1.0, smoothstep(0.1, 0.6, kind)));
  if (!pond && d > 0.05 && sh.z < 0.8) {
    // Weed: long strands of deep green, each a stroke that swells and tapers, in beds of their own.
    const vec2 LIE = vec2(0.115, 0.42);
    const vec2 BEDS = vec2(0.028, 0.1);
    float strand = textureGrad(uRipple, sh.xy * LIE, gQSx * LIE, gQSy * LIE).b;
    float bed = textureGrad(uRipple, sh.xy * BEDS + 0.37, gQSx * BEDS, gQSy * BEDS).a;
    float weed = smoothstep(0.6, 0.68, strand + (bed - 0.5) * 0.6) * smoothstep(0.05, 0.13, d) * (1.0 - smoothstep(0.35, 0.8, sh.z));
    vec3 green = mix(qSrgb(vec3(0.27, 0.42, 0.20)), qSrgb(vec3(0.50, 0.62, 0.28)), smoothstep(0.66, 0.9, strand));
    col = mix(col, green, weed * 0.85);
  }
  return qDrown(col, d);
}

// A bank: turf grown lush toward the water, bare earth and stones where it is too steep to hold any,
// a beach of gravel on a shoal, and a wet margin at the waterline. \`town\`: dressed stone instead.
vec3 qBank(vec2 wp, vec3 turf, vec3 sh, float above, float town, bool pond) {
  float up = clamp(vQNormal.y, 0.0, 1.0);
  // High and flat enough, it is the meadow as it was painted.
  if (above > 0.5 && up > 0.79) return turf;
  vec3 dw = gQDx;
  vec3 dh = gQDy;
  float n = qNoise(wp * 4.1 + 7.0);
  float n2 = qNoise(wp * 1.3 + 2.0);
  vec3 col = turf;
  float lush = 1.0 - smoothstep(0.05, 0.3 + 0.2 * n2, above);
  col = mix(col, col * vec3(0.72, 0.9, 0.66), lush * 0.75);
  float wild = 1.0 - town;

  // Too steep for turf: the cut face of a bank, in courses of earth and stones, darker toward its foot,
  // grass hanging over its top in tongues.
  // A pond was dug, not cut: its sides have long grassed over.
  float face = pond ? 0.0 : smoothstep(0.32, 0.5, (1.0 - up) + (n - 0.5) * 0.22) * wild;
  if (face > 0.0) {
    vec2 fv = vec2(sh.x, vQWorld.y * 1.35);
    float body;
    vec3 stones = qStones(fv * 0.62, vec2(dw.x + dw.z, dw.y) * 0.62, vec2(dh.x + dh.z, dh.y) * 0.62, body);
    float band = qNoise(vec2(sh.x * 0.8, vQWorld.y * 9.0 + n2 * 1.6));
    vec3 earth = mix(qSrgb(vec3(0.47, 0.34, 0.24)), qSrgb(vec3(0.75, 0.58, 0.40)), smoothstep(0.25, 0.75, band));
    earth *= 0.86 + 0.24 * n;
    float stony = smoothstep(0.52, 0.72, qNoise(vec2(sh.x * 0.45, vQWorld.y * 1.7) + 5.0) + smoothstep(0.7, 1.4, vQWorld.y) * 0.3);
    earth = mix(earth, stones * vec3(0.92, 0.88, 0.84), stony * body * 0.9);
    // Roots, thin and dark, reaching down out of the turf.
    float root = 1.0 - smoothstep(0.03, 0.09, abs(qNoise(vec2(sh.x * 5.0, vQWorld.y * 1.2)) - 0.5));
    earth *= 1.0 - 0.4 * root * smoothstep(0.1, 0.4, above);
    // Moss on what shelter it has.
    earth = mix(earth, qSrgb(vec3(0.47, 0.56, 0.27)), smoothstep(0.55, 0.8, qNoise(vec2(sh.x * 1.7, vQWorld.y * 4.0) + 9.0)) * 0.55);
    // Sand martins' burrows, in towns of their own high in the face: a dark round mouth, its sill worn pale.
    float martins = smoothstep(0.6, 0.66, qNoise(vec2(sh.x * 0.21, 3.3)));
    if (martins > 0.0) {
      vec2 hv = vec2(sh.x * 5.6, (above - 0.24) * 9.0);
      hv.x += 0.5 * mod(floor(hv.y), 2.0);
      vec2 cell = floor(hv);
      vec2 hf = fract(hv) - 0.5 - 0.22 * (vec2(qHash(cell + 1.7), qHash(cell + 8.3)) - 0.5);
      float there = step(0.38, qHash(cell + 4.1)) * step(0.0, hv.y) * step(hv.y, 2.0) * martins;
      float mouth = length(hf * vec2(1.0, 1.25));
      float sill = (1.0 - smoothstep(0.1, 0.3, length((hf + vec2(0.0, 0.34)) * vec2(1.0, 0.7)))) * there;
      earth = mix(earth, qSrgb(vec3(0.83, 0.71, 0.52)), sill * 0.7);
      earth = mix(earth, qSrgb(vec3(0.17, 0.12, 0.10)), (1.0 - smoothstep(0.24, 0.31, mouth)) * there);
    }
    col = mix(col, earth, face);
  }
  // The beach.
  float isle = clamp(sh.z - 1.0, 0.0, 1.0);
  float beach = smoothstep(0.02, 0.3, sh.z + (n2 - 0.5) * 0.3) * (1.0 - smoothstep(0.1, 0.17, above - 0.2 * isle + (n - 0.5) * 0.09)) * wild;
  // An island is gravel all over, green only where grass has got a hold.
  beach *= 1.0 - isle * smoothstep(0.02, 0.08, above) * smoothstep(0.52, 0.66, n2 * 0.6 + n * 0.4);
  if (beach > 0.0) {
    float body;
    vec3 stones = qStones(wp * 0.5, dw.xz * 0.5, dh.xz * 0.5, body);
    col = mix(col, stones * 1.04, beach);
  }
  // The wet margin: whatever is there a shade deeper and richer, its upper edge wandering.
  float wet = 1.0 - smoothstep(0.012, 0.035 + 0.05 * n2, above);
  vec3 soaked = mix(qSrgb(vec3(0.44, 0.38, 0.27)), col, 0.45 + 0.55 * max(beach, town));
  col = mix(col, soaked * vec3(0.66, 0.68, 0.7), wet);
  return col;
}

// The swathes a lawn was cut in, on some greens and not on others. px: a pixel in tiles.
vec3 qLawnOf(vec3 col, vec2 wp, QTurf t, QSward s, float px) {
  float cut = smoothstep(0.42, 0.6, t.broad.a * 0.7 + t.broad.r * 0.3) * s.mown * (1.0 - smoothstep(0.12, 0.3, px));
  if (cut < 0.02) return col;
  float across = (qLieTurn(t.blot, t.broad) * wp).y + (t.blot.b - 0.5) * 0.35;
  return col * (1.0 + 0.075 * sin(across * 7.4) * cut);
}

vec3 qGround(vec3 base) {
  vec2 wp = vQWorld.xz;
  gQDx = dFdx(vQWorld);
  gQDy = dFdy(vQWorld);
  gQSx = dFdx(base.xy);
  gQSy = dFdy(base.xy);
  if (vQSurf < 0.5) {
    // Cliff faces: rock striations and a mossy top edge from the vertex colors.
    float strata = qNoise(vec2((wp.x + wp.y) * 2.3, vQWorld.y * 7.0));
    return base * (0.82 + 0.3 * strata);
  }
  float above = vQWorld.y - ${WATER_Y.toFixed(3)};
  float ao = qGroundAo(wp);
  // At the water the vertex color says where the ground lies there (layers/terrain.ts, shoreData).
  bool shore = vQSurf > 1.5;
  gQWalk = 0.0;
  gQPud = 0.0;
  // Under the water nothing of the meadow's is painted: the bed alone.
  if (shore && above < 0.0) return qBed(wp, base, -above, vQSurf > 2.5) * (0.35 + 0.65 * ao);
  vec4 gc = texture2D(uGroundColor, wp / ${N.toFixed(1)});
  vec3 col = gc.rgb;
  ivec2 ti = ivec2(floor(wp));
  float terrain = qGroundFetch(ti, 1);
  float flags = qGroundFetch(ti, 3);

  // The detail texture: how mown, worn, rich and long-grassed the ground is here; and what covers it.
  float px = length(fwidth(wp));
  float fade = clamp(1.0 - px * 3.0, 0.0, 1.0);
  vec2 mapUv = wp / ${N.toFixed(1)};
  vec4 gd = texture2D(uGroundDetail, mapUv);
  float mown = gd.r;
  float worn = gd.g;
  float soil = gd.b * 2.0 - 1.0;
  bool water = qBit(flags, 1.0);
  bool built = qBit(flags, 4.0);
  // Turf, in the valley and on the hill (rock and mountain are turf with the rock coming up through it).
  bool grassy = terrain < 2.5 || (terrain > 3.5 && terrain < 5.5);
  QTurf turf = qReadTurf(wp, gQDx.xz, gQDy.xz);
  // How near a wall, a fence, a post or a trunk stands (groundPlan.ts); from far off nobody sees what that does.
  float near = px < 0.085 ? qPlanNear(wp, 1.6) * (1.0 - smoothstep(0.055, 0.085, px)) : 0.0;
  float bare = 0.0;
  if (grassy) {
    vec4 cover = texture(uMaps, vec3(mapUv, ${SWARD_LAYER.toFixed(1)}));
    QSward s = qSwardAt(turf, gd, cover);
    qUncut(turf, s, near);
    gQLies = vec3(cover.a * 2.0 - 1.0, (1.0 - s.heath) * (1.0 - s.mown), max(s.heath, s.tall * 0.7));
    // Soil you can see: clover on rich ground, a little bare earth on thin; the tile's tint carries most of it.
    col = mix(col, col * vec3(0.8, 0.93, 0.76), clamp(soil * 1.6 - 0.35, 0.0, 1.0) * 0.5 * smoothstep(0.62, 0.8, turf.blot.a));
    col = mix(col, col * vec3(1.12, 0.98, 0.78), clamp(-soil * 1.6 - 0.35, 0.0, 1.0) * 0.6 * smoothstep(0.5, 0.8, turf.blot.b));
    col = qSwardColor(turf, s, col);
    // The dabs; under long grass its pile, dark between the leaves, and on the short its small tufts.
    col = qDabsOf(turf.fine, turf.laid, col, 1.0 - 0.2 * s.mown);
    if (s.mown > 0.02) col = qLawnOf(col, wp, turf, s, px);
    col *= 1.0 + (turf.fine.b - 0.5) * vec3(0.95, 0.85, 0.6) * s.tall;
    col *= 1.0 + (turf.fine.a - 0.5) * (0.4 + 0.5 * s.heath) * (1.0 - s.tall);
    // Flowers in drifts: the paint of them, where they are too far to stand there themselves. (Not where the
    // town mows: a lawn has its daisies, one by one.)
    vec4 bloom = texture(uMaps, vec3(mapUv, ${FLOWER_LAYER.toFixed(1)}));
    bloom.a *= (1.0 - smoothstep(0.08, 0.45, s.mown)) * (1.0 - 0.5 * uNight);
    float low = (1.0 - smoothstep(0.08, 0.5, s.tall)) * (1.0 - s.heath) * (1.0 - s.wet) * (1.0 - 0.9 * uSnow);
    if (bloom.a > 0.01) col = qInFlower(col, bloom, turf, wp, gQDx.xz, gQDy.xz, distance(cameraPosition, vQWorld));
    if (low > 0.02) qStickers(col, wp, turf.blot, gQDx.xz, gQDy.xz, low, distance(cameraPosition, vQWorld), px);
    // The hill's rock, slab by slab, a pen's line of shade where the turf laps over it.
    vec4 rock = qBareRock(wp, gQDx.xz, gQDy.xz, turf, cover.g);
    bare = rock.a;
    col = mix(col * (1.0 - 1.3 * bare * (1.0 - bare)), rock.rgb, bare);
    col = qByMoon(col, uNight * (1.0 - bare));
  } else {
    col = qDabsOf(turf.fine, turf.laid, col, 0.4);
  }
  float road = qGroundFetch(ti, 0) > 0.5 ? 1.0 : 0.0;
  bool nearRoad = road > 0.5 || qBit(flags, ${NEAR.road.toFixed(1)});
  // Worn earth under benches and seats and in front of doors, ragged at the edge.
  if (worn > 0.02 && !built && !water) {
    float wv = smoothstep(0.3, 0.62, worn + (qNoise(wp * 4.3) - 0.5) * 0.28 + (qNoise(wp * 13.0) - 0.5) * 0.08);
    vec3 earth = qSrgb(vec3(0.83, 0.71, 0.54)) * (0.9 + 0.14 * qNoise(wp * 9.0));
    col = mix(col, earth, wv * 0.8);
  }

  // Leaf litter and twigs under the trees. P3C follow-up: it was whole cells of a 7-a-tile grid on
  // forest-floor tiles, so at the nearest zoom the floor read as a checkerboard of brown squares.
  // Now it follows the crowns' shade (the ground AO, soft across tile borders, out of the mown
  // town), lies in soft patches of two sizes, and its leaves are dabs of their own size, turn and
  // hue inside their cells, so no cell or tile edge shows.
  if (grassy) {
    float under = clamp((1.0 - ao) * 4.0 - 0.3, 0.0, 1.0) * (1.0 - mown);
    if (under > 0.001) {
      float lp = turf.blot.b * 0.65 + turf.blot.a * 0.35;
      float litterK = under * (0.3 + 0.7 * smoothstep(0.38, 0.72, lp));
      col = mix(col, col * vec3(0.96, 0.84, 0.64), litterK * (0.3 + 0.1 * (1.0 - fade)));
      vec2 lg = wp * 3.2;
      vec2 lc = floor(lg);
      vec2 ld = lg - lc - 0.3 - 0.4 * vec2(qHash(lc + 3.3), qHash(lc + 7.7));
      float la = qHash(lc + 1.9) * 3.1416;
      vec2 lr = vec2(cos(la) * ld.x + sin(la) * ld.y, cos(la) * ld.y - sin(la) * ld.x);
      float ls = 0.13 + 0.07 * qHash(lc + 4.4);
      float le = length(lr / vec2(ls, ls * 0.55));
      float leaf = (1.0 - smoothstep(0.7, 1.0, le)) * step(qHash(lc + 9.9), litterK * 0.75) * fade;
      vec3 lcol = mix(qSrgb(vec3(0.55, 0.42, 0.24)), qSrgb(vec3(0.6, 0.37, 0.2)), qHash(lc + 6.2));
      lcol = mix(lcol, qSrgb(vec3(0.44, 0.42, 0.25)), step(0.72, qHash(lc + 2.8)));
      col = mix(col, lcol, leaf * 0.55);
    }
  }

  if (terrain > 6.5 && terrain < 7.5) {
    // Field: furrows and crops, with a grassy margin where the field ends.
    vec3 field = qFieldColor(wp, col, flags, qGroundFetch(ti, 2));
    vec2 f = fract(wp);
    float margin = 1.0;
    if (qGroundFetch(ti + ivec2(1, 0), 1) != 7.0) margin = min(margin, 1.0 - f.x);
    if (qGroundFetch(ti + ivec2(-1, 0), 1) != 7.0) margin = min(margin, f.x);
    if (qGroundFetch(ti + ivec2(0, 1), 1) != 7.0) margin = min(margin, 1.0 - f.y);
    if (qGroundFetch(ti + ivec2(0, -1), 1) != 7.0) margin = min(margin, f.y);
    float inField = smoothstep(0.04, 0.1, margin + (qNoise(wp * 9.0) - 0.5) * 0.06);
    col = mix(col, field, inField);
  }

  if (!water && !built && road < 0.5 && qBit(flags, ${NEAR.wear.toFixed(1)})) col = qTrailPaint(wp, col);
  // Worn paths from the doors to the roads.
  vec4 wk = road > 0.5 || qBit(flags, ${NEAR.walk.toFixed(1)}) ? qWalkAt(ti) : vec4(0.0);
  if (!water && !built && (wk.r + wk.g > 0.5)) col = qWalkPaint(wp, col, wk, ti);
  // Where a road or path is painted (the snow on it is trodden, the rain darkens it more).
  vec3 preRoad = col;
  if (!water && nearRoad) col = qRoadPaint(wp, col);
  road = clamp(length(col - preRoad) * 6.0, 0.0, 1.0);
  // The apron over the doorstep; the trodden snow and the puddles read it too.
  if (!water && !built && wk.b > 0.5) col = qApronPaint(wp, col, wk.b, fade);
  road = max(road, gQWalk * 0.6);

  // Banks: grass down to the water, and a sandy strip at the waterline only where the bank is shingle
  // (a bend's outside, SHINGLE_BIT, blended between tile middles). Where the town reaches the water
  // (its lawns) somebody has pitched the bank with river stones, laid close and rounded, moss in their
  // joints; out in the country it stays earth and sand.
  float town = smoothstep(0.35, 0.8, mown);
  float strip = above < 0.28 ? 1.0 - smoothstep(0.1, 0.22, above + (qNoise(wp * 2.3) - 0.5) * 0.1) : 0.0;
  float edged = strip > 0.0 ? max(qShingle(wp), town) : 0.0;
  if (edged > 0.0) {
    vec3 sandy = qSrgb(vec3(0.89, 0.82, 0.63)) * (0.94 + 0.1 * qNoise(wp * 5.0));
    if (town > 0.01) {
      vec2 bg = wp * 4.4;
      vec2 bb = floor(bg);
      float b1 = 9.0;
      float b2 = 9.0;
      vec2 cell = bb;
      vec2 lean = vec2(0.0);
      for (int j = -1; j <= 1; j++)
        for (int i = -1; i <= 1; i++) {
          vec2 c = bb + vec2(float(i), float(j));
          vec2 o = bg - c - 0.5 - (vec2(qHash(c + 1.7), qHash(c + 6.1)) - 0.5) * 0.66;
          float d2 = dot(o, o);
          if (d2 < b1) { b2 = b1; b1 = d2; cell = c; lean = o; } else b2 = min(b2, d2);
        }
      // The joints melt before they are a pixel wide.
      float joint = mix(smoothstep(0.02, 0.13, sqrt(b2) - sqrt(b1)), 0.85, smoothstep(0.04, 0.14, px));
      vec3 stone = mix(qSrgb(vec3(0.68, 0.66, 0.63)), qSrgb(vec3(0.89, 0.84, 0.73)), qHash(cell + 3.3));
      stone *= 0.92 + 0.2 * clamp(0.5 - dot(lean, vec2(0.6, 0.7)), 0.0, 1.0);
      sandy = mix(sandy, mix(qSrgb(vec3(0.56, 0.57, 0.44)), stone, joint), town);
    }
    col = mix(col, sandy, strip * 0.85 * edged);
  }
  if (shore) col = qBank(wp, col, base, above, town, vQSurf > 2.5);

  // And right at the foot of whatever stands there, the dark line it stands on.
  ao *= 1.0 - 0.36 * smoothstep(0.16, 0.66, near);
  // The ground AO texture, soft pools beside walls, in courtyards and narrow streets, under
  // crowns (gentler under a building's own lot, see groundAo.ts LOT_LIFT).
  if (!water && !built && !(terrain > 6.5 && terrain < 7.5) && above > 0.08)
    col = qPuddles(col, wp, ao, road, worn, max(-gQLies.x, 0.0), fade);
  col *= ao * mix(1.0, 0.97, 1.0 - ao) + (1.0 - ao) * vec3(0.0, 0.004, 0.012);
  return qGroundSeason(col, wp, turf, road, above, ao, grassy ? 1.0 - bare : 0.0, fade);
}

// The season and the weather on the ground. Snow (uSnow, the world env's) is snowfield.ts's; none on the
// water or the wet margin. Rain darkens the ground a little, roads more; heat and drought turn the grass
// to straw.
vec3 qGroundSeason(vec3 col, vec2 wp, QTurf turf, float road, float above, float ao, float grassy, float fade) {
  if (uDry > 0.001 && grassy > 0.5) {
    float patchy = 0.6 + 0.4 * qNoise(wp * 0.6 + 4.0);
    col = mix(col, col * vec3(1.12, 1.0, 0.68), uDry * 0.55 * patchy);
  }
  float damp = max(uWet, uPuddle * 0.45);
  // Wet ground: darker and richer, roads and paths most, and stone shines (wet.ts). In the rain the
  // gutters of a street run.
  if (damp > 0.001) {
    float stone = gQPave.x;
    col = qWetColor(col, damp * (0.35 + 0.5 * max(road, stone)));
    float cob = qNoise(wp * vec2(9.0, 7.0) + 3.0);
    gQGloss = damp * (0.1 + 0.3 * road * (1.0 - stone) + stone * (0.35 + 0.8 * cob)) * (1.0 - gQPud);
    if (uRain > 0.01 && stone > 0.5 && gQPave.y > -0.2) {
      float runs = smoothstep(0.5, 0.72, qNoise(vec2(gQPave.z * 2.3 - uTime * 2.1, gQPave.y * 46.0)));
      float bed = smoothstep(-0.2, -0.17, gQPave.y) * (1.0 - smoothstep(-0.125, -0.108, gQPave.y));
      col = mix(col, gQSky * 0.62, bed * (0.22 + 0.5 * runs) * min(1.0, uRain * 1.4) * fade);
    }
  }
  // Where the snow would drift (walls, hedges, crowns: the ground AO), autumn gathers fallen
  // leaves and spring its petals, as small dabs.
  float shelter = clamp((1.0 - ao) * 4.0, 0.0, 1.0);
  float leafK = uAutumn * (0.35 + 0.65 * clamp(uBare * 1.8, 0.0, 1.0));
  if ((leafK > 0.01 || uBlossom > 0.01) && above > 0.06 && uSnow < 0.9) {
    // Drifts are where the shelter is (walls, hedges, crowns); the noise only breaks them up.
    float drift = smoothstep(0.15, 0.9, shelter * 0.85 + qNoise(wp * 0.8 + 5.0) * 0.28);
    float land = 1.0 - road * 0.8;
    if (leafK > 0.01) {
      vec2 g = wp * 11.0;
      vec2 cell = floor(g);
      vec2 d = fract(g) - (vec2(qHash(cell + 3.3), qHash(cell + 7.7)) * 0.6 + 0.2);
      vec2 r = normalize(vec2(qHash(cell + 1.9) - 0.5, qHash(cell + 5.5) - 0.5) + 0.001);
      float e = length(vec2(dot(d, r), dot(d, vec2(-r.y, r.x))) / vec2(0.22, 0.1));
      // Leaves lie in the drifts; out on open ground only a stray few (an even scatter of
      // dabs over every lawn read as specks of noise from the nearest camera).
      float dab = (1.0 - smoothstep(0.8, 1.0, e)) * step(qHash(cell + 11.0), leafK * (0.012 + 0.75 * drift * drift) * land) * fade;
      float p = qHash(cell + 13.0);
      vec3 lc = p < 0.35 ? qSrgb(vec3(0.80, 0.58, 0.22)) : p < 0.65 ? qSrgb(vec3(0.66, 0.32, 0.15)) : p < 0.85 ? qSrgb(vec3(0.86, 0.70, 0.28)) : qSrgb(vec3(0.45, 0.30, 0.16));
      col = mix(col, col * vec3(1.08, 0.92, 0.72), drift * leafK * 0.22 * (1.0 - fade) * land);
      col = mix(col, lc * (0.92 + 0.16 * qHash(cell + 2.2)), dab * 0.9);
    }
    if (uBlossom > 0.01) {
      vec2 g = wp * 14.0 + 40.0;
      vec2 cell = floor(g);
      vec2 d = fract(g) - (vec2(qHash(cell + 3.9), qHash(cell + 6.3)) * 0.6 + 0.2);
      float e = length(d / vec2(0.15, 0.1));
      // Petals gather under the crowns and against walls (the drift), barely any out on the
      // open grass, and lie a little sunk in it, not as bright specks.
      // In pools, not an even sprinkling (which reads as specks of noise), and only close to.
      float pool = smoothstep(0.56, 0.78, qNoise(wp * 0.7 + 23.0));
      float near = 1.0 - smoothstep(0.004, 0.012, length(fwidth(wp)));
      float dab = (1.0 - smoothstep(0.7, 1.0, e)) * step(qHash(cell + 9.0), uBlossom * 0.3 * drift * drift * pool * land) * near;
      vec3 pc = qHash(cell + 17.0) < 0.6 ? qSrgb(vec3(0.93, 0.79, 0.83)) : qSrgb(vec3(0.94, 0.92, 0.9));
      col = mix(col, pc, dab * 0.75);
    }
  }
  return uSnow < 0.001 ? col : qSnowfield(col, wp, turf, road, above, ao, grassy);
}

vec3 qGlow() {
  vec3 sum = vec3(0.0);
  if (uNight < 0.01) return sum;
#ifdef Q_LIGHT_MAP
  // Every lantern, lit window, oven, fire, festival light and shop front in one read.
  // (The caller's 1.3 times this. 0.8, was 0.65, with V2X's tighter pools: brighter under the
  // lamp, darker between.)
  return qLamp(vQWorld.xz, 0.0) * (uNight * uNight * 1.05);
#else
  // Before V2A (and with ?debug&lights=loop): the 32 pools nearest the view.
  for (int i = 0; i < ${MAX_GROUND_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 l = uLights[i];
    vec3 d = vQWorld - l.xyz;
    float r2 = dot(d.xz, d.xz) + d.y * d.y * 2.0;
    sum += l.w * max(1.0 / (1.0 + r2 * 5.0) - 0.1, 0.0);
  }
  return qSrgb(vec3(1.0, 0.7, 0.4)) * min(sum, vec3(1.2)) * uNight * uNight;
#endif
}

// A puddle's light: the sky that lies in it, by where one looks (its clouds, and the low sun as a spark),
// and a lamp's pool, mirrored warm. Emissive, so the moon never lights it; dark at night but for
// the lamps and the sky's own blue.
vec3 qPudSheen(vec3 n, vec3 view, vec3 glow) {
  if (gQPud <= 0.0) return vec3(0.0);
  vec3 v = normalize(view);
  float ndv = clamp(dot(normalize(n), v), 0.0, 1.0);
  // The look after the water has turned it up: where it meets the sky.
  vec3 toEye = normalize(cameraPosition - vQWorld);
  vec3 r = vec3(-toEye.x, toEye.y, -toEye.z);
  float cloud = smoothstep(0.5, 0.68, qNoise(r.xz / (r.y + 0.3) * 2.6 + vQWorld.xz * 0.06 + 5.0));
  vec3 sky = mix(uSky, uSkyTop, smoothstep(0.05, 0.75, r.y));
  sky = mix(sky, mix(uSky, vec3(1.0), 0.4 * (1.0 - uNight)), cloud * 0.55);
  float sun = smoothstep(0.985, 0.996, dot(r, normalize(uSunDir))) * (1.0 - uNight);
  float sheen = (0.13 + 0.6 * pow(1.0 - ndv, 1.6)) * gQOpen;
  return (sky * sheen * (1.0 - 0.45 * uNight) + uSky * sun * 1.4 + glow * 0.3) * gQPud;
}

// The valley's rim (the sim's ring of mountain tiles and the cliff below it) painted as the foot
// of the horizon's near hills (layers/horizon.ts, the same palette), in woods and grassy clearings,
// so the valley runs on into the hills with no box. Only the raised rim: the river's notch keeps its
// banks. Snow settles on it and its woods warm in autumn, as the horizon's do.
${RIM_WOODS_GLSL}
${CROWNS_GLSL}
vec3 qRim(vec3 col) {
  vec2 wp = vQWorld.xz;
  float e = min(min(wp.x, wp.y), min(${N.toFixed(1)} - wp.x, ${N.toFixed(1)} - wp.y));
  if (e > 10.0) return col;
  // The painted edge wanders a few tiles either side of the cliff, so it never runs as a ruled line.
  float reach = 4.0 + 3.5 * qNoise(wp * 0.11 + 1.3);
  // The rim is drawn as a slope from the valley (surface.ts rimLevel), so it is painted down to
  // the foot; only the river's gorge keeps its banks (below about level 2).
  float k = (1.0 - smoothstep(reach, reach + 2.5, e)) * smoothstep(0.7, 1.4, vQWorld.y);
  if (k < 0.001) return col;
  // The country's own grass (layers/horizon.ts starts in the same washes), with ragged woods.
  float woods = qRimWoods(wp, -e);
  QTurf t = qReadTurf(wp, gQDx.xz, gQDy.xz);
  vec3 grass = qDabsOf(t.fine, t.laid, qWashOf(t.blot, t.broad, qSrgb(${glslColor(palette.horizonNear)}), 0.0), 1.0);
  vec3 leaf = qGrove(qSrgb(${glslColor(palette.horizonWoods)}), t.blot, t.broad);
  vec3 fall = mix(qSrgb(vec3(0.85, 0.58, 0.25)), qSrgb(vec3(0.72, 0.36, 0.22)), t.blot.g);
  leaf = mix(leaf, fall, uAutumn * 0.85);
  leaf = mix(leaf, qSrgb(vec3(0.55, 0.46, 0.45)), uBare * 0.95);
  vec3 up = normalize(cross(gQDy, gQDx));
  up *= sign(up.y);
  vec3 white = qSnowOn(up, uSunDir.xz, t);
  vec3 ray = cameraPosition - vQWorld;
  float px = length(gQDx) + length(gQDy);
  vec4 crowns = qCrowns(qCrownAt(wp, vQWorld.y, up), woods, leaf, normalize(ray.xz), uSunDir.xz, px, length(ray), t.fine, white, uSnow, uBare);
  grass = qOldGrass(grass, t.blot, t.laid, uBare);
  vec3 hill = mix(mix(grass, white, uSnow * 0.95), crowns.rgb, crowns.a);
  return mix(col, qByMoon(hill, uNight * (1.0 - uSnow)), k);
}
`;

/**
 * The ground material: matte (Lambert, as the country beyond is: the ground is every pixel, and nothing on
 * it shines but a puddle, which carries its own light) with the ground painting injected.
 * Vertices with `gsurf` 1 are painted from the ground textures; 0 (cliff faces) keep vertex color.
 */
export function createGroundMaterial(tex: GroundTextures, env: WorldEnv): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  // The ground's snow is the world env's (the same object as the kit material's), so roofs
  // and the ground settle and melt together.
  const snow = env.snow;
  m.userData.snow = snow;
  // The light map in place of the 32-light loop, unless ?debug&lights=loop keeps the loop.
  const map = !LIGHT_LOOP;
  if (map) m.defines = { ...m.defines, Q_LIGHT_MAP: '' };
  m.onBeforeCompile = (shader) => {
    if (map) Object.assign(shader.uniforms, lightMapUniforms(env));
    Object.assign(shader.uniforms, {
      uGroundColor: { value: tex.color },
      uGroundData: { value: tex.data },
      uGroundDetail: { value: tex.detail },
      uGroundWalk: { value: tex.walk },
      uPuddle: tex.puddle,
      uBlossom: env.blossom,
      uGroundAo: groundAoFor(env),
      uPlan: planFor(env),
      ...stickersFor(env),
      uMaps: { value: tex.maps },
      ...meadowPaint(),
      ...turfUniforms(env),
      uBed: { value: riverSheets().bed },
      uRipple: { value: riverSheets().ripple },
      uSnow: snow,
      uSnowLie: SNOW_LIE,
      uSunDir: env.sunDir,
      uWet: env.wet,
      uRain: env.rainfall,
      uSky: env.sky,
      uSkyTop: env.skyTop,
      uDry: env.dry,
      uTime: env.staticTime,
      uNight: env.night,
      uLights: env.lights,
      uLightCount: env.lightCount,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float gsurf;\nvarying float vQSurf;\nvarying vec3 vQNormal;\nvarying vec3 vQWorld;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvQWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvQSurf = gsurf;\nvQNormal = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform sampler2D uGroundColor;',
          'uniform sampler2D uGroundData;',
          'uniform sampler2D uGroundDetail;',
          'uniform sampler2D uGroundWalk;',
          'uniform float uPuddle;',
          'uniform float uBlossom;',
          'precision highp sampler2DArray;',
          'uniform sampler2DArray uMaps;',
          'uniform float uSnow;',
          'uniform vec3 uSunDir;',
          'uniform float uWet;',
          'uniform float uRain;',
          'uniform vec3 uSky;',
          'uniform vec3 uSkyTop;',
          'uniform float uDry;',
          'uniform float uTime;',
          'uniform float uNight;',
          `uniform vec4 uLights[${MAX_GROUND_LIGHTS}];`,
          'uniform int uLightCount;',
          'varying float vQSurf;',
          'varying vec3 vQNormal;',
          'varying vec3 vQWorld;',
          map ? LIGHT_MAP_GLSL : '',
          NOISE_GLSL,
          WET_GLSL,
          WASH_GLSL,
          TURF_GLSL,
          STONE_GLSL,
          GROUND_HELPERS,
          GROUND_AO_GLSL,
          PLAN_GLSL,
          STICKER_GLSL,
          ROAD_GLSL,
          GROUND_FRAGMENT,
        ].join('\n'),
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n#ifdef USE_FOG\ngQSky = fogColor;\n#endif\ndiffuseColor.rgb = qRim(qGround(diffuseColor.rgb));',
      )
      .replace(
        '#include <emissivemap_fragment>',
        map
          ? // V2A, V2X: on a warm grey albedo (qLampAlbedo: a painter's amber pool on green grass,
            // not an olive one), and a breath of warm air over the pool.
            // A puddle holds the sky and the lamps (qPudSheen).
            '#include <emissivemap_fragment>\nqGloss = gQGloss;\n{ vec3 qG = qGlow(); totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qG * 1.3 + qG * 0.035 + qPudSheen(normal, vViewPosition, qG); }'
          : '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * qGlow() * 1.3 + qPudSheen(normal, vViewPosition, qGlow());',
      );
  };
  m.customProgramCacheKey = () => (map ? 'qoti-ground-lightmap' : 'qoti-ground');
  return m;
}
