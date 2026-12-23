// An idea in the notebook that wants something to try it with (docs/spec/23-two-at-the-table.md, 1;
// 15-progression.md, Innovations). The Ledger's. Only ideas that one building would set going: the rest
// come of the town's own busyness, and the notebook tells their story better.
import { content, TABLE } from '@qoti/content';
import type { Building, WorldState } from '../../../contracts';
import { hasInnovation, rankAtLeast } from '../../../state/village';
import { lodgeNearRiver } from '../../innovations/measures';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canRaise } from '../means';
import { type AskSource, subjectOf } from '../source';

/** Steps from the river within which a lodge turns a wheel. */
const RIVER = 12;
/** Lodges with which a town fells as much as it can use: a third is not the card's to suggest. */
const LODGES = 2;

function standing(state: WorldState, id: string): number {
  let n = 0;
  for (const b of state.buildings) if (b.def === id) n++;
  return n;
}

/** Ideas a building would set going: the row of words, the building, and whether it is still wanted. */
const IDEAS: readonly {
  id: string;
  words: string;
  building: string;
  /** Steps from open water it has to stand within. */
  water?: number;
  wanted: (state: WorldState) => boolean;
}[] = [
  {
    id: 'brick-kiln',
    words: 'notebook-kiln',
    building: 'quarry',
    wanted: (s) => standing(s, 'quarry') === 0,
  },
  {
    id: 'water-wheel',
    words: 'notebook-wheel',
    building: 'foresters-lodge',
    water: RIVER,
    wanted: (s) => standing(s, 'foresters-lodge') < LODGES && !lodgeNearRiver(s, RIVER),
  },
  {
    id: 'carts',
    words: 'notebook-carts',
    building: 'foresters-lodge',
    wanted: (s) => standing(s, 'foresters-lodge') < LODGES,
  },
];

export const notebookAsks: AskSource = {
  id: 'notebook',
  asks(state) {
    for (const idea of IDEAS) {
      const def = content.innovationById.get(idea.id);
      if (!def || hasInnovation(state, idea.id) || !rankAtLeast(state, def.rank)) continue;
      if (!idea.wanted(state) || !canRaise(state, idea.building, idea.water)) continue;
      return [
        ask(state, {
          source: 'notebook',
          subject: idea.id,
          lane: 'ledger',
          weight: TABLE.weight.notebook,
          words: idea.words,
          ref: { kind: 'tool', tool: 'building', variant: idea.building },
        }),
      ];
    }
    return [];
  },
  look(state, key) {
    const id = subjectOf(key);
    const idea = IDEAS.find((i) => i.id === id);
    if (!idea) return { standing: 'gone' };
    if (hasInnovation(state, id)) return { standing: 'done', by: [] };
    const from = lineOf(state, key)?.from ?? state.nextId;
    const raised = raisedSince(state, from, (b: Building) => b.def === idea.building);
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    return { standing: idea.wanted(state) ? 'open' : 'done' };
  },
};
