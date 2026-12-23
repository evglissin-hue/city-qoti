// What the season's undertakings make of what the valley road pays (systems/carrier/index.ts): a fifth more
// for a town whose cart came up empty on principle, and double, once, for anything the fair on the hill
// road has not had from it yet.
import { content, undertakingById } from '@qoti/content';
import type { WorldState } from '../../contracts';
import { seasonTerm, undertaking } from './api';

/** Percent of the usual price by good index, or null when the road pays as it always does. */
export function roadPercent(state: WorldState): number[] | null {
  const bare = seasonTerm(state, 'empty-cart') ? undertakingById.get('nothing-bought-in')!.n.pay! : 0;
  const first = seasonTerm(state, 'first-of-a-kind') ? undertakingById.get('hill-fair')!.n.pay! : 0;
  if (bare === 0 && first === 0) return null;
  // The fair's card keeps the goods it has had in its data.
  const had = undertaking(state, 'hill-fair')?.data ?? [];
  return content.goods.map((_g, i) => 100 + bare + (had.includes(i) ? 0 : first));
}
