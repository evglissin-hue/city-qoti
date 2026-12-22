// The neighbors' contract offers (docs/build/i4-wave-notes.md, Rulings 33): from Town rank with a post
// office, on the season's offer days at 09:54, for goods the town made last season that the
// neighbor buys and the carrier sells; two open at most; lapsing after three days.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { agreements, lapseOffers, offerAgreements, offerPrice, sendable } from '../../src/systems/agreements';
import { postOfficeStands } from '../../src/systems/agreements/api';
import { carrierSellPrice } from '../../src/systems/carrier/terms';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { good } from '../ledger/helpers';
import { madeLastSeason, townFixture } from './helpers';

/** 09:54 on a season's day (1 to 6). */
const offerTick = (season: number, day: number): number =>
  tickAt(0, season, day, 9) + Math.floor((TICKS_PER_HOUR * 54) / 60);

function offersOn(state: WorldState, season = 1, day = 1) {
  state.tick = tickAt(0, season, day, 9);
  return offerAgreements(state, createTickCtx(state));
}

describe('contract offers', () => {
  it('come only with a post office standing', () => {
    const none = townFixture(false);
    madeLastSeason(none.state, [
      ['cheese', 100],
      ['bread', 100],
    ]);
    expect(postOfficeStands(none.state)).toBe(false);
    expect(offersOn(none.state)).toEqual([]);
    const post = townFixture();
    madeLastSeason(post.state, [
      ['cheese', 100],
      ['bread', 100],
    ]);
    expect(postOfficeStands(post.state)).toBe(true);
    expect(offersOn(post.state).length).toBeGreaterThan(0);
  });

  it('come only from Town rank', () => {
    const { state } = townFixture();
    madeLastSeason(state, [
      ['cheese', 100],
      ['bread', 100],
    ]);
    state.charter.rank = 'village';
    expect(offersOn(state)).toEqual([]);
  });

  it('ask only for goods the town made last season that the neighbor buys, never wool or coal', () => {
    for (let day = 0; day < 4 * DAYS_PER_SEASON; day += 3) {
      const { state } = townFixture();
      madeLastSeason(state, [
        ['cheese', 80],
        ['wool', 500],
        ['coal', 500],
        ['timber', 60],
        ['grain', 0],
      ]);
      state.tick = tickAt(0, 0, 1, 9) + day * TICKS_PER_DAY;
      const made = offerAgreements(state, createTickCtx(state));
      for (const a of made) {
        const id = content.goods[a.good]!.id;
        expect(['cheese', 'timber']).toContain(id);
        expect(content.neighborById.get(a.neighbor)!.buys.some(([g]) => g === id)).toBe(true);
      }
    }
  });

  it('size the amount to a share of last season, price above the cart, and set the deadline next season', () => {
    const { state } = townFixture();
    madeLastSeason(state, [['cheese', 100]]);
    const ctx = createTickCtx(state);
    state.tick = tickAt(0, 1, 1, 9);
    const [a] = offerAgreements(state, ctx);
    expect(a).toBeDefined();
    const t = content.agreements;
    expect(a!.amount).toBe(Math.floor((100 * t.amountPermille) / 1000));
    expect(a!.price).toBe(offerPrice(state, a!.neighbor, a!.good));
    expect(a!.price).toBeGreaterThan(carrierSellPrice(state, a!.neighbor, a!.good)!);
    expect(a!.fee).toBe(Math.round((a!.price * t.feePermille) / 1000));
    expect(Math.floor(a!.deadline / DAYS_PER_SEASON)).toBe(Math.floor(a!.offeredDay / DAYS_PER_SEASON) + 1);
    expect(a!.status).toBe('offered');
    expect(ctx.events.some((e) => e.e === 'notify' && e.kind === 'letter')).toBe(true);
  });

  it('ask for half of what the town holds to spare at most, its winter mark counted before it stands', () => {
    const none = townFixture();
    madeLastSeason(none.state, [['cheese', 100]], false);
    expect(offersOn(none.state)).toEqual([]);
    const { state, store } = townFixture();
    madeLastSeason(state, [['cheese', 100]], false);
    state.carrier.families[0]!.reserve = 0;
    state.seasonPlan.food = 0;
    store.rt!.store[good('cheese')] = 50;
    const [a] = offersOn(state);
    expect(a?.amount).toBe(25);
    // Spring, and the marks do not stand yet: a Food mark of a season's eating still keeps the cheese.
    const marked = townFixture();
    madeLastSeason(marked.state, [['cheese', 100]], false);
    marked.state.carrier.families[0]!.reserve = 0;
    marked.state.seasonPlan.food = 100;
    marked.store.rt!.store[good('cheese')] = 50;
    expect(offersOn(marked.state, 0, 1)).toEqual([]);
  });

  it("take what the family has promised already off what it can spare, the same morning's offer with it", () => {
    const town = (cheese: number, fish: number) => {
      const f = townFixture();
      madeLastSeason(
        f.state,
        [
          ['cheese', 400],
          ['fish', 400],
        ],
        false,
      );
      f.state.carrier.families[0]!.reserve = 0;
      f.state.seasonPlan.food = 0;
      f.store.rt!.store[good('cheese')] = cheese;
      f.store.rt!.store[good('fish')] = fish;
      f.state.tick = tickAt(0, 1, 1, 9);
      return f.state;
    };
    // Sixty of the one and sixty of the other, and all of it to spare: half, then half of the rest.
    const both = town(60, 60);
    const offers = offersOn(both);
    expect(offers.map((a) => content.goods[a.good]!.id).sort()).toEqual(['cheese', 'fish']);
    expect(offers.map((a) => a.amount)).toEqual([30, 30]);
    // Held back to forty between them, they share the forty.
    const held = town(60, 60);
    const spare = (s: WorldState) => sendable(s)(good('cheese'));
    held.carrier.families[0]!.reserve = 8;
    const before = spare(held);
    expect(before).toBeGreaterThan(20);
    expect(before).toBeLessThan(60);
    const [first, second] = offersOn(held);
    expect(first!.amount).toBe(Math.floor(before / 2));
    expect(second?.amount ?? 0).toBeLessThanOrEqual(Math.floor((before - first!.amount) / 2));
    expect(spare(held)).toBe(before - first!.amount - (second?.amount ?? 0));
    // And a contract under way counts what it still wants.
    first!.status = 'accepted';
    first!.delivered = 5;
    expect(spare(held)).toBe(before - first!.amount - (second?.amount ?? 0) + 5);
  });

  it('skip an amount under the smallest worth offering', () => {
    const { state } = townFixture();
    const small = Math.ceil((content.agreements.amountMin * 1000) / content.agreements.amountPermille) - 1;
    madeLastSeason(state, [['cheese', small]]);
    expect(offersOn(state)).toEqual([]);
  });

  it('come on the offer days only, two open at most, one a neighbor, never a good already under contract', () => {
    const { state } = townFixture();
    madeLastSeason(state, [
      ['cheese', 100],
      ['bread', 100],
      ['timber', 100],
      ['pies', 100],
      ['honey', 100],
    ]);
    expect(offersOn(state, 1, 2)).toEqual([]);
    const first = offersOn(state, 1, 1);
    expect(first.length).toBe(content.agreements.openMax);
    expect(new Set(first.map((a) => a.neighbor)).size).toBe(first.length);
    // Both still open on day 4: no room for more.
    expect(offersOn(state, 1, 4)).toEqual([]);
    first[0]!.status = 'declined';
    first[1]!.status = 'accepted';
    const next = offersOn(state, 1, 4);
    expect(next.length).toBeGreaterThan(0);
    for (const a of next) {
      expect(a.good).not.toBe(first[1]!.good);
      expect(a.neighbor).not.toBe(first[1]!.neighbor);
    }
  });

  it('are chosen by hash: the same valley and day offer the same, a different seed may not', () => {
    const run = (seed: string) => {
      const { state } = townFixture();
      state.seed = seed;
      madeLastSeason(state, [
        ['cheese', 100],
        ['bread', 100],
        ['timber', 100],
        ['pies', 100],
        ['honey', 100],
        ['cider', 90],
      ]);
      return offersOn(state).map((a) => [a.neighbor, a.good, a.amount, a.price]);
    };
    expect(run('alpha')).toEqual(run('alpha'));
    const seeds = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'].map((s) => JSON.stringify(run(s)));
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });

  it('lapse after the wait, and the system offers at 09:54 only', () => {
    const { state } = townFixture();
    madeLastSeason(state, [['cheese', 100]]);
    state.tick = offerTick(1, 1);
    let ctx = createTickCtx(state);
    agreements.tick(state, ctx);
    expect(state.agreements.list.length).toBe(1);
    expect(ctx.events.some((e) => e.e === 'agreements.updated')).toBe(true);
    // An hour later nothing more happens.
    state.tick += TICKS_PER_HOUR;
    ctx = createTickCtx(state);
    agreements.tick(state, ctx);
    expect(ctx.events).toEqual([]);
    state.tick = offerTick(1, 1 + content.agreements.waitDays - 1);
    expect(lapseOffers(state)).toBe(false);
    state.tick = offerTick(1, 1 + content.agreements.waitDays);
    expect(lapseOffers(state)).toBe(true);
    expect(state.agreements.list[0]!.status).toBe('lapsed');
  });

  it('never ask for a good whose family the carrier keeps', () => {
    const { state } = townFixture();
    madeLastSeason(state, [['cheese', 100]]);
    state.carrier.families[0]!.sell = false;
    expect(offersOn(state).filter((a) => a.good === good('cheese'))).toEqual([]);
  });
});
