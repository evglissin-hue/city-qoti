// The town meeting as both screens see it (docs/spec/23-two-at-the-table.md, 5): the slice, whether the
// hall is open, the side each seat argues, and who would lend a hand for a partner long gone.
import type { MeetingView, WorldState } from '../contracts';
import { deals, isOpen, lender } from '../systems/meeting/rules';
import { residentName } from './hamlet';

export function meetingView(state: WorldState): MeetingView {
  const { now, settled, last } = JSON.parse(JSON.stringify(state.meeting)) as WorldState['meeting'];
  const view: MeetingView = { now, settled, open: isOpen(state) };
  if (last) view.last = last;
  if (now) {
    now.dealt = deals(state, now);
    const lends = lender(state);
    if (lends) view.lender = { id: lends.id, name: residentName(lends) };
  }
  return view;
}
