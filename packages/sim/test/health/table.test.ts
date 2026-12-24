// The health kinds of what lies on the table (view/healthTable.ts): each flags its case, built by hand, and
// stays quiet on its near miss.
import { content } from '@qoti/content';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { Riddle, TableLine, Walk, WildMove, WorldState } from '../../src/contracts';
import { doorTile } from '../../src/systems/movement/api';
import { HealthWatch, type HealthKind } from '../../src/view/health';
import {
  EMPTY_LANE_DAYS,
  LINE_DAYS,
  SHUT_ACT_DAYS,
  STALE_LINE_TICKS,
  URGENT_LINE_DAYS,
} from '../../src/view/healthTable';
import { villageFixture } from '../fixtures/village';
import { voices } from '../table/harness';

const DAY = TICKS_PER_DAY;
const HOUR = TICKS_PER_HOUR;
/** The tick of an hour of a day index. */
const at = (day: number, hour: number): number => day * DAY + (hour - 6) * HOUR;

function village(day = 30, hour = 12): WorldState {
  const { state } = villageFixture();
  state.tick = at(day, hour);
  state.table.day = day;
  return state;
}

const lines = (over: Partial<TableLine>[]): TableLine[] =>
  over.map((o, i) => ({
    key: `gap:${i}`,
    lane: 'hearth',
    weight: 50,
    text: 'Something is wanted.',
    closes: 'This would do it.',
    day: 30,
    since: at(30, 6),
    from: 1,
    ...o,
  }));

/** The issues of a kind seen over a run of looks, an hour apart (or `step`). */
function seen(s: WorldState, kind: HealthKind, ticks: number, step = HOUR, w = new HealthWatch()) {
  const out = w.check(s).filter((i) => i.kind === kind);
  for (let t = step; t <= ticks; t += step) {
    s.tick += step;
    out.push(...w.check(s).filter((i) => i.kind === kind));
  }
  return out;
}

afterEach(() => vi.restoreAllMocks());

describe('a line on the card', () => {
  it('is stale once its own source has not asked for it for a day', () => {
    const v = voices();
    v.offer({ key: 'gap:0' });
    const s = village();
    s.table.lines = lines([{}]);
    const w = new HealthWatch();
    expect(seen(s, 'card-stale', STALE_LINE_TICKS, HOUR, w)).toEqual([]);
    v.hush('gap:0');
    expect(seen(s, 'card-stale', STALE_LINE_TICKS + 2 * HOUR, HOUR, w)).toHaveLength(1);
  });

  it('is never stale once it is stamped', () => {
    voices();
    const s = village();
    s.table.lines = lines([{ done: s.tick }]);
    expect(seen(s, 'card-stale', 2 * STALE_LINE_TICKS)).toEqual([]);
  });

  it('has lain too long after a week, and one that cannot wait after twelve days', () => {
    const v = voices();
    v.offer({ key: 'gap:0' });
    v.offer({ key: 'gap:1' });
    const s = village();
    s.table.lines = lines([{}, { weight: 95 }]);
    const w = new HealthWatch();
    s.table.day = 30 + LINE_DAYS - 1;
    expect(seen(s, 'card-lies', 0, HOUR, w)).toEqual([]);
    s.tick += HOUR;
    s.table.day = 30 + LINE_DAYS;
    expect(seen(s, 'card-lies', 0, HOUR, w).map((i) => i.text)).toEqual([expect.stringContaining('gap:0')]);
    s.tick += HOUR;
    s.table.day = 30 + URGENT_LINE_DAYS;
    expect(seen(s, 'card-lies', 0, HOUR, w).map((i) => i.text)).toEqual([expect.stringContaining('gap:1')]);
  });
});

describe('lane-empty', () => {
  const days = (s: WorldState, n: number, w: HealthWatch): string[] => {
    const out: string[] = [];
    for (let d = 0; d < n; d++) {
      out.push(
        ...w
          .check(s)
          .filter((i) => i.kind === 'lane-empty')
          .map((i) => i.text),
      );
      s.tick += DAY;
    }
    return out;
  };

  it('flags a lane with nothing in it for days running, and only that one', () => {
    voices();
    const s = village(30, 14);
    s.table.lines = lines([{}, { key: 'gap:1', lane: 'both' }]);
    const w = new HealthWatch();
    expect(days(s, EMPTY_LANE_DAYS - 1, w)).toEqual([]);
    expect(days(s, 1, w)).toEqual([expect.stringContaining('ledger')]);
  });

  it('counts no morning after a walk, and nothing in a Hamlet', () => {
    voices();
    const s = village(30, 14);
    s.table.lines = lines([{ key: 'walk:1' }]);
    expect(days(s, EMPTY_LANE_DAYS + 1, new HealthWatch())).toEqual([]);
    s.table.lines = [];
    s.charter.rank = 'hamlet';
    expect(days(s, EMPTY_LANE_DAYS + 1, new HealthWatch())).toEqual([]);
  });
});

