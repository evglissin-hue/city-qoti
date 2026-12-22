// A contract's loads at the 10:00 visit (docs/build/i4-wave-notes.md, Ruling 34): first on the cart's
// room out, before goods put first and ordinary sales; only from stock above the family's reserve and
// winter mark; paid at the contract's price as exports and counted in what the town has shipped. The
// closed pass stops them as it stops the cart.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, TICKS_PER_DAY } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { carrierDay } from '../../src/systems/carrier';
import { PASS_EVENT } from '../../src/systems/carrier/api';
import { familyIndex } from '../../src/state/zones';
import { SHELF_GOODS } from '../../src/systems/market/balances';
import { balancesView } from '../../src/view/balances';
import { agreementViews } from '../../src/view/agreements';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { good } from '../ledger/helpers';
import { accepted, placeAnywhere, townFixture } from '../agreements/helpers';

const cheese = good('cheese');
const bread = good('bread');
const FOOD = familyIndex('food');
const EXPORTS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'exports');

function visit(state: WorldState, season = 0, day = 2): SimEvent[] {
  state.tick = tickAt(0, season, day, 10);
  const ctx = createTickCtx(state);
  carrierDay(state, ctx);
  return ctx.events;
}

const soldToday = (state: WorldState, g: number): number =>
  state.carrier.sold[state.carrier.sold.length - 1]![g] ?? 0;

/** A Town with plenty of cheese and bread and Food kept at no reserve. */
function stocked(cheeseUnits = 100, breadUnits = 0) {
  const f = townFixture();
  f.store.rt!.store[cheese] = cheeseUnits;
  f.store.rt!.store[bread] = breadUnits;
  f.state.carrier.families[FOOD]!.reserve = 0;
  f.state.carrier.families[FOOD]!.sell = true;
  return f;
}

