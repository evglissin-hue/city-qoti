import { MAP_SIZE } from '@qoti/sim';
import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector4 } from 'three';
import { drawDef } from './defs';

/**
 * P6D: the standing map, what the water reflects. A top-down picture of everything that stands
 * above the water line, four texels a tile: the height of trees and buildings (red, `STAND_TOP`
 * tiles at 255), how much of that is foliage (green: 255 a crown, 0 a wall or a roof) and the
 * ground's own height above the water (blue). The water shader marches the mirrored view ray over
 * it (a few taps) and paints what the ray meets as a soft, dark, wobbling tone: a painted
 * reflection, the same whether the camera moves or rests, with no second pass over the scene.
 */

/** Texels a tile, and the map's side. */
export const STAND_TEXELS = 4;
export const STAND_SIZE = MAP_SIZE * STAND_TEXELS;
/** The height (tiles) a full byte stands for. */
export const STAND_TOP = 4;

/** A building as the map needs it. */
export interface StandBuilding {
  id: number;
  def: string;
  x: number;
  z: number;
  rot: number;
  stage: string;
}

/** What the map is painted from (the Mirror has all of it). */
export interface StandReader {
  /** The tree layer's byte: growth stage in the low three bits, 0 no tree. */
  tree(x: number, z: number): number;
  buildings: { values(): Iterable<StandBuilding> };
  /** With both, a road over water stands as a bridge. */
  road?(x: number, z: number): number;
  water?(x: number, z: number): number;
}

/** Crown height (tiles above the ground) and radius by growth stage, sapling to mature. */
const TREE_HEIGHT = [0.45, 0.8, 1.25, 1.7];
const TREE_RADIUS = [0.22, 0.34, 0.46, 0.56];
/** A finished building's eaves-and-roof height for the reflection, and a building site's. */
const BUILT_HEIGHT = 1.55;
const SITE_HEIGHT = 0.7;
/** A bridge's deck and rails over the water. */
const BRIDGE_HEIGHT = 0.5;

function byte(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
}

/** The ground (blue) over the whole map, from its height above the water line at the tile corners. */
export function paintStandGround(ground: (x: number, z: number) => number, out: Uint8Array): void {
  const S = STAND_SIZE;
  const T = STAND_TEXELS;
  const L = MAP_SIZE + 1;
  const corner = new Float32Array(L * L);
  for (let z = 0; z < L; z++) for (let x = 0; x < L; x++) corner[z * L + x] = ground(x, z);
  for (let tz = 0; tz < MAP_SIZE; tz++) {
    for (let tx = 0; tx < MAP_SIZE; tx++) {
      const a = corner[tz * L + tx]!;
      const b = corner[tz * L + tx + 1]!;
      const c = corner[(tz + 1) * L + tx]!;
      const d = corner[(tz + 1) * L + tx + 1]!;
      const dry = a > 0 || b > 0 || c > 0 || d > 0;
      for (let j = 0; j < T; j++) {
        const v = (j + 0.5) / T;
        for (let i = 0; i < T; i++) {
          const u = (i + 0.5) / T;
          const h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
          out[((tz * T + j) * S + tx * T + i) * 4 + 2] = dry ? byte(h / STAND_TOP) : 0;
        }
      }
    }
  }
}

/** A building's box on the map: its tiles and its height. */
function boxOf(b: StandBuilding): [x: number, z: number, w: number, d: number, h: number] {
  const size = drawDef(b.def)?.size ?? [1, 1];
  const w = b.rot % 2 === 1 ? size[1] : size[0];
  const d = b.rot % 2 === 1 ? size[0] : size[1];
  return [b.x, b.z, w, d, b.stage === 'built' ? BUILT_HEIGHT : SITE_HEIGHT];
}

/**
 * Repaints what stands (red and green; the ground's blue is left alone) on the tiles
 * [tx0, tx1] x [tz0, tz1], inclusive: clears them and paints every tree, bridge and building that
 * reaches them, clipped to them. Returns the texels it cleared. Painting a rect paints the same
 * bytes there as painting the whole map.
 */
