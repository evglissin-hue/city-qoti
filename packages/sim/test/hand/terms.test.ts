// Every rule of its own a season can have in force has the one place that reads it (content `SeasonTerm`,
// docs/spec/23-two-at-the-table.md, 6): with nothing in force the rule is what it always was, and with the
// term it is what the card says. One reading a term: a term with none does not compile.
import { content, type SeasonTerm, undertakings } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, RoundFlags, TICKS_PER_DAY } from '../../src/constants';
import type { Building, Resident, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { carrierDay } from '../../src/systems/carrier';
import { passClosed, PASS_EVENT } from '../../src/systems/carrier/api';
import { lieIn } from '../../src/systems/hand/lieIn';
import { rules } from '../../src/systems/hand/rules';
import { generateWishes } from '../../src/systems/hearth/wishes';
import { matchCarts } from '../../src/systems/logistics/carts';
import { purchase, tillPrice } from '../../src/systems/market/api';
import { placeIndex } from '../../src/systems/places';
import { woodsThin } from '../../src/systems/production/forestry';
import { yieldPermille } from '../../src/systems/production/modifiers';
import { befriend } from '../../src/systems/residents/friends';
import { canCouple } from '../../src/systems/residents/life';
import { arrivals } from '../../src/systems/residents/lifecycle';
import { eatBreakfast, foodIndexes } from '../../src/systems/residents/needs';
import { arriveAt, homeTick, planRound } from '../../src/systems/residents/round';
import { goalFor } from '../../src/systems/residents/schedule';
import { doorOf, manhattan } from '../../src/systems/residents/places';
import { Block } from '../../src/systems/residents/time';
import { settle } from '../../src/systems/supplies/settle';
import { weatherDay } from '../../src/systems/weather';
import { windOf } from '../../src/systems/weather/wind';
import { methodOf } from '../../src/state/zones';
import { createTickCtx } from '../../src/turn';
import { grown, hourOn, tickOf, turnTo } from './kit';
import { dayIndex } from '../../src/systems/economy/time';

const S = MAP_SIZE;
const CANDLES = content.goodIndex.get('candles')!;
const TREAT = content.goodIndex.get('honey')!;
const GREENS = content.goodIndex.get('vegetables')!;

/** The village with a term in force (or none), as an undertaking that asks nothing would have it. */
function under(term: SeasonTerm | null, card?: string): WorldState {
  const s = turnTo(grown(), 1);
  if (term)
    s.hand.season = {
      season: Math.floor(dayIndex(s.tick) / 6),
      laid: dayIndex(s.tick),
      name: 'The Season',
      cards: card ? [{ card, by: 0, value: 0, target: 1, data: [] }] : [],
      force: [],
      terms: [term],
    };
  return s;
}

const built = (s: WorldState, def: string): Building =>
  s.buildings.find((b) => b.def === def && b.stage === 'built')!;
const grownUps = (s: WorldState): Resident[] => s.residents.filter((r) => r.stage === 'adult');
const worker = (s: WorldState): Resident => grownUps(s).find((r) => r.jobId && doorOf(s, r.jobId) >= 0)!;

/** What somebody who gets in this good would get in, as the hooks have it. */
function yields(s: WorldState, good: string): number {
  const b = s.buildings.find((x) => x.stage === 'built' && methodOf(x)?.outputs.some(([g]) => g === good))!;
  return yieldPermille(s, b, content.buildingById.get(b.def)!, methodOf(b)!);
}

/** The lamps lit when the evening is settled, with candles for all of them. */
function lamps(s: WorldState): number {
  hourOn(s, 17);
  s.tick += 100;
  for (const b of s.buildings)
    if (b.rt && b.stage === 'built' && b.def === 'storehouse') b.rt.store[CANDLES] = 200;
  settle(s, createTickCtx(s));
  return s.supplies.lamps.length;
}

/** What the carrier brought and what it left behind it, on a morning with a good deal wanted and a good deal over. */
function visit(s: WorldState): { bought: number; sold: number; earned: number } {
  hourOn(s, 10);
  s.economy.treasury = 500_00;
  for (const f of s.carrier.families) Object.assign(f, { rule: 'always', sell: true, reserve: 1 });
  s.carrier.budget = 200_00;
  for (const b of s.buildings) if (b.rt && b.stage === 'built') b.rt.output[TREAT] = 0;
  for (const h of s.households) h.pantry.fill(0);
  const store = built(s, 'storehouse').rt!;
  store.store.fill(0);
  store.store[content.goodIndex.get('cloth')!] = 90;
  const before = s.economy.season.money[8]!;
  carrierDay(s, createTickCtx(s));
  const sum = (row: number[]): number => row.reduce((a, b) => a + b, 0);
  return {
    bought: sum(s.carrier.bought[s.carrier.bought.length - 1]!),
    sold: sum(s.carrier.sold[s.carrier.sold.length - 1]!),
    earned: s.economy.season.money[8]! - before,
  };
}

interface Reading {
  /** What the rule comes to. */
  read: (s: WorldState) => number;
  /** What it was, and what it is with the term (`was` for "more than", where the number is the village's). */
  want: (was: number, is: number) => void;
  card?: string;
}

const READ: Record<SeasonTerm, Reading> = {
  'axes-hung-up': {
    // The village's lodge, with trees enough to fell.
    read: (s) => {
      const lodge = built(s, 'foresters-lodge');
      for (let k = 1; k < 7; k++)
        for (let j = 1; j < 7; j++) s.map.tree[(lodge.z + k) * S + lodge.x + 3 + j] = 16;
      return woodsThin(s, lodge, content.buildingById.get(lodge.def)!) ? 1 : 0;
    },
    want: (was, is) => expect([was, is]).toEqual([0, 1]),
  },
  'day-off': {
    read: (s) => {
      hourOn(s, 11);
      return goalFor(s, worker(s), Block.day, 11 * 200) === 'work' ? 1 : 0;
    },
    want: (was, is) => expect([was, is]).toEqual([1, 0]),
  },
  'empty-cart': {
    read: (s) => {
      const v = visit(s);
      expect(v.sold).toBeGreaterThan(0);
      return v.bought;
    },
    want: (was, is) => {
      expect(was).toBeGreaterThan(0);
      expect(is).toBe(0);
    },
  },
  'first-of-a-kind': {
    card: 'hill-fair',
    read: (s) => {
      const v = visit(s);
      return Math.round(v.earned / v.sold);
    },
    want: (was, is) => expect(Math.abs(is - 2 * was)).toBeLessThanOrEqual(2),
  },
  gale: {
    read: (s) => windOf(s).strength,
    want: (was, is) => {
      expect(was).toBeLessThan(3);
      expect(is).toBe(3);
    },
  },
  'good-fishing': {
    read: (s) => yields(s, 'fish'),
    want: (was, is) => expect(is).toBe(was * 1.5),
  },
  'late-nights': {
    read: (s) => {
      expect(lieIn(s, worker(s), 9)).toBeNull();
      const abed = lieIn(s, worker(s), 8) ? 100 : 0;
      return homeTick(s) / 200 + abed;
    },
    want: (was, is) => expect([was, is]).toEqual([21, 122]),
  },
  'latch-up': {
    // How many of the town would call on a friend this evening.
    read: (s) => {
      hourOn(s, 17);
      const ctx = createTickCtx(s);
      let visits = 0;
      for (const r of grownUps(s)) {
        const h = findById(s.households, r.householdId)!;
        const door = doorOf(s, h.homeId);
        if (door >= 0 && planRound(s, ctx, r, h, door, 'evening').stops.some((x) => x.kind === 'visit'))
          visits++;
      }
      return visits;
    },
    want: (was, is) => expect(is).toBeGreaterThan(was + 5),
  },
  'many-wishes': {
    read: (s) => {
      for (const r of s.residents) r.wishId = 0;
      s.wishes = [];
      hourOn(s, 7);
      const made = generateWishes(s, createTickCtx(s));
      const days = (s.wishes[0]!.expiresTick - s.wishes[0]!.createdTick) / TICKS_PER_DAY;
      return made * 100 + days;
    },
    want: (was, is) => {
      expect(Math.floor(was / 100)).toBe(2);
      expect(is).toBe(402);
    },
  },
  'no-lamps': {
    read: lamps,
    want: (was, is) => {
      expect(was).toBeGreaterThan(10);
      expect(is).toBe(0);
    },
  },
  'no-rain': {
    // Wet days in the days left of the season, over forty valleys.
    read: (s) => {
      let wet = 0;
      const start = dayIndex(s.tick);
      for (let v = 0; v < 40; v++) {
        s.weather.forecast = [];
        for (let d = 1; d < 6; d++) {
          s.tick = tickOf(start + d, 0) + 4;
          const ctx = createTickCtx(s);
          weatherDay(s, ctx);
          if (s.weather.today === 'rain' || s.weather.today === 'storm') wet++;
        }
      }
      return wet;
    },
    want: (was, is) => {
      expect(was).toBeGreaterThan(10);
      expect(is).toBe(0);
    },
  },
  'no-standing': {
    // Whoever comes to a bench with its two seats taken.
    read: (s) => {
      hourOn(s, 18);
      s.evenings.tonight.day = dayIndex(s.tick);
      const bench = placeIndex(s).places.find(
        (p) => p.id.startsWith('seats:') && p.seats === 2 && p.standing > 0,
      )!;
      let stayed = 0;
      for (const r of grownUps(s).slice(0, 3)) {
        r.round = [{ place: bench.id, kind: 'sit', tile: bench.tile, draw: 0, flags: 0, arrived: -1 }];
        r.roundDay = dayIndex(s.tick);
        r.roundEvening = 0;
        r.move = null;
        r.inside = 0;
        r.tile = bench.tile;
        r.activity = { kind: 'leisure', tile: bench.tile };
        if (arriveAt(s, r, 0, 'evening')) stayed++;
        else expect(r.round[0]!.flags & RoundFlags.turnedAway).toBeTruthy();
      }
      return stayed;
    },
    want: (was, is) => expect([was, is]).toEqual([3, 2]),
  },
  'no-wheels': {
    // A cart asked what there is to haul: whether it so much as looks.
    read: (s) => {
      let asked = 0;
      s.carts = [
        { id: 1, def: 'cart', home: 0, tile: 0, move: null, load: [], job: 0, dir: 0, parked: true },
      ] as WorldState['carts'];
      const real = s.buildings;
      const watched = new Proxy(real, {
        get(target, key, self) {
          asked++;
          return Reflect.get(target, key, self) as unknown;
        },
      });
      s.buildings = watched;
      matchCarts(s, [], [], {
        sourceAvail: () => 0,
        deliver: () => {},
        stallOrder: () => [],
        clearingClass: 0,
      });
      s.buildings = real;
      return Math.min(1, asked);
    },
    want: (was, is) => expect([was, is]).toEqual([1, 0]),
  },
  'one-pot': {
    // Breakfasts out of the pantries, with plenty in all of them.
    read: (s) => {
      hourOn(s, 7);
      for (const h of s.households) for (const g of foodIndexes()) h.pantry[g] = 20;
      const eaten = (): number => foodIndexes().reduce((n, g) => n + s.economy.today.consumed[g]!, 0);
      const before = eaten();
      eatBreakfast(s, createTickCtx(s));
      expect(s.residents.filter((r) => r.activity.kind !== 'arrive').every((r) => r.needs[0]! >= 80)).toBe(
        true,
      );
      return eaten() - before;
    },
    want: (was, is) => expect(is / was).toBeCloseTo(0.75, 1),
  },
  'own-lamps': {
    read: lamps,
    want: (was, is) => {
      expect(is).toBeGreaterThan(0);
      expect(is).toBeLessThan(was);
    },
  },
  'pass-open': {
    read: (s) => {
      s.weather.events.push({
        id: 9,
        event: PASS_EVENT,
        start: s.tick - 1,
        end: s.tick + 900,
        forecastTick: 0,
      });
      return passClosed(s) ? 1 : 0;
    },
    want: (was, is) => expect([was, is]).toEqual([1, 0]),
  },
  'pass-shut': {
    // Whether the road is shut, and whether anybody comes up it with homes standing empty.
    read: (s) => {
      hourOn(s, 8);
      const gone = s.households.splice(0, 12);
      s.residents = s.residents.filter((r) => !gone.some((h) => h.members.includes(r.id)));
      s.stats.attractiveness = 100;
      for (const b of s.buildings) if (b.rt && b.def === 'storehouse') b.rt.store.fill(200);
      const came = arrivals(s, createTickCtx(s), createTickCtx(s).rng('residents'));
      return (passClosed(s) ? 1000 : 0) + came;
    },
    want: (was, is) => {
      expect(was).toBeGreaterThan(0);
      expect(was).toBeLessThan(1000);
      expect(is).toBe(1000);
    },
  },
  'pay-by-purse': {
    // What a poor house and a rich one pay for the same cabbage, in hundredths of the price on it.
    read: (s) => {
      const [poor, middling, rich] = s.households as [
        (typeof s.households)[0],
        (typeof s.households)[0],
        (typeof s.households)[0],
      ];
      const shop = built(s, 'market-stall');
      shop.rt!.store[GREENS] = 30;
      shop.rt!.reservedOut.fill(0);
      const price = tillPrice(s, GREENS);
      const paid = (h: typeof poor, coins: number): number => {
        h.savings = coins * 100;
        h.pantry.fill(9);
        expect(purchase(s, h, GREENS, 1, shop.id)).toBe(1);
        return Math.round((100 * (coins * 100 - h.savings)) / price);
      };
      return paid(poor, 1.9) * 1_000_000 + paid(middling, 5) * 1000 + paid(rich, 20);
    },
    want: (was, is) => {
      expect(was).toBe(100_100_100);
      expect(Math.floor(is / 1_000_000)).toBeGreaterThanOrEqual(45);
      expect(Math.floor(is / 1_000_000)).toBeLessThanOrEqual(50);
      expect(Math.floor(is / 1000) % 1000).toBe(100);
      expect(is % 1000).toBeGreaterThanOrEqual(150);
      expect(is % 1000).toBeLessThanOrEqual(156);
    },
  },
  'star-gazing': {
    // The farthest any of the town would go from their own door to sit down first.
    read: (s) => {
      hourOn(s, 17);
      const ctx = createTickCtx(s);
      let most = 0;
      for (const r of grownUps(s)) {
        if (r.traits.includes('curious')) continue;
        const h = findById(s.households, r.householdId)!;
        const door = doorOf(s, h.homeId);
        const first = door < 0 ? undefined : planRound(s, ctx, r, h, door, 'evening').stops[0];
        if (first && first.kind !== 'shop' && first.kind !== 'visit')
          most = Math.max(most, manhattan(first.tile, door));
      }
      return most;
    },
    // A step or two over: they stand beside the place they went to.
    want: (was, is) => {
      expect(was).toBeLessThanOrEqual(content.places.radius + 2);
      expect(is).toBeGreaterThan(content.places.radius + 2);
    },
  },
  'tools-down': {
    read: (s) => {
      const r = worker(s);
      hourOn(s, 15);
      const before = goalFor(s, r, Block.day, 15 * 200) === 'work' ? 10 : 0;
      hourOn(s, 16);
      return before + (goalFor(s, r, Block.day, 16 * 200) === 'work' ? 1 : 0);
    },
    want: (was, is) => expect([was, is]).toEqual([11, 10]),
  },
  'wedding-season': {
    // Two friends, not yet good friends, of no particular romance.
    read: (s) => {
      const free = grownUps(s).slice(0, 2);
      for (const r of free)
        Object.assign(r, { traits: ['cheerful', 'generous'], friends: [], species: 'otter' });
      for (const r of free) for (const k of ['partner', 'parents'] as const) delete r[k];
      const [a, b] = free as [Resident, Resident];
      b.householdId = -1;
      befriend(s, a, b, s.tick);
      for (const r of [a, b]) r.friends[0]!.level = 2;
      // The term is read where the couples are made: its reader hands it on.
      return canCouple(a, b, s.hand.season?.terms.includes('wedding-season')) ? 1 : 0;
    },
    want: (was, is) => expect([was, is]).toEqual([0, 1]),
  },
  windfall: {
    read: (s) => yields(s, 'fruit'),
    want: (was, is) => expect(is).toBe(2 * was),
  },
};

describe("a rule of the season's own", () => {
  // A card's terms, and the three a rule puts in force for some of its days and no card has all season.
  const byTheDay: SeasonTerm[] = ['day-off', 'no-lamps', 'pass-shut'];
  const all = [...new Set([...undertakings.flatMap((u) => u.terms), ...byTheDay])].sort();

  for (const term of all) {
    const { read, want, card } = READ[term];
    it(`has its reader: ${term}`, () => want(read(under(null)), read(under(term, card))));
  }

  it('is in force by the day for three of them, and only those', () => {
    expect([...rules.values()].filter((r) => r.terms)).toHaveLength(byTheDay.length);
    for (const t of byTheDay)
      expect(
        undertakings.some((u) => u.terms.includes(t)),
        t,
      ).toBe(false);
  });
});
