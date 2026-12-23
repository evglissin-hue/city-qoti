// The card's line about what the river, the wood or the hill has foretold (docs/spec/23-two-at-the-table.md,
// 7): from the morning it is marked on the ground until midwinter, while there is still something the two of
// you could do about it. It is stamped when that is done; whether the thing itself happens is another matter.
import { WILDS, wildTurnById } from '@qoti/content';
import type { Ask, WildMove, WorldState } from '../../../contracts';
import { dayIndex } from '../../economy/time';
import { ask } from '../ask';
import { type AskSource, subjectOf } from '../source';

/** How much more the answer wants. */
function wanting(m: WildMove): number {
  return Math.max(0, m.count[2] - Math.max(0, m.count[1] - m.count[0]));
}

function askOf(state: WorldState, m: WildMove): Ask {
  const W = WILDS.card;
  const days = m.due - dayIndex(state.tick);
  return ask(state, {
    source: 'wilds',
    subject: m.power,
    lane: 'both',
    weight: (m.gift ? W.gives : W.takes) + (days <= W.lastDays ? W.last : 0),
    words: `wilds-${m.turn}`,
    fills: [['n', wanting(m)]],
    ref: { kind: 'tile', tile: m.tile, radius: 5 },
    take: wildTurnById.get(m.turn)?.tool ?? null,
    value: m.count[2] - wanting(m),
    target: m.count[2],
  });
}

export const wildsAsks: AskSource = {
  id: 'wilds',
  // The heaviest of what is foretold, one at a time: the page has them all.
  asks(state) {
    const open = state.wilds.moves.filter((m) => m.standing === 'foretold' && !m.answered && wanting(m) > 0);
    return open.map((m) => askOf(state, m)).slice(0, 3);
  },
  look(state, key) {
    const m = state.wilds.moves.find((x) => x.power === subjectOf(key));
    if (!m || m.standing !== 'foretold') return { standing: 'gone' };
    if (m.answered || wanting(m) === 0) return { standing: 'done' };
    return { standing: 'open', value: m.count[2] - wanting(m), target: m.count[2] };
  },
};