export function paintStandRect(
  reader: StandReader,
  out: Uint8Array,
  tx0: number,
  tz0: number,
  tx1: number,
  tz1: number,
): number {
  const S = STAND_SIZE;
  const T = STAND_TEXELS;
  tx0 = Math.max(0, tx0);
  tz0 = Math.max(0, tz0);
  tx1 = Math.min(MAP_SIZE - 1, tx1);
  tz1 = Math.min(MAP_SIZE - 1, tz1);
  if (tx1 < tx0 || tz1 < tz0) return 0;
  const px0 = tx0 * T;
  const pz0 = tz0 * T;
  const px1 = (tx1 + 1) * T - 1;
  const pz1 = (tz1 + 1) * T - 1;
  for (let pz = pz0; pz <= pz1; pz++)
    for (let px = px0; px <= px1; px++) {
      const o = (pz * S + px) * 4;
      out[o] = 0;
      out[o + 1] = 0;
    }
  // A dome or a box of standing height; the taller of what is already there wins.
  const put = (px: number, pz: number, h: number, leaf: number) => {
    if (px < px0 || pz < pz0 || px > px1 || pz > pz1) return;
    const o = (pz * S + px) * 4;
    const v = byte(h / STAND_TOP);
    if (v <= out[o]!) return;
    out[o] = v;
    out[o + 1] = leaf;
  };
  for (const b of reader.buildings.values()) {
    const [bx, bz, w, d, h] = boxOf(b);
    if (bx > tx1 || bz > tz1 || bx + w <= tx0 || bz + d <= tz0) continue;
    // Inset a texel, so the eaves stay soft under the filter.
    for (let pz = bz * T + 1; pz < (bz + d) * T - 1; pz++)
      for (let px = bx * T + 1; px < (bx + w) * T - 1; px++) put(px, pz, h, 0);
  }
  // A crown spills into the next tile: read the trees a tile out.
  for (let tz = Math.max(0, tz0 - 1); tz <= Math.min(MAP_SIZE - 1, tz1 + 1); tz++) {
    for (let tx = Math.max(0, tx0 - 1); tx <= Math.min(MAP_SIZE - 1, tx1 + 1); tx++) {
      if (reader.road?.(tx, tz) && reader.water?.(tx, tz)) {
        for (let pz = tz * T; pz < (tz + 1) * T; pz++)
          for (let px = tx * T; px < (tx + 1) * T; px++) put(px, pz, BRIDGE_HEIGHT, 0);
      }
      const t = reader.tree(tx, tz);
      if (!t) continue;
      const stage = Math.min(3, t & 7);
      const h = TREE_HEIGHT[stage]!;
      const r = TREE_RADIUS[stage]! * T;
      const cx = (tx + 0.5) * T;
      const cz = (tz + 0.5) * T;
      for (let pz = Math.floor(cz - r); pz <= Math.ceil(cz + r); pz++)
        for (let px = Math.floor(cx - r); px <= Math.ceil(cx + r); px++) {
          const ex = (px + 0.5 - cx) / r;
          const ez = (pz + 0.5 - cz) / r;
          const k = 1 - (ex * ex + ez * ez);
          // A rounded crown: full height in the middle, about half at the rim.
          if (k > 0) put(px, pz, h * (0.5 + 0.5 * Math.sqrt(k)), 255);
        }
    }
  }
  return (px1 - px0 + 1) * (pz1 - pz0 + 1);
}

/**
 * Paints the whole map into `out` (RGBA bytes, `STAND_SIZE` squared, row by row in z). `ground`
 * gives the ground's height above the water line at a tile corner (tiles; negative under water).
 * Pure: the same Mirror paints the same map.
 */
export function paintStandMap(
  reader: StandReader,
  ground: (x: number, z: number) => number,
  out: Uint8Array = new Uint8Array(STAND_SIZE * STAND_SIZE * 4),
): Uint8Array {
  paintStandGround(ground, out);
  paintStandRect(reader, out, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1);
  return out;
}

/**
 * The map as a texture the water shader reads. It keeps what it painted from (the tree layer's
 * bytes and each building's box), so a change to the trees or the town repaints only the tiles
 * round what differs (`repaint`); the ground or the water changing paints all of it (`paint`).
 */
export class StandMap {
  readonly bytes = new Uint8Array(STAND_SIZE * STAND_SIZE * 4);
  readonly texture: DataTexture;
  readonly uniforms: { uStand: { value: DataTexture }; uStandXf: { value: Vector4 } };
  /** Whole paints, partial repaints, and the texels the last repaint cleared. */
  paints = 0;
  repaints = 0;
  lastTexels = 0;
  private readonly trees = new Uint8Array(MAP_SIZE * MAP_SIZE);
  private boxes = new Map<number, string>();

