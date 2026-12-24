// Dice that are not a stream (src/rng/roll.ts): fixed by the seed, a name and a few numbers.
import { describe, expect, it } from 'vitest';
import { roll, rollBits, rollOrder } from '../../src/rng/roll';

const s = (seed: string) => ({ seed });

describe('roll', () => {
  it('answers the same for the same numbers, and otherwise for another seed, name or number', () => {
    expect(rollBits(s('hazel'), 'a', 1, 2, 3)).toBe(rollBits(s('hazel'), 'a', 1, 2, 3));
    const others = [
      rollBits(s('willow'), 'a', 1, 2, 3),
      rollBits(s('hazel'), 'b', 1, 2, 3),
      rollBits(s('hazel'), 'a', 2, 2, 3),
      rollBits(s('hazel'), 'a', 1, 3, 3),
      rollBits(s('hazel'), 'a', 1, 2, 4),
      rollBits(s('hazel'), 'a', 2, 1, 3),
    ];
    expect(new Set([rollBits(s('hazel'), 'a', 1, 2, 3), ...others]).size).toBe(7);
  });

  it('spreads evenly over a small range', () => {
    const n = [0, 0, 0, 0, 0, 0];
    for (let day = 0; day < 6000; day++) n[roll(s('oak'), 'die', 6, day)]! += 1;
    for (const k of n) expect(Math.abs(k - 1000)).toBeLessThan(130);
  });

  it('puts a list in an order that keeps every one of it', () => {
    const list = ['a', 'b', 'c', 'd', 'e'];
    const seen = new Set<string>();
    for (let day = 0; day < 200; day++) {
      const o = rollOrder(s('alder'), 'order', list, day);
      expect([...o].sort()).toEqual(list);
      seen.add(o.join(''));
    }
    expect(seen.size).toBeGreaterThan(80);
    expect(list).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
