// What is noticed on a walk, and what becomes of it: tomorrow's card, put right, thanked for, let go, and the
// lap of honor when nothing of it is left.
import { sightById, TABLE, WALK } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TILE_FP } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { placeState } from '../../src/state/evenings';
import { walkArrives, walkStep } from '../../src/systems/walk/pace';
import { at, DAY, evening, go, HOUR, pass, piece, SOLO, tileOf } from './kit';

/** A walk down a lane people take in the dark, with a bench at the end of it. */
function dark(hour = 17.5, seats?: Parameters<typeof evening>[1]): WorldState {
  const { state } = evening(hour, seats);
  state.map.charm.fill(40);
  piece(state, 'bench', 88, 72);
  for (let x = 40; x < 64; x++) state.map.footfallEve[tileOf(x, 50)] = 14;
  for (let x = 66; x < 90; x++) state.map.footfallEve[tileOf(x, 70)] = 14;
  go(state, { t: 'walk.point', x: 40, z: 50 });
  go(state, { t: 'walk.point', x: 90, z: 70 });
  expect(go(state, { t: 'walk.setOff' })).toBeNull();
  return state;
}

const now = (s: WorldState) => s.walk.now!;
/** The middle of a tile, as a piece is laid. */
const mid = (n: number): number => n * TILE_FP + TILE_FP / 2;

/** Walks on to a step of the way. */
function walkTo(state: WorldState, step: number): void {
  pass(state, Math.max(0, Math.round(now(state).since + step * WALK.pace - state.tick)));
}

/** Notices the first of a kind that has not been, from beside it. */
function notice(state: WorldState, seat: 0 | 1 = 0, kind = 'dark'): string | null {
  const s = now(state).sights.find(
    (x) =>
      x.kind === kind &&
      !state.walk.noticed.some((n) => n.tile === x.tile) &&
      x.at >= walkStep(now(state), state.tick) - 2,
  );
  if (!s)
    throw new Error(
      `no ${kind}: ${now(state)
        .sights.map((x) => `${x.kind}@${x.at}`)
        .join(' ')}`,
    );
  walkTo(state, s.at - 2);
  return go(state, { t: 'walk.notice', kind: s.kind, tile: s.tile }, seat);
}

const texts = (events: readonly SimEvent[]): string[] =>
  events.flatMap((e) => (e.e === 'notify' && e.kind === 'walk' ? [e.text] : []));

describe('noticing', () => {
  it('is done from near by, once for the two of you, and is written as it was said', () => {
    const state = dark();
    go(state, { t: 'walk.join' }, 1);
    const s = now(state).sights.find((x) => x.kind === 'dark')!;
    expect(s.text.length).toBeLessThanOrEqual(TABLE.most);
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile })).toBe('NOT_FOUND'); // Too far yet.
    walkTo(state, s.at - WALK.notice + 1);
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile })).toBeNull();
    expect(state.walk.noticed).toMatchObject([
      { kind: 'dark', by: 0, day: DAY, text: s.text, closes: s.closes },
    ]);
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile }, 1)).toBe('NOT_FOUND');
    expect(go(state, { t: 'walk.notice', kind: 'nonsense', tile: s.tile }, 1)).toBe('NOT_FOUND');
  });

  it('is for those who are out, and three each of an evening', () => {
    const state = dark();
    const s = now(state).sights.find((x) => x.kind === 'dark')!;
    walkTo(state, s.at);
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile }, 1)).toBe('NOT_FOUND');
    const row = { ...s, by: 0 as const, day: DAY, from: 1 };
    for (let i = 0; i < WALK.each; i++)
      state.walk.noticed.push({ ...row, id: state.walk.next++, subject: `tile:${i}`, tile: i });
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile }, 0)).toBe('HAD_YOURS');
    go(state, { t: 'walk.join' }, 1);
    expect(go(state, { t: 'walk.notice', kind: 'dark', tile: s.tile }, 1)).toBeNull();
  });

  it('is done by whoever came along, of what was passed by, three at the most', () => {
    const state = dark(17.5, SOLO);
    pass(state, walkArrives(now(state)) - state.tick + 20);
    const theirs = state.walk.noticed.filter((n) => n.by === -1);
    expect(theirs.length).toBeLessThanOrEqual(WALK.each);
    for (const n of theirs) expect(n.at).toBeLessThanOrEqual(now(state).way.length - 1);
    // A seat may still point at one of them only if nobody has.
    for (const n of theirs)
      expect(go(state, { t: 'walk.notice', kind: n.kind, tile: n.tile })).toBe('NOT_FOUND');
  });
});