  constructor() {
    this.texture = new DataTexture(this.bytes, STAND_SIZE, STAND_SIZE, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.uniforms = {
      uStand: { value: this.texture },
      uStandXf: { value: new Vector4(1 / MAP_SIZE, 1 / MAP_SIZE, 0, 0) },
    };
  }

  private boxesOf(reader: StandReader): Map<number, string> {
    const m = new Map<number, string>();
    for (const b of reader.buildings.values()) m.set(b.id, boxOf(b).join(','));
    return m;
  }

  paint(reader: StandReader, ground: (x: number, z: number) => number): void {
    paintStandMap(reader, ground, this.bytes);
    for (let z = 0; z < MAP_SIZE; z++)
      for (let x = 0; x < MAP_SIZE; x++) this.trees[z * MAP_SIZE + x] = reader.tree(x, z);
    this.boxes = this.boxesOf(reader);
    this.texture.needsUpdate = true;
    this.paints++;
  }

  /**
   * Catches up with the trees inside `treeRects` (tile rects, inclusive: only tiles whose byte
   * differs are repainted, each with the ring of tiles round it), with the town when `buildings`
   * (each box that came, went or changed) and with `roadRects` as given (a bridge). Returns the
   * texels cleared and painted again (0: nothing differed, nothing uploaded).
   */
  repaint(
    reader: StandReader,
    treeRects: readonly (readonly number[])[],
    buildings: boolean,
    roadRects: readonly (readonly number[])[] = [],
  ): number {
    let texels = 0;
    for (const r of treeRects) {
      for (let z = Math.max(0, r[1]!); z <= Math.min(MAP_SIZE - 1, r[3]!); z++)
        for (let x = Math.max(0, r[0]!); x <= Math.min(MAP_SIZE - 1, r[2]!); x++) {
          const t = reader.tree(x, z);
          if (t === this.trees[z * MAP_SIZE + x]) continue;
          this.trees[z * MAP_SIZE + x] = t;
          texels += paintStandRect(reader, this.bytes, x - 1, z - 1, x + 1, z + 1);
        }
    }
    if (buildings) {
      const next = this.boxesOf(reader);
      const redo = (box: string) => {
        const [x, z, w, d] = box.split(',').map(Number) as [number, number, number, number];
        texels += paintStandRect(reader, this.bytes, x, z, x + w - 1, z + d - 1);
      };
      for (const [id, box] of this.boxes) if (next.get(id) !== box) redo(box);
      for (const [id, box] of next) if (this.boxes.get(id) !== box) redo(box);
      this.boxes = next;
    }
    for (const r of roadRects) texels += paintStandRect(reader, this.bytes, r[0]!, r[1]!, r[2]!, r[3]!);
    this.lastTexels = texels;
    if (texels > 0) {
      this.texture.needsUpdate = true;
      this.repaints++;
    }
    return texels;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** The march's taps on Medium and up (none on Low): the reflection's whole budget. */
export const STAND_TAPS = 8;

/**
 * GLSL: `qStandReflect(wp, away, slope, wobble)`: what the mirrored view ray from the water point
 * `wp` meets, going `away` from the camera and climbing `slope` tiles a tile. Returns the share of
 * foliage (r), of built things (g) and of ground (b) met, nearest first; their sum is the cover.
 * `wobble` (the ripples' lean) shakes the taps more the farther they reach. The taps are evenly
 * spaced, closer than a crown is wide, and each pixel's are slid by a fixed noise, so a tree
 * mirrors as one broken brushstroke and not as a row of copies. The reflection thins out with its
 * length; the ground mirrors only near (a bank's rim, never a far hill's ghost).
 */
export const STAND_GLSL = /* glsl */ `
uniform sampler2D uStand;
uniform vec4 uStandXf;
vec3 qStandReflect(vec2 wp, vec2 away, float slope, vec2 wobble) {
  vec3 met = vec3(0.0);
  float cover = 0.0;
  float slide = qNoise(wp * 5.0) * 0.34;
  for (int k = 0; k < ${STAND_TAPS}; k++) {
    float s = 0.1 + (float(k) + slide) * 0.34;
    vec4 m = texture(uStand, (wp + away * s + wobble * (0.25 + s)) * uStandXf.xy);
    float ray = s * slope;
    float soft = min(0.08 + ray * 0.3, ray);
    // Painters stretch a reflection: what stands counts for a little more than its height.
    float stand = smoothstep(ray - soft, ray + soft, m.r * ${(STAND_TOP * 1.35).toFixed(2)});
    // The bank wears grass and reeds: it mirrors as a low dark rim however flat it lies.
    float land = smoothstep(ray - soft, ray + soft, m.b * ${(STAND_TOP * 1.2).toFixed(2)} + 0.3 * smoothstep(0.0, 0.012, m.b));
    land *= 1.0 - smoothstep(0.5, 1.4, s);
    float a = max(stand, land) * (1.0 - cover) * (1.0 - 0.3 * s);
    met += a * (stand >= land ? vec3(m.g, 1.0 - m.g, 0.0) : vec3(0.0, 0.0, 1.0));
    cover += a;
  }
  return met;
}
`;
