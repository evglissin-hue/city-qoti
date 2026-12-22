// A market quarter's roads are evening streets by themselves (docs/spec/13-ledger.md, Districts): from
// 17:00 to 21:00 carts and barrows keep off them, the evening route grid classes them as streets to
// stroll, and no cart noise falls on them. Roads outside the quarter, and the quarter with any other
// policy, are as they were.
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { Road } from '../../src/map/layers';
import { eveningStreetAt } from '../../src/systems/districts/api';
import { pathFor } from '../../src/systems/movement/paths';
import { fixRouteGrid, RouteClass } from '../../src/systems/movement/routes';
import { base64ToBytes } from '../../src/state/base64';
import { cartRoute } from '../../src/systems/traffic/api';
import { closedTile, eveningEpoch, eveningTile } from '../../src/systems/traffic/evening';
import { streetNoise } from '../../src/systems/traffic/noise';
import { paintDistrict, setPolicy, townFixture } from '../districts/helpers';
import { run } from '../helpers';

const H = TICKS_PER_HOUR;
const S = MAP_SIZE;
const hour = (h: number) => (h - 6) * H;
const t = (x: number, z: number) => z * S + x;

/** The fixture with a second lane joining lane A (z 50) and street B (z 70), at x 48. */
function twoWays(): WorldState {
  const { state } = townFixture();
  for (let z = 51; z < 70; z++) state.map.road[t(48, z)] = Road.lane;
  state.networkVersion++;
  return state;
}

/** True when a route takes the lane at x 48 between lane A and street B. */
const via48 = (route: readonly number[] | null): boolean =>
  !!route && route.some((i) => i % S === 48 && i > t(0, 51) && i < t(0, 70));

/** The class the evening route grid gives a tile. */
function classOf(state: WorldState, tile: number): number {
  fixRouteGrid(state);
  const bytes = base64ToBytes(state.evenings.routes!);
  return (bytes[tile >> 2]! >> ((tile & 3) * 2)) & 3;
}

describe('a market quarter', () => {
  it('makes every road in it an evening street, and no road outside it', () => {
    const state = twoWays();
    paintDistrict(state, 1, [46, 52, 50, 68]);
    expect(eveningTile(state, t(48, 60))).toBe(false);
    setPolicy(state, 1, 'market');
    expect(eveningTile(state, t(48, 60))).toBe(true);
    expect(eveningStreetAt(state, t(48, 60))).toBe(true);
    // Not a road: no street. Outside the quarter: as it was.
    expect(eveningTile(state, t(47, 60))).toBe(false);
    expect(eveningTile(state, t(48, 51))).toBe(false);
    expect(eveningTile(state, t(32, 60))).toBe(false);
    // Any other policy, or none, and it is an ordinary lane again.
    setPolicy(state, 1, 'mill');
    expect(eveningTile(state, t(48, 60))).toBe(false);
    setPolicy(state, 1, null);
    expect(eveningTile(state, t(48, 60))).toBe(false);
  });

  it('keeps carts off from 17:00 to 21:00 and lets them through by day', () => {
    const state = twoWays();
    paintDistrict(state, 1, [46, 52, 50, 68]);
    setPolicy(state, 1, 'market');
    const from = t(50, 50);
    const to = t(50, 70);
    const crosses = via48;
    state.tick = hour(12);
    expect(crosses(cartRoute(state, from, to))).toBe(true);
    expect(closedTile(state, t(48, 60))).toBe(false);
    state.tick = hour(17);
    expect(closedTile(state, t(48, 60))).toBe(true);
    const round = cartRoute(state, from, to);
    expect(round).not.toBeNull();
    expect(crosses(round)).toBe(false);
    state.tick = hour(21);
    expect(crosses(cartRoute(state, from, to))).toBe(true);
  });

  it('drops the routes planned before the quarter was drawn, and those planned under it when it goes', () => {
    const state = twoWays();
    const from = t(50, 50);
    const to = t(50, 70);
    state.tick = hour(18);
    const open = cartRoute(state, from, to)!;
    expect(via48(open)).toBe(true);
    const epoch = eveningEpoch(state);
    paintDistrict(state, 1, [46, 52, 50, 68]);
    setPolicy(state, 1, 'market');
    expect(eveningEpoch(state)).toBeGreaterThan(epoch);
    expect(via48(cartRoute(state, from, to))).toBe(false);
    // Painted out of the quarter, tile by tile, the lane opens again.
    paintDistrict(state, 0, [46, 52, 50, 68]);
    expect(via48(cartRoute(state, from, to))).toBe(true);
    // Painted back in it closes, and a removed quarter takes its closing with it.
    paintDistrict(state, 1, [46, 52, 50, 68]);
    expect(via48(cartRoute(state, from, to))).toBe(false);
    run(state, { t: 'district.remove', id: 1 });
    expect(via48(cartRoute(state, from, to))).toBe(true);
  });

  it('keeps barrows off while it is closed', () => {
    const state = twoWays();
    paintDistrict(state, 1, [46, 52, 50, 68]);
    setPolicy(state, 1, 'market');
    state.tick = hour(18);
    const path = pathFor(state, t(50, 50), t(50, 70), 'barrow');
    expect(path).not.toBeNull();
    expect(via48(path)).toBe(false);
  });

  it('is a street to stroll on the evening route grid, and hears no carts', () => {
    const state = twoWays();
    const tile = t(48, 60);
    state.map.traffic[tile] = 60;
    const loud = streetNoise(state, 48, 60);
    expect(classOf(state, tile)).not.toBe(RouteClass.street);
    paintDistrict(state, 1, [46, 52, 50, 68]);
    setPolicy(state, 1, 'market');
    expect(classOf(state, tile)).toBe(RouteClass.street);
    expect(streetNoise(state, 48, 60)).toBeLessThan(loud);
    // The lane at x 32 is outside: its class and its noise are untouched.
    expect(classOf(state, t(32, 60))).not.toBe(RouteClass.street);
  });
});
