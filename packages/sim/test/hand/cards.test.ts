// Every undertaking brought off, and every one let go by (docs/spec/23-two-at-the-table.md, 6): the card's
// own rule, asked of a grown village and counted from what happens in it. What the whole town makes of a
// card over a season is the bench's to say (tools/bench/src/undertakings.ts).
import { content, TABLE, undertakingById, undertakings } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, PENNIES_PER_COIN, RoundFlags } from '../../src/constants';
import type { Asked, Place, Resident, RoundStop, WorldState } from '../../src/contracts';
import { treeValue, Water } from '../../src/map/layers';
import { worldIndex } from '../../src/state/worldIndex';
import { findById } from '../../src/state/entities';
import { underTheStars } from '../../src/systems/hand/api';
import {
  goers,
  homeDoor,
  homesWithin,
  manhattan,
  openPlaces,
  pieceTile,
  placeOf,
  roomWithin,
  seatsAt,
  tagged,
} from '../../src/systems/hand/measure';
import { ruleOf } from '../../src/systems/hand/rules';
import { warmPlaces, wetPlaces } from '../../src/systems/hand/rules/crowd';
import { longestAvenue } from '../../src/systems/hand/rules/big-plant';
import { house } from '../../src/systems/hand/rules/players';
import { paintedRow } from '../../src/systems/hand/rules/wet-paint';
import { grantWish, makeWish } from '../../src/systems/hearth/wishes';
import { placeIndex } from '../../src/systems/places';
import { handAsks } from '../../src/systems/table/asks/hand';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { doorOf } from '../../src/systems/residents/places';
import { atHour, evening, grown, hourOn, judged, lend, rowOf, turnTo, type Under, undertake } from './kit';
import { dayIndex } from '../../src/systems/economy/time';

const S = MAP_SIZE;
const FRUIT = content.goodIndex.get('fruit')!;

/** What brings a card off, over a season that has just been laid. */
type Way = (under: Under) => void;

interface Card {
  /** 0 spring to 3 winter. */
  season: number;
  /** What the village needs before the card can be asked of it. */
  town?: (s: WorldState) => void;
  way: Way;
  /** What goes on instead, when it is not brought off (nothing at all, if absent). */
  not?: Way;
}

/** Puts so many of a good in the first store there is. */
function putBy(s: WorldState, good: string, n: number): void {
  const store = s.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt)!;
  store.rt!.store[content.goodIndex.get(good)!]! += n;
}

/** The cart goes out at ten with so many of something on it. */
function sell(under: Under, n: number, units: number): void {
  const today = new Array<number>(content.goods.length).fill(0);
  today[3] = units;
  under.s.carrier.sold.push(today);
  atHour(under, 10, day(under, n));
}

/** Days of the season under way, by day index: 1 is the day it was laid. */
const day = (under: Under, n: number): number => under.s.hand.season!.season * 6 + n - 1;

/** An evening with these crowds, counted at each hour of it. */
function crowds(under: Under, n: number, list: readonly [string, number][], out?: [number, number]): void {
  evening(under.s, day(under, n), list, out);
  for (const hour of [18, 20, 22]) atHour(under, hour, day(under, n));
}

const ids = (list: readonly Place[]): string[] => list.map((p) => p.id);
const asksFor = (under: Under): number => under.u.data[0]!;

/** A resident's evening, written as if they had been to a place. */
function visited(s: WorldState, r: Resident, place: string, flags: number): void {
  const stop: RoundStop = { place, kind: 'sit', tile: 0, draw: 0, flags, arrived: s.tick };
  r.roundDay = dayIndex(s.tick);
  r.roundEvening = 0;
  r.round = [stop];
}

/** Benches in front of the Players' stage, until so many more can sit there. */
function seatsOut({ s, u }: Under, n: number): void {
  const at = placeOf(s, u.place)!.tile;
  const seats = (): number => seatsAt(house(s, placeOf(s, u.place)));
  const were = seats();
  for (const by of [1, -1, S, -S, 2, -2, 2 * S, -2 * S, S + 1, S - 1, 1 - S, -S - 1])
    if (seats() < were + n) lend(s, 'bench', at + by);
  expect(seats()).toBeGreaterThanOrEqual(were + n);
}

