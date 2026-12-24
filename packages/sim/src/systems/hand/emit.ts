import type { TickCtx, WorldState } from '../../contracts';
import { handView } from '../../view/hand';

/** Tells both screens how the table stands. */
export function emitHand(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'hand.updated', h: handView(state) });
}
