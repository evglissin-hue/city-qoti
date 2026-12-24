// The facts of a brief (docs/spec/23-two-at-the-table.md, 5): one reader a reading (content's `READINGS`),
// each an honest count or name off the town on the morning a petition goes up, and nothing at all when
// there is nothing in it (a count of one, a price that has not moved, a tavern nobody went to). The game
// brings the facts and keeps out of the argument: what a fact is good for is the petition's to say.
//
// It runs at 06:00: "last night" is the evening just closed, "yesterday" the books that closed at midnight.
import { content, MEETING, type PetitionDef, type ReadingId } from '@qoti/content';
import {
  LEDGER_CATEGORIES,
  type LedgerCategoryId,
  MAP_SIZE,
  PENNIES_PER_COIN,
  RoundFlags,
  SEASON_NAMES,
} from '../../constants';
import type { Building, Household, PlaceState, Resident, WorldState } from '../../contracts';
import { Road } from '../../map/layers';
import { roll, rollBits, rollOrder } from '../../rng/roll';
import { findById } from '../../state/entities';
import { shownName } from '../../state/evenings';
import { residentName, townStock } from '../../view/hamlet';
import { coinsText } from '../economy';
import { dayIndex } from '../economy/time';
import { craftDays } from '../masters/craft';
import { masteryKey } from '../masters/api';
import { priceOf } from '../market/api';
import { TIMBER_PER_TREE } from '../production/forestry';
import { pantryFood } from '../residents/needs';
import { doorOf, manhattan, wellsOf } from '../residents/places';
import { hasTrait } from '../residents/traits';
import { goodOutOfSeason } from '../seasons/growing';
import { lanternsStanding } from '../supplies/crate';
import { suppliesDraw } from '../supplies/pieces';
import { innsStanding, roomsStanding } from '../tourism/inns';
import {
  beside,
  doorOfResident,
  eachTileWithin,
  facingHomes,
  type Home,
  isGrownTree,
  isRiver,
  isRoad,
  passings,
  type Spot,
  type Town,
  treeName,
  workName,
  worksAt,
} from './town';
import { fillWords, type Words } from './words';

/** What a reader reads: the town, who brings the side it is for and who brings the other, and the spot. */
export interface Asking {
  t: Town;
  by: Resident;
  against: Resident;
  spot: Spot | undefined;
}

export type Reader = (a: Asking) => Words | null;

/** The facts of a side's brief, said. */
export type Brief = string[];

// --- Small helpers -----------------------------------------------------------------------------------

const good = (id: string): number => content.goodIndex.get(id)!;
const column = (id: LedgerCategoryId): number => LEDGER_CATEGORIES.findIndex((c) => c.id === id);
const FOODS: readonly number[] = content.goods.flatMap((g, i) => (g.family === 'food' ? [i] : []));
const SHELVED: ReadonlySet<string> = new Set(['food', 'treats', 'wares']);

/** `n` alone when there are at least `least`: every sentence is written for more than one. */
function many(n: number, least = 2): Words | null {
  return n >= least ? [['n', n]] : null;
}

/** One of a list, by a roll of the seed on the day: the one a sentence names. */
function one<T extends { id: number }>(t: Town, name: string, list: readonly T[]): T {
  return list[roll(t.state, `fact-${name}`, list.length, t.today)]!;
}

const withTrait = (t: Town, trait: string): Resident[] => t.grown.filter((r) => hasTrait(r, trait));
const atWork = (t: Town, ...what: string[]): Resident[] =>
  t.grown.filter((r) => what.some((w) => worksAt(t.state, r, w)));

/** So many of a list, one of them by name, and that one neither of the two who are asking. */
function named(a: Asking, name: string, list: readonly Resident[], least = 2): Words | null {
  const others = list.filter((r) => r.id !== a.by.id && r.id !== a.against.id);
  if (list.length < least || others.length === 0) return null;
  return [
    ['n', list.length],
    ['a', residentName(one(a.t, name, others))],
  ];
}

function trait(id: string, least = 2): Reader {
  return (a) => named(a, id, withTrait(a.t, id), least);
}

function hands(what: string[], least = 2): Reader {
  return (a) => named(a, what[0]!, atWork(a.t, ...what), least);
}

/** Yesterday's books: units made, or eaten and used, of one good. */
function book(kind: 'produced' | 'consumed', id: string, least: number): Reader {
  return ({ t }) => many(t.state.economy.yesterday[kind][good(id)] ?? 0, least);
}

/** A price that has moved a tenth from what it usually is. */
function price(id: string): Reader {
  return ({ t }) => {
    const g = good(id);
    const now = priceOf(t.state, g);
    const usual = content.goods[g]!.basePrice;
    if (Math.abs(now - usual) * 10 < usual) return null;
    return [
      ['now', coinsText(now)],
      ['usual', coinsText(usual)],
    ];
  };
}

/** The day a household came, for one that did come: nobody born here ever stood at the gate. */
function cameOn(state: WorldState, r: Resident): number {
  return r.parents ? -1 : (findById(state.households, r.householdId)?.arrivedDay ?? -1);
}

/** Whether somebody got as far as a place last night. */
function wasAt(t: Town, r: Resident, place: string): boolean {
  return (
    r.roundDay === t.today - 1 &&
    !!r.round?.some((s) => s.place === place && s.arrived >= 0 && (s.flags & RoundFlags.turnedAway) === 0)
  );
}

/** The people at the tavern last night, by id. */
function atTavern(t: Town): Resident[] {
  const { tavern } = t;
  return tavern ? t.grown.filter((r) => wasAt(t, r, tavern.place.id)) : [];
}

/** The tavern's name, with whatever else a sentence about it needs. */
function atTheTavern(t: Town, words: Words | null): Words | null {
  return t.tavern && words ? [['place', tavernName(t.tavern.row)], ...words] : null;
}

/** What people call it: the name a seat gave it, or what stands there without whose cottage it is by. */
function tavernName(row: PlaceState): string {
  return row.custom ?? row.name.replace(/ (by|on|at) .*$/, '');
}

