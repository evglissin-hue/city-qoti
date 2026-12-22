// The guests' evening (docs/build/i4-wave-notes.md, Rulings 38 and 39): they plan after the residents
// on the room the residents' plans leave, are counted apart on each place's row, buy a Treat where one
// is served and pay for the room, all as money from outside; the residents' tally never sees them.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, MAP_SIZE } from '../../src/constants';
import type { Guest, Place, WorldState } from '../../src/contracts';
import { placeState, startPlaceEvening } from '../../src/state/evenings';
import { deserialize, serialize } from '../../src/state/serialize';
import { priceOf } from '../../src/systems/market/api';
import { doorTile } from '../../src/systems/movement/api';
import { placeIndex } from '../../src/systems/places';
import { placeById, placeDraw, placesNear } from '../../src/systems/places/api';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { refreshRows } from '../../src/systems/places/rows';
import { plannedCounts } from '../../src/systems/residents/round';
import { tourism } from '../../src/systems/tourism';
import { planGuests, roomLeft, stopHours } from '../../src/systems/tourism/plan';
import { payRooms, visitStops } from '../../src/systems/tourism/stops';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { at, build, goodIx, H, lodge, town, type Town } from './kit';

const T = content.tourism;
const VISITORS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'visitors');

/** Six in the evening of day 1, the places found and their rows made. */
function sixOClock(w: Town, hour = 18): void {
  w.s.tick = at(1, hour);
  w.s.lastTurn = w.s.tick;
  placeIndex(w.s);
  refreshRows(w.s, w.ctx);
  w.ctx.events.length = 0;
}

const room = (p: Place) => p.seats - p.childSeats + p.standing;
const benches = (s: WorldState) => placeIndex(s).places.filter((p) => p.source === 'seats');

/** `n` residents plan a stop at `place` for `hour` tonight (a resident may carry several: only the counts matter here). */
function residentsPlan(s: WorldState, place: Place, hour: number, n: number): void {
  const grown = s.residents.filter((r) => r.stage === 'adult');
  expect(grown.length).toBeGreaterThanOrEqual(n);
  for (const r of grown.slice(0, n)) {
    if (r.roundDay !== 1 || !r.round) r.round = [];
    r.roundDay = 1;
    r.roundEvening = 0;
    r.round.push({
      place: place.id,
      kind: 'sit',
      tile: place.tile,
      draw: 0,
      flags: 0,
      arrived: -1,
      at: hour * H,
    });
  }
  // A fresh count: the plans were written behind the planner's back.
  s.lastTurn += 1;
}

function stopsAt(guests: readonly Guest[], place: string, hour: number): number {
  let n = 0;
  for (const g of guests) for (const [id, h] of g.stops) if (id === place && h === hour) n++;
  return n;
}

