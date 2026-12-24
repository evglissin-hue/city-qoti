// No two alike. A flower piece's look (the pot it is, and what somebody has planted in it) is picked from a
// hash of the place it stands on, so a row of pots or a drift is not one piece stamped, and both players see
// the same look at the same place. Nothing is saved: a look is a pure function of (kit, fx, fz).
import { artKitId, PLANTINGS, POT_LOOKS } from '@qoti/art';
import { content } from '@qoti/content';
import { placeHash } from '../state/placeHash';

/** How many looks what is made of a piece has (the kits read `params.variant`), a draw each. Others have one. */
export const DECOR_VARIANTS: ReadonlyMap<string, number> = new Map([['planter', POT_LOOKS]]);

const kitOf = (defId: string): string => {
  const def = content.decorById.get(defId);
  return def ? artKitId(def.art) : '';
};

/** The number of looks of a decor def (1 when it has no variants). */
export function variantCount(defId: string): number {
  return DECOR_VARIANTS.get(kitOf(defId)) ?? 1;
}

/** The look of the piece of `defId` standing at (fx, fz): 0 to variantCount - 1. */
export function decorVariant(defId: string, fx: number, fz: number): number {
  const n = variantCount(defId);
  return n <= 1 ? 0 : placeHash(fx, fz) % n;
}

/** How many ways a def is planted (`params.planting`): it costs no draw, since the made part is the same. */
export const plantingCount = (defId: string): number => PLANTINGS[kitOf(defId)] ?? 1;

/** What somebody has planted in the piece standing at (fx, fz): 0 to plantingCount - 1. */
export function decorPlanting(defId: string, fx: number, fz: number): number {
  const n = plantingCount(defId);
  return n <= 1 ? 0 : placeHash(fx, fz, 29) % n;
}
