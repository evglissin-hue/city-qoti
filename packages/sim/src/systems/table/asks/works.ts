// Works the town is ready for and has not raised (docs/spec/23-two-at-the-table.md, 1): a mill for grain that
// is only ever porridge, what the notebook worked out and nobody built, a store when the stores are full,
// all of them the Ledger's; and for both of them a tower for the bells. One at a time in a lane, and only what
// the town can pay for and has the goods to build.
import { content, TABLE } from '@qoti/content';
import type { Ask, WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { townStock } from '../../../view/hamlet';
import { defOf, isStorehouse, storageSpace } from '../../logistics/stores';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, hasGoodsFor, hasSpot, inHand } from '../means';
import { type AskSource, subjectOf } from '../source';
import type { Fills } from '../words';

const GRAIN = content.goodIndex.get('grain') ?? -1;

/** Sacks of room left in the stores, when they are nearly full; null while there is plenty. */
function roomLeft(state: WorldState): number | null {
  let left = 0;
  let held = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || !isStorehouse(defOf(b))) continue;
    left += storageSpace(b, b.rt);
    for (const n of b.rt.store) held += n;
  }
  return held > 0 && left * 100 <= (left + held) * TABLE.storeLeft ? left : null;
}

const WORKS: readonly { id: string; lane?: 'both'; wanted: (state: WorldState) => Fills | null }[] = [
  {
    id: 'storehouse',
    wanted: (s) => {
      const left = roomLeft(s);
      return left === null ? null : [['n', left]];
    },
  },
  {
    id: 'windmill',
    wanted: (s) => ((s.economy.yesterday.produced[GRAIN] ?? 0) > 0 && !standing(s, 'windmill') ? [] : null),
  },
  { id: 'sawmill', wanted: (s) => (standing(s, 'sawmill') ? null : []) },
  { id: 'brickworks', wanted: (s) => (standing(s, 'brickworks') ? null : []) },
  { id: 'cart-shed', wanted: (s) => (standing(s, 'cart-shed') ? null : []) },
  // In a peaceful valley nothing else would ever bring anybody to build one, and its three bells are something
  // two people ring in (content/duets/bells.ts): so it is for the two of them to raise, on a quiet morning.
  { id: 'bell-tower', lane: 'both', wanted: (s) => (standing(s, 'bell-tower') ? null : []) },
];

/** What some of them weigh over the rest: stores that are full, and the one that is for both. */
const MORE: ReadonlyMap<string, number> = new Map([
  ['bell-tower', TABLE.weight.worksTower],
  ['storehouse', TABLE.weight.worksStore],
]);

function standing(state: WorldState, id: string): boolean {
  return state.buildings.some((b) => b.def === id);
}

export const worksAsks: AskSource = {
  id: 'works',
  rest: 6,
  asks(state) {
    let stock: number[] | null = null;
    const out: Ask[] = [];
    for (const { id, lane = 'ledger', wanted } of WORKS) {
      if (out.some((a) => a.lane === lane) || !canBuild(state, id) || !inHand(state, id)) continue;
      const fills = wanted(state);
      if (!fills || !hasSpot(state, id) || !hasGoodsFor(id, (stock ??= townStock(state)))) continue;
      out.push(
        ask(state, {
          source: 'works',
          subject: id,
          lane,
          weight: TABLE.weight.works + (MORE.get(id) ?? 0),
          words: `works-${id}`,
          fills,
          ref: { kind: 'tool', tool: 'building', variant: id },
        }),
      );
    }
    return out;
  },
  look(state, key) {
    const id = subjectOf(key);
    const raised = raisedSince(
      state,
      lineOf(state, key)?.from ?? state.nextId,
      (b) => b.def === id || hasTag(b, id),
    );
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    const work = WORKS.find((w) => w.id === id);
    return { standing: work?.wanted(state) ? 'open' : 'gone' };
  },
};
