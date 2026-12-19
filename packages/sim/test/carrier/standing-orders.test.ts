// P12I: standing, asked for, known for, the buyer's cart and goods put first
// (docs/build/cycle-p12-one-valley.md, The trade page). Each case sets the stores by hand and calls
// the 10:00 visit directly, as the R1A carrier tests do.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, PEDDLER_TERMS, TRADE_SELL_PERCENT } from '../../src/constants';
import type { Building, PlaceState, SimEvent, WorldState } from '../../src/contracts';
import { insertBuilding } from '../../src/state/place';
import { carrierDay } from '../../src/systems/carrier';
import { buyerUnits, livelyByPost } from '../../src/systems/carrier/buyer';
import {
  ASKED_FOR,
  askedFor,
  BUYER_LIVELY_FOLK,
  BUYER_LIVELY_UNITS,
  BUYER_UNITS,
  knownFor,
  KNOWN_FOR,
  standingFactor,
  standingOf,
} from '../../src/systems/carrier/standing';
import { carrierTerms, cartPercent } from '../../src/systems/carrier/terms';
import { placeIndex } from '../../src/systems/places';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { placeState } from '../../src/state/evenings';
import { createTickCtx } from '../../src/turn';
import { hamletFixture } from '../fixtures/hamlet';
import { tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { rejection, run } from '../helpers';
import { building, good } from '../ledger/helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';

const soldToday = (s: WorldState) => s.carrier.sold[s.carrier.sold.length - 1]!;

/** Empties every store, shelf, buffer and pantry. */
function emptyTown(state: WorldState): void {
  for (const b of state.buildings) {
    if (!b.rt) continue;
    b.rt.store.fill(0);
    b.rt.output.fill(0);
    b.rt.input.fill(0);
  }
  for (const h of state.households) h.pantry.fill(0);
}

function visit(state: WorldState, season = 0, day = 2): SimEvent[] {
  state.tick = tickAt(0, season, day, 10);
  const ctx = createTickCtx(state);
  carrierDay(state, ctx);
  return ctx.events;
}

/** A Village with nothing kept back from the cart: reserves at zero, nothing bought for places. */
function openVillage() {
  const f = villageFixture();
  emptyTown(f.state);
  for (const fam of ['wares', 'treats'] as const) {
    run(f.state, { t: 'carrier.setReserve', family: fam, reserve: 0 });
    run(f.state, { t: 'carrier.setRule', family: fam, rule: 'essentials', sell: true });
  }
  run(f.state, { t: 'carrier.setBudget', coins: 0 });
  return f;
}

function stock(state: WorldState, storeId: number, id: string, units: number): void {
  building(state, storeId).rt!.store[good(id)] = units;
}

function shipped(state: WorldState, id: string, units: number): void {
  state.carrier.shipped[good(id)] = units;
}

function post(state: WorldState, x: number, z: number): Building {
  return insertBuilding(state, null, content.buildingById.get('trading-post')!, x, z, 0, 0, { site: false });
}

describe('standing', () => {
  it('600 units of one good make the town known for it; 60 each of ten earn nothing', () => {
    const f = villageFixture();
    shipped(f.state, 'cider', 600);
    expect(standingOf(f.state, good('cider'))).toBe(600);
    expect(askedFor(f.state, good('cider'))).toBe(true);
    expect(knownFor(f.state)).toEqual([good('cider')]);

    const g = villageFixture();
    const ten = [
      'grain',
      'cheese',
      'bread',
      'timber',
      'brick',
      'cloth',
      'furniture',
      'candles',
      'honey',
      'cider',
    ];
    for (const id of ten) shipped(g.state, id, 60);
    for (const id of ten) expect(askedFor(g.state, good(id))).toBe(false);
    expect(knownFor(g.state)).toEqual([]);
    withPost(g.state, (p) => expect(buyerUnits(g.state, p, knownFor(g.state))).toBe(0));
  });

  it('counts a lean good double and a master good double again: 38 smoked fish in a river valley read 152', () => {
    const f = villageFixture();
    f.state.settings.lean = 'river';
    expect(standingFactor(f.state, good('fish'))).toBe(2);
    expect(standingFactor(f.state, good('smoked-fish'))).toBe(4);
    expect(standingFactor(f.state, good('butter'))).toBe(2);
    expect(standingFactor(f.state, good('cider'))).toBe(1);
    shipped(f.state, 'smoked-fish', 38);
    expect(standingOf(f.state, good('smoked-fish'))).toBe(152);
    expect(askedFor(f.state, good('smoked-fish'))).toBe(true);
    shipped(f.state, 'fish', 74);
    expect(askedFor(f.state, good('fish'))).toBe(false);
    shipped(f.state, 'fish', 75);
    expect(askedFor(f.state, good('fish'))).toBe(true);
  });

  it('knows the top two at 600 or more, richest first, ties to the lower good index', () => {
    const f = villageFixture();
    shipped(f.state, 'cider', 700);
    shipped(f.state, 'cloth', 650);
    shipped(f.state, 'candles', 900);
    expect(knownFor(f.state)).toEqual([good('candles'), good('cider')]);
    shipped(f.state, 'cider', 900);
    expect(knownFor(f.state)).toEqual([
      Math.min(good('candles'), good('cider')),
      Math.max(good('candles'), good('cider')),
    ]);
    expect(KNOWN_FOR).toBe(600);
    expect(ASKED_FOR).toBe(150);
  });

  it('counts what the cart sells, and never fades', () => {
    const f = openVillage();
    stock(f.state, f.b.storehouses[0], 'cider', 15);
    visit(f.state);
    expect(f.state.carrier.shipped[good('cider')]).toBe(15);
    visit(f.state, 0, 3);
    expect(f.state.carrier.shipped[good('cider')]).toBe(15);
  });
});

describe('asked for', () => {
  it('sells at the neighbor full price once asked for, and never below a deal', () => {
    const f = villageFixture();
    const g = good('cider');
    expect(cartPercent(f.state, 'stonecross', g, true)).toBe(PEDDLER_TERMS.sell);
    shipped(f.state, 'cider', ASKED_FOR);
    expect(cartPercent(f.state, 'stonecross', g, true)).toBe(100);
    // Buying is untouched.
    expect(cartPercent(f.state, 'millhaven', g, false)).toBe(PEDDLER_TERMS.buy);
    withPost(f.state, () => {
      expect(cartPercent(f.state, 'stonecross', g, true)).toBe(100);
      shipped(f.state, 'cider', ASKED_FOR - 1);
      expect(cartPercent(f.state, 'stonecross', g, true)).toBe(TRADE_SELL_PERCENT);
    });
  });

  it('earns the full price on the cart', () => {
    const a = openVillage();
    const b = openVillage();
    stock(a.state, a.b.storehouses[0], 'cider', 10);
    stock(b.state, b.b.storehouses[0], 'cider', 10);
    shipped(b.state, 'cider', ASKED_FOR);
    visit(a.state);
    visit(b.state);
    expect(soldToday(a.state)[good('cider')]).toBe(10);
    expect(soldToday(b.state)[good('cider')]).toBe(10);
    expect(b.state.economy.treasury).toBeGreaterThan(a.state.economy.treasury);
  });
});

describe('put first', () => {
  it('with room for 20 and 20 cloth and 20 cider waiting, the one put first leaves; with none, today', () => {
    const room = PEDDLER_TERMS.units;
    const plain = openVillage();
    stock(plain.state, plain.b.storehouses[0], 'cloth', room);
    stock(plain.state, plain.b.storehouses[0], 'cider', room);
    visit(plain.state);
    // Today's order: Wares before Treats.
    expect(soldToday(plain.state)[good('cloth')]).toBe(room);
    expect(soldToday(plain.state)[good('cider')]).toBe(0);

    const first = openVillage();
    stock(first.state, first.b.storehouses[0], 'cloth', room);
    stock(first.state, first.b.storehouses[0], 'cider', room);
    expect(
      rejection(run(first.state, { t: 'carrier.setFirst', good: 'cider', on: true }, 1)),
    ).toBeUndefined();
    expect(first.state.carrier.first).toEqual([good('cider')]);
    visit(first.state);
    expect(soldToday(first.state)[good('cider')]).toBe(room);
    expect(soldToday(first.state)[good('cloth')]).toBe(0);
  });

  it('never sells a good put first below its keep, nor with selling off', () => {
    const f = openVillage();
    run(f.state, { t: 'carrier.setReserve', family: 'treats', reserve: 1 });
    run(f.state, { t: 'carrier.setFirst', good: 'cider', on: true });
    stock(f.state, f.b.storehouses[0], 'cider', 4);
    visit(f.state);
    expect(soldToday(f.state)[good('cider')]).toBe(0);
    const g = openVillage();
    stock(g.state, g.b.storehouses[0], 'cider', 10);
    run(g.state, { t: 'carrier.setFirst', good: 'cider', on: true });
    run(g.state, { t: 'carrier.setRule', family: 'treats', rule: 'essentials', sell: false });
    visit(g.state);
    expect(soldToday(g.state)[good('cider')]).toBe(0);
  });

  it('holds two goods at Village rank and three at Town, refuses a Hamlet and a good the town does not sell', () => {
    const f = villageFixture();
    const s = f.state;
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'cider', on: true }))).toBeUndefined();
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'cloth', on: true }, 1))).toBeUndefined();
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'candles', on: true }))).toBe('TOO_MANY');
    // Sending one already on changes nothing and is no refusal.
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'cider', on: true }))).toBeUndefined();
    s.charter.rank = 'town';
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'candles', on: true }))).toBeUndefined();
    expect(s.carrier.first).toEqual([good('cider'), good('cloth'), good('candles')]);
    // Taking one off always works, and keeps the others' order.
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'cloth', on: false }))).toBeUndefined();
    expect(s.carrier.first).toEqual([good('cider'), good('candles')]);
    // Materials do not sell by default; wool only feeds the weavers; nobody buys firewood.
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'timber', on: true }))).toBe('NOT_ALLOWED');
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'wool', on: true }))).toBe('NOT_ALLOWED');
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'firewood', on: true }))).toBe('NOT_ALLOWED');
    expect(rejection(run(s, { t: 'carrier.setFirst', good: 'nonsense', on: true }))).toBe('INVALID');
    const h = hamletFixture();
    expect(rejection(run(h.state, { t: 'carrier.setFirst', good: 'cider', on: true }))).toBe('NOT_ALLOWED');
  });
});

