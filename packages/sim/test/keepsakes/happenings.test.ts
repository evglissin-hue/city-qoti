// What the town does that a place remembers, each told by the system that knows it: a memory is written
// where it happened, about the people it happened to, and ordinary things leave nothing.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { FestivalOutcome, Gathering, Resident, WorldState } from '../../src/contracts';
import { Flags } from '../../src/map/layers';
import { grantFestival } from '../../src/systems/festivals/rewards';
import { gatheringDef } from '../../src/systems/gatherings/api';
import { endGathering } from '../../src/systems/gatherings';
import { grantWish } from '../../src/systems/hearth/wishes';
import { rememberFlood, rememberWatch } from '../../src/systems/keepsakes/happenings';
import { sight } from '../../src/systems/nature/wildlife';
import { capture, endRaid } from '../../src/systems/raids/run';
import { createTickCtx } from '../../src/turn';
import { residentName } from '../../src/view/hamlet';
import { raidAtDusk } from '../fixtures/threat';
import {
  at,
  bench,
  benchPlace,
  DAY,
  everywhere,
  hourPass,
  kinds,
  rememberingVillage,
  rowOf,
  sit,
} from './kit';

const tileAt = (x: number, z: number) => z * MAP_SIZE + x;

function village() {
  const s = rememberingVillage();
  const id = benchPlace(bench(s, 50, 58));
  const [a, b, c] = s.residents.filter(
    (r, i, all) => r.stage === 'adult' && all.findIndex((x) => x.householdId === r.householdId) === i,
  );
  for (const r of s.residents) r.history = [];
  return { s, id, a: a!, b: b!, c: c! };
}

const textOf = (s: WorldState, id: string, k = 0) => rowOf(s, id).memories![k]!.text;

/** Half past the hour, with these people in their seats. */
function evening(s: WorldState, day: number, hour: number, id: string, who: readonly Resident[]): void {
  s.tick = at(day, hour);
  sit(
    s,
    id,
    who.map((r) => r.id),
  );
  hourPass(s);
}

function pair(a: Resident, b: Resident, day: number): void {
  a.partner = b.id;
  b.partner = a.id;
  a.history.push({ day, kind: 'couple', ref: b.id });
  b.history.push({ day, kind: 'couple', ref: a.id });
}

describe('two people', () => {
  it('have their first evening as a pair where they first sit down together, and a proposal later on', () => {
    const { s, id, a, b, c } = village();
    pair(a, b, DAY);
    evening(s, DAY, 18, id, [a, c]);
    expect(kinds(s, id)).toEqual([]);
    evening(s, DAY, 19, id, [a, b, c]);
    expect(kinds(s, id)).toEqual(['first-evening']);
    expect(textOf(s, id)).toContain(residentName(a));
    expect(textOf(s, id)).toContain(residentName(b));
    for (let day = DAY + 1; day < DAY + 8; day++) evening(s, day, 18, id, [a, b]);
    expect(kinds(s, id)).toEqual(['first-evening', 'proposal']);
    expect(rowOf(s, id).memories![1]!.who).toEqual([a.id, b.id].sort((x, y) => x - y));
    expect(s.chronicle.some((e) => e.kind === 'remembered')).toBe(true);
  });

  it('are left alone when they are married, or have been a pair since before anybody wrote it down', () => {
    const { s, id, a, b } = village();
    pair(a, b, DAY - 20);
    a.marriedDay = b.marriedDay = DAY - 10;
    evening(s, DAY, 18, id, [a, b]);
    expect(kinds(s, id)).toEqual([]);
    delete a.marriedDay;
    delete b.marriedDay;
    evening(s, DAY, 19, id, [a, b]);
    expect(kinds(s, id)).not.toContain('first-evening');
  });

  it('have their wedding’s tables where they had met, else where the two of them were that evening', () => {
    for (const met of [true, false]) {
      const { s, id, a, b } = village();
      const other = benchPlace(bench(s, 58, 58));
      pair(a, b, DAY - 4);
      if (met) evening(s, DAY - 3, 18, other, [a, b]);
      a.marriedDay = b.marriedDay = DAY;
      a.history.push({ day: DAY, kind: 'married', ref: b.id });
      b.history.push({ day: DAY, kind: 'married', ref: a.id });
      evening(s, DAY, 20, id, [a, b]);
      s.tick = at(DAY, 22);
      hourPass(s);
      expect(kinds(s, met ? other : id)).toContain('wedding');
      expect(kinds(s, met ? id : other)).toEqual([]);
    }
  });

  it('are friends worth telling of when one of them had none, and had been here a while', () => {
    const { s, id, a, b } = village();
    const home = s.households.find((h) => h.id === a.householdId)!;
    const meet = () => {
      for (const [r, o] of [
        [a, b],
        [b, a],
      ] as const) {
        r.friends = [{ id: o.id, level: 1, points: 10, lastMet: DAY }];
        r.history = [
          { day: home.arrivedDay, kind: 'arrived' },
          { day: DAY, kind: 'friend', ref: o.id },
        ];
      }
      b.friends.push({ id: s.residents[9]!.id, level: 2, points: 40, lastMet: DAY });
    };
    home.arrivedDay = DAY - 2;
    meet();
    evening(s, DAY, 18, id, [a, b]);
    expect(kinds(s, id)).toEqual([]);
    home.arrivedDay = DAY - 11;
    meet();
    evening(s, DAY, 19, id, [a, b]);
    expect(kinds(s, id)).toEqual(['first-friend']);
  });
});

