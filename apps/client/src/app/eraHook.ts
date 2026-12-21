// What the session does when the valley's era turns (docs/spec/18-eras.md, The era moment). The
// title card, "The Age of Steam", shows on every connected screen when `era.changed` arrives; each
// seat dismisses its own, and a seat that joins later (or opens the valley on another day) sees it
// once. So unlike a project's card, a valley that loads already past the Old Age is not kept quiet:
// the seen-once memory (ui/era.ts, per valley, seat and era) decides, on a full load as on a change.
// The card itself writes that memory when it is on screen (it may wait its turn behind another
// card, and a page closed before then should bring it back); this hook only remembers what it has
// queued this session, so a browser that blocks storage still shows the card once and no more.
import type { EraView } from '@qoti/sim';
import type { MirrorChange } from '../state/mirror';
import { eraSeen, pastOldAge } from '../ui/era';
import type { UiState } from '../ui/state';

interface Hooked {
  ui: UiState;
  seat: number;
  target: { valleyId: string };
  mirror: { era: { value: EraView | null } };
}

/** The eras whose card each session has queued already. */
const queued = new WeakMap<UiState, Set<string>>();

export function eraAfterUpdate(s: Hooked, _change: MirrorChange): void {
  const era = s.mirror.era.value;
  if (!pastOldAge(era)) return;
  let mine = queued.get(s.ui);
  if (!mine) queued.set(s.ui, (mine = new Set()));
  if (mine.has(era.era)) return;
  mine.add(era.era);
  if (eraSeen(s.target.valleyId, s.seat, era.era)) return;
  s.ui.eraCard.value = era;
}
