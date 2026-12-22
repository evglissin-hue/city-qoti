// @vitest-environment happy-dom
// The Balances book against the village mocks (the sim's village fixture through the sim's own
// view builders): the five family rows, the open family with the carrier's terms, the purse, the
// deals, and the Neighbors tab that took over from the Trade book.
import { content } from '@qoti/content';
import { type BalancesView, type Command, type TradeGoodView, type TradePageView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { goodName } from '../format';
import { mockVillageSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { BalancesPanel, daysText, makersText, underReserve } from './Balances';
import { panels } from './index';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const last = <T extends Command['t']>(submitted: Command[], t: T) =>
  submitted.filter((c): c is Extract<Command, { t: T }> => c.t === t).pop();

function withBalances(patch: Partial<BalancesView> = {}) {
  const out = mockVillageSession();
  const b = out.session.mirror.balances.value;
  expect(b, 'the village fixture carries balances').not.toBeNull();
  out.session.mirror.balances.value = { ...b!, ...patch };
  // The book opens on the trade page; these cases read the Families tab.
  out.session.ui.balancesTab.value = 'families';
  return out;
}

describe('the Balances book', () => {
  it('is registered as the ledger book on key m, and the old Market, Trade and Dock books are gone', () => {
    const def = panels.find((p) => p.id === 'balances')!;
    expect(def).toMatchObject({ lens: 'ledger', key: 'm', label: 'Balances', order: 10 });
    for (const gone of ['market', 'trade', 'dock']) expect(panels.find((p) => p.id === gone)).toBeUndefined();
  });

  it('shows one row per family with the carrier line above', async () => {
    const { session } = withBalances();
    view = await mount(h(BalancesPanel, { session }));
    for (const f of ['food', 'fuel', 'materials', 'wares', 'treats']) {
      expect(view.find(`balance-row-${f}`), f).not.toBeNull();
    }
    expect(view.get('carrier-head').textContent).toMatch(
      /The carrier (comes|came) at ten\. \d+ of \d+ coins/,
    );
  });

  it('tells what the budget bought from what could not wait', async () => {
    const { session } = withBalances({ budget: 4000, spentToday: 7800 });
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('carrier-head').textContent).toContain(
      '40 of 40 coins spent today, and 38 more on what could not wait.',
    );
  });

  it('says so when snow has closed the pass', async () => {
    const { session } = withBalances({ passClosed: true });
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('carrier-head').textContent).toContain('Snow has closed the pass: no carrier today.');
  });

  it('opens one family at a time, and sends the rule, the reserve and the selling switch', async () => {
    const { session, submitted } = withBalances();
    view = await mount(h(BalancesPanel, { session }));
    expect(view.find('balance-detail-food')).toBeNull();
    await view.click(view.get('balance-row-food').querySelector('button')!);
    expect(session.ui.balancesFamily.value).toBe('food');
    expect(view.find('balance-detail-food')).not.toBeNull();
    await view.click(view.get('balance-row-fuel').querySelector('button')!);
    expect(view.find('balance-detail-food')).toBeNull();
    expect(view.find('balance-detail-fuel')).not.toBeNull();

    const fuel = session.mirror.balances.value!.lines.find((l) => l.family === 'fuel')!;
    await view.click('rule-fuel-never');
    expect(last(submitted, 'carrier.setRule')).toEqual({
      t: 'carrier.setRule',
      family: 'fuel',
      rule: 'never',
      sell: fuel.sell,
    });
    await view.click('sell-fuel');
    expect(last(submitted, 'carrier.setRule')).toEqual({
      t: 'carrier.setRule',
      family: 'fuel',
      rule: fuel.rule,
      sell: !fuel.sell,
    });
    await view.click('reserve-fuel-more');
    expect(last(submitted, 'carrier.setReserve')).toEqual({
      t: 'carrier.setReserve',
      family: 'fuel',
      reserve: fuel.reserve + 1,
    });
  });

  it('opens the family a chip asked for, and lists its flavors', async () => {
    const { session } = withBalances();
    session.ui.balancesFamily.value = 'treats';
    view = await mount(h(BalancesPanel, { session }));
    expect(view.find('balance-detail-treats')).not.toBeNull();
    const treats = session.mirror.balances.value!.lines.find((l) => l.family === 'treats')!;
    for (const fl of treats.flavors) expect(view.find(`flavor-${fl.good}`), fl.good).not.toBeNull();
  });

  it('sets the carrier purse in coins', async () => {
    const { session, submitted } = withBalances();
    view = await mount(h(BalancesPanel, { session }));
    const coins = Math.round(session.mirror.balances.value!.budget / 100);
    await view.click('budget-more');
    expect(last(submitted, 'carrier.setBudget')).toEqual({ t: 'carrier.setBudget', coins: coins + 5 });
  });

  it('shows the County tab only while something is owed', async () => {
    let out = withBalances({ tab: 0 });
    view = await mount(h(BalancesPanel, { session: out.session }));
    expect(view.find('county-tab')).toBeNull();
    view.unmount();
    out = withBalances({ tab: 1200, tabCap: 24000 });
    view = await mount(h(BalancesPanel, { session: out.session }));
    expect(view.get('county-tab').textContent).toContain('12 coins owed on the County tab, of 240');
  });

  it('turns a deal on through season.setPlan, and off again', async () => {
    const offers = [
      {
        id: 'millhaven:wares:sell',
        neighbor: 'millhaven',
        family: 'wares' as const,
        side: 'sell' as const,
        percent: 95,
      },
      {
        id: 'millhaven:food:buy',
        neighbor: 'millhaven',
        family: 'food' as const,
        side: 'buy' as const,
        percent: 90,
      },
    ];
    const { session, submitted } = withBalances({ offers });
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('deal-millhaven:wares:sell').textContent).toContain('Millhaven buys our Wares at 95%');
    await view.click('deal-millhaven:wares:sell');
    expect(last(submitted, 'season.setPlan')).toEqual({
      t: 'season.setPlan',
      plan: { deal: 'millhaven:wares:sell' },
    });
    const now = session.mirror.balances.value!;
    session.mirror.balances.value = { ...now, plan: { ...now.plan, deal: 'millhaven:wares:sell' } };
    await settle();
    await view.click('deal-millhaven:wares:sell');
    expect(last(submitted, 'season.setPlan')).toEqual({ t: 'season.setPlan', plan: { deal: null } });
  });

  it('says when there are no offers', async () => {
    const { session } = withBalances({ offers: [] });
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('deals').textContent).toContain('No offers this season.');
  });

  it('counts who makes a flavor from the built businesses', () => {
    const { session } = withBalances();
    expect(makersText(session, 'bread')).toMatch(/baker/);
    expect(makersText(session, 'candles')).toBe('');
  });

  it('labels the family rows: a key, days with their unit, a priced cell', async () => {
    const { session } = withBalances();
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('family-key').textContent).toContain('Days in hand');
    const row = view.get('balance-row-food');
    expect(row.querySelector('.days')!.textContent).toMatch(/\d\+? days?/);
    expect(row.querySelector('.price-cell')!.getAttribute('title')).toContain('one unit');
  });

  it('reads cover and the reserve plainly', () => {
    const line = (cover: number, use: number, reserve: number, family: 'food' | 'materials' = 'food') =>
      ({ cover, use, stock: 5, reserve, mark: null, family }) as never;
    expect(daysText(line(412, 10, 3))).toBe('4');
    expect(daysText(line(0, 0, 3))).toBe('99+');
    expect(underReserve(line(200, 10, 3))).toBe(true);
    expect(underReserve(line(400, 10, 3))).toBe(false);
    expect(underReserve(line(0, 10, 20, 'materials'))).toBe(false);
  });

  it('keeps the Neighbors tab: each neighbor, the trade log and the note about the post', async () => {
    const { session } = withBalances();
    session.ui.balancesTab.value = 'neighbors';
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('no-post').textContent).toContain('No Trading Post yet');
    // Port Amberly trades from Town rank; a village's carrier does not know it yet.
    for (const n of content.neighbors.filter((x) => !x.rank))
      expect(view.get(`neighbor-${n.id}`).textContent).toContain(n.name);
    expect(view.get('neighbor-millhaven').textContent).toContain('They sell');
    const log = view.get('trade-log-table').textContent ?? '';
    expect(log).toContain('Sold 20 vegetables');
    expect(log).toContain('Bought 8 wool');
    expect(view.find('dock')).not.toBeNull();
  });
});

