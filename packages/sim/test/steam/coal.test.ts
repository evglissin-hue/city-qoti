// Coal by the cart (docs/build/i4-wave-notes.md, Rulings 3 and 20): the carrier buys a steam mill's
// coal from Port Amberly as an essential, from coins in hand, through worksWants; the closed pass
// stops it as it stops any import; no household ever buys coal; and money is neither made nor lost.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { carrierDay } from '../../src/systems/carrier';
import { PASS_EVENT } from '../../src/systems/carrier/api';
import { createTickCtx } from '../../src/turn';
import { content } from '@qoti/content';
import { tickAt } from '../fixtures/seasonsPlace';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { COAL, steamFixture } from './fixture';

function visit(state: WorldState, season: number, day: number): void {
  state.tick = tickAt(0, season, day, 10);
  carrierDay(state, createTickCtx(state));
}

const boughtToday = (s: WorldState) => s.carrier.bought[s.carrier.bought.length - 1]!;

/** The steam fixture with no coal in the stores (the engine's bunker holds two). */
function shortOfCoal() {
  const fx = steamFixture();
  const store = findById(fx.state.buildings, fx.f.b.storehouses[1])!;
  store.rt!.store[COAL] = 0;
  return fx;
}

describe('coal by the cart', () => {
  it('buys the engines their days of coal from Port Amberly, and the money stays whole', () => {
    const { state } = shortOfCoal();
    expect(state.trade.neighbors.some((n) => n.id === 'port-amberly')).toBe(true);
    const before = moneySnapshot(state);
    visit(state, 1, 2);
    expect(boughtToday(state)[COAL]).toBe(content.steam.coalDays * content.steam.coalPerDay - 2);
    expectMoneyInvariant(before, state);
  });

  it('buys none while the pass is closed', () => {
    const { state } = shortOfCoal();
    const start = tickAt(0, 3, 3, 0);
    state.weather.events.push({
      id: state.nextId++,
      event: PASS_EVENT,
      start,
      end: start + 2 * TICKS_PER_DAY,
      forecastTick: start - TICKS_PER_DAY,
    });
    visit(state, 3, 3);
    expect(boughtToday(state)[COAL] ?? 0).toBe(0);
  });

  it('buys no coal for a town without a steam mill, whatever its Fuel rule', () => {
    const { state, engine } = shortOfCoal();
    state.buildings.splice(state.buildings.indexOf(engine), 1);
    state.networkVersion++;
    for (const f of state.carrier.families) f.rule = 'always';
    visit(state, 3, 2);
    expect(boughtToday(state)[COAL] ?? 0).toBe(0);
  });
});
