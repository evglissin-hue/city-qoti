import { content } from '@qoti/content';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, Terrain } from '@qoti/sim';
import {
  BufferAttribute,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { shingleAt } from '../banks';
import { ChunkDirt } from '../chunkDirt';
import { fpToWorld, hash2 } from '../coords';
import { createWorldEnv, MAX_GROUND_LIGHTS, NOISE_GLSL, type WorldEnv } from '../env';
import { GroundTextures } from '../ground';
import { GROUND_AO_GLSL, groundAoFor } from '../groundAo';
import { groundTexturesFor } from '../groundRead';
import { NEAR_GLSL } from '../nearDetail';
import { nearUniforms, nearView, updateNear, type NearUniforms } from '../nearUniforms';
import { LAMP_ALBEDO_GLSL, LIGHT_LOOP, LIGHT_MAP_GLSL, lightMapUniforms } from '../lightMap';
import { SurfaceTiles, tileSurfaceY, WATER_Y } from '../surface';
import { WASH_GLSL } from '../washes';
import { pressedTiles } from '../wildsSigns';
import { WIND_GLSL, windUniforms } from '../wind';
import type { LayerContext, RenderLayer } from './types';
import { BEND_UNIT } from './roads';

/**
 * The meadow carpet: soft grass blades over grass and meadow terrain round the view's focus,
 * within the preset's reach (`env.meadowCarpet`, none on Low). One instanced draw: the shared patch
 * is one tile's 50 blades (a triangle each) and each open tile is an instance, so the vertex shader
 * builds every blade from the painted ground's textures (color, lawn and meadow amounts, flags)
 * and the tile's corner heights. The blades take the ground's color and its low-frequency looks,
 * so the carpet and the painted ground read as one mass, and fade into the ground with distance.
 *
 * The CPU keeps one small instance array per chunk (16 x 16 tiles) and concatenates those near the
 * view into the instance buffer (a refill). A static layer: a refill is a static-layer event, and a
 * resting view stays on idle frames. It never casts shadows.
 */

/** Blades in a tile's patch: a jittered 7 x 7 grid and one more. */
export const BLADES_PER_TILE = 50;
/** Floats an instance holds: aTile (x, z, center height, spare) and aHeights (four corners). */
export const FLOATS_PER_TILE = 8;
/** The instance buffer holds the tiles within this many times the reach of the fill center. */
export const FILL_MARGIN = 1.25;
/** Past this camera distance from the focus the carpet is hidden (the zoom fade ends at 150). */
export const HIDE_DISTANCE = 150;
/** Frames the focus must hold still before the view counts as at rest. */
export const REST_FRAMES = 12;
/** Chunk rebuilds a frame. */
const CHUNKS_PER_FRAME = 2;

/** One tile's blades: 50 triangles, three vertices each, roots on a jittered grid over [0, 1)^2. */
export function bladePatchGeometry(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const n = BLADES_PER_TILE * 3;
  const position = new Float32Array(n * 3);
  const blade = new Float32Array(n * 4);
  const corner = new Float32Array(n);
  for (let b = 0; b < BLADES_PER_TILE; b++) {
    let u: number;
    let v: number;
    if (b < 49) {
      const i = b % 7;
      const j = Math.floor(b / 7);
      u = (i + 0.12 + hash2(i, j, 301) * 0.76) / 7;
      v = (j + 0.12 + hash2(i, j, 302) * 0.76) / 7;
    } else {
      u = 0.1 + hash2(7, 7, 303) * 0.8;
      v = 0.1 + hash2(7, 7, 304) * 0.8;
    }
    const r1 = hash2(b, 3, 305);
    const r2 = hash2(b, 4, 306);
    for (let k = 0; k < 3; k++) {
      const o = b * 3 + k;
      blade.set([u, v, r1, r2], o * 4);
      corner[o] = k;
    }
  }
  g.setAttribute('position', new BufferAttribute(position, 3));
  // A normal attribute, though the vertex shader sets the ground's: without one three compiles the
  // material flat shaded and lights each blade by its own facet, which read as dark stipple.
  const normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) normal[i * 3 + 1] = 1;
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('aBlade', new BufferAttribute(blade, 4));
  g.setAttribute('aCorner', new BufferAttribute(corner, 1));
  return g;
}

/** The fine things a tile's near patch holds (blades, seed heads, flowers, clover), by rank. */
export const NEAR_PER_TILE = 240;
/** Triangles each takes: a blade is a strip of three (foot, middle, tip); a flower's disc the same five points. */
export const NEAR_TRIANGLES = 3;

/**
 * The near patch: one tile's fine things for the near disc (`render/nearDetail.ts`), each a strip
 * of five points the vertex shader shapes into a curved blade, a seed head on its stalk, or a small
 * disc (a flower, a clover leaf) by the ground it stands on. They are ordered by rank on a
 * low-discrepancy sequence, so any first share of them covers the tile evenly: the layer draws only
 * the share the camera's distance can show, and the shader grows each in by its rank.
 */
export function nearPatchGeometry(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const n = NEAR_PER_TILE * 5;
  const blade = new Float32Array(n * 4);
  const corner = new Float32Array(n);
  const rank = new Float32Array(n * 2);
  const index = new Uint16Array(NEAR_PER_TILE * NEAR_TRIANGLES * 3);
  for (let e = 0; e < NEAR_PER_TILE; e++) {
    // The R2 sequence: every prefix is spread evenly over the tile.
    const u = (0.5 + (e + 1) * 0.7548776662466927) % 1;
    const v = (0.5 + (e + 1) * 0.5698402909980532) % 1;
    const r1 = hash2(e, 5, 311);
    const r2 = hash2(e, 6, 312);
    const kind = hash2(e, 7, 313);
    for (let k = 0; k < 5; k++) {
      const o = e * 5 + k;
      blade.set([u, v, r1, r2], o * 4);
      corner[o] = k;
      rank[o * 2] = (e + 0.5) / NEAR_PER_TILE;
      rank[o * 2 + 1] = kind;
    }
    index.set(
      [e * 5, e * 5 + 1, e * 5 + 2, e * 5 + 1, e * 5 + 3, e * 5 + 2, e * 5 + 2, e * 5 + 3, e * 5 + 4],
      e * 9,
    );
  }
  const normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) normal[i * 3 + 1] = 1;
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('aBlade', new BufferAttribute(blade, 4));
  g.setAttribute('aCorner', new BufferAttribute(corner, 1));
  g.setAttribute('aRank', new BufferAttribute(rank, 2));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/**
 * True when a tile carries the carpet: grass, meadow or a grassy bank, no water, nothing built on it, and no road
 * wider than a lane. P5C the verge: a path or a lane is painted narrower than its tile, so its tile
 * keeps the carpet and the shader clears the blades off the trodden middle (`qBlade`); before, the
 * path lay in a bald strip a tile and a half wide. A street's kerbs fill its tile: no carpet there.
 */
export function keepsTile(layers: Mirror['layers'], i: number, floor?: ReadonlySet<number>): boolean {
  const t = layers.terrain[i]!;
  return (
    (t === Terrain.grass ||
      t === Terrain.meadow ||
      // A river's sandy bank is painted as grass down to the water, so it grows the carpet
      // too (before, a bank lay smooth and bare beside the meadow); only its shingle stays clear.
      (t === Terrain.sand && !shingleAt(layers.water, i % MAP_SIZE, Math.floor(i / MAP_SIZE)))) &&
    layers.road[i]! <= VERGE_ROAD_MAX &&
    !layers.water[i] &&
    !layers.occupant[i] &&
    !floor?.has(i)
  );
}

