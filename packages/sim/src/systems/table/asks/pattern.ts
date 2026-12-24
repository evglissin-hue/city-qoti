// A page of the Pattern Book that is all but written (docs/spec/23-two-at-the-table.md, 1). The Hearth's.
// Only a page whose hint the town has, and never its name: the book keeps that until it is found.
import { content, TABLE } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';

import { patternProgress } from '../../hearth/patterns/progress';
import { ask } from '../ask';
import { charterCounts } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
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

/** A page's hint as far as the card has room for it: whole, or up to the last comma that fits. */
function hintOf(pattern: string): string | null {
  const hint = content.patternById.get(pattern)?.hint ?? '';
  if (hint.length <= TABLE.most) return hint.length > 0 ? hint : null;
  const comma = hint.lastIndexOf(',', TABLE.most - 1);
  return comma >= HINT_LEAST ? `${hint.slice(0, comma)}.` : null;
}

/** A hint cut shorter than this has lost its point, and the plain words do better. */
const HINT_LEAST = 40;

/** Wants a Hearth cannot see to of an evening: other people's walls, trees that have still to grow. */
const NOT_TONIGHT =
  /building|\bhomes?\b|front door|noise|nothing built|grown tree|festival piece|arcade|quiet/;

/** Everything a page still wants in one sentence, or null when it is more than an evening's laying. */
function wantOf(wants: readonly string[]): string | null {
  if (wants.length > 2 || wants.some((w) => NOT_TONIGHT.test(w))) return null;
  const said = wants.map(plainWant);
  const all =
    said.length === 1 ? said[0]! : `${said[0]!}, and ${said[1]![0]!.toLowerCase()}${said[1]!.slice(1)}`;
  return all.length + 1 <= TABLE.mostCloses ? all : null;
}

export const patternAsks: AskSource = {
  id: 'pattern',
  asks(state) {
    const hints = state.hearth.hints;
    if (hints.length === 0) return [];
    let best: { pattern: string; x: number; z: number; want: string; progress: number } | null = null;
    for (const p of patternProgress(state)) {
      if (!hints.includes(p.pattern) || p.progress < TABLE.patternNear) continue;
      const want = wantOf(p.wants);
      if (want !== null && (!best || p.progress > best.progress)) best = { ...p, want };
    }
    if (!best || !canSpend(state, PIECE_COINS)) return [];
    const W = TABLE.weight;
    const near = TABLE.patternNear;
    const hint = hintOf(best.pattern);
    return [
      ask(state, {
        source: 'pattern',
        subject: best.pattern,
        lane: 'hearth',
        weight:
          W.pattern +
          Math.floor(((best.progress - near) * W.patternNear) / (100 - near)) +
          (charterCounts(state, 'patternsDiscovered') ? W.patternCharter : 0),
        words: hint === null ? 'pattern-plain' : 'pattern',
        lever: 'pattern',
        fills: [
          ['hint', hint ?? ''],
          ['want', best.want],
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
