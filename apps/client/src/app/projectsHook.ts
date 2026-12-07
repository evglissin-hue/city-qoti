// P7I: what the session does when a Village project is finished. The `project` stinger plays (the
// band's fanfare, or the tuned synth cue), and the finish card opens as its final chord lands (P7B's
// `cardWait`), for both seats.
// A valley that loads with projects already done stays quiet: only a new one counts.
import type { FinishedProjectView } from '@qoti/sim';
import { audio } from '../audio/api';
import type { MirrorChange } from '../state/mirror';
import type { UiState } from '../ui/state';
import { cardWait } from './stingersHook';

interface Hooked {
  ui: UiState;
  mirror: { projectsDone: { value: readonly FinishedProjectView[] } };
}

const seen = new WeakMap<UiState, number>();
const timers = new WeakMap<UiState, ReturnType<typeof setTimeout>>();

export function projectsAfterUpdate(s: Hooked, change: MirrorChange): void {
  const done = s.mirror.projectsDone.value;
  const before = seen.get(s.ui);
  seen.set(s.ui, done.length);
  if (change.full || before === undefined || done.length <= before) return;
  const latest = done[done.length - 1]!;
  const wait = cardWait(audio().stinger?.('project') ?? 0);
  const open = () => {
    s.ui.projectCard.value = latest;
  };
  clearTimeout(timers.get(s.ui));
  if (wait <= 0) open();
  else timers.set(s.ui, setTimeout(open, wait * 1000));
}
