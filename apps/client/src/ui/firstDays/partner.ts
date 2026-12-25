// Who else is at the first days. While both are in the valley each has the half of the list that goes with their own
// lens, whichever of the two is up, so nobody is asked for what the other has in hand; whoever is alone has all of it.
import type { Lens, SeatView } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';

/** A partner who has just gone counts as here for this long: lines drop, and come back, ms. */
const GONE = 45_000;

/** The other one, while they are in the valley; null for whoever is alone in it. */
export function usePartner(session: Session): SeatView | null {
  const here = session.mirror.seats.value.find((s) => s.seat !== session.seat && s.connected) ?? null;
  const last = useRef<SeatView | null>(null);
  const [, look] = useState(0);
  if (here) last.current = here;
  const waiting = !here && last.current !== null;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      last.current = null;
      look((n) => n + 1);
    }, GONE);
    return () => clearTimeout(t);
  }, [waiting]);
  return here ?? last.current;
}

/** The half of the list that is this seat's, of a pair. */
export const halfOf = (session: Session): Lens =>
  session.mirror.seats.value.find((s) => s.seat === session.seat)?.lens ?? 'hearth';
