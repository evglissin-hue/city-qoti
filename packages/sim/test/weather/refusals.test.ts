// P12D: the button refuses, each with its reason: nothing would be spared, one was called this season,
// one is under way, the eve is over, no such trouble. And a solo valley calls one from either lens; a
// version 12 valley loads and can call one.
import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { dayTick } from '../../src/systems/weather';
import { turnOutBlocked, turnOutView } from '../../src/systems/projects/turnout';
import { rejection, run } from '../helpers';
import v12 from '../golden/v12-hazel-day14.json';
import { clearFloodplain, fairMood, floodTown, runTo, setFloodplain } from '../projects/forecasts';

const CALL = { t: 'turnOut.call', kind: 'flood' } as const;

describe('the turn-out button refuses, with its reason', () => {
  it('when nothing would be spared: no building on the floodplain', () => {
    const { state } = floodTown();
    clearFloodplain(state);
    expect(turnOutView(state).offers[0]!.blocked).toBe('NOTHING_TO_SPARE');
    expect(rejection(run(state, CALL))).toBe('NOTHING_TO_SPARE');
  });

  it('when nothing would be spared: nobody in a mood to come', () => {
    const { state } = floodTown();
    for (const r of state.residents) r.mood = 20;
    expect(rejection(run(state, CALL))).toBe('NOTHING_TO_SPARE');
  });

  it('when no such trouble is forecast', () => {
    const { state } = floodTown();
    expect(rejection(run(state, { t: 'turnOut.call', kind: 'frost' }))).toBe('NOT_FOUND');
    expect(rejection(run(state, { t: 'turnOut.call', kind: 'raid' }))).toBe('NOT_FOUND');
    expect(rejection(run(state, { t: 'turnOut.call', kind: 'drought' as never }))).toBe('INVALID');
  });

  it('after 16:00 on the eve', { tags: ['long'] }, () => {
    const { state, eve } = floodTown();
    // At two there is still time for one building (8 hands, 2 hours); at half past three, not one.
    runTo(state, eve, 14);
    fairMood(state);
    expect(turnOutBlocked(state, 'flood')).toBeNull();
    runTo(state, eve, 15, 30);
    fairMood(state);
    expect(turnOutBlocked(state, 'flood')).toBe('NOTHING_TO_SPARE');
    runTo(state, eve, 16);
    expect(turnOutView(state).offers[0]!.blocked).toBe('TOO_LATE');
    expect(rejection(run(state, CALL))).toBe('TOO_LATE');
  });

  it('when one was called this season, after the last is done', { tags: ['long'] }, () => {
    const { state, troubleDay } = floodTown();
    expect(rejection(run(state, CALL))).toBeUndefined();
    runTo(state, troubleDay + 1, 7);
    expect(state.projects.turnOut.active).toBeNull();
    // Another flood forecast in the same season.
    const today = dayIndex(state.tick);
    expect(Math.floor((today + 1) / 6)).toBe(Math.floor(troubleDay / 6));
    state.weather.events.push({
      id: state.nextId++,
      event: 'flood',
      start: dayTick(today + 1),
      end: dayTick(today + 2),
      forecastTick: state.tick,
    });
    fairMood(state);
    expect(turnOutView(state).offers.find((o) => o.kind === 'flood')!.blocked).toBe('SEASON_SPENT');
    expect(rejection(run(state, CALL))).toBe('SEASON_SPENT');
  });

  it('when one is under way', () => {
    const { state } = floodTown();
    expect(rejection(run(state, CALL, 0))).toBeUndefined();
    expect(rejection(run(state, CALL, 1))).toBe('ALREADY_SET');
  });

  it('a trouble called off clears the turn-out quietly, its call spent', { tags: ['long'] }, () => {
    const { state } = floodTown();
    run(state, CALL);
    state.weather.events = state.weather.events.filter((v) => v.event !== 'flood');
    runTo(state, dayIndex(state.tick), 23);
    expect(state.projects.turnOut.active).toBeNull();
    expect(state.projects.turnOut.lastSeason).toBe(Math.floor(dayIndex(state.tick) / 6));
  });
});

describe('a solo valley', () => {
  it('calls a turn-out from either lens', () => {
    for (const lens of ['hearth', 'ledger'] as const) {
      const { state } = floodTown();
      state.seats = state.seats.filter((s) => s.seat === 0);
      state.seats[0]!.lens = lens;
      expect(rejection(run(state, CALL, 0))).toBeUndefined();
      expect(state.projects.turnOut.active!.calledBy).toBe(0);
    }
  });
});

describe('a version 12 valley', () => {
  it('loads and can call a turn-out', { tags: ['long'] }, () => {
    const state = deserialize(base64ToBytes(v12.save));
    expect(state.projects.turnOut).toEqual({ active: null, lastSeason: -1 });
    expect(state.settings.mode).toBe('standard');
    // Its storehouse on the floodplain, and a flood forecast for the day after tomorrow.
    clearFloodplain(state);
    const b = state.buildings.find((x) => x.stage === 'built' && x.rt)!;
    setFloodplain(state, b);
    const today = dayIndex(state.tick);
    state.weather.events.push({
      id: state.nextId++,
      event: 'flood',
      start: dayTick(today + 2),
      end: dayTick(today + 3),
      forecastTick: state.tick,
    });
    fairMood(state);
    expect(turnOutBlocked(state, 'flood')).toBeNull();
    expect(rejection(run(state, CALL))).toBeUndefined();
    expect(state.projects.turnOut.active!.kind).toBe('flood');
    runTo(state, today + 1, 16);
    expect(state.projects.turnOut.active!.buildings).toEqual([b.id]);
  });
});