const CARDS: Readonly<Record<string, Card>> = {
  'ask-nicely': {
    season: 0,
    way: ({ s, ctx, u }) => {
      const t = content.wishes[0]!;
      for (const r of s.residents.filter((x) => x.wishId === 0).slice(0, u.target))
        grantWish(s, ctx, makeWish(s, ctx, r, t), r, t);
    },
  },
  'big-plant': {
    season: 2,
    way: ({ s, u, def }) => {
      // A straight new road in the open, with a tree each side every third step.
      for (let k = 0; k <= u.target; k++) s.map.road[180 * S + 20 + k] = 1;
      for (let k = 0; k <= u.target + 1; k += 3)
        for (const z of [179, 182]) s.map.tree[z * S + 20 + k] = treeValue(1, 2);
      expect(longestAvenue(s, def.n.near!)).toBeGreaterThanOrEqual(u.target);
    },
    not: ({ s, u, def }) => {
      // The same road planted with saplings nobody waited for, and one planted down one side.
      for (let k = 0; k <= u.target; k++) s.map.road[180 * S + 20 + k] = 1;
      for (let k = 0; k <= u.target + 1; k++) s.map.tree[179 * S + 20 + k] = treeValue(1, 3);
      for (let k = 0; k <= u.target + 1; k++) s.map.tree[182 * S + 20 + k] = treeValue(1, 0);
      expect(longestAvenue(s, def.n.near!)).toBeLessThan(u.target);
    },
  },
  'day-off': {
    season: 0,
    way: (under) => {
      const { s } = under;
      const the = under.u.data[0]!;
      atHour(under, 6, the);
      expect(s.hand.season!.terms).toEqual(['day-off']);
      for (const kind of ['picnic', 'tea'])
        s.gatherings.list.push({
          id: s.nextId++,
          kind,
          x: 10,
          z: 10,
          day: the,
          by: 0,
          tick: 0,
          stage: 'on',
          food: [],
          guests: [],
          came: [],
        });
      atHour(under, 13, the);
      evening(s, the, [], [70, 100]);
      atHour(under, 21, the);
      atHour(under, 6, the + 1);
      expect(s.hand.season!.terms).toEqual([]);
    },
  },
  'dry-summer': {
    season: 1,
    way: (under) => {
      const wells = openPlaces(under.s).filter((p) => p.hosts?.includes('well'));
      crowds(
        under,
        3,
        ids(wells)
          .slice(0, 3)
          .map((id) => [id, asksFor(under)]),
      );
      expect(under.u.places).toHaveLength(3);
    },
    not: (under) => {
      // Two on one evening and another on the next: never three at once.
      const wells = ids(openPlaces(under.s).filter((p) => p.hosts?.includes('well')));
      crowds(under, 3, [
        [wells[0]!, 20],
        [wells[1]!, 20],
      ]);
      crowds(under, 4, [[wells[2]!, 20]]);
    },
  },
  'early-ice': {
    season: 3,
    // This village stands back from its river: bring a reach of it to somebody's door.
    town: (s) => {
      s.map.water.fill(0);
      const door = doorOf(s, s.households[20]!.homeId);
      const z = Math.floor(door / S);
      let x = (door % S) + 2;
      while (s.map.occupant[z * S + x] || s.map.occupant[z * S + x - 1]) x++;
      for (let k = 0; k < 6; k++) s.map.water[(z + k) * S + x] = Water.river;
    },
    way: (under) => {
      const { s } = under;
      atHour(under, 16);
      expect(s.weather.river.frozen).toBe(true);
      const ice = ids(openPlaces(s).filter((p) => p.id.startsWith('ice:')));
      crowds(under, 2, [[ice[0]!, under.u.target]]);
      expect(under.u.places).toHaveLength(1);
    },
  },
  ghost: {
    season: 2,
    way: (under) => {
      const id = under.u.place!;
      const shunned = under.s.hand.season!.force.find((e) => e.where?.tile !== undefined);
      expect(shunned?.n).toBe(under.def.n.shun);
      crowds(under, 2, [[id, under.u.target]]);
      // And then nobody is afraid of it.
      expect(under.s.hand.season!.force.some((e) => e.where !== undefined)).toBe(false);
    },
    not: (under) => crowds(under, 2, [[under.u.place!, under.u.target - 1]]),
  },
  goose: {
    season: 1,
    way: (under) => {
      const seen = new Set<string>();
      for (let k = 2; k <= 4; k++) {
        const was = under.u.place;
        atHour(under, 6, day(under, k));
        expect(under.u.place).not.toBe(was);
        seen.add(under.u.place!);
        crowds(under, k, [[under.u.place!, asksFor(under)]]);
      }
      expect(seen.size).toBeGreaterThan(1);
    },
    // The same place it sat yesterday is only a bench.
    not: (under) => {
      for (let k = 2; k <= 4; k++) {
        const was = under.u.place!;
        atHour(under, 6, day(under, k));
        crowds(under, k, [[was, 40]]);
      }
    },
  },
  hedges: {
    season: 1,
    way: ({ s, u }) => {
      for (const i of u.data.slice(0, u.target))
        s.nature.guide.push({ species: content.wildlife[i]!.id, firstTick: s.tick, seats: [0], count: 1 });
    },
    // Whoever had somewhere to live here already turns up by themselves, and does not count.
    not: ({ s, u }) => {
      const known = new Set(s.nature.guide.map((e) => e.species));
      for (const [i, w] of content.wildlife.entries())
        if (!known.has(w.id) && !u.data.includes(i))
          s.nature.guide.push({ species: w.id, firstTick: s.tick, seats: [0], count: 1 });
    },
  },
  'hill-fair': {
    season: 1,
    way: (under) => {
      const { s, u } = under;
      const sell = (list: number[], n: number): void => {
        const today = new Array<number>(content.goods.length).fill(0);
        for (const g of list) today[g] = 4;
        s.carrier.sold.push(today);
        atHour(under, 10, day(under, n));
      };
      const goods = content.goods.map((_g, i) => i);
      sell(goods.slice(0, 2), 2);
      expect(u.value).toBe(2);
      // The same again is not another.
      sell(goods.slice(0, 2), 3);
      expect(u.value).toBe(2);
      sell(goods.slice(2, u.target), 4);
    },
  },
  'home-at-ten': {
    season: 0,
    way: (under) => {
      const list = ids(openPlaces(under.s)).slice(0, under.u.target);
      crowds(
        under,
        3,
        list.map((id) => [id, asksFor(under)]),
      );
    },
    not: (under) => {
      const list = ids(openPlaces(under.s)).slice(0, under.u.target);
      crowds(
        under,
        3,
        list.map((id, i) => [id, asksFor(under) - (i === 0 ? 1 : 0)]),
      );
    },
  },
  'honest-pound': {
    season: 0,
    town: (s) => s.households.forEach((h, i) => (h.savings = i % 2 === 0 ? 100 : 900)),
    way: ({ s, u }) => s.households.slice(0, u.target).forEach((h) => (h.savings = 300)),
    not: (under) => {
      // The well-off say what they think of it.
      atHour(under, 7);
      const rich = under.s.households.find((h) => h.savings >= under.def.n.heavy!)!;
      const poor = under.s.households.find((h) => h.savings < under.def.n.heavy!)!;
      const cross = (id: number): boolean =>
        findById(under.s.residents, id)!.modifiers.some((m) => m.kind === 'honest-pound');
      expect(cross(rich.members[0]!)).toBe(true);
      expect(cross(poor.members[0]!)).toBe(false);
    },
  },
  'lamplighters-holiday': {
    season: 0,
    way: (under) => {
      const { s } = under;
      evening(s, day(under, 2));
      hourOn(s, 20, day(under, 2));
      const lit = openPlaces(s).filter((p) => p.parts.lit > 0);
      const list = ids(lit.length >= under.u.target ? lit : openPlaces(s)).slice(0, under.u.target);
      for (const id of list) placeIndex(s).byId.get(id)!.parts.lit = 8;
      for (const id of list) rowOf(s, id).visitors[rowOf(s, id).visitors.length - 1] = asksFor(under);
      atHour(under, 20, day(under, 2));
    },
    // Full, and dark.
    not: (under) => {
      const { s } = under;
      evening(
        s,
        day(under, 2),
        ids(openPlaces(s))
          .slice(0, 6)
          .map((id) => [id, 30]),
      );
      atHour(under, 17, day(under, 2));
    },
  },
  'lanterns-out': {
    season: 1,
    way: (under) => {
      const { s } = under;
      const dark = farOut(s);
      atHour(under, 12, day(under, 2));
      expect(s.hand.season!.terms).toEqual([]);
      expect(underTheStars(s)).toEqual([]);
      atHour(under, 12, day(under, 3));
      expect(s.hand.season!.terms).toEqual(['no-lamps', 'star-gazing']);
      // Out past the last house, and nowhere else.
      expect(underTheStars(s)).toContain(dark);
      expect(underTheStars(s).length).toBeLessThan(openPlaces(s).length / 4);
      crowds(under, 4, [[dark, under.u.target]]);
      expect(under.u.place).toBe(dark);
      atHour(under, 12, day(under, 6));
      expect(s.hand.season!.terms).toEqual([]);
    },
    // The same crowd on an evening the lamps were lit is an ordinary one.
    not: (under) => crowds(under, 6, [[farOut(under.s), under.u.target]]),
  },
  'last-apples': {
    season: 2,
    way: (under) => {
      const store = heap(under.s);
      store[FRUIT] = 8;
      for (let k = 2; k <= 6; k++) atHour(under, 0, day(under, k));
      expect(under.u.value).toBeGreaterThan(0);
    },
    not: (under) => {
      const store = heap(under.s);
      for (let k = 2; k <= 6; k++) {
        store[FRUIT] = 400;
        atHour(under, 0, day(under, k));
      }
    },
  },
  'long-story': {
    season: 3,
    way: (under) => {
      const rooms = ids(warmPlaces(under.s));
      crowds(under, 1, [[rooms[0]!, asksFor(under)]]);
      expect(under.u.value).toBe(1);
      expect(under.u.place).toBe(rooms[0]);
      const told = (): number => under.s.hand.season!.force.find((e) => e.where)!.n;
      const first = told();
      crowds(under, 2, [[rooms[0]!, asksFor(under)]]);
      expect(told()).toBe(first + under.def.n.more!);
      // A storm keeps the teller in, and nothing is lost by it.
      under.s.weather.today = 'storm';
      crowds(under, 3, []);
      under.s.weather.today = 'clear';
      crowds(under, 4, [[rooms[0]!, asksFor(under)]]);
      crowds(under, 5, [[rooms[0]!, asksFor(under)]]);
    },
    // One thin house in the middle of it.
    not: (under) => {
      const rooms = ids(warmPlaces(under.s));
      const { target } = under.u;
      for (let k = 1; k < target; k++) crowds(under, k, [[rooms[0]!, asksFor(under)]]);
      crowds(under, target, [[rooms[0]!, asksFor(under) - 1]]);
      expect(under.u.value).toBe(0);
      crowds(under, target + 1, [[rooms[0]!, asksFor(under)]]);
    },
  },
  marrow: {
    season: 1,
    way: (under) => {
      const { s, u, def } = under;
      const who = findById(s.residents, u.who![0]!)!;
      const door = homeDoor(s, who);
      who.mood = 90;
      s.map.charmNoise[door] = 0;
      const near = openPlaces(s).find((p) => manhattan(p.tile, door) <= def.n.near!);
      const at = near?.id ?? `seats:${lend(s, 'bench', door + 2)}`;
      bumpPlaceInputs(s);
      for (let k = 1; k <= 6; k++) crowds(under, k, [[at, 40]]);
    },
    not: (under) => {
      const { s, u } = under;
      const who = findById(s.residents, u.who![0]!)!;
      s.map.charmNoise[homeDoor(s, who)] = 9;
      for (let k = 1; k <= 6; k++) crowds(under, k, []);
      expect(u.value).toBeGreaterThan(under.def.n.start!);
    },
  },
  'night-market': {
    season: 1,
    way: (under) => {
      evening(under.s, day(under, 3));
      under.s.evenings.tonight.takings = under.u.target * PENNIES_PER_COIN;
      atHour(under, 21, day(under, 3));
    },
    // Half on one evening and half on the next.
    not: (under) => {
      for (const k of [3, 4]) {
        evening(under.s, day(under, k));
        under.s.evenings.tonight.takings = (under.u.target * PENNIES_PER_COIN) / 2;
        atHour(under, 21, day(under, k));
      }
    },
  },
  'no-wheels': {
    season: 0,
    way: (under) => {
      stock(under.s, 30);
      for (let k = 1; k <= under.u.target; k++) {
        evening(under.s, day(under, k));
        atHour(under, under.def.n.hour!, day(under, k));
      }
    },
    not: (under) => {
      stock(under.s, 30);
      const bare = under.s.buildings.find((b) => b.stage === 'built' && b.def === 'market-stall')!;
      bare.rt!.store.fill(0);
      for (const k of [1, 2, 3, 4]) {
        evening(under.s, day(under, k));
        atHour(under, under.def.n.hour!, day(under, k));
      }
    },
  },
  'nobody-stands': {
    season: 0,
    way: (under) => {
      expect(under.u.value).toBe(under.def.n.none);
      evening(under.s, day(under, 3), [], [60, 100]);
      under.s.residents.slice(0, 2).forEach((r) => visited(under.s, r, 'seats:1', RoundFlags.turnedAway));
      atHour(under, 22, day(under, 3));
      expect(under.u.value).toBe(2);
      // A worse evening after a good one does not undo it.
      evening(under.s, day(under, 4), [], [60, 100]);
      under.s.residents.slice(0, 9).forEach((r) => visited(under.s, r, 'seats:1', RoundFlags.turnedAway));
      atHour(under, 22, day(under, 4));
      expect(under.u.value).toBe(2);
    },
    // Nobody is sent on when nobody is out.
    not: (under) => {
      evening(under.s, day(under, 3), [], [20, 100]);
      atHour(under, 22, day(under, 3));
    },
  },
  'nothing-bought-in': {
    season: 1,
    town: (s) => {
      larderOf(s, 4);
      const g = content.goodIndex.get('grain')!;
      s.carrier.bought = [new Array<number>(content.goods.length).fill(0)];
      s.carrier.bought[0]![g] = 40;
      // Not a treat in town.
      for (const b of s.buildings)
        content.goods.forEach((x, i) => {
          if (b.rt && x.family === 'treats') b.rt.store[i] = b.rt.output[i] = b.rt.input[i] = 0;
        });
    },
    way: (under) => {
      expect(under.s.hand.season!.terms).toEqual(['empty-cart']);
      expect(under.u.value).toBeLessThan(under.u.target);
      // A shelf of each family filled.
      for (const good of ['grain', 'firewood', 'timber', 'candles', 'honey']) putBy(under.s, good, 4000);
      for (let k = 2; k <= 6; k++) for (const hour of [9, 10]) atHour(under, hour, day(under, k));
    },
    // A bare larder at nine in the morning, and the cart comes at ten with something on it.
    not: (under) => {
      larderOf(under.s, 0);
      atHour(under, 9, day(under, 3));
      expect(under.u.broken).toBe(true);
      expect(under.s.hand.season!.terms).toEqual([]);
    },
  },
  'old-debt': {
    season: 0,
    town: (s) => (s.economy.treasury = 500 * PENNIES_PER_COIN),
    way: ({ s, ctx, u, def, rule }) => {
      expect(rule.give!.most(s, u, def)).toBe(u.target);
      const before = s.economy.treasury;
      rule.give!.take(s, ctx, u, def, u.target);
      expect(before - s.economy.treasury).toBe(u.target * PENNIES_PER_COIN);
      expect(rule.give!.most(s, u, def)).toBe(0);
    },
    not: (under) => {
      // Their hands are paid every morning all the same.
      const before = under.s.economy.treasury;
      atHour(under, 6, day(under, 2));
      expect(before - under.s.economy.treasury).toBe(under.def.n.daily! * PENNIES_PER_COIN);
    },
  },
  'one-pudding': {
    season: 3,
    way: (under) => {
      const { s, u } = under;
      const folk = s.residents.filter((r) => r.stage !== 'child');
      let at = 0;
      for (let k = 1; k <= 6; k++) {
        atHour(under, 6, day(under, k));
        evening(s, day(under, k));
        for (const r of folk.slice(at, at + Math.ceil(u.target / 5)))
          visited(s, r, u.place!, RoundFlags.arrived);
        at += Math.ceil(u.target / 5);
        atHour(under, 21, day(under, k));
      }
      expect(new Set(u.places).size).toBeGreaterThan(3);
    },
    // The same dozen every night have one stir each.
    not: (under) => {
      const { s, u } = under;
      const folk = s.residents.filter((r) => r.stage !== 'child').slice(0, 12);
      for (let k = 1; k <= 6; k++) {
        atHour(under, 6, day(under, k));
        evening(s, day(under, k));
        for (const r of folk) visited(s, r, u.place!, RoundFlags.arrived);
        atHour(under, 21, day(under, k));
      }
      expect(u.value).toBe(12);
    },
  },
  'one-roof': {
    season: 3,
    way: (under) => {
      const warm = ids(warmPlaces(under.s));
      for (const k of [1, 3, 5]) crowds(under, k, [[warm[0]!, asksFor(under)]]);
    },
    not: (under) => {
      const warm = ids(warmPlaces(under.s));
      for (let k = 1; k < under.u.target; k++) crowds(under, k, [[warm[0]!, asksFor(under)]]);
      crowds(under, 5, [[warm[0]!, asksFor(under) - 1]]);
    },
  },
  'open-doors': {
    season: 0,
    way: ({ s, u }) => {
      const met = s.residents.filter((r) => r.stage !== 'child' && !u.who!.includes(r.id)).slice(0, 2);
      for (const id of u.who!.slice(0, u.target)) {
        const r = findById(s.residents, id)!;
        r.friends = [...r.friends.filter((f) => f.level >= 1), ...met.map((m) => ({ ...FRIEND, id: m.id }))];
      }
    },
    not: ({ s, u }) => {
      // One friend is what an open door does by itself, and somebody they wave to is not one yet.
      const met = s.residents.filter((r) => r.stage !== 'child' && !u.who!.includes(r.id));
      for (const id of u.who!)
        findById(s.residents, id)!.friends.push(
          { ...FRIEND, id: met[0]!.id },
          { ...FRIEND, id: met[1]!.id, level: 0 },
        );
    },
  },
  parliament: {
    season: 0,
    way: ({ s }) => {
      for (const r of s.residents.filter((x) => x.stage === 'child')) lend(s, 'swing', homeDoor(s, r));
    },
    not: ({ s }) => {
      const kids = s.residents.filter((x) => x.stage === 'child');
      const last = homeDoor(s, kids[kids.length - 1]!);
      for (const r of kids) if (manhattan(homeDoor(s, r), last) > 12) lend(s, 'swing', homeDoor(s, r));
    },
  },
  'pass-closed': {
    season: 3,
    town: (s) => {
      larderOf(s, 6);
      s.households.forEach((h) => (h.pantry[content.goodIndex.get('firewood')!] = 9));
    },
    way: (under) => {
      const { s } = under;
      for (const r of s.residents) r.needs[0] = 90;
      expect(s.hand.season!.terms).toEqual([]);
      for (let k = 2; k <= 6; k++) {
        atHour(under, 0, day(under, k));
        expect(s.hand.season!.terms).toEqual(['pass-shut']);
        atHour(under, 8, day(under, k));
      }
      feast(s, 3);
      atHour(under, 22, day(under, 6));
    },
    // One morning with nothing on a good many tables, and the bar comes off.
    not: (under) => {
      const { s } = under;
      for (const r of s.residents) r.needs[0] = 40;
      atHour(under, 0, day(under, 2));
      atHour(under, 8, day(under, 2));
      expect(under.u.broken).toBe(true);
      expect(s.hand.season!.terms).toEqual([]);
      feast(s, 5);
    },
  },
  players: {
    season: 1,
    way: (under) => {
      const { u } = under;
      for (const k of [2, 3]) {
        atHour(under, 6, day(under, k));
        if (k === 2) seatsOut(under, under.def.n.seats!);
        // Where they are asked for again, what was put out for them still stands.
        crowds(under, k, [[u.place!, asksFor(under)]]);
      }
    },
    // A full house before they have come, and one that nobody put a bench out for once they have.
    not: (under) => {
      seatsOut(under, under.def.n.seats!);
      crowds(under, 1, [[under.u.place!, 60]]);
      under.s.decor.pop();
      bumpPlaceInputs(under.s);
      crowds(under, 2, [[under.u.place!, 60]]);
    },
  },
  'raise-the-roof': {
    season: 0,
    town: (s) => {
      s.projects.done = [];
      s.projects.active = null;
    },
    way: (under) => {
      const { s, u } = under;
      const p = content.projects.find((x) => x.stages.length >= u.target)!;
      const volunteers = s.residents.slice(3, 8).map((r) => r.id);
      s.projects.active = {
        def: p.id,
        siteId: 1,
        startedBy: 0,
        startedTick: s.tick,
        stage: 0,
        workDay: 0,
        calledBy: 0,
        volunteers,
      };
      atHour(under, 12, day(under, 3));
      expect(u.who).toEqual(volunteers);
      s.projects.active = null;
      s.projects.done.push({ def: p.id, siteId: 1, tick: s.tick });
    },
  },
  'rivers-turn': {
    season: 0,
    way: (under) => {
      const wet = ids(wetPlaces(under.s));
      crowds(under, 4, [
        [wet[0]!, under.u.target - 1],
        [wet[1] ?? wet[0]!, wet[1] ? 1 : under.u.target],
      ]);
    },
  },
  'sledge-road': {
    season: 3,
    way: (under) => {
      for (let k = 1; k <= 5; k++) sell(under, k, Math.ceil(under.u.target / 5));
    },
    // One short of it.
    not: (under) => sell(under, 2, under.u.target - 1),
  },
  soup: {
    season: 2,
    town: (s) => larderOf(s, 5),
    way: ({ s, ctx, u, def, rule }) => {
      const before = foodIn(s);
      while (u.value < u.target) {
        const step = Math.min(def.n.step!, rule.give!.most(s, u, def));
        expect(step).toBe(def.n.step);
        rule.give!.take(s, ctx, u, def, step);
      }
      expect(before - foodIn(s)).toBe(u.target);
    },
    not: ({ s, u, def, rule }) => {
      // The larder keeps its day and a half whatever Saltmarsh is short of.
      for (const b of s.buildings) if (b.rt) for (const g of FOODS) b.rt.store[g] = b.rt.output[g] = 0;
      expect(rule.give!.most(s, u, def)).toBe(0);
    },
  },
  'strong-wind': {
    season: 0,
    way: (under) => {
      const { s, u, def } = under;
      const open = openPlaces(s)
        .filter((p) => !p.sheltered)
        .slice(0, u.target);
      const force = s.hand.season!.force.length;
      for (const p of open) for (let k = 0; k < def.n.pieces!; k++) lend(s, 'hedge', p.tile + 1);
      crowds(
        under,
        2,
        open.map((p) => [p.id, asksFor(under)]),
      );
      expect(s.hand.season!.force.length).toBeGreaterThan(force);
    },
    not: (under) => {
      const { s, u } = under;
      const open = openPlaces(s).filter(
        (p) => !under.s.hand.season!.force.some((e) => e.where?.tile === p.tile),
      );
      crowds(
        under,
        2,
        open.slice(0, u.target + 2).map((p) => [p.id, 30]),
      );
    },
  },
  swarm: {
    season: 1,
    town: (s) => {
      // An orchard far from the thick of the flowers, and flowers all the way to it.
      const flowers = s.decor.filter((d) => tagged(d.def, 'flower')).map(pieceTile);
      const host = s.buildings.find(
        (b) =>
          b.stage === 'built' &&
          b.rt &&
          flowers.some((t) => {
            const d = manhattan(t, doorOf(s, b.id));
            return d >= 24 && d <= 38;
          }),
      )!;
      for (const b of s.buildings) if (b.trade === 'orchard' || b.trade === 'hives') b.trade = 'garden';
      host.def = 'farmstead';
      host.trade = 'orchard';
    },
    way: (under) => {
      const { s, u, def } = under;
      for (let k = 2; k <= 6 && u.value > u.target; k++) {
        // Six beds a morning's flight nearer home, and what is behind them lifted.
        const [at, home] = [u.data[0]!, u.data[1]!];
        for (const d of s.decor.filter((x) => tagged(x.def, 'flower'))) worldIndex(s).decorGrid.remove(d);
        s.decor = s.decor.filter((d) => !tagged(d.def, 'flower'));
        const step = Math.min(def.n.reach! - 1, manhattan(at, home));
        for (let n = 0; n < 6; n++) lend(s, 'flower-bed', toward(at, home, step));
        atHour(under, 6, day(under, k));
        expect(u.value).toBeLessThan(manhattan(at, home));
      }
    },
  },
  'tools-down': {
    season: 0,
    way: (under) => {
      const m = under.s.economy.season.money;
      m[7]! += (under.u.target + 10) * PENNIES_PER_COIN;
      m[2]! += 10 * PENNIES_PER_COIN;
    },
    // Borrowed money is not earned.
    not: (under) => {
      under.s.economy.season.money[10]! += 500 * PENNIES_PER_COIN;
      under.s.economy.season.money[2]! += 10 * PENNIES_PER_COIN;
    },
  },
  'two-ends': {
    season: 0,
    way: (under) => {
      const [top, bottom] = ends(under);
      crowds(under, 2, [
        [top, 30],
        [bottom, 10],
      ]);
      expect(under.u.value).toBe(20);
      const sulking = under.s.residents.filter((r) => r.modifiers.some((m) => m.kind === 'two-ends'));
      expect(sulking.length).toBeGreaterThan(10);
      expect(sulking.length).toBeLessThan(under.s.residents.length - 10);
      crowds(under, 3, [
        [top, 10],
        [bottom, 30],
      ]);
    },
    not: (under) => {
      const [top, bottom] = ends(under);
      for (const k of [2, 3, 4])
        crowds(under, k, [
          [top, 10 + under.u.target],
          [bottom, 10],
        ]);
    },
  },
  wager: {
    season: 1,
    town: (s) => (s.economy.treasury = 300 * PENNIES_PER_COIN),
    way: (under) => {
      expect(under.s.economy.treasury).toBe((300 - under.def.n.stake!) * PENNIES_PER_COIN);
      feast(under.s, under.u.target);
    },
    // As good as theirs is not better.
    not: (under) => feast(under.s, under.u.target - 1),
  },
  wedding: {
    season: 0,
    way: (under) => {
      under.s.festival.guests = under.s.residents.map((r) => r.id);
      atHour(under, 21, day(under, 6));
      delete under.s.festival.guests;
    },
    // One of a couple cannot say it to an empty chair.
    not: (under) => {
      under.s.festival.guests = under.s.residents
        .filter((r) => !r.partner || r.id < r.partner)
        .map((r) => r.id);
      atHour(under, 21, day(under, 6));
      delete under.s.festival.guests;
    },
  },
  'wet-paint': {
    season: 0,
    way: ({ s, u, def }) => {
      paint(s, u.target, (i) => (i % 2 === 0 ? 'butter' : 'sky'));
      expect(paintedRow(s, def.n.gap!).length).toBeGreaterThanOrEqual(u.target);
    },
    not: ({ s, u, def }) => {
      paint(s, u.target, () => 'butter');
      expect(paintedRow(s, def.n.gap!)).toHaveLength(1);
    },
  },
  writer: {
    season: 0,
    way: (under) => {
      const { s, u } = under;
      for (let k = 2; k <= 5; k++) {
        evening(s, day(under, k), [[u.place!, 12]]);
        const row = rowOf(s, u.place!);
        row.sold[row.sold.length - 1] = 3;
        hourOn(s, 22, day(under, k));
        placeIndex(s).byId.get(u.place!)!.parts.lit = 8;
        atHour(under, 22, day(under, k));
      }
      expect(u.value).toBeGreaterThanOrEqual(12);
      expect(new Set(u.places).size).toBe(4);
    },
    not: (under) => {
      for (let k = 2; k <= 5; k++) crowds(under, k, []);
      expect(under.u.data).toHaveLength(5);
    },
  },
};

