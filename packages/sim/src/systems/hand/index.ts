// A hand of undertakings (docs/spec/23-two-at-the-table.md, 6): deals the season's draft on its first
// morning, keeps the chair of whoever is not there, keeps the count and judges on the last evening.
import { HAND } from '@qoti/content';
import { TICKS_PER_HOUR } from '../../constants';
import type { System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { hourOf } from '../economy/time';
import { hasOpened } from '../table/features';
import { openDraft, waitAtTable } from './draft';
import { emitHand } from './emit';
import { seasonNow } from './measure';
import { putAway, seasonHour } from './season';

export function handHour(state: WorldState, ctx: TickCtx): void {
  const h = state.hand;
  const now = seasonNow(state);
  const hour = hourOf(state.tick);
  if (h.season && h.season.season !== now.index) {
    putAway(state, ctx);
    emitHand(state, ctx);
  }
  // A hand left on the table of a season that is over (a valley loaded past it) goes back in the drawer.
  if (h.draft && h.draft.season !== now.index) h.draft = null;
  if (now.day === 1 && hour === HAND.dealHour && !h.draft && !h.season && hasOpened(state, 'hand'))
    openDraft(state, ctx);
  if (h.draft) waitAtTable(state, ctx);
  if (h.season) {
    seasonHour(state, ctx, hour);
    emitHand(state, ctx);
  }
}

export const hand: System = {
  id: 'hand',
  order: 105,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    if (isStandard(state)) handHour(state, ctx);
  },
};
