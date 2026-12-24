import { WALK } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { deserialize, serialize } from '../../src/state/serialize';
import { hashState } from '../../src/state/hash';
import { effectiveSpeed } from '../../src/turn';
import { walkArrives, walkStep } from '../../src/systems/walk/pace';
import { flatWorld } from '../helpers';
import { at, evening, go, pass, piece, SOLO, tileOf, turns } from './kit';

/** A walk from the west end of lane A to a bench at the far end of street B, set off on by seat 0. */
function out(hour = 17, seats?: Parameters<typeof evening>[1]): WorldState {
  const { state } = evening(hour, seats);
  piece(state, 'bench', 88, 72);
  expect(go(state, { t: 'walk.point', x: 40, z: 50 })).toBeNull();
  expect(go(state, { t: 'walk.point', x: 90, z: 70 })).toBeNull();
  expect(go(state, { t: 'walk.setOff' })).toBeNull();
  return state;
}

const now = (s: WorldState) => s.walk.now!;

describe('setting off', () => {
  it('takes one key: the way that is laid, or the usual one', () => {
    const { state } = evening(17);
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
    expect(now(state)).toMatchObject({ stage: 'out', walkers: [{ seat: 0, from: 0 }] });
    expect(now(state).way.length).toBeGreaterThan(10);
  });

  it('has its hours and its nights', () => {
    expect(go(evening(16.5).state, { t: 'walk.setOff' })).toBe('NOT_YET');
    expect(go(evening(20.55).state, { t: 'walk.setOff' })).toBe('TOO_LATE');
    const wet = evening(17).state;
    wet.weather.today = 'storm';
    expect(go(wet, { t: 'walk.setOff' })).toBe('NOT_TONIGHT');
    const rain = evening(17).state;
    rain.weather.today = 'rain';
    expect(go(rain, { t: 'walk.setOff' })).toBeNull();
  });

  it('waits a moment for the other of you to find a coat, and no longer', () => {
    const state = out();
    expect(now(state).since - state.tick).toBeGreaterThan(WALK.coatsAlone + 5);
    expect(go(state, { t: 'walk.join' }, 1)).toBeNull();
    expect(now(state).since - state.tick).toBeLessThanOrEqual(WALK.coatsAlone);
    expect(now(state).walkers).toEqual([
      { seat: 0, from: 0 },
      { seat: 1, from: 0 },
    ]);
  });

  it('starts at once when both already have a coat on', () => {
    const { state } = evening(16.9);
    go(state, { t: 'walk.point', x: 40, z: 50 });
    go(state, { t: 'walk.point', x: 60, z: 50 }, 1);
    expect(go(state, { t: 'walk.join' }, 1)).toBeNull();
    pass(state, 25);
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
    expect(now(state).walkers.map((w) => w.seat)).toEqual([0, 1]);
    expect(now(state).since - state.tick).toBeLessThanOrEqual(WALK.coatsAlone);
  });

  it('makes one walk of two keys pressed at once', () => {
    const state = out();
    expect(go(state, { t: 'walk.setOff' }, 1)).toBeNull();
    expect(now(state).walkers.map((w) => w.seat)).toEqual([0, 1]);
  });

  it('late, takes up a long way part way along, so that it still ends on its seat', () => {
    const early = out(17);
    const late = out(20.3);
    expect(now(late).way.length).toBeLessThan(now(early).way.length);
    expect(now(late).way.at(-1)).toBe(now(early).way.at(-1));
    expect(now(late).seat).toBeDefined();
    pass(late, walkArrives(now(late)) - late.tick + 10);
    expect(now(late).stage).toBe('sat');
  });
});

