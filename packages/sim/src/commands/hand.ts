// The hand of undertakings (docs/spec/23-two-at-the-table.md, 6): keep a card and pass the rest, lay one
// down, ask somebody to the empty chair rather than wait for whoever's it is, and give toward an
// undertaking that is given to. A choice may be made again until the other side has made theirs.
import { undertakingById } from '@qoti/content';
import type { RejectReason, WorldState } from '../contracts';
import { isInt } from '../rules/geometry';
import { undertaking } from '../systems/hand/api';
import { choose, keepBlocked, layBlocked, sitBlocked, sitIn } from '../systems/hand/draft';
import { emitHand } from '../systems/hand/emit';
import { ruleOf } from '../systems/hand/rules';
import { recount } from '../systems/hand/season';
import type { HandlerFor } from './util';

export const keep: HandlerFor<'hand.keep'> = {
  type: 'hand.keep',
  validate: (state, seat, cmd) => keepBlocked(state, seat, cmd.card),
  apply: (state, seat, cmd, ctx) => choose(state, ctx, seat, cmd.card),
};

export const lay: HandlerFor<'hand.lay'> = {
  type: 'hand.lay',
  validate: (state, seat, cmd) => layBlocked(state, seat, cmd.card),
  apply: (state, seat, cmd, ctx) => choose(state, ctx, seat, cmd.card),
};

export const sit: HandlerFor<'hand.sit'> = {
  type: 'hand.sit',
  validate: (state, seat) => sitBlocked(state, seat),
  apply(state, seat, _cmd, ctx) {
    const other = state.hand.draft!.sits.find((s) => s !== seat);
    if (other !== undefined && other !== -1) sitIn(state, ctx, other);
  },
};

function giveBlocked(state: WorldState, card: unknown, n: unknown): RejectReason | null {
  if (typeof card !== 'string' || !isInt(n) || n <= 0) return 'INVALID';
  const u = undertaking(state, card);
  const def = undertakingById.get(card);
  const gift = ruleOf(card)?.give;
  if (!u || !def || !gift) return 'NOT_FOUND';
  if (u.kept !== undefined || u.broken) return 'TOO_LATE';
  if (gift.most(state, u, def) >= n) return null;
  return gift.what === 'coins' ? 'CANNOT_AFFORD' : 'LARDER_SHORT';
}

export const give: HandlerFor<'hand.give'> = {
  type: 'hand.give',
  validate: (state, _seat, cmd) => giveBlocked(state, cmd.card, cmd.n),
  apply(state, _seat, cmd, ctx) {
    const u = undertaking(state, cmd.card)!;
    ruleOf(cmd.card)!.give!.take(state, ctx, u, undertakingById.get(cmd.card)!, cmd.n);
    recount(state);
    emitHand(state, ctx);
  },
};
