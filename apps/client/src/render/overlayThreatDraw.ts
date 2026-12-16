// P12B: the Threat overlay's watched wash (docs/build/cycle-p12-one-valley.md, Danger in both lenses):
// a soft, low-contrast blue where the town has eyes tonight (the sim's `watched` flags, one byte a
// tile, read through WATCHED_TONIGHT and WATCHED_NOW together), draped per chunk as the Town
// overlay's footfall wash is, corners averaging their four tiles so it falls off with no hard edge.
// One tint, quiet enough to sit under the Watch's deep blue discs and the orange edge band, and pale
// enough to read on night ground as well as by day.
import { CHUNK_SIZE, MAP_SIZE, WATCHED_NOW, WATCHED_TONIGHT, type MapReader } from '@qoti/sim';
import { Color, type BufferGeometry } from 'three';
import { drapeGrid, mergeDrapes, type Rgba } from './drape';

const N = MAP_SIZE;

/** The bits the wash shows: eyes tonight, and eyes now (a crowd on the benches, the Watch out). */
export const WATCHED_WASH_MASK = WATCHED_TONIGHT | WATCHED_NOW;
/** The wash's tint: Okabe and Ito's sky blue, the overlay's blue family, lighter than the Watch's reach. */
export const WATCHED_WASH_COLOR = 0x56b4e9;
/** The wash's strongest alpha: soft, so roofs and lanterns read through it. */
export const WATCHED_WASH_ALPHA = 0.26;

/** True when the tile is watched by the wash's reading (0 outside the map). */
export function washed(flags: Uint8Array, x: number, z: number): number {
  if (x < 0 || z < 0 || x >= N || z >= N) return 0;
  return (flags[z * N + x]! & WATCHED_WASH_MASK) !== 0 ? 1 : 0;
}

/**
 * The wash's alpha at a grid corner (x, z): the share of its four tiles that are watched, times the
 * strongest alpha, so a watched block reads full and its edge fades over a tile.
 */
export function washAlpha(flags: Uint8Array, x: number, z: number): number {
  const t =
    (washed(flags, x - 1, z - 1) + washed(flags, x, z - 1) + washed(flags, x - 1, z) + washed(flags, x, z)) /
    4;
  return t * WATCHED_WASH_ALPHA;
}

/** The watched wash as one geometry, or null when nothing is watched (or no flags have come yet). */
export function watchedWash(reader: MapReader, flags: Uint8Array | null | undefined): BufferGeometry | null {
  if (!flags || flags.length < N * N) return null;
  const c = new Color(WATCHED_WASH_COLOR);
  const sheets: BufferGeometry[] = [];
  const busy = (cx: number, cz: number): boolean => {
    for (let z = Math.max(0, cz - 1); z < Math.min(N, cz + CHUNK_SIZE + 1); z++)
      for (let x = Math.max(0, cx - 1); x < Math.min(N, cx + CHUNK_SIZE + 1); x++)
        if (flags[z * N + x]! & WATCHED_WASH_MASK) return true;
    return false;
  };
  for (let cz = 0; cz < N; cz += CHUNK_SIZE)
    for (let cx = 0; cx < N; cx += CHUNK_SIZE) {
      if (!busy(cx, cz)) continue;
      sheets.push(
        drapeGrid(
          reader,
          cx,
          cz,
          cx + CHUNK_SIZE,
          cz + CHUNK_SIZE,
          (x, z): Rgba => [c.r, c.g, c.b, washAlpha(flags, x, z)],
          0.03,
        ),
      );
    }
  return sheets.length > 0 ? mergeDrapes(sheets) : null;
}
