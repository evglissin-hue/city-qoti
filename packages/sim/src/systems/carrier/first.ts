// P12I: which goods the carrier sells, and which may be put first (docs/build/cycle-p12-one-valley.md,
// The trade page). Pure readers of the carrier's terms, content and the rank, shared by the command
// (carrier.setFirst) and the trade page's view, so the button and the refusal always agree.
import { content } from '@qoti/content';
import type { FirstRefusal, TradeKept, WorldState } from '../../contracts';
import { isMasterGood } from '../../state/masters';
import { familyIndex } from '../../state/zones';
import { INPUT_ONLY } from '../market/balances';
import { someoneBuys } from './sellers';
import { firstLimit } from './standing';

/** Why the carrier never sells a good (its family's switch or rule, no buyer, only an input), or null. */
export function keptReason(state: WorldState, good: number): TradeKept | null {
  const def = content.goods[good];
  if (!def) return 'nobody';
  const t = state.carrier.families[familyIndex(def.family)]!;
  if (INPUT_ONLY.has(def.id) && !isMasterGood(good)) return 'input';
  if (t.rule === 'never') return 'never';
  if (!t.sell) return 'switch';
  if (!someoneBuys(state, good)) return 'nobody';
  return null;
}

/**
 * Why a good cannot be put first now, or null when it can (a good already first reads null). `kept`
 * is the good's `keptReason`, and `limitKnown` the valley's `firstLimit`, when the caller has them.
 */
export function firstRefusal(
  state: WorldState,
  good: number,
  kept: TradeKept | null | undefined = undefined,
  limitKnown?: number,
): FirstRefusal | null {
  const limit = limitKnown ?? firstLimit(state);
  if (limit <= 0) return 'hamlet';
  const first = state.carrier.first;
  if (first.includes(good)) return null;
  if ((kept === undefined ? keptReason(state, good) : kept) !== null) return 'notSold';
  return first.length >= limit ? 'full' : null;
}