// --- Lending the village what a card is about -------------------------------------------------------

const FRIEND = { level: 1, points: 0 } as unknown as Resident['friends'][number];
const FOODS = content.goods.flatMap((g, i) => (g.family === 'food' ? [i] : []));

function foodIn(s: WorldState): number {
  let n = 0;
  for (const b of s.buildings) if (b.rt) for (const g of FOODS) n += b.rt.store[g]! + b.rt.output[g]!;
  return n;
}

/** So many days of food in the stores, and nothing in the pantries. */
function larderOf(s: WorldState, days: number): void {
  for (const b of s.buildings) if (b.rt) for (const g of FOODS) b.rt.store[g] = b.rt.output[g] = 0;
  for (const h of s.households) for (const g of FOODS) h.pantry[g] = 0;
  const store = s.buildings.find((b) => b.stage === 'built' && b.def === 'storehouse')!;
  store.rt!.store[FOODS[0]!] = Math.ceil((days * s.residents.length) / 2);
  store.rt!.store[FOODS[1]!] = Math.ceil((days * s.residents.length) / 2);
}

/** Where the fruit is kept, with every other heap of it cleared away. */
function heap(s: WorldState): number[] {
  for (const b of s.buildings) if (b.rt) b.rt.store[FRUIT] = b.rt.output[FRUIT] = 0;
  return s.buildings.find((b) => b.stage === 'built' && b.def === 'storehouse')!.rt!.store;
}

