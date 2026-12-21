// Undo for a contract's answer: taking an offer on or declining it both go back through
// `agreement.reopen`, which the sim allows while the offer's wait has not run out and, for an
// accepted one, while nothing has been sent. If the sim refuses (the wait ran out, goods went), the
// stack has already let the entry go, so the refusal reads as undo trouble and nothing sticks.
import type { Command } from '@qoti/sim';
import type { Mirror } from './mirror';
import type { UndoEntry } from './undo';

export function contractAnswer(
  cmd: Extract<Command, { t: 'agreement.accept' | 'agreement.decline' }>,
): UndoEntry {
  const taken = cmd.t === 'agreement.accept';
  return {
    label: taken ? 'taking on the contract' : 'declining the contract',
    inverse: [{ t: 'agreement.reopen', id: cmd.id }],
    intact: (m: Mirror) => {
      const a = m.agreements.value.find((x) => x.id === cmd.id);
      return !!a && (taken ? a.status === 'accepted' && a.delivered === 0 : a.status === 'declined');
    },
  };
}
