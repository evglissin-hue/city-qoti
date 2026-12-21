// The agreement commands validate and store: taking an offer on or turning it down.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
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