/** Runs `fn` with a Trading Post on the village fixture's lane A. */
function withPost<T>(state: WorldState, fn: (p: Building) => T): T {
  return fn(post(state, 88, 46));
}

/** A place in the village with a row, and a post within reach of it; sets its last evening's visitors. */
function livelyPlace(state: WorldState, folk: number): { post: Building; row: PlaceState } {
  bumpPlaceInputs(state);
  const place = placeIndex(state).places.find((p) => !p.household)!;
  let row = placeState(state, place.id);
  if (!row) {
    row = {
      id: place.id,
      name: 'The Benches',
      visitors: [0],
      takings: [0],
      sold: [0],
      served: [0],
      firstDay: 0,
      seenDay: 0,
    };
    state.places.push(row);
    state.places.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  row.visitors = [folk];
  const t = place.tiles[0]!;
  const x = t % MAP_SIZE;
  const z = (t - x) / MAP_SIZE;
  return { post: post(state, x + 3, z - 6), row };
}

describe("the buyer's cart", () => {
  it('takes 8 of a known-for good outside the cart room, booked as exports', () => {
    const f = openVillage();
    withPost(f.state, () => {
      const room = carrierTerms(f.state).units;
      stock(f.state, f.b.storehouses[0], 'cider', room + 30);
      shipped(f.state, 'cider', KNOWN_FOR);
      const before = moneySnapshot(f.state);
      const events = visit(f.state);
      expect(soldToday(f.state)[good('cider')]).toBe(room + BUYER_UNITS);
      expect(f.state.carrier.shipped[good('cider')]).toBe(KNOWN_FOR + room + BUYER_UNITS);
      expectMoneyInvariant(before, f.state);
      const note = events.find(
        (e): e is Extract<SimEvent, { e: 'notify' }> => e.e === 'notify' && e.kind === 'carrier',
      );
      expect(note?.text).toContain("A buyer's cart came for what the town is known for and took 8 cider");
    });
  });

  it('takes 16 after a lively evening within 6 tiles of the post, 8 after a quiet one', () => {
    const f = villageFixture();
    const { post: p, row } = livelyPlace(f.state, BUYER_LIVELY_FOLK);
    shipped(f.state, 'cider', KNOWN_FOR);
    expect(livelyByPost(f.state, p)?.folk).toBe(BUYER_LIVELY_FOLK);
    expect(buyerUnits(f.state, p, knownFor(f.state))).toBe(BUYER_LIVELY_UNITS);
    row.visitors = [BUYER_LIVELY_FOLK - 1];
    expect(buyerUnits(f.state, p, knownFor(f.state))).toBe(BUYER_UNITS);
    // The evening before last does not count.
    row.visitors = [BUYER_LIVELY_FOLK, 0];
    expect(buyerUnits(f.state, p, knownFor(f.state))).toBe(BUYER_UNITS);
    // A post far from the place: no lively evening, whatever the crowd.
    row.visitors = [BUYER_LIVELY_FOLK * 3];
    const far = post(f.state, 200, 200);
    expect(livelyByPost(f.state, far)).toBeNull();
    expect(buyerUnits(f.state, far, knownFor(f.state))).toBe(BUYER_UNITS);
  });

  it('never takes below the keep, nor a good switched off, nor without a Trading Post', () => {
    const f = openVillage();
    run(f.state, { t: 'carrier.setReserve', family: 'treats', reserve: 1 });
    shipped(f.state, 'cider', KNOWN_FOR);
    withPost(f.state, () => {
      stock(f.state, f.b.storehouses[0], 'cider', 5);
      visit(f.state);
      expect(soldToday(f.state)[good('cider')]).toBe(0);
    });
    const g = openVillage();
    shipped(g.state, 'cider', KNOWN_FOR);
    run(g.state, { t: 'carrier.setRule', family: 'treats', rule: 'essentials', sell: false });
    withPost(g.state, () => {
      stock(g.state, g.b.storehouses[0], 'cider', 200);
      visit(g.state);
      expect(soldToday(g.state)[good('cider')]).toBe(0);
    });
    const h = openVillage();
    shipped(h.state, 'cider', KNOWN_FOR);
    stock(h.state, h.b.storehouses[0], 'cider', 200);
    visit(h.state);
    expect(soldToday(h.state)[good('cider')]).toBe(PEDDLER_TERMS.units);
  });

  it('splits between two known-for goods turn about, the richest first', () => {
    const f = openVillage();
    withPost(f.state, () => {
      const room = carrierTerms(f.state).units;
      // The cart takes cloth (Wares) before cider (Treats); the buyer takes what is left of both.
      stock(f.state, f.b.storehouses[0], 'cloth', room + 3);
      stock(f.state, f.b.storehouses[0], 'cider', 50);
      shipped(f.state, 'cider', KNOWN_FOR + 100);
      shipped(f.state, 'cloth', KNOWN_FOR);
      expect(knownFor(f.state)).toEqual([good('cider'), good('cloth')]);
      visit(f.state);
      // Cloth's 3 are all the buyer could take of it; cider the other 5.
      expect(soldToday(f.state)[good('cloth')]).toBe(room + 3);
      expect(soldToday(f.state)[good('cider')]).toBe(BUYER_UNITS - 3);
    });
  });
});
