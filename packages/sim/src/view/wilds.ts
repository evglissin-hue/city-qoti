// How the river, the wood and the hill stand with the town, for both lenses: a word each and the reasons,
// what each means to do and what would change its mind, and what they have done before. The number behind
// the word is nobody's business.
import { WILD_POWERS } from '@qoti/content';
import type { WildMove, WildsView, WorldState } from '../contracts';
import { because, moodOf } from '../systems/wilds/regard';
import { tellMove } from '../systems/wilds/words';

/** A deep copy of a slice (plain JSON values), so a view never shares state. */
function copy<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function textOf(state: WorldState, m: WildMove): string {
  return tellMove(state, m, m.standing === 'foretold' ? 'told' : m.standing);
}

export function wildsView(state: WorldState): WildsView {
  const w = state.wilds;
  return {
    powers: WILD_POWERS.map((power, k) => {
      const mood = moodOf(power, w.regard[k]!);
      return { power, word: mood.word, face: mood.face, says: mood.says, because: because(state, power) };
    }),
    moves: w.moves.map((m) => ({
      ...copy(m),
      text: textOf(state, m),
      answer: tellMove(state, m, m.answered ? 'answered' : 'answer'),
    })),
    past: copy(w.past),
    bed: copy(w.bed),
    laidBy: copy(w.laidBy),
  };
}
