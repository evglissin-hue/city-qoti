// The agreement commands validate and store: taking an offer on, turning it down, and taking the
// answer back while the offer still waits.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { Agreement, Command, WorldState } from '../../src/contracts';
import { hamletFixture } from '../fixtures/hamlet';
import { flatWorld, rejection, run } from '../helpers';

function town(): WorldState {
  const state = hamletFixture().state;
  state.charter.rank = 'town';
  return state;
}

function offer(state: WorldState, id: number, status: Agreement['status'] = 'offered'): void {
  state.agreements.list.push({
    id,
    neighbor: content.neighbors[0]!.id,
    good: 0,
    amount: 10,
    price: 50,
    fee: 20,
    offeredDay: 3,
    deadline: 12,
    status,
    delivered: 0,
  });
}

const tryCmd = (state: WorldState, cmd: unknown, seat: 0 | 1 = 0): string | undefined =>
  rejection(run(state, cmd as Command, seat));
const statusOf = (state: WorldState, id: number): string | undefined =>
  state.agreements.list.find((a) => a.id === id)?.status;

describe('agreement.accept', () => {
  it('takes an offer on, records the seat and pushes the event', () => {
    const state = town();
    offer(state, 1);
    const ctx = run(state, { t: 'agreement.accept', id: 1 }, 1);
    expect(rejection(ctx)).toBeUndefined();
    expect(state.agreements.list[0]).toMatchObject({ status: 'accepted', acceptedBy: 1 });
    expect(ctx.events.find((e) => e.e === 'agreements.updated')).toMatchObject({
      a: [{ id: 1, status: 'accepted', acceptedBy: 1 }],
    });
  });

  it('stops at the cap of contracts under way, and a finished one frees a place', () => {
    const state = town();
    const max = content.agreements.acceptedMax;
    for (let id = 1; id <= max + 1; id++) offer(state, id);
    for (let id = 1; id <= max; id++) expect(tryCmd(state, { t: 'agreement.accept', id })).toBeUndefined();
    const ctx = run(state, { t: 'agreement.accept', id: max + 1 });
    expect(rejection(ctx)).toBe('TOO_MANY');
    expect(ctx.events.map((e) => e.e)).not.toContain('agreements.updated');
    expect(statusOf(state, max + 1)).toBe('offered');
    state.agreements.list[0]!.status = 'kept';
    expect(tryCmd(state, { t: 'agreement.accept', id: max + 1 })).toBeUndefined();
  });

  it('refuses what is not on offer, bad ids, low rank and a sandbox', () => {
    const state = town();
    offer(state, 1, 'declined');
    offer(state, 2, 'accepted');
    expect(tryCmd(state, { t: 'agreement.accept', id: 1 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'agreement.accept', id: 2 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'agreement.accept', id: 9 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'agreement.accept', id: 'one' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'agreement.accept', id: 1.5 })).toBe('INVALID');
    const low = hamletFixture().state;
    offer(low, 1);
    expect(tryCmd(low, { t: 'agreement.accept', id: 1 })).toBe('LOCKED');
    expect(statusOf(low, 1)).toBe('offered');
    const sandbox = flatWorld();
    offer(sandbox, 1);
    expect(tryCmd(sandbox, { t: 'agreement.accept', id: 1 })).toBe('NOT_ALLOWED');
  });
});

describe('agreement.decline', () => {
  it('turns an offer down and pushes the event', () => {
    const state = town();
    offer(state, 1);
    const ctx = run(state, { t: 'agreement.decline', id: 1 });
    expect(rejection(ctx)).toBeUndefined();
    expect(statusOf(state, 1)).toBe('declined');
    expect(ctx.events.find((e) => e.e === 'agreements.updated')).toMatchObject({
      a: [{ id: 1, status: 'declined' }],
    });
  });

  it('refuses one that is not on offer, bad ids, low rank and a sandbox', () => {
    const state = town();
    offer(state, 1, 'accepted');
    expect(tryCmd(state, { t: 'agreement.decline', id: 1 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'agreement.decline', id: 7 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'agreement.decline', id: null })).toBe('INVALID');
    expect(statusOf(state, 1)).toBe('accepted');
    const low = hamletFixture().state;
    offer(low, 1);
    expect(tryCmd(low, { t: 'agreement.decline', id: 1 })).toBe('LOCKED');
    const sandbox = flatWorld();
    offer(sandbox, 1);
    expect(tryCmd(sandbox, { t: 'agreement.decline', id: 1 })).toBe('NOT_ALLOWED');
  });
});

