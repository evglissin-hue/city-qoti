// A riddle from its question to the choice, by commands: its clues found by the seat whose half they are,
// faces crossed out, one person asked a day, the right one's page, and both ends of it; for a pair, for a
// pair with one of them away, and for a founder on their own.
import { RIDDLE, riddles } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { Riddle, SeatId, WorldState } from '../../src/contracts';
import { doorFront } from '../../src/rules/reach';
import { findById } from '../../src/state/entities';
import { townReachesDoor } from '../../src/state/reach';
import { deserialize, serialize } from '../../src/state/serialize';
import { moneyBalance } from '../../src/systems/economy/money';
import { dayIndex } from '../../src/systems/economy/time';
import { riddle as system } from '../../src/systems/riddle';
import { close, pick, riddleHour } from '../../src/systems/riddle/course';
import { PLAN_PIECES, planPiece, planRiddle, unsolvable } from '../../src/systems/riddle/generate';
import { createTickCtx } from '../../src/turn';
import { HealthWatch } from '../../src/view/health';
import { riddleView } from '../../src/view/riddle';
import {
  act,
  AWAY,
  morningOf,
  PAIR,
  pickEvening,
  riddleOn,
  type Seats,
  SOLO,
  stock,
  standing,
  tickOf,
  town,
} from './kit';

const rejects = (s: WorldState, seat: SeatId, cmd: Parameters<typeof act>[2]): string | undefined => {
  const ctx = act(s, seat, cmd);
  const e = ctx.events.find((x) => x.e === 'command.rejected');
  return e && 'reason' in e ? String(e.reason) : undefined;
};

const seatOf = (r: Riddle, half: 'numbers' | 'sights'): SeatId => r.halves.find(([, h]) => h === half)![0];
const wrong = (r: Riddle): number[] => r.suspects.filter((id) => id !== r.culprit);

describe('the riddle opens', () => {
  it('is picked the evening before its first night, and nobody is told until somebody has done it', () => {
    const s = town();
    const day = pickEvening(s);
    const nine = tickOf(day, RIDDLE.pickHour);
    for (s.tick = nine - 100; s.tick < nine; s.tick += system.every!) system.tick(s, createTickCtx(s));
    expect(s.riddle.now).toBeNull();
    for (; s.tick < tickOf(day, 24); s.tick += system.every!) system.tick(s, createTickCtx(s));
    const r = s.riddle.now!;
    expect(r).not.toBeNull();
    expect(r.season).toBe(Math.floor((day + 1) / DAYS_PER_SEASON));
    expect(r.opened).toBe(-1);
    expect(riddleView(s).now).toBeNull();
    // Nights of it, from tonight, and never past the season's last evening.
    expect(r.nights[0]).toBe(day);
    expect(Math.max(...r.nights)).toBeLessThan((r.season + 1) * DAYS_PER_SEASON - 1);
  });

  it('is looked for a few people at a time, and comes out as it would all at once', () => {
    const s = town();
    const day = pickEvening(s);
    s.tick = tickOf(day, RIDDLE.pickHour);
    for (let season = 0; season < 6; season++) {
      const later = day + season * DAYS_PER_SEASON;
      const whole = planRiddle(s, later);
      let found = null;
      for (let n = 0; n < PLAN_PIECES && !found; n++) found = planPiece(s, later, n);
      expect(found).toEqual(whole);
      expect(found).not.toBeNull();
    }
    // All of it done well before anybody has to be up.
    expect(RIDDLE.pickHour * TICKS_PER_HOUR + PLAN_PIECES * 10).toBeLessThanOrEqual(24 * TICKS_PER_HOUR);
  });

  it('is not picked before the riddle has opened to the town, nor twice in a season', () => {
    const s = town();
    s.table.opened = [];
    const day = pickEvening(s);
    s.tick = tickOf(day, 21);
    expect(pick(s, day)).toBe(false);
    s.table.opened = [['riddle', 0]];
    expect(pick(s, day)).toBe(true);
    expect(pick(s, day)).toBe(false);
  });

  it('makes way for another when what it was about has gone before anybody saw a thing', () => {
    const after = (skipped: 'nothing' | 'weather', later: number): WorldState => {
      const s = town();
      const day = pickEvening(s) + later;
      s.tick = tickOf(day, 21);
      expect(pick(s, day)).toBe(true);
      s.riddle.now!.been.push({ night: day, out: -1, did: -1, home: -1, skipped });
      s.tick = tickOf(day + 1, RIDDLE.openHour);
      riddleHour(s, createTickCtx(s));
      return s;
    };
    // The house was let that very evening. Another is looked for tonight, and the season still has one.
    const let1 = after('nothing', 0);
    expect(let1.riddle.now).toBeNull();
    const today = dayIndex(let1.tick);
    let1.tick = tickOf(today, 21);
    expect(pick(let1, today)).toBe(true);
    expect(let1.riddle.now!.season).toBe(Math.floor(today / DAYS_PER_SEASON));
    // Nobody goes out in a storm: that one goes tomorrow. And too late in the season for another, it is left to try.
    expect(after('weather', 0).riddle.now).not.toBeNull();
    expect(after('nothing', RIDDLE.latest).riddle.now).not.toBeNull();
  });

  it('puts its question up the morning after, with a letter for the first', () => {
    const s = town();
    const r = riddleOn(s);
    expect(r.opened).toBe(dayIndex(s.tick));
    const v = riddleView(s);
    expect(v.now?.id).toBe(r.id);
    expect(v.question).toMatch(/\.$/);
    expect(v.question).not.toMatch(/[{}]/);
    expect(r.halves).toEqual([
      [0, 'sights'],
      [1, 'numbers'],
    ]);
  });
});

