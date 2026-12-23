// A page of the Pattern Book that is all but written (docs/spec/23-two-at-the-table.md, 1). The Hearth's.
// Only a page whose hint the town has, and never its name: the book keeps that until it is found.
import { content, TABLE } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';

import { patternProgress } from '../../hearth/patterns/progress';
import { ask } from '../ask';
import { charterCounts } from '../lines';
import { type AskSource, subjectOf } from '../source';
import { countWord } from '../words';

/** What a page still wants, as a sentence: the first of its wants, without the working, its numbers in words. */
export function plainWant(want: string): string {
  const cut = want
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/[;:].*$/, '')
    .replace(/\b\d+\b/g, (n) => countWord(Number(n)))
    .trim();
  return cut.length > 0 ? cut[0]!.toUpperCase() + cut.slice(1) : cut;
}

export const patternAsks: AskSource = {
  id: 'pattern',
  asks(state) {
    const hints = state.hearth.hints;
    if (hints.length === 0) return [];
    let best: { pattern: string; x: number; z: number; wants: string[]; progress: number } | null = null;
    for (const p of patternProgress(state)) {
      if (!hints.includes(p.pattern) || p.progress < TABLE.patternNear) continue;
      if (plainWant(p.wants[0]!).length + 1 > TABLE.most) continue;
      if (!best || p.progress > best.progress) best = p;
    }
    if (!best) return [];
    const W = TABLE.weight;
    const near = TABLE.patternNear;
    const hint = content.patternById.get(best.pattern)?.hint ?? '';
    return [
      ask(state, {
        source: 'pattern',
        subject: best.pattern,
        lane: 'hearth',
        weight:
          W.pattern +
          Math.floor(((best.progress - near) * W.patternNear) / (100 - near)) +
          (charterCounts(state, 'patternsDiscovered') ? W.patternCharter : 0),
        words: hint.length > 0 && hint.length <= TABLE.most ? 'pattern' : 'pattern-plain',
        lever: 'pattern',
        fills: [
          ['hint', hint],
          ['want', plainWant(best.wants[0]!)],
        ],
        ref: { kind: 'tile', tile: best.z * MAP_SIZE + best.x, radius: 4 },
        about: 'pattern',
      }),
    ];
  },
  look(state, key) {
    const id = subjectOf(key);
    if (!content.patternById.has(id)) return { standing: 'gone' };
    const found = state.hearth.discovered.find((d) => d.pattern === id);
    if (!found) return { standing: 'open' };
    return { standing: 'done', by: found.together ? state.seats.map((s) => s.seat) : [found.seat] };
  },
};
