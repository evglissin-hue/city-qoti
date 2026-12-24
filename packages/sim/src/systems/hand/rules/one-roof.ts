// One Roof This Winter: homes burn less, everybody lives in the warm, and on three evenings it is full.
import { goers, shareOf } from '../measure';
import { bestVisits, countEvening, drawAt, roomIn, visitsTo, warmPlaces } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;
const HELD = 1;
/** The warm has had fewer than one in this many of the folk that are asked for: nobody goes there. */
const EMPTY = 3;
/** The fire anybody can put beside a bench, once the town has it on its shelf. */
const FIRE = 'brazier';

export const oneRoof: CardRule = {
  ask(state, def) {
    const warm = warmPlaces(state);
    if (warm.length === 0) return null;
    const has = bestVisits(state, warm);
    const want = shareOf(goers(state).length, def.n.percent!, def.n.least!);
    // Taverns that stand empty are not filled by the asking: then it takes a fire that goes where folk are.
    if (has * EMPTY < want && !state.hearth.unlocked.includes(FIRE)) return null;
    return { target: def.n.evenings!, data: [Math.max(want, Math.round((has * def.n.gain!) / 100)), -1] };
  },
  hour(state, _ctx, u) {
    countEvening(state, u, HELD, visitsTo(state, warmPlaces(state)) >= u.data[FOLK]!);
  },
  bends: (state, _u, def) => drawAt(warmPlaces(state), def.n.draw!),
  words: (state, u) => [
    ['folk', String(u.data[FOLK])],
    ['room', String(roomIn(warmPlaces(state)))],
  ],
};
