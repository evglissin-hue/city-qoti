// A secret kept is paid back seasons later (docs/spec/23-two-at-the-table.md, 4), when it is some use or when
// it is only kind: coins in a thin week, a door held open in a storm, and if neither ever comes, a cake.
import { RIDDLE, riddleById } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, PENNIES_PER_COIN } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { moneyBalance } from '../../src/systems/economy/money';
import { dayIndex } from '../../src/systems/economy/time';
import { payBack } from '../../src/systems/riddle/course';
import { createTickCtx } from '../../src/turn';
import { act, riddleOn, SOLO, tickOf, town } from './kit';

/** A town with one secret kept in it, and the day it may be paid back from. */
function kept(): { s: WorldState; who: number; from: number } {
  const s = town('village', SOLO);
  const r = riddleOn(s);
  act(s, 0, { t: 'riddle.name', who: r.culprit });
  act(s, 0, { t: 'riddle.settle', answer: 'keep' });
  const o = s.riddle.owed[0]!;
  expect(o.from - dayIndex(s.tick)).toBe(RIDDLE.owed.from * DAYS_PER_SEASON);
  return { s, who: o.who, from: o.from };
}

const at = (s: WorldState, day: number, hour: number) => {
  s.tick = tickOf(day, hour) + 1;
  const ctx = createTickCtx(s);
  payBack(s, ctx, day, hour);
  return ctx;
};

describe('a secret paid back', () => {
  it('waits for its season, and for a reason', () => {
    const { s, from } = kept();
    s.economy.treasury = 10 * PENNIES_PER_COIN;
    at(s, from - 1, 10);
    expect(s.riddle.owed).toHaveLength(1);
    s.economy.treasury = 5000 * PENNIES_PER_COIN;
    s.weather.today = 'clear';
    at(s, from, 10);
    at(s, from, 18);
    expect(s.riddle.owed).toHaveLength(1);
  });

  it('is a purse in a thin week, out of their own savings, and says what for', () => {
    const { s, who, from } = kept();
    const h = findById(s.households, findById(s.residents, who)!.householdId)!;
    h.savings = 80 * PENNIES_PER_COIN;
    s.economy.treasury = 20 * PENNIES_PER_COIN;
    const before = moneyBalance(s);
    const ctx = at(s, from, 10);
    expect(s.economy.treasury).toBeGreaterThanOrEqual((20 + RIDDLE.purse.least) * PENNIES_PER_COIN);
    expect(moneyBalance(s)).toBe(before);
    expect(s.riddle.owed).toEqual([]);
    const said = ctx.events.find((e) => e.e === 'notify' && e.kind === 'riddle');
    expect(said && 'text' in said && said.text).toContain(riddleById.get(s.riddle.past.at(-1)!.id)!.thanks);
    expect(s.chronicle.at(-1)!.kind).toBe('riddle-paid');
  });

  it('is a door held in a storm', () => {
    const { s, from } = kept();
    s.economy.treasury = 5000 * PENNIES_PER_COIN;
    s.weather.today = 'storm';
    at(s, from, 18);
    expect(s.riddle.owed).toEqual([]);
    expect(s.residents.filter((r) => r.modifiers.some((m) => m.kind === 'door-held')).length).toBeGreaterThan(
      0,
    );
  });

  it('is a cake, in the end, when nothing else was wanted', () => {
    const { s, from } = kept();
    s.economy.treasury = 5000 * PENNIES_PER_COIN;
    s.weather.today = 'clear';
    const kindly = from + (RIDDLE.owed.kindly - RIDDLE.owed.from) * DAYS_PER_SEASON;
    at(s, kindly - 1, 10);
    expect(s.riddle.owed).toHaveLength(1);
    at(s, kindly, 10);
    expect(s.riddle.owed).toEqual([]);
    expect(s.residents.some((r) => r.modifiers.some((m) => m.kind === 'cake'))).toBe(true);
  });

  it('goes with whoever has gone to live by the sea', () => {
    const { s, who, from } = kept();
    s.residents = s.residents.filter((r) => r.id !== who);
    at(s, from, 10);
    expect(s.riddle.owed).toEqual([]);
  });
});
