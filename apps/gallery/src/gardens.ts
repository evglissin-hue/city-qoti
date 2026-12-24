// What people plant (?scene=gardens&debug): the game's own renderer over a made-up green with every planted
// piece on it, in rows, in runs, before homes and behind them (`gardensShowcase.ts`). See valleyPage.ts for
// the address and for `window.__valley`.
import { GARDEN_PLACES, gardensValley } from '../../client/src/render/gardensShowcase';
import { valleyPage } from './valleyPage';

/** Runs the gardens page in place of the gallery's own scene. */
export function runGardens(q: URLSearchParams): void {
  valleyPage(q, gardensValley(), GARDEN_PLACES, GARDEN_PLACES.lane);
}
