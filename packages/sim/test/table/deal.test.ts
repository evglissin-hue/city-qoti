import { TABLE } from '@qoti/content';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableLane } from '../../src/contracts';
import { afterCommand } from '../../src/systems/table/deal';
import { createTickCtx } from '../../src/turn';
import { keys, line, morning, sent, setAside, strike, voices, type Voices } from './harness';

let v: Voices;
beforeEach(() => {
  v = voices();
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** One ask a lane, each of a kind of its own. */
function three(): void {
  v.offer({ key: 'wish:1', lane: 'hearth', weight: 40 });
  v.offer({ key: 'land:homes', lane: 'ledger', weight: 50 });
  v.offer({ key: 'festival:0.0', lane: 'both', weight: 60 });
}

describe('the deal', () => {
  it('lays the heaviest ask of each lane at six, in the order of the lanes, and tells both screens once', () => {
    const w = morning();
    three();
    v.offer({ key: 'street:dark.1', lane: 'hearth', weight: 45 });
    const ctx = strike(w, 0, 6);
    expect(keys(w)).toEqual(['street:dark.1', 'land:homes', 'festival:0.0']);
    expect(w.table.day).toBe(0);
    expect(sent(ctx)).toHaveLength(1);
    expect(sent(ctx)[0]!.t.lines.map((l) => l.key)).toEqual(keys(w));
    // Nothing more that day: the hour's look finds nothing to say.
    expect(sent(strike(w, 0, 7))).toHaveLength(0);
    expect(keys(w)).toHaveLength(3);
  });

  it('never lays two of a kind, nor two about one thing', () => {
    const w = morning();
    v.offer({ key: 'gap:1', lane: 'hearth', weight: 60, about: 'seats' });
    v.offer({ key: 'gap:2', lane: 'ledger', weight: 58, about: 'selling' });
    v.offer({ key: 'evenings:newcomers', lane: 'both', weight: 55, about: 'seats' });
    v.offer({ key: 'land:shops', lane: 'ledger', weight: 40 });
    v.offer({ key: 'name:x', lane: 'both', weight: 20 });
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['gap:1', 'land:shops', 'name:x']);
  });

  it('lays a second of a kind only where a lane would lie empty, about another thing, and never a third', () => {
    const w = morning();
    v.offer({ key: 'charter:a', lane: 'hearth', weight: 40, about: 'seats' });
    v.offer({ key: 'charter:b', lane: 'ledger', weight: 38, about: 'food' });
    v.offer({ key: 'charter:c', lane: 'both', weight: 44, about: 'land' });
    v.offer({ key: 'wish:1', lane: 'both', weight: 10, about: 'seats' });
    strike(w, 0, 6);
    // The heaviest has its lane, the next of its kind fills one more, and the last lane is left alone.
    expect(keys(w)).toEqual(['charter:a', 'charter:c']);
    v.offer({ key: 'land:homes', lane: 'ledger', weight: 5, about: 'homes' });
    strike(w, 1, 6);
    expect(keys(w)).toEqual(['charter:a', 'land:homes', 'charter:c']);
  });

  it('never fills a lane with a second line about the same thing', () => {
    const w = morning();
    v.offer({ key: 'charter:a', lane: 'hearth', weight: 40, about: 'seats' });
    v.offer({ key: 'charter:c', lane: 'both', weight: 30, about: 'seats' });
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['charter:a']);
  });

  it('looks once more at noon for a lane that had nothing in the morning, unless the table is clear', () => {
    const w = morning();
    v.offer({ key: 'wish:1', lane: 'hearth', weight: 40 });
    strike(w, 0, 6);
    v.offer({ key: 'land:homes', lane: 'ledger', weight: 50 });
    strike(w, 0, TABLE.lookAgain - 1);
    expect(keys(w)).toEqual(['wish:1']);
    const ctx = strike(w, 0, TABLE.lookAgain);
    expect(keys(w)).toEqual(['wish:1', 'land:homes']);
    expect(sent(ctx)).toHaveLength(1);
    // A morning of one line, and that one stamped by noon: the day is done, whatever has come up.
    const x = morning();
    v.asks.clear();
    v.offer({ key: 'wish:1', lane: 'hearth', weight: 40 });
    strike(x, 0, 6);
    v.look('wish:1', { standing: 'done', by: [0] });
    strike(x, 0, 9);
    v.offer({ key: 'land:homes', lane: 'ledger', weight: 50 });
    strike(x, 0, TABLE.lookAgain);
    expect(keys(x)).toEqual(['wish:1']);
    expect(x.table.clear).toBe(1);
  });

  it('leaves out an ask that a look says is done or gone already', () => {
    const w = morning();
    v.offer({ key: 'wish:1', weight: 60 });
    v.offer({ key: 'street:bare.2', weight: 30 });
    v.look('wish:1', { standing: 'done' });
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['street:bare.2']);
    expect(w.table.stamped).toBe(0);
  });

  it('is not dealt in the small hours, but at any hour of a day that never had one', () => {
    const w = morning();
    three();
    strike(w, 0, 6 + 19);
    expect(w.table.day).toBe(-1);
    strike(w, 1, 14);
    expect(w.table.day).toBe(1);
    expect(keys(w)).toHaveLength(3);
  });

  it('weighs a kind less the day after it lay in the same lane, and less again the day before that', () => {
    const w = morning();
    v.offer({ key: 'wish:1', weight: 50 });
    strike(w, 0, 6);
    v.look('wish:1', { standing: 'done' });
    strike(w, 0, 9);
    // The next wish is worth 50 and counts 35; the street counts what it weighs.
    v.hush('wish:1');
    v.offer({ key: 'wish:2', weight: 50 });
    v.offer({ key: 'street:bare.2', weight: 36 });
    strike(w, 1, 6);
    expect(keys(w)).toEqual(['street:bare.2']);
    v.look('street:bare.2', { standing: 'done' });
    strike(w, 1, 9);
    // Two days on it has 8 against it, and the street 15.
    v.hush('street:bare.2');
    v.offer({ key: 'street:bare.3', weight: 56 });
    strike(w, 2, 6);
    expect(keys(w)).toEqual(['wish:2']);
  });

  it('does not make anything wait for variety that cannot', () => {
    const w = morning();
    v.offer({ key: 'larder:food', lane: 'ledger', weight: TABLE.urgent });
    strike(w, 0, 6);
    v.look('larder:food', { standing: 'done' });
    strike(w, 0, 8);
    v.hush('larder:food');
    v.offer({ key: 'larder:hunger', lane: 'ledger', weight: 95 });
    v.offer({ key: 'land:homes', lane: 'ledger', weight: 85 });
    strike(w, 1, 6);
    expect(keys(w)).toEqual(['larder:hunger']);
  });
});