/** P5H's floored pieces reach this much past their collision radius (their art was grown to fit folk). */
export const FLOOR_REACH = 1.3;
export const FLOOR_PAD = 0.3;

/**
 * The master's merge: the tiles a floored piece covers (a gazebo's deck, a picnic blanket, a
 * duck pond, a garden bridge: decor tagged 'floor'). The carpet stops there, so no blade stands up
 * through a floor; a tile counts when its middle is inside the piece's reach.
 */
export function flooredTiles(decor: Iterable<{ def: string; fx: number; fz: number }>): Set<number> {
  const out = new Set<number>();
  for (const d of decor) {
    const def = content.decorById.get(d.def);
    if (!def?.tags?.includes('floor')) continue;
    const r = (def.radius / 256) * FLOOR_REACH + FLOOR_PAD;
    const cx = fpToWorld(d.fx);
    const cz = fpToWorld(d.fz);
    for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(MAP_SIZE - 1, Math.floor(cz + r)); z++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(MAP_SIZE - 1, Math.floor(cx + r)); x++) {
        const dx = x + 0.5 - cx;
        const dz = z + 0.5 - cz;
        if (dx * dx + dz * dz <= r * r) out.add(z * MAP_SIZE + x);
      }
  }
  return out;
}

/** The widest road kind whose tile keeps a grass verge (Road.lane; a path is 1). */
export const VERGE_ROAD_MAX = 2;
/** Half a path's and a lane's painted width (`qRoadHalf`, layers/roads.ts). */
export const VERGE_HALF = [0.21, 0.33] as const;

/**
 * How tall the verge lets a blade stand (0 on the path, 1 a fifth of a tile off its edge), as
 * the shader works it out: `q` is the blade's root from the tile's middle, `half` the painted half
 * width, and `joins` the sides (+x, -x, +z, -z) the path runs on to.
 */
export function vergeAmount(
  qx: number,
  qz: number,
  half: number,
  joins: readonly boolean[],
  bend = 0,
): number {
  let d = Math.hypot(qx, qz);
  if (bend > 0) {
    // A bend's arc (roadShape): radius half a tile about the corner of the sides it joins.
    const sx = (bend - 1) % 2 === 1 ? 1 : -1;
    const sz = bend - 1 > 1.5 ? 1 : -1;
    const wx = qx - 0.5 * sx;
    const wz = qz - 0.5 * sz;
    const al = Math.atan2(Math.max(-wx * sx, 0), Math.max(-wz * sz, 0));
    d = Math.hypot(wx + 0.5 * sx * Math.sin(al), wz + 0.5 * sz * Math.cos(al));
    joins = [false, false, false, false];
  }
  const sides = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  sides.forEach(([bx, bz], s) => {
    if (!joins[s]) return;
    const t = Math.min(1, Math.max(0, qx * bx + qz * bz));
    d = Math.min(d, Math.hypot(qx - bx * t, qz - bz * t));
  });
  const k = Math.min(1, Math.max(0, (d - half - 0.03) / 0.19));
  return k * k * (3 - 2 * k);
}

export interface MeadowChunk {
  /** FLOATS_PER_TILE floats a kept tile. */
  data: Float32Array;
  count: number;
}

const MAX_CHUNK_FLOATS = CHUNK_SIZE * CHUNK_SIZE * FLOATS_PER_TILE;

/** The instance data of a chunk's open tiles: tile, center height and the four corner heights. */
export function buildMeadowChunk(
  tiles: SurfaceTiles,
  mirror: Mirror,
  cx: number,
  cz: number,
  floor?: ReadonlySet<number>,
): MeadowChunk {
  const L = mirror.layers;
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const out = new Float32Array(MAX_CHUNK_FLOATS);
  let n = 0;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (!keepsTile(L, z * MAP_SIZE + x, floor)) continue;
      const o = n * FLOATS_PER_TILE;
      out[o] = x;
      out[o + 1] = z;
      // The ground as the tile itself draws it (so a cliff's far side does not lift the blades).
      out[o + 2] = tileSurfaceY(tiles, x, z, x + 0.5, z + 0.5);
      // Which sides border a tile without carpet (a lot, a road, water): blades shrink toward them,
      // so the carpet's edge is soft, never a tile's square. The river's bank goes on over its tiles, and
      // the waterside carries the turf on from there (layers/waterside.ts).
      const open = (tx: number, tz: number): boolean =>
        keepsTile(L, tz * MAP_SIZE + tx, floor) || tiles.kind(tx, tz) === 1;
      let edges = 0;
      if (x === 0 || !open(x - 1, z)) edges |= 1;
      if (x === MAP_SIZE - 1 || !open(x + 1, z)) edges |= 2;
      if (z === 0 || !open(x, z - 1)) edges |= 4;
      if (z === MAP_SIZE - 1 || !open(x, z + 1)) edges |= 8;
      out[o + 3] = edges;
      out[o + 4] = tileSurfaceY(tiles, x, z, x, z);
      out[o + 5] = tileSurfaceY(tiles, x, z, x + 1, z);
      out[o + 6] = tileSurfaceY(tiles, x, z, x, z + 1);
      out[o + 7] = tileSurfaceY(tiles, x, z, x + 1, z + 1);
      n++;
    }
  }
  tiles.uncache();
  return { data: out.subarray(0, n * FLOATS_PER_TILE), count: n };
}

/** Concatenates the cached chunks' tiles within `radius` of (fx, fz) into `out` (grown by the caller). */
export function selectFill(
  chunks: ReadonlyMap<number, MeadowChunk>,
  fx: number,
  fz: number,
  radius: number,
  out: Float32Array,
): number {
  const r2 = radius * radius;
  const c0 = Math.max(0, Math.floor((fx - radius) / CHUNK_SIZE));
  const c1 = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((fx + radius) / CHUNK_SIZE));
  const d0 = Math.max(0, Math.floor((fz - radius) / CHUNK_SIZE));
  const d1 = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((fz + radius) / CHUNK_SIZE));
  let n = 0;
  for (let cz = d0; cz <= d1; cz++) {
    for (let cx = c0; cx <= c1; cx++) {
      const c = chunks.get(cz * CHUNKS_PER_SIDE + cx);
      if (!c) continue;
      const data = c.data;
      for (let t = 0; t < c.count; t++) {
        const o = t * FLOATS_PER_TILE;
        const dx = data[o]! + 0.5 - fx;
        const dz = data[o + 1]! + 0.5 - fz;
        if (dx * dx + dz * dz > r2) continue;
        if (n + FLOATS_PER_TILE > out.length) return -1;
        out.set(data.subarray(o, o + FLOATS_PER_TILE), n);
        n += FLOATS_PER_TILE;
      }
    }
  }
  return n / FLOATS_PER_TILE;
}

/** Whether a chunk's square comes within `radius` of a point (tiles). */
export function chunkNear(chunk: number, fx: number, fz: number, radius: number): boolean {
  const x0 = (chunk % CHUNKS_PER_SIDE) * CHUNK_SIZE;
  const z0 = Math.floor(chunk / CHUNKS_PER_SIDE) * CHUNK_SIZE;
  const dx = Math.max(x0 - fx, 0, fx - (x0 + CHUNK_SIZE));
  const dz = Math.max(z0 - fz, 0, fz - (z0 + CHUNK_SIZE));
  return dx * dx + dz * dz <= radius * radius;
}

