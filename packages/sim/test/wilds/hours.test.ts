// The one night of the year that is not hurried: each of the three has its hour, some way from the next, and
// the clock goes at the pace it goes by day while one of them is at it.
import { describe, expect, it } from 'vitest';
import { NIGHT_HURRY, TICKS_PER_HOUR } from '../../src/constants';
import { ticksThisTurn } from '../../src/speed';
import { hourOf } from '../../src/systems/economy/time';
import { tickOfTurn, valleyAtWork, WILD_HOUR } from '../../src/systems/wilds/hours';
import { foretold, tickOf, town } from './kit';

describe('the hours of their night', () => {
  const s = town('village', [0]);
  s.time.desired[0] = 1;
  const moves = ['island', 'saplings', 'spring'].map((id) => foretold(s, id)!);
  s.wilds.moves = moves;

  it('come one after another, before midnight and after it', () => {
    const ticks = moves.map((_, k) => tickOfTurn(moves, k));
    expect(ticks.map(hourOf)).toEqual([23, 1, 3]);
    expect(ticks[0]).toBe(tickOf(moves[0]!.due - 1, 23));
    expect(ticks[2]).toBe(tickOf(moves[0]!.due, 3));
    for (let k = 1; k < 3; k++) expect(ticks[k]! - ticks[k - 1]!).toBeGreaterThan(2 * WILD_HOUR);
  });

  it('are not hurried, and the rest of the night is', () => {
    for (let k = 0; k < 3; k++) {
      s.tick = tickOfTurn(moves, k);
      expect(valleyAtWork(s)).toBe(true);
      expect(ticksThisTurn(s)).toBe(1);
      s.tick += TICKS_PER_HOUR;
      expect(ticksThisTurn(s)).toBe(NIGHT_HURRY);
    }
    // Nor is any other night, or this one once they have thought better of it.
    s.tick = tickOfTurn(moves, 0) - 4800;
    expect(ticksThisTurn(s)).toBe(NIGHT_HURRY);
    s.tick = tickOfTurn(moves, 1);
    moves[1]!.standing = 'stayed';
    expect(ticksThisTurn(s)).toBe(NIGHT_HURRY);
  });
});