/** The home whose door has most steps to go to the nearest of some doors, and the steps. */
function farthest(homes: readonly Home[], from: readonly number[]): { home: Home; n: number } | null {
  let best: { home: Home; n: number } | null = null;
  if (from.length === 0) return null;
  for (const home of homes) {
    if (home.people.length === 0) continue;
    let n = Infinity;
    for (const door of from) n = Math.min(n, manhattan(home.door, door));
    if (!best || n > best.n) best = { home, n };
  }
  return best;
}

const familyOf = (h: Home): string => h.people[0]!.family;

/** Doors of the shops, stalls and markets that sell anything. */
function counters(t: Town): Building[] {
  return t.state.buildings.filter(
    (b) =>
      b.stage === 'built' &&
      !!b.rt &&
      (content.buildingById.get(b.def)?.tags?.includes('outlet') ?? false) &&
      !(content.buildingById.get(b.def)?.tags?.includes('storehouse') ?? false),
  );
}

const lived = (t: Town): Home[] => t.homes.filter((h) => h.people.length > 0);
const households = (t: Town): Household[] => t.state.households.filter((h) => h.homeId !== 0);

/** Homes with `within` steps of a tile, and the people in them. */
function peopleNear(t: Town, tile: number, within: number): Resident[] {
  return lived(t).flatMap((h) => (manhattan(h.door, tile) <= within ? h.people : []));
}

/** Pieces with a seat on them. */
export function seatPieces(state: WorldState): number {
  let n = 0;
  for (const d of state.decor) if ((content.decorById.get(d.def)?.seats ?? 0) > 0) n++;
  return n;
}

/** The street of the petition, as the town reads it. */
function streetOf({ t, spot }: Asking): Town['streets'][number] | undefined {
  return spot?.street && t.streets.find((s) => s.street.id === spot.street!.id);
}

/** Times a day the busiest step of a street is walked. */
function streetPassings(t: Town, tiles: readonly number[]): number {
  let n = 0;
  for (const tile of tiles) n = Math.max(n, passings(t.state, tile));
  return n;
}

/** "busiest", "second busiest", "third busiest", or nothing further down. */
function ranked(word: string, rank: number): string | null {
  return rank === 0 ? word : rank === 1 ? `second ${word}` : rank === 2 ? `third ${word}` : null;
}

/** Where a street stands among all of them by a measure. */
function rankOf(t: Town, id: number, measure: (tiles: readonly number[]) => number): number {
  const mine = measure(t.streets.find((s) => s.street.id === id)!.tiles);
  return t.streets.filter((s) => s.street.id !== id && measure(s.tiles) > mine).length;
}

function charmOf(t: Town, tiles: readonly number[]): number {
  let sum = 0;
  for (const tile of tiles) sum += t.state.map.charm[tile]!;
  return Math.round((sum * 10) / Math.max(1, tiles.length));
}

/** The two sides of a street, as homes: those whose walls stand before its line, and those past it. */
function sidesOf(tiles: readonly number[], homes: readonly Home[]): [Home[], Home[]] {
  const along = tiles.length > 1 && tiles[1]! - tiles[0]! === 1;
  const line = along ? Math.floor(tiles[0]! / MAP_SIZE) : tiles[0]! % MAP_SIZE;
  const here: [Home[], Home[]] = [[], []];
  for (const h of homes) here[(along ? h.building.z : h.building.x) < line ? 0 : 1].push(h);
  return here;
}

const areFriends = (a: Resident, b: Resident): boolean =>
  a.friends.some((f) => f.id === b.id && f.level >= 1);

/** Two people from two lists who are friends, the closest first. */
function friendsAcross(a: readonly Home[], b: readonly Home[]): [Resident, Resident] | null {
  let best: [Resident, Resident] | null = null;
  let most = 0;
  for (const h of a)
    for (const r of h.people)
      for (const f of r.friends) {
        if (f.level < 1 || f.points <= most) continue;
        for (const o of b) {
          const other = o.people.find((p) => p.id === f.id);
          if (!other) continue;
          best = [r, other];
          most = f.points;
        }
      }
  return best;
}

/** Last evening's visitors, summed over the places that answer to something. */
function visitorsWhere(t: Town, is: (p: Town['places'][number]) => boolean): number {
  let n = 0;
  for (const p of t.places) if (is(p)) n += p.last;
  return n;
}

const isOut = (p: Town['places'][number]): boolean => p.place.source !== 'porch';

function shopSteps(t: Town, door: number): number {
  let n = Infinity;
  for (const b of counters(t)) n = Math.min(n, manhattan(door, doorOf(t.state, b.id)));
  return n;
}

/** Days since anybody last came over the hill, or since the town began. */
function quietDays(t: Town): number {
  const last = t.state.threats.history[t.state.threats.history.length - 1];
  return last ? t.today - dayIndex(last.tick) : t.today;
}

/** Everybody who is half of a couple, once a couple. */
function couplesOf(t: Town): [Resident, Resident][] {
  const out: [Resident, Resident][] = [];
  for (const a of t.grown) {
    if (a.partner === undefined || a.partner < a.id) continue;
    const b = findById(t.state.residents, a.partner);
    if (b) out.push([a, b]);
  }
  return out;
}

/** Somebody who is up at four and somebody who is up at eight; under one roof all day, when asked. */
function clocks(t: Town, roof: boolean): Words | null {
  const early = withTrait(t, 'early-bird').filter((r) => !roof || r.jobId !== 0);
  const late = withTrait(t, 'night-owl').filter((r) => !roof || r.jobId !== 0);
  const pairs = early.flatMap((a) =>
    late.flatMap((b) => (!roof || a.jobId === b.jobId ? [[a, b] as const] : [])),
  );
  if (pairs.length === 0) return null;
  const [a, b] = pairs[roll(t.state, roof ? 'fact-roof' : 'fact-clocks', pairs.length, t.today)]!;
  const words: [string, string][] = [
    ['a', residentName(a)],
    ['other', residentName(b)],
  ];
  if (roof) words.push(['work', workName(findById(t.state.buildings, a.jobId)!)]);
  return words;
}

/** The most people under one of these roofs, by the family's name. */
function biggest(homes: readonly Home[], least: number): Words | null {
  let best: Home | undefined;
  for (const h of homes) if (h.people.length >= Math.max(least, (best?.people.length ?? 0) + 1)) best = h;
  return best
    ? [
        ['family', familyOf(best)],
        ['n', best.people.length],
      ]
    : null;
}

