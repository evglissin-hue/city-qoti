// A place folk have taken to that still goes by what stands on it (docs/spec/23-two-at-the-table.md, 1).
// For both, since a name wants talking over. The lightest thing on the card, and seldom: once a season at
// most, and never on a day when the town wants anything.
import { TABLE } from '@qoti/content';
import { placeState } from '../../../state/evenings';
import { dayIndex } from '../../economy/time';
import { placeById } from '../../places/api';
import { ask } from '../ask';
import { type AskSource, subjectOf } from '../source';
import { countWord } from '../words';

export const nameAsks: AskSource = {
  id: 'name',
  rest: 12,
  asks(state) {
    // One name a season is a pleasure, two are paperwork.
    if (state.table.aside.some(([key]) => key.startsWith('name:'))) return [];
    const yesterday = dayIndex(state.tick) - 1;
    let best: { id: string; name: string; n: number } | null = null;
    for (const row of state.places) {
      if (row.custom !== undefined || row.seenDay < yesterday || row.id.startsWith('porch:')) continue;
      const n = row.visitors[row.visitors.length - 1] ?? 0;
      if (n < TABLE.nameVisitors || (best && n <= best.n) || !placeById(state, row.id)) continue;
      best = { id: row.id, name: row.name, n };
    }
    if (!best) return [];
    return [
      ask(state, {
        source: 'name',
        subject: best.id,
        lane: 'both',
        weight: TABLE.weight.name,
        words: 'name-place',
        fills: [
          ['place', best.name],
          ['n', countWord(best.n)],
        ],
        ref: { kind: 'place', id: best.id },
      }),
    ];
  },
  look(state, key) {
    const row = placeState(state, subjectOf(key));
    if (!row || !placeById(state, row.id)) return { standing: 'gone' };
    if (row.custom === undefined) return { standing: 'open' };
    return { standing: 'done', by: row.renamedBy === undefined ? [] : [row.renamedBy] };
  },
};
