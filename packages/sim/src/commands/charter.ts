// Claiming the next rank (C4.0 baseline; C4D owns the Charter). docs/spec/15-progression.md, Ranks
// and Charters. Every goal met opens the claim; the claim grants the rank, unlocks the Charter's
// list (into hearth.unlocked, beside the Pattern Book's) and puts the next Charter on the board.
import { content } from '@qoti/content';
import { isStandard } from '../state/hamlet';
import { startCharter } from '../state/village';
import { applyRankDefaults } from '../state/zones';
import { celebrateRank, heldUntilSealed, refreshCharter } from '../systems/charter';
import { sendCharterCrate } from '../systems/supplies/crate';
import { townView } from '../view';
import { charterView } from '../view/village';
import { balancesView } from '../view/balances';
import type { HandlerFor } from './util';

export const claim: HandlerFor<'charter.claim'> = {
  type: 'charter.claim',
  validate(state) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    if (!content.charterById.get(state.charter.charter)) return 'NOT_FOUND';
    return state.charter.ready ? null : 'NOT_READY';
  },
  apply(state, _seat, _cmd, ctx) {
    const def = content.charterById.get(state.charter.charter)!;
    const history = [
      ...state.charter.history,
      { rank: def.rank, tick: state.tick, seats: [...state.time.connected] },
    ];
    for (const u of def.unlocks) if (!state.hearth.unlocked.includes(u)) state.hearth.unlocked.push(u);
    const sealed = state.charter.sealed;
    state.charter = { ...startCharter(def.rank), history, ...(sealed && { sealed }) };
    // A Charter with a trial keeps the next one off the board until the trial seals it (the wave
    // notes, Ruling 9), so the First Winter keeps its board, pill and chapter as they were.
    if (def.trial) heldUntilSealed(state);
    refreshCharter(state, null);
    const text = def.proclamation.split('{town}').join(state.settings.townName);
    celebrateRank(state, ctx, def.rank, text);
    ctx.events.push({ e: 'rank.up', rank: def.rank, text });
    // The carrier takes up the new rank's default rules (Wares and Treats turn to Always at
    // Village rank) for every family the Ledger has not set by hand.
    applyRankDefaults(state);
    // The lanterns begin to burn candles with the rank, and the County sends the first week of them.
    sendCharterCrate(state, ctx, def.rank);
    ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
    ctx.events.push({ e: 'charter.updated', c: charterView(state) });
    ctx.events.push({ e: 'town.updated', t: townView(state) });
  },
};
