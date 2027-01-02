// While the first days have nothing to ask (two roofs are going up, and nobody need watch) the day's card lies where
// theirs did, with a line on it about what they are waiting for. They take the corner back the moment they want
// something, and there is never a minute with nothing in it to do.
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { Session } from '../../app/session';

/** What the day's card says of the first days meanwhile. */
export interface GuideQuiet {
  done: number;
  of: number;
  /** What the town is seeing to, by title, the first of them first. */
  waiting: readonly string[];
}

/** They have had nothing to ask for this long, and the cards change over, ms. */
export const QUIET_AFTER = 1_800;
/** How long the last stamp on the day's card is looked at before theirs comes back to wait. */
const LOOK_MS = 4_000;

/** Whether the day's card has the corner now. `waits` is what the list waits for, or null while it asks for something. */
export function useQuiet(session: Session, waits: GuideQuiet | null, paused: boolean): boolean {
  const { guideQuiet } = session.ui;
  const quiet = guideQuiet.value !== null;
  const view = session.mirror.table.value;
  const clear = view?.clear ?? false;
  const [looked, setLooked] = useState(clear);
  useEffect(() => {
    if (!clear) return setLooked(false);
    const t = setTimeout(() => setLooked(true), LOOK_MS);
    return () => clearTimeout(t);
  }, [clear]);
  const card = !!view && view.lines.length > 0 && !(clear && looked);
  // (A stopped clock is worth saying, to whoever is waiting for something; not to whoever has stopped it since.)
  const may = !!waits && card && (quiet || !paused);
  const words = waits ? `${waits.done}/${waits.of}:${waits.waiting.join('|')}` : '';
  useLayoutEffect(() => {
    if (!may) guideQuiet.value = null;
    else if (quiet) guideQuiet.value = waits;
  }, [may, words]);
  useEffect(() => {
    if (!may || quiet) return;
    const t = setTimeout(() => (guideQuiet.value = waits), QUIET_AFTER);
    return () => clearTimeout(t);
  }, [may, words, quiet]);
  useEffect(() => () => void (guideQuiet.value = null), []);
  return may && quiet;
}
