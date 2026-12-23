// The counts that go by what stands in town (a painted row, an avenue, a swing by every door) are made
// again after a turn's commands, so a player who paints a door with the clock stopped sees it counted.
import type { TickCtx, WorldState } from '../../contracts';
import { emitHand } from './emit';
import { recount } from './season';
import { ruleOf } from './rules';

export function recountAfter(state: WorldState, ctx: TickCtx): void {
  const season = state.hand.season;
  if (!season || !season.cards.some((u) => u.kept === undefined && ruleOf(u.card)?.live)) return;
  const before = season.cards.map((u) => u.value).join();
  const force = season.force;
  recount(state, true);
  if (season.cards.map((u) => u.value).join() !== before || season.force !== force) emitHand(state, ctx);
}