/** Every counter with so much of everything on it. */
function stock(s: WorldState, n: number): void {
  for (const b of s.buildings) {
    const def = content.buildingById.get(b.def);
    if (b.stage !== 'built' || !b.rt || !def?.tags?.some((t) => t === 'market' || t === 'tavern')) continue;
    b.rt.store.fill(n);
    b.rt.input.fill(n);
    b.rt.reservedOut.fill(0);
  }
}

/** A tile `n` steps from one toward another. */
function toward(from: number, to: number, n: number): number {
  let [x, z] = [from % S, Math.floor(from / S)];
  const [tx, tz] = [to % S, Math.floor(to / S)];
  for (let k = 0; k < n; k++) {
    if (Math.abs(tx - x) >= Math.abs(tz - z)) x += Math.sign(tx - x);
    else z += Math.sign(tz - z);
  }
  return z * S + x;
}

/** A bench out past the last house. */
function farOut(s: WorldState): string {
  return `seats:${lend(s, 'bench', 12 * S + 180)}`;
}

/** A place at either end of town. */
function ends(under: Under): [string, string] {
  const [axis, at] = under.u.data as [number, number];
  const along = (t: number): number => (axis === 0 ? t % S : Math.floor(t / S));
  const list = openPlaces(under.s);
  return [list.find((p) => along(p.tile) < at)!.id, list.find((p) => along(p.tile) >= at)!.id];
}