describe('the riddle, the draft and the petition', () => {
  const riddle = (s: WorldState, over: Partial<Riddle>): Riddle => ({
    id: 'night-candles',
    reason: '',
    season: Math.floor(30 / 6),
    opened: 31,
    culprit: s.residents[0]!.id,
    other: 0,
    tile: 0,
    thing: 0,
    words: [],
    suspects: s.residents.slice(0, 6).map((r) => r.id),
    halves: [],
    clues: [],
    nights: [],
    been: [],
    out: null,
    asked: [],
    crossed: [],
    stage: 'stopped',
    hands: [],
    ...over,
  });

  it('flags a riddle nobody has seen by the fourth day of its season', () => {
    const s = village(30 + 3);
    s.riddle.now = riddle(s, { opened: -1 });
    expect(seen(s, 'riddle-unopened', 5 * HOUR)).toHaveLength(1);
    const early = village(30 + 2, 8);
    early.riddle.now = riddle(early, { opened: -1 });
    expect(seen(early, 'riddle-unopened', 5 * HOUR)).toEqual([]);
  });

  it('flags somebody still out on it at eight in the morning', () => {
    const out = { night: 31, start: 0, legs: [], at: 0, leg: 0, since: -1 };
    const s = village(32, 7);
    s.riddle.now = riddle(s, { out });
    expect(seen(s, 'riddle-astray', 3 * HOUR)).toHaveLength(1);
    const home = village(32, 3);
    home.riddle.now = riddle(home, { out });
    expect(seen(home, 'riddle-astray', 2 * HOUR)).toEqual([]);
  });

  it('flags an undertaking past keeping on its first day, and not one lost in the middle of the season', () => {
    const season = (laid: number): WorldState['hand']['season'] => ({
      season: 5,
      laid,
      name: 'The Long Season',
      cards: [{ card: 'one-roof', by: 0, target: 1, data: [], value: 0, broken: true }],
      force: [],
      terms: [],
    });
    const s = village(30);
    s.hand.season = season(30);
    expect(seen(s, 'undertaking-lost', 3 * HOUR)).toHaveLength(1);
    const late = village(33);
    late.hand.season = season(30);
    expect(seen(late, 'undertaking-lost', 3 * HOUR)).toEqual([]);
  });

  it('flags a hand still on the table past the noon it is played out by', () => {
    const s = village(31, 11);
    s.hand.draft = {
      season: 5,
      opened: 30,
      round: 1,
      sits: [0, 1],
      helper: s.residents[0]!.id,
      lent: [],
      hands: [[], []],
      kept: [[], []],
      picked: [null, null],
      dealt: [],
    };
    const w = new HealthWatch();
    expect(seen(s, 'draft-stuck', HOUR, HOUR, w)).toEqual([]);
    expect(seen(s, 'draft-stuck', 3 * HOUR, HOUR, w)).toHaveLength(1);
  });

  it('flags a petition whose people have been gone a day', () => {
    const post = (s: WorldState, by: number): void => {
      const side = {
        custom: 'shutters',
        by,
        name: 'Fern Alder',
        temper: 'warm' as const,
        asks: '',
        facts: [],
      };
      s.meeting.now = {
        petition: 'late-tavern',
        season: 5,
        posted: 30,
        opens: 32,
        closes: 34,
        sides: [side, { ...side, by: s.residents[0]!.id }],
        dealt: [],
        hands: [],
        words: [],
      };
    };
    const s = village();
    post(s, 999_999);
    expect(seen(s, 'petition-nobody', DAY + HOUR)).toHaveLength(1);
    const here = village();
    post(here, here.residents[1]!.id);
    expect(seen(here, 'petition-nobody', DAY + HOUR)).toEqual([]);
  });
});