describe('one of them', () => {
  it('is new in town, and out for the first time in the family', () => {
    const { s, id, a } = village();
    const home = s.households.find((h) => h.id === a.householdId)!;
    evening(s, DAY, 18, id, [a]);
    expect(kinds(s, id)).toEqual([]);
    home.arrivedDay = DAY - 1;
    // A pair who only just set up home together have lived here for years.
    for (const m of home.members) s.residents.find((r) => r.id === m)!.history = [{ day: 3, kind: 'job' }];
    evening(s, DAY, 18, id, [a]);
    expect(kinds(s, id)).toEqual([]);
    for (const m of home.members)
      s.residents.find((r) => r.id === m)!.history = [{ day: DAY - 1, kind: 'arrived' }];
    const member = s.residents.find((r) => r.id === home.members.find((m) => m !== a.id)) ?? a;
    member.evening = { score: 64, day: DAY - 1, good: 1, season: 6 };
    evening(s, DAY, 19, id, [a]);
    expect(kinds(s, id)).toEqual([]);
    member.evening = { score: content.places.stayInScore, day: DAY - 1, good: 0, season: 6 };
    evening(s, DAY, 20, id, [a]);
    expect(kinds(s, id)).toEqual(['newcomers']);
  });

  it('stopped work this morning, and sat here last night', () => {
    const { s, id, a } = village();
    const mill = s.buildings.find((b) => b.def === 'windmill')!;
    s.tick = at(DAY, 20);
    sit(s, id, [a.id]);
    a.history.push({ day: DAY + 1, kind: 'retired', ref: mill.id });
    s.tick = at(DAY + 1, 6);
    hourPass(s);
    expect(kinds(s, id)).toEqual(['last-day-of-work']);
    expect(rowOf(s, id).memories![0]!.day).toBe(DAY);
    expect(textOf(s, id)).toContain('the windmill');
  });

  it('wished for somewhere to sit, and this is it, unless it was there before', () => {
    for (const older of [false, true]) {
      const { s, id, a } = village();
      const home = s.buildings.find((b) => b.def === 'cottage' && b.x === 49)!;
      const t = content.wishById.get('somewhere-to-sit')!;
      rowOf(s, id).firstDay = older ? DAY - 9 : DAY;
      const w = {
        id: 9001,
        template: t.id,
        residentId: a.id,
        variant: 0,
        home: home.id,
        work: 0,
        market: 0,
        createdTick: at(DAY - 2, 12),
        expiresTick: at(DAY + 9, 12),
      };
      s.wishes.push(w);
      grantWish(s, createTickCtx(s), w, a, t);
      expect(kinds(s, id)).toEqual(older ? [] : ['wish']);
    }
  });

  it('saw the first of something, from the place nearest to where they stood', () => {
    const { s, id, a } = village();
    for (const r of s.residents) r.inside = 1;
    const def = content.wildlife[0]!;
    const chunk = Math.floor(58 / 16) * (MAP_SIZE / 16) + Math.floor(50 / 16);
    sight(s, createTickCtx(s), def, chunk);
    expect(everywhere(s).kept).toEqual([]);
    s.nature.guide = [];
    a.inside = 0;
    a.tile = tileAt(52, 60);
    sight(s, createTickCtx(s), def, chunk);
    expect(kinds(s, id)).toEqual(['first-sighting']);
    expect(textOf(s, id)).toContain(residentName(a));
  });
});