describe('the Balances book, places (R3D)', () => {
  function withLines(patch: (f: string) => object) {
    const out = mockVillageSession();
    const b = out.session.mirror.balances.value!;
    out.session.mirror.balances.value = {
      ...b,
      lines: b.lines.map((l) => ({ ...l, ...patch(l.family) })),
    };
    return out;
  }

  it('says what places drew, only when they drew something', async () => {
    const { session } = withLines((f) =>
      f === 'fuel' ? { drawnByPlaces: { lastNight: 6, before: 4 } } : {},
    );
    session.ui.balancesFamily.value = 'fuel';
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('places-drew-fuel').textContent).toBe('Places drew 6 last night, 4 the night before.');
    view.unmount();
    const none = withLines(() => ({ drawnByPlaces: { lastNight: 0, before: 0 } }));
    none.session.ui.balancesFamily.value = 'fuel';
    view = await mount(h(BalancesPanel, { session: none.session }));
    expect(view.find('places-drew-fuel')).toBeNull();
  });

  it('offers the places switch only for the families places draw from, and sends it with the terms', async () => {
    const { session, submitted } = withLines((f) => (f === 'fuel' ? { forPlaces: true } : {}));
    session.ui.balancesFamily.value = 'fuel';
    view = await mount(h(BalancesPanel, { session }));
    const fuel = session.mirror.balances.value!.lines.find((l) => l.family === 'fuel')!;
    expect(view.get('carrier-places-fuel').getAttribute('aria-checked')).toBe('true');
    await view.click('carrier-places-fuel');
    expect(last(submitted, 'carrier.setRule')).toEqual({
      t: 'carrier.setRule',
      family: 'fuel',
      rule: fuel.rule,
      sell: fuel.sell,
      places: false,
    });
    view.unmount();
    for (const [family, shown] of [
      ['wares', true],
      ['food', false],
      ['materials', false],
      ['treats', false],
    ] as const) {
      session.ui.balancesFamily.value = family;
      view = await mount(h(BalancesPanel, { session }));
      expect(view.find(`carrier-places-${family}`) !== null, family).toBe(shown);
      view.unmount();
    }
    view = null;
  });
});

