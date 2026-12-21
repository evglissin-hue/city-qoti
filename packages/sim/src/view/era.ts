// The era as the client sees it (docs/spec/18-eras.md): what it is, since when, and what it opened.
import { content } from '@qoti/content';
import type { EraView, WorldState } from '../contracts';

/** `era.changed` and the snapshot's era. */
export function eraView(state: WorldState): EraView {
  const now = state.era.now;
  const def = content.era.eras.find((e) => e.id === now);
  return {
    era: now,
    since: state.era.since,
    opens: { hearth: [...(def?.opens.hearth ?? [])], ledger: [...(def?.opens.ledger ?? [])] },
  };
}
