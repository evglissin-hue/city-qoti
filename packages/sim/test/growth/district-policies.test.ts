// What a district's policy changes in growth, and only that (docs/spec/13-ledger.md, Districts): a
// market quarter's Shops lots are worth more and are taken first; a garden quarter grows no workshop,
// nothing says it waits for one, and its homes are worth more; an old town grows in the Old Age once
// the era has turned.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DEMAND_KINDS, Zone } from '../../src/constants';
import type { Lot, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { growthDemand, growthPass, refreshDemand } from '../../src/systems/growth';
import { growLot } from '../../src/systems/growth/api';
import { freeLots } from '../../src/systems/growth/bars';
import { tradeCalls } from '../../src/systems/growth/calls';
import { lotDesirability, servicesOf, townSpecies } from '../../src/systems/growth/desirability';
import { lotGrows, policyAllows, policyDesirability } from '../../src/systems/districts/api';
import { createTickCtx } from '../../src/turn';
import { orchardPath, town } from '../construction/helpers';
import { paintDistrict, row, setPolicy, setStyle, townFixture, turnEra } from '../districts/helpers';
import { lotsIn, paintZone, zoneNow } from './helpers';

const D = content.districts;
const WORKSHOPS = DEMAND_KINDS.indexOf('workshops');

function score(state: WorldState, lot: Lot): number {
  return lotDesirability(state, lot, townSpecies(state), servicesOf(state));
}

function night(state: WorldState): number {
  state.demand.starts = { day: -1, n: 0 };
  return growthPass(state, createTickCtx(state));
}

describe('a market quarter and growth', () => {
  it('adds to its Shops lots and to nothing else in it', () => {
    const f = townFixture();
    const s = f.state;
    const shop = findById(s.lots, f.lots.shops[0]!)!;
    const home = findById(s.lots, f.lots.homes[1]!)!;
    paintDistrict(s, 1, [38, 50, 82, 73]);
    // The policy is set on the row, so nothing else in the valley moves between the readings.
    s.map.charm.fill(0);
    const before = [score(s, shop), score(s, home)];
    row(s, 1).policy = 'market';
    expect(policyDesirability(s, shop)).toBe(D.marketShops);
    expect(policyDesirability(s, home)).toBe(0);
    expect(score(s, shop)).toBe(Math.min(100, before[0]! + D.marketShops));
    expect(score(s, home)).toBe(before[1]);
    row(s, 1).policy = null;
    expect(score(s, shop)).toBe(before[0]);
  });

  it('has its Shops lots taken first, ahead of a lot that reaches more households', () => {
    const grow = (market: boolean): number => {
      const f = townFixture();
      const s = f.state;
      // Two parades of Shops among the houses no stall reaches: west and east along street B.
      paintZone(s, 'shops', [34, 71, 38, 73]);
      paintZone(s, 'shops', [66, 71, 80, 73]);
      zoneNow(s);
      if (market) {
        paintDistrict(s, 1, [34, 71, 38, 73]);
        setPolicy(s, 1, 'market');
      }
      expect(growthDemand(s).shops).toBe(1);
      night(s);
      const shop = s.buildings.find(
        (b) => b.lot && b.stage === 'construction' && findById(s.lots, b.lot)!.zone === Zone.shops,
      );
      expect(shop).toBeDefined();
      return shop!.x;
    };
    // Left to itself the first shop goes east; the market quarter in the west gets it instead.
    expect(grow(false)).toBeGreaterThanOrEqual(66);
    expect(grow(true)).toBeLessThanOrEqual(38);
  });
});

describe('a garden quarter and growth', () => {
  it('grows no workshop on its Workshops lots, though the town wants one', () => {
    const { s, lots } = town();
    s.charter.rank = 'town';
    expect(growthDemand(s).crafts).toBe(1);
    paintDistrict(s, 1, [83, 44, 95, 49]);
    setPolicy(s, 1, 'garden');
    for (const lot of lots) {
      expect(lotGrows(s, lot)).toBe(false);
      expect(policyAllows(s, lot, 'chandler')).toBe(false);
      // A home is never refused.
      expect(policyAllows(s, lot, '')).toBe(true);
    }
    night(s);
    expect(s.buildings.some((b) => b.lot && lots.some((l) => l.id === b.lot))).toBe(false);
    // The policy lifted, the same night's pass grows it.
    setPolicy(s, 1, null);
    night(s);
    expect(s.buildings.some((b) => b.lot && lots.some((l) => l.id === b.lot))).toBe(true);
  });

  it('leaves its Workshops lots out of the free lots, the bar and the calls', () => {
    const { s, lots } = town();
    s.charter.rank = 'town';
    orchardPath(s, lots[0]!, 1);
    refreshDemand(s, null);
    expect(freeLots(s, [Zone.crafts], servicesOf(s)).length).toBeGreaterThan(0);
    expect(s.demand.lit[WORKSHOPS]).toBe(false);
    expect(tradeCalls(s).some((c) => c.lots.length > 0)).toBe(true);
    paintDistrict(s, 1, [83, 44, 95, 49]);
    setPolicy(s, 1, 'garden');
    expect(freeLots(s, [Zone.crafts], servicesOf(s))).toEqual([]);
    // The bar was read again by the command: it asks for land, and says no lot is waiting.
    expect(s.demand.lit[WORKSHOPS]).toBe(true);
    const reasons = s.demand.reasons[WORKSHOPS]!;
    expect(reasons[reasons.length - 1]!.code).toBe('needsLand');
    expect(tradeCalls(s).every((c) => c.lots.length === 0)).toBe(true);
    // Workshops land outside the quarter is as it was.
    paintZone(s, 'crafts', [83, 51, 95, 56]);
    zoneNow(s);
    expect(freeLots(s, [Zone.crafts], servicesOf(s)).length).toBeGreaterThan(0);
  });

  it('adds to its homes lots and to nothing else in it', () => {
    const f = townFixture();
    const s = f.state;
    const shop = findById(s.lots, f.lots.shops[0]!)!;
    const home = findById(s.lots, f.lots.homes[1]!)!;
    paintDistrict(s, 1, [38, 50, 82, 73]);
    s.map.charm.fill(0);
    s.map.charmNoise.fill(0);
    const before = [score(s, shop), score(s, home)];
    row(s, 1).policy = 'garden';
    expect(policyDesirability(s, home)).toBe(D.gardenHomes);
    expect(score(s, home)).toBe(Math.min(100, before[1]! + D.gardenHomes));
    expect(score(s, shop)).toBe(before[0]);
  });
});

describe('an old town and growth', () => {
  it('grows in the Old Age after the era turns, in an Old Age style, and only inside it', () => {
    const f = townFixture();
    const s = f.state;
    turnEra(s);
    const [, a, b] = f.lots.homes.map((id) => findById(s.lots, id)!);
    paintDistrict(s, 1, [a!.x, a!.z, a!.x + a!.w - 1, a!.z + a!.d - 1]);
    setPolicy(s, 1, 'old-town');
    // A lot cut in the Age of Steam may carry a Steam style: an old town does not grow it.
    a!.style = 'terrace';
    b!.style = 'terrace';
    const inside = growLot(s, null, a!.id, 'cottage')!;
    const outside = growLot(s, null, b!.id, 'cottage')!;
    expect(inside.era).toBeUndefined();
    expect(content.styleById.get(inside.style!)!.era).toBe('old');
    expect(outside.era).toBe('steam');
    expect(outside.style).toBe('terrace');
  });

  it('changes nothing before the era turns', () => {
    const f = townFixture();
    const s = f.state;
    const a = findById(s.lots, f.lots.homes[1]!)!;
    paintDistrict(s, 1, [a.x, a.z, a.x + a.w - 1, a.z + a.d - 1]);
    setPolicy(s, 1, 'old-town');
    const grown = growLot(s, null, a.id, 'cottage')!;
    expect(grown.era).toBeUndefined();
    expect(grown.style).toBe('timber');
  });

  it('does not take a Steam style its district was given', () => {
    const f = townFixture();
    const s = f.state;
    turnEra(s);
    const a = findById(s.lots, f.lots.homes[1]!)!;
    paintDistrict(s, 1, [a.x, a.z, a.x + a.w - 1, a.z + a.d - 1]);
    setStyle(s, 1, 'crescent');
    setPolicy(s, 1, 'old-town');
    const grown = growLot(s, null, a.id, 'cottage')!;
    expect(grown.era).toBeUndefined();
    expect(grown.style).toBe('timber');
  });
});