/** Paints the longest row of homes there is, one after another. */
function paint(s: WorldState, n: number, wall: (i: number) => string): void {
  const all = s.buildings.filter((b) => b.stage === 'built' && content.buildingById.get(b.def)?.housing);
  // Any homes will do for the rule: stand them in a row.
  all.slice(0, n).forEach((b, i) => {
    b.rot = 0;
    b.x = 20 + 4 * i;
    b.z = 150;
    b.custom = { wall: wall(i) } as never;
  });
}

function feast(s: WorldState, stars: number): void {
  const index = s.hand.season!.season;
  s.festival.history.push({
    season: (index % 4) as 0 | 1 | 2 | 3,
    year: Math.floor(index / 4),
    festival: 'f',
    stars,
    twist: '',
  });
}

// --- The tests --------------------------------------------------------------------------------------

function laid(card: string): Under {
  const spec = CARDS[card]!;
  const s = turnTo(grown(), spec.season);
  spec.town?.(s);
  return undertake(s, card);
}

describe('every undertaking', () => {
  it('has its two endings here', () => {
    expect(undertakings.filter((u) => !CARDS[u.id]).map((u) => u.id)).toEqual([]);
  });

  for (const def of undertakings) {
    it(`${def.name}: brought off`, () => {
      const under = laid(def.id);
      // The line it has on the day's card, for as long as it is to be done.
      for (const a of handAsks.asks(under.s)) {
        expect(a.text.length, a.text).toBeLessThanOrEqual(TABLE.most);
        expect(a.closes.length, a.closes).toBeLessThanOrEqual(TABLE.mostCloses);
      }
      const points = under.s.renown.points;
      CARDS[def.id]!.way(under);
      const u = judged(under);
      expect(u.kept, `${u.value} of ${u.target}`).toBe(true);
      expect(u.left).toBeGreaterThanOrEqual(0);
      expect(under.s.renown.points).toBe(points + def.renown);
      const page = under.s.chronicle.filter((c) => c.kind === 'undertaking').pop()!;
      expect(page.text).not.toMatch(/[{}]/);
    });

    it(`${def.name}: not this time`, () => {
      const under = laid(def.id);
      const points = under.s.renown.points;
      CARDS[def.id]!.not?.(under);
      const u = judged(under);
      expect(u.kept, `${u.value} of ${u.target}`).toBe(false);
      expect(u.left).toBeUndefined();
      expect(under.s.renown.points).toBe(points);
      const page = under.s.chronicle.filter((c) => c.kind === 'undertaking').pop()!;
      expect(page.text).not.toMatch(/[{}]/);
    });
  }
});