describe("a contract's loads", () => {
  it('go first on the cart, paid at the contract price, booked as exports and counted as shipped', () => {
    const { state } = stocked();
    const a = accepted(state, { good: cheese, amount: 15, price: 333 });
    const before = moneySnapshot(state);
    const shippedBefore = state.carrier.shipped[cheese] ?? 0;
    const exportsBefore = state.economy.today.money[EXPORTS]!;
    const events = visit(state);
    expect(a.delivered).toBe(15);
    expect(soldToday(state, cheese)).toBeGreaterThanOrEqual(15);
    expect(state.carrier.shipped[cheese]! - shippedBefore).toBe(soldToday(state, cheese));
    expect(state.economy.today.money[EXPORTS]! - exportsBefore).toBeGreaterThanOrEqual(15 * 333);
    expect(state.trade.log.some((l) => l.neighbor === 'stonecross' && l.good === cheese && l.qty < 0)).toBe(
      true,
    );
    const updated = events.find((e) => e.e === 'agreements.updated');
    expect(updated).toMatchObject({ a: [{ id: a.id, delivered: 15 }] });
    const note = events.find((e) => e.e === 'notify' && e.kind === 'carrier');
    expect(note && 'text' in note ? note.text : '').toMatch(/15 cheese on contract first/);
    expectMoneyInvariant(before, state);
  });

  it('take the whole room before goods put first and ordinary sales', () => {
    const { state } = stocked(200, 200);
    state.carrier.first = [bread];
    const a = accepted(state, { good: cheese, amount: 500 });
    visit(state);
    // The peddler's cart (no Trading Post) carries 20 out: all of it went on contract.
    expect(a.delivered).toBe(20);
    expect(soldToday(state, bread)).toBe(0);
  });

  it('send what is left over several visits, never more than owed', () => {
    const { state } = stocked(200);
    const a = accepted(state, { good: cheese, amount: 25 });
    visit(state, 0, 2);
    expect(a.delivered).toBe(20);
    visit(state, 0, 3);
    expect(a.delivered).toBe(25);
    visit(state, 0, 4);
    expect(a.delivered).toBe(25);
  });

  it('come off the shelves of the shops and stalls once the storehouses are empty, the fullest first', () => {
    const { state, store } = stocked(3);
    const [full, thin] = [placeAnywhere(state, 'corner-shop'), placeAnywhere(state, 'corner-shop')];
    full.rt!.store[cheese] = 12;
    thin.rt!.store[cheese] = 5;
    const a = accepted(state, { good: cheese, amount: 12 });
    visit(state);
    expect(a.delivered).toBe(12);
    expect(store.rt!.store[cheese]).toBe(0);
    // Nine off the shelves, by turns once they stand level.
    expect([full.rt!.store[cheese], thin.rt!.store[cheese]].sort()).toEqual([4, 4]);
  });

  it('leave a shelf what a porter has claimed, and the pantries what is theirs, and never count either', () => {
    const { state } = stocked(0);
    const shop = placeAnywhere(state, 'corner-shop');
    shop.rt!.store[cheese] = 6;
    shop.rt!.reservedOut[cheese] = 4;
    for (const h of state.households) h.pantry[cheese] = 9;
    const a = accepted(state, { good: cheese, amount: 10 });
    expect(agreementViews(state)[0]!.holds).toBe(2);
    visit(state);
    expect(a.delivered).toBe(2);
    expect(state.households.every((h) => h.pantry[cheese] === 9)).toBe(true);
    expect(agreementViews(state)[0]!.holds).toBe(0);
  });

  it('are counted afresh each morning, sent on or not, with what the town keeps back', () => {
    const { state } = stocked(30);
    const a = accepted(state, { good: cheese, amount: 40, status: 'offered' });
    const seen = (events: SimEvent[]) => {
      const e = events.find((x) => x.e === 'agreements.updated');
      return e && 'a' in e ? e.a.find((v) => v.id === a.id) : undefined;
    };
    // An offer nobody has answered: nothing goes on it, and the cart may sell some of the cheese.
    const first = seen(visit(state, 0, 2))!;
    expect(first.holds).toBe(agreementViews(state)[0]!.holds);
    expect(first.keeps).toBeUndefined();
    state.carrier.families[FOOD]!.reserve = 1000;
    const second = seen(visit(state, 0, 3))!;
    expect(second.holds).toBe(0);
    expect(second.keeps).toBe(state.buildings.reduce((n, b) => n + (b.rt?.store[cheese] ?? 0), 0));
    a.status = 'declined';
    expect(seen(visit(state, 0, 4))).toBeUndefined();
  });

  it('are what the page says the town holds, wherever it lies and whatever is kept back', () => {
    const candles = good('candles');
    const WARES = familyIndex('wares');
    for (const [inStore, onShelf, madeUnits, reserve] of [
      [8, 0, 0, 0],
      [0, 8, 0, 0],
      [0, 0, 8, 0],
      [3, 4, 5, 0],
      [3, 4, 5, 1],
      [0, 14, 0, 2],
    ] as const) {
      const { state, store } = stocked(0);
      const shop = placeAnywhere(state, 'corner-shop');
      const maker = placeAnywhere(state, 'workshop');
      maker.trade = 'chandler';
      store.rt!.store[candles] = inStore;
      shop.rt!.store[candles] = onShelf;
      maker.rt!.output[candles] = madeUnits;
      state.carrier.families[WARES]!.reserve = reserve;
      const a = accepted(state, { good: candles, amount: 18 });
      state.tick = tickAt(0, 0, 2, 10);
      const { holds } = agreementViews(state)[0]!;
      visit(state);
      expect(a.delivered, `${inStore}, ${onShelf}, ${madeUnits}, reserve ${reserve}`).toBe(holds);
      if (reserve === 0) expect(holds).toBe(inStore + onShelf + madeUnits);
    }
  });

  it("count and carry a master's good from the maker's door, and the page never shows less than none", () => {
    const coats = good('coats');
    const { state } = stocked(0);
    const maker = placeAnywhere(state, 'workshop');
    maker.trade = 'weaver';
    maker.rt!.output[coats] = 8;
    state.carrier.families[familyIndex('wares')]!.reserve = 0;
    const a = accepted(state, { neighbor: 'port-amberly', good: coats, amount: 10 });
    state.tick = tickAt(0, 0, 2, 10);
    expect(agreementViews(state)[0]!.holds).toBe(8);
    const page = visit(state).find((e) => e.e === 'balances.updated');
    expect(a.delivered).toBe(8);
    const row = page && 'b' in page ? page.b.trade?.goods.find((g) => g.good === 'coats') : undefined;
    expect(row?.stock ?? 0).toBe(0);
  });

  it('take turns within a family, the older contract first, on the page as on the cart', () => {
    const { state, store } = stocked(40, 40);
    // Enough of the rest that the cart brings no Food, and leaves no more to spare than it found.
    for (const id of ['grain', 'vegetables', 'fruit']) store.rt!.store[good(id)] = 10;
    // What the family has over its reserve, with nothing promised.
    const lone = accepted(state, { good: cheese, amount: 500, status: 'offered' });
    state.carrier.families[FOOD]!.reserve = 11;
    state.tick = tickAt(0, 0, 2, 10);
    const spare = agreementViews(state)[0]!.holds;
    expect(spare).toBeGreaterThan(10);
    expect(spare).toBeLessThan(20);
    lone.status = 'declined';
    const first = accepted(state, { good: cheese, amount: 10 });
    const second = accepted(state, { good: bread, amount: 10 });
    const offer = accepted(state, { good: bread, amount: 10, status: 'offered' });
    const holds = () => agreementViews(state).map((v) => v.holds);
    // The older has all of it to draw on, the younger what the older leaves, an offer what both do.
    expect(holds()).toEqual([0, spare, spare - 10, 0]);
    expect(balancesView(state).trade!.contracts!.map((c) => c.holds)).toEqual([spare, spare - 10]);
    visit(state);
    expect(SHELF_GOODS[FOOD]!.every((g) => state.carrier.bought.at(-1)![g] === 0)).toBe(true);
    expect([first.delivered, second.delivered, offer.delivered]).toEqual([10, spare - 10, 0]);
    // What the town has yet to make for the older keeps nothing from the younger.
    const short = stocked(4, 16);
    accepted(short.state, { good: cheese, amount: 10 });
    const younger = accepted(short.state, { good: bread, amount: 14 });
    expect(agreementViews(short.state).map((v) => v.holds)).toEqual([4, 16]);
    visit(short.state);
    expect(younger.delivered).toBe(14);
  });

  it("never take the family's reserve", () => {
    const { state } = stocked(30);
    state.carrier.families[FOOD]!.reserve = 1000;
    const a = accepted(state, { good: cheese, amount: 10 });
    visit(state);
    expect(a.delivered).toBe(0);
    expect(state.buildings.reduce((n, b) => n + (b.rt?.store[cheese] ?? 0), 0)).toBe(30);
  });

  it('never go under the winter mark while the marks stand', () => {
    const { state } = stocked(40);
    state.seasonPlan.food = 1000;
    const a = accepted(state, { good: cheese, amount: 10 });
    // Summer day 5: the marks stand.
    visit(state, 1, 5);
    expect(a.delivered).toBe(0);
  });

  it('stop while snow shuts the pass', () => {
    const { state } = stocked(100);
    const a = accepted(state, { good: cheese, amount: 10 });
    const start = tickAt(0, 3, 3, 0);
    state.weather.events.push({
      id: state.nextId++,
      event: PASS_EVENT,
      start,
      end: start + 2 * TICKS_PER_DAY,
      forecastTick: start - TICKS_PER_DAY,
    });
    visit(state, 3, 3);
    expect(a.delivered).toBe(0);
  });

  it('leave a contract offered, turned down or closed alone', () => {
    const { state } = stocked(100);
    const offered = accepted(state, { good: cheese, amount: 10, status: 'offered' });
    const kept = accepted(state, { good: cheese, amount: 10, status: 'kept' });
    visit(state);
    expect(offered.delivered).toBe(0);
    expect(kept.delivered).toBe(0);
  });

  it('show on the trade page and in the view with what went, what is left and what the town could spare', () => {
    const { state } = stocked(100);
    const a = accepted(state, { good: cheese, amount: 30 });
    visit(state);
    const page = balancesView(state).trade!;
    expect(page.contracts).toEqual([
      expect.objectContaining({
        id: a.id,
        good: 'cheese',
        delivered: 20,
        left: 10,
        neighborName: 'Stonecross',
      }),
    ]);
    const row = page.goods.find((g) => g.good === 'cheese')!;
    expect(row.contract).toBe(10);
    expect(row.list).toBe('sell');
    const view = agreementViews(state).find((v) => v.id === a.id)!;
    expect(view.holds).toBe(80);
    expect(page.contracts![0]!.holds).toBe(80);
    expect(content.goods[cheese]!.id).toBe(view.good);
  });

  it('say when the deadline falls in winter', () => {
    const { state } = stocked(0);
    accepted(state, { good: cheese, amount: 10, deadline: 3 * 6 + 2 });
    accepted(state, { good: cheese, amount: 10, deadline: 6 + 2 });
    const [winter, summer] = agreementViews(state);
    expect(winter!.winter).toBe(true);
    expect(summer!.winter).toBeUndefined();
  });
});