/**
 * When the instance buffer is refilled round the focus. Moving (the focus changed within the last
 * REST_FRAMES frames): only when it has drifted more than a quarter of the reach from the fill's
 * center, so the margin (FILL_MARGIN - 1) always covers the drift. At rest: when it differs from
 * the center by more than a tile. Always when nothing is filled yet or the reach changed.
 */
export class FillRule {
  centerX = NaN;
  centerZ = NaN;
  reach = -1;
  private lastX = NaN;
  private lastZ = NaN;
  private idle = 0;

  /** Whether the last fill was a moving one, with the margin round the reach. */
  wide = false;

  /** True once the focus has held still for REST_FRAMES frames. */
  get resting(): boolean {
    return this.idle >= REST_FRAMES;
  }

  /** Call once a frame with the focus; true when a refill is due. */
  due(fx: number, fz: number, reach: number): boolean {
    if (Math.abs(fx - this.lastX) > 0.01 || Math.abs(fz - this.lastZ) > 0.01 || Number.isNaN(this.lastX)) {
      this.idle = 0;
      this.lastX = fx;
      this.lastZ = fz;
    } else this.idle++;
    if (reach <= 0) return false;
    if (reach !== this.reach || Number.isNaN(this.centerX)) return true;
    const d = Math.hypot(fx - this.centerX, fz - this.centerZ);
    // At rest the fill trims to the reach itself (the margin's ring is all faded blades).
    return this.idle < REST_FRAMES ? d > reach / 4 : d > 1 || this.wide;
  }

  filled(fx: number, fz: number, reach: number): void {
    this.centerX = fx;
    this.centerZ = fz;
    this.reach = reach;
    this.wide = !this.resting;
  }

  /** The radius a fill now takes: the reach at rest, with the moving margin otherwise. */
  radius(reach: number): number {
    return this.resting ? reach : reach * FILL_MARGIN;
  }

  /** Forgets the fill (the carpet was hidden): the next visible frame refills. */
  reset(): void {
    this.centerX = NaN;
    this.reach = -1;
  }
}

// ---------------------------------------------------------------------------------------------
// Shaders

const N = MAP_SIZE.toFixed(1);

