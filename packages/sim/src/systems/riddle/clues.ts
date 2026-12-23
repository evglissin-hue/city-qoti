// A riddle's clues (docs/spec/23-two-at-the-table.md, 4; content/riddleClues.ts has their words). Each kind
// is a test of people that is true of whoever it is, found somewhere such a thing would be found, and worded
// on the morning it is dealt from what is so that morning.
import {
  content,
  POSY_WORDS,
  riddleClueById,
  type RiddleDef,
  SCARF_WORDS,
  TRAIT_TRACES,
} from '@qoti/content';
import { MAP_SIZE, SEASON_NAMES, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { AskRef, Resident, RiddleHalf, RiddleNight, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { fillWords } from '../meeting/words';
import { seasonIndex } from '../meeting/rules';
import { workName } from '../meeting/town';
import { pathBetween } from '../movement/paths';
import { placeById } from '../places/api';
import { streetDistance } from '../places/streets';
import { manhattan } from '../residents/places';
import { FLOWER_REACH, flowersNear, pieceAt } from './deeds';
import { coinsAt, type Folk, type Soul } from './people';

const S = MAP_SIZE;

/** What a clue is about: the riddle as it stands, and the last night it was seen to happen. */
export interface Case {
  state: WorldState;
  folk: Folk;
  def: RiddleDef;
  /** Whoever it is. */
  s: Soul;
  tile: number;
  thing: number;
  spot: string;
  /** The day index of the first evening of it, whose round the visitors' clue counts. */
  first: number;
  /** The last night it was done, or null while the first is still ahead (when it is being planned). */
  been: RiddleNight | null;
}

export type Test = (x: Soul) => boolean;

export interface ClueKind {
  id: string;
  half: RiddleHalf;
  /** What it says of somebody, or null when it says nothing here. Null too when it is not true of them now. */
  test(c: Case): Test | null;
  where(c: Case): AskRef | undefined;
  /** What its words are filled with, beyond the spot, the thing and the town. */
  fills(c: Case): readonly (readonly [string, string | number])[];
  /** Worded when it is planned: what it says is about an evening gone by the time it is found. */
  early?: true;
}

// --- Small readings ----------------------------------------------------------------------------------

/** "ten to four", "a quarter past three": to the nearest five minutes, as somebody would say it. */
export function clockWords(tick: number): string {
  const minutes = Math.round((((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR) * 60);
  const five = Math.round(minutes / 5) * 5;
  let hour = Math.floor(five / 60) % 24;
  const past = five % 60;
  const HOURS = 'twelve one two three four five six seven eight nine ten eleven'.split(' ');
  const name = (h: number): string => HOURS[((h % 12) + 12) % 12]!;
  if (past === 0) return hour === 0 ? 'midnight' : `${name(hour)} o'clock`;
  const WORDS: Record<number, string> = {
    5: 'five past',
    10: 'ten past',
    15: 'a quarter past',
    20: 'twenty past',
    25: 'twenty-five past',
    30: 'half past',
  };
  if (past <= 30) return `${WORDS[past]} ${name(hour)}`;
  hour += 1;
  const to: Record<number, string> = {
    35: 'twenty-five',
    40: 'twenty',
    45: 'a quarter',
    50: 'ten',
    55: 'five',
  };
  return `${to[past]} to ${name(hour)}`;
}

/** Which way a door lies from the spot, when one way is plainly it, else null. */
export function wayTo(from: number, to: number, sure = false): 'north' | 'south' | 'east' | 'west' | null {
  const dx = (to % S) - (from % S);
  const dz = Math.floor(to / S) - Math.floor(from / S);
  const long = Math.max(Math.abs(dx), Math.abs(dz));
  const short = Math.min(Math.abs(dx), Math.abs(dz));
  if (sure && (long < 4 || long * 2 < short * 3)) return null;
  if (long === 0) return null;
  if (Math.abs(dx) >= Math.abs(dz)) return dx > 0 ? 'east' : 'west';
  return dz > 0 ? 'south' : 'north';
}

/** A tile on the way from the spot to their door, `along` steps from the spot (for a print or a mark). */
function onTheWay(c: Case, along: number): number {
  const path = pathBetween(c.state, c.tile, c.s.door);
  if (!path || path.length < 3) return c.tile;
  return path[Math.min(path.length - 2, along)]!;
}

/** A tile on their street, not at their door. */
function onTheirStreet(c: Case, along: number): number {
  const name = c.s.streets[0];
  const row = c.folk.t.streets.find((s) => s.name === name);
  if (!row) return c.tile;
  const near = [...row.tiles].sort((a, b) => manhattan(a, c.s.door) - manhattan(b, c.s.door) || a - b);
  return near[Math.min(near.length - 1, along)] ?? c.tile;
}

/** The street a patch of flowers is on, or what it is by. */
function whereabouts(c: Case, tile: number): string {
  const x = tile % S;
  const z = Math.floor(tile / S);
  let best: string | null = null;
  let least = 4;
  for (const street of c.state.streets) {
    const d = streetDistance(c.state, street, x, z);
    if (d < least) {
      least = d;
      best = shownName(street);
    }
  }
  if (best) return `on ${best}`;
  let near: { d: number; name: string } | null = null;
  for (const b of c.state.buildings) {
    if (b.stage !== 'built') continue;
    const d = Math.abs(b.x - x) + Math.abs(b.z - z);
    if (!near || d < near.d)
      near = { d, name: content.buildingById.get(b.def)?.name.toLowerCase() ?? 'house' };
  }
  return near ? `by the ${near.name}` : 'at the edge of town';
}

const POSIES = new Map(POSY_WORDS);

/** The flowers they pick, on the way: the piece nearest their door. */
function patchOf(c: Case) {
  return c.def.deed === 'posy' ? flowersNear(c.state, c.s.door, FLOWER_REACH) : null;
}

const byStreet = (street: string | undefined): Test | null =>
  street === undefined ? null : (x) => x.streets.includes(street);

const workOf = (c: Case) => (c.s.r.jobId ? findById(c.state.buildings, c.s.r.jobId) : undefined);

/** Where they were that evening: the last stop on their round that is a place, not a shop or a friend's. */
function eveningPlace(c: Case) {
  const { r } = c.s;
  if (r.roundDay !== c.first || !r.round) return null;
  for (let i = r.round.length - 1; i >= (r.roundEvening ?? 0); i--) {
    const stop = r.round[i]!;
    if (stop.arrived < 0 || stop.kind === 'shop' || stop.kind === 'visit') continue;
    const place = placeById(c.state, stop.place);
    const row = placeState(c.state, stop.place);
    if (place && row) return { place, row };
  }
  return null;
}

function sawThem(r: Resident, id: string, first: number): boolean {
  return r.roundDay === first && !!r.round?.some((q) => q.place === id && q.arrived >= 0);
}

const wasAt =
  (id: string, first: number): Test =>
  (x) =>
    sawThem(x.r, id, first);

const seasonOf = seasonIndex;

const count = (c: Case, test: Test): number => c.folk.souls.filter(test).length;

// --- The kinds --------------------------------------------------------------------------------------

const building = (id: number): AskRef => ({ kind: 'building', id });
const tileAt = (tile: number): AskRef => ({ kind: 'tile', tile });
const panel = (name: string, page?: string): AskRef => ({
  kind: 'panel',
  panel: name,
  ...(page && { page }),
});

const spotRef = (c: Case): AskRef =>
  c.thing && findById(c.state.buildings, c.thing) ? building(c.thing) : tileAt(c.tile);

const kinds: readonly ClueKind[] = [
  // --- Numbers
  {
    id: 'steps',
    half: 'numbers',
    test: (c) => {
      const n = c.s.steps;
      if (n < 6) return null;
      const slack = Math.max(3, Math.round(n * 0.15));
      return (x) => x.steps >= 0 && Math.abs(x.steps - n) <= slack;
    },
    where: spotRef,
    fills: (c) => [['n', c.s.steps]],
  },
  {
    id: 'hour',
    half: 'numbers',
    test: (c) => byStreet(c.s.streets[0]),
    where: (c) => {
      const book = c.state.buildings.find((b) => b.def === 'watch-house' && b.stage === 'built');
      const hall = c.folk.t.hall;
      return book ? building(book.id) : hall ? building(hall.id) : tileAt(c.tile);
    },
    fills: (c) => [
      ['street', c.s.streets[0]!],
      ['out', clockWords(c.been!.out)],
      ['home', clockWords(c.been!.home)],
    ],
  },
  {
    id: 'roll',
    half: 'numbers',
    test: (c) => {
      const w = workOf(c);
      return w && w.rt && w.rt.workers.length > 1 ? (x) => x.r.jobId === w.id : null;
    },
    where: (c) => building(c.s.r.jobId),
    fills: (c) => {
      const w = workOf(c)!;
      return [
        ['work', workName(w)],
        ['n', w.rt!.workers.length],
      ];
    },
  },
  {
    id: 'unrolled',
    half: 'numbers',
    test: (c) => (c.s.r.jobId === 0 ? (x) => x.r.jobId === 0 : null),
    where: () => panel('people'),
    fills: (c) => [['n', count(c, (x) => x.r.jobId === 0)]],
  },
  {
    id: 'visitors',
    half: 'numbers',
    early: true,
    test: (c) => {
      const e = eveningPlace(c);
      return e ? wasAt(e.place.id, c.first) : null;
    },
    where: (c) => {
      const e = eveningPlace(c);
      return e ? { kind: 'place', id: e.place.id } : undefined;
    },
    fills: (c) => {
      const e = eveningPlace(c)!;
      return [
        ['place', shownName(e.row)],
        ['n', c.folk.t.people.filter((p) => sawThem(p, e.place.id, c.first)).length],
      ];
    },
  },
  {
    id: 'arrived',
    half: 'numbers',
    test: (c) => {
      const mine = seasonOf(c.s.h.arrivedDay);
      return (x) => seasonOf(x.h.arrivedDay) === mine;
    },
    where: () => panel('people'),
    fills: (c) => {
      const at = seasonOf(c.s.h.arrivedDay);
      return [
        ['season', SEASON_NAMES[at % 4]!.toLowerCase()],
        ['y', String(Math.floor(at / 4) + 1)],
      ];
    },
  },
  {
    id: 'cups',
    half: 'numbers',
    test: (c) => (c.s.size > 1 ? (x) => x.size === c.s.size : null),
    where: () => panel('people'),
    fills: (c) => [['n', c.s.size]],
  },
  {
    id: 'purse',
    half: 'numbers',
    test: (c) => {
      const least = Math.floor(coinsAt(c.s) / 10) * 10;
      return least >= 10 ? (x) => coinsAt(x) >= least : null;
    },
    where: () => panel('purse'),
    fills: (c) => [['n', Math.floor(coinsAt(c.s) / 10) * 10]],
  },
  {
    id: 'unlit',
    half: 'numbers',
    test: (c) => ((c.s.h.candle ?? 0) <= 0 ? (x) => (x.h.candle ?? 0) <= 0 : null),
    where: () => panel('balances', 'wares'),
    fills: (c) => [['n', c.state.households.filter((h) => (h.candle ?? 0) > 0).length]],
  },
  // --- Sights
  {
    id: 'toward',
    half: 'sights',
    test: (c) => {
      const way = wayTo(c.tile, c.s.door, true);
      return way ? (x) => wayTo(c.tile, x.door) === way : null;
    },
    where: (c) => tileAt(onTheWay(c, 3)),
    fills: (c) => [['dir', wayTo(c.tile, c.s.door, true)!]],
  },
  {
    id: 'flower',
    half: 'sights',
    test: (c) => {
      const patch = patchOf(c);
      if (!patch) return null;
      const def = patch.def;
      const tiles = c.state.decor.filter((d) => d.def === def).map(pieceAt);
      return (x) => tiles.some((t) => manhattan(t, x.door) <= FLOWER_REACH);
    },
    where: (c) => tileAt(c.tile),
    fills: (c) => {
      const patch = patchOf(c)!;
      return [
        ['flower', POSIES.get(patch.def) ?? 'flowers'],
        ['where', whereabouts(c, pieceAt(patch))],
      ];
    },
  },
  {
    id: 'thread',
    half: 'sights',
    test: (c) => (SCARF_WORDS[c.s.r.species] ? (x) => x.r.species === c.s.r.species : null),
    where: (c) => tileAt(c.tile),
    fills: (c) => [
      ['color', SCARF_WORDS[c.s.r.species]!],
      ['n', c.folk.t.people.filter((r) => r.species === c.s.r.species).length],
    ],
  },
  {
    id: 'yawn',
    half: 'sights',
    test: (c) => {
      const w = workOf(c);
      return w && w.rt && w.rt.workers.length > 1 ? (x) => x.r.jobId === w.id : null;
    },
    where: (c) => building(c.s.r.jobId),
    fills: (c) => [['work', workName(workOf(c)!)]],
  },
  {
    id: 'unhurried',
    half: 'sights',
    test: (c) => (c.s.r.jobId === 0 ? (x) => x.r.jobId === 0 : null),
    where: (c) => tileAt(onTheWay(c, 5)),
    fills: (c) => [['home', clockWords(c.been!.home)]],
  },
  {
    id: 'window',
    half: 'sights',
    test: (c) => byStreet(c.s.streets[0]),
    where: (c) => tileAt(onTheirStreet(c, 4)),
    fills: (c) => [
      ['street', c.s.streets[0]!],
      ['out', clockWords(c.been!.out)],
    ],
  },
  {
    id: 'trait',
    half: 'sights',
    test: (c) => {
      const t = traceTrait(c.s);
      return t ? (x) => x.r.traits.includes(t) : null;
    },
    where: (c) => tileAt(c.tile),
    fills: () => [],
  },
  {
    id: 'stick',
    half: 'sights',
    test: (c) => (c.s.r.stage === 'elder' ? (x) => x.r.stage === 'elder' : null),
    where: (c) => tileAt(onTheWay(c, 2)),
    fills: () => [],
  },
  {
    id: 'puddle',
    half: 'sights',
    test: (c) => (c.s.r.stage === 'young' ? (x) => x.r.stage === 'young' : null),
    where: (c) => tileAt(onTheWay(c, 2)),
    fills: () => [],
  },
  {
    id: 'quiet',
    half: 'sights',
    test: (c) => (c.s.size === 1 ? (x) => x.size === 1 : null),
    where: (c) => tileAt(onTheirStreet(c, 2)),
    fills: () => [],
  },
  {
    id: 'called',
    half: 'sights',
    test: (c) => (c.s.size > 1 ? (x) => x.size > 1 : null),
    where: (c) => tileAt(onTheirStreet(c, 2)),
    fills: () => [],
  },
  {
    id: 'toy',
    half: 'sights',
    test: (c) => (c.s.kids ? (x) => x.kids : null),
    where: (c) => tileAt(c.tile),
    fills: () => [],
  },
];

/** The trait of theirs that leaves something behind. */
export function traceTrait(s: Soul): string | undefined {
  return s.r.traits.find((t) => TRAIT_TRACES[t]);
}

export const clueKinds: ReadonlyMap<string, ClueKind> = new Map(kinds.map((k) => [k.id, k]));

/** What a clue kind is about, so that a riddle never says one thing twice. */
export function aboutOf(kind: string): string {
  return riddleClueById.get(kind)?.about ?? kind;
}

/** Its words this morning: one of its sentences, or the aside when somebody says it, filled. */
export function wordClue(c: Case, kind: string, how: 'says' | 'aside', salt: number): string | null {
  const k = clueKinds.get(kind);
  const words = riddleClueById.get(kind);
  if (!k || !words) return null;
  const lines = kind === 'trait' ? TRAIT_TRACES[traceTrait(c.s) ?? ''] : words[how];
  if (!lines || lines.length === 0) return null;
  const line = lines[roll(c.state, `riddle-${how}-${kind}`, lines.length, c.first, salt)]!;
  return fillWords(line, k.fills(c), [
    ['spot', c.spot],
    ['thing', c.def.thing],
    ['town', c.state.settings.townName],
  ]);
}
