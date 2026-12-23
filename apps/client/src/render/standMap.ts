import { palette } from '@qoti/art';
import { MAP_SIZE, Road, treeSpecies } from '@qoti/sim';
import { Color, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector4 } from 'three';
import { bridgeAt, deckY, type BridgeReader } from './bridges';
import { drawDef } from './defs';
import { WATER_Y } from './river';

/**
 * The standing map, what the water reflects. A top-down painting of everything that stands beside
 * the water, four texels a tile: its color (red, green, blue: a bank's turf, a crown's leaves, a wall
 * and the roof over it) and how high it stands over the water line (alpha, `STAND_TOP` tiles at 255).
 * The water shader marches the mirrored view ray over it (a few taps) and paints what the ray meets, so
 * a red roof lies red in the river: a painted reflection, the same whether the camera moves or rests,
 * with no second pass over the scene. Painted only within `STAND_REACH` tiles of water: nothing farther
 * is ever asked for.
 */

/** Texels a tile, and the map's side. */
export const STAND_TEXELS = 4;
export const STAND_SIZE = MAP_SIZE * STAND_TEXELS;
/** The height (tiles) a full byte stands for. */
export const STAND_TOP = 4;
/** How far from water the map is painted (tiles): the march's reach and a little more. */
export const STAND_REACH = 4;

/** A building as the map needs it. */
export interface StandBuilding {
  id: number;
  def: string;
  x: number;
  z: number;
  rot: number;
  stage: string;
}

/** A building's two colors in the water (sRGB hex). */
export interface StandTint {
  wall: number;
  roof: number;
}

/** What the map is painted from (the Mirror has all of it but the tints). */
export interface StandReader {
  /** The tree layer's byte: species times eight and the growth stage in the low three bits, 0 no tree. */
  tree(x: number, z: number): number;
  buildings: { values(): Iterable<StandBuilding> };
  /** With both, a street over water stands as its bridge (between banks at `height`, else at level 0). */
  road?(x: number, z: number): number;
  water?(x: number, z: number): number;
  height?(x: number, z: number): number;
}

/** A building's colors; the layer reads them off its model (`standTint.ts`), a test makes them up. */
export type TintOf = (b: StandBuilding) => StandTint;

/** Crown height (tiles above the ground) and radius by growth stage, sapling to mature. */
const TREE_HEIGHT = [0.45, 0.8, 1.25, 1.7];
const TREE_RADIUS = [0.22, 0.34, 0.46, 0.56];
/** A finished building's eaves and ridge for the reflection, and a building site's. */
const EAVES = 0.95;
const RIDGE = 1.6;
const SITE_HEIGHT = 0.7;
/** How far a stone bridge's parapet stands over its deck, and its color. */
const PARAPET = 0.17;
const BRIDGE = 0xb5a78e;

/** A crown's color by species (oak, birch, pine, willow, maple, poplar, rowan), its shaded side. */
const CROWN: readonly number[] = [
  palette.oakLeaf,
  palette.oakLeaf,
  palette.birchLeaf,
  palette.pine,
  palette.willowLeaf,
  palette.mapleLeaf,
  palette.poplarLeaf,
  palette.rowanLeaf,
];
const TURF = 0x7da352;
const PLAIN: StandTint = { wall: palette.plasterCream, roof: palette.roofTerracotta };

function byte(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
}

/** The tiles within `STAND_REACH` of water (1), or every tile when the reader knows no water. */
export function tilesByWater(water?: (x: number, z: number) => number): Uint8Array {
  const N = MAP_SIZE;
  const out = new Uint8Array(N * N);
  if (!water) return out.fill(1);
  // Two passes of a square dilation, along each axis in turn.
  const row = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) {
    let since = 99;
    for (let x = 0; x < N; x++) {
      since = water(x, z) ? 0 : since + 1;
      if (since <= STAND_REACH) row[z * N + x] = 1;
    }
    since = 99;
    for (let x = N - 1; x >= 0; x--) {
      since = water(x, z) ? 0 : since + 1;
      if (since <= STAND_REACH) row[z * N + x] = 1;
    }
  }
  for (let x = 0; x < N; x++) {
    let since = 99;
    for (let z = 0; z < N; z++) {
      since = row[z * N + x] ? 0 : since + 1;
      if (since <= STAND_REACH) out[z * N + x] = 1;
    }
    since = 99;
    for (let z = N - 1; z >= 0; z--) {
      since = row[z * N + x] ? 0 : since + 1;
      if (since <= STAND_REACH) out[z * N + x] = 1;
    }
  }
  return out;
}