describe('the town', () => {
  const outcome = (stars: number): FestivalOutcome => ({
    attendance: 40,
    joy: { site: 0, variety: 0, menu: 0, music: 0, twist: 0 },
    stars,
    invited: 50,
    score: 0,
  });

  it('has a festival that was one of the good ones', () => {
    for (const stars of [3, 4]) {
      const { s, id } = village();
      const plan = {
        season: 2,
        year: 1,
        festival: 'harvest-supper',
        site: { rect: [47, 55, 53, 61] },
        twist: null,
        menu: [],
        reserved: [],
      } as unknown as NonNullable<WorldState['festival']['plan']>;
      grantFestival(s, createTickCtx(s), plan, [47, 55, 53, 61], outcome(stars), []);
      expect(kinds(s, id)).toEqual(stars >= 4 ? ['festival'] : []);
    }
  });

  it('has a picnic that people came to', () => {
    for (const came of [3, 8]) {
      const { s, id } = village();
      const guests = s.residents.slice(0, 10).map((r) => r.id);
      const g: Gathering = {
        id: 9002,
        kind: 'picnic',
        x: 52,
        z: 60,
        day: DAY,
        by: 0,
        tick: s.tick,
        stage: 'on',
        food: [],
        guests,
        came: guests.slice(0, came),
      };
      endGathering(s, createTickCtx(s), g, gatheringDef('picnic')!);
      expect(kinds(s, id)).toEqual(came >= 6 ? ['picnic'] : []);
    }
  });

  it('has the river in it, and marks how high at the place most people go to', () => {
    const { s, id } = village();
    const busy = benchPlace(bench(s, 58, 58));
    const dry = benchPlace(bench(s, 66, 58));
    for (const [x, z] of [
      [50, 58],
      [58, 58],
    ])
      s.map.flags[tileAt(x!, z!)]! |= Flags.floodplain;
    rowOf(s, busy).visitors = [9];
    rowOf(s, dry).visitors = [40];
    rememberFlood(s, createTickCtx(s));
    expect(kinds(s, busy)).toEqual(['high-water']);
    expect([...kinds(s, id), ...kinds(s, dry)]).toEqual([]);
  });

  it('turns a raid at the fullest place that held, and remembers who the Watch caught and where', () => {
    const { state: s, watch } = raidAtDusk();
    hourPass(s);
    const full = benchPlace(bench(s, 50, 58));
    const quiet = benchPlace(bench(s, 58, 58));
    const folk = s.residents.filter((r) => !watch.includes(r.id)).map((r) => r.id);
    s.raid!.held = [
      { id: full, tiles: [], folk: folk.slice(0, 7) },
      { id: quiet, tiles: [], folk: folk.slice(7, 10) },
    ];
    for (const r of s.raid!.raiders) r.state = 'gone';
    endRaid(s, createTickCtx(s));
    expect(kinds(s, full)).toEqual(['raid-turned']);
    expect(textOf(s, full)).toMatch(/seven|said good evening/);
    expect(kinds(s, quiet)).toEqual([]);

    // A gang that got away with the bread turned nobody's head.
    const lost = raidAtDusk().state;
    hourPass(lost);
    const there = benchPlace(bench(lost, 50, 58));
    lost.raid!.held = [{ id: there, tiles: [], folk: folk.slice(0, 7) }];
    for (const r of lost.raid!.raiders) {
      r.state = 'gone';
      r.load = [[0, 2]];
    }
    endRaid(lost, createTickCtx(lost));
    expect(everywhere(lost).kept).toEqual([]);
  });

  it('remembers who of the Watch caught one, and where the last of an empty-handed gang turned round', () => {
    const { state: s, watch } = raidAtDusk();
    hourPass(s);
    const id = benchPlace(bench(s, 50, 58));
    const [caught, last, ...others] = s.raid!.raiders;
    caught!.tile = last!.tile = tileAt(51, 60);
    capture(s, createTickCtx(s), caught!);
    rememberWatch(s, createTickCtx(s), s.raid!, caught!, watch.slice(0, 2));
    expect(kinds(s, id)).toEqual(['captive-taken']);
    expect(rowOf(s, id).memories![0]!.who).toEqual(watch.slice(0, 2).sort((a, b) => a - b));
    last!.state = 'flee';
    rememberWatch(s, createTickCtx(s), s.raid!, last!, watch.slice(0, 1));
    expect(kinds(s, id)).toEqual(['captive-taken']);
    for (const r of others) r.state = 'flee';
    rememberWatch(s, createTickCtx(s), s.raid!, last!, watch.slice(0, 1));
    expect(kinds(s, id)).toEqual(['captive-taken', 'gang-stopped']);
  });
});