// The trade page, the book's first tab.
describe('the trade page', () => {
  function withTrade(goods: Partial<TradeGoodView>[], patch: Partial<TradePageView> = {}) {
    const out = mockVillageSession();
    const b = out.session.mirror.balances.value!;
    const row = (p: Partial<TradeGoodView>): TradeGoodView => ({
      good: 'cider',
      list: 'sell',
      sold: 0,
      soldPennies: 0,
      bought: 0,
      boughtPennies: 0,
      stock: 10,
      over: 0,
      shipped: 0,
      standing: 0,
      factor: 1,
      lean: false,
      master: false,
      asked: false,
      known: false,
      made: true,
      first: -1,
      refusal: null,
      ...p,
    });
    out.session.mirror.balances.value = { ...b, trade: { ...b.trade!, goods: goods.map(row), ...patch } };
    return out;
  }

  it('opens first, with three lists, the head and the orders', async () => {
    const { session } = withTrade([
      { good: 'cider', sold: 14, soldPennies: 2100, shipped: 212, standing: 212, asked: true },
      { good: 'bread', list: 'buy', bought: 12, boughtPennies: 600 },
      { good: 'timber', list: 'keep', kept: 'switch' },
    ]);
    expect(session.ui.balancesTab.value).toBe('trade');
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('balances-trade').getAttribute('aria-selected')).toBe('true');
    // One good a row: what went and what it fetched; the family's rule once, above its goods.
    const cider = [...view.get('trade-row-cider').querySelectorAll('td')].map((c) => c.textContent);
    expect(cider.slice(0, 2)).toEqual(['14', '21 coins']);
    expect(view.get('trade-row-cider').textContent).toContain('more to be known for it');
    expect(view.get('trade-name-cider').textContent).toBe('asked for');
    expect(view.get('trade-sell').textContent).toContain('Treats');
    expect(view.get('trade-buy').textContent).toContain('buys up to');
    expect(view.get('trade-keep').textContent).toContain('Selling Materials is off: timber.');
    expect(view.find('trade-head')).not.toBeNull();
    expect(view.get('trade-note').textContent!.length).toBeGreaterThan(0);
    expect(view.find('trade-orders')).not.toBeNull();
    expect(view.find('deals')).not.toBeNull();
  });

  it('puts a good first, and says why one cannot go', async () => {
    const { session, submitted } = withTrade([
      { good: 'cider', first: 0 },
      { good: 'cloth', first: 1 },
      { good: 'candles', refusal: 'full' },
    ]);
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('first-cider').getAttribute('aria-checked')).toBe('true');
    await view.click('first-cider');
    expect(last(submitted, 'carrier.setFirst')).toEqual({ t: 'carrier.setFirst', good: 'cider', on: false });
    expect((view.get('first-candles') as HTMLButtonElement).disabled).toBe(true);
    expect(view.get('first-candles').parentElement!.getAttribute('title')).toContain('Take one off');
  });

  it('shows no put-first switch in a Hamlet, and reads well with nothing to trade', async () => {
    const { session } = withTrade([], { firstLimit: 0, out: 0, post: false, rank: 'hamlet' });
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('trade-head').textContent).toContain('Nothing leaves the valley yet.');
    expect(view.get('trade-sell').textContent).toContain('Nothing is on sale.');
    expect(view.find('first-cider')).toBeNull();
  });

  it('reads the village fixture as the sim builds it', async () => {
    const out = mockVillageSession();
    view = await mount(h(BalancesPanel, { session: out.session }));
    const trade = out.session.mirror.balances.value!.trade!;
    // Sold and bought goods have a row each; kept goods are named on their reason's line.
    const keep = view.get('trade-keep').textContent!.toLowerCase();
    for (const g of trade.goods) {
      if (g.list === 'keep') expect(keep, g.good).toContain(goodName(g.good).toLowerCase());
      else expect(view.find(`trade-row-${g.good}`), g.good).not.toBeNull();
    }
    expect(view.get('trade-page').textContent).not.toMatch(/\u2014|!|partner/);
  });
});
