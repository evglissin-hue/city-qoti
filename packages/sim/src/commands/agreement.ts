// Trade contracts, "agreements" in code (docs/build/i4-wave-notes.md, Rulings 32 to 34): a seat takes
// a neighbor's offer or turns it down, and may take that answer back while the offer still waits.
// The handlers store the answer; delivery and judging are the agreements system's.
import { content } from '@qoti/content';
import type { Agreement, SeatId, WorldState } from '../contracts';
import { isInt } from '../rules/geometry';
import { isStandard } from '../state/hamlet';
import { rankAtLeast } from '../state/village';
import { dayIndex } from '../systems/economy/time';
import { agreementViews } from '../view/agreements';
import type { HandlerFor } from './util';

const offered = (state: WorldState, id: unknown): Agreement | undefined =>
  isInt(id) ? state.agreements.list.find((a) => a.id === id && a.status === 'offered') : undefined;

/**
 * An answer that can still be taken back: a declined offer, or an accepted one nothing has been sent
 * on, while the offer's wait has not run out (after that it would have lapsed anyway).
 */
const answered = (state: WorldState, id: unknown): Agreement | undefined => {
  if (!isInt(id)) return undefined;
  const a = state.agreements.list.find((x) => x.id === id);
  if (!a) return undefined;
  if (a.status !== 'declined' && !(a.status === 'accepted' && a.delivered === 0)) return undefined;
  return dayIndex(state.tick) - a.offeredDay < content.agreements.waitDays ? a : undefined;
};

/** Contracts are a standard valley's, from Town rank. */
function gate(
  state: WorldState,
  id: unknown,
  find: (state: WorldState, id: unknown) => Agreement | undefined = offered,
): 'NOT_ALLOWED' | 'LOCKED' | 'INVALID' | 'NOT_FOUND' | null {
  if (!isStandard(state)) return 'NOT_ALLOWED';
  if (!rankAtLeast(state, 'town')) return 'LOCKED';
  if (!isInt(id)) return 'INVALID';
  return find(state, id) ? null : 'NOT_FOUND';
}

export const accept: HandlerFor<'agreement.accept'> = {
  type: 'agreement.accept',
  validate(state, _seat, cmd) {
    const bad = gate(state, cmd.id);
    if (bad) return bad;
    let taken = 0;
    for (const a of state.agreements.list) if (a.status === 'accepted') taken++;
    return taken >= content.agreements.acceptedMax ? 'TOO_MANY' : null;
  },
  apply(state, seat: SeatId, cmd, ctx) {
    const a = offered(state, cmd.id)!;
    a.status = 'accepted';
    a.acceptedBy = seat;
    ctx.events.push({ e: 'agreements.updated', a: agreementViews(state) });
  },
};

export const decline: HandlerFor<'agreement.decline'> = {
  type: 'agreement.decline',
  validate(state, _seat, cmd) {
    return gate(state, cmd.id);
  },
  apply(state, _seat, cmd, ctx) {
    offered(state, cmd.id)!.status = 'declined';
    ctx.events.push({ e: 'agreements.updated', a: agreementViews(state) });
  },
};

export const reopen: HandlerFor<'agreement.reopen'> = {
  type: 'agreement.reopen',
  validate(state, _seat, cmd) {
    return gate(state, cmd.id, answered);
  },
  apply(state, _seat, cmd, ctx) {
    const a = answered(state, cmd.id)!;
    a.status = 'offered';
    delete a.acceptedBy;
    ctx.events.push({ e: 'agreements.updated', a: agreementViews(state) });
  },
};
