// The card on the table (docs/spec/23-two-at-the-table.md, 1): dealt at 06:00 from what the sources ask
// for, read again on the hour and after every command, so a line is stamped as the thing is done and not
// at the next stroke. It is dealt from the first morning on: while the first days guide has something for
// somebody's hands its card lies on top (ui/firstDays), and whenever it has nothing the day's own is there.
import { TABLE } from '@qoti/content';
import { HOURS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { SeatedCommand, System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { hourOf } from '../economy/time';
import { afterCommand, deal, hour } from './deal';
import { tableDay } from './lines';

/**
 * The guide is still open on somebody's screen. Nothing is introduced by letter until it is not: the card needs no
 * introduction to whoever has had it since the first morning, and the evening walk can wait for the surveyor to go.
 */
export function guiding(state: WorldState): boolean {
  const g = state.guide;
  if (g.over) return false;
  return state.seats.length === 0 || state.seats.some((s) => !g.hidden[s.seat]);
}

/** The hour for a deal: from the deal's own to midnight. A card is never dealt in the small hours. */
function dealing(state: WorldState): boolean {
  const h = hourOf(state.tick);
  return h >= TABLE.dealHour && h < HOURS_PER_DAY && state.table.day < tableDay(state.tick);
}

export const table: System = {
  id: 'table',
  order: 103,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    if (dealing(state)) deal(state, ctx);
    else if (state.table.day >= 0) hour(state, ctx);
  },
};

/**
 * A command was carried out (turn.ts). A seat's may be what a line was waiting for, and is seen at once,
 * though the clock stand still. A seat sitting down to a valley that never had a card is dealt one.
 */
export function tableAfter(state: WorldState, ctx: TickCtx, { cmd, seat }: SeatedCommand): void {
  if (!isStandard(state)) return;
  if (cmd.t === 'sys.seatJoined') {
    if (state.table.day < 0 && dealing(state)) deal(state, ctx);
  } else if (!cmd.t.startsWith('sys.') && state.table.day >= 0) afterCommand(state, ctx, seat);
}