/** Steps from a door to the river, or no end of them past `most`. */
function riverSteps(state: WorldState, door: number, most: number): number {
  let n = Infinity;
  eachTileWithin(door, most, (tile, steps) => {
    if (steps < n && isRiver(state, tile)) n = steps;
  });
  return n;
}

function isOfTheWater(species: string): boolean {
  return content.wildlifeById.get(species)?.habitats[0]?.[0] === 'wetland';
}

// --- The readings ------------------------------------------------------------------------------------

// One line a reading, in content's order.
const READERS: Record<ReadingId, Reader> = {
  // Who brings it, and who brings the other
  'against-at-tavern': ({ t, against }) =>
    t.tavern && wasAt(t, against, t.tavern.place.id) ? atTheTavern(t, []) : null,
  'against-farms': ({ t, against }) =>
    worksAt(t.state, against, 'farm')
      ? [['work', workName(findById(t.state.buildings, against.jobId)!)]]
      : null,
  'against-fishes': ({ t, against }) => (worksAt(t.state, against, 'fishery') ? [] : null),
  'against-off-street': (a) => {
    const street = streetOf(a);
    const door = doorOfResident(a.t, a.against);
    if (!street || door < 0 || street.homes.some((h) => h.door === door)) return null;
    return many(Math.min(...street.tiles.map((tile) => manhattan(tile, door))), 4);
  },
  'against-watches': ({ t, against }) => (t.state.watch.members.includes(against.id) ? [] : null),
  'by-and-friend': ({ t, by }) => {
    const door = doorOfResident(t, by);
    const best = by.friends.filter((f) => f.level >= 2).sort((a, b) => b.points - a.points || a.id - b.id);
    for (const f of best) {
      const other = findById(t.state.residents, f.id);
      if (!other || other.householdId === by.householdId || other.stage === 'child') continue;
      const to = doorOfResident(t, other);
      const n = manhattan(door, to);
      if (door < 0 || to < 0 || n < 8) continue;
      // Nothing to sit on near the middle of the way.
      const x = Math.floor(((door % MAP_SIZE) + (to % MAP_SIZE)) / 2);
      const z = Math.floor((Math.floor(door / MAP_SIZE) + Math.floor(to / MAP_SIZE)) / 2);
      if (
        t.places.some((p) => isOut(p) && p.place.seats > 0 && manhattan(p.place.tile, z * MAP_SIZE + x) <= 3)
      )
        continue;
      return [
        ['other', residentName(other)],
        ['n', n],
      ];
    }
    return null;
  },
  'by-arrived': ({ t, by }) => {
    const came = cameOn(t.state, by);
    return came < 0 ? null : many(t.today - came, 3);
  },
  'by-purse': ({ t, by }) => {
    const mine = findById(t.state.households, by.householdId)?.savings ?? 0;
    const n = t.state.households.filter((h) => h.savings > mine).length;
    return n < 3
      ? null
      : [
          ['coins', coinsText(mine)],
          ['n', n],
        ];
  },
  'by-spare-room': ({ t, by }) => {
    const home = t.homeOf.get(by.id);
    return home ? many(home.room - home.people.length) : null;
  },
  'by-tavern': ({ t, by }) => {
    const door = doorOfResident(t, by);
    if (!t.tavern || door < 0) return null;
    const n = manhattan(door, t.tavern.place.tile);
    return n <= 14 ? atTheTavern(t, many(n)) : null;
  },
  'by-tree': ({ t, by, spot }) => {
    const door = doorOfResident(t, by);
    const n = spot && door >= 0 ? manhattan(door, spot.tile) : Infinity;
    return n <= 14 ? many(n) : null;
  },
  'by-work-tree': ({ t, by, spot }) => {
    const door = by.jobId ? doorOf(t.state, by.jobId) : -1;
    const n = spot && door >= 0 ? manhattan(door, spot.tile) : Infinity;
    return n <= 20 ? many(n) : null;
  },
  'by-worked': ({ t, by }) => {
    const job = findById(t.state.buildings, by.jobId);
    const came = findById(t.state.households, by.householdId)?.arrivedDay ?? t.today;
    // An apprentice's days count double toward the craft; on the calendar they are days.
    return job ? many(Math.min(craftDays(by, masteryKey(job)), t.today - came), 8) : null;
  },

  // People, by what they are
  children: ({ t }) => many(t.people.length - t.grown.length, 3),
  couples: ({ t }) => many(couplesOf(t).length),
  'couples-apart': ({ t }) => {
    const apart = couplesOf(t).filter(([a, b]) => a.jobId !== 0 && b.jobId !== 0 && a.jobId !== b.jobId);
    if (apart.length < 2) return null;
    const [a, b] = apart[roll(t.state, 'fact-couple', apart.length, t.today)]!;
    return [
      ['n', apart.length],
      ['a', residentName(a)],
      ['other', residentName(b)],
    ];
  },
  cross: ({ t }) => many(t.grown.filter((r) => r.mood < 40).length),
  'early-birds': trait('early-bird'),
  elders: (a) =>
    named(
      a,
      'elders',
      a.t.grown.filter((r) => r.stage === 'elder'),
    ),
  fishers: hands(['fishery']),
  friendless: ({ t }) => {
    const alone = t.grown.filter((r) => !r.friends.some((f) => f.level >= 1));
    // The one it names has been here longest: time enough to have tried.
    let who: Resident | undefined;
    let days = 5;
    for (const r of alone) {
      const came = cameOn(t.state, r);
      if (came >= 0 && t.today - came > days) {
        days = t.today - came;
        who = r;
      }
    }
    if (alone.length < 2 || !who) return null;
    return [
      ['n', alone.length],
      ['a', residentName(who)],
      ['days', days],
    ];
  },
  'friends-not-met': ({ t }) => {
    let best: [Resident, Resident] | null = null;
    let days = 2;
    for (const a of t.grown)
      for (const f of a.friends) {
        if (f.id < a.id || f.level < 1 || t.today - f.lastMet <= days) continue;
        const b = findById(t.state.residents, f.id);
        if (!b || b.stage === 'child' || b.householdId === a.householdId || !t.homeOf.has(b.id)) continue;
        best = [a, b];
        days = t.today - f.lastMet;
      }
    if (!best) return null;
    const n = manhattan(doorOfResident(t, best[0]), doorOfResident(t, best[1]));
    if (n < 2) return null;
    return [
      ['a', residentName(best[0])],
      ['other', residentName(best[1])],
      ['days', days],
      ['n', n],
    ];
  },
  'green-fingers': trait('green-fingered'),
  haulers: hands(['porter', 'cart-shed']),
  idle: ({ t }) => many(t.grown.filter((r) => r.stage !== 'elder' && r.jobId === 0).length),
  'inn-hands': hands(['inn']),
  'neighbors-not-friends': ({ t }) => {
    const homes = lived(t);
    let best: [Resident, Resident] | null = null;
    let days = 8;
    for (let i = 0; i < homes.length; i++)
      for (let j = i + 1; j < homes.length; j++) {
        if (manhattan(homes[i]!.door, homes[j]!.door) > 3) continue;
        const a = homes[i]!.people.find((r) => r.stage !== 'child');
        const b = homes[j]!.people.find((r) => r.stage !== 'child');
        if (!a || !b || a.householdId === b.householdId || areFriends(a, b)) continue;
        const [came, too] = [cameOn(t.state, a), cameOn(t.state, b)];
        const n = came < 0 || too < 0 ? 0 : t.today - Math.max(came, too);
        if (n <= days) continue;
        best = [a, b];
        days = n;
      }
    return (
      best && [
        ['a', residentName(best[0])],
        ['other', residentName(best[1])],
        ['days', days],
      ]
    );
  },
  'night-owls': trait('night-owl'),
  'old-alone': ({ t }) => many(lived(t).filter((h) => h.people.every((r) => r.stage === 'elder')).length),
  'orchard-hands': hands(['orchard']),
  practical: trait('practical', 3),
  'river-folk': ({ t }) => many(t.people.filter((r) => r.species === 'otter').length, 3),
  romantics: trait('romantic'),
  shy: trait('shy'),
  sporty: trait('sporty'),
  'sweet-tooths': trait('sweet-tooth'),
  thrifty: trait('thrifty'),
  'two-clocks': ({ t }) => clocks(t, false),
  'two-clocks-one-roof': ({ t }) => clocks(t, true),
  watch: ({ t }) => {
    const n = t.state.watch.members.length;
    return n < 2
      ? null
      : [
          ['n', n],
          ['m', t.people.length - n],
        ];
  },
  workers: ({ t }) => many(t.grown.filter((r) => r.jobId !== 0).length, 8),
  'work-walk': ({ t }) => {
    let who: Resident | undefined;
    let n = 14;
    for (const r of t.grown) {
      const [home, work] = [doorOfResident(t, r), r.jobId ? doorOf(t.state, r.jobId) : -1];
      if (home < 0 || work < 0 || manhattan(home, work) <= n) continue;
      n = manhattan(home, work);
      who = r;
    }
    return who
      ? [
          ['a', residentName(who)],
          ['n', n],
        ]
      : null;
  },

  // Homes and families
  'big-family': ({ t }) => biggest(lived(t), 5),
  'empty-homes': ({ t }) => many(t.homes.filter((h) => h.people.length === 0).length),
  'empty-larders': ({ t }) => many(households(t).filter((h) => pantryFood(h) === 0).length),
  families: ({ t }) => many(households(t).length, 4),
  'full-homes': ({ t }) => many(lived(t).filter((h) => h.people.length >= h.room).length, 3),
  'lonely-house': ({ t }) => {
    const homes = lived(t);
    let best: Home | undefined;
    let far = 7;
    for (const h of homes) {
      let n = Infinity;
      for (const o of homes) if (o !== h) n = Math.min(n, manhattan(h.door, o.door));
      if (n < Infinity && n > far) {
        far = n;
        best = h;
      }
    }
    return best
      ? [
          ['family', familyOf(best)],
          ['n', far],
        ]
      : null;
  },
  'newest-family': ({ t }) => {
    const came = households(t).filter((h) => h.arrivedDay >= 0 && t.today - h.arrivedDay >= 2);
    if (came.length < 2) return null;
    const last = came.reduce((a, b) => (b.arrivedDay > a.arrivedDay ? b : a));
    const n = t.today - last.arrivedDay;
    return n > 48
      ? null
      : [
          ['family', last.family],
          ['n', n],
        ];
  },
  'one-baker': ({ t }) => {
    const bakers = t.state.buildings.filter((b) => b.trade === 'baker' && b.stage === 'built');
    return bakers.length === 1 ? many(t.people.length, 12) : null;
  },
  purses: ({ t }) => {
    const all = households(t);
    if (all.length < 4) return null;
    const rich = all.reduce((a, b) => (b.savings > a.savings ? b : a));
    const poor = all.reduce((a, b) => (b.savings < a.savings ? b : a));
    if (rich.savings < 10 * PENNIES_PER_COIN || rich.savings < poor.savings * 4) return null;
    return [
      ['family', rich.family],
      ['rich', coinsText(rich.savings)],
      ['poor', poor.savings === 0 ? 'nothing' : coinsText(poor.savings)],
    ];
  },
  'same-breakfast': ({ t }) => {
    const same = households(t).filter(
      (h) => h.recentFoods.length >= 3 && h.recentFoods.every((g) => g === h.recentFoods[0]),
    );
    if (same.length < 2) return null;
    const h = one(t, 'breakfast', same);
    return [
      ['n', same.length],
      ['family', h.family],
      ['food', content.goods[h.recentFoods[0]!]!.label],
    ];
  },
  'spare-beds': ({ t }) =>
    many(
      lived(t).reduce((n, h) => n + Math.max(0, h.room - h.people.length), 0),
      3,
    ),
  'thin-purses': ({ t }) =>
    many(households(t).filter((h) => h.savings < 5 * priceOf(t.state, good('bread'))).length),
  doors: ({ t }) => many(lived(t).length, 6),

  // Evenings
  'busiest-place': ({ t }) => {
    const best = t.places
      .filter((p) => isOut(p) && p.place.seats >= 2)
      .reduce<Town['places'][number] | null>((a, b) => (!a || b.last > a.last ? b : a), null);
    if (!best || best.last <= best.place.seats) return null;
    return [
      ['where', shownName(best.row)],
      ['n', best.last],
      ['seats', best.place.seats],
    ];
  },
  cider: ({ t }) => {
    const row = t.tavern?.row;
    return atTheTavern(t, many(row?.customers?.[good('cider')] ?? 0, 3));
  },
  'empty-places': ({ t }) => {
    // Not on a night nobody was out anyway.
    const tally = t.state.evenings.tonight;
    if (tally.out * 3 < tally.grownups) return null;
    const empty = t.places.filter(
      (p) => isOut(p) && p.place.seats > p.place.childSeats && p.last === 0 && t.today - p.row.firstDay >= 3,
    );
    if (empty.length < 2) return null;
    const p = empty[roll(t.state, 'fact-empty', empty.length, t.today)]!;
    return [
      ['n', empty.length],
      ['where', shownName(p.row)],
    ];
  },
  'far-from-a-seat': ({ t }) => {
    const seats = t.places
      .filter((p) => isOut(p) && p.place.seats > p.place.childSeats)
      .map((p) => p.place.tile);
    const far = farthest(t.homes, seats);
    const who = far?.home.people.find((r) => r.stage !== 'child');
    return who && far!.n >= 8
      ? [
          ['a', residentName(who)],
          ['n', far!.n],
        ]
      : null;
  },
  'friends-made': ({ t }) => {
    let n = 0;
    for (const e of [...t.state.evenings.history, t.state.evenings.tonight])
      if (t.today - e.day <= 7) n += e.friendships;
    return many(n);
  },
  'last-festival': ({ t }) => {
    const o = t.state.festival.outcome;
    if (!o || o.invited === undefined || o.attendance < 3 || o.invited - o.attendance < 3) return null;
    return [
      ['asked', o.invited],
      ['came', o.attendance],
    ];
  },
  benches: ({ t }) => many(seatPieces(t.state), 3),
  seats: ({ t }) => {
    let n = 0;
    for (const p of t.places) if (isOut(p)) n += p.place.seats;
    return n < 3 || n >= t.people.length
      ? null
      : [
          ['n', n],
          ['m', t.people.length],
        ];
  },
  'stayed-in': ({ t }) => {
    const e = t.state.evenings.tonight;
    return e.day === t.today - 1 ? many(e.grownups - e.out, 3) : null;
  },
  stood: ({ t }) =>
    t.state.evenings.tonight.day === t.today - 1 ? many(t.state.evenings.tonight.stood) : null,
  strollers: ({ t }) =>
    many(
      visitorsWhere(t, (p) => p.place.kinds.includes('walk')),
      3,
    ),
  tavern: ({ t }) => {
    const n = t.tavern?.last ?? 0;
    const grown = Math.max(1, t.grown.length);
    if (n < 6) return null;
    const tenth = Math.max(1, Math.min(9, Math.round((10 * n) / grown)));
    return atTheTavern(t, [
      ['n', n],
      ['tenth', tenth],
      ['rest', 10 - tenth],
    ]);
  },
  'tavern-and-work': ({ t }) => {
    const due = atTavern(t).filter((r) => r.jobId !== 0);
    if (due.length < 3) return null;
    // Somebody with something to lift, when there is anybody.
    const lifts = due.filter((r) =>
      ['builder', 'porter', 'workshop', 'farm'].some((w) => worksAt(t.state, r, w)),
    );
    const who = one(t, 'due', lifts.length > 0 ? lifts : due);
    return atTheTavern(t, [
      ['n', due.length],
      ['a', residentName(who)],
      ['work', workName(findById(t.state.buildings, who.jobId)!)],
    ]);
  },
  'tavern-beds': ({ t }) =>
    atTheTavern(t, many(t.tavern ? peopleNear(t, t.tavern.place.tile, 10).length : 0, 4)),
  'tavern-children': ({ t }) =>
    atTheTavern(
      t,
      many(t.tavern ? peopleNear(t, t.tavern.place.tile, 14).filter((r) => r.stage === 'child').length : 0),
    ),
  'tavern-till': ({ t }) => {
    const row = t.tavern?.row;
    const took = row?.takings[row.takings.length - 1] ?? 0;
    return took >= 5 * PENNIES_PER_COIN ? atTheTavern(t, [['coins', coinsText(took)]]) : null;
  },
  'tavern-walk': ({ t }) => {
    let who: Resident | undefined;
    let n = 14;
    for (const r of atTavern(t)) {
      const door = doorOfResident(t, r);
      if (door < 0 || manhattan(door, t.tavern!.place.tile) <= n) continue;
      n = manhattan(door, t.tavern!.place.tile);
      who = r;
    }
    return who
      ? atTheTavern(t, [
          ['a', residentName(who)],
          ['n', n],
        ])
      : null;
  },
  'under-trees': ({ t }) =>
    many(
      visitorsWhere(t, (p) => p.place.tiles.some((tile) => isGrownTree(t.state, tile))),
      3,
    ),
  'water-last-night': ({ t }) =>
    many(
      visitorsWhere(t, (p) => p.place.parts.water > 0),
      3,
    ),

  // The street it is about
  'street-busy': (a) => {
    const street = streetOf(a);
    const rank =
      street &&
      ranked(
        'busiest',
        rankOf(a.t, street.street.id, (tiles) => streetPassings(a.t, tiles)),
      );
    return rank && a.t.streets.length >= 3 ? [['rank', rank]] : null;
  },
  'street-charm': (a) => {
    const street = streetOf(a);
    const rank =
      street &&
      ranked(
        'prettiest',
        rankOf(a.t, street.street.id, (tiles) => charmOf(a.t, tiles)),
      );
    return rank && a.t.streets.length >= 4
      ? [
          ['rank', rank],
          ['m', a.t.streets.length],
        ]
      : null;
  },
  'street-doors': (a) => {
    const street = streetOf(a);
    return street ? many(facingHomes(street.homes, street.tiles).length, 4) : null;
  },
  'street-family': (a) => biggest(streetOf(a)?.homes ?? [], 5),
  'street-friends': (a) => {
    const street = streetOf(a);
    const pair = street && friendsAcross(...sidesOf(street.tiles, street.homes));
    return pair
      ? [
          ['a', residentName(pair[0])],
          ['other', residentName(pair[1])],
        ]
      : null;
  },
  'street-length': (a) => many(streetOf(a)?.tiles.length ?? 0, 8),
  'street-people': (a) =>
    many(
      (streetOf(a)?.homes ?? []).reduce((n, h) => n + h.people.length, 0),
      6,
    ),
  'street-shops': (a) => {
    const street = streetOf(a);
    if (!street) return null;
    const doors = new Set(street.tiles);
    return many(counters(a.t).filter((b) => doors.has(doorOf(a.t.state, b.id))).length);
  },
  'street-shy': (a) =>
    many((streetOf(a)?.homes ?? []).flatMap((h) => h.people.filter((r) => hasTrait(r, 'shy'))).length),
  'street-strangers': (a) => {
    const street = streetOf(a);
    if (!street) return null;
    const lives = street.homes.filter((h) => h.people.length > 0);
    const [left, right] = sidesOf(street.tiles, lives);
    if (left.length === 0 || right.length === 0 || friendsAcross(left, right)) return null;
    return many(lives.length, 4);
  },
  'street-walkers': (a) => many(streetPassings(a.t, streetOf(a)?.tiles ?? []), 10),

  // The tree it is about
  'tree-homes': ({ t, spot }) =>
    many(spot ? lived(t).filter((h) => manhattan(h.door, spot.tile) <= 6).length : 0),
  'tree-next': ({ t, spot }) => {
    let n = Infinity;
    if (spot)
      eachTileWithin(spot.tile, 30, (tile, steps) => {
        if (steps > 0 && steps < n && isGrownTree(t.state, tile)) n = steps;
      });
    return n < Infinity ? many(n, 4) : null;
  },
  'tree-timber': ({ t }) => {
    const takes = content.buildingById.get('cottage')?.cost?.goods?.find(([g]) => g === 'timber')?.[1] ?? 0;
    if (takes <= TIMBER_PER_TREE) return null;
    return [
      ['n', TIMBER_PER_TREE],
      ['m', takes],
      ['coins', coinsText(TIMBER_PER_TREE * priceOf(t.state, good('timber')))],
    ];
  },
  'tree-walkers': ({ t, spot }) => {
    let n = 0;
    if (spot)
      for (const tile of beside(spot.tile))
        if (isRoad(t.state, tile)) n = Math.max(n, passings(t.state, tile));
    return many(n, 6);
  },
  'grown-trees': ({ t }) => {
    let n = 0;
    eachTileWithin(t.heart, 24, (tile) => {
      if (isGrownTree(t.state, tile)) n++;
    });
    return n < 5
      ? null
      : [
          ['n', n],
          ['m', n - 1],
        ];
  },

  // Lanes, doors and what is carried
  'busiest-street': ({ t }) => {
    let best: Town['streets'][number] | undefined;
    let most = 9;
    for (const s of t.streets) {
      const n = streetPassings(t, s.tiles);
      if (n > most) {
        most = n;
        best = s;
      }
    }
    return best && t.streets.length >= 3 ? [['where', best.name]] : null;
  },
  'hall-beds': ({ t }) => many(t.hall ? peopleNear(t, t.heart, 10).length : 0, 4),
  'gate-walkers': ({ t }) => {
    let n = 0;
    for (const b of t.state.buildings)
      if (b.def === 'gate' && b.stage === 'built') n = Math.max(n, passings(t.state, b.z * MAP_SIZE + b.x));
    return n < 6
      ? null
      : [
          ['n', n],
          ['coins', n < PENNIES_PER_COIN ? `${n} pennies` : coinsText(n)],
        ];
  },
  lanes: ({ t }) => {
    let n = 0;
    for (const v of t.state.map.road) if (v !== Road.none) n++;
    const m = lived(t).length;
    return n < 40 || m < 4
      ? null
      : [
          ['n', n],
          ['m', m],
        ];
  },
  loads: ({ t }) =>
    many(
      t.state.logistics.flows.reduce((n, f) => n + f[2], 0),
      21,
    ),
  'noisy-doors': ({ t }) =>
    many(lived(t).filter((h) => t.state.map.charmNoise[h.door]! >= content.places.noisyNoise).length, 3),
  'quiet-street': ({ t }) => {
    let best: Town['streets'][number] | undefined;
    let least = 41;
    for (const s of t.streets) {
      const n = streetPassings(t, s.tiles);
      if (n < 2 || n >= least || s.homes.filter((h) => h.people.length > 0).length < 2) continue;
      least = n;
      best = s;
    }
    return best
      ? [
          ['where', best.name],
          ['n', least],
        ]
      : null;
  },
  'shop-walk': ({ t }) => {
    const far = farthest(
      t.homes,
      counters(t).map((b) => doorOf(t.state, b.id)),
    );
    if (!far || far.n < 12) return null;
    return [
      ['family', familyOf(far.home)],
      ['n', far.n],
      ['twice', far.n * 2],
    ];
  },
  sites: ({ t }) => {
    const n = t.state.buildings.filter(
      (b) =>
        b.stage === 'construction' &&
        !!b.rt?.construction?.needs.some((need, g) => need > (b.rt!.construction!.delivered[g] ?? 0)),
    ).length;
    if (n === 0) return null;
    return [['sites', n === 1 ? 'one building is' : fillWords('{n} buildings are', [['n', n]])]];
  },
  'stuck-in-store': ({ t }) => {
    const shops = counters(t);
    if (shops.length === 0) return null;
    let best: { g: number; n: number; from: Building } | null = null;
    for (let g = 0; g < content.goods.length; g++) {
      // Somebody asked for it yesterday, and no shop has any.
      if (!SHELVED.has(content.goods[g]!.family) || (t.state.market.demand[g] ?? 0) === 0) continue;
      if (shops.some((b) => (b.rt!.store[g] ?? 0) > 0)) continue;
      for (const b of t.state.buildings) {
        if (b.stage !== 'built' || !content.buildingById.get(b.def)?.tags?.includes('storehouse')) continue;
        const n = b.rt?.store[g] ?? 0;
        if (n >= 3 && (!best || n > best.n)) best = { g, n, from: b };
      }
    }
    if (!best) return null;
    const steps = shopSteps(t, doorOf(t.state, best.from.id));
    return steps < 4
      ? null
      : [
          ['good', content.goods[best.g]!.label],
          ['n', best.n],
          ['steps', steps],
        ];
  },
  'well-walk': ({ t }) => {
    const wells = wellsOf(t.state).filter((b) => b.stage === 'built');
    const far = farthest(
      t.homes,
      wells.map((b) => doorOf(t.state, b.id)),
    );
    if (!far || far.n < 7) return null;
    return [
      ['family', familyOf(far.home)],
      ['n', far.n],
      // Snow makes every step a third longer again.
      ['m', Math.round((far.n * 4) / 3)],
    ];
  },
  wheels: ({ t }) => {
    const n = atWork(t, 'porter').length + t.state.carts.length;
    const m = t.people.length - n;
    if (n < 2 || m < n * 2) return null;
    return [
      ['n', n],
      ['m', m],
      ['each', Math.round(m / n)],
    ];
  },

  // Work and stores
  'bread-left': ({ t }) => {
    const n = townStock(t.state)[good('bread')] ?? 0;
    return n >= t.people.length
      ? null
      : [
          ['n', n],
          ['m', t.people.length],
        ];
  },
  'candle-price': ({ t }) => [['coins', coinsText(priceOf(t.state, good('candles')))]],
  candles: ({ t }) => {
    const n = t.state.economy.yesterday.consumed[good('candles')] ?? 0;
    return n < 4
      ? null
      : [
          ['n', n],
          ['coins', coinsText(n * priceOf(t.state, good('candles')))],
        ];
  },
  'fruit-eaten': book('consumed', 'fruit', 4),
  'loaves-eaten': book('consumed', 'bread', 8),
  'fish-landed': book('produced', 'fish', 3),
  'fruit-picked': book('produced', 'fruit', 4),
  'loaves-baked': book('produced', 'bread', 6),
  made: ({ t }) =>
    many(
      t.state.economy.yesterday.produced.reduce((n, v) => n + v, 0),
      15,
    ),
  vegetables: book('produced', 'vegetables', 4),
  bought: ({ t }) =>
    many(
      (t.state.market.bought ?? []).reduce((n, v) => n + v, 0),
      12,
    ),
  farms: ({ t }) => {
    const farms = t.state.buildings.filter(
      (b) => b.stage === 'built' && b.trade !== undefined && content.tradeById.get(b.trade)?.zone === 'farms',
    );
    if (farms.length < 2) return null;
    const steps = Math.min(...farms.map((b) => manhattan(doorOf(t.state, b.id), t.heart)));
    return steps < 2
      ? null
      : [
          ['n', farms.length],
          ['steps', steps],
        ];
  },
  'food-days': ({ t }) => {
    const stock = townStock(t.state);
    let have = 0;
    let eaten = 0;
    for (const g of FOODS) {
      have += stock[g] ?? 0;
      eaten += t.state.economy.yesterday.consumed[g] ?? 0;
    }
    const n = eaten > 0 ? Math.floor(have / eaten) : 0;
    return n > 30 ? null : many(n);
  },
  'fruit-in-store': ({ t }) => {
    const n = townStock(t.state)[good('fruit')] ?? 0;
    return n < 5
      ? null
      : [
          ['n', n],
          ['m', n - 1],
        ];
  },
  'fruit-price': ({ t }) => [['coins', coinsText(priceOf(t.state, good('fruit')))]],
  gardens: ({ t }) =>
    many(
      t.state.buildings.filter(
        (b) => b.stage === 'built' && (b.trade === 'market-garden' || b.def === 'garden-bed'),
      ).length,
    ),
  'grain-price': price('grain'),
  'loaf-price': price('bread'),
  'no-fruit': ({ t }) =>
    goodOutOfSeason(t.state, 'fruit') ? [['season', SEASON_NAMES[t.season]!.toLowerCase()]] : null,
  shops: ({ t }) => {
    const n = counters(t).length;
    return n < 3
      ? null
      : [
          ['n', n],
          ['m', t.people.length],
        ];
  },
  'stores-worth': ({ t }) => {
    let worth = 0;
    for (const b of t.state.buildings) {
      if (b.stage !== 'built' || !b.rt || !content.buildingById.get(b.def)?.tags?.includes('storehouse'))
        continue;
      b.rt.store.forEach((n, g) => (worth += n * priceOf(t.state, g)));
    }
    const coins = Math.floor(worth / PENNIES_PER_COIN);
    return coins < 20 ? null : [['coins', coinsText(coins * PENNIES_PER_COIN)]];
  },
  treasury: ({ t }) => {
    const cost = Math.round((t.state.economy.yesterday.money[column('upkeep')] ?? 0) / PENNIES_PER_COIN);
    const box = Math.floor(t.state.economy.treasury / PENNIES_PER_COIN);
    if (cost < 2 || box < 10) return null;
    return [
      ['coins', coinsText(box * PENNIES_PER_COIN)],
      ['cost', coinsText(cost * PENNIES_PER_COIN)],
    ];
  },
  workplaces: ({ t }) =>
    many(
      t.state.buildings.filter(
        (b) => b.stage === 'built' && b.trade !== undefined && b.rt!.workers.length > 0,
      ).length,
      4,
    ),

  // The orchard, the river and what lives there
  'orchard-child': ({ t }) => {
    const orchards = t.state.buildings.filter((b) => b.trade === 'orchard' && b.stage === 'built');
    let who: Resident | undefined;
    let n = 40;
    for (const r of t.people) {
      if (r.stage !== 'child') continue;
      const door = doorOfResident(t, r);
      if (door < 0) continue;
      for (const b of orchards) {
        const steps = manhattan(door, doorOf(t.state, b.id));
        if (steps >= n || steps < 2) continue;
        n = steps;
        who = r;
      }
    }
    return who
      ? [
          ['a', residentName(who)],
          ['n', n],
        ]
      : null;
  },
  bank: ({ t }) => {
    let n = 0;
    eachTileWithin(t.heart, 26, (tile) => {
      if (t.state.map.water[tile] === 0 && beside(tile).some((b) => isRiver(t.state, b))) n++;
    });
    return many(n, 10);
  },
  'bank-beds': ({ t }) => {
    let n = 0;
    for (const h of lived(t)) if (riverSteps(t.state, h.door, 8) <= 8) n += h.people.length;
    return many(n, 5);
  },
  'river-wildlife': ({ t }) => {
    const seen = t.state.nature.guide.filter((e) => e.count >= 2 && isOfTheWater(e.species));
    if (seen.length === 0) return null;
    const e = seen.reduce((a, b) =>
      rollBits(t.state, `fact-${b.species}`, t.today) > rollBits(t.state, `fact-${a.species}`, t.today)
        ? b
        : a,
    );
    const name = content.wildlifeById.get(e.species)!.name.toLowerCase();
    return [
      ['wild', `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`],
      ['n', e.count],
    ];
  },
  'river-guide': ({ t }) => many(t.state.nature.guide.filter((e) => isOfTheWater(e.species)).length),
  'river-near': ({ t }) => {
    let best: Home | undefined;
    let n = 16;
    for (const h of lived(t)) {
      const steps = riverSteps(t.state, h.door, n - 1);
      if (steps >= n || steps < 2) continue;
      n = steps;
      best = h;
    }
    return best
      ? [
          ['family', familyOf(best)],
          ['n', n],
        ]
      : null;
  },
  guide: ({ t }) => many(t.state.nature.guide.length, 3),
  'guide-blank': ({ t }) => many(content.wildlife.length - t.state.nature.guide.length, 3),

  // The night
  asleep: ({ t }) => {
    const up = withTrait(t, 'night-owl').length + t.state.watch.duty.length;
    return many(t.people.length - up, 10);
  },
  'dark-lanterns': ({ t }) =>
    suppliesDraw(t.state) && t.state.supplies.night === t.today - 1
      ? many(lanternsStanding(t.state) - t.state.supplies.lamps.length)
      : null,
  lanterns: ({ t }) => many(lanternsStanding(t.state), 6),
  'cold-last-winter': ({ t }) => (t.season === 3 ? null : many(t.state.warmth.coldHouseholds.length)),
  'quiet-nights': ({ t }) => many(quietDays(t), 9),
  raid: ({ t }) => {
    const took = t.state.threats.history.filter((h) => h.stolen > 1);
    const last = took[took.length - 1];
    if (!last) return null;
    const days = t.today - dayIndex(last.tick);
    return days < 2 || days > 48
      ? null
      : [
          ['days', days],
          ['n', last.stolen],
        ];
  },
  'drying-day': ({ t }) => {
    const { today } = t.state.weather;
    return t.season !== 3 && (today === 'clear' || today === 'heat') ? [] : null;
  },
  'guests-so-far': ({ t }) => {
    // This season's own count started again this morning: the books of the one before say what they left.
    const pennies = t.state.economy.lastSeason?.money[column('visitors')] ?? 0;
    const n = t.state.tourism.next - 1;
    return n < 3 || pennies < 5 * PENNIES_PER_COIN
      ? null
      : [
          ['n', n],
          ['coins', coinsText(pennies)],
        ];
  },
  'inn-rooms': ({ t }) => {
    if (innsStanding(t.state).length === 0) return null;
    const m = t.state.tourism.guests.length;
    const n = roomsStanding(t.state) - m;
    return n < 2
      ? null
      : [
          ['n', n],
          ['m', m],
        ];
  },
  guests: ({ t }) => many(t.state.tourism.guests.length),
};

