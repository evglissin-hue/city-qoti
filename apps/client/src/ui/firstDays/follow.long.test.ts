// The card, followed to the letter in twenty valleys of every kind: nobody is ever left standing (follow.test.ts has
// the same for a handful, on every change).
import { LEAN_IDS, type LeanId } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { playByTheCard } from './byTheCard';

// prettier-ignore
const SEEDS = [
  'willow', 'hazel', 'bramble', 'thistle', 'clover', 'rowan', 'ash', 'birch', 'elder', 'fern',
  'heron', 'ivy', 'juniper', 'larch', 'moss', 'nettle', 'otter', 'poppy', 'quill', 'sorrel',
];

describe('whoever does what the card says, where the chalk is, in any valley at all', () => {
  for (const lean of [undefined, ...LEAN_IDS] as (LeanId | undefined)[])
    it(
      `is through the first days, in ${SEEDS.length} of this kind: ${lean ?? 'ordinary'}`,
      { timeout: 900_000 },
      () => {
        const stuck: string[] = [];
        for (const seed of SEEDS) {
          const p = playByTheCard(lean, seed, 6 * 24);
          if (!p.state.guide.over || p.refused.length + p.lost.length > 0)
            stuck.push(`${seed}: ${[...p.refused, ...p.lost].join(', ')} ... ${p.said.slice(-4).join(' ')}`);
        }
        expect(stuck).toEqual([]);
      },
    );
});