/** Goes home and sleeps on it: six in the morning, a day or more after. */
function morning(state: WorldState, days = 1): SimEvent[] {
  if (state.walk.now) go(state, { t: 'walk.leave' });
  go(state, { t: 'walk.leave' }, 1);
  return pass(state, at(DAY + days, 6) - state.tick + 5);
}

/**
 * The lines that are each one's own to choose: what the town asks of the two of them lies beside what was
 * noticed, and so does anything with a day on it (this village has little in its larder).
 */
const ownLines = (state: WorldState): string[] =>
  state.table.lines
    .filter((l) => l.lane !== 'both' && (l.key.startsWith('walk:') || l.weight < TABLE.overWalk))
    .map((l) => l.key);

describe('the next morning', () => {
  it("has what was noticed on the card, by lane, and nothing else of either's own", () => {
    const state = dark();
    go(state, { t: 'walk.join' }, 1);
    expect(notice(state, 0)).toBeNull();
    expect(notice(state, 1)).toBeNull();
    morning(state);
    const lines = state.table.lines;
    expect(ownLines(state)).toEqual(state.walk.noticed.map((n) => `walk:${n.id}`));
    expect(lines[0]).toMatchObject({
      lane: 'hearth',
      text: state.walk.noticed[0]!.text,
      closes: state.walk.noticed[0]!.closes,
      take: { tool: 'decor' },
      ref: { kind: 'tile' },
    });
  });

  it('stamps a line as it is put right, with who did it, and whoever it was about says so', () => {
    const state = dark();
    notice(state);
    morning(state);
    const n = state.walk.noticed[0]!;
    // Bo lays the lantern with the clock stopped: the stamp lands at once.
    state.time.desired = [0, 0, 0, 0];
    const x = n.tile % 192;
    const z = Math.floor(n.tile / 192);
    const put = [
      [x, z + 1],
      [x, z - 1],
      [x + 1, z + 1],
      [x - 1, z - 1],
      [x, z],
    ].find(
      ([px, pz]) =>
        go(state, { t: 'decor.place', def: 'lantern', fx: mid(px!), fz: mid(pz!), rot: 0 }, 1) === null,
    );
    expect(put).toBeDefined();
    go(state, { t: 'table.setAside', lane: 'both' }, 1);
    state.time.desired = [1, 1, 1, 1];
    const said = texts(pass(state, 60));
    expect(state.walk.noticed[0]!.done).toEqual({ day: DAY + 1, by: [1] });
    expect(state.table.lines[0]).toMatchObject({ by: [1] });
    expect(state.walk.putRight).toBe(1);
    const who = findById(state.residents, n.who)!;
    expect(said[0]).toContain(`${who.given} ${who.family}: "`);
    expect(said[0]).not.toMatch(/[{}]/);
    expect(said).toHaveLength(2); // And that it was the last of it.
  });

  it('is for the morning: a card dealt the same evening knows nothing of it yet', () => {
    const state = dark();
    notice(state);
    expect(state.table.day).toBe(-1); // The first card of a valley comes on the hour, whatever the hour.
    pass(state, 220);
    expect(state.table.day).toBe(DAY);
    expect(state.table.lines.length).toBeGreaterThan(0);
    expect(state.table.lines.every((l) => !l.key.startsWith('walk:'))).toBe(true);
    morning(state);
    expect(ownLines(state)).toEqual(['walk:1']);
  });

  it(
    'deals neither of them anything else until it is put right or its three days are gone, and then goes on',
    { tags: ['long'] },
    () => {
      const state = dark();
      notice(state);
      morning(state);
      for (let d = 2; d <= WALK.days; d++) {
        morning(state, d);
        expect(ownLines(state)).toEqual(['walk:1']);
        pass(state, 7 * HOUR); // Nor at noon, when an empty lane is looked at again.
        const calm = state.table.lines.filter((l) => l.weight < TABLE.urgent).map((l) => l.key);
        expect(ownLines(state).filter((k) => calm.includes(k))).toEqual(['walk:1']);
      }
      const said = texts(morning(state, WALK.days + 1));
      expect(state.walk.noticed).toEqual([]);
      expect(said).toHaveLength(1);
      expect(state.table.lines.every((l) => !l.key.startsWith('walk:'))).toBe(true);
      expect(state.table.lines.length).toBeGreaterThan(0);
    },
  );

  it('is the card as it always was after a walk on which nobody noticed anything', () => {
    const state = dark();
    walkTo(state, 10);
    morning(state);
    expect(state.table.lines.length).toBeGreaterThan(0);
    expect(state.table.lines.every((l) => !l.key.startsWith('walk:'))).toBe(true);
  });

  it('lets a line be put away for a few days, and it still counts when it is done', () => {
    const state = dark();
    notice(state);
    morning(state);
    expect(go(state, { t: 'table.setAside', lane: 'hearth', key: 'walk:1' })).toBeNull();
    expect(ownLines(state)).toEqual([]);
    const n = state.walk.noticed[0]!;
    piece(state, 'lantern', n.tile % 192, Math.floor(n.tile / 192) + 1);
    pass(state, 60);
    expect(state.walk.noticed[0]!.done).toBeDefined();
  });
});