/** A building's box on the map: its tiles. */
function boxOf(b: StandBuilding): [x: number, z: number, w: number, d: number] {
  const size = drawDef(b.def)?.size ?? [1, 1];
  return b.rot % 2 === 1 ? [b.x, b.z, size[1], size[0]] : [b.x, b.z, size[0], size[1]];
}

/**
 * Paints the tiles [tx0, tx1] x [tz0, tz1] (inclusive) that `near` marks: the ground first, then every
 * tree, bridge and building that reaches them, clipped to them; the taller of what is already there
 * wins. `corner` holds the ground's height over the water at the tile corners (`MAP_SIZE` + 1 a row).
 * Returns the texels painted. Painting a rect paints the same bytes there as painting the whole map.
 */
export function paintStandRect(
  reader: StandReader,
  corner: Float32Array,
  near: Uint8Array,
  tint: TintOf,
  out: Uint8Array,
  tx0: number,
  tz0: number,
  tx1: number,
  tz1: number,
): number {
  const N = MAP_SIZE;
  const S = STAND_SIZE;
  const T = STAND_TEXELS;
  const M = N + 1;
  tx0 = Math.max(0, tx0);
  tz0 = Math.max(0, tz0);
  tx1 = Math.min(N - 1, tx1);
  tz1 = Math.min(N - 1, tz1);
  if (tx1 < tx0 || tz1 < tz0) return 0;
  let texels = 0;
  for (let tz = tz0; tz <= tz1; tz++)
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!near[tz * N + tx]) continue;
      const a = corner[tz * M + tx]!;
      const b = corner[tz * M + tx + 1]!;
      const c = corner[(tz + 1) * M + tx]!;
      const d = corner[(tz + 1) * M + tx + 1]!;
      for (let j = 0; j < T; j++) {
        const v = (j + 0.5) / T;
        for (let i = 0; i < T; i++) {
          const u = (i + 0.5) / T;
          const h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
          const o = ((tz * T + j) * S + tx * T + i) * 4;
          // (Turf over the water too, at no height: the filter then never drags a dark rim in.)
          out[o] = TURF >> 16;
          out[o + 1] = (TURF >> 8) & 255;
          out[o + 2] = TURF & 255;
          out[o + 3] = byte(h / STAND_TOP);
        }
      }
      texels += T * T;
    }
  if (!texels) return 0;
  const px0 = tx0 * T;
  const pz0 = tz0 * T;
  const px1 = (tx1 + 1) * T - 1;
  const pz1 = (tz1 + 1) * T - 1;
  const put = (px: number, pz: number, h: number, hex: number) => {
    if (px < px0 || pz < pz0 || px > px1 || pz > pz1) return;
    if (!near[((pz / T) | 0) * N + ((px / T) | 0)]) return;
    const o = (pz * S + px) * 4;
    const v = byte(h / STAND_TOP);
    if (v < out[o + 3]!) return;
    out[o] = hex >> 16;
    out[o + 1] = (hex >> 8) & 255;
    out[o + 2] = hex & 255;
    out[o + 3] = v;
  };
  const groundAt = (x: number, z: number): number =>
    Math.max(0, corner[Math.min(N, Math.round(z)) * M + Math.min(N, Math.round(x))]!);
  for (const b of reader.buildings.values()) {
    const [bx, bz, w, d] = boxOf(b);
    if (bx > tx1 || bz > tz1 || bx + w <= tx0 || bz + d <= tz0) continue;
    const c = tint(b);
    const foot = groundAt(bx + w / 2, bz + d / 2);
    const built = b.stage === 'built';
    // The walls stand a texel in from the plot; the roof over them climbs to its ridge.
    for (let pz = bz * T; pz < (bz + d) * T; pz++)
      for (let px = bx * T; px < (bx + w) * T; px++) {
        const e = Math.min(px - bx * T, (bx + w) * T - 1 - px, pz - bz * T, (bz + d) * T - 1 - pz);
        if (e < 1) continue;
        if (!built) put(px, pz, foot + SITE_HEIGHT, c.wall);
        else if (e < 2) put(px, pz, foot + EAVES, c.wall);
        else put(px, pz, foot + Math.min(RIDGE, EAVES + (e - 1) * 0.22), c.roof);
      }
  }
  const spans: BridgeReader | null =
    reader.road && reader.water
      ? {
          road: (x, z) => reader.road!(x, z),
          water: (x, z) => reader.water!(x, z),
          height: (x, z) => reader.height?.(x, z) ?? 0,
        }
      : null;
  // A crown spills into the next tile: read the trees a tile out.
  for (let tz = Math.max(0, tz0 - 1); tz <= Math.min(N - 1, tz1 + 1); tz++) {
    for (let tx = Math.max(0, tx0 - 1); tx <= Math.min(N - 1, tx1 + 1); tx++) {
      const bridge = spans && reader.road!(tx, tz) && reader.water!(tx, tz) ? bridgeAt(spans, tx, tz) : null;
      // A wall of stone lies in the water; a timber deck on its legs lets the light under it, and lies there
      // only as its own shade (`wshade`, layers/water.ts).
      if (bridge?.kind === Road.street)
        for (let pz = tz * T; pz < (tz + 1) * T; pz++)
          for (let px = tx * T; px < (tx + 1) * T; px++) {
            const deck = deckY(bridge, ((bridge.alongX ? px : pz) + 0.5) / T);
            put(px, pz, deck - WATER_Y + PARAPET, BRIDGE);
          }
      const t = reader.tree(tx, tz);
      if (!t) continue;
      const stage = Math.min(3, t & 7);
      const foot = groundAt(tx + 0.5, tz + 0.5);
      const h = TREE_HEIGHT[stage]!;
      const r = TREE_RADIUS[stage]! * T;
      const cx = (tx + 0.5) * T;
      const cz = (tz + 0.5) * T;
      const leaf = CROWN[treeSpecies(t)] ?? palette.oakLeaf;
      for (let pz = Math.floor(cz - r); pz <= Math.ceil(cz + r); pz++)
        for (let px = Math.floor(cx - r); px <= Math.ceil(cx + r); px++) {
          const ex = (px + 0.5 - cx) / r;
          const ez = (pz + 0.5 - cz) / r;
          const k = 1 - (ex * ex + ez * ez);
          // A rounded crown: full height in the middle, about half at the rim.
          if (k > 0) put(px, pz, foot + h * (0.5 + 0.5 * Math.sqrt(k)), leaf);
        }
    }
  }
  return texels;
}