describe('memory-lost', () => {
  const orphan = (tile: number) => ({
    tile,
    from: 'seats:1',
    until: 31,
    memories: [{ kind: 'couple', day: 20, who: [], text: 'They met.', tile }],
    regulars: [],
  });
  const lose = (benchAt: number, tile: number) => {
    const s = village(31, 5);
    s.keepsakes.orphans = [orphan(tile)];
    s.decor.push({
      id: s.nextId++,
      def: 'bench',
      fx: (benchAt % MAP_SIZE) * TILE_FP + 128,
      fz: Math.floor(benchAt / MAP_SIZE) * TILE_FP + 128,
      rot: 0,
      builtBy: 0,
    });
    const w = new HealthWatch();
    const out = seen(s, 'memory-lost', 0, HOUR, w);
    s.keepsakes.orphans = [];
    s.keepsakes.lost += 1;
    s.tick += HOUR;
    return [...out, ...w.check(s).filter((i) => i.kind === 'memory-lost')];
  };
  const spot = 20 * MAP_SIZE + 20;

  it('flags one forgotten with a bench still by the spot, and not one with the bench moved off', () => {
    expect(lose(spot + 2, spot)).toHaveLength(1);
    expect(lose(spot + 6, spot)).toEqual([]);
  });
});

describe('the walk, what takes two, and who stands in', () => {
  const out = (over: Partial<Walk>): Walk => ({
    day: 30,
    stage: 'out',
    points: [],
    way: [1, 2, 3],
    since: 0,
    sat: -1,
    walkers: [{ seat: 0, from: 0 }],
    went: [0],
    sights: [],
    ...over,
  });

  it('flags a walk still out at ten', () => {
    const s = village(30, 20);
    s.walk.now = out({});
    const w = new HealthWatch();
    expect(seen(s, 'walk-endless', HOUR, HOUR, w)).toEqual([]);
    expect(seen(s, 'walk-endless', 2 * HOUR, HOUR, w)).toHaveLength(1);
  });

  it('flags a companion who has left town, and not one who is there', () => {
    const s = village(30, 18);
    s.walk.now = out({ companion: 999_999 });
    expect(seen(s, 'stand-in-gone', 2 * HOUR)).toHaveLength(1);
    const here = village(30, 18);
    here.walk.now = out({ companion: here.residents[0]!.id });
    expect(seen(here, 'stand-in-gone', 2 * HOUR)).toEqual([]);
  });

  it('flags an act with no hour to begin it in, and not one that was open once', () => {
    const wait = (hours: readonly number[]) => {
      const s = village(30, hours[0]!);
      s.duets.ready = [['bells', 30, 0, 0]];
      const w = new HealthWatch();
      const all: unknown[] = [];
      for (let d = 0; d <= SHUT_ACT_DAYS + 1; d++) {
        s.tick = at(30 + d, d === 9 ? hours[1]! : hours[0]!);
        all.push(...w.check(s).filter((i) => i.kind === 'act-shut'));
      }
      return all;
    };
    expect(wait([3, 3])).toHaveLength(1);
    expect(wait([3, 18])).toEqual([]);
  });
});

describe('turn-cut-off', () => {
  /** Puts water all round a building's door, but for its own ground. */
  function moat(s: WorldState, id: number): void {
    const b = s.buildings.find((x) => x.id === id)!;
    const door = doorTile(b);
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const i = door + dz * MAP_SIZE + dx;
        if (i === door || s.map.occupant[i]) continue;
        s.map.water[i] = 1;
        s.map.road[i] = 0;
      }
    s.networkVersion++;
  }
  const move = (due: number): WildMove => ({
    power: 'river',
    turn: 'bank',
    tiles: [],
    tile: 0,
    parts: [],
    told: 14,
    due,
    standing: 'foretold',
    gift: false,
    answered: false,
    count: [0, 0, 1],
  });

  it('flags whoever could be walked to the evening before and cannot in the morning', () => {
    const night = (cut: boolean) => {
      const s = village(20, 22);
      s.wilds.moves = [move(21)];
      // (Not one that builders or porters set out from: the town begins at their doors.)
      const home = s.buildings.find((b) => b.stage === 'built' && content.buildingById.get(b.def)?.housing)!;
      const w = new HealthWatch();
      w.check(s);
      s.tick = at(21, 7);
      if (cut) moat(s, home.id);
      return w.check(s).filter((i) => i.kind === 'turn-cut-off');
    };
    expect(night(true).length).toBeGreaterThan(0);
    expect(night(false)).toEqual([]);
  });
});