const VERTEX_PARS = /* glsl */ `
attribute vec4 aBlade;
attribute float aCorner;
attribute vec4 aTile;
attribute vec4 aHeights;
uniform sampler2D uGroundColor;
uniform sampler2D uGroundData;
uniform sampler2D uGroundDetail;
uniform vec3 uFocus;
uniform float uReach;
uniform float uTime;
uniform float uNight;
uniform float uAutumn;
uniform float uBare;
uniform float uSnow;
uniform float uDry;
uniform float uStorm;
uniform vec4 uLights[${MAX_GROUND_LIGHTS}];
uniform int uLightCount;
varying vec3 vQColor;
varying vec3 vQGlow;
varying vec2 vQXZ;
// A flowering blade's head (rgb, and a 1 when it flowers) and how far up the blade a fragment is.
varying vec4 vQHead;
varying float vQTip;
#ifdef Q_NEAR
// The near patch: a thing's rank and the roll that picks its kind; a disc's own plane (xy) and
// what it is (z: 1 a flower, 2 a clover leaf, 0 a blade).
attribute vec2 aRank;
varying vec3 vQDisc;
#endif
${NOISE_GLSL}
${WASH_GLSL}
${NEAR_GLSL}
${GROUND_AO_GLSL}
${LIGHT_MAP_GLSL}
${WIND_GLSL}

// The ground between the tile's four corners: four triangles round its center (the drawn mesh's
// cells), as the height at (u, v) and the slope there.
float qTileHeight(vec2 uv, out vec2 grad) {
  float hc = aTile.z;
  vec2 d = uv - 0.5;
  float ha;
  float hb;
  if (abs(d.x) > abs(d.y)) {
    if (d.x > 0.0) { ha = aHeights.y; hb = aHeights.w; } else { ha = aHeights.x; hb = aHeights.z; }
    float mid = 0.5 * (ha + hb);
    float s = d.x > 0.0 ? 2.0 : -2.0;
    grad = vec2(s * (mid - hc), hb - ha);
    return hc + abs(d.x) * 2.0 * (mid - hc) + d.y * (hb - ha);
  }
  if (d.y > 0.0) { ha = aHeights.z; hb = aHeights.w; } else { ha = aHeights.x; hb = aHeights.y; }
  float mid = 0.5 * (ha + hb);
  float s = d.y > 0.0 ? 2.0 : -2.0;
  grad = vec2(hb - ha, s * (mid - hc));
  return hc + abs(d.y) * 2.0 * (mid - hc) + d.x * (hb - ha);
}

float qGlowSum(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < ${MAX_GROUND_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 l = uLights[i];
    vec3 d = p - l.xyz;
    float r2 = dot(d.xz, d.xz) + d.y * d.y * 2.0;
    sum += l.w * max(1.0 / (1.0 + r2 * 5.0) - 0.1, 0.0);
  }
  return sum;
}

// One blade (one triangle): its position, the ground's normal, color and night glow. A blade whose
// root is not open grass, or that has faded or been flattened away, collapses to a point.
void qBlade(out vec3 pos, out vec3 nrm, out vec3 col, out vec3 glow, out vec2 xz) {
  vQHead = vec4(0.0);
#ifdef Q_NEAR
  // The strip's five points: the foot's two, the middle's two, the tip.
  float qT = aCorner < 1.5 ? 0.0 : aCorner < 3.5 ? 0.55 : 1.0;
  float qSide = aCorner > 3.5 ? 0.0 : mod(aCorner, 2.0) < 0.5 ? -1.0 : 1.0;
  vQTip = qT;
  vQDisc = vec3(0.0);
#else
  vQTip = aCorner > 1.5 ? 1.0 : 0.0;
#endif
  vec2 shift = vec2(qHash(aTile.xy * 1.31), qHash(aTile.yx * 0.77 + 3.7));
  vec2 uv = fract(aBlade.xy + shift);
  vec2 root = aTile.xy + uv;
  xz = root;
  vec2 grad;
  float gy = qTileHeight(uv, grad);
  // The foot sinks just enough to hide the four-triangle height's error on a slope (a short lawn
  // blade buried 0.03 deep lost half of itself).
  pos = vec3(root.x, gy - 0.008 - 0.05 * min(1.0, length(grad)), root.y);
  nrm = normalize(vec3(-grad.x, 1.0, -grad.y));
  col = vec3(0.0);
  glow = vec3(0.0);
  // How much near detail this root carries (render/nearDetail.ts): a fine thing grows in by
  // its rank, and the carpet's own broad blades slim down as the fine ones come up among them.
  float nearK = qNearAmount(vec3(root.x, gy, root.y));
#ifdef Q_NEAR
  float qGrow = qNearGrow(aRank.x, nearK);
  if (qGrow < 0.02) return;
#endif

  ivec2 ti = ivec2(aTile.xy);
  vec4 dat = texelFetch(uGroundData, ti, 0);
  float terr = floor(dat.g * 255.0 + 0.5);
  float road = floor(dat.r * 255.0 + 0.5);
  float flags = floor(dat.a * 255.0 + 0.5);
  bool blocked = terr > 1.5 || road > ${VERGE_ROAD_MAX.toFixed(1)} || mod(flags, 2.0) >= 1.0 || mod(floor(flags / 4.0), 2.0) >= 1.0;
  if (blocked) return;
  // The verge: on a path's or a lane's own tile the blades stand outside the trodden band
  // (the tile's middle and the runs to the sides the road goes on, or a door's walk comes in),
  // short at its edge and full a fifth of a tile out (vergeAmount is the same sum on the CPU).
  float verge = 1.0;
  if (road > 0.5) {
    float pathHalf = road < 1.5 ? ${VERGE_HALF[0].toFixed(2)} : ${VERGE_HALF[1].toFixed(2)};
    vec2 q = uv - 0.5;
    float dmin = length(q);
    // A bend (roadShape, layers/roads.ts) is a quarter circle of radius half a tile about the
    // corner between the two sides it joins, so the blades keep off the arc, not the square.
    float bendCode = mod(floor(flags / ${BEND_UNIT.toFixed(1)}), 8.0);
    if (bendCode > 0.5) {
      float bc = bendCode - 1.0;
      vec2 bs = vec2(mod(bc, 2.0) > 0.5 ? 1.0 : -1.0, bc > 1.5 ? 1.0 : -1.0);
      vec2 w = q - 0.5 * bs;
      float al = atan(max(-w.x * bs.x, 0.0), max(-w.y * bs.y, 0.0));
      dmin = length(w + 0.5 * vec2(bs.x * sin(al), bs.y * cos(al)));
    }
    for (int s = 0; s < 4; s++) {
      ivec2 o = s == 0 ? ivec2(1, 0) : s == 1 ? ivec2(-1, 0) : s == 2 ? ivec2(0, 1) : ivec2(0, -1);
      float kn = floor(texelFetch(uGroundData, ti + o, 0).r * 255.0 + 0.5);
      bool joins = kn > 0.5 && kn < 15.5 && bendCode < 0.5;
      if (kn > 15.5) {
        float fr = kn - 16.0;
        ivec2 f = fr < 0.5 ? ivec2(0, 1) : fr < 1.5 ? ivec2(-1, 0) : fr < 2.5 ? ivec2(0, -1) : ivec2(1, 0);
        joins = f == -o;
      }
      if (!joins) continue;
      vec2 b = vec2(o);
      dmin = min(dmin, length(q - b * clamp(dot(q, b), 0.0, 1.0)));
    }
    verge = smoothstep(pathHalf + 0.03, pathHalf + 0.22, dmin);
    if (verge < 0.02) return;
  }

  vec2 mapUv = root / ${N};
  vec4 gd = textureLod(uGroundDetail, mapUv, 0.0);
  float mown = gd.r;
  float meadowK = gd.a;
  float r1 = fract(aBlade.z + qHash(aTile.xy * 2.3 + aBlade.xy * 5.0));
  float r2 = fract(aBlade.w + qHash(aTile.yx * 1.9 + 7.3));
#ifdef Q_NEAR
  // Grass grows in tufts: each fine thing is drawn in toward the nearest tuft's heart (six a tile's
  // side, each a little off its place) and its blades fan out from it, taller at the heart. An even
  // scatter of single upright blades reads as stubble; a mown lawn stays level.
  vec2 qCell = floor(uv * 6.0);
  vec2 qCid = aTile.xy * 6.0 + qCell;
  vec2 qHeart = (qCell + 0.5 + (vec2(qHash(qCid * 0.37 + 1.1), qHash(qCid.yx * 0.53 + 4.7)) - 0.5) * 0.7) / 6.0;
  vec2 qOut = (uv - qHeart) * 6.0;
  // Long meadow grass keeps its combed flow, with only a hint of the tuft.
  float qTuft = 0.66 * (1.0 - mown) * (1.0 - 0.78 * meadowK);
  uv = mix(uv, qHeart, qTuft);
  root = aTile.xy + uv;
  xz = root;
  gy = qTileHeight(uv, grad);
  pos = vec3(root.x, gy - 0.008 - 0.05 * min(1.0, length(grad)), root.y);
  nrm = normalize(vec3(-grad.x, 1.0, -grad.y));
#endif
  float h = mix(mix(0.13, 0.30, meadowK), 0.07, mown) * (0.7 + 0.6 * r1);
  vec4 gc = textureLod(uGroundColor, mapUv, 0.0);
  float growing = (1.0 - uAutumn) * (1.0 - uBare);
#ifdef Q_NEAR
  // The near grass stands in soft clumps with thin places between, never an even pile; a mown lawn
  // stays short and level, and the trodden edge of a path is sparse.
  float clump = qNoise(root * 1.7 + 11.0) * 0.62 + qNoise(root * 4.9 + 2.0) * 0.38;
  float roll = qHash(root * 37.1 + 0.7);
  if (roll > mix(0.2 + 1.25 * clump, 1.0, mown * 0.85) || roll > verge * 1.2) return;
  // Short rough grass stands a touch taller close to, so the ground at the feet is grass, not paint.
  h *= mix(0.55 + 0.8 * clump, 1.12 + 0.24 * clump, mown) * 0.92 * (1.0 + 0.2 * (1.0 - meadowK) * (1.0 - mown));
  // What it is, by the ground: seed heads over a meadow (sparse in summer, more as the year ripens), flowers where
  // the ground's own drifts bloom and a daisy or two in the lawn's patches, clover in short grass.
  float kr = aRank.y;
  float lawnDaisy = smoothstep(0.52, 0.72, qNoise(root * 0.55 + 70.0)) * (1.0 - meadowK);
  float pSeed = ((0.075 + 0.085 * uAutumn) * meadowK) * (1.0 - mown) * (1.0 - 0.6 * uBare);
  float pFlower = ((0.02 + 0.07 * meadowK) * smoothstep(0.02, 0.5, gc.a) + 0.034 * lawnDaisy) * growing;
  float pClover = 0.5 * smoothstep(0.6, 0.7, qNoise(root * 0.33 + 40.0) * 0.8 + qNoise(root * 1.9 + 3.0) * 0.2) * (1.0 - meadowK) * (1.0 - 0.7 * uBare);
  float kind = kr < pSeed ? 1.0 : kr < pSeed + pFlower ? 2.0 : kr < pSeed + pFlower + pClover ? 3.0 : 0.0;
  if (kind == 1.0) h = h * 1.3 + 0.03;
#endif
  float h0 = h;
  // How long the blade grows (before any fade): long grass keeps a deep pile, short grass and
  // lawns a gentle texture with little contrast, so they never read as dark stipple.
  float longK = smoothstep(0.12, 0.26, h);
  // Soft edges toward tiles without carpet (aTile.w: 1 left, 2 right, 4 down, 8 up).
  float e = 1.0;
  float bits = aTile.w;
  if (mod(bits, 2.0) >= 1.0) e = min(e, uv.x);
  if (mod(floor(bits / 2.0), 2.0) >= 1.0) e = min(e, 1.0 - uv.x);
  if (mod(floor(bits / 4.0), 2.0) >= 1.0) e = min(e, uv.y);
  if (mod(floor(bits / 8.0), 2.0) >= 1.0) e = min(e, 1.0 - uv.y);
  h *= smoothstep(0.0, 0.5, e) * verge;
  float d = distance(root, uFocus.xz);
  h *= 1.0 - smoothstep(0.55 * uReach, uReach, d);
  h *= 1.0 - smoothstep(110.0, 150.0, distance(cameraPosition, uFocus));

  // Snow: the ground's cover estimate at the root (qGroundSeason), shrinking and whitening blades.
  float snowK = 0.0;
  float ao = qGroundAo(root);
  if (uSnow > 0.001) {
    float shelter = clamp((1.0 - ao) * 4.0, 0.0, 1.0);
    float n = qNoise(root * 0.7) * 0.65 + qNoise(root * 2.9 + 9.0) * 0.35;
    float cover = smoothstep(0.25, 0.65, n * 0.8 + uSnow * 0.75 + shelter * 0.35 * uSnow - 0.2);
    cover *= smoothstep(0.0, 0.08, gy - ${WATER_Y.toFixed(3)});
    cover *= 1.0 - 0.18 * smoothstep(0.58, 0.85, qNoise(root * 0.23 + 31.0)) * (1.0 - shelter);
    snowK = clamp(cover * uSnow, 0.0, 0.94);
    h *= 1.0 - 0.8 * snowK;
  }
  if (h < 0.01) return;

  // Comb: a slowly turning direction field, a little apart per blade.
  float ang = (qNoise(root * 0.11) * 2.0 + (r2 - 0.5) * 0.18) * 3.14159;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 perp = vec2(-dir.y, dir.x);
  float lean = mix(0.35, 0.65, qHash(root * 17.3)) * h;
  float width = mix(mix(0.065, 0.09, qHash(root * 9.1 + 2.0)), mix(0.05, 0.075, qHash(root * 9.1 + 2.0)), longK);
  width *= 1.0 - 0.2 * mown;
#ifdef Q_NEAR
  // Everything that shrinks the carpet's blades here (an edge, a path, the reach, snow) and the
  // thing's own growing in.
  float live = h / max(h0, 0.0001) * qGrow;
  h *= qGrow;
  float qFar = min(1.3, length(qOut) * 1.6);
  dir = normalize(mix(dir, normalize(qOut + vec2(0.0001)), 0.6 * qTuft / 0.66));
  perp = vec2(-dir.y, dir.x);
  h *= mix(1.0, 1.18 - 0.4 * qFar, qTuft / 0.66);
  lean = mix(0.3, 0.6, qHash(root * 17.3)) * h * mix(1.0, 0.55 + 0.9 * qFar, qTuft / 0.66);
  // A fine blade keeps a blade's proportions whatever its height (short grass with wide blades reads as teeth).
  width = clamp(h0 * mix(0.1, 0.16, qHash(root * 9.1 + 2.0)), 0.013, 0.034) * (0.6 + 0.4 * qGrow);
#else
  // Short grass most of all: its broad blades are teeth from close to.
  width *= 1.0 - mix(0.62, 0.4, longK) * nearK;
#endif

  // Sway on the clock that stops at rest. The one wind (render/wind.ts): a gust rolls across
  // the meadow as a band of blades pressed downwind, their tips lifted into the light, over a small
  // flutter of their own; a still dawn barely stirs and a storm presses hard.
  float g = qGust(root, uTime);
  float phase = root.x * 0.37 + root.y * 0.61;
  float flutter = 0.2 + 0.8 * uWindGust;
  float storm = 1.0 + uStorm * 0.8;
  float sa = (0.2 * uWindGust + 1.5 * g) * 0.085 * storm;
  float sf = 0.16 * sin(uTime * 1.7 + phase) * 0.075 * flutter * storm;
  float sb = 0.02 * cos(uTime * 2.3 + phase * 1.7) * flutter * storm;
  float reach = h / 0.30;
  vec2 tip = dir * (lean + sf * reach) + uWindDir * (sa * reach) + perp * sb * reach;
#ifdef Q_NEAR
  if (kind < 1.5) {
    // A blade curves over to its tip (the bend grows with the square of the way up); a seed head
    // is a hair of a stalk that swells into a spindle near the top and nods a little further.
    float wAt = qT < 0.3 ? 1.0 : 0.62;
    float up = qT;
    if (kind > 0.5) {
      wAt = qT < 0.3 ? 0.3 : 1.15;
      up = qT < 0.3 ? 0.0 : qT < 0.8 ? 0.74 : 1.0;
      vQTip = qT < 0.3 ? 0.0 : qT < 0.8 ? 0.9 : 1.0;
      tip *= 1.25;
    }
    pos.xz += perp * (0.5 * width * wAt * qSide) + tip * (up * up);
    pos.y += h * up * (1.12 - 0.12 * up);
  } else {
    // A disc: five points round a middle, a touch off level, riding the grass top (a flower) or
    // low among the blades (a clover leaf).
    float ix = aCorner < 0.5 ? 0.0 : aCorner < 1.5 ? 1.0 : aCorner < 2.5 ? 4.0 : aCorner < 3.5 ? 2.0 : 3.0;
    float a = ix * 1.2566 + r2 * 6.2832;
    vec2 lp = vec2(cos(a), sin(a));
    bool flower = kind < 2.5;
    float rad = flower ? mix(0.02, 0.031, r1) * (1.0 - 0.15 * mown) : mix(0.036, 0.054, r1);
    float hh = flower ? max(0.045, h0 * mix(0.8, 1.05, r2)) : 0.016 + 0.022 * r1;
    rad *= live;
    hh *= live;
    vec2 ride = flower ? tip * (hh / max(h, 0.02)) * 0.8 : vec2(0.0);
    pos += vec3(lp.x * rad + ride.x, hh + dot(lp, dir) * rad * (flower ? 0.3 : 0.18), lp.y * rad + ride.y);
    vQDisc = vec3(lp, flower ? 1.0 : 2.0);
    vQTip = 0.0;
  }
#else
  if (aCorner < 0.5) pos.xz -= perp * (0.5 * width);
  else if (aCorner < 1.5) pos.xz += perp * (0.5 * width);
  else pos += vec3(tip.x, h, tip.y);
#endif

  // Color: the ground's at the root, with its low-frequency looks repeated (ground.ts qGround).
  vec3 c = gc.rgb;
  c = qGrassWash(root, c, mown);
  c = mix(c, c * vec3(0.97, 1.03, 0.95), mown * 0.6);
  float comb = qNoise(vec2(root.x * 3.0 + root.y * 7.5, root.y * 2.0 - root.x * 1.2));
  c = mix(c, c * vec3(1.1, 1.07, 0.82), meadowK * smoothstep(0.45, 0.85, comb) * 0.55);
  c *= 1.0 - meadowK * 0.06 * (1.0 - comb);
  c = mix(c, c * vec3(0.8, 0.9, 0.7), meadowK * (1.0 - smoothstep(0.2, 0.5, comb)) * 0.35);
  float grow = growing;
  float v1 = qNoise(root * 0.55 + 17.0);
  float v2 = qNoise(root * 1.7 + 5.0);
  c = mix(c, c * mix(vec3(0.93, 1.05, 0.89), vec3(1.08, 1.03, 0.8), v1), meadowK * grow * 0.55);
  c = mix(c, c * vec3(1.04, 1.0, 1.08), meadowK * grow * smoothstep(0.7, 0.9, v2) * 0.25);
  vec3 gold = mix(vec3(1.22, 0.96, 0.54), vec3(1.06, 0.78, 0.48), v2);
  c = mix(c, c * gold, uAutumn * (0.4 + 0.4 * meadowK) * (0.7 + 0.3 * v1));
  // The soil showing through (ground.ts qGround): thin ground goes straw-pale in patches, rich
  // ground a touch deeper with its clover.
  float soil = gd.b * 2.0 - 1.0;
  float thinSoil = clamp(-soil * 1.6 - 0.35, 0.0, 1.0);
  float richSoil = clamp(soil * 1.6 - 0.35, 0.0, 1.0);
  float soilPatch = smoothstep(0.55, 0.85, qNoise(root * 1.9 + 21.0));
  c = mix(c, c * vec3(1.12, 0.98, 0.78), thinSoil * soilPatch * 0.3);
  c = mix(c, c * vec3(0.8, 0.93, 0.76), richSoil * 0.04);
  if (uDry > 0.001) {
    float dryPatch = 0.6 + 0.4 * qNoise(root * 0.6 + 4.0);
    c = mix(c, c * vec3(1.12, 1.0, 0.68), uDry * 0.55 * dryPatch);
  }
  c *= ao * mix(1.0, 0.97, 1.0 - ao) + (1.0 - ao) * vec3(0.0, 0.004, 0.012);

  // The blade's own gradient: feet deep in the pile, the tip lighter and a touch warmer.
  // Long grass keeps a deep pile; short grass and a mown lawn even out to the painted ground's
  // own value (a blade's area leans to its foot, so foot and tip average a touch under 1).
  float lawn = max(mown, 0.0);
  vec3 foot = c * mix(mix(0.82, 0.74, longK), 0.8, lawn);
  vec3 top = c * mix(mix(1.15 + 0.06 * r2, 1.2 + 0.1 * r2, longK), 1.12 + 0.06 * r2, lawn) * vec3(1.03, 1.01, 0.95);
  // A gust's crest bends the blades over to their paler side: a soft brightening wave.
  // The underside is paler and a touch silvery, so the band reads as light, not as a lighter green.
  // The band shows on any breezy day (its shape, not its strength); a still day has none.
  float sheen = g / max(uWindGust, 0.25) * smoothstep(0.08, 0.45, uWindGust) * (0.45 + 0.55 * longK) * 0.85;
  top = mix(top, top * vec3(1.22, 1.27, 1.2) + vec3(0.012), sheen);
  foot *= 1.0 + 0.06 * g;
  // Wildflowers: a share of blades carry a small head at the tip in the ground's flower colors.
  // Only the head (the fragment shader paints the top fifth), never the whole blade: drifts of
  // blades combed one way and colored foot to tip read as hatching, the owner's "stripes". The
  // night takes them as it takes the rest (lighting.ts, the moon's muting); they half close too.
  float bloom = gc.a;
#ifdef Q_NEAR
  // Among the fine blades fewer carry a head: the flowers there are discs of their own.
  if (kind < 0.5 && bloom > 0.01 && qHash(root * 91.7) < 0.1 * bloom * qDrift(root)) {
#else
  if (bloom > 0.01 && qHash(root * 91.7) < 0.42 * bloom * qDrift(root)) {
#endif
    vec3 fc = qDriftColor(root, qHash(root * 53.1));
    vQHead = vec4(fc, 1.0 - 0.5 * uNight);
  }
#ifdef Q_NEAR
  // Close to, the pile has depth: the feet stand in their own shade and the tips catch the light.
  // A mown lawn most of all: a short pile whose tips catch the light, in soft patches of a tone
  // (never stripes), or it is felt.
  float pile = 0.94 + 0.12 * qNoise(root * 0.45 + 51.0);
  foot *= mix(0.77, 0.78 * pile, lawn);
  top *= mix(1.05, 1.2 * pile, lawn);
  if (kind > 0.5 && kind < 1.5) {
    // A seed head: straw over the summer green, buff and russet by autumn.
    vec3 straw = mix(qSrgb(vec3(0.83, 0.77, 0.52)), qSrgb(vec3(0.74, 0.58, 0.38)), uAutumn);
    // From the near disc's fringe a head is still a green blade: it ripens as the eye comes close,
    // so the fringe never shows as a band of straw flecks.
    vQHead = vec4(mix(straw, top, 0.3 + 0.22 * (1.0 - uAutumn)) * (0.9 + 0.2 * r2) * (0.55 + 0.45 * ao), 0.9 * smoothstep(0.2, 0.7, nearK));
  }
#endif
  if (snowK > 0.0) {
    vec3 white = qSrgb(vec3(0.95, 0.94, 0.91));
    foot = mix(foot, white * 0.9, snowK);
    top = mix(top, white, min(1.0, snowK * 1.1));
  }
#ifdef Q_NEAR
  col = mix(foot, top, qT);
  if (kind > 2.5) {
    // Clover: a cooler, deeper green than the grass round it, leaf by leaf a little apart.
    col = mix(foot, top, 0.5) * vec3(0.8, 0.97, 0.78) * (0.92 + 0.16 * r2);
  } else if (kind > 1.5) {
    // A flower in the ground's own flower colors (the lawn's are daisies); half shut by night.
    vec3 fc = qDriftColor(root, qHash(root * 53.1));
    if (meadowK < 0.5 && gc.a < 0.3) fc = qSrgb(vec3(0.95, 0.94, 0.9));
    col = mix(top, fc * (0.6 + 0.4 * ao), 1.0 - 0.5 * uNight);
    if (snowK > 0.3) col = top;
  }
#else
  col = aCorner > 1.5 ? top : foot;
#endif

  // Night: the ground's own lamplight at the root, so blade and ground read as one lit mass (V2X:
  // the shared curve, qLamp, as ground.ts's qGlow; the 32-light loop only with ?debug&lights=loop).
  if (uNight > 0.01) {
#ifdef Q_LIGHT_MAP
    glow = qLamp(root, 0.0) * (uNight * uNight * 1.05);
#else
    float sum = qGlowSum(pos);
    glow = qSrgb(vec3(1.0, 0.7, 0.4)) * min(sum, 1.2) * uNight * uNight;
#endif
  }
}
`;