describe('a line that lies', () => {
  it('stays until it is done, says what is true this morning, and is not moved by a little', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'wish:1', lane: 'hearth', weight: 40, text: 'Two of them now.' });
    v.offer({ key: 'street:dark.1', lane: 'hearth', weight: 40 + TABLE.outweighs - 1 });
    strike(w, 1, 6);
    expect(keys(w)).toContain('wish:1');
    expect(line(w, 'wish:1')).toMatchObject({ day: 0, text: 'Two of them now.' });
  });

  it('gives way in the morning to something that weighs far more, and not for good', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'street:dark.1', lane: 'hearth', weight: 40 + TABLE.outweighs });
    strike(w, 0, 12);
    expect(keys(w)).toContain('wish:1');
    strike(w, 1, 6);
    expect(keys(w)).toContain('street:dark.1');
    expect(w.table.aside).toEqual([]);
  });

  it('is let go after a few mornings, and stays away a season', () => {
    const w = morning();
    v.offer({ key: 'wish:1', weight: 40 });
    v.offer({ key: 'street:bare.2', weight: 20 });
    for (let d = 0; d < TABLE.lies; d++) {
      strike(w, d, 6);
      expect(keys(w)).toEqual(['wish:1']);
    }
    strike(w, TABLE.lies, 6);
    expect(keys(w)).toEqual(['street:bare.2']);
    expect(w.table.aside).toEqual([['wish:1', TABLE.lies + TABLE.letGoDays]]);
    v.hush('street:bare.2');
    for (let d = TABLE.lies + 1; d < TABLE.lies + TABLE.letGoDays; d++) strike(w, d, 6);
    expect(keys(w)).not.toContain('wish:1');
    strike(w, TABLE.lies + TABLE.letGoDays, 6);
    expect(keys(w)).toContain('wish:1');
  });

  it('that has gone makes room for another in the same hour', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'street:bare.2', lane: 'hearth', weight: 10 });
    v.look('wish:1', { standing: 'gone' });
    const ctx = strike(w, 0, 11);
    expect(keys(w)).toEqual(['street:bare.2', 'land:homes', 'festival:0.0']);
    expect(sent(ctx)).toHaveLength(1);
    expect(w.table.stamped).toBe(0);
  });
});

