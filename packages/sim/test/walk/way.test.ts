import { WALK } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { layWay, usualWay } from '../../src/systems/walk/way';
import { evening, go, piece, tileOf } from './kit';

const laneA = tileOf(40, 50);
const streetB = tileOf(90, 70);

describe('the way of an evening walk', () => {
  it('keeps to the roads and paths between its points', () => {
    const { state } = evening();
    const way = layWay(state, [laneA, streetB])!;
    expect(way.way[0]).toBe(laneA);
    expect(way.way.at(-1)).toBe(streetB);
    expect(way.way.every((t) => state.map.road[t] !== 0)).toBe(true);
    // Down the path at x 64, and not across the gardens.
    expect(way.way).toContain(tileOf(64, 60));
    for (let i = 1; i < way.way.length; i++)
      expect([1, 192]).toContain(Math.abs(way.way[i]! - way.way[i - 1]!));
  });

  it('is laid point by point by either seat, each point in its own color, and taken back the same way', () => {
    const { state } = evening(16);
    expect(go(state, { t: 'walk.point', x: 40, z: 50 }, 0)).toBeNull();
    expect(state.walk.now).toMatchObject({ stage: 'way', way: [laneA] });
    expect(go(state, { t: 'walk.point', x: 90, z: 70 }, 1)).toBeNull();
    expect(state.walk.now!.points).toEqual([
      { tile: laneA, seat: 0 },
      { tile: streetB, seat: 1 },
    ]);
    expect(state.walk.now!.way.length).toBeGreaterThan(60);
    expect(go(state, { t: 'walk.unpoint' }, 0)).toBeNull();
    expect(state.walk.now!.way).toEqual([laneA]);
    expect(go(state, { t: 'walk.unpoint' }, 0)).toBeNull();
    expect(state.walk.now).toBeNull();
    expect(go(state, { t: 'walk.unpoint' }, 0)).toBe('NOT_FOUND');
  });

  it('can be laid while the clock is stopped', () => {
    const { state } = evening(16);
    state.time.desired = [0, 0, 0, 0];
    expect(go(state, { t: 'walk.point', x: 40, z: 50 })).toBeNull();
    expect(go(state, { t: 'walk.point', x: 60, z: 50 })).toBeNull();
    expect(state.walk.now!.way).toHaveLength(21);
  });

  it('takes a click near a road as the road, and a house as its street', () => {
    const { state } = evening(16);
    expect(go(state, { t: 'walk.point', x: 42, z: 47 })).toBeNull();
    expect(state.walk.now!.points[0]!.tile).toBe(tileOf(42, 50));
  });

  it('crosses open ground only where there is no other way', () => {
    const { state } = evening();
    // A stub of a lane out in the fields, joined to nothing.
    for (let x = 70; x <= 74; x++) state.map.road[tileOf(x, 90)] = 2;
    state.networkVersion++;
    const way = layWay(state, [streetB, tileOf(72, 90)])!;
    const grass = way.way.filter((t) => state.map.road[t] === 0);
    expect(grass.length).toBeGreaterThan(5);
    // It leaves the road for as short a stretch as there is.
    expect(grass.length).toBeLessThan(22);
  });

  it('ends on the seat by its last point, and says which', () => {
    const { state } = evening();
    const bench = piece(state, 'bench', 88, 72);
    const way = layWay(state, [laneA, streetB])!;
    expect(way.seat).toBe(bench);
    expect(way.end).toBe(`seats:${bench}`);
    expect(way.way.at(-1)).toBe(tileOf(88, 72));
  });

  it('has its limits: eight points, one evening, and the near side of the river', () => {
    const { state } = evening(16);
    expect(go(state, { t: 'walk.point', x: 40, z: 50 })).toBeNull();
    expect(go(state, { t: 'walk.point', x: 120, z: 50 })).toBe('NO_WAY');
    expect(go(state, { t: 'walk.point', x: 40, z: 50 })).toBe('NO_WAY');
    expect(go(state, { t: 'walk.point', x: 96, z: 70 })).toBeNull();
    expect(go(state, { t: 'walk.point', x: 36, z: 70 })).toBe('TOO_FAR');
    for (let x = 95; x > 89; x--) expect(go(state, { t: 'walk.point', x, z: 70 })).toBeNull();
    expect(state.walk.now!.points).toHaveLength(WALK.points);
    expect(go(state, { t: 'walk.point', x: 88, z: 70 })).toBe('TOO_MANY');
    expect(go(state, { t: 'walk.point', x: -1, z: 70 })).toBe('OUT_OF_BOUNDS');
  });

  it('is not laid before four, nor once the evening is too far gone', () => {
    expect(go(evening(15.9).state, { t: 'walk.point', x: 40, z: 50 })).toBe('NOT_YET');
    expect(go(evening(20.6).state, { t: 'walk.point', x: 40, z: 50 })).toBe('NOT_YET');
  });

  it('is taken up when the evening goes by without it', () => {
    const { state } = evening(20.4);
    go(state, { t: 'walk.point', x: 40, z: 50 });
    go(state, { t: 'walk.point', x: 60, z: 50 });
    expect(state.walk.now).not.toBeNull();
    const until = state.tick + 60;
    while (state.tick < until) go(state, { t: 'time.setSpeed', speed: 1 });
    expect(state.walk.now).toBeNull();
    expect(state.walk.last).toBeNull();
  });
});

describe('the usual way', () => {
  it('is proposed the first time: from a busy street to a seat worth sitting on', () => {
    const { state } = evening();
    const bench = piece(state, 'bench', 88, 72);
    piece(state, 'flower-bed', 87, 72);
    for (let x = 40; x < 60; x++) state.map.footfallEve[tileOf(x, 50)] = 9;
    const way = usualWay(state)!;
    expect(way.seat).toBe(bench);
    expect(way.way.length).toBeGreaterThan(26);
    expect(way.way.length).toBeLessThanOrEqual(WALK.tiles + 1);
    expect(state.map.footfallEve[way.way[0]!]).toBe(9);
    expect(usualWay(state)).toEqual(way);
  });

  it('is last time’s after that, for as long as it can be walked', () => {
    const { state } = evening();
    const points = [tileOf(36, 50), tileOf(50, 50)];
    const laid = layWay(state, points)!;
    state.walk.last = {
      day: 2,
      points,
      way: laid.way,
      got: 14,
      walkers: [0],
      noticed: 0,
      why: 'home',
    };
    expect(usualWay(state)!.way).toEqual(laid.way);
    // Somebody has built on the end of it.
    state.map.occupant[points[1]!] = 9999;
    state.networkVersion++;
    expect(usualWay(state)!.way).not.toEqual(laid.way);
  });

  it('is somewhere to walk in a town with a street and not one seat, and nothing in a field', () => {
    const { state } = evening();
    expect(usualWay(state)!.way.length).toBeGreaterThan(10);
    state.map.road.fill(0);
    state.networkVersion++;
    expect(usualWay(state)).toBeNull();
    expect(go(state, { t: 'walk.usual' })).toBe('NO_WAY');
  });
});