const FRAGMENT_PARS = /* glsl */ `
${LAMP_ALBEDO_GLSL}
uniform float uTime;
varying vec3 vQColor;
varying vec3 vQGlow;
varying vec2 vQXZ;
varying vec4 vQHead;
varying float vQTip;
#ifdef Q_NEAR
varying vec3 vQDisc;
#endif
${NOISE_GLSL}
// Cloud shadows fall on the sun's light now (lighting.ts, the lights chunk), not the albedo.
`;

/**
 * The carpet's material: standard and matte like the ground, the blade built in the vertex shader.
 * With `fine` it is the near patch's (`nearPatchGeometry`), the same ground colors on finer things.
 */
export function createMeadowMaterial(
  env: WorldEnv,
  tex: GroundTextures,
  reach: { value: number },
  near: NearUniforms = nearUniforms(),
  fine = false,
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: DoubleSide });
  // The light map, as the ground reads it, unless ?debug&lights=loop keeps the loop.
  if (!LIGHT_LOOP) m.defines = { ...m.defines, Q_LIGHT_MAP: '' };
  if (fine) m.defines = { ...m.defines, Q_NEAR: '' };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uGroundColor: { value: tex.color },
      uGroundData: { value: tex.data },
      uGroundDetail: { value: tex.detail },
      uGroundAo: groundAoFor(env),
      uFocus: { value: env.focus },
      uReach: reach,
      uTime: env.staticTime,
      uNight: env.night,
      uAutumn: env.autumn,
      uBare: env.bare,
      uSnow: env.snow,
      uDry: env.dry,
      uStorm: env.storm,
      ...near,
      ...windUniforms(env),
      uLights: env.lights,
      uLightCount: env.lightCount,
      ...lightMapUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        [
          'vec3 qPos; vec3 qNrm; vec3 qCol; vec3 qGl; vec2 qXz;',
          'qBlade(qPos, qNrm, qCol, qGl, qXz);',
          'vQColor = qCol; vQGlow = qGl; vQXZ = qXz;',
          '#include <beginnormal_vertex>',
          'objectNormal = qNrm;',
        ].join('\n'),
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = qPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace(
        '#include <normal_fragment_begin>',
        // Both faces shade with the ground's normal: undo the double-sided flip.
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      )
      .replace(
        '#include <color_fragment>',
        // A flowering blade's head, the top fifth of the blade.
        [
          '#include <color_fragment>',
          'diffuseColor.rgb = mix(vQColor, vQHead.rgb, vQHead.a * smoothstep(0.76, 0.86, vQTip));',
          '#ifdef Q_NEAR',
          // A disc is cut to its shape: a flower's five petals round a warm eye, a clover's three leaves.
          'if (vQDisc.z > 0.5) {',
          '  float qR = length(vQDisc.xy);',
          '  float qA = atan(vQDisc.y, vQDisc.x);',
          '  if (vQDisc.z > 1.5) {',
          '    if (qR > 0.8 * (0.4 + 0.6 * abs(cos(1.5 * qA)))) discard;',
          '    diffuseColor.rgb *= 0.86 + 0.3 * smoothstep(0.1, 0.6, qR);',
          '  } else {',
          '    if (qR > 0.8 * (0.74 + 0.26 * abs(cos(2.5 * qA)))) discard;',
          '    diffuseColor.rgb = mix(vec3(0.82, 0.56, 0.1), diffuseColor.rgb, smoothstep(0.2, 0.34, qR));',
          '  }',
          '}',
          '#endif',
        ].join('\n'),
      )
      .replace(
        '#include <emissivemap_fragment>',
        // As the ground: lamplight on the warm grey albedo (qLampAlbedo) plus a breath of warm air.
        '#include <emissivemap_fragment>\n{ totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * vQGlow * 1.3 + vQGlow * 0.035; }',
      );
  };
  m.customProgramCacheKey = () => (fine ? 'qoti-meadow-near' : 'qoti-meadow');
  return m;
}

