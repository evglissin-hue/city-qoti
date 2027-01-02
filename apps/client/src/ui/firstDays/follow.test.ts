// Whoever does exactly what the card says, where the chalk is, gets through the first days: in every kind of valley,
// by the real rules, with the coins and the timber a valley is founded with. Here one valley of each kind, and the
// three that once could not be got through at all; a hundred and twenty of them in follow.long.test.ts.
import { LEAN_IDS, TICKS_PER_DAY, type LeanId } from '@qoti/sim';
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { playByTheCard } from './byTheCard';

const VALLEYS: [LeanId | undefined, string][] = [
  ...[undefined, ...LEAN_IDS].map((lean): [LeanId | undefined, string] => [lean, 'willow']),
  // A stretch of homes that came to one lot, and land for farms with no street along it.
  [undefined, 'rowan'],
  ['shrine', 'juniper'],
  ['plain', 'clover'],
];

describe('whoever does what the card says, where the chalk is', () => {
  for (const [lean, seed] of VALLEYS) {
    const kind = lean ?? 'ordinary';
    it(`is through the first days of a valley: ${kind}, ${seed}`, { timeout: 120_000 }, () => {
      const p = playByTheCard(lean, seed, 5 * 24);
      const list = content.guide.lists![kind]!.filter((id) => id !== 'together');
      // (What a family asks for stands in for the surveyor's own task of the same kind.)
      const skipped = new Set(
        p.state.guide.asks.map(
          (a) => content.guide.asks![kind]![a.lens].find((d) => d.wish === a.wish)?.covers,
        ),
      );
      expect(p.refused, p.said.join(' ')).toEqual([]);
      expect(p.lost, p.said.join(' ')).toEqual([]);
      expect(
        list.filter((id) => !p.hours.has(id) && !skipped.has(id)),
        p.said.join(' '),
      ).toEqual([]);
      expect(p.state.guide.over).toBe(true);
      expect(p.state.tick / TICKS_PER_DAY).toBeLessThan(5);
      // The first thing it asks for is what the first family asked for, and they have it before the morning is out.
      expect(p.said[0]).toBe('first-wish:take');
      expect(p.hours.get('first-wish')!).toBeLessThan(8);
      // And they are out at it that same evening.
      expect(p.hours.get('first-evening')!).toBeLessThan(21);
    });
  }
});
