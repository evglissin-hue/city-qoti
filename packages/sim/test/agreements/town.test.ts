// A headless Town with a post office (the brief's acceptance): the neighbors offer contracts at
// 09:54, a seat takes both on, the cart loads one over its visits until it is kept, and the other,
// for a good the town no longer holds, is judged short with its fee and renown.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { agreements } from '../../src/systems/agreements';
import { carrierDay } from '../../src/systems/carrier';
import { familyIndex } from '../../src/state/zones';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { run, rejection } from '../helpers';
import { good } from '../ledger/helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { madeLastSeason, townFixture } from './helpers';

const cheese = good('cheese');
const candles = good('candles');
const FORFEITS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'forfeits');
const AT_54 = Math.floor((TICKS_PER_HOUR * 54) / 60);

/** Plays day `d` of the year (0-based) as the contracts see it: 09:54, the 10:00 visit, 23:54. */
function playDay(state: WorldState, d: number): void {
  const season = Math.floor(d / 6);
  const day = (d % 6) + 1;
  state.tick = tickAt(0, season, day, 9) + AT_54;
  agreements.tick(state, createTickCtx(state));
  state.tick = tickAt(0, season, day, 10);
  carrierDay(state, createTickCtx(state));
  state.tick = tickAt(0, season, day, 23) + AT_54;
  agreements.tick(state, createTickCtx(state));
}

describe('a Town with a post office', () => {
  it('is offered contracts it can meet, keeps one and misses one', () => {
    const { state, store } = townFixture();
    madeLastSeason(state, [
      ['cheese', 100],
      ['candles', 100],
    ]);
    for (const f of ['food', 'wares'] as const) {
      state.carrier.families[familyIndex(f)]!.reserve = 0;
      state.carrier.families[familyIndex(f)]!.sell = true;
    }
    store.rt!.store[cheese] = 300;
    state.renown.points = 40;
    state.economy.treasury = 1_000_000;
    const renown = state.renown.points;
    const before = moneySnapshot(state);

    // Spring 1, 09:54: the letters come; take every one on.
    state.tick = tickAt(0, 0, 1, 9) + AT_54;
    agreements.tick(state, createTickCtx(state));
    const offers = state.agreements.list.filter((a) => a.status === 'offered');
    expect(offers.map((a) => a.good).sort()).toEqual([cheese, candles].sort());
    for (const a of offers)
      expect(rejection(run(state, { t: 'agreement.accept', id: a.id }))).toBeUndefined();
    const forCheese = offers.find((a) => a.good === cheese)!;
    const forCandles = offers.find((a) => a.good === candles)!;
    // The candles are gone before the cart comes: nothing to send.
    for (const b of state.buildings) if (b.rt) b.rt.store[candles] = 0;

    for (let d = 0; d <= forCandles.deadline; d++) playDay(state, d);

    expect(forCheese.status).toBe('kept');
    expect(forCheese.delivered).toBe(forCheese.amount);
    expect(forCandles.status).toBe('short');
    expect(forCandles.delivered).toBe(0);
    expect(state.agreements.kept).toBe(1);
    expect(state.agreements.short).toBe(1);
    const fees = state.economy.season.money[FORFEITS]! + (state.economy.lastSeason?.money[FORFEITS] ?? 0);
    expect(fees).toBe(forCandles.amount * forCandles.fee);
    expect(state.renown.points).toBe(renown + content.agreements.renownKept - content.agreements.renownShort);
    expectMoneyInvariant(before, state);
  });
});