/** What a card asks of a village in its season, or null when it is not asked at all. */
function asked(card: string, village: (s: WorldState) => void): Asked | null {
  const spec = CARDS[card]!;
  const s = turnTo(grown(), spec.season);
  spec.town?.(s);
  village(s);
  bumpPlaceInputs(s);
  return ruleOf(card)!.ask(s, undertakingById.get(card)!);
}

describe('an undertaking is only asked of a town that could bring it off', () => {
  /** So many folk at each of these on every evening they are remembered by. */
  const drew = (s: WorldState, places: readonly Place[], n: number): void => {
    for (const p of places) rowOf(s, p.id).visitors.fill(n);
  };

  it('to keep its lamps lit, where there was a candle for them last night', () => {
    expect(asked('lamplighters-holiday', () => {})).not.toBeNull();
    expect(asked('lamplighters-holiday', (s) => (s.supplies.lamps = []))).toBeNull();
  });

  it('to hear a story out, where a room has held as many of an evening', () => {
    const { least } = undertakingById.get('long-story')!.n;
    expect(asked('long-story', (s) => drew(s, warmPlaces(s), least! - 1))).toBeNull();
    expect(asked('long-story', (s) => drew(s, warmPlaces(s), least!))?.data).toEqual([least]);
  });

  it('to live under one roof, where folk go to the warm at all, or a fire can be put where they are', () => {
    const empty = (shelf: string[]): Asked | null =>
      asked('one-roof', (s) => {
        drew(s, warmPlaces(s), 0);
        s.hearth.unlocked = shelf;
      });
    expect(empty([])).toBeNull();
    const fire = empty(['brazier']);
    expect(fire?.data[0]).toBeGreaterThanOrEqual(undertakingById.get('one-roof')!.n.least!);
  });

  it('to sit up with a ghost, in the middle of most homes of all the places nobody goes to', () => {
    let near = new Map<string, number>();
    const u = asked('ghost', (s) => {
      drew(s, openPlaces(s), 0);
      const could = openPlaces(s).filter(
        (p) => !p.id.startsWith('ice:') && p.seats > p.childSeats && roomWithin(s, 'bench', p.tile, 3),
      );
      near = new Map(could.map((p) => [p.id, homesWithin(s, p.tile, content.places.radius)]));
    });
    expect(near.size).toBeGreaterThan(3);
    expect(near.get(u!.place!)).toBe(Math.max(...near.values()));
  });

  it('to go out on the ice, as many as live near enough to it', () => {
    const { percent, least } = undertakingById.get('early-ice')!.n;
    let near = 0;
    const few = asked('early-ice', (s) => {
      const water = s.map.water.findIndex((w) => w === Water.river);
      near = goers(s).filter((r) => manhattan(homeDoor(s, r), water) <= 20).length;
    });
    expect(few!.target).toBeGreaterThanOrEqual(least!);
    expect(few!.target).toBeLessThanOrEqual(Math.max(least!, Math.ceil((near * percent!) / 100)));
  });
});