describe('the lap of honor', () => {
  /** Two things noticed and both put right by the next evening. */
  function allRight(): WorldState {
    const state = dark();
    notice(state);
    morning(state);
    const n = state.walk.noticed[0]!;
    piece(state, 'lantern', n.tile % 192, Math.floor(n.tile / 192) + 1);
    pass(state, at(DAY + 1, 17.5) - state.tick);
    return state;
  }

  it('is the next walk when everything has been put right, and is given once', () => {
    const state = allRight();
    const who = findById(state.residents, state.walk.noticed[0]!.who)!;
    who.bond = 2;
    go(state, { t: 'walk.point', x: 40, z: 50 });
    go(state, { t: 'walk.point', x: 90, z: 70 });
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
    expect(now(state).lap).toBe(true);
    const end = now(state).end!;
    pass(state, walkArrives(now(state)) - state.tick + 20);
    go(state, { t: 'walk.leave' });
    expect(who.bond).toBe(3);
    expect(state.walk.last!.lap).toBe(true);
    // The place it ended at remembers it, by whoever was helped.
    const [memory] = placeState(state, end)!.memories!;
    expect(memory).toMatchObject({ kind: 'walk', who: [who.id] });
    expect(memory!.text).toMatch(/lap of honor|nothing left to notice/);
    // Kept till morning, since the edition has yet to say who did it; but the lap is not walked twice.
    expect(state.walk.noticed.filter((n) => n.day === DAY)).toHaveLength(1);
    go(state, { t: 'walk.setOff' });
    expect(now(state).lap).toBeUndefined();
    morning(state, 2);
    expect(state.walk.noticed.filter((n) => n.day === DAY)).toEqual([]);
  });

  it('is not walked by looking out of the door', () => {
    const state = allRight();
    const who = findById(state.residents, state.walk.noticed[0]!.who)!;
    who.bond = 2;
    go(state, { t: 'walk.setOff' });
    pass(state, WALK.coats + WALK.pace);
    go(state, { t: 'walk.leave' });
    expect(who.bond).toBe(2);
    go(state, { t: 'walk.setOff' });
    expect(now(state).lap).toBe(true);
  });

  it('is not given while something is left, nor when it was let go', { tags: ['long'] }, () => {
    const some = allRight();
    some.walk.noticed.push({ ...some.walk.noticed[0]!, id: 99, done: undefined as never });
    delete some.walk.noticed[1]!.done;
    go(some, { t: 'walk.setOff' });
    expect(now(some).lap).toBeUndefined();
    const none = dark();
    notice(none);
    morning(none);
    pass(none, (WALK.days + 1) * TICKS_PER_DAY);
    pass(none, at(DAY + WALK.days + 2, 17.5) - none.tick);
    go(none, { t: 'walk.setOff' });
    expect(now(none).lap).toBeUndefined();
  });
});

it('every kind has a lane and something for somebody to say when it is put right', () => {
  for (const def of sightById.values()) {
    expect(['hearth', 'ledger']).toContain(def.lane);
    expect(def.words.right.length).toBeGreaterThanOrEqual(3);
  }
});
