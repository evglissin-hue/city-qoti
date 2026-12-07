// P7J: the County Show's results card (docs/build/cycle-p7j-county-show.md). When a new result comes in
// (the sim's `show.judged` at 21:00), the rosette stinger plays and the card arrives as its final chord lands (P7B's `cardWait`), as post
// in the corner pile (P4B: only the rank-up and the raid open by themselves); a valley loaded after the
// judging does not send it again.
import type { ShowResultView } from '@qoti/sim';
import { audio } from '../audio/api';
import type { MirrorChange } from '../state/mirror';
import { postQuietly } from '../ui/cards';
import type { UiState } from '../ui/state';
import { cardWait, ROSETTE_FROM } from './stingersHook';

interface Hooked {
  ui: UiState;
  mirror: { show: { value: readonly ShowResultView[] } };
}

const seen = new WeakMap<UiState, number>();
const timers = new WeakMap<UiState, ReturnType<typeof setTimeout>>();

/** The tick of the newest result, or -1. */
const newest = (list: readonly ShowResultView[]): number => list[list.length - 1]?.tick ?? -1;

/** Third place or better in some class (P7B's `ROSETTE_FROM`): the show earns the rosette stinger. */
export function fanfare(r: ShowResultView): boolean {
  return r.classes.some((c) => c.rosette >= ROSETTE_FROM);
}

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
  // The stinger first, then the card into the pile as it ends (at once when the cue played instead).
  // Only for a rosette proper, third or better in some class (P7B's rule): a card with highly
  // commended at best, or nothing, arrives with no fanfare.
  const wait = fanfare(r) ? cardWait(audio().stinger?.('rosette') ?? 0) : 0;
  clearTimeout(timers.get(s.ui));
  const post = (): void => {
    s.ui.showCard.value = r;
    postQuietly(s.ui, 'show-results');
  };
  if (wait <= 0) post();
  else timers.set(s.ui, setTimeout(post, wait * 1000));
}