describe('a riddle that cannot be answered', () => {
  it('stops the morning after whoever it was has left town, and says so', () => {
    const s = town();
    const r = riddleOn(s);
    s.residents = s.residents.filter((x) => x.id !== r.culprit);
    s.tick = tickOf(r.opened + 1, 6);
    const ctx = createTickCtx(s);
    riddleHour(s, ctx);
    expect(r.stage).toBe('stopped');
    expect(s.riddle.past).toHaveLength(1);
    expect(ctx.events.some((e) => e.e === 'notify' && e.kind === 'riddle')).toBe(true);
    expect(riddleView(s).scene).toBeUndefined();
  });

  it('is flagged by the health watcher, once, and one that can is not', () => {
    const s = town();
    const r = riddleOn(s);
    const at = (day: number, watch: HealthWatch) => {
      s.tick = tickOf(day, 9);
      return watch.check(s).filter((x) => x.kind === 'riddle-unsolvable');
    };
    expect(at(r.opened, new HealthWatch())).toEqual([]);
    expect(unsolvable(r, r.opened)).toBeNull();
    const watch = new HealthWatch();
    // Every clue worn down to saying nothing, with two days left for six people.
    for (const c of r.clues) c.leaves = [...r.suspects];
    expect(at(r.opened + 4, watch)).toHaveLength(1);
    expect(at(r.opened + 5, watch)).toEqual([]);
    r.suspects = wrong(r);
    expect(unsolvable(r, r.opened)).toMatch(/not among/);
  });
});

