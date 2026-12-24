// The lie of the land. The sim keeps the ground in levels half a tile high, so a hill is a flight of
// terraces: broad flat treads with a bank a tile wide between them, and a thin dark line wherever the pen
// finds the edge of one. Here the levels are read as what they are, a hill measured in whole steps, and the
// hill is drawn: every tile's middle moves off its level toward the mean of the ground round it, by half a
// level at most, so open country rolls.
//
// Drawing only, and a pure function of the map's heights and its river: the sim's levels are untouched, what
// is built stands on its own level pad (surface.ts), and by the river the ground keeps to its levels, for its
// banks are cut from those (river.ts). Where levels part by two or more it is a face, and the ground on
// either side of it keeps to itself.
import { MAP_SIZE, Water } from '@qoti/sim';

/** How far a tile's height is felt: a change of level moves the drawn ground within this many tiles. */
export const LIE_REACH = 4;
/** The most the ground is drawn off its level, in levels. */
export const LIE_MOST = 0.5;
const LIE_EASY = 0.42;

const SPAN = LIE_REACH * 2 + 1;
/** The weight of a tile `k` tiles off, one axis (two boxes of five laid over each other). */
const WEIGHT = Float64Array.from({ length: SPAN }, (_, i) => (5 - Math.abs(i - LIE_REACH)) / 25);
/** The share of river in reach at which the ground begins to keep to its levels, and at which it does. */
const RIVER_FELT = 0.02;
const RIVER_HOLDS = 0.16;

export interface LieReader {
  height(x: number, z: number): number;
  water(x: number, z: number): number;
}

/** The level the ground is drawn at on a tile before any of this (`rimLevel`, surface.ts). */
type LevelAt = (r: LieReader, x: number, z: number) => number;

const clampTile = (v: number): number => (v < 0 ? 0 : v >= MAP_SIZE ? MAP_SIZE - 1 : v);

/** What a tile is to its neighbors here. */
const DRY = 0;
const POND = 1;
const RIVER = 2;

let levels = new Float32Array(0);
let wets = new Uint8Array(0);

/** Reads the levels and the water of [x0 - reach, x0 + w + reach) x [z0 - reach, ...) into the scratch. */
function read(r: LieReader, x0: number, z0: number, w: number, h: number, levelAt: LevelAt): number {
  const stride = w + 2 * LIE_REACH;
  const n = stride * (h + 2 * LIE_REACH);
  if (levels.length < n) {
    levels = new Float32Array(n);
    wets = new Uint8Array(n);
  }
  let i = 0;
  for (let dz = -LIE_REACH; dz < h + LIE_REACH; dz++) {
    const z = clampTile(z0 + dz);
    for (let dx = -LIE_REACH; dx < w + LIE_REACH; dx++, i++) {
      const x = clampTile(x0 + dx);
      const wet = r.water(x, z);
      wets[i] = !wet ? DRY : wet === Water.pond ? POND : RIVER;
      levels[i] = wet ? 0 : levelAt(r, x, z);
    }
  }
  return stride;
}

/** How far off its level the tile at `i` of the scratch is drawn, in levels. */
function off(i: number, stride: number): number {
  const own = levels[i]!;
  /** The mean difference round it, and the same of what lies within a step of it; and the river's share. */
  let sum = 0;
  let near = 0;
  let river = 0;
  let face = false;
  let j = i - LIE_REACH * (stride + 1);
  for (let b = 0; b < SPAN; b++, j += stride - SPAN) {
    const wz = WEIGHT[b]!;
    for (let a = 0; a < SPAN; a++, j++) {
      const wet = wets[j]!;
      if (wet !== DRY) {
        if (wet === RIVER) river += wz * WEIGHT[a]!;
        continue;
      }
      const l = levels[j]!;
      if (!face) {
        const across = a > 0 && wets[j - 1] === DRY ? l - levels[j - 1]! : 0;
        const down = b > 0 && wets[j - stride] === DRY ? l - levels[j - stride]! : 0;
        face = across > 1 || across < -1 || down > 1 || down < -1;
      }
      const d = l - own;
      if (d === 0) continue;
      const v = wz * WEIGHT[a]! * d;
      sum += v;
      if (d === 1 || d === -1) near += v;
    }
  }
  if (face) sum = near;
  if (sum === 0) return 0;
  const t = Math.min(1, Math.max(0, (river - RIVER_FELT) / (RIVER_HOLDS - RIVER_FELT)));
  sum *= 1 - t * t * (3 - 2 * t);
  const v = Math.abs(sum);
  // Level ground stays exactly level (and one quad a tile, layers/terrain.ts).
  if (v < 0.004) return 0;
  // In the crook of a steep place the mean lies farther off than half a level: it leans toward that and
  // never reaches it.
  const over = (v - LIE_EASY) / (LIE_MOST - LIE_EASY);
  return over <= 0 ? sum : Math.sign(sum) * (LIE_EASY + (LIE_MOST - LIE_EASY) * (over / (1 + over)));
}

/** How far off its level a land tile's middle is drawn, in levels (within LIE_MOST either way). */
export function lieOff(r: LieReader, tx: number, tz: number, levelAt: LevelAt): number {
  const stride = read(r, tx, tz, 1, 1, levelAt);
  return off(LIE_REACH * (stride + 1), stride);
}

/** `lieOff` of every tile of a block, row by row, into `out`. */
export function lieBlock(
  r: LieReader,
  x0: number,
  z0: number,
  w: number,
  h: number,
  levelAt: LevelAt,
  out: Float32Array,
): void {
  const stride = read(r, x0, z0, w, h, levelAt);
  for (let z = 0; z < h; z++) {
    // (Past the edge of the map a tile lies as the last one on it does, as it does when asked for alone.)
    const row = (clampTile(z0 + z) - z0 + LIE_REACH) * stride + LIE_REACH - x0;
    for (let x = 0; x < w; x++) out[z * w + x] = off(row + clampTile(x0 + x), stride);
  }
}

/** A map that tells of its changes (the client's Mirror). */
interface Watched extends LieReader {
  onChange(cb: (c: LieChange) => void): () => void;
}
interface LieChange {
  full?: boolean;
  rects: ReadonlyMap<string, readonly (readonly number[])[]>;
}

const kept = new WeakMap<object, Float32Array>();

/**
 * `lieOff`, kept for a map that tells of its changes (folk ask for the ground under them every frame): a
 * change of height or water forgets the tiles that felt it. A plain reader is worked out as asked.
 */
export function lieAt(r: LieReader, tx: number, tz: number, levelAt: LevelAt): number {
  if (typeof (r as Partial<Watched>).onChange !== 'function') return lieOff(r, tx, tz, levelAt);
  let field = kept.get(r);
  if (!field) {
    const own = new Float32Array(MAP_SIZE * MAP_SIZE).fill(NaN);
    field = own;
    kept.set(r, own);
    (r as Watched).onChange((c) => {
      if (c.full) own.fill(NaN);
      else
        for (const layer of ['height', 'water'])
          for (const [x0, z0, x1, z1] of c.rects.get(layer) ?? [])
            for (let z = clampTile(z0! - LIE_REACH); z <= clampTile(z1! + LIE_REACH); z++)
              own.fill(
                NaN,
                z * MAP_SIZE + clampTile(x0! - LIE_REACH),
                z * MAP_SIZE + clampTile(x1! + LIE_REACH) + 1,
              );
    });
  }
  const i = tz * MAP_SIZE + tx;
  const v = field[i]!;
  return Number.isNaN(v) ? (field[i] = lieOff(r, tx, tz, levelAt)) : v;
}
