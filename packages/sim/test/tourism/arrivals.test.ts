// Guests coming and going (docs/build/i4-wave-notes.md, Ruling 38): only to a Town with an inn and
// rooms free; more in summer, with an Old Town and with a printing press; none while the pass is
// closed or a raid's signs are out; each stays its nights and leaves at nine.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { deserialize, serialize } from '../../src/state/serialize';
import { arrivalsToday, arrive, leave, leavesOn, roadShut } from '../../src/systems/tourism/arrivals';
import { guestsAt, roomsStanding } from '../../src/systems/tourism/inns';
import { tourism } from '../../src/systems/tourism';
import { tourismView } from '../../src/view/tourism';
import { at, build, lodge, town } from './kit';

const T = content.tourism;

/** Guests who would come over the six days of a season (0 spring to 3 winter). */
function overSeason(s: WorldState, season: number): number {
  let n = 0;
  for (let d = 0; d < DAYS_PER_SEASON; d++) {
    s.tick = at(season * DAYS_PER_SEASON + d, 16);
    n += arrivalsToday(s);
  }
  return n;
}

function hour(s: WorldState, ctx: Parameters<typeof tourism.tick>[1], day: number, h: number): void {
  s.tick = at(day, h);
  s.lastTurn = s.tick;
  tourism.tick(s, ctx);
}