// --- The brief ---------------------------------------------------------------------------------------

/** What any sentence about a spot can say of it. */
export function spotWords(t: Town, spot: Spot | undefined): [string, string][] {
  if (!spot) return [];
  const words: [string, string][] = [];
  if (spot.street) words.push(['street', shownName(spot.street)]);
  if (isGrownTree(t.state, spot.tile)) words.push(['tree', treeName(t.state, spot.tile)]);
  return words;
}

/** What a reading says of this town this morning, or null. For the tests, and for whoever adds one. */
export function readFact(id: ReadingId, a: Asking): Words | null {
  return READERS[id](a);
}

const PEOPLE: ReadonlySet<string> = new Set(['a', 'other', 'by', 'against']);

/** Somebody named twice in a sentence is named in full once and by their first name after that. */
export function firstNames(text: string, words: Words): string {
  let out = text;
  for (const [k, v] of words) {
    if (!PEOPLE.has(k) || typeof v !== 'string') continue;
    const at = out.indexOf(v);
    if (at < 0) continue;
    const head = out.slice(0, at + v.length);
    out =
      head +
      out
        .slice(head.length)
        .split(v)
        .join(v.slice(0, v.indexOf(' ')));
  }
  return out;
}

/**
 * The brief for one side: the strongest thing the town has to say for it, and two more of the next few,
 * by a roll of the season, so that one petition argued in two towns is two arguments.
 */
export function briefFor(
  t: Town,
  def: PetitionDef,
  side: 0 | 1,
  people: readonly [Resident, Resident],
  spot: Spot | undefined,
): Brief {
  const { custom, facts } = def.sides[side];
  const by = people[side];
  const against = people[side === 0 ? 1 : 0];
  const known: Words = [
    ['town', t.state.settings.townName],
    ['by', residentName(by)],
    ['against', residentName(against)],
    ...spotWords(t, spot),
  ];
  const said: { rank: number; text: string }[] = [];
  for (const [rank, f] of facts.entries()) {
    if (said.length === MEETING.among) break;
    const words = READERS[f.reads]({ t, by, against, spot });
    if (!words) continue;
    const line = f.says[roll(t.state, `says-${custom}-${f.reads}`, f.says.length, t.today)]!;
    said.push({ rank, text: firstNames(fillWords(line, words, known), [...words, ...known]) });
  }
  const rest = rollOrder(t.state, `brief-${custom}`, said.slice(1), t.today).slice(0, MEETING.facts - 1);
  return [...said.slice(0, 1), ...rest].sort((a, b) => a.rank - b.rank).map((f) => f.text);
}