describe('the stamp', () => {
  it('lands on the hour with the seats the source names, and nothing takes its place until morning', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'street:dark.1', lane: 'hearth', weight: 80 });
    v.look('wish:1', { standing: 'done', by: [1] });
    const ctx = strike(w, 0, 15);
    expect(line(w, 'wish:1')).toMatchObject({ done: w.tick, by: [1] });
    expect(sent(ctx)).toHaveLength(1);
    for (let h = 16; h < 24; h++) strike(w, 0, h);
    expect(keys(w)).toEqual(['wish:1', 'land:homes', 'festival:0.0']);
    expect(w.table.stamped).toBe(1);
    strike(w, 1, 6);
    expect(keys(w)).toContain('street:dark.1');
    // What was done is not asked for again the next day, though somebody still would.
    expect(w.table.aside).toEqual([['wish:1', 1 + TABLE.restDays]]);
  });

  it('is the seat whose command did it, and nobody when the town did it by itself', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.look('wish:1', { standing: 'done' });
    afterCommand(w, createTickCtx(w), 1);
    expect(line(w, 'wish:1').by).toEqual([1]);
    v.look('land:homes', { standing: 'done' });
    strike(w, 0, 9);
    expect(line(w, 'land:homes').by).toEqual([]);
  });

  it('keeps the count of a line as it stands', () => {
    const w = morning();
    v.offer({ key: 'seats:x', value: 0, target: 2 });
    strike(w, 0, 6);
    v.look('seats:x', { standing: 'open', value: 1, target: 2 });
    expect(sent(strike(w, 0, 8))).toHaveLength(1);
    expect(line(w, 'seats:x')).toMatchObject({ value: 1, target: 2 });
    expect(sent(strike(w, 0, 9))).toHaveLength(0);
  });

  it('on the last line makes a clear table: once a day, and counted by the season', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    for (const k of ['wish:1', 'land:homes', 'festival:0.0']) v.look(k, { standing: 'done', by: [0] });
    const [last] = sent(strike(w, 0, 10));
    expect(last!.t).toMatchObject({ clear: true, clearDays: 1 });
    expect(w.table).toMatchObject({ clear: 1, cleared: 0, stamped: 3 });
    strike(w, 0, 11);
    expect(w.table.clear).toBe(1);
    // The season turns, and the count of its clear tables with it; the valley's own goes on.
    v.asks.clear();
    strike(w, 6, 6);
    expect(w.table.clearSeason).toEqual({ season: 1, days: 0 });
    expect(w.table.clear).toBe(1);
  });
});

describe('a pair with one of them away', () => {
  it('is dealt the same card, and the one at the table can clear it alone', () => {
    const w = morning();
    w.time.connected = [0];
    three();
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['wish:1', 'land:homes', 'festival:0.0']);
    // The line for both too: nothing on the card waits for somebody who is asleep.
    for (const k of keys(w)) v.look(k, { standing: 'done' });
    afterCommand(w, createTickCtx(w), 0);
    expect(w.table.lines.map((l) => l.by)).toEqual([[0], [0], [0]]);
    expect(w.table.clear).toBe(1);
  });
});

describe('what cannot wait', () => {
  it('turns an open line out in the middle of a day', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'larder:hunger', lane: 'ledger', weight: 97 });
    const ctx = strike(w, 0, 13);
    expect(keys(w)).toEqual(['wish:1', 'larder:hunger', 'festival:0.0']);
    expect(sent(ctx)).toHaveLength(1);
  });

  it('waits for morning when the lane has its stamp', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.look('land:homes', { standing: 'done', by: [0] });
    strike(w, 0, 9);
    v.offer({ key: 'larder:hunger', lane: 'ledger', weight: 97 });
    strike(w, 0, 13);
    expect(keys(w)).toContain('land:homes');
    strike(w, 1, 6);
    expect(keys(w)).toContain('larder:hunger');
  });

  it('is asked for on the hour only of sources that say they can', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    v.offer({ key: 'land:shops', lane: 'ledger', weight: 99 });
    strike(w, 0, 13);
    expect(keys(w)).toContain('land:homes');
  });
});

describe('not tonight', () => {
  it('puts a line away for a few days and deals the next that is not the same thing again', () => {
    const w = morning();
    v.offer({ key: 'seats:a', weight: 60, about: 'seats' });
    v.offer({ key: 'gap:9', weight: 55, about: 'seats' });
    v.offer({ key: 'street:bare.2', weight: 20 });
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['seats:a']);
    expect(setAside(w, 'hearth')).toBeNull();
    expect(keys(w)).toEqual(['street:bare.2']);
    expect(w.table.aside).toEqual([['seats:a', TABLE.asideDays]]);
    v.hush('gap:9');
    v.look('street:bare.2', { standing: 'done' });
    for (let d = 1; d < TABLE.asideDays; d++) {
      strike(w, d, 6);
      expect(keys(w)).not.toContain('seats:a');
    }
    strike(w, TABLE.asideDays, 6);
    expect(keys(w)).toContain('seats:a');
  });

  it('is refused where nothing is open, and when both of you fold the one corner', () => {
    const w = morning();
    v.offer({ key: 'wish:1', weight: 60 });
    v.offer({ key: 'street:bare.2', weight: 20 });
    strike(w, 0, 6);
    expect(setAside(w, 'ledger')).toBe('NOT_FOUND');
    expect(setAside(w, 'elsewhere' as never)).toBe('INVALID');
    expect(setAside(w, 'hearth', 'wish:1', 0)).toBeNull();
    // The other seat meant the same line, a moment later: the next one is safe from it.
    expect(setAside(w, 'hearth', 'wish:1', 1)).toBe('NOT_FOUND');
    expect(keys(w)).toEqual(['street:bare.2']);
    v.look('street:bare.2', { standing: 'done' });
    strike(w, 0, 9);
    expect(setAside(w, 'hearth')).toBe('NOT_FOUND');
  });

  it('never makes a clear table of a day that was not', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    for (const k of ['wish:1', 'land:homes']) v.look(k, { standing: 'done', by: [0] });
    strike(w, 0, 9);
    expect(setAside(w, 'both')).toBeNull();
    expect(w.table.clear).toBe(0);
  });
});

