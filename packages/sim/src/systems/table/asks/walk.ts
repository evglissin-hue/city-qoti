// The card's lines about what was noticed on the evening walk (docs/spec/23-two-at-the-table.md, 3): in the
// morning they are the card, in the words they were noticed in, and nothing else is dealt until they are put
// right or their three days are up.
import { WALK } from '@qoti/content';
import type { Ask, Noticed, WorldState } from '../../../contracts';
import { letGoDay, noticedKey, rightNow } from '../../walk/noticed';
import { sightRule } from '../../walk/sights';
import { tableDay } from '../lines';
import { type AskSource, subjectOf } from '../source';

function askOf(state: WorldState, n: Noticed): Ask {
  const count = sightRule(n.kind)?.count?.(state, n);
  return {
    key: noticedKey(n),
    lane: n.lane,
    weight: WALK.weight,
    text: n.text,
    closes: n.closes,
    ...(count && { value: count[0], target: count[1] }),
    ...(n.ref && { ref: n.ref }),
    ...(n.take && { take: n.take }),
    about: `walk.${n.id}`,
  };
}

/** Waiting this morning: not on the evening it was noticed itself, and not once its mornings are up. */
function waits(state: WorldState, n: Noticed): boolean {
  const day = tableDay(state.tick);
  return !n.done && day > n.day && day < letGoDay(n) && !sightRule(n.kind)?.gone?.(state, n);
}

export const walkAsks: AskSource = {
  id: 'walk',
  asks: (state) => state.walk.noticed.filter((n) => waits(state, n)).map((n) => askOf(state, n)),
  look(state, key) {
    const n = state.walk.noticed.find((x) => String(x.id) === subjectOf(key));
    if (!n) return { standing: 'gone' };
    if (n.done) return { standing: 'done', by: n.done.by };
    const right = rightNow(state, n);
    if (right) return { standing: 'done', ...(right.by && { by: right.by }) };
    if (!waits(state, n)) return { standing: 'gone' };
    const count = sightRule(n.kind)?.count?.(state, n);
    return { standing: 'open', ...(count && { value: count[0], target: count[1] }) };
  },
};
