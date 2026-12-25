// Every kind of sight, offered where the town has one and put right by what would put it right.
import { content, sightById, SIGHT_KINDS, WALK } from '@qoti/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { BuildingStatus, RoundFlags, TICKS_PER_DAY } from '../../src/constants';
import type { Noticed, Sight, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { placeState } from '../../src/state/evenings';
import { doorOf } from '../../src/systems/residents/places';
import { sightRule, sightRules, sightsAlong } from '../../src/systems/walk/sights';
import { readAlong } from '../../src/systems/walk/sights/along';
import { layWay } from '../../src/systems/walk/way';
import { dayIndex } from '../../src/systems/economy/time';
import { place as build } from '../village/helpers';
import { evening, piece, tileOf, type Evening } from './kit';

let v: Evening;
let s: WorldState;
/** Lane A from end to end. */
let way: number[];

beforeEach(() => {
  v = evening(18.5);
  s = v.state;
  way = layWay(s, [tileOf(33, 50), tileOf(95, 50)])!.way;
});

/** What a reader finds along the lane. */
function find(kind: string) {
  return sightRule(kind)!.find(s, readAlong(s, way));
}

/** The first of them, noticed this evening. */
function noticed(kind: string, i = 0): Noticed {
  const f = find(kind)[i]!;
  const sight: Sight = {
    kind,
    lane: sightById.get(kind)!.lane,
    tile: f.tile,
    at: f.at,
    subject: f.subject,
    text: '',
    closes: '',
    who: f.who,
    ...(f.n !== undefined && { n: f.n }),
  };
  return { ...sight, id: 1, by: 0, day: dayIndex(s.tick), from: s.nextId };
}

const right = (n: Noticed) => sightRule(n.kind)!.right(s, n);
const nextDay = (hours = 18): void => {
  s.tick += TICKS_PER_DAY + (hours - 18) * 200;
};

/** The whole lane kind to look at and lit, so that nothing speaks but what a test gives a voice to. */
function hush(): void {
  s.map.charm.fill(60);
  s.map.footfallEve.fill(0);
  s.map.wear.fill(0);
}

it('has a reader for every kind, in the order of their names', () => {
  expect(sightRules.map((r) => r.id)).toEqual([...SIGHT_KINDS]);
  expect([...sightById.keys()]).toEqual([...SIGHT_KINDS]);
});

describe('a street', () => {
  it('walked in the dark, till there is a lantern on it', () => {
    hush();
    expect(find('dark')).toEqual([]);
    for (let x = 60; x < 72; x++) s.map.footfallEve[tileOf(x, 50)] = 12;
    const n = noticed('dark');
    expect(n.n).toBe(6);
    expect(n.tile).toBeGreaterThanOrEqual(tileOf(60, 50));
    expect(n.tile).toBeLessThan(tileOf(72, 50));
    expect(right(n)).toBeNull();
    piece(s, 'lantern', (n.tile % 192) + 1, 51, 1);
    expect(right(n)).toEqual({ by: [1] });
    // And there is nothing more to say of it.
    expect(find('dark').some((f) => f.tile === n.tile)).toBe(false);
  });

  it('with nothing kind on it, till there are two things', () => {
    hush();
    for (let x = 50; x < 62; x++) s.map.charm[tileOf(x, 50)] = 2;
    const n = noticed('bare');
    expect(sightRule('bare')!.count!(s, n)).toEqual([0, 2]);
    const x = n.tile % 192;
    piece(s, 'flower-bed', x, 51, 0);
    expect(right(n)).toBeNull();
    expect(sightRule('bare')!.count!(s, n)).toEqual([1, 2]);
    piece(s, 'flower-bed', x + 1, 51, 1);
    expect(right(n)).toEqual({ by: [0, 1] });
  });

  it('the town has a better way than, till there is a path on it', () => {
    hush();
    for (let z = 51; z < 57; z++) s.map.wear[tileOf(48, z)] = 200;
    const n = noticed('shortcut');
    expect(n.tile % 192).toBe(48);
    expect(right(n)).toBeNull();
    s.map.road[n.tile] = 1;
    expect(right(n)).toEqual({});
  });
});

describe('a place', () => {
  it('with two of its folk on their feet, till there is another seat', () => {
    hush();
    const bench = piece(s, 'bench', 60, 49);
    const id = `seats:${bench}`;
    const [a, b] = s.residents.filter((r) => r.stage === 'adult');
    for (const r of [a!, b!]) {
      r.tile = tileOf(60, 49);
      r.inside = 0;
      r.move = null;
      r.activity = { kind: 'leisure', tile: r.tile };
      r.roundDay = dayIndex(s.tick);
      r.roundEvening = 0;
      r.round = [
        {
          place: id,
          kind: 'sit',
          tile: r.tile,
          draw: 40,
          flags: RoundFlags.arrived | RoundFlags.standing,
          arrived: s.tick,
        },
      ];
    }
    const n = noticed('stood');
    expect(n).toMatchObject({ subject: id, who: a!.id, n: 2 });
    expect(right(n)).toBeNull();
    piece(s, 'bench', 61, 49, 1);
    expect(right(n)).toEqual({ by: [1] });
  });

  it('nobody has come to, till somebody does', () => {
    hush();
    const bench = piece(s, 'bench', 60, 49);
    const row = placeState(s, `seats:${bench}`)!;
    row.firstDay = 0;
    row.visitors = [2, 0, 0, 0];
    const n = noticed('quiet');
    expect(n.subject).toBe(row.id);
    row.visitors = [1, 0, 0, 0];
    expect(right(n)).toBeNull();
    nextDay();
    row.visitors = [0, 0, 0, 3];
    expect(right(n)).toEqual({ by: [] });
    // Somebody came three evenings ago, and somebody the evening before last.
    row.visitors = [1, 0, 0, 0];
    expect(find('quiet')).toHaveLength(1);
    row.visitors = [0, 1, 0, 0];
    expect(find('quiet')).toEqual([]);
  });

  it('nobody has come to, till there are two kind things by it, and only where there is room for them', () => {
    hush();
    const bench = piece(s, 'bench', 60, 49);
    const row = placeState(s, `seats:${bench}`)!;
    row.firstDay = 0;
    row.visitors = [2, 0, 0, 0];
    const n = noticed('quiet');
    expect(sightRule('quiet')!.count!(s, n)).toEqual([0, 2]);
    piece(s, 'lantern', 61, 49, 0);
    piece(s, 'fence', 59, 48, 0);
    expect(sightRule('quiet')!.count!(s, n)).toEqual([1, 2]);
    piece(s, 'flower-bed', 59, 49, 1);
    expect(right(n)).toEqual({ by: [0, 1] });
  });

  it('nobody has come to and that is hemmed in by houses, which is not a thing to ask of anybody', () => {
    hush();
    const other = piece(s, 'bench', 60, 49);
    const its = placeState(s, `seats:${other}`)!;
    its.firstDay = 0;
    its.visitors = [2, 0, 0, 0];
    expect(find('quiet')).toHaveLength(1);
    for (let z = 48; z <= 50; z++) for (let x = 59; x <= 61; x++) s.map.occupant[tileOf(x, z)] ||= 9;
    expect(find('quiet')).toEqual([]);
  });

  it('with a view and no seat, till there is one', () => {
    hush();
    expect(find('view')).toEqual([]);
    // The end of the lane runs to within two tiles of the river.
    for (let x = 96; x < 99; x++) s.map.road[tileOf(x, 50)] = 2;
    for (let z = 44; z < 57; z++) for (let x = 99; x < 103; x++) s.map.water[tileOf(x, z)] = 1;
    s.networkVersion++;
    way = layWay(s, [tileOf(33, 50), tileOf(98, 50)])!.way;
    const n = noticed('view');
    expect(right(n)).toBeNull();
    piece(s, 'bench', (n.tile % 192) - 1, 51, 0);
    expect(right(n)).toEqual({ by: [0] });
  });
});

describe('a door', () => {
  it('with no fire behind it in winter, till it has been warm half a day', () => {
    hush();
    const h = s.households[0]!;
    h.warmth = { burnedToday: 0, coldHours: 5, coldDays: 1 };
    expect(find('cold')).toEqual([]); // It is spring.
    s.tick += 18 * TICKS_PER_DAY;
    const n = noticed('cold');
    expect(n.subject).toBe(`building:${h.homeId}`);
    h.warmth.coldHours = 0;
    expect(right(n)).toBeNull(); // Midnight has not even struck.
    nextDay(13);
    expect(right(n)).toEqual({ by: [] });
    h.warmth.coldHours = 2;
    expect(right(n)).toBeNull();
  });

  it('with nobody behind it, till somebody moves in, and they are who says so', () => {
    hush();
    const home = build(s, 'cottage', 38, 52, 2);
    const n = noticed('empty');
    expect(n.subject).toBe(`building:${home.id}`);
    expect(right(n)).toBeNull();
    s.households[2]!.homeId = home.id;
    expect(right(n)).toEqual({ by: [], who: s.households[2]!.members[0] });
  });

  it('with a workshop in its supper, till it is quiet', () => {
    hush();
    const h = s.households.find((x) => doorOf(s, x.homeId) % 192 > 50)!;
    const door = doorOf(s, h.homeId);
    s.map.charmNoise[door] = 3;
    // Noise with nobody to have made it is not a sight: a cart went by.
    expect(find('loud').map((f) => f.subject)).not.toContain(`building:${h.homeId}`);
    const noisy = content.buildings.find(
      (b) => !b.housing && b.charm?.some((c) => c.category === 'noise' && c.radius >= 3),
    )!;
    build(s, noisy.id, (door % 192) + 1, 52, 2);
    expect(find('loud').map((f) => f.subject)).toContain(`building:${h.homeId}`);
    const n = noticed('loud');
    expect(n.n).toBe(2);
    expect(right(n)).toBeNull();
    s.map.charmNoise[door] = 1;
    expect(right(n)).toEqual({ by: [] });
    s.levers.quietHours = true;
    expect(right(n)).toEqual({ by: [1] });
    // Two lengths of hedge by the door are what was asked for, whatever a cart makes of the evening.
    s.map.charmNoise[door] = 3;
    const [x, z] = [door % 192, Math.floor(door / 192)];
    const beside = [-1, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [x + dx, z + dz] as const));
    const free = beside.filter(([a, b]) => !s.map.occupant[b * 192 + a] && !s.map.road[b * 192 + a]);
    piece(s, 'hedge', free[0]![0], free[0]![1], 0);
    expect(right(n)).toBeNull();
    expect(sightRule('loud')!.count!(s, n)).toEqual([1, 2]);
    piece(s, 'hedge', free[1]![0], free[1]![1], 0);
    expect(right(n)).toEqual({ by: [0] });
  });

  it('with more of a din than any hedge would drink, which is not a thing to ask of anybody', () => {
    hush();
    const h = s.households.find((x) => doorOf(s, x.homeId) % 192 > 50)!;
    const door = doorOf(s, h.homeId);
    const noisy = content.buildings.find(
      (b) => !b.housing && b.charm?.some((c) => c.category === 'noise' && c.radius >= 3),
    )!;
    build(s, noisy.id, (door % 192) + 1, 52, 2);
    s.map.charmNoise[door] = 4;
    expect(find('loud').map((f) => f.subject)).toContain(`building:${h.homeId}`);
    s.map.charmNoise[door] = 5;
    expect(find('loud').map((f) => f.subject)).not.toContain(`building:${h.homeId}`);
  });

  it('of somebody with nobody, till there is somebody', () => {
    hush();
    const h = s.households[1]!;
    const r = findById(s.residents, h.members[0]!)!;
    h.members = [r.id];
    h.arrivedDay = -4;
    r.friends = [];
    r.inside = h.homeId;
    const n = noticed('alone');
    expect(n.who).toBe(r.id);
    expect(right(n)).toBeNull();
    r.friends = [{ id: s.residents[9]!.id, points: 10 } as never];
    expect(right(n)).toEqual({ by: [] });
    r.friends = [];
    const door = doorOf(s, h.homeId);
    piece(s, 'bench', (door % 192) + 1, Math.floor(door / 192), 1);
    expect(right(n)).toEqual({ by: [1] });
  });
});

