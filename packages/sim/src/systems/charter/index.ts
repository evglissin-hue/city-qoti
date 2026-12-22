// The Charter board (docs/spec/15-progression.md, Ranks and Charters). Hourly at offset 160 each
// goal's measure is counted, the claim opens when every goal is met (the County's letter), and
// charter.updated goes out when anything moved. On the Town's Charter (`keeps`) a goal once met stays
// met. charter.claim grants the rank and the rank-up moment (celebrateRank). A Charter with a trial
// keeps the next one off the board until the trial seals it; then the next goes up (openSealedCharter).
import { charterPosted, content, lifePhrases } from '@qoti/content';
import { ResidentFlags, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { System, TickCtx, WorldState } from '../../contracts';
import { countOf } from '../../conditions';
import { isStandard } from '../../state/hamlet';
import { charterFrom } from '../../state/village';
import { fillText } from '../../view/hamlet';
import { charterView } from '../../view/village';
import { chronicle } from '../chronicle/api';
import { creditText } from '../chronicle/text';
import { flavorsOnOffer } from '../market/balances';
import { addMoodModifier } from '../residents/api';
import { boardWaiting } from './board';

export { boardWaiting };

export const charter: System = {
  id: 'charter',
  order: 94,
  every: TICKS_PER_HOUR,
  offset: 160,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    openSealedCharter(state, ctx);
    refreshCharter(state, ctx);
  },
};

/** Recounts the board; emits charter.updated when a value or the claim changed. */
export function refreshCharter(state: WorldState, ctx: TickCtx | null): void {
  const c = state.charter;
  const def = content.charterById.get(c.charter);
  if (!def) return;
  let changed = c.progress.length !== def.goals.length;
  let ready = true;
  // Goals already ticked off, on a Charter that keeps them: the saved progress stands at the target or over.
  const ticked = (i: number): boolean =>
    !!def.keeps && c.progress.length === def.goals.length && c.progress[i]! >= def.goals[i]!.target;
  const progress = def.goals.map((g, i) => {
    // A goal that asks for flavors counts nothing until that many Food flavors are on offer.
    const bare = g.measure.flavors !== undefined && flavorsOnOffer(state, 0) < g.measure.flavors;
    const now = bare ? 0 : countOf(state, g.measure.what, g.measure.ref);
    const v = ticked(i) ? Math.max(now, g.target) : now;
    if (v !== c.progress[i]) changed = true;
    if (v < g.target) ready = false;
    return v;
  });
  if (ready !== c.ready) changed = true;
  // The County writes once when the last goal is met.
  const opened = ready && !c.ready;
  c.progress = progress;
  c.ready = ready;
  if (changed) ctx?.events.push({ e: 'charter.updated', c: charterView(state) });
  if (opened && ctx) {
    const lines = lifePhrases.charterReady;
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillText(lines[state.charter.history.length % lines.length]!, [['rank', rankName(def.rank)]]),
    });
  }
}

/**
 * Takes the next Charter off the board while the one just claimed waits for its trial's seal (the
 * wave notes, Ruling 9): the board shows the trial and the chapter, as before there was a next Charter.
 */
export function heldUntilSealed(state: WorldState): void {
  state.charter.charter = '';
  state.charter.progress = [];
  state.charter.ready = false;
}

/**
 * The next Charter goes up the morning after the current rank's Charter is sealed (the wave notes,
 * Ruling 9): the judge calls this at the seal, and the hourly pass calls it too, so a migrated valley
 * already sealed gets its Charter on its first pass. The County writes once. Nothing happens while
 * a Charter is on the board, while the seal is still owed, or at the top.
 */
export function openSealedCharter(state: WorldState, ctx: TickCtx | null): void {
  const c = state.charter;
  if (c.charter !== '' || boardWaiting(state) !== null) return;
  const def = content.charterById.get(charterFrom(c.rank));
  if (!def) return;
  c.charter = def.id;
  c.progress = new Array<number>(def.goals.length).fill(0);
  c.ready = false;
  if (ctx) {
    const lines = charterPosted;
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillText(lines[c.history.length % lines.length]!, [['rank', rankName(def.rank)]]),
    });
  }
  // Count the new goals at once (a town may already meet some), and tell the board either way.
  const before = ctx?.events.length ?? 0;
  refreshCharter(state, ctx);
  if (ctx && !ctx.events.slice(before).some((e) => e.e === 'charter.updated'))
    ctx.events.push({ e: 'charter.updated', c: charterView(state) });
}

/** A rank as words: 'village', 'market town'. */
export function rankName(rank: string): string {
  return rank.replace(/[A-Z]/g, (ch) => ` ${ch.toLowerCase()}`);
}

/**
 * The rank-up moment (P40): the proclamation in the Chronicle, credited to the seats present,
 * and a town-wide spring in the step (a mood lift for two days, and everyone hops for an hour).
 */
export function celebrateRank(state: WorldState, ctx: TickCtx, rank: string, proclamation: string): void {
  chronicle(state, ctx, 'rank-up', {
    text: [
      ['proclamation', proclamation],
      ['rank', rankName(rank)],
      ['credit', creditText(state, ctx, state.time.connected)],
    ],
    seats: [...state.time.connected],
  });
  for (const r of state.residents) {
    addMoodModifier(state, r.id, { kind: 'rank-up', value: 10, ticks: 2 * TICKS_PER_DAY });
    r.flags |= ResidentFlags.hop;
  }
}