/**
 * A standalone patch of carpet over the flat tiles [x0, x0 + w) x [z0, z0 + d), its blades fading
 * toward the patch's edge, centered in the reach (`env.focus` is set to its middle). For the gallery's
 * seasons view, which has no valley: `tex` comes from a stub map there.
 */
export function meadowPatchMesh(
  env: WorldEnv,
  tex: GroundTextures,
  x0: number,
  z0: number,
  w: number,
  d: number,
): Mesh {
  const g = bladePatchGeometry();
  const data = new Float32Array(w * d * FLOATS_PER_TILE);
  let n = 0;
  for (let z = z0; z < z0 + d; z++)
    for (let x = x0; x < x0 + w; x++) {
      const o = n++ * FLOATS_PER_TILE;
      data[o] = x;
      data[o + 1] = z;
      data[o + 3] =
        (x === x0 ? 1 : 0) | (x === x0 + w - 1 ? 2 : 0) | (z === z0 ? 4 : 0) | (z === z0 + d - 1 ? 8 : 0);
    }
  const buffer = new InstancedInterleavedBuffer(data, FLOATS_PER_TILE, 1);
  g.setAttribute('aTile', new InterleavedBufferAttribute(buffer, 4, 0));
  g.setAttribute('aHeights', new InterleavedBufferAttribute(buffer, 4, 4));
  g.instanceCount = n;
  env.focus.set(x0 + w / 2, 0, z0 + d / 2);
  const mesh = new Mesh(g, createMeadowMaterial(env, tex, { value: Math.max(w, d) * 4 }));
  mesh.frustumCulled = false;
  return mesh;
}