describe('guests plan their evening', () => {
  it('one to three stops each, an hour apart, at different places with room', () => {
    const w = town();
    const guests = lodge(w.s, w.inn, 8, 1);
    sixOClock(w);
    planGuests(w.s);
    const [first, last] = stopHours();
    expect([first, last]).toEqual([18, 20]);
    expect(guests.some((g) => g.stops.length > 0)).toBe(true);
    const lengths = new Set<number>();
    for (const g of guests) {
      lengths.add(g.stops.length);
      expect(g.stops.length).toBeLessThanOrEqual(T.stopsMax);
      expect(new Set(g.stops.map(([id]) => id)).size).toBe(g.stops.length);
      let prev = first - 1;
      for (const [id, hour] of g.stops) {
        expect(hour).toBeGreaterThan(prev);
        expect(hour).toBeLessThanOrEqual(last);
        prev = hour;
        const place = placeById(w.s, id)!;
        expect(place, id).toBeDefined();
        // Nobody's porch, and never the festival.
        expect(place.household).toBeUndefined();
      }
    }
    expect(lengths.size).toBeGreaterThan(1);
    // No place holds more guests in an hour than it has room.
    for (const p of placeIndex(w.s).places)
      for (let h = first; h <= last; h++) expect(stopsAt(guests, p.id, h)).toBeLessThanOrEqual(room(p));
  });

  it('go down to their own common room for nothing, on a corner cafe too, but not out along a dull street', () => {
    /** Where eight guests go of an evening with nothing in reach worth the walk, by place. */
    const goTo = (pattern?: string): Set<string> => {
      const w = town({ spots: [], cider: 0 });
      w.s.map.charm.fill(0);
      lodge(w.s, w.inn, 8, 1);
      if (pattern) {
        const anchor = (w.inn.z + 5) * MAP_SIZE + w.inn.x;
        w.s.hearth.sites.push({ pattern, anchor, members: [w.inn.id], tiles: [], seats: [0], tick: 0 });
        bumpPlaceInputs(w.s);
      }
      sixOClock(w);
      const least = content.places.minScore + content.places.whim;
      for (const p of placeIndex(w.s).places)
        if (p.members.includes(w.inn.id)) expect(placeDraw(w.s, p), p.id).toBeLessThan(least);
      planGuests(w.s);
      return new Set(w.s.tourism.guests.flatMap((g) => g.stops.map(([id]) => id.split(':')[0]!)));
    };
    expect(goTo()).toEqual(new Set(['host']));
    expect(goTo('corner-cafe')).toEqual(new Set(['site']));
    expect(goTo('old-town')).toEqual(new Set(['host']));
  });

  it('takes only the room the residents’ plans leave, and moves no resident’s plan', () => {
    const w = town();
    const guests = lodge(w.s, w.inn, 8, 1);
    sixOClock(w);
    // Every bench is full of the town's own folk at six and at seven; one has two places left at eight.
    const all = benches(w.s);
    expect(all.length).toBeGreaterThanOrEqual(5);
    for (const p of all) {
      residentsPlan(w.s, p, 18, room(p));
      residentsPlan(w.s, p, 19, room(p));
    }
    const spare = all[0]!;
    for (const p of all) residentsPlan(w.s, p, 20, p === spare ? room(p) - 2 : room(p));
    const before = JSON.stringify(w.s.residents.map((r) => r.round ?? null));
    const counts = JSON.stringify([...plannedCounts(w.s)].map(([id, a]) => [id, [...a]]));
    planGuests(w.s);
    for (const p of all) {
      expect(stopsAt(guests, p.id, 18), `${p.id} at six`).toBe(0);
      expect(stopsAt(guests, p.id, 19), `${p.id} at seven`).toBe(0);
      expect(stopsAt(guests, p.id, 20), `${p.id} at eight`).toBeLessThanOrEqual(p === spare ? 2 : 0);
    }
    // The residents' plans and their counts are as they were: guests are counted apart.
    expect(JSON.stringify(w.s.residents.map((r) => r.round ?? null))).toBe(before);
    expect(JSON.stringify([...plannedCounts(w.s)].map(([id, a]) => [id, [...a]]))).toBe(counts);
    expect(w.s.evenings.tonight.grownups).toBe(0);
  });

  it('counts the room the residents left as plannedCounts does, shops and visits apart', () => {
    const w = town();
    lodge(w.s, w.inn, 2, 1);
    sixOClock(w);
    const all = benches(w.s);
    residentsPlan(w.s, all[0]!, 18, 3);
    residentsPlan(w.s, all[1]!, 19, 9);
    residentsPlan(w.s, all[2]!, 20, 1);
    // An afternoon stop, a shop and a visit at a bench's own tile: none of them is an evening at it.
    const r = w.s.residents.find((x) => x.stage === 'adult')!;
    const tile = all[3]!.tile;
    r.round!.push(
      { place: all[3]!.id, kind: 'sit', tile, draw: 0, flags: 0, arrived: -1, at: 15 * H },
      { place: 'shop:0', kind: 'shop', tile, draw: 0, flags: 0, arrived: -1, at: 18 * H },
      { place: 'home:1', kind: 'visit', tile, draw: 0, flags: 0, arrived: -1, at: 18 * H },
    );
    w.s.lastTurn += 1;
    const counts = plannedCounts(w.s);
    const [first, last] = stopHours();
    const expected = new Map<string, [number, number][]>();
    for (const p of placesNear(w.s, doorTile(w.inn), content.places.radius)) {
      if (p.household !== undefined) continue;
      const hours: [number, number][] = [];
      for (let h = first; h <= last; h++) {
        const left = room(p) - (counts.get(p.id)?.[h] ?? 0);
        if (left > 0) hours.push([h, left]);
      }
      if (hours.length > 0) expected.set(p.id, hours);
    }
    expect(expected.size).toBeGreaterThan(4);
    expect([...roomLeft(w.s)].sort()).toEqual([...expected].sort());
    // The crowded bench has no room at seven, and the bench with the afternoon stop all of its own.
    expect(
      roomLeft(w.s)
        .get(all[1]!.id)
        ?.some(([h]) => h === 19),
    ).toBe(false);
    expect(roomLeft(w.s).get(all[3]!.id)).toEqual([18, 19, 20].map((h) => [h, room(all[3]!)]));
  });

  it('two inns in reach of one place share its room', () => {
    const w = town();
    const second = build(w.s, 'inn', 52, 52);
    const a = lodge(w.s, w.inn, 8, 1);
    const b = lodge(w.s, second, 8, 1);
    sixOClock(w);
    planGuests(w.s);
    const [first, last] = stopHours();
    for (const p of placeIndex(w.s).places)
      for (let h = first; h <= last; h++)
        expect(stopsAt([...a, ...b], p.id, h), `${p.id} at ${h}`).toBeLessThanOrEqual(room(p));
    // Each guest's own inn is theirs alone to fall back on, but anyone may choose either on its merits.
    expect([...a, ...b].some((g) => g.stops.length > 0)).toBe(true);
  });

  it('plans the same from the same saved state, with no stream drawn', () => {
    const w = town();
    lodge(w.s, w.inn, 8, 1);
    sixOClock(w);
    const copy = deserialize(serialize(w.s));
    const rng = JSON.stringify(w.s.rng);
    planGuests(w.s);
    planGuests(copy);
    expect(copy.tourism).toEqual(w.s.tourism);
    expect(JSON.stringify(w.s.rng)).toBe(rng);
    // Planned again, the same again (the old stops are put behind first).
    const once = JSON.stringify(w.s.tourism.guests);
    planGuests(w.s);
    expect(JSON.stringify(w.s.tourism.guests)).toBe(once);
  });

  it('keeps to the inn in a storm and while a raid’s signs are out, and to roofs in the rain', () => {
    const storm = town();
    const a = lodge(storm.s, storm.inn, 4, 1);
    sixOClock(storm);
    storm.s.weather.today = 'storm';
    planGuests(storm.s);
    expect(a.every((g) => g.stops.length === 0)).toBe(true);

    const eve = town();
    const b = lodge(eve.s, eve.inn, 4, 1);
    sixOClock(eve);
    eve.s.settings.threat = 'standard';
    eve.s.threats.scheduled = {
      signs: ['tracks'],
      telegraphTick: 0,
    } as unknown as WorldState['threats']['scheduled'];
    planGuests(eve.s);
    expect(b.every((g) => g.stops.length === 0)).toBe(true);

    const rain = town();
    const c = lodge(rain.s, rain.inn, 6, 1);
    sixOClock(rain);
    rain.s.weather.today = 'rain';
    rain.s.lastTurn += 1;
    planGuests(rain.s);
    for (const g of c) for (const [id] of g.stops) expect(placeById(rain.s, id)!.sheltered, id).toBe(true);
    // A wet night is spent downstairs: every guest has their own inn's common room.
    expect(c.every((g) => g.stops.length > 0)).toBe(true);
  });
});

