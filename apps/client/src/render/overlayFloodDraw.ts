// P12F: the Floodplain overlay's shelter reading (docs/build/cycle-p12-one-valley.md, Water meadows).
// The floodplain is sky blue; where the bank's reeds, ponds, hedges and trees shelter a chunk
// (`mirror.shelter`, 0 to content's `full`) its tiles shade toward a bluish green and thin out, and at
// full shelter they are green outright: ground the river will leave alone. Okabe and Ito's sky blue
// and bluish green, told apart by lightness and by the alpha as well as by hue.
import { floodShelter } from '@qoti/content';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, type ShelterView } from '@qoti/sim';
import { Color } from 'three';
import type { Rgba } from './drape';

/** Open floodplain. */
export const FLOOD_OPEN_COLOR = 0x56b4e9;
/** Floodplain in a fully sheltered chunk. */
export const FLOOD_SHELTERED_COLOR = 0x009e73;
/** Alpha of open floodplain, in fair weather and while a flood stands. */
export const FLOOD_ALPHA = 0.3;
export const FLOOD_ALPHA_FLOODING = 0.5;
/** Alpha of floodplain in a fully sheltered chunk (the water never stands there). */
export const FLOOD_ALPHA_SHELTERED = 0.36;

/** Shelter per chunk as a share, 0 to 1. */
export function shelterShares(view: ShelterView | null | undefined): Map<number, number> {
  const out = new Map<number, number>();
  for (const [chunk, s] of view?.chunks ?? [])
    out.set(chunk, Math.max(0, Math.min(1, s / floodShelter.full)));
  return out;
}

/** The chunk of a tile. */
export function chunkOfTile(x: number, z: number): number {
  return Math.floor(z / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(x / CHUNK_SIZE);
}

const open = new Color(FLOOD_OPEN_COLOR);
const safe = new Color(FLOOD_SHELTERED_COLOR);

/**
 * A floodplain tile's wash for its chunk's shelter share: sky blue on bare bank, green at full
 * shelter (and no deeper in a flood, since the water leaves it alone), a blend between.
 */
export function floodTint(share: number, flooding: boolean): Rgba {
  const t = Math.max(0, Math.min(1, share));
  const base = flooding ? FLOOD_ALPHA_FLOODING : FLOOD_ALPHA;
  if (t >= 1) return [safe.r, safe.g, safe.b, FLOOD_ALPHA_SHELTERED];
  // Short of full the river still comes: mostly blue, a hint of what has been planted.
  const k = t * 0.6;
  return [
    open.r + (safe.r - open.r) * k,
    open.g + (safe.g - open.g) * k,
    open.b + (safe.b - open.b) * k,
    base,
  ];
}
