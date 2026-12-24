// The card's lines about the season's riddle (docs/spec/23-two-at-the-table.md, 1 and 4): something new to
// find in a half, for the lane whose lens reads it; that somebody could be asked; and the choice, once
// somebody has said. No line says where a clue is, only what it is about.
import { RIDDLE, riddleById, riddleWords } from '@qoti/content';
import type { Ask, Riddle, RiddleHalf, SeatId, TableLane, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { findById } from '../../../state/entities';
import { dayIndex } from '../../economy/time';
import { soloValley } from '../../guide/tasks';
import { fillWords } from '../../meeting/words';
import { isDealt } from '../../riddle/course';
import { type AskLook, type AskSource, subjectOf } from '../source';

/** What each weighs: something to find (more for a riddle just begun), somebody to ask, the choice. */
const WEIGHT = { find: 42, fresh: 54, name: 50, choose: 76 } as const;

const LANE: Readonly<Record<RiddleHalf, TableLane>> = { numbers: 'ledger', sights: 'hearth' };

/** The riddle whose question is up, or null. */
function live(state: WorldState): Riddle | null {
  const r = state.riddle.now;
  return r && r.opened >= 0 && r.opened <= dayIndex(state.tick) ? r : null;
}

function make(
  state: WorldState,
  r: Riddle,
  key: string,
  lane: TableLane,
  weight: number,
  row: { text: readonly string[]; closes: readonly string[]; solo?: readonly string[] },
): Ask {
  const day = dayIndex(state.tick);
  const pick = <T>(list: readonly T[], name: string): T =>
    list[roll(state, name, list.length, day, r.season)]!;
  const about = riddleById.get(r.id)?.about ?? 'something odd';
  const who = findById(state.residents, r.culprit)?.given ?? 'Somebody';
  const fills = [
    ['about', about],
    ['who', who],
  ] as const;
  const closes = soloValley(state) && row.solo ? row.solo : row.closes;
  return {
    key: `riddle:${key}`,
    lane,
    weight,
    text: fillWords(pick(row.text, 'riddle-ask'), fills),
    closes: fillWords(pick(closes, 'riddle-ask-closes'), fills),
    ref: { kind: 'panel', panel: 'riddle' },
    about: 'the riddle',
  };
}

/** The dealt clues of a half that nobody has found yet. */
function toFind(state: WorldState, r: Riddle, half: RiddleHalf) {
  const day = dayIndex(state.tick);
  return r.clues.filter((c) => c.half === half && !c.found && isDealt(c, day));
}

/** Whether the choice still wants something from somebody who is here. */
function wantsHand(state: WorldState, r: Riddle): boolean {
  const here = state.seats.filter((s) => state.time.connected.includes(s.seat));
  return here.length === 0 || here.some((s) => !r.hands.some(([seat]) => seat === s.seat));
}

/** Enough of it on the board, and nobody asked today. */
function couldAsk(state: WorldState, r: Riddle): boolean {
  const day = dayIndex(state.tick);
  if (r.asked.some((a) => a.day === day)) return false;
  const dealt = r.clues.filter((c) => isDealt(c, day));
  const found = dealt.filter((c) => c.found).length;
  return (day - r.opened >= RIDDLE.dealDays - 1 && found >= 4) || found >= 5;
}

export const riddleAsks: AskSource = {
  id: 'riddle',
  asks(state) {
    const r = live(state);
    if (!r) return [];
    const day = dayIndex(state.tick);
    const A = riddleWords.ask;
    if (r.stage === 'named')
      return wantsHand(state, r)
        ? [make(state, r, `choose.${r.season}`, 'both', WEIGHT.choose, A.choose)]
        : [];
    if (r.stage !== 'open') return [];
    const out: Ask[] = [];
    for (const half of ['numbers', 'sights'] as const) {
      const n = toFind(state, r, half).length;
      if (n === 0) continue;
      const weight = (day - r.opened < 2 ? WEIGHT.fresh : WEIGHT.find) + n;
      out.push(make(state, r, `find.${half}.${r.season}.${day}`, LANE[half], weight, A.find));
    }
    if (couldAsk(state, r)) out.push(make(state, r, `name.${r.season}.${day}`, 'both', WEIGHT.name, A.name));
    return out;
  },
  look(state, key): AskLook {
    const [what, a, b, c] = subjectOf(key).split('.');
    const now = state.riddle.now;
    if (what === 'choose') {
      if (now?.season === Number(a) && now.stage === 'settled')
        return { standing: 'done', by: now.hands.map(([seat]) => seat) };
      return { standing: now?.season === Number(a) && now.stage === 'named' ? 'open' : 'gone' };
    }
    if (what === 'find') {
      if (!now || now.season !== Number(b)) return { standing: 'gone' };
      const mine = now.clues.filter((x) => x.half === a && x.from <= Number(c));
      if (mine.every((x) => x.found)) return { standing: 'done', by: seats(mine.map((x) => x.found!)) };
      return { standing: now.stage === 'open' ? 'open' : 'gone' };
    }
    if (!now || now.season !== Number(a)) return { standing: 'gone' };
    const asked = now.asked.filter((x) => x.day === Number(b));
    if (asked.length > 0) return { standing: 'done', by: [...new Set(asked.map((x) => x.by))].sort() };
    return { standing: now.stage === 'open' && dayIndex(state.tick) === Number(b) ? 'open' : 'gone' };
  },
};

/** Whose doing the finding was: not whoever stood in for a partner. */
function seats(found: readonly { seat: SeatId; by?: string }[]): SeatId[] {
  return [...new Set(found.filter((f) => !f.by).map((f) => f.seat))].sort();
}