let stub: GroundTextures | null = null;
/**
 * The painted ground's textures for a stub valley with meadow round [x0, x0 + w) x [z0, z0 + d)
 * (six tiles out), plain grass elsewhere and nothing built, so a patch takes the colors and flower
 * drifts a real meadow would. For the gallery; built once.
 */
export function stubMeadowGround(x0: number, z0: number, w: number, d: number): GroundTextures {
  if (stub) return stub;
  const n = MAP_SIZE * MAP_SIZE;
  const terrain = new Uint8Array(n).fill(Terrain.grass);
  for (let z = Math.max(0, z0 - 6); z < Math.min(MAP_SIZE, z0 + d + 6); z++)
    for (let x = Math.max(0, x0 - 6); x < Math.min(MAP_SIZE, x0 + w + 6); x++)
      terrain[z * MAP_SIZE + x] = Terrain.meadow;
  const zeros = (): Uint8Array => new Uint8Array(n);
  const mirror = {
    layers: {
      terrain,
      water: zeros(),
      road: zeros(),
      tree: zeros(),
      height: zeros(),
      occupant: new Int32Array(n),
      fertility: new Uint8Array(n).fill(55),
      crop: zeros(),
      wear: zeros(),
    },
    decor: new Map(),
    buildings: new Map(),
  } as unknown as Mirror;
  stub = new GroundTextures(mirror);
  return stub;
}

// ---------------------------------------------------------------------------------------------

/** A set of tile instances: the geometry they draw, their buffer and how many it holds. */
interface TileFill {
  geometry: InstancedBufferGeometry | null;
  buffer: InstancedInterleavedBuffer | null;
  capacity: number;
}

const debugOn = (): boolean => typeof location !== 'undefined' && location.search.includes('debug');

