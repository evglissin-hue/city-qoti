// A contract judged at 23:54 (docs/build/i4-wave-notes.md, Ruling 34): sent in full, kept, with
// renown and the count; short at its deadline, the fee for each unit missing from coins in hand only
// (the rest waived), a little renown lost, and nothing else.
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { countOf } from '../../src/conditions';
import { agreements, CLOSED_KEEP_DAYS, judgeAgreements } from '../../src/systems/agreements';
import { agreementsKept } from '../../src/systems/agreements/api';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { good } from '../ledger/helpers';
import { accepted, townFixture } from './helpers';
import { content } from '@qoti/content';

const cheese = good('cheese');
const FORFEITS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'forfeits');

/** 23:54 on a day (days since the valley began). */
function judgeOn(state: WorldState, day: number) {
  state.tick = tickAt(0, 0, 1, 23) + day * TICKS_PER_DAY + 180;
  const ctx = createTickCtx(state);
  agreements.tick(state, ctx);
  return ctx.events;
}

const stockOf = (state: WorldState) => state.buildings.map((b) => [...(b.rt?.store ?? [])]);

describe('judging a contract', () => {
  it('keeps one sent in full: renown, the count and a letter, the same night it is done', () => {
    const { state } = townFixture();
    state.renown.points = 10;
    const a = accepted(state, { good: cheese, amount: 20, delivered: 20, deadline: 8 });
    const events = judgeOn(state, 3);
    expect(a.status).toBe('kept');
    expect(state.agreements.kept).toBe(1);
    expect(agreementsKept(state)).toBe(1);
    expect(countOf(state, 'agreementsKept')).toBe(1);
    expect(state.renown.points).toBe(10 + content.agreements.renownKept);
    expect(events.some((e) => e.e === 'notify' && e.kind === 'letter')).toBe(true);
    expect(events.some((e) => e.e === 'agreements.updated')).toBe(true);
  });

  it('waits while goods are still owed before the deadline', () => {
    const { state } = townFixture();
    const a = accepted(state, { good: cheese, amount: 20, delivered: 5, deadline: 8 });
    expect(judgeOn(state, 7)).toEqual([]);
    expect(a.status).toBe('accepted');
  });

  it('charges a short one the fee for each unit missing from coins in hand, takes renown, and nothing else', () => {
    const { state } = townFixture();
    state.renown.points = 10;
    state.economy.treasury = 100_000;
    const a = accepted(state, { good: cheese, amount: 20, delivered: 5, fee: 150, deadline: 8 });
    const before = moneySnapshot(state);
    const stock = stockOf(state);
    const savings = state.households.map((h) => h.savings);
    const events = judgeOn(state, 8);
    expect(a.status).toBe('short');
    expect(state.agreements.short).toBe(1);
    expect(state.agreements.kept).toBe(0);
    expect(state.economy.treasury).toBe(100_000 - 15 * 150);
    expect(state.economy.today.money[FORFEITS]).toBe(15 * 150);
    expect(state.renown.points).toBe(10 - content.agreements.renownShort);
    expect(stockOf(state)).toEqual(stock);
    expect(state.households.map((h) => h.savings)).toEqual(savings);
    const letters = events.flatMap((e) => (e.e === 'notify' && e.kind === 'letter' ? [e.text] : []));
    expect(letters.some((t) => /5 cheese of the 20 agreed/.test(t))).toBe(true);
    expectMoneyInvariant(before, state);
  });

  it('waives what the treasury cannot pay, and never borrows for it', () => {
    const { state } = townFixture();
    state.economy.treasury = 1000;
    accepted(state, { good: cheese, amount: 20, delivered: 0, fee: 150, deadline: 8 });
    const before = moneySnapshot(state);
    judgeOn(state, 8);
    expect(state.economy.treasury).toBe(0);
    expect(state.economy.today.money[FORFEITS]).toBe(1000);
    expectMoneyInvariant(before, state);

    const poor = townFixture().state;
    poor.economy.treasury = -500;
    const b = accepted(poor, { good: cheese, amount: 20, delivered: 0, fee: 150, deadline: 8 });
    judgeOn(poor, 8);
    expect(b.status).toBe('short');
    expect(poor.economy.treasury).toBe(-500);
    expect(poor.economy.today.money[FORFEITS]).toBe(0);
  });

  it('drops closed contracts from the list a while after they close', () => {
    const { state } = townFixture();
    accepted(state, { good: cheese, amount: 20, delivered: 20, deadline: 8, status: 'kept' });
    state.tick = tickAt(0, 0, 1, 9) + (8 + CLOSED_KEEP_DAYS) * TICKS_PER_DAY + 180;
    agreements.tick(state, createTickCtx(state));
    expect(state.agreements.list.length).toBe(1);
    state.tick += TICKS_PER_DAY;
    agreements.tick(state, createTickCtx(state));
    expect(state.agreements.list.length).toBe(0);
    expect(judgeAgreements(state, createTickCtx(state))).toBe(false);
  });
});