describe('guests at their stops', () => {
  /** Every guest plans the inn's own common room at six. */
  function atTheInn(n: number, cider: number) {
    const w = town({ cider });
    const guests = lodge(w.s, w.inn, n, 1);
    sixOClock(w);
    const id = `host:${w.inn.id}`;
    for (const g of guests) g.stops = [[id, 18]];
    w.s.tick = at(1, 19);
    w.s.lastTurn = w.s.tick;
    return { ...w, guests, id, row: () => placeState(w.s, id)! };
  }

  it('are counted on the place’s row apart from the town’s own folk, and buy a Treat as money from outside', () => {
    const w = atTheInn(5, 12);
    const { s } = w;
    const cider = goodIx('cider');
    const price = priceOf(s, cider);
    expect(price).toBeGreaterThan(0);
    const money = moneySnapshot(s);
    const treasury = s.economy.treasury;
    const tally = JSON.stringify(s.evenings.tonight);
    const visitors = [...w.row().visitors];
    const savings = s.households.map((h) => h.savings);
    expect(visitStops(s, 18)).toBe(true);
    // Five ciders from the inn's own jug.
    expect(w.inn.rt!.input[cider]).toBe(7);
    expect(s.economy.treasury - treasury).toBe(5 * price);
    expect(s.economy.today.money[VISITORS]).toBe(5 * price);
    expect(s.tourism.season.pennies).toBe(5 * price);
    expectMoneyInvariant(money, s);
    expect(s.economy.external - money.external).toBe(5 * price);
    expect(s.households.map((h) => h.savings)).toEqual(savings);
    // The place's row and the outlet's door count them; the residents' tally and visitors do not.
    expect(w.row().guests).toEqual([5]);
    expect(w.row().visitors).toEqual(visitors);
    expect(w.row().sold.at(-1)).toBe(5);
    expect(w.row().takings.at(-1)).toBe(5 * price);
    expect(w.inn.roundSales?.customers).toBe(5);
    expect(JSON.stringify(s.evenings.tonight)).toBe(tally);
    expect(s.economy.today.consumed[cider]).toBe(5);
    // The hour is done once: a stop planned for six is not visited again at eight.
    expect(visitStops(s, 19)).toBe(false);
    expect(w.row().guests).toEqual([5]);
  });

  it('buy nothing from an empty cellar, and what there is goes round once', () => {
    const dry = atTheInn(3, 0);
    const before = moneySnapshot(dry.s);
    expect(visitStops(dry.s, 18)).toBe(true);
    expect(dry.row().guests).toEqual([3]);
    expect(dry.s.tourism.season.pennies).toBe(0);
    expect(dry.s.economy.external).toBe(before.external);

    const short = atTheInn(5, 2);
    visitStops(short.s, 18);
    expect(short.inn.rt!.input[goodIx('cider')]).toBe(0);
    expect(short.row().sold.at(-1)).toBe(2);
    expect(short.row().guests).toEqual([5]);
  });

  it('buy one Treat an evening, at the first of their stops an outlet serves', () => {
    const w = town({ cider: 12 });
    const [g] = lodge(w.s, w.inn, 1, 1);
    sixOClock(w);
    const bench = benches(w.s)[0]!;
    const inn = `host:${w.inn.id}`;
    // A bench no outlet reaches, then the common room, then (were there one) another served place.
    expect(bench.outlets).toEqual([]);
    g!.stops = [
      [bench.id, 18],
      [inn, 19],
    ];
    w.s.tick = at(1, 19);
    visitStops(w.s, 18);
    expect(w.inn.rt!.input[goodIx('cider')]).toBe(12);
    visitStops(w.s, 19);
    expect(w.inn.rt!.input[goodIx('cider')]).toBe(11);
    // The other way round: the Treat is bought at the inn at six, and the bench is only a seat.
    g!.stops = [
      [inn, 18],
      [bench.id, 19],
    ];
    visitStops(w.s, 18);
    visitStops(w.s, 19);
    expect(w.inn.rt!.input[goodIx('cider')]).toBe(10);
    expect(placeState(w.s, bench.id)!.guests).toEqual([2]);
    expect(placeState(w.s, inn)!.guests).toEqual([2]);
  });

  it('pay for the room every night, booked as visitors', () => {
    const w = town();
    lodge(w.s, w.inn, 6, 1);
    sixOClock(w);
    const money = moneySnapshot(w.s);
    payRooms(w.s);
    expect(w.s.economy.today.money[VISITORS]).toBe(6 * T.roomPennies);
    expect(w.s.tourism.season.pennies).toBe(6 * T.roomPennies);
    expectMoneyInvariant(money, w.s);
  });

  it('turn back when a raid’s signs come out after they planned', () => {
    const w = atTheInn(4, 12);
    w.s.settings.threat = 'standard';
    w.s.threats.scheduled = {
      signs: ['tracks'],
      telegraphTick: 0,
    } as unknown as WorldState['threats']['scheduled'];
    expect(visitStops(w.s, 18)).toBe(false);
    expect(w.row().guests).toBeUndefined();
    expect(w.inn.rt!.input[goodIx('cider')]).toBe(12);
  });

  it('the system plans at six, visits each hour after, and keeps the rows an entry an evening', () => {
    const w = town();
    const { s, ctx, inn } = w;
    const guests = lodge(s, inn, 8, 1);
    const tick = (day: number, hour: number): void => {
      s.tick = at(day, hour);
      s.lastTurn = s.tick;
      tourism.tick(s, ctx);
    };
    sixOClock(w, 17);
    tick(1, 17);
    expect(guests.every((g) => g.stops.length === 0)).toBe(true);
    const treasury = s.economy.treasury;
    tick(1, 18);
    expect(s.economy.treasury - treasury).toBe(8 * T.roomPennies);
    expect(guests.some((g) => g.stops.length > 0)).toBe(true);
    expect(ctx.events.filter((e) => e.e === 'tourism.updated')).toHaveLength(1);
    const planned = guests.reduce((n, g) => n + g.stops.length, 0);
    for (const hour of [19, 20, 21, 22]) tick(1, hour);
    const counted = s.places.reduce((n, r) => n + (r.guests?.at(-1) ?? 0), 0);
    expect(counted).toBe(planned);
    for (const r of s.places) expect(r.visitors.at(-1), r.id).toBe(0);
    // The next evening: every row's guests keep step with its visitors, and tonight starts at none.
    for (const r of s.places) startPlaceEvening(r);
    tick(2, 17);
    for (const r of s.places) {
      if (!r.guests) continue;
      expect(r.guests).toHaveLength(r.visitors.length);
      expect(r.guests.at(-1)).toBe(0);
    }
    expect(s.places.some((r) => r.guests)).toBe(true);
    // Evenings later, with no guest out, the counts are let go.
    s.tourism.guests = [];
    for (let d = 3; d < 3 + 7; d++) {
      for (const r of s.places) startPlaceEvening(r);
      tick(d, 17);
    }
    expect(s.places.some((r) => r.guests)).toBe(false);
  });
});