/** The ground's height over the water at every tile corner near water (elsewhere 0). */
export function standCorners(
  ground: (x: number, z: number) => number,
  near: Uint8Array,
  out: Float32Array = new Float32Array((MAP_SIZE + 1) * (MAP_SIZE + 1)),
): Float32Array {
  const N = MAP_SIZE;
  out.fill(0);
  for (let z = 0; z <= N; z++)
    for (let x = 0; x <= N; x++) {
      const on = (tx: number, tz: number): boolean =>
        tx >= 0 && tz >= 0 && tx < N && tz < N && near[tz * N + tx] === 1;
      if (on(x, z) || on(x - 1, z) || on(x, z - 1) || on(x - 1, z - 1)) out[z * (N + 1) + x] = ground(x, z);
    }
  return out;
}

/**
 * Paints the whole map into `out` (RGBA bytes, `STAND_SIZE` squared, row by row in z). `ground`
 * gives the ground's height above the water line at a tile corner (tiles; negative under water).
 * Pure: the same Mirror paints the same map.
 */
export function paintStandMap(
  reader: StandReader,
  ground: (x: number, z: number) => number,
  tint: TintOf = () => PLAIN,
  out: Uint8Array = new Uint8Array(STAND_SIZE * STAND_SIZE * 4),
): Uint8Array {
  const near = tilesByWater(reader.water?.bind(reader));
  out.fill(0);
  paintStandRect(reader, standCorners(ground, near), near, tint, out, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1);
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
  /** Whole paints, partial repaints, and the texels the last repaint painted. */
  paints = 0;
  repaints = 0;
  lastTexels = 0;
  private readonly trees = new Uint8Array(MAP_SIZE * MAP_SIZE);
  private readonly corner = new Float32Array((MAP_SIZE + 1) * (MAP_SIZE + 1));
  private near: Uint8Array = new Uint8Array(MAP_SIZE * MAP_SIZE);
  private boxes = new Map<number, string>();

  constructor(private readonly tint: TintOf = () => PLAIN) {
    this.texture = new DataTexture(this.bytes, STAND_SIZE, STAND_SIZE, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.uniforms = {
      uStand: { value: this.texture },
      uStandXf: { value: new Vector4(1 / MAP_SIZE, 1 / MAP_SIZE, 0, 0) },
    };
  }

  /** The buildings by water: where each stands and what it wears (a repaint or a new coat shows). */
  private boxesOf(reader: StandReader): Map<number, string> {
    const m = new Map<number, string>();
    for (const b of reader.buildings.values()) {
      const [x, z, w, d] = boxOf(b);
      let on = false;
      for (let tz = z; tz < z + d && !on; tz++)
        for (let tx = x; tx < x + w && !on; tx++) on = this.near[tz * MAP_SIZE + tx] === 1;
      if (!on) continue;
      const c = this.tint(b);
      m.set(b.id, [x, z, w, d, b.stage === 'built' ? 1 : 0, c.wall, c.roof].join(','));
    }
    return m;
  }

  paint(reader: StandReader, ground: (x: number, z: number) => number): void {
    this.near = tilesByWater(reader.water?.bind(reader));
    standCorners(ground, this.near, this.corner);
    this.bytes.fill(0);
    paintStandRect(reader, this.corner, this.near, this.tint, this.bytes, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1);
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
   * texels painted again (0: nothing by the water differed, nothing uploaded).
   */
  repaint(
    reader: StandReader,
    treeRects: readonly (readonly number[])[],
    buildings: boolean,
    roadRects: readonly (readonly number[])[] = [],
  ): number {
    let texels = 0;
    const redo = (x0: number, z0: number, x1: number, z1: number): void => {
      texels += paintStandRect(reader, this.corner, this.near, this.tint, this.bytes, x0, z0, x1, z1);
    };
    for (const r of treeRects) {
      for (let z = Math.max(0, r[1]!); z <= Math.min(MAP_SIZE - 1, r[3]!); z++)
        for (let x = Math.max(0, r[0]!); x <= Math.min(MAP_SIZE - 1, r[2]!); x++) {
          const t = reader.tree(x, z);
          if (t === this.trees[z * MAP_SIZE + x]) continue;
          this.trees[z * MAP_SIZE + x] = t;
          redo(x - 1, z - 1, x + 1, z + 1);
        }
    }
    if (buildings) {
      const next = this.boxesOf(reader);
      const box = (b: string): void => {
        const [x, z, w, d] = b.split(',').map(Number) as [number, number, number, number];
        redo(x, z, x + w - 1, z + d - 1);
      };
      for (const [id, b] of this.boxes) if (next.get(id) !== b) box(b);
      for (const [id, b] of next) if (this.boxes.get(id) !== b) box(b);
      this.boxes = next;
    }
    for (const r of roadRects) redo(r[0]!, r[1]!, r[2]!, r[3]!);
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
export const STAND_TAPS = 7;

const linear = (hex: number): string => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/**
 * GLSL: `qStandReflect(wp, away, slope, wobble, slide)`: what the mirrored view ray from the water
 * point `wp` meets, going `away` from the camera and climbing `slope` tiles a tile: its color, weighed by
 * its cover, and the cover (alpha). `wobble` (the ripples' lean) shakes the taps more the farther they
 * reach, and `slide` (0 to 1, the water's own strokes) slides them, so a tree lies in the river in
 * broken brushstrokes and not as a row of copies. A reflection thins with its length. Leaves take the
 * season: `uAutumn` and `uSnow` are the caller's.
 */
export const STAND_GLSL = /* glsl */ `
uniform sampler2D uStand;
uniform vec4 uStandXf;
vec4 qStandReflect(vec2 wp, vec2 away, float slope, vec2 wobble, float slide) {
  vec4 met = vec4(0.0);
  float s = 0.04 + slide * 0.2;
  float gap = 0.2;
  for (int k = 0; k < ${STAND_TAPS}; k++) {
    vec4 m = texture(uStand, (wp + away * s + wobble * (0.2 + s)) * uStandXf.xy);
    float ray = s * slope;
    float soft = 0.05 + ray * 0.18;
    // Painters stretch a reflection: what stands counts for a little more than its height.
    float hit = smoothstep(ray - soft, ray + soft, m.a * ${(STAND_TOP * 1.2).toFixed(2)}) * step(0.004, m.a);
    hit *= (1.0 - met.a) * (1.0 - 0.16 * s);
    met += vec4(m.rgb * m.rgb, 1.0) * hit;
    s += gap;
    gap *= 1.22;
  }
  // Kept as squares while they add up (near enough to linear light), then the season on what is leaf.
  float leaf = smoothstep(0.0, 0.12, met.g - max(met.r, met.b) * 1.02);
  float lum = dot(met.rgb, vec3(0.3, 0.55, 0.15));
  met.rgb = mix(met.rgb, ${linear(0xd39a3c)} * lum * 2.6, leaf * uAutumn * 0.75);
  met.rgb = mix(met.rgb, vec3(0.62, 0.68, 0.76) * met.a, leaf * uSnow * 0.55);
  return met;
}
`;
