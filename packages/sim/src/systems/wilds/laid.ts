// What stood on ground the valley took: lifted off it in the night, laid by, and put down again free
// wherever the two of you would sooner have it (docs/spec/23-two-at-the-table.md, 7).
import type { TickCtx, WorldState } from '../../contracts';
import { wildsView } from '../../view/wilds';

/** How many of a piece are laid by. */
export function laidBy(state: WorldState, def: string): number {
  return state.wilds.laidBy.find(([d]) => d === def)?.[1] ?? 0;
}

/** Of `n` such pieces, how many are still to be paid for: none, while the ones laid by last. */
export function stillOwed(state: WorldState, def: string, n = 1): number {
  return Math.max(0, n - laidBy(state, def));
}

/** Takes `n` of them off the pile, or as many as are on it. */
export function takeLaid(state: WorldState, ctx: TickCtx, def: string, n = 1): void {
  const row = state.wilds.laidBy.find(([d]) => d === def);
  if (!row) return;
  row[1] -= Math.min(row[1], n);
  if (row[1] === 0) state.wilds.laidBy = state.wilds.laidBy.filter((r) => r !== row);
  ctx.events.push({ e: 'wilds.updated', w: wildsView(state) });
}
