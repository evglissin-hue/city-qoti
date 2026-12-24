// The things that take two as both screens show them (docs/spec/23-two-at-the-table.md, 8): the slice as it
// stands, and who in town would lend the other hand today.
import type { DuetsView, WorldState } from '../contracts';
import { otherHand } from '../systems/table/standIn';
import { residentName } from './hamlet';

export function duetsView(state: WorldState): DuetsView {
  const { now, over, ready, done } = state.duets;
  const who = ready.length > 0 || now ? otherHand(state) : null;
  return JSON.parse(
    JSON.stringify({ now, over, ready, done, lender: who && { id: who.id, name: residentName(who) } }),
  ) as DuetsView;
}