describe('a trade', () => {
  it('with a bare shelf of an evening, till there is something on it another day', () => {
    hush();
    const tavern = build(s, 'tavern', 70, 51, 2);
    s.map.footfallEve[doorOf(s, tavern.id)] = 10;
    const subject = `building:${tavern.id}`;
    const n = noticed(
      'shut',
      find('shut').findIndex((f) => f.subject === subject),
    );
    expect(n).toMatchObject({ subject, n: 5 });
    tavern.rt!.input[content.goodIndex.get('cider')!] = 4;
    expect(right(n)).toBeNull();
    nextDay();
    expect(right(n)).toEqual({ by: [] });
  });

  it('standing idle, for each of its reasons, till the reason has gone', () => {
    hush();
    const mill = findById(s.buildings, v.b.bakery)!;
    expect(find('idle').map((f) => f.subject)).not.toContain(`building:${mill.id}.hands`);
    mill.rt!.workers = [];
    mill.rt!.status = BuildingStatus.noWorkers;
    const n = noticed(
      'idle',
      find('idle').findIndex((f) => f.subject === `building:${mill.id}.hands`),
    );
    expect(right(n)).toBeNull();
    mill.rt!.status = 0;
    expect(right(n)).toEqual({});
  });
});

describe('a walk', () => {
  it('has a handful of them, spread out, no kind twice in one street', () => {
    s.map.charm.fill(3);
    for (let x = 33; x < 96; x++) {
      s.map.footfallEve[tileOf(x, 50)] = 12;
      s.map.footfallDay[tileOf(x, 50)] = 40;
    }
    build(s, 'tavern', 70, 51, 2);
    const list = sightsAlong(s, way);
    expect(list.length).toBeGreaterThan(1);
    expect(list.length).toBeLessThanOrEqual(WALK.sights);
    for (let i = 1; i < list.length; i++)
      expect(list[i]!.at - list[i - 1]!.at).toBeGreaterThanOrEqual(WALK.apart);
    expect(new Set(list.map((x) => x.kind)).size).toBe(list.length);
    // Asked again, it says the same.
    expect(sightsAlong(s, way)).toEqual(list);
  });

  it('says nothing of what was noticed before and still waits', () => {
    hush();
    for (let x = 60; x < 72; x++) s.map.footfallEve[tileOf(x, 50)] = 12;
    const first = sightsAlong(s, way).find((x) => x.kind === 'dark')!;
    const waiting: Noticed = { ...first, id: 1, by: 0, day: 2, from: 1 };
    expect(sightsAlong(s, way, 0, [], [waiting]).some((x) => x.kind === 'dark')).toBe(false);
    waiting.done = { day: 2, by: [] };
    expect(sightsAlong(s, way, 0, [], [waiting]).some((x) => x.kind === 'dark')).toBe(true);
  });
});