describe('finding and crossing out', () => {
  it('deals the clues over the mornings, true and in words, each to the seat whose half it is', () => {
    const s = town();
    const r = riddleOn(s);
    morningOf(s, r.opened + RIDDLE.dealDays - 1);
    expect(r.clues.length).toBeGreaterThanOrEqual(6);
    for (const c of r.clues) {
      expect(c.text, c.kind).not.toMatch(/[{}]/);
      expect(c.text.length, c.kind).toBeGreaterThan(20);
      expect(c.ref, c.kind).toBeDefined();
      expect(c.leaves, c.kind).toContain(r.culprit);
    }
    expect(standing(r)).toEqual([r.culprit]);
    const mine = r.clues.find((c) => c.half === 'numbers')!;
    // The other seat cannot find it, the one whose half it is can, once.
    expect(rejects(s, seatOf(r, 'sights'), { t: 'riddle.find', clue: mine.id })).toBe('NOT_ALLOWED');
    expect(rejects(s, seatOf(r, 'numbers'), { t: 'riddle.find', clue: mine.id })).toBeUndefined();
    expect(mine.found?.seat).toBe(seatOf(r, 'numbers'));
    expect(rejects(s, seatOf(r, 'numbers'), { t: 'riddle.find', clue: mine.id })).toBe('CHANGED');
  });

  it('keeps a clue back until its morning', () => {
    const s = town();
    const r = riddleOn(s);
    const later = r.clues.find((c) => c.from > r.opened)!;
    expect(rejects(s, seatOf(r, later.half), { t: 'riddle.find', clue: later.id })).toBe('NOT_FOUND');
  });

  it('takes each seat its own pencil, seen by both, and rubs it out', () => {
    const s = town();
    const r = riddleOn(s);
    const [a, b] = wrong(r);
    act(s, 0, { t: 'riddle.cross', who: a!, on: true });
    act(s, 1, { t: 'riddle.cross', who: b!, on: true });
    act(s, 1, { t: 'riddle.cross', who: a!, on: true });
    expect(r.crossed).toEqual(
      [
        [0, a],
        [1, a],
        [1, b],
      ].sort((x, y) => x[0]! - y[0]! || x[1]! - y[1]!),
    );
    act(s, 1, { t: 'riddle.cross', who: a!, on: false });
    expect(r.crossed.filter(([seat]) => seat === 1).map(([, who]) => who)).toEqual([b]);
    expect(rejects(s, 0, { t: 'riddle.cross', who: 999_999, on: true })).toBe('NOT_FOUND');
  });
});

describe('asking', () => {
  it('takes one a day from the two of you, and a wrong one says where they were and something true', () => {
    const s = town();
    const r = riddleOn(s);
    morningOf(s, r.opened + 1);
    const [first, second] = wrong(r);
    act(s, 0, { t: 'riddle.name', who: first! });
    const said = r.asked[0]!;
    expect(said.says).not.toMatch(/[{}]/);
    expect(said.says.length).toBeGreaterThan(30);
    expect(said.leaves).toContain(r.culprit);
    expect(said.leaves).not.toContain(first);
    // Not twice in a day, by either seat, and nobody twice.
    expect(rejects(s, 1, { t: 'riddle.name', who: second! })).toBe('NOT_YET');
    morningOf(s, r.opened + 2);
    expect(rejects(s, 1, { t: 'riddle.name', who: first! })).toBe('CHANGED');
    expect(rejects(s, 1, { t: 'riddle.name', who: second! })).toBeUndefined();
    expect(r.asked).toHaveLength(2);
  });

  it('gives the page of whoever it was, filled with their names', () => {
    const s = town();
    const r = riddleOn(s);
    act(s, 1, { t: 'riddle.name', who: r.culprit });
    expect(r.stage).toBe('named');
    const page = riddleView(s).page!;
    expect(page.paragraphs.length).toBeGreaterThanOrEqual(4);
    const text = page.paragraphs.join(' ');
    expect(text).not.toMatch(/[{}]/);
    expect(text).toContain(findById(s.residents, r.culprit)!.given);
    if (r.other) expect(text).toContain(findById(s.residents, r.other)!.given);
    // Nobody else is asked now.
    expect(rejects(s, 0, { t: 'riddle.name', who: wrong(r)[0]! })).toBe('CHANGED');
  });
});