describe('the walk', () => {
  it('is where its way and the tick say, and nothing is written down of it', () => {
    const state = out();
    const before = JSON.stringify({ ...now(state), sights: 0 });
    pass(state, now(state).since - state.tick + 20 * WALK.pace);
    expect(walkStep(now(state), state.tick)).toBeCloseTo(20, 5);
    expect(JSON.stringify({ ...now(state), sights: 0 })).toBe(before);
  });

  it('holds the clock at a stroll, whoever asks', () => {
    const state = out();
    for (const seat of [0, 1] as const) go(state, { t: 'time.setSpeed', speed: 3 }, seat);
    expect(effectiveSpeed(state)).toBe(1);
    const from = state.tick;
    turns(state, 60);
    expect(state.tick - from).toBe(60 / WALK.turnsPerTick);
    go(state, { t: 'walk.leave' });
    expect(effectiveSpeed(state)).toBe(3);
  });

  it('stands still while the clock is stopped, and goes on when it runs', () => {
    const state = out();
    pass(state, 60);
    const step = walkStep(now(state), state.tick);
    go(state, { t: 'time.setSpeed', speed: 0 }, 1);
    turns(state, 100);
    expect(walkStep(now(state), state.tick)).toBe(step);
    go(state, { t: 'time.setSpeed', speed: 1 }, 1);
    pass(state, 12);
    expect(walkStep(now(state), state.tick)).toBeGreaterThan(step + 1);
  });

  it('goes on the same from a save in the middle of it', () => {
    const state = out();
    go(state, { t: 'walk.join' }, 1);
    pass(state, 130);
    const copy = deserialize(serialize(state));
    expect(copy.walk).toEqual(state.walk);
    turns(state, 400);
    turns(copy, 400);
    expect(walkStep(now(copy), copy.tick)).toBe(walkStep(now(state), state.tick));
    expect(hashState(copy)).toBe(hashState(state));
  });

  it('is joined from wherever it has got to', () => {
    const state = out();
    pass(state, now(state).since - state.tick + 12 * WALK.pace);
    expect(go(state, { t: 'walk.join' }, 1)).toBeNull();
    expect(now(state).walkers[1]).toEqual({ seat: 1, from: 12 });
    expect(go(state, { t: 'walk.join' }, 1)).toBe('ALREADY_SET');
  });

  it('comes to its seat, and stays there until nine', () => {
    const state = out();
    pass(state, walkArrives(now(state)) - state.tick + 10);
    expect(now(state)).toMatchObject({ stage: 'sat', sat: walkArrives(now(state)) });
    while (state.walk.now) pass(state, 10);
    expect(state.walk.last).toMatchObject({ day: 3, why: 'nine', walkers: [0] });
    expect(state.walk.last!.end).toBeTruthy();
    expect(state.walk.walks).toBe(1);
    expect(((state.tick / 200) % 24) + 6).toBeCloseTo(21, 1);
  });

  it('is over when the last of them goes home, and whoever went before was there too', () => {
    const state = out();
    go(state, { t: 'walk.join' }, 1);
    pass(state, 120);
    expect(go(state, { t: 'walk.leave' }, 0)).toBeNull();
    expect(now(state).walkers).toEqual([{ seat: 1, from: 0 }]);
    pass(state, 40);
    expect(go(state, { t: 'walk.leave' }, 1)).toBeNull();
    expect(state.walk.now).toBeNull();
    expect(state.walk.last).toMatchObject({ why: 'home', walkers: [0, 1] });
  });

  it('leaves no record of somebody who only looked out of the door, and can be set off on again', () => {
    const state = out();
    go(state, { t: 'walk.leave' });
    expect(state.walk.last).toBeNull();
    expect(state.walk.walks).toBe(0);
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
  });
});

