// P12I: the trade page's view (view/tradePage.ts) and the edition's trade news. The lists, the
// standing, the room out and what stayed behind, the buyer's cart, put first's refusals, and a seat
// that loads a snapshot mid-season reading the same page and hashing alike.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, PEDDLER_TERMS, TICKS_PER_DAY } from '../../src/constants';
import type { TradeGoodView, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { insertBuilding } from '../../src/state/place';
import { deserialize, serialize } from '../../src/state/serialize';
import { carrierDay } from '../../src/systems/carrier';
import { ASKED_FOR, BUYER_UNITS, KNOWN_FOR } from '../../src/systems/carrier/standing';
import { advanceTo, createTickCtx } from '../../src/turn';
import { balancesView } from '../../src/view/balances';
import { lastVisitDay, tradeEditionLines } from '../../src/view/tradePage';
import { tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { hamletFixture } from '../fixtures/hamlet';
import { run } from '../helpers';
import { building, good } from '../ledger/helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { runDays, stockedWillow } from './inert';

function emptyTown(state: WorldState): void {
  for (const b of state.buildings) {
    if (!b.rt) continue;
    b.rt.store.fill(0);
    b.rt.output.fill(0);
    b.rt.input.fill(0);
  }
  for (const h of state.households) h.pantry.fill(0);
}

function visit(state: WorldState, day = 2): void {
  state.tick = tickAt(0, 0, day, 10);
  carrierDay(state, createTickCtx(state));
  state.tick += 1;
}

const page = (s: WorldState) => balancesView(s).trade!;
const row = (s: WorldState, id: string): TradeGoodView | undefined =>
  page(s).goods.find((g) => g.good === id);

function village() {
  const f = villageFixture();
  emptyTown(f.state);
  run(f.state, { t: 'carrier.setReserve', family: 'treats', reserve: 0 });
  run(f.state, { t: 'carrier.setReserve', family: 'wares', reserve: 0 });
  run(f.state, { t: 'carrier.setBudget', coins: 0 });
  return f;
}

function stock(state: WorldState, storeId: number, id: string, units: number): void {
  building(state, storeId).rt!.store[good(id)] = units;
}

describe('the trade page view', () => {
  it("lists what sold, what came and what is kept, with the last visit's coins", () => {
    const f = village();
    const s = f.state;
    stock(s, f.b.storehouses[0], 'cider', 12);
    stock(s, f.b.storehouses[0], 'timber', 30);
    visit(s);
    const cider = row(s, 'cider')!;
    expect(cider).toMatchObject({ list: 'sell', sold: 12, shipped: 12, standing: 12, asked: false });
    expect(cider.soldPennies).toBeGreaterThan(0);
    // The town went without Food: the carrier brought it.
    const food = page(s).goods.filter((g) => g.list === 'buy');
    expect(food.length).toBeGreaterThan(0);
    expect(food.every((g) => g.bought > 0 && g.boughtPennies > 0)).toBe(true);
    // Materials do not sell by default: timber is kept, the switch says why.
    expect(row(s, 'timber')).toMatchObject({ list: 'keep', kept: 'switch' });
    const lists = page(s).goods.map((g) => g.list);
    expect(lists).toEqual(
      [...lists].sort((a, b) => ['sell', 'buy', 'keep'].indexOf(a) - ['sell', 'buy', 'keep'].indexOf(b)),
    );
  });

  it('says what stayed behind when the room out runs short, and what another cart would add', () => {
    const f = village();
    const s = f.state;
    stock(s, f.b.storehouses[0], 'cider', 32);
    visit(s);
    const p = page(s);
    expect(p.out).toBe(PEDDLER_TERMS.units);
    expect(p.room).toBe(PEDDLER_TERMS.units);
    expect(p.post).toBe(false);
    expect(p.nextCart).toBe(0);
    expect(row(s, 'cider')!.over).toBe(12);
  });

  it('says nothing stayed behind when the cart went out with room to spare', () => {
    // The grown fixture's page said "Out 7 of 20, with room to spare" beside "42 stayed behind":
    // stock made after the visit is not the cart's doing.
    const f = village();
    const s = f.state;
    stock(s, f.b.storehouses[0], 'cider', 10);
    visit(s);
    stock(s, f.b.storehouses[0], 'cider', 40);
    const p = page(s);
    expect(p.out).toBeLessThan(p.room);
    expect(p.goods.every((g) => g.over === 0)).toBe(true);
  });

  it('puts asked-for and known-for goods first, reads their standing and the buyer', () => {
    const f = village();
    const s = f.state;
    const post = insertBuilding(s, null, content.buildingById.get('trading-post')!, 88, 46, 0, 0, {
      site: false,
    });
    expect(post).toBeTruthy();
    stock(s, f.b.storehouses[0], 'cloth', 10);
    stock(s, f.b.storehouses[0], 'cider', 100);
    s.carrier.shipped[good('cider')] = KNOWN_FOR;
    s.carrier.shipped[good('candles')] = ASKED_FOR;
    visit(s);
    const p = page(s);
    const sells = p.goods.filter((g) => g.list === 'sell').map((g) => g.good);
    expect(sells[0]).toBe('cider');
    expect(sells.indexOf('candles')).toBeLessThan(sells.indexOf('cloth'));
    expect(row(s, 'cider')).toMatchObject({ known: true, asked: true });
    expect(p.buyer).toMatchObject({ units: BUYER_UNITS, lively: false });
    // The room out counted the buyer's cart as it stood that morning.
    expect(p.room).toBe(p.cartRoom + BUYER_UNITS);
    expect(p.nextCart).toBeGreaterThanOrEqual(0);
  });

  it('gives each row its put-first refusal, and none in a Hamlet', () => {
    const f = village();
    const s = f.state;
    stock(s, f.b.storehouses[0], 'cider', 3);
    stock(s, f.b.storehouses[0], 'cloth', 3);
    stock(s, f.b.storehouses[0], 'candles', 3);
    stock(s, f.b.storehouses[0], 'timber', 3);
    expect(page(s).firstLimit).toBe(2);
    expect(row(s, 'cider')!.refusal).toBeNull();
    expect(row(s, 'timber')!.refusal).toBe('notSold');
    run(s, { t: 'carrier.setFirst', good: 'cider', on: true });
    run(s, { t: 'carrier.setFirst', good: 'cloth', on: true });
    expect(row(s, 'cider')!.first).toBe(0);
    expect(row(s, 'cloth')!.first).toBe(1);
    expect(row(s, 'candles')!.refusal).toBe('full');
    const h = hamletFixture();
    const hp = balancesView(h.state).trade!;
    expect(hp.firstLimit).toBe(0);
    expect(hp.goods.every((g) => g.refusal === 'hamlet' || g.first >= 0)).toBe(true);
  });

  it('reads a lean master good as such, and hints at the master the lean wants', () => {
    const f = village();
    const s = f.state;
    s.settings.lean = 'river';
    stock(s, f.b.storehouses[0], 'smoked-fish', 4);
    s.carrier.shipped[good('smoked-fish')] = 38;
    const r = row(s, 'smoked-fish')!;
    expect(r).toMatchObject({ lean: true, master: true, factor: 4, standing: 152, asked: true });
    expect(page(s).leanGoods).toEqual(['fish', 'smoked-fish']);
    expect(page(s).masterHints).toEqual([{ good: 'smoked-fish', title: 'master fisher', from: 'fish' }]);
  });
});

describe("the edition's trade news", () => {
  it('says the day a good is first asked for, and the day the town is first known for something', () => {
    const f = village();
    const s = f.state;
    stock(s, f.b.storehouses[0], 'cider', 15);
    s.carrier.shipped[good('cider')] = ASKED_FOR - 10;
    visit(s);
    const day = lastVisitDay(s);
    const lines = tradeEditionLines(s, day).map((l) => l.text);
    expect(lines).toEqual([
      'Word has got about: the neighbors ask for our cider by name now, and pay the full price for it.',
    ]);
    // Not the day before, nor the next visit.
    expect(tradeEditionLines(s, day - 1)).toEqual([]);
    stock(s, f.b.storehouses[0], 'cider', 15);
    s.carrier.shipped[good('cider')] = KNOWN_FOR - 5;
    visit(s, 3);
    expect(tradeEditionLines(s, lastVisitDay(s)).map((l) => l.text)).toEqual([
      "The valley is known for its cider now. A buyer's cart would call for it, given a Trading Post to call at.",
    ]);
  });
});

/** A free 4 by 3 patch of dry, empty, roadless ground for a Trading Post. */
function freeSpot(state: WorldState): [number, number] {
  const m = state.map;
  for (let z = 20; z < MAP_SIZE - 20; z++) {
    for (let x = 20; x < MAP_SIZE - 20; x++) {
      let ok = true;
      for (let dz = -1; dz <= 3 && ok; dz++) {
        for (let dx = -1; dx <= 4 && ok; dx++) {
          const t = (z + dz) * MAP_SIZE + x + dx;
          if (m.occupant[t] !== 0 || m.water[t] !== 0 || m.road[t] !== 0) ok = false;
        }
      }
      if (ok) return [x, z];
    }
  }
  throw new Error('no room for a post');
}

describe('both seats', { tags: ['long'] }, () => {
  it(
    'a seat that loads a snapshot mid-season reads the same page and hashes alike',
    { timeout: 300_000 },
    () => {
      const a = stockedWillow();
      const [x, z] = freeSpot(a);
      insertBuilding(a, null, content.buildingById.get('trading-post')!, x, z, 0, 0, { site: false });
      a.carrier.shipped[good('cloth')] = KNOWN_FOR;
      a.carrier.shipped[good('cheese')] = ASKED_FOR;
      run(a, { t: 'carrier.setFirst', good: 'candles', on: true });
      runDays(a, 2);
      const b = deserialize(serialize(a));
      b.time.connected = [0, 1];
      expect(balancesView(b).trade).toEqual(balancesView(a).trade);
      const ha: string[] = [];
      const hb: string[] = [];
      runDays(a, 3, (s) => ha.push(hashState(s)));
      runDays(b, 3, (s) => hb.push(hashState(s)));
      expect(hb).toEqual(ha);
      expect(balancesView(b).trade).toEqual(balancesView(a).trade);
      // Cloth, known for, kept leaving with the cart and the buyer's cart.
      expect(a.carrier.shipped[good('cloth')]).toBeGreaterThan(KNOWN_FOR);
    },
  );
});

describe("the buyer's cart over a season", { tags: ['long'] }, () => {
  it('keeps the money invariant while it runs', { timeout: 300_000 }, () => {
    const s = stockedWillow();
    const [x, z] = freeSpot(s);
    insertBuilding(s, null, content.buildingById.get('trading-post')!, x, z, 0, 0, { site: false });
    s.carrier.shipped[good('cloth')] = KNOWN_FOR;
    const before = moneySnapshot(s);
    const ctx = createTickCtx(s);
    const target = s.tick + 6 * TICKS_PER_DAY;
    let buyerDays = 0;
    while (s.tick < target) {
      advanceTo(s, s.lastTurn + 1, ctx);
      for (const e of ctx.events) {
        if (e.e === 'notify' && e.kind === 'carrier' && e.text.includes("A buyer's cart came")) buyerDays++;
      }
      ctx.events.length = 0;
    }
    expect(buyerDays).toBeGreaterThan(0);
    expectMoneyInvariant(before, s);
  });
});