describe('the choice', () => {
  const both: [string, Seats][] = [
    ['a pair', PAIR],
    ['a pair with one away', AWAY],
    ['a founder alone', SOLO],
  ];
  for (const [who, seats] of both)
    for (const answer of ['tell', 'keep'] as const)
      it(`${answer === 'tell' ? 'tells the town' : 'keeps it'}, for ${who}`, () => {
        const s = town('village', seats);
        const r = riddleOn(s);
        const before = moneyBalance(s);
        const decor = s.decor.length;
        const bond = findById(s.residents, r.culprit)!.bond;
        act(s, 0, { t: 'riddle.name', who: r.culprit });
        act(s, 0, { t: 'riddle.settle', answer });
        if (seats === PAIR) {
          expect(r.stage).toBe('named');
          act(s, 1, { t: 'riddle.settle', answer: answer === 'tell' ? 'keep' : 'tell' });
          // Hands on two different answers settle nothing.
          expect(r.stage).toBe('named');
          act(s, 1, { t: 'riddle.settle', answer });
        }
        expect(r.stage).toBe('settled');
        expect(r.answer).toBe(answer);
        if (seats === AWAY) expect(r.lent).toMatch(/\S+ \S+/);
        if (seats === SOLO) expect(r.lent).toBeUndefined();
        const last = s.riddle.past[s.riddle.past.length - 1]!;
        expect(last).toMatchObject({ id: r.id, answer, reason: r.reason });
        const wrote = s.chronicle[s.chronicle.length - 1]!;
        expect(wrote.kind).toBe(answer === 'tell' ? 'riddle-told' : 'riddle-kept');
        expect(wrote.text).not.toMatch(/[{}]/);
        if (answer === 'tell') {
          expect(s.decor.length).toBe(decor + 1);
          expect(s.riddle.owed).toEqual([]);
        } else {
          expect(findById(s.residents, r.culprit)!.bond).toBe(Math.min(5, bond + 1));
          expect(s.riddle.owed[0]).toMatchObject({ who: r.culprit, riddle: r.id });
        }
        expect(moneyBalance(s)).toBe(before);
        // The pages of an end say who it was.
        expect(riddleView(s).end).not.toMatch(/[{}]/);
      });

  it('counts silence as keeping it, when the season runs out on the choice', () => {
    const s = town();
    const r = riddleOn(s);
    act(s, 0, { t: 'riddle.name', who: r.culprit });
    s.tick = tickOf((r.season + 1) * DAYS_PER_SEASON - 1, 20);
    close(s, createTickCtx(s), dayIndex(s.tick));
    expect(r.stage).toBe('settled');
    expect(r.answer).toBe('keep');
  });

  it('stops at the end of the season when nobody solved it, and says so', () => {
    const s = town();
    const r = riddleOn(s);
    s.tick = tickOf((r.season + 1) * DAYS_PER_SEASON - 1, RIDDLE.stopHour) + 1;
    const ctx = createTickCtx(s);
    riddleHour(s, ctx);
    expect(r.stage).toBe('stopped');
    const last = s.riddle.past[s.riddle.past.length - 1]!;
    expect(last.who).toBeUndefined();
    expect(s.chronicle[s.chronicle.length - 1]!.kind).toBe('riddle-stopped');
    // And that evening the next one may be picked.
    s.tick += TICKS_PER_DAY / 24;
    expect(pick(s, dayIndex(s.tick))).toBe(true);
  });
});

describe('a partner who is away', () => {
  it("has their clues brought in by somebody, a morning late, and never the present seat's own", () => {
    const s = town('village', AWAY);
    const r = riddleOn(s);
    morningOf(s, r.opened + 1);
    const theirs = r.clues.filter((c) => c.half === 'numbers' && c.text && c.from < dayIndex(s.tick));
    expect(theirs.length).toBeGreaterThan(0);
    for (const c of theirs) expect(c.found?.by).toMatch(/\S+ \S+/);
    for (const c of r.clues.filter((x) => x.half === 'sights')) expect(c.found).toBeUndefined();
  });

  it("leaves the halves alone in a solo valley, where both are the founder's", () => {
    const s = town('village', SOLO);
    const r = riddleOn(s);
    expect(r.halves).toEqual([
      [0, 'numbers'],
      [0, 'sights'],
    ]);
    morningOf(s, r.opened + 3);
    expect(r.clues.every((c) => !c.found)).toBe(true);
    for (const c of r.clues) expect(rejects(s, 0, { t: 'riddle.find', clue: c.id })).toBeUndefined();
  });
});

