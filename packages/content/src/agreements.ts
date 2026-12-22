// Trade contracts (docs/build/i4-wave-notes.md, Rulings 32 to 34; the archive's "deliver 200 wool by
// Autumn day 5"). I4D owns these numbers; all (tune).
import type { AgreementTuning } from './types';

export const AGREEMENTS: AgreementTuning = {
  offerDays: [1, 4],
  openMax: 2,
  acceptedMax: 2,
  waitDays: 3,
  amountPermille: 400,
  // Half: the town goes on eating and buying from the same shelves while the cart waits for its mornings,
  // and a contract for all it could spare was missed four times in five.
  sparePermille: 500,
  amountMin: 10,
  pricePermille: 1250,
  feePermille: 500,
  deadlineDays: 8,
  renownKept: 2,
  renownShort: 1,
};
