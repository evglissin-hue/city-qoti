// Sixty days of the card on a bench village, played by somebody who does what it says and nothing else
// (docs/spec/23-two-at-the-table.md, 1). What the card owes a player: everything it asks for can be done,
// it does not nag, all three lines are there, a clear table is an ordinary evening, and the town does well.
import { TABLE } from '@qoti/content';
import { beforeAll, describe, expect, it } from 'vitest';
import { autoplay } from './autoplay';
import { followCard, type CardDay, type CardLine } from './cardFollower';
import type { Hamlet } from './hamlet';

const START = 8;
const DAYS = 60;

let h: Hamlet;
let days: CardDay[];
let people: number;
beforeAll(() => {
  h = autoplay('oak', START, { village: true }).hamlet;
  people = h.world.residents.length;
  days = followCard(h, DAYS);
}, 600_000);

const source = (l: CardLine): string => l.key.slice(0, l.key.indexOf(':'));

describe('sixty days of the card', () => {
  it('asks for nothing nobody could do', () => {
    const dealt = days.flatMap((d) => d.lines).filter((l) => l.dealt === l.day);
    const stamped = new Set(
      days.flatMap((d) => d.lines.filter((l) => l.done !== undefined).map((l) => `${l.dealt} ${l.key}`)),
    );
    const met = dealt.filter((l) => stamped.has(`${l.dealt} ${l.key}`));
    expect(dealt.length).toBeGreaterThan(DAYS * 2);
    // What is left over is what the follower is clumsy at (a path round a corner, a bend of the river).
    expect(met.length / dealt.length).toBeGreaterThan(0.85);
    // And no kind of ask is only ever talk.
    const kinds = new Map<string, [dealt: number, met: number]>();
    for (const l of dealt) {
      const k = kinds.get(source(l)) ?? [0, 0];
      k[0]++;
      if (stamped.has(`${l.dealt} ${l.key}`)) k[1]++;
      kinds.set(source(l), k);
    }
    for (const [kind, [n, done]] of kinds) if (n >= 3) expect(done, kind).toBeGreaterThan(0);
    expect(kinds.size).toBeGreaterThan(12);
  });

  it('says no line twice in three days, unless it still lies', () => {
    const last = new Map<string, CardLine>();
    for (const d of days)
      for (const l of d.lines) {
        const was = last.get(l.key);
        if (was && was.dealt !== l.dealt)
          expect(l.day - was.day, `${l.key} on day ${l.day}`).toBeGreaterThanOrEqual(3);
        last.set(l.key, l);
      }
  });

  it('never lets a line lie for more than a few mornings', () => {
    for (const d of days)
      for (const l of d.lines) if (l.weight < TABLE.urgent) expect(l.day - l.dealt).toBeLessThan(TABLE.lies);
  });

  it('has something for each lane nearly every day from Village rank', () => {
    const village = days.filter((d) => d.rank !== 'hamlet');
    expect(village.length).toBeGreaterThan(40);
    for (const lane of ['hearth', 'ledger', 'both'] as const) {
      const filled = village.filter((d) => d.lines.some((l) => l.lane === lane));
      expect(filled.length / village.length, lane).toBeGreaterThan(0.9);
    }
  });

  it('is cleared on many an evening, by a player who does nothing else', () => {
    expect(days.filter((d) => d.clear).length).toBeGreaterThan(DAYS / 3);
    expect(h.world.table.clear).toBe(days.filter((d) => d.clear).length);
  });

  it('says it all in words that fit, about this town, and to one founder', () => {
    for (const l of days.flatMap((d) => d.lines)) {
      for (const [s, most] of [
        [l.text, TABLE.most],
        [l.closes, TABLE.mostCloses],
      ] as const) {
        expect(s.length, s).toBeGreaterThan(8);
        expect(s.length, s).toBeLessThanOrEqual(most);
        expect(s).toMatch(/^[A-Z0-9].*[.?]$/);
        expect(s).not.toMatch(/[{}\u2013\u2014!]|undefined|NaN|both of you|one of you|between you/);
      }
    }
  });

  it('looks after the town: it grows, eats, stays out of the red and nobody leaves', () => {
    const w = h.world;
    expect(w.residents.length).toBeGreaterThan(people * 2);
    expect(w.charter.rank).not.toBe('hamlet');
    expect(w.stats.departures).toBe(0);
    expect(w.economy.leanTimes).toBe(false);
    expect(days[days.length - 1]!.mood).toBeGreaterThan(70);
  });
});
