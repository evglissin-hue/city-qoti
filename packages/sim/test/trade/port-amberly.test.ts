// Port Amberly (docs/build/i4-wave-notes.md, Rulings 35 and 36): the coast town, reached by the cart
// from Town rank and never by the boat. It sells sea coal, tea and glass and pays best for the
// masters' goods and the town's specialties; its tea is a Treat a Merchants household counts.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { carrierDay } from '../../src/systems/carrier';
import { PASS_EVENT } from '../../src/systems/carrier/api';
import { bestNeighbor, BOAT_NEIGHBOR, neighborTrades, someoneSells } from '../../src/systems/carrier/terms';
import { someoneBuys } from '../../src/systems/carrier/sellers';
import { carrierCap } from '../../src/systems/market';
import { householdVariety, markSeen } from '../../src/systems/market/balances';
import { familyIndex } from '../../src/state/zones';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { good } from '../ledger/helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { townFixture } from '../agreements/helpers';

const PORT = 'port-amberly';
const tea = good('tea');
const TREATS = familyIndex('treats');
const FOOD = familyIndex('food');

function visit(state: WorldState, season = 0, day = 2): void {
  state.tick = tickAt(0, season, day, 10);
  carrierDay(state, createTickCtx(state));
}

const held = (state: WorldState, g: number): number =>
  state.buildings.reduce((n, b) => n + (b.rt?.store[g] ?? 0), 0);

/** A Town whose households are Merchants wanting three Treats, with the carrier on Always for Treats. */
function merchants(rank: 'village' | 'town' = 'town') {
  const f = townFixture(false);
  const s = f.state;
  s.charter.rank = rank;
  for (const h of s.households) h.tier = 'merchant';
  s.carrier.families[TREATS]!.rule = 'always';
  s.carrier.budget = 1_000_000;
  s.economy.treasury = 1_000_000;
  return f;
}

describe('Port Amberly', () => {
  it('trades from Town rank, appended last, and the boat stays Millhaven’s', () => {
    expect(content.neighbors[content.neighbors.length - 1]!.id).toBe(PORT);
    expect(BOAT_NEIGHBOR).toBe('millhaven');
    const { state } = townFixture(false);
    expect(state.trade.neighbors.some((n) => n.id === PORT)).toBe(true);
    state.charter.rank = 'village';
    expect(neighborTrades(state, PORT)).toBe(false);
    for (const id of ['coal', 'tea', 'glass']) expect(someoneSells(state, good(id))).toBe(false);
    state.charter.rank = 'town';
    expect(neighborTrades(state, PORT)).toBe(true);
    for (const id of ['coal', 'tea', 'glass']) expect(someoneSells(state, good(id))).toBe(true);
  });

  it("pays best for the masters' goods and the specialties once it trades", () => {
    const { state } = townFixture(false);
    const goods = new Set<string>(content.specialties.map((s) => s.good));
    for (const id of ['pies', 'butter', 'jam', 'cordial', 'mead', 'coats', 'toys', 'soap', 'smoked-fish'])
      goods.add(id);
    for (const id of goods) {
      const g = good(id);
      state.charter.rank = 'village';
      const before = bestNeighbor(state, g, true);
      expect(before?.n.id, id).not.toBe(PORT);
      state.charter.rank = 'town';
      expect(someoneBuys(state, g), id).toBe(true);
      const best = bestNeighbor(state, g, true)!;
      expect(best.n.id, id).toBe(PORT);
      if (before) expect(best.price, id).toBeGreaterThan(before.price);
    }
  });

  it("buys a master's good off the cart", () => {
    const { state, store } = townFixture(false);
    const butter = good('butter');
    store.rt!.store[butter] = 60;
    state.carrier.families[FOOD]!.reserve = 0;
    const before = moneySnapshot(state);
    visit(state);
    expect(state.trade.log.some((l) => l.neighbor === PORT && l.good === butter && l.qty < 0)).toBe(true);
    expectMoneyInvariant(before, state);
  });

  it('caps the market price of tea by its cart price', () => {
    const { state } = townFixture(false);
    state.charter.rank = 'village';
    expect(carrierCap(state, tea, 1_000_000)).toBe(1_000_000);
    state.charter.rank = 'town';
    expect(carrierCap(state, tea, 1_000_000)).toBeLessThan(1_000_000);
  });
});

describe('tea', () => {
  it("comes by the cart for a Merchants household's third Treat, reaches a shelf and counts for variety", () => {
    const { state } = merchants();
    const h = state.households[0]!;
    const before = moneySnapshot(state);
    visit(state);
    expect(held(state, tea)).toBeGreaterThan(0);
    expect(state.trade.log.some((l) => l.neighbor === PORT && l.good === tea && l.qty > 0)).toBe(true);
    expectMoneyInvariant(before, state);
    state.tick = tickAt(0, 0, 2, 18);
    markSeen(state);
    expect(h.seen![tea]).toBeGreaterThanOrEqual(0);
    expect(householdVariety(state, h, TREATS)).toBeGreaterThanOrEqual(1);
  });

  it('never comes before Town rank', () => {
    const { state } = merchants('village');
    visit(state);
    expect(held(state, tea)).toBe(0);
  });

  it('waits out the closed pass with the cart', () => {
    const { state } = merchants();
    const start = tickAt(0, 3, 3, 0);
    state.weather.events.push({
      id: state.nextId++,
      event: PASS_EVENT,
      start,
      end: start + 2 * TICKS_PER_DAY,
      forecastTick: start - TICKS_PER_DAY,
    });
    visit(state, 3, 3);
    expect(held(state, tea)).toBe(0);
  });
});