export function meadowLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  let mesh: Mesh | null = null;
  let geometry: InstancedBufferGeometry | null = null;
  let material: MeshStandardMaterial | null = null;
  let shown = true;
  /** The carpet's instances, and P6F's near patch's (the same tiles, within the near disc). */
  const carpet: TileFill = { geometry: null, buffer: null, capacity: 0 };
  const fine: TileFill = { geometry: null, buffer: null, capacity: 0 };
  let fineMesh: Mesh | null = null;
  let fineMaterial: MeshStandardMaterial | null = null;
  let fineShown = false;
  const fineRule = new FillRule();
  const nearU = nearUniforms();
  const near = nearView();
  let refill = false;
  /** A chunk in the filled area was rebuilt; refill when the streaming round the focus is done. */
  let pending = false;
  let worst = 0;
  /** The tiles under floored pieces (`flooredTiles`), kept in step with the Mirror's decor. */
  let floor: Set<number> = new Set();

  /** The valley's own marks the floor was last counted with. */
  let marked: unknown = null;

  /** Where no blade stands: under a floored piece, and round a mark the valley has put down for the winter. */
  function flat(m: LayerContext['mirror']): Set<number> {
    marked = m.wilds?.peek() ?? null;
    const out = flooredTiles(m.decor.values());
    for (const t of pressedTiles(m.wilds?.peek()?.moves ?? [])) out.add(t);
    return out;
  }

  /** Recounts the floored tiles and marks the chunks round every tile that changed. */
  function refloor(): void {
    if (!ctx) return;
    const next = flat(ctx.mirror);
    for (const set of [floor, next])
      for (const i of set) {
        if (floor.has(i) && next.has(i)) continue;
        const x = i % MAP_SIZE;
        const z = Math.floor(i / MAP_SIZE);
        dirt.markRect([x - 1, z - 1, x + 1, z + 1], 1);
      }
    floor = next;
  }
  const chunks = new Map<number, MeadowChunk>();
  const dirt = new ChunkDirt();
  const rule = new FillRule();
  /** The carpet's reach as the shader reads it (`uReach`). */
  const reachU = { value: 0 };

  function build(tex: GroundTextures): void {
    if (!ctx || !env) return;
    geometry = bladePatchGeometry();
    carpet.geometry = geometry;
    ensureCapacity(carpet, 256);
    material = createMeadowMaterial(env, tex, reachU, nearU);
    mesh = dress(new Mesh(geometry, material), 'meadow');
    ctx.scene.add(mesh);
    // The near patch: the fine grass and its small company, drawn only inside the near disc.
    fine.geometry = nearPatchGeometry();
    ensureCapacity(fine, 256);
    fine.geometry.instanceCount = 0;
    fineMaterial = createMeadowMaterial(env, tex, reachU, nearU, true);
    fineMesh = dress(new Mesh(fine.geometry, fineMaterial), 'meadow-near');
    fineMesh.visible = false;
    ctx.scene.add(fineMesh);
  }

  function dress(m: Mesh, name: string): Mesh {
    m.frustumCulled = false;
    // The layer is shadowless (V2A's change): its refills never re-render the shadow map.
    m.castShadow = false;
    // The renderer sets every solid static mesh casting when the shadow map renders
    // (`updateShadowFlags`) unless it opts out: blades shadowing the ground under them read as
    // dark stipple, and would put the whole carpet into every shadow pass.
    m.userData.qotiShadows = false;
    m.receiveShadow = true;
    m.name = name;
    return m;
  }

  function ensureCapacity(c: TileFill, count: number): void {
    if (!c.geometry || count <= c.capacity) return;
    let cap = Math.max(256, c.capacity);
    while (cap < count) cap *= 2;
    c.buffer = new InstancedInterleavedBuffer(new Float32Array(cap * FLOATS_PER_TILE), FLOATS_PER_TILE, 1);
    c.buffer.setUsage(35048); // DynamicDrawUsage
    c.geometry.setAttribute('aTile', new InterleavedBufferAttribute(c.buffer, 4, 0));
    c.geometry.setAttribute('aHeights', new InterleavedBufferAttribute(c.buffer, 4, 4));
    c.capacity = cap;
    // Three fixes the draw's instance limit from the first instanced attribute it binds and keeps it;
    // clearing it lets the new, larger buffer set it again.
    (c.geometry as { _maxInstanceCount?: number })._maxInstanceCount = undefined;
  }

  /** Fills a set of instances with the tiles within `F` of (fx, fz). */
  function fillTiles(c: TileFill, fx: number, fz: number, F: number): void {
    if (!c.geometry) return;
    let n = c.buffer ? selectFill(chunks, fx, fz, F, c.buffer.array as Float32Array) : -1;
    if (n < 0) {
      // Count first, then grow to the next power of two.
      const probe = new Float32Array(CHUNKS_PER_SIDE * CHUNKS_PER_SIDE * MAX_CHUNK_FLOATS);
      const total = selectFill(chunks, fx, fz, F, probe);
      ensureCapacity(c, total);
      n = selectFill(chunks, fx, fz, F, c.buffer!.array as Float32Array);
    }
    if (c.buffer) {
      c.buffer.clearUpdateRanges();
      c.buffer.addUpdateRange(0, Math.max(1, n * FLOATS_PER_TILE));
      c.buffer.needsUpdate = true;
    }
    c.geometry.instanceCount = n;
  }

  function doFill(fx: number, fz: number, reach: number): void {
    fillTiles(carpet, fx, fz, rule.radius(reach));
    rule.filled(fx, fz, reach);
  }

  /**
   * The near patch round the near disc (`nearDisc`): shown only when the camera is close enough
   * for any of it to stand, filled like the carpet (with the margin while the view moves, trimmed at
   * rest), and drawn only as far up its ranks as this camera can show. Returns true when it changed.
   */
  function nearFrame(want: boolean, refilled: boolean): boolean {
    if (!env || !fineMesh || !fine.geometry) return false;
    const { disc, share, on } = updateNear(nearU, near, env, want);
    if (!on) {
      fineRule.due(disc.x, disc.z, 0);
      if (!fineShown) return false;
      fineMesh.visible = false;
      fineShown = false;
      fineRule.reset();
      return true;
    }
    let changed = false;
    if (!fineShown) {
      fineMesh.visible = true;
      fineShown = true;
      changed = true;
    }
    fine.geometry.setDrawRange(0, Math.ceil(share * NEAR_PER_TILE) * NEAR_TRIANGLES * 3);
    // The radius in half tiles, so a slow zoom does not refill every frame.
    const r = Math.ceil(disc.r * 2) / 2;
    if ((fineRule.due(disc.x, disc.z, r) && !(pending && fineRule.resting)) || refilled || changed) {
      fillTiles(fine, disc.x, disc.z, fineRule.radius(r));
      fineRule.filled(disc.x, disc.z, r);
      changed = true;
    }
    return changed;
  }

  function rebuild(i: number): void {
    if (!ctx || !tiles) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    chunks.set(
      i,
      buildMeadowChunk(tiles, ctx.mirror, i % CHUNKS_PER_SIDE, Math.floor(i / CHUNKS_PER_SIDE), floor),
    );
    if (typeof performance !== 'undefined') {
      const ms = performance.now() - t0;
      if (ms > worst && debugOn()) console.info(`[v2b] meadow chunk ${ms.toFixed(2)} ms`);
      worst = Math.max(worst, ms);
    }
  }

  return {
    id: 'meadow',
    motion: 'static',
    // It casts nothing, so its refills drop the still frame without a shadow render.
    shadowless: true,
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      tiles = new SurfaceTiles(c.mirror);
      floor = flat(c.mirror);
      dirt.markAll();
    },
    update(change) {
      if (change.full) dirt.markAll();
      if (change.full || change.decor || (ctx && (ctx.mirror.wilds?.peek() ?? null) !== marked)) refloor();
      for (const layer of ['terrain', 'road', 'water', 'occupant', 'height'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, 1);
    },
    frame() {
      if (!ctx || !env || !tiles) return false;
      const reach = env.meadowCarpet;
      const f = env.focus;
      let changed = false;
      const far = env.camera.position.distanceTo(f) > HIDE_DISTANCE;
      const want = reach > 0 && !far;
      if (!want) {
        if (mesh && shown) {
          mesh.visible = false;
          shown = false;
          rule.reset();
          changed = true;
        }
        rule.due(f.x, f.z, 0);
        return nearFrame(false, false) || changed;
      }
      if (!mesh) {
        const tex = groundTexturesFor(env).value;
        if (!tex) return false;
        build(tex);
        refill = true;
      }
      if (mesh && !shown) {
        mesh.visible = true;
        shown = true;
        refill = true;
        changed = true;
      }
      // Rebuild the dirty chunks round the focus (a chunk comes within the fill's reach).
      const F = reach * FILL_MARGIN;
      const taken = dirt.take(CHUNKS_PER_FRAME, { x: f.x, z: f.z }, F + CHUNK_SIZE * 0.75);
      for (const i of taken) {
        rebuild(i);
        if (chunkNear(i, rule.centerX, rule.centerZ, F) || Number.isNaN(rule.centerX)) pending = true;
      }
      // Refill once the chunks round the focus are all built, not after each one: every refill is a
      // static change (a new still frame; the layer is shadowless, so no shadow render).
      if (pending && taken.length < CHUNKS_PER_FRAME) {
        pending = false;
        refill = true;
      }
      // At rest a trim waits for the streaming to finish, so a rest costs the carpet one refill.
      if (rule.due(f.x, f.z, reach) && !(pending && rule.resting)) refill = true;
      let refilled = false;
      if (refill) {
        doFill(f.x, f.z, reach);
        reachU.value = reach;
        refill = false;
        refilled = true;
        changed = true;
      }
      return nearFrame(true, refilled) || changed;
    },
    dispose() {
      if (mesh) ctx?.scene.remove(mesh);
      if (fineMesh) ctx?.scene.remove(fineMesh);
      geometry?.dispose();
      material?.dispose();
      fine.geometry?.dispose();
      fineMaterial?.dispose();
      mesh = null;
      fineMesh = null;
    },
  };
}
