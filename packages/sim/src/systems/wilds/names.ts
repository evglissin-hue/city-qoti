// What a place is called from the morning after. Somebody says it once, by whoever lives nearest or for
// what the town did to deserve it, and in ten years it is simply where that is.
import { wildReasonNames, wildTurnById } from '@qoti/content';
import type { WildMove, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { capital, countWord, fillWords } from '../meeting/words';
import { yearOf } from './foretell';
import { powerIndex, reasons } from './regard';
import { neighbors } from './where';

/** Everything the valley has already called something. */
export function namesGiven(state: WorldState): Set<string> {
  const out = new Set<string>();
  for (const p of state.wilds.past) if (p.name) out.add(p.name);
  for (const m of state.wilds.moves) if (m.name) out.add(m.name);
  return out;
}

/** More of anything than this is not counted, only held against you. */
const COUNTED = 20;

const NUMERALS = ['', 'Old ', 'Far ', 'Little ', 'Other '] as const;

export function nameFor(state: WorldState, move: WildMove): string {
  const def = wildTurnById.get(move.turn);
  const taken = namesGiven(state);
  const who = neighbors(state, move.tile, 26).find((n) => n.family)?.family ?? '';
  const year = yearOf(move.told);
  const k = powerIndex(move.power);
  const list: string[] = [];
  // A take is as likely as not remembered for what it answered: Eleven Stumps.
  const why = move.gift ? undefined : reasons(state, move.power).find((d) => d.points < 0);
  const why0 = why && wildReasonNames[why.id];
  if (why && why0 && why.n > 1 && roll(state, 'wilds-name', 100, year, k, 7) < 55)
    list.push(
      ...why0
        .filter((s) => why.n <= COUNTED || !s.includes('{n}'))
        .map((s) => fillWords(s, [['n', capital(countWord(why.n))]])),
    );
  const own = (def?.names ?? []).filter((s) => who || !/\{who\}/i.test(s));
  const from = roll(state, 'wilds-name', Math.max(1, own.length), year, k);
  for (let j = 0; j < own.length; j++) list.push(fillWords(own[(from + j) % own.length]!, [['who', who]]));
  for (const before of NUMERALS)
    for (const s of list) {
      const name = before && s.startsWith('The ') ? `The ${before}${s.slice(4)}` : before + s;
      if (!taken.has(name)) return name;
    }
  return list[0] ?? def?.name ?? move.turn;
}