describe('guests arrive', () => {
  it('only at Town rank, in a standard valley, with an inn standing', () => {
    const { s } = town();
    s.tick = at(7, 16);
    expect(arrivalsToday(s)).toBeGreaterThan(0);
    s.charter.rank = 'village';
    expect(arrivalsToday(s)).toBe(0);
    s.charter.rank = 'town';
    s.settings.mode = 'sandbox';
    expect(arrivalsToday(s)).toBe(0);
    // A Town with no inn: the day's guests have nowhere to stay, and none come.
    const bare = town({ inn: false });
    bare.s.tick = at(7, 16);
    expect(arrivalsToday(bare.s)).toBeGreaterThan(0);
    expect(arrive(bare.s)).toBe(0);
    expect(bare.s.tourism.guests).toEqual([]);
  });

  it('by renown, most in summer and fewest in winter', () => {
    const { s } = town();
    const [spring, summer, autumn, winter] = [0, 1, 2, 3].map((q) => overSeason(s, q));
    expect(summer).toBeGreaterThan(spring!);
    expect(summer).toBeGreaterThan(autumn!);
    expect(winter).toBeLessThan(autumn!);
    expect(winter).toBeGreaterThan(0);
    // Six summer days at renown 3: three a day and half again, the half coming on about half the days.
    const base = T.arrivalsByRenown[3]! * T.seasonPermille[1];
    expect(summer).toBeGreaterThanOrEqual(Math.floor(base / 1000) * DAYS_PER_SEASON);
    expect(summer).toBeLessThanOrEqual(Math.ceil(base / 1000) * DAYS_PER_SEASON);
    s.renown.level = 5;
    expect(overSeason(s, 1)).toBeGreaterThan(summer!);
    s.renown.level = 0;
    expect(overSeason(s, 1)).toBe(0);
  });

  it('more with an Old Town, and with a printing press', () => {
    const { s } = town();
    const plain = overSeason(s, 0);
    s.hearth.sites.push({ pattern: 'old-town', anchor: 0, members: [], tiles: [], seats: [0], tick: 0 });
    const old = overSeason(s, 0);
    expect(old).toBeGreaterThan(plain);
    s.hearth.sites.pop();
    build(s, 'printing-press', 70, 58);
    const press = overSeason(s, 0);
    expect(press).toBeGreaterThan(plain);
    expect(old - plain).toBeGreaterThan(press - plain);
  });

  it('none while the pass is closed, a raid’s signs are out or a raid is on', () => {
    const { s } = town();
    s.tick = at(7, 16);
    s.settings.threat = 'standard';
    expect(roadShut(s)).toBe(false);
    s.weather.events.push({
      id: 900_000,
      event: 'pass-closed',
      start: s.tick - 10,
      end: s.tick + 10,
      forecastTick: 0,
    });
    expect(roadShut(s)).toBe(true);
    expect(arrivalsToday(s)).toBe(0);
    s.weather.events.pop();
    s.threats.scheduled = {
      season: 1,
      year: 0,
      day: 3,
      side: 'north',
      band: 'small',
      strength: 3,
      telegraphTick: s.tick - 1,
      signs: ['tracks'],
    } as unknown as WorldState['threats']['scheduled'];
    expect(arrivalsToday(s)).toBe(0);
    // A Peaceful valley sees no signs, so its guests keep coming.
    s.settings.threat = 'peaceful';
    expect(arrivalsToday(s)).toBeGreaterThan(0);
  });

  it('take the rooms free and no more, shared between two inns', () => {
    const { s, inn } = town();
    s.renown.level = 5;
    const second = build(s, 'inn', 52, 52);
    expect(roomsStanding(s)).toBe(16);
    for (let d = 6; d < 12; d++) {
      s.tick = at(d, 16);
      arrive(s);
      expect(guestsAt(s, inn.id)).toBeLessThanOrEqual(8);
      expect(guestsAt(s, second.id)).toBeLessThanOrEqual(8);
    }
    // Nobody left in the meantime (this test never runs the morning): both inns are full.
    expect(s.tourism.guests).toHaveLength(16);
    expect(s.tourism.season.guests).toBe(16);
    expect(s.tourism.guests.map((g) => g.id)).toEqual(
      [...s.tourism.guests.map((g) => g.id)].sort((a, b) => a - b),
    );
    const view = tourismView(s);
    expect(view).toMatchObject({
      guests: 16,
      rooms: 16,
      byInn: [
        [inn.id, 8],
        [second.id, 8],
      ],
    });
    // The same day twice brings the same guests: a hash of the seed, the day and the inn.
    const a = town();
    const b = town();
    for (const w of [a, b]) {
      w.s.tick = at(8, 16);
      arrive(w.s);
    }
    expect(a.s.tourism).toEqual(b.s.tourism);
    expect(a.s.tourism.guests.length).toBeGreaterThan(0);
  });

  it('stay one to three nights and leave at nine on their morning', () => {
    const { s, ctx, inn } = town();
    // Many days of arrivals show every length of stay.
    const nights = new Set<number>();
    for (let d = 6; d < 30; d++) {
      s.tick = at(d, 16);
      s.tourism.guests = [];
      arrive(s);
      for (const g of s.tourism.guests) nights.add(g.nights);
    }
    expect([...nights].sort()).toEqual([1, 2, 3]);
    s.tourism.guests = [];
    const [one] = lodge(s, inn, 1, 10, 1);
    const [three] = lodge(s, inn, 1, 10, 3);
    expect(leavesOn(one!)).toBe(11);
    // Eight in the morning: still abed. Nine: gone by the gate.
    hour(s, ctx, 11, 8);
    expect(s.tourism.guests).toHaveLength(2);
    hour(s, ctx, 11, 9);
    expect(s.tourism.guests.map((g) => g.id)).toEqual([three!.id]);
    expect(ctx.events.some((e) => e.e === 'tourism.updated')).toBe(true);
    hour(s, ctx, 12, 9);
    expect(s.tourism.guests).toHaveLength(1);
    hour(s, ctx, 13, 9);
    expect(s.tourism.guests).toEqual([]);
    // Nothing more to do: the morning pass leaves an empty inn alone.
    s.tick = at(14, 9);
    expect(leave(s)).toBe(0);
  });

  it('go at once when their inn is pulled down', () => {
    const { s, ctx, inn } = town();
    lodge(s, inn, 3, 10);
    s.buildings = s.buildings.filter((b) => b.id !== inn.id);
    hour(s, ctx, 10, 13);
    expect(s.tourism.guests).toEqual([]);
  });

  it('the system arrives them at four, and a save keeps them', () => {
    const { s, ctx } = town();
    hour(s, ctx, 7, 15);
    expect(s.tourism.guests).toEqual([]);
    hour(s, ctx, 7, 16);
    expect(s.tourism.guests.length).toBeGreaterThan(0);
    expect(s.tourism.guests.every((g) => g.arrived === 7 && g.stops.length === 0)).toBe(true);
    const copy = deserialize(serialize(s));
    expect(copy.tourism).toEqual(s.tourism);
    // A new season starts its own count.
    s.tourism.season.pennies = 300;
    hour(s, ctx, 12, 0);
    expect(s.tourism.season).toEqual({ guests: 0, pennies: 0 });
  });
});
