// The sentences about a move, chosen and filled. Which of several is said goes by the year and by whose it
// is, so a page reads the same however often it is opened, and on both screens.
import { wildCalled, wildTurnById } from '@qoti/content';
import type { WildMove, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { fillWords } from '../meeting/words';
import { yearOf } from './foretell';
import { powerIndex } from './regard';
import { whereWords } from './where';

/** One of a move's sentences, the same whenever it is asked for. */
export function tellMove(
  state: WorldState,
  move: WildMove,
  which: 'told' | 'answer' | 'answered' | 'made' | 'stayed',
): string {
  const def = wildTurnById.get(move.turn);
  const list = def?.[which] ?? [];
  const said =
    list[roll(state, `wilds-${which}`, list.length, yearOf(move.told), powerIndex(move.power))] ?? '';
  return fillWords(said, [
    ['where', whereWords(state, move.tile, move.power === 'river')],
    ['want', Math.max(1, move.count[2] - Math.max(0, move.count[1] - move.count[0]))],
    ['n', move.tiles.length],
    ['name', move.name ?? def?.name ?? ''],
  ]);
}

/** "It is being called Crabtree's Elbow." */
export function calledLine(state: WorldState, m: WildMove): string {
  const w = wildCalled[roll(state, 'wilds-called', wildCalled.length, yearOf(m.told), powerIndex(m.power))]!;
  return fillWords(w, [['name', m.name ?? '']]);
}