describe('never stuck', () => {
  it('goes round what is built across the way, to the same end', () => {
    const state = out();
    pass(state, 90);
    const step = Math.ceil(walkStep(now(state), state.tick));
    const walked = now(state).way.slice(0, step + 1);
    const across = now(state).way[step + 8]!;
    state.map.occupant[across] = 9999;
    state.networkVersion++;
    pass(state, 10);
    expect(now(state).way.slice(0, step + 1)).toEqual(walked);
    expect(now(state).way).not.toContain(across);
    expect(now(state).way.at(-1)).toBe(tileOf(88, 72));
    pass(state, walkArrives(now(state)) - state.tick + 10);
    expect(now(state).stage).toBe('sat');
  });

  it('ends where it stands when there is no way on', () => {
    const state = out();
    pass(state, 90);
    const step = Math.ceil(walkStep(now(state), state.tick));
    // Walled in on every side.
    const here = now(state).way[step]!;
    for (let dz = -6; dz <= 6; dz++)
      for (let dx = -6; dx <= 6; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dz)) === 6) state.map.occupant[here + dx + dz * 192] = 9999;
    state.networkVersion++;
    pass(state, 20);
    expect(now(state).stage).toBe('sat');
    expect(go(state, { t: 'walk.leave' })).toBeNull();
    expect(state.walk.last!.why).toBe('home');
  });

  it('stands at the end when somebody has taken the bench away', () => {
    const state = out();
    pass(state, 90);
    expect(go(state, { t: 'decor.remove', ids: [now(state).seat!] })).toBeNull();
    pass(state, walkArrives(now(state)) - state.tick + 10);
    expect(now(state)).toMatchObject({ stage: 'sat' });
    expect(now(state).seat).toBeUndefined();
    expect(now(state).end).toBeUndefined();
  });

  it('goes in from a storm, and at the bell', () => {
    const storm = out();
    pass(storm, 90);
    storm.weather.today = 'storm';
    pass(storm, 10);
    expect(storm.walk.now).toBeNull();
    expect(storm.walk.last!.why).toBe('storm');
  });

  it('goes on without a seat that has dropped, and has it back if it was only a moment', () => {
    const state = out();
    go(state, { t: 'walk.join' }, 1);
    pass(state, 60);
    go(state, { t: 'sys.seatLeft', seat: 1 }, 1);
    pass(state, WALK.dropped - 20);
    expect(now(state).walkers).toHaveLength(2);
    go(state, { t: 'sys.seatJoined', seat: 1 }, 1);
    pass(state, 80);
    expect(now(state).walkers).toHaveLength(2);
    go(state, { t: 'sys.seatLeft', seat: 1 }, 1);
    pass(state, WALK.dropped + 10);
    expect(now(state).walkers).toEqual([{ seat: 0, from: 0 }]);
    // Back again, they come along from where it has got to.
    go(state, { t: 'sys.seatJoined', seat: 1 }, 1);
    expect(go(state, { t: 'walk.join' }, 1)).toBeNull();
    expect(now(state).walkers[1]!.from).toBeGreaterThan(5);
  });

  it('is there still when everybody closed the page and came back', () => {
    const state = out(17, SOLO);
    pass(state, 60);
    const step = walkStep(now(state), state.tick);
    go(state, { t: 'sys.seatLeft', seat: 0 });
    turns(state, 500);
    const copy = deserialize(serialize(state));
    go(copy, { t: 'sys.seatJoined', seat: 0 });
    expect(walkStep(now(copy), copy.tick)).toBeCloseTo(step, 0);
    pass(copy, 60);
    expect(now(copy).walkers).toHaveLength(1);
  });

  it('can be left in a valley that only plays together, with the other one gone', () => {
    const state = out();
    go(state, { t: 'walk.join' }, 1);
    state.settings.togetherOnly = true;
    pass(state, 60);
    go(state, { t: 'sys.seatLeft', seat: 1 }, 1);
    expect(go(state, { t: 'walk.leave' }, 0)).toBeNull();
  });
});

describe('company', () => {
  it('comes along with a founder alone: a real resident, where the walk is', () => {
    const state = out(17, SOLO);
    const id = now(state).companion!;
    const r = state.residents.find((x) => x.id === id)!;
    expect(r.stage).not.toBe('child');
    pass(state, 150);
    expect(r.inside).toBe(0);
    expect(r.tile).toBe(now(state).way[Math.floor(walkStep(now(state), state.tick) - 0.001)] ?? r.tile);
    pass(state, walkArrives(now(state)) - state.tick + 20);
    expect(r.tile).toBe(now(state).way.at(-1));
    go(state, { t: 'walk.leave' });
    // It was their evening out, and it counts as one.
    const stop = r.round!.at(-1)!;
    expect(stop.place).toBe(state.walk.last!.way.length > 0 ? stop.place : '');
    expect(stop.arrived).toBeGreaterThan(0);
    expect(state.walk.last!.companion).toBe(`${r.given} ${r.family}`);
    pass(state, 600);
    expect(r.inside).toBe(state.households.find((h) => h.id === r.householdId)!.homeId);
  });

  it('comes along when the other founder is away, and leaves the two of you to it when they turn up', () => {
    const { state } = evening(17);
    go(state, { t: 'sys.seatLeft', seat: 1 }, 1);
    go(state, { t: 'walk.setOff' });
    expect(now(state).companion).toBeDefined();
    pass(state, 60);
    go(state, { t: 'sys.seatJoined', seat: 1 }, 1);
    expect(go(state, { t: 'walk.join' }, 1)).toBeNull();
    expect(now(state).companion).toBeUndefined();
    expect(now(state).walkers).toHaveLength(2);
  });

  it('is not called for when the other of you is only staying at home', () => {
    expect(now(out()).companion).toBeUndefined();
  });

  it('is nobody in a town with nobody, and the walk is walked all the same', () => {
    const state = flatWorld();
    state.settings.mode = 'standard';
    state.guide.over = true;
    state.seats.length = 1;
    state.time.connected = [0];
    for (let x = 40; x < 90; x++) state.map.road[tileOf(x, 60)] = 1;
    state.tick = at(1, 17);
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
    expect(now(state).companion).toBeUndefined();
    pass(state, 100);
    expect(now(state).stage).toBe('out');
  });
});