describe('the morning after a walk', () => {
  const noticed = (): void => {
    for (let k = 1; k <= 7; k++)
      v.offer({ key: `walk:${k}`, lane: k % 2 ? 'ledger' : 'hearth', weight: 50, about: `walk.${k}` });
  };

  it('is what was noticed on it, by lane, six at the most, and what the town would ask of both of them', () => {
    const w = morning();
    three();
    strike(w, 0, 6);
    expect(keys(w)).toEqual(['wish:1', 'land:homes', 'festival:0.0']);
    noticed();
    strike(w, 1, 6);
    // What lay there for both still does, and nothing of either's own: that was what they saw for themselves.
    expect(keys(w)).toEqual(['walk:2', 'walk:4', 'walk:6', 'walk:1', 'walk:3', 'walk:5', 'festival:0.0']);
    expect(line(w, 'festival:0.0').day).toBe(0);
    v.offer({ key: 'outing:picnic', lane: 'both', weight: 20 });
    expect(setAside(w, 'both')).toBeNull();
    expect(keys(w)).toContain('outing:picnic');
    // Putting one of their own away deals nothing in its place, and neither does one that has gone.
    expect(setAside(w, 'hearth', 'walk:4')).toBeNull();
    v.look('walk:1', { standing: 'gone' });
    strike(w, 1, 9);
    expect(keys(w)).toEqual(['walk:2', 'walk:6', 'walk:3', 'walk:5', 'outing:picnic']);
  });

  it('says what has a day on it all the same, one to a lane, and goes on saying it', () => {
    const w = morning();
    noticed();
    v.offer({ key: 'land:homes', lane: 'ledger', weight: TABLE.overWalk - 1 });
    strike(w, 0, 6);
    expect(keys(w)).not.toContain('land:homes');
    v.offer({ key: 'larder:fuel', lane: 'ledger', weight: TABLE.overWalk });
    v.offer({ key: 'purse:red', lane: 'ledger', weight: TABLE.overWalk + 9 });
    strike(w, 1, 6);
    expect(keys(w)).toEqual(['walk:2', 'walk:4', 'walk:6', 'walk:1', 'walk:3', 'walk:5', 'purse:red']);
    strike(w, 2, 6);
    expect(line(w, 'purse:red').day).toBe(1);
    v.look('purse:red', { standing: 'done' });
    strike(w, 2, 9);
    strike(w, 3, 6);
    expect(keys(w)).toContain('larder:fuel');
  });

  it('is nothing but what was noticed, where the content leaves the town no lane', () => {
    const set = TABLE as { afterWalk: readonly TableLane[] };
    const was = set.afterWalk;
    set.afterWalk = [];
    try {
      const w = morning();
      three();
      strike(w, 0, 6);
      noticed();
      strike(w, 1, 6);
      expect(keys(w)).toEqual(['walk:2', 'walk:4', 'walk:6', 'walk:1', 'walk:3', 'walk:5']);
      expect(setAside(w, 'hearth', 'walk:4')).toBeNull();
      strike(w, 1, 9);
      expect(keys(w)).toHaveLength(5);
    } finally {
      set.afterWalk = was;
    }
  });

  it('is an ordinary morning when what was noticed has seen to itself in the night', () => {
    const w = morning();
    three();
    noticed();
    for (let k = 1; k <= 7; k++) v.look(`walk:${k}`, { standing: 'gone' });
    strike(w, 1, 6);
    expect(keys(w)).toEqual(['wish:1', 'land:homes', 'festival:0.0']);
  });

  it('lies until it is put right, each line keeping the day it was noticed', () => {
    const w = morning();
    v.offer({ key: 'walk:1', lane: 'hearth' });
    strike(w, 1, 6);
    strike(w, 2, 6);
    expect(line(w, 'walk:1').day).toBe(1);
    v.asks.delete('walk');
    three();
    strike(w, 3, 6);
    expect(keys(w)).toContain('festival:0.0');
  });
});
