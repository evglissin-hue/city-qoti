// What a town of this size has begun to miss (docs/spec/23-two-at-the-table.md, 1): a tavern, a school, a
// herbalist. For both, since it is where to put it as much as what it costs. Asked one at a time, in the
// order a town feels the want of them, only of a town that can pay for it and has the timber and the stone
// lying by, and never while one of the kind is going up.
import { TABLE } from '@qoti/content';
import { PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { townStock } from '../../../view/hamlet';
import { seasonNow } from '../../seasons/api';
import { raidsPossible } from '../../threats/pressure';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, hasGoodsFor, inHand } from '../means';
import { type AskSource, subjectOf } from '../source';
import type { Fills } from '../words';

interface Want {
  id: string;
  /** The words' numbers when the town misses it, or null while it does not. */
  missed: (state: WorldState) => Fills | null;
}

function people(state: WorldState, stage: (s: string) => boolean): number {
  let n = 0;
  for (const r of state.residents) if (stage(r.stage)) n++;
  return n;
}

function atLeast(n: number, least: number): Fills | null {
  return n >= least ? [['n', n]] : null;
}

const C = TABLE.civic;

/** In the order a town misses them. Each is a row of the card's words, `civic-<id>`. */
const WANTS: readonly Want[] = [
  {
    id: 'tavern',
    missed: (s) =>
      atLeast(
        people(s, (x) => x !== 'child'),
        C.tavern,
      ),
  },
  {
    id: 'school',
    missed: (s) =>
      atLeast(
        people(s, (x) => x === 'child'),
        C.school,
      ),
  },
  { id: 'trading-post', missed: (s) => atLeast(s.residents.length, C.post) },
  {
    id: 'watch-house',
    missed: (s) => (raidsPossible(s) ? atLeast(s.residents.length, C.watch) : null),
  },
  { id: 'herbalist', missed: (s) => atLeast(s.residents.length, C.herbalist) },
  {
    id: 'bath-house',
    missed: (s) => (seasonNow(s).season >= 2 ? atLeast(s.residents.length, C.bath) : null),
  },
  { id: 'market-square', missed: (s) => atLeast(s.residents.length, C.square) },
  { id: 'library', missed: (s) => atLeast(s.residents.length, C.library) },
  { id: 'inn', missed: (s) => atLeast(s.residents.length, C.inn) },
  { id: 'post-office', missed: (s) => atLeast(s.residents.length, C.postOffice) },
  { id: 'theater', missed: (s) => atLeast(s.residents.length, C.theater) },
];

function standing(state: WorldState, id: string): boolean {
  return state.buildings.some((b) => hasTag(b, id));
}

/** Coins lying idle are a reason of their own: a point for each hundred. */
function rich(state: WorldState): number {
  const hundreds = Math.floor(state.economy.treasury / (100 * PENNIES_PER_COIN));
  return Math.max(0, Math.min(TABLE.weight.civicRich, hundreds));
}

export const civicAsks: AskSource = {
  id: 'civic',
  rest: 6,
  asks(state) {
    let stock: number[] | null = null;
    for (const { id, missed } of WANTS) {
      if (!canBuild(state, id) || !inHand(state, id) || standing(state, id)) continue;
      const fills = missed(state);
      if (!fills || !hasGoodsFor(id, (stock ??= townStock(state)))) continue;
      return [
        ask(state, {
          source: 'civic',
          subject: id,
          lane: 'both',
          weight: TABLE.weight.civic + rich(state),
          words: `civic-${id}`,
          fills,
          ref: { kind: 'tool', tool: 'building', variant: id },
        }),
      ];
    }
    return [];
  },
  look(state, key) {
    const id = subjectOf(key);
    const raised = raisedSince(state, lineOf(state, key)?.from ?? state.nextId, (b) => hasTag(b, id));
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    return { standing: standing(state, id) ? 'gone' : 'open' };
  },
};
