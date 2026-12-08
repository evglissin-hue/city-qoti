// P8G: no two alike. A flower piece's look (bloom layout and colors) is picked from a hash of the
// place it stands on, so a drift or a row of beds is not one piece stamped, and both players see
// the same look at the same place. Nothing is saved: the look is a pure function of (kit, fx, fz).
import { artKitId } from '@qoti/art';
import { content } from '@qoti/content';
import { placeHash } from '../state/placeHash';

/** How many looks each art kit has (the kits read `params.variant`). Others have one. */
export const DECOR_VARIANTS: ReadonlyMap<string, number> = new Map([
  ['flower-bed', 3],
  ['wildflower-drift', 4],
]);

/** The number of looks of a decor def (1 when it has no variants). */
export function variantCount(defId: string): number {
  const def = content.decorById.get(defId);
  return (def && DECOR_VARIANTS.get(artKitId(def.art))) || 1;
}

/** The look of the piece of `defId` standing at (fx, fz): 0 to variantCount - 1. */
export function decorVariant(defId: string, fx: number, fz: number): number {
  const n = variantCount(defId);
  return n <= 1 ? 0 : placeHash(fx, fz) % n;
}