describe('agreement.reopen', () => {
  /** A town standing on a day of the valley, so an offer made on day 3 has waited `day - 3` days. */
  function townOn(day: number): WorldState {
    const state = town();
    state.tick = day * TICKS_PER_DAY;
    return state;
  }

  it('returns a declined offer to the table and pushes the event', () => {
    const state = townOn(3);
    offer(state, 1);
    expect(tryCmd(state, { t: 'agreement.decline', id: 1 })).toBeUndefined();
    const ctx = run(state, { t: 'agreement.reopen', id: 1 }, 1);
    expect(rejection(ctx)).toBeUndefined();
    expect(statusOf(state, 1)).toBe('offered');
    expect(ctx.events.find((e) => e.e === 'agreements.updated')).toMatchObject({
      a: [{ id: 1, status: 'offered' }],
    });
    // On the table again, it can be answered again.
    expect(tryCmd(state, { t: 'agreement.accept', id: 1 })).toBeUndefined();
  });

  it('returns an accepted one nothing has been sent on, forgets who took it and frees its place', () => {
    const state = townOn(3);
    const max = content.agreements.acceptedMax;
    for (let id = 1; id <= max + 1; id++) offer(state, id);
    for (let id = 1; id <= max; id++) expect(tryCmd(state, { t: 'agreement.accept', id }, 1)).toBeUndefined();
    expect(tryCmd(state, { t: 'agreement.accept', id: max + 1 })).toBe('TOO_MANY');
    expect(tryCmd(state, { t: 'agreement.reopen', id: 1 })).toBeUndefined();
    const row = state.agreements.list[0]!;
    expect(row.status).toBe('offered');
    expect('acceptedBy' in row).toBe(false);
    expect(tryCmd(state, { t: 'agreement.accept', id: max + 1 })).toBeUndefined();
  });

  it('refuses once goods have gone, once the wait has run out, and what was never answered', () => {
    const state = townOn(3);
    offer(state, 1, 'accepted');
    state.agreements.list[0]!.delivered = 1;
    offer(state, 2, 'offered');
    offer(state, 3, 'kept');
    offer(state, 4, 'short');
    offer(state, 5, 'lapsed');
    offer(state, 6, 'declined');
    for (const id of [1, 2, 3, 4, 5, 9]) {
      expect(tryCmd(state, { t: 'agreement.reopen', id }), String(id)).toBe('NOT_FOUND');
    }
    // The last day of the wait still answers; the day the offer would have lapsed does not.
    const wait = content.agreements.waitDays;
    state.tick = (3 + wait - 1) * TICKS_PER_DAY;
    const last = run(state, { t: 'agreement.reopen', id: 6 });
    expect(rejection(last)).toBeUndefined();
    state.agreements.list[5]!.status = 'declined';
    state.tick = (3 + wait) * TICKS_PER_DAY;
    const late = run(state, { t: 'agreement.reopen', id: 6 });
    expect(rejection(late)).toBe('NOT_FOUND');
    expect(late.events.map((e) => e.e)).not.toContain('agreements.updated');
    expect(statusOf(state, 6)).toBe('declined');
  });

  it('either seat may take back the answer the other gave', () => {
    const state = townOn(3);
    offer(state, 1);
    offer(state, 2);
    expect(tryCmd(state, { t: 'agreement.accept', id: 1 }, 0)).toBeUndefined();
    expect(tryCmd(state, { t: 'agreement.reopen', id: 1 }, 1)).toBeUndefined();
    expect(tryCmd(state, { t: 'agreement.decline', id: 2 }, 1)).toBeUndefined();
    expect(tryCmd(state, { t: 'agreement.reopen', id: 2 }, 0)).toBeUndefined();
    expect([statusOf(state, 1), statusOf(state, 2)]).toEqual(['offered', 'offered']);
  });

  it('refuses bad ids, low rank and a sandbox', () => {
    const state = townOn(3);
    offer(state, 1, 'declined');
    expect(tryCmd(state, { t: 'agreement.reopen', id: 'one' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'agreement.reopen', id: 1.5 })).toBe('INVALID');
    const low = hamletFixture().state;
    low.tick = 3 * TICKS_PER_DAY;
    offer(low, 1, 'declined');
    expect(tryCmd(low, { t: 'agreement.reopen', id: 1 })).toBe('LOCKED');
    expect(statusOf(low, 1)).toBe('declined');
    const sandbox = flatWorld();
    offer(sandbox, 1, 'declined');
    expect(tryCmd(sandbox, { t: 'agreement.reopen', id: 1 })).toBe('NOT_ALLOWED');
  });
});