describe('each of the eight, from its question to both its ends', () => {
  for (const def of riddles)
    for (const answer of ['tell', 'keep'] as const)
      it(`${def.title}: ${answer === 'tell' ? 'told' : 'kept'}`, () => {
        const s = town('village', PAIR);
        stock(s);
        const r = riddleOn(s, def.id);
        expect(riddleView(s).question).not.toMatch(/[{}]/);
        // One wrong one on the way, on the day before.
        act(s, 0, { t: 'riddle.name', who: wrong(r)[0]! });
        expect(r.asked[0]!.says).not.toMatch(/[{}]/);
        morningOf(s, r.opened + 1);
        for (const c of r.clues) if (c.text) expect(c.text, c.kind).not.toMatch(/[{}]|undefined/);
        act(s, 1, { t: 'riddle.name', who: r.culprit });
        const page = riddleView(s).page!;
        for (const p of page.paragraphs) expect(p, page.title).not.toMatch(/[{}]|undefined/);
        const before = moneyBalance(s);
        act(s, 0, { t: 'riddle.settle', answer });
        act(s, 1, { t: 'riddle.settle', answer });
        expect(r.stage).toBe('settled');
        expect(moneyBalance(s)).toBe(before);
        const wrote = s.chronicle[s.chronicle.length - 1]!;
        expect(wrote.text, wrote.kind).not.toMatch(/[{}]/);
        expect(riddleView(s).end).not.toMatch(/[{}]|undefined/);
        if (answer === 'tell') {
          const piece = s.decor[s.decor.length - 1]!;
          expect(piece.def).toBe(def.told.piece);
          // By the spot, where what was found out was found out.
          const near =
            Math.abs(Math.floor(piece.fx / TILE_FP) - (r.tile % MAP_SIZE)) +
            Math.abs(Math.floor(piece.fz / TILE_FP) - Math.floor(r.tile / MAP_SIZE));
          expect(near).toBeLessThanOrEqual(8);
        } else expect(s.riddle.owed).toHaveLength(1);
      });
});

/** The middle of a tile, along one side of the map. */
const tileMiddle = (x: number): number => x * TILE_FP + TILE_FP / 2;

describe('what telling leaves by the spot', () => {
  it('never stands in the only way to a door, whosever step it happened on', () => {
    const doors = (s: WorldState): number[] =>
      s.buildings.filter((b) => b.stage === 'built' && townReachesDoor(s, b)).map((b) => b.id);
    const all = town('village', PAIR);
    riddleOn(all, 'a-coin-too-many');
    const told = serialize(all);
    let stood = 0;
    const steps = all.buildings.filter((b) => b.stage === 'built').slice(0, 8);
    for (const b of steps) {
      const s = deserialize(told);
      const r = s.riddle.now!;
      r.tile = doorFront(b);
      // Hedge on every side of the step but one, and that one the first place anybody would look.
      const [x, z] = [r.tile % MAP_SIZE, Math.floor(r.tile / MAP_SIZE)];
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++)
          if (dx !== 0 || dz !== 0)
            act(s, 0, {
              t: 'decor.place',
              def: 'hedge',
              fx: tileMiddle(x + dx),
              fz: tileMiddle(z + dz),
              rot: 0,
            });
      const before = doors(s);
      const n = s.decor.length;
      act(s, 0, { t: 'riddle.name', who: r.culprit });
      act(s, 0, { t: 'riddle.settle', answer: 'tell' });
      act(s, 1, { t: 'riddle.settle', answer: 'tell' });
      stood += s.decor.length - n;
      expect(doors(s), `${b.def} ${b.id}`).toEqual(before);
    }
    expect(stood).toBeGreaterThan(steps.length / 2);
  });
});
