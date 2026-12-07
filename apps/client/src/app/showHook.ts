// P7J: the County Show's results card (docs/build/cycle-p7j-county-show.md). When a new result comes in
// (the sim's `show.judged` at 21:00), the rosette stinger plays and the card opens as it ends; a
// valley loaded after the judging does not open it again.
import type { ShowResultView } from '@qoti/sim';
import { audio } from '../audio/api';
import type { MirrorChange } from '../state/mirror';
import type { UiState } from '../ui/state';

interface Hooked {
  ui: UiState;
  mirror: { show: { value: readonly ShowResultView[] } };
}

const seen = new WeakMap<UiState, number>();
const timers = new WeakMap<UiState, ReturnType<typeof setTimeout>>();

/** The tick of the newest result, or -1. */
const newest = (list: readonly ShowResultView[]): number => list[list.length - 1]?.tick ?? -1;

export function showAfterUpdate(s: Hooked, change: MirrorChange): void {
  const list = s.mirror.show.value;
  const tick = newest(list);
  if (change.full || !seen.has(s.ui)) {
    seen.set(s.ui, tick);
    return;
  }
  if (tick === seen.get(s.ui)) return;
  seen.set(s.ui, tick);
  const r = list[list.length - 1];
  if (!r) return;
  // The stinger first, then the card as it ends (at once when the cue played instead).
  const wait = audio().stinger?.('rosette') ?? 0;
  clearTimeout(timers.get(s.ui));
  if (wait <= 0) s.ui.showCard.value = r;
  else
    timers.set(
      s.ui,
      setTimeout(() => (s.ui.showCard.value = r), wait * 1000),
    );
}
